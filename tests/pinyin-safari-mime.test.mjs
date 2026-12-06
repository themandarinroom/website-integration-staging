// D2.8 fix: Safari 18.4+ (WebKit) records genuine WebM/Opus but reports the type as 'audio/webm; codecs=opus' (with a
// space). The live Storage and Firestore rules accept only 'audio/webm' or 'audio/webm;codecs=opus', so every iPad
// upload was refused (403, storage/unauthorized). The cloud store now stores the canonical type after verifying the
// bytes. This fake applies the SAME exact-match rule as the deployed Staging rules (2d2bab3b / 0de770e6).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudDraftStore, STORED_MIME_TYPE} from '../dist/pinyin-recorder/cloud-draft-store.mjs';
import {createRecorderSession} from '../dist/pinyin-recorder/recorder-session.mjs';
import {tasksFor} from '../dist/pinyin-recorder/recording-tasks.mjs';

const RULE = /^audio\/webm(;codecs=opus)?$/;   // storage.pinyin-block.rules / firestore validPinyinAudioMeta
const webmBytes = (size = 3000) => { const b = new Uint8Array(size); b.set([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84]); b.set(Buffer.from('webm'), 8); b.set(Buffer.from('A_OPUS'), 60); b.set(Buffer.from('OpusHead'), 90); return b; };
const mp4Bytes = () => new Uint8Array([0, 0, 0, 0x24, ...Buffer.from('ftypisommp4a'), ...new Uint8Array(200)]);
const SAFARI = 'audio/webm; codecs=opus', CHROME = 'audio/webm;codecs=opus';
const slot = 'initials--b--initial';

function fakeFirebase({uploadError = null, commitError = null} = {}) {
  const docs = new Map(), objects = new Map(), log = {uploads: [], commits: []};
  const firestoreSdk = {
    doc: (db, ...s) => ({path: s.join('/')}), collection: (db, ...s) => ({path: s.join('/')}), serverTimestamp: () => ({serverTimestamp: true}),
    async getDoc(ref) { const d = docs.get(ref.path); return {exists: () => Boolean(d), data: () => d}; },
    async getDocs() { return {docs: []}; }, async deleteDoc(ref) { docs.delete(ref.path); },
    writeBatch() {
      const ops = [];
      return {set: (ref, data) => ops.push([ref.path, data]), async commit() {
        log.commits.push(ops.map(([p, d]) => [p, d.mimeType]));
        if (commitError) throw Object.assign(new Error('x'), {code: commitError});
        if (ops.some(([, d]) => !RULE.test(d.mimeType))) throw Object.assign(new Error('Missing or insufficient permissions.'), {code: 'permission-denied'});
        for (const [p, d] of ops) docs.set(p, d);
      }};
    }
  };
  const storageSdk = {
    ref: (st, path) => ({fullPath: path}),
    async getMetadata(ref) { const o = objects.get(ref.fullPath); if (!o) throw Object.assign(new Error('nf'), {code: 'storage/object-not-found'}); return o.metadata; },
    uploadBytesResumable(ref, blob, metadata) {
      log.uploads.push({path: ref.fullPath, contentType: metadata.contentType, blobType: blob.type});
      return {cancel() {}, on(evt, next, error, complete) {
        queueMicrotask(() => {
          if (uploadError) return error(Object.assign(new Error('x'), {code: uploadError}));
          // The SDK sends metadata.contentType when given, else the Blob's own type; the rule needs an exact match.
          if (!RULE.test(metadata.contentType ?? blob.type)) return error(Object.assign(new Error("User does not have permission to access 'pinyin/…'."), {code: 'storage/unauthorized'}));
          objects.set(ref.fullPath, {blob, metadata}); next({bytesTransferred: blob.size, totalBytes: blob.size}); complete();
        });
      }};
    },
    async getBlob(ref) { return objects.get(ref.fullPath).blob; }
  };
  return {services: {db: {}, storage: {}, firestoreSdk, storageSdk}, docs, objects, log};
}
let tick = 1765000000000;
const store = (fb) => createCloudDraftStore({services: fb.services, uid: 'teacher-a', now: () => ++tick, random: () => new Uint8Array([9, 8, 7, tick % 256])});

test('the canonical stored type is the required recording type, and the deployed rules accept it', () => {
  assert.equal(STORED_MIME_TYPE, CHROME);
  assert(RULE.test(STORED_MIME_TYPE));
  assert(!RULE.test(SAFARI), 'the deployed rules refuse the Safari spelling (the root cause)');
});

