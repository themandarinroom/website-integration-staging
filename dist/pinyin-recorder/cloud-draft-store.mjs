// Cloud draft store for Pinyin Management (Phase D2): the same DraftStore methods as the local store
// (draft-store.mjs), backed by Firebase. Design: docs/proposals/pinyin-phase-d/PHASE-D1-ARCHITECTURE.md §2–§5.
//
//   Storage   pinyin/{chartId}/{slotId}/{versionId}.webm   immutable WebM/Opus object (create-only), owner in metadata
//   Firestore pinyinAudioVersions/{versionId}                immutable version record (created by the uploader)
//             pinyinDrafts/{uid}/slots/{slotId}             this teacher's current draft (private)
//             pinyinPublished/{chartId}                     the published chart (read-only here; written by Functions)
//             pinyinPublications/{chartId}--r{n}            publication history (read-only here; written by Functions)
//
// Publishing and restoring go through the trusted callables publishPinyinChart / restorePinyinPublication (Phase D3):
// this store only reads the chart and its history, and never writes either.
//
// Save = upload the object, then ONE batch (version + draft pointer). Save & Next advances only after both succeed.
// A failed save keeps the take; a retry with the same take reuses its versionId, skips the upload when the object
// already exists, and skips the version record when it already exists. Draft audio is read with the rules-enforced
// SDK (getBlob), never through a stored download URL. Nothing here deletes Storage objects or version records.
import {inspectBlob, MAX_TAKE_BYTES, REQUIRED_MIME_TYPE} from './browser-recorder.mjs';

// Every stored take carries ONE canonical type. Browsers spell the same WebM/Opus format differently: Chrome reports
// 'audio/webm;codecs=opus', Safari 18.4+ (WebKit) 'audio/webm; codecs=opus' (with a space), which the strict Storage
// and Firestore rules refuse (iPad 9 finding, D2.8, 6 Dec 2026). The bytes are verified as WebM/Opus before upload, so
// the canonical spelling truthfully describes the recording. No other format is ever stored.
export const STORED_MIME_TYPE = REQUIRED_MIME_TYPE;

export const UPLOAD_TIMEOUT_MS = 60_000;
// Drafts must never be cached by the browser: on a shared computer another teacher's request for the same URL could be
// answered from the HTTP cache without reaching the rules (found in the D2 emulator check). Only PUBLISHED objects
// become `public, max-age=31536000, immutable` (set by the publication Function in D3).
export const DRAFT_CACHE_CONTROL = 'private, no-store';
export const OPERATION_TIMEOUT_MS = 20_000;
export const RECORDER_ID = 'pinyin-recorder/1';

export function cloudError(code, cause) {
  const messages = {
    'wrong-format': 'This recording is not WebM/Opus audio, so it was not saved. Please record in Google Chrome.',
    'too-large': 'The recording is too large to save.',
    'upload-failed': 'The recording could not be uploaded. It is still here: check the connection and press Save to try again.',
    'upload-refused': 'Firebase refused the upload (permission). The recording is still here. Check that you are signed in with an authorised teacher account, then press Save to try again.',
    'save-refused': 'Firebase refused to save the draft (permission). The recording is still here. Check that you are signed in with an authorised teacher account, then press Save to try again.',
    'upload-timeout': 'The upload took too long. The recording is still here: press Save to try again.',
    'save-failed': 'The recording was uploaded but its draft could not be saved. It is still here: press Save to try again.',
    'load-failed': 'Your cloud drafts could not be loaded. Check the connection and reload the page.',
    'audio-failed': 'The saved recording could not be loaded for preview.',
    'offline': 'Saving did not complete (no connection?). The recording is still here: press Save to try again.'
  };
  // The Firebase error code is shown in brackets, so a problem on a device without developer tools can be reported from
  // the screen (e.g. "[storage/unauthorized]").
  const detail = typeof cause?.code === 'string' && /^[a-z][a-z0-9/-]{2,60}$/.test(cause.code) ? ` [${cause.code}]` : '';
  return Object.assign(new Error((messages[code] || messages['save-failed']) + detail), {code, cause});
}

export function publicationError(code, message, details = null, cause) {
  return Object.assign(new Error(message), {code, details, cause});
}

