// Pinyin Phase D2: cloud draft store against an in-memory fake of the Firebase Web SDK (no network, no Firebase).
// The real SDK, the proposed rules and the emulators are exercised by the D2 emulator browser check (see report).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudDraftStore, newVersionId, audioPath, DRAFT_CACHE_CONTROL} from '../dist/pinyin-recorder/cloud-draft-store.mjs';
import {createRecorderSession} from '../dist/pinyin-recorder/recorder-session.mjs';
import {tasksFor} from '../dist/pinyin-recorder/recording-tasks.mjs';

const webmBytes = (size = 3000) => { const b = new Uint8Array(size); b.set([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84]); b.set(Buffer.from('webm'), 8); b.set(Buffer.from('A_OPUS'), 60); b.set(Buffer.from('OpusHead'), 90); return b; };
const webm = (size) => new Blob([webmBytes(size)], {type: 'audio/webm;codecs=opus'});
const mp4 = () => new Blob([new Uint8Array([0, 0, 0, 0x24, ...Buffer.from('ftypisommp4a'), ...new Uint8Array(200)])], {type: 'audio/mp4'});

function fakeFirebase({failUpload = () => false, failCommit = () => false} = {}) {
  const docs = new Map(), objects = new Map(), log = {uploads: [], commits: 0, deletesObject: 0, downloadUrls: 0, metadataChecks: 0};
  const TS = {serverTimestamp: true};
  const firestoreSdk = {
    doc: (db, ...segments) => ({path: segments.join('/')}),
    collection: (db, ...segments) => ({path: segments.join('/')}),
    serverTimestamp: () => TS,
    async getDoc(ref) { const d = docs.get(ref.path); return {exists: () => Boolean(d), data: () => d}; },
    async getDocs(col) { return {docs: [...docs].filter(([p]) => p.startsWith(col.path + '/') && !p.slice(col.path.length + 1).includes('/')).map(([p, d]) => ({id: p.split('/').pop(), data: () => d}))}; },
    writeBatch() { const ops = []; return {set: (ref, data) => ops.push([ref.path, data]), async commit() { log.commits++; if (failCommit()) throw Object.assign(new Error('offline'), {code: 'unavailable'}); for (const [p, d] of ops) { if (p.startsWith('pinyinAudioVersions/') && docs.has(p)) throw new Error('version is immutable'); docs.set(p, d); } }}; },
    async deleteDoc(ref) { docs.delete(ref.path); }
  };
  const storageSdk = {
    ref: (storage, path) => ({fullPath: path}),
    async getMetadata(ref) { log.metadataChecks++; const o = objects.get(ref.fullPath); if (!o) throw Object.assign(new Error('nf'), {code: 'storage/object-not-found'}); return o.metadata; },
    uploadBytesResumable(ref, blob, metadata) {
      log.uploads.push({path: ref.fullPath, metadata});
      const handlers = {};
      const task = {cancel() {}, on(evt, next, error, complete) {
        queueMicrotask(() => {
          next({bytesTransferred: blob.size / 2, totalBytes: blob.size});
          if (failUpload(ref.fullPath)) { error(Object.assign(new Error('network'), {code: 'storage/retry-limit-exceeded'})); return; }
          if (objects.has(ref.fullPath)) { error(Object.assign(new Error('exists'), {code: 'storage/unauthorized'})); return; }   // rules: create-only
          objects.set(ref.fullPath, {blob, metadata}); next({bytesTransferred: blob.size, totalBytes: blob.size}); complete();
        });
      }};
      return task;
    },
    async getBlob(ref) { const o = objects.get(ref.fullPath); if (!o) throw new Error('nf'); return o.blob; },
    deleteObject() { log.deletesObject++; }, getDownloadURL() { log.downloadUrls++; }
  };
  return {services: {db: {}, storage: {}, firestoreSdk, storageSdk}, docs, objects, log, TS};
}
let tick = 1764900000000;
const store = (fb, uid = 'teacher-a', extra = {}) => createCloudDraftStore({services: fb.services, uid, now: () => ++tick, random: () => new Uint8Array([1, 2, 3, tick % 256]), ...extra});
const slot = 'initials--b--initial';

test('version IDs and paths follow the D1 design', () => {
  assert.match(newVersionId(1764900000000, () => new Uint8Array([0xde, 0xad, 0xbe, 0xef])), /^v1764900000000-deadbeef$/);
  assert.equal(audioPath('initials', slot, 'v1-x'), 'pinyin/initials/initials--b--initial/v1-x.webm');
});