for (const label of [SAFARI, CHROME, 'audio/webm', 'audio/webm;codecs="opus"', '']) {
  test(`a verified WebM/Opus take labelled ${JSON.stringify(label)} is stored as ${CHROME}`, async () => {
    const fb = fakeFirebase(), s = store(fb);
    const meta = await s.saveDraft(slot, new Blob([webmBytes()], label ? {type: label} : {}), {durationMs: 1500});
    assert.equal(fb.log.uploads.length, 1);
    assert.equal(fb.log.uploads[0].contentType, CHROME, 'Storage contentType');
    for (const [, mime] of fb.log.commits[0]) assert.equal(mime, CHROME, 'Firestore version + draft mimeType');
    assert.equal(meta.mimeType, CHROME);
    assert.equal([...fb.objects.values()][0].metadata.customMetadata.codec, 'opus');
  });
}

test('the spelling is normalised only for verified bytes: an MP4 labelled as WebM is still refused before upload', async () => {
  const fb = fakeFirebase(), s = store(fb);
  await assert.rejects(s.saveDraft(slot, new Blob([mp4Bytes()], {type: SAFARI}), {durationMs: 1500}), e => e.code === 'wrong-format');
  await assert.rejects(s.saveDraft(slot, new Blob([mp4Bytes()], {type: 'audio/mp4'}), {durationMs: 1500}), e => e.code === 'wrong-format');
  assert.equal(fb.log.uploads.length, 0);
});

test('a refused upload says "permission", shows the Firebase code, and is not mistaken for a connection problem', async () => {
  const fb = fakeFirebase({uploadError: 'storage/unauthorized'}), s = store(fb);
  await assert.rejects(s.saveDraft(slot, new Blob([webmBytes()], {type: SAFARI}), {durationMs: 1500}), e => {
    assert.equal(e.code, 'upload-refused');
    assert.match(e.message, /refused the upload \(permission\).*still here.*\[storage\/unauthorized\]$/);
    assert.doesNotMatch(e.message, /connection/);
    return true;
  });
});

test('a network failure keeps the connection advice and also shows the code', async () => {
  const fb = fakeFirebase({uploadError: 'storage/retry-limit-exceeded'}), s = store(fb);
  await assert.rejects(s.saveDraft(slot, new Blob([webmBytes()], {type: CHROME}), {durationMs: 1500}),
    e => e.code === 'upload-failed' && /check the connection.*\[storage\/retry-limit-exceeded\]$/.test(e.message));
});

test('a refused Firestore save says "permission" with its code; an outage keeps the old wording', async () => {
  const refused = store(fakeFirebase({commitError: 'permission-denied'}));
  await assert.rejects(refused.saveDraft(slot, new Blob([webmBytes()], {type: CHROME}), {durationMs: 1500}),
    e => e.code === 'save-refused' && /refused to save the draft \(permission\).*still here.*\[permission-denied\]$/.test(e.message));
  const outage = store(fakeFirebase({commitError: 'unavailable'}));
  await assert.rejects(outage.saveDraft(slot, new Blob([webmBytes()], {type: CHROME}), {durationMs: 1500}),
    e => e.code === 'save-failed' && /draft could not be saved.*\[unavailable\]$/.test(e.message));
});

test('iPad flow: a Safari-labelled take is recorded, kept and saved (Save & Next advances)', async () => {
  const fb = fakeFirebase(), s = store(fb);
  const blob = new Blob([webmBytes()], {type: SAFARI});
  const recorder = {async start() {}, async stop() { return {blob, mimeType: SAFARI, durationMs: 1400, size: blob.size, container: 'webm', codec: 'opus'}; }, cancel() {}};
  const session = createRecorderSession({tasks: tasksFor('initials'), store: s, recorder, player: {play: async () => {}, stop() {}}});
  await session.load();
  await session.record(); await session.stop();
  assert(session.view().take, 'the take is kept for preview');
  await session.save({advance: true});
  const v = session.view();
  assert.equal(v.take, null); assert.equal(v.message.kind, 'success'); assert.notEqual(v.task.id, slot, 'advanced to the next slot');
  assert.equal(fb.log.uploads[0].contentType, CHROME);
});

test('if Storage still refuses (e.g. not authorised), the iPad take is kept and the message shows the code', async () => {
  const fb = fakeFirebase({uploadError: 'storage/unauthorized'}), s = store(fb);
  const blob = new Blob([webmBytes()], {type: SAFARI});
  const recorder = {async start() {}, async stop() { return {blob, mimeType: SAFARI, durationMs: 1400, size: blob.size, container: 'webm', codec: 'opus'}; }, cancel() {}};
  const session = createRecorderSession({tasks: tasksFor('initials'), store: s, recorder, player: {play: async () => {}, stop() {}}});
  await session.load(); await session.record(); await session.stop();
  await session.save({advance: true});
  const v = session.view();
  assert.equal(v.task.id, slot, 'stays on the slot'); assert(v.take, 'take kept');
  assert.match(v.message.text, /\[storage\/unauthorized\]/);
});