export function newVersionId(now = Date.now(), random = () => globalThis.crypto.getRandomValues(new Uint8Array(4))) {
  const hex = [...random()].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `v${String(now).padStart(13, '0')}-${hex}`;
}
export const audioPath = (chartId, slotId, versionId) => `pinyin/${chartId}/${slotId}/${versionId}.webm`;

// Firebase SDK calls can wait for minutes while offline (operation retries; Firestore queues writes until reconnect).
// The save must fail clearly instead, keeping the take for a retry.
function withTimeout(promise, ms, code) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(cloudError(code)), ms); })]).finally(() => clearTimeout(timer));
}

function metaFrom(data, slotId) {
  return {
    slotId, chartId: data.chartId, initial: slotId.split('--')[1], role: slotId.split('--')[2],
    versionId: data.versionId, storagePath: data.storagePath, mimeType: data.mimeType, sizeBytes: data.sizeBytes, durationMs: data.durationMs,
    revision: Number(String(data.versionId || '').slice(1, 14)) || 0,
    recordedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
    storage: 'cloud'
  };
}

export function createCloudDraftStore({services, uid, chartId = 'initials', contentVersion = 'initials-v1', now = () => Date.now(), random, uploadTimeoutMs = UPLOAD_TIMEOUT_MS, operationTimeoutMs = OPERATION_TIMEOUT_MS}) {
  if (!uid) throw Object.assign(new Error('A signed-in teacher is required for cloud drafts.'), {code: 'no-account'});
  const {db, storage, firestoreSdk: fs, storageSdk: st} = services;
  const pending = new Map();   // slotId → {blob, versionId, attempts, uploaded, versionWritten}: lets a retry resume
  const draftRef = slotId => fs.doc(db, 'pinyinDrafts', uid, 'slots', slotId);

  function upload(ref, blob, metadata, onProgress) {
    return new Promise((resolve, reject) => {
      const task = st.uploadBytesResumable(ref, blob, metadata);
      const timer = setTimeout(() => { task.cancel(); reject(cloudError('upload-timeout')); }, uploadTimeoutMs);
      task.on('state_changed',
        snapshot => onProgress(snapshot.totalBytes ? Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100) : 0),
        error => { clearTimeout(timer); reject(error?.code === 'storage/canceled' ? cloudError('upload-timeout', error) : cloudError(error?.code === 'storage/unauthorized' ? 'upload-refused' : 'upload-failed', error)); },
        () => { clearTimeout(timer); resolve(); });
    });
  }

  async function callPublication(name, data) {
    if (!services.functionsSdk || !services.functions) throw publicationError('unavailable', 'Publishing is not available on this page.');
    try {
      const response = await services.functionsSdk.httpsCallable(services.functions, name, {timeout: 70_000})(data);
      return response.data;
    } catch (error) {
      const code = String(error?.code || '').replace(/^functions\//, '');
      if (['aborted', 'failed-precondition', 'invalid-argument', 'not-found', 'permission-denied', 'unauthenticated'].includes(code)) throw publicationError(code, error.message, error.details);
      // No answer (offline, timeout, server error): the outcome is unknown. Repeating the same request is safe.
      throw publicationError('unconfirmed', 'The publication could not be confirmed (no connection?). The active publication is the last confirmed one unless this one finished: press the button again to retry safely, or reload to check.', null, error);
    }
  }

  return {
    kind: 'cloud',

    async listDrafts(listChartId = chartId) {
      try {
        const snapshot = await fs.getDocs(fs.collection(db, 'pinyinDrafts', uid, 'slots'));
        return snapshot.docs.map(docSnap => ({id: docSnap.id, data: docSnap.data()})).filter(item => item.data.chartId === listChartId).map(item => metaFrom(item.data, item.id));
      } catch (error) { throw cloudError('load-failed', error); }
    },

    async getDraftAudio(slotId) {
      const snap = await fs.getDoc(draftRef(slotId));
      if (!snap.exists()) return null;
      try { return await st.getBlob(st.ref(storage, snap.data().storagePath)); }
      catch (error) { throw cloudError('audio-failed', error); }
    },

    async saveDraft(slotId, blob, meta = {}, {onProgress = () => {}} = {}) {
      const format = await inspectBlob(blob);
      if (format.container !== 'webm' || format.codec !== 'opus') throw cloudError('wrong-format');
      if (!blob.size || blob.size > MAX_TAKE_BYTES) throw cloudError('too-large');
      let p = pending.get(slotId);
      if (!p || p.blob !== blob) { p = {blob, versionId: newVersionId(now(), random), attempts: 0, uploaded: false, versionWritten: false}; pending.set(slotId, p); }
      const retry = p.attempts++ > 0;
      const path = audioPath(chartId, slotId, p.versionId);
      const ref = st.ref(storage, path);
      const durationMs = Math.round(meta.durationMs || 0);

      // 1. Upload once. Only a RETRY checks whether an earlier attempt already stored the object (a first attempt has a
      //    brand-new versionId, so the object cannot exist yet).
      if (!p.uploaded && retry) {
        try { await withTimeout(st.getMetadata(ref), operationTimeoutMs, 'offline'); p.uploaded = true; }
        catch (error) { if (error?.code === 'offline') throw error; if (error?.code !== 'storage/object-not-found') throw cloudError('upload-failed', error); }
      }
      if (!p.uploaded) {
        await upload(ref, blob, {
          contentType: STORED_MIME_TYPE, cacheControl: DRAFT_CACHE_CONTROL,
          customMetadata: {ownerUid: uid, slotId, versionId: p.versionId, durationMs: String(durationMs), container: 'webm', codec: 'opus', recorder: RECORDER_ID}
        }, onProgress);
        p.uploaded = true;
      }

      // 2. One batch: the immutable version record (unless a retry already wrote it) and the draft pointer.
      const common = {schemaVersion: 1, chartId, slotId, storagePath: path, mimeType: STORED_MIME_TYPE, container: 'webm', codec: 'opus', sizeBytes: blob.size, durationMs};
      try {
        const versionRef = fs.doc(db, 'pinyinAudioVersions', p.versionId);
        if (!p.versionWritten && retry) p.versionWritten = (await withTimeout(fs.getDoc(versionRef), operationTimeoutMs, 'offline')).exists();
        const batch = fs.writeBatch(db);
        if (!p.versionWritten) batch.set(versionRef, {...common, versionId: p.versionId, ownerUid: uid, createdAt: fs.serverTimestamp()});
        batch.set(draftRef(slotId), {...common, versionId: p.versionId, contentVersion, ownerUid: uid, updatedAt: fs.serverTimestamp()});
        await withTimeout(batch.commit(), operationTimeoutMs, 'offline');
      } catch (error) { throw error?.code === 'offline' ? error : cloudError(error?.code === 'permission-denied' ? 'save-refused' : 'save-failed', error); }
      pending.delete(slotId);
      return {...metaFrom({...common, versionId: p.versionId}, slotId), recordedAt: new Date(now()).toISOString()};
    },

    // Removes this teacher's draft pointer only. The object and its version record stay (cleanup is a reviewed script).
    async deleteDraft(slotId) {
      pending.delete(slotId);
      await fs.deleteDoc(draftRef(slotId));
    },

    // The published chart (read-only), for "Published r{n}" and "Draft differs from published" labels.
    async loadPublished(publishedChartId = chartId) {
      try {
        const snap = await fs.getDoc(fs.doc(db, 'pinyinPublished', publishedChartId));
        return snap.exists() ? snap.data() : null;
      } catch { return null; }
    },

    // Publication history, newest first (teachers only; the rules deny students).
    async listPublications(historyChartId = chartId) {
      try {
        const snapshot = await fs.getDocs(fs.collection(db, 'pinyinPublications'));
        return snapshot.docs.map(docSnap => docSnap.data()).filter(entry => entry.chartId === historyChartId).map(entry => ({
          revision: entry.revision, action: entry.action, sourceRevision: entry.sourceRevision ?? null, previousRevision: entry.previousRevision ?? null,
          publishedBy: entry.publishedBy, changedSlots: entry.changedSlots || [],
          publishedAt: entry.publishedAt?.toDate ? entry.publishedAt.toDate().toISOString() : null
        })).sort((a, b) => b.revision - a.revision);
      } catch (error) { throw cloudError('load-failed', error); }
    },

    // Trusted publication (Functions). `slots` maps slotId → this teacher's own draft versionId.
    publish({expectedRevision, slots, requestId}) { return callPublication('publishPinyinChart', {chartId, expectedRevision, slots, requestId}); },
    restore({fromRevision, expectedRevision, requestId}) { return callPublication('restorePinyinPublication', {chartId, fromRevision, expectedRevision, requestId}); },

    close() { pending.clear(); }
  };
}