test('save: immutable WebM object with owner metadata, then one batch (version + private draft)', async () => {
  const fb = fakeFirebase(), s = store(fb);
  const progress = [];
  const meta = await s.saveDraft(slot, webm(), {durationMs: 1532.4}, {onProgress: p => progress.push(p)});
  assert.equal(fb.log.uploads.length, 1);
  const up = fb.log.uploads[0];
  assert.match(up.path, /^pinyin\/initials\/initials--b--initial\/v\d{13}-[0-9a-f]{8}\.webm$/);
  assert.equal(up.metadata.contentType, 'audio/webm;codecs=opus');
  assert.equal(up.metadata.cacheControl, DRAFT_CACHE_CONTROL);
  assert.deepEqual(up.metadata.customMetadata, {ownerUid: 'teacher-a', slotId: slot, versionId: meta.versionId, durationMs: '1532', container: 'webm', codec: 'opus', recorder: 'pinyin-recorder/1'});
  const version = fb.docs.get(`pinyinAudioVersions/${meta.versionId}`), draft = fb.docs.get(`pinyinDrafts/teacher-a/slots/${slot}`);
  assert.deepEqual(Object.keys(version).sort(), ['chartId', 'codec', 'container', 'createdAt', 'durationMs', 'mimeType', 'ownerUid', 'schemaVersion', 'sizeBytes', 'slotId', 'storagePath', 'versionId']);
  assert.deepEqual(Object.keys(draft).sort(), ['chartId', 'codec', 'container', 'contentVersion', 'durationMs', 'mimeType', 'ownerUid', 'schemaVersion', 'sizeBytes', 'slotId', 'storagePath', 'updatedAt', 'versionId']);
  assert.equal(version.createdAt, fb.TS); assert.equal(draft.updatedAt, fb.TS);
  assert.equal(draft.storagePath, up.path); assert.equal(draft.versionId, meta.versionId);
  assert.equal(meta.storage, 'cloud'); assert.equal(meta.durationMs, 1532);
  assert(progress.length >= 2 && progress.at(-1) === 100);
  assert.equal(fb.log.commits, 1);
  assert.deepEqual((await s.listDrafts('initials')).map(d => d.slotId), [slot]);
  assert.equal((await s.getDraftAudio(slot)).size, 3000);
  assert.equal(fb.log.downloadUrls, 0, 'drafts are read through the rules-enforced SDK, never a download URL');
});

test('only WebM/Opus bytes are accepted; nothing is uploaded otherwise', async () => {
  const fb = fakeFirebase(), s = store(fb);
  await assert.rejects(s.saveDraft(slot, mp4(), {durationMs: 1000}), e => e.code === 'wrong-format');
  await assert.rejects(s.saveDraft(slot, new Blob([new Uint8Array(500)], {type: 'audio/webm;codecs=opus'}), {durationMs: 1000}), e => e.code === 'wrong-format', 'a WebM label alone is not enough');
  await assert.rejects(s.saveDraft(slot, webm(2 * 1024 * 1024), {durationMs: 1000}), e => e.code === 'too-large');
  assert.equal(fb.log.uploads.length, 0);
});

test('failed upload: error, take kept by caller; retry reuses the same version ID', async () => {
  let fail = true;
  const fb = fakeFirebase({failUpload: () => fail}), s = store(fb), take = webm();
  await assert.rejects(s.saveDraft(slot, take, {durationMs: 1200}), e => e.code === 'upload-failed' && /still here/.test(e.message));
  fail = false;
  const meta = await s.saveDraft(slot, take, {durationMs: 1200});
  assert.equal(fb.log.uploads.length, 2);
  assert.equal(fb.log.uploads[0].path, fb.log.uploads[1].path, 'same versionId on retry');
  assert.equal(fb.objects.size, 1); assert(fb.docs.has(`pinyinDrafts/teacher-a/slots/${slot}`));
  assert.equal(meta.versionId, fb.log.uploads[0].metadata.customMetadata.versionId);
});

test('upload succeeded but metadata failed: retry does not upload again and completes the batch', async () => {
  let fail = true;
  const fb = fakeFirebase({failCommit: () => fail}), s = store(fb), take = webm();
  await assert.rejects(s.saveDraft(slot, take, {durationMs: 1200}), e => e.code === 'save-failed');
  assert.equal(fb.objects.size, 1); assert(!fb.docs.has(`pinyinDrafts/teacher-a/slots/${slot}`));
  fail = false;
  await s.saveDraft(slot, take, {durationMs: 1200});
  assert.equal(fb.log.uploads.length, 1, 'the existing object is detected (getMetadata) and not uploaded twice');
  assert(fb.docs.has(`pinyinDrafts/teacher-a/slots/${slot}`));
});

test('lost commit response: a retry does not rewrite the immutable version record', async () => {
  const fb = fakeFirebase(), s = store(fb), take = webm();
  const first = await s.saveDraft(slot, take, {durationMs: 1200});
  // Simulate: the next save of a NEW take whose first commit reached the server but whose response was lost.
  const take2 = webm(2500);
  let lose = true; const commit = fb.services.firestoreSdk.writeBatch;
  fb.services.firestoreSdk.writeBatch = () => { const b = commit(); const c = b.commit; b.commit = async () => { await c(); if (lose) { lose = false; throw new Error('response lost'); } }; return b; };
  await assert.rejects(s.saveDraft(slot, take2, {durationMs: 900}), e => e.code === 'save-failed');
  const second = await s.saveDraft(slot, take2, {durationMs: 900});
  assert.notEqual(second.versionId, first.versionId);
  assert.equal(fb.docs.get(`pinyinDrafts/teacher-a/slots/${slot}`).versionId, second.versionId);
});

test('replacing and removing drafts never deletes objects or versions', async () => {
  const fb = fakeFirebase(), s = store(fb);
  const a = await s.saveDraft(slot, webm(), {durationMs: 1200});
  const b = await s.saveDraft(slot, webm(2800), {durationMs: 1300});
  assert.notEqual(a.versionId, b.versionId);
  assert.equal(fb.objects.size, 2, 'the earlier object (possibly published) is untouched');
  await s.deleteDraft(slot);
  assert(!fb.docs.has(`pinyinDrafts/teacher-a/slots/${slot}`));
  assert(fb.docs.has(`pinyinAudioVersions/${a.versionId}`) && fb.docs.has(`pinyinAudioVersions/${b.versionId}`));
  assert.equal(fb.objects.size, 2); assert.equal(fb.log.deletesObject, 0);
});

test('drafts are per teacher; resume on another computer = same account sees its drafts', async () => {
  const fb = fakeFirebase();
  await store(fb, 'teacher-a').saveDraft(slot, webm(), {durationMs: 1200});
  assert.equal((await store(fb, 'teacher-b').listDrafts('initials')).length, 0, 'another teacher sees none');
  assert.equal((await store(fb, 'teacher-a').listDrafts('initials')).length, 1, 'a new store (another computer) for the same uid resumes');
  assert.throws(() => createCloudDraftStore({services: fb.services, uid: ''}), e => e.code === 'no-account');
});

test('the published chart is read-only and only used for status', async () => {
  const fb = fakeFirebase(), s = store(fb);
  assert.equal(await s.loadPublished('initials'), null);
  fb.docs.set('pinyinPublished/initials', {revision: 2, recordings: {[slot]: {versionId: 'v1-x'}}});
  assert.equal((await s.loadPublished('initials')).revision, 2);
});

test('session with the cloud store: Save & Next advances only after upload AND metadata; failures keep the take', async () => {
  let failCommit = true;
  const fb = fakeFirebase({failCommit: () => failCommit});
  const s = store(fb);
  const tasks = tasksFor('initials');
  const recorder = {async start() {}, async stop() { return {blob: webm(), mimeType: 'audio/webm;codecs=opus', durationMs: 1400, size: 3000, container: 'webm', codec: 'opus'}; }, cancel() {}};
  const session = createRecorderSession({tasks, store: s, recorder, player: {async play() {}, stop() {}}});
  await session.load();
  await session.record(); await session.stop();
  await session.save({advance: true});
  let v = session.view();
  assert.equal(v.task.id, slot, 'stays on the slot'); assert(v.take, 'take kept'); assert.match(v.message.text, /draft could not be saved.*still here/);
  failCommit = false;
  await session.save({advance: true});
  v = session.view();
  assert.equal(v.task.id, 'initials--b--example'); assert.equal(v.progress.saved, 1);
  assert.match(v.message.text, /Saved b to your cloud drafts\. Next: ba ba\./);
  assert.equal(fb.log.uploads.length, 1);
  fb.docs.set('pinyinPublished/initials', {revision: 1, recordings: {[slot]: {versionId: 'v0000000000001-00000000'}}});
  await session.load();
  session.select(slot);
  v = session.view();
  assert.equal(v.published.revision, 1); assert.equal(v.published.differs, true, 'draft differs from the published recording');
  assert(v.publishedSlots.has(slot));
});

test('drafts are uploaded as private, no-store (never served from a shared browser cache)', () => {
  assert.equal(DRAFT_CACHE_CONTROL, 'private, no-store');
});

test('a first attempt does not check for an existing object; only a retry does', async () => {
  const fb = fakeFirebase(), s = store(fb);
  await s.saveDraft(slot, webm(), {durationMs: 1200});
  assert.equal(fb.log.metadataChecks, 0);
});

test('offline: a commit that never completes fails within the timeout and keeps the take; the retry finishes', async () => {
  const fb = fakeFirebase(), s = store(fb, 'teacher-a', {operationTimeoutMs: 50});
  const real = fb.services.firestoreSdk.writeBatch;
  let offline = true;
  fb.services.firestoreSdk.writeBatch = () => { const b = real(); const c = b.commit; b.commit = () => offline ? new Promise(() => {}) : c(); return b; };
  const take = webm();
  const started = Date.now();
  await assert.rejects(s.saveDraft(slot, take, {durationMs: 1200}), e => e.code === 'offline' && /still here/.test(e.message));
  assert(Date.now() - started < 2000, 'fails quickly instead of waiting for reconnect');
  offline = false;
  await s.saveDraft(slot, take, {durationMs: 1200});
  assert.equal(fb.log.uploads.length, 1, 'the uploaded object is reused on retry');
  assert(fb.docs.has(`pinyinDrafts/teacher-a/slots/${slot}`));
});
