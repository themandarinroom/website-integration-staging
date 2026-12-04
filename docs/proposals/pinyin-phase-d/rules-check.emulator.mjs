// Phase D1 proposal check: the PROPOSED Pinyin rules (merged into the deployed Production rulesets) in the local
// Firebase emulators only (demo project, no network, nothing deployed). Not part of `npm test`.
// Run from this folder:
//   PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH firebase emulators:exec --only firestore,storage \
//     --project demo-pinyin --config firebase.emulator.json "node rules-check.emulator.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';

const project = process.env.GCLOUD_PROJECT || 'demo-pinyin';
const fsHost = process.env.FIRESTORE_EMULATOR_HOST, stHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
if (!fsHost || !stHost) throw new Error('Run inside `firebase emulators:exec --only firestore,storage`.');
if (!project.startsWith('demo-')) throw new Error('Emulator checks use a demo- project only.');
const bucket = `${project}.appspot.com`;
const docs = `http://${fsHost}/v1/projects/${project}/databases/(default)/documents`;
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (uid, verified = true) => `${b64({alg: 'none', typ: 'JWT'})}.${b64({iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid, email: `${uid}@example.test`, email_verified: verified, iat: 1, exp: 4102444800, auth_time: 1, firebase: {sign_in_provider: 'google.com'}})}.`;
const enc = v => typeof v === 'string' ? {stringValue: v} : typeof v === 'boolean' ? {booleanValue: v} : Number.isInteger(v) ? {integerValue: String(v)} : {mapValue: {fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]))}};
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, enc(v)]));
const auth = uid => uid ? {Authorization: `Bearer ${token(uid)}`} : {};
const fsReq = (method, path, uid, body) => fetch(`${docs}${path}`, {method, headers: {'Content-Type': 'application/json', ...auth(uid)}, body: body && JSON.stringify(body)});
const admin = (method, path, body) => fetch(`${docs}${path}`, {method, headers: {'Content-Type': 'application/json', Authorization: 'Bearer owner'}, body: body && JSON.stringify(body)});

const A = 'teacher-a', B = 'teacher-b', X = 'not-a-teacher';
const slot = 'initials--b--initial', vA = 'v1764800000000-0123abcd', vB = 'v1764800000001-89abcdef';
const audio = {mimeType: 'audio/webm;codecs=opus', container: 'webm', codec: 'opus', sizeBytes: 12000, durationMs: 1500};
const versionDoc = (uid, versionId, extra = {}) => ({schemaVersion: 1, versionId, chartId: 'initials', slotId: slot, storagePath: `pinyin/initials/${slot}/${versionId}.webm`, ...audio, ownerUid: uid, ...extra});
const draftDoc = (uid, versionId, extra = {}) => ({schemaVersion: 1, chartId: 'initials', slotId: slot, versionId, storagePath: `pinyin/initials/${slot}/${versionId}.webm`, ...audio, contentVersion: 'initials-v1', ownerUid: uid, ...extra});
const commit = (uid, writes) => fetch(`${docs}:commit`, {method: 'POST', headers: {'Content-Type': 'application/json', ...auth(uid)}, body: JSON.stringify({writes})});
const createWithTime = (path, data, timeField) => ({update: {name: `projects/${project}/databases/(default)/documents/${path}`, fields: fields(data)}, updateTransforms: [{fieldPath: timeField, setToServerValue: 'REQUEST_TIME'}]});
const saveDraftBatch = (uid, version, draft) => [
  {...createWithTime(`pinyinAudioVersions/${version.versionId}`, version, 'createdAt'), currentDocument: {exists: false}},
  createWithTime(`pinyinDrafts/${uid}/slots/${slot}`, draft, 'updatedAt')
];

// Storage emulator (Firebase v0 multipart upload, the same protocol as the Web SDK).
const object = (path) => `http://${stHost}/v0/b/${bucket}/o/${encodeURIComponent(path)}`;
function upload(uid, path, {contentType = 'audio/webm;codecs=opus', ownerUid = uid, bytes = 2048} = {}) {
  const boundary = 'pinyinboundary';
  const meta = JSON.stringify({name: path, contentType, metadata: {ownerUid}});
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`), Buffer.alloc(bytes, 1), Buffer.from(`\r\n--${boundary}--`)]);
  return fetch(`http://${stHost}/v0/b/${bucket}/o?name=${encodeURIComponent(path)}`, {method: 'POST', headers: {'X-Goog-Upload-Protocol': 'multipart', 'Content-Type': `multipart/related; boundary=${boundary}`, ...(uid ? {Authorization: `Firebase ${token(uid)}`} : {})}, body});
}
const storageGet = (uid, path) => fetch(object(path), {headers: uid ? {Authorization: `Firebase ${token(uid)}`} : {}});
const storageDelete = (uid, path) => fetch(object(path), {method: 'DELETE', headers: uid ? {Authorization: `Firebase ${token(uid)}`} : {}});
const allowed = r => r.status >= 200 && r.status < 300, denied = r => r.status === 403 || r.status === 401;

test('seed authorised teachers (admin bypass)', async () => {
  for (const uid of [A, B]) assert(allowed(await admin('PATCH', `/authorizedTeachers/${uid}`, {fields: fields({active: true})})));
});

test('Firestore: students (anonymous) can only get the published manifest', async () => {
  const getInitials = await fsReq('GET', '/pinyinPublished/initials');
  assert(getInitials.status === 404, `published get allowed (no document yet): ${getInitials.status}`);
  assert(denied(await fsReq('GET', '/pinyinPublished/finals')), 'unknown chart denied');
  assert(denied(await fsReq('GET', '/pinyinPublished')), 'listing denied');
  assert(denied(await fsReq('GET', `/pinyinDrafts/${A}/slots/${slot}`)), 'drafts denied');
  assert(denied(await fsReq('GET', `/pinyinAudioVersions/${vA}`)), 'versions denied');
  assert(denied(await fsReq('GET', '/pinyinPublications/initials--r1')), 'history denied');
  assert(denied(await commit(null, saveDraftBatch(A, versionDoc(A, vA), draftDoc(A, vA)))), 'anonymous writes denied');
});

test('Firestore: a teacher saves a version + draft atomically; replacement and deletion behave', async () => {
  assert(allowed(await commit(A, saveDraftBatch(A, versionDoc(A, vA), draftDoc(A, vA)))), 'save draft');
  assert(allowed(await fsReq('GET', `/pinyinDrafts/${A}/slots/${slot}`, A)), 'owner reads own draft');
  assert(allowed(await fsReq('GET', `/pinyinAudioVersions/${vA}`, A)), 'owner reads own version');
  assert.equal((await fsReq('GET', '/pinyinAudioVersions/v1764800009999-0123abcd', A)).status, 404, 'a teacher sees not-found for a missing version (retry check)');
  assert(denied(await fsReq('GET', '/pinyinAudioVersions/v1764800009999-0123abcd', X)), 'non-teachers get no existence information');
  const vA2 = 'v1764800000002-0123abce';
  assert(allowed(await commit(A, saveDraftBatch(A, versionDoc(A, vA2), draftDoc(A, vA2)))), 'replace draft with a new version');
  assert(denied(await commit(A, [{update: {name: `projects/${project}/databases/(default)/documents/pinyinAudioVersions/${vA}`, fields: fields({...versionDoc(A, vA), createdAt: 'x'})}}])), 'versions are immutable');
  assert(denied(await fsReq('DELETE', `/pinyinAudioVersions/${vA}`, A)), 'versions cannot be deleted by clients');
  assert(allowed(await fsReq('DELETE', `/pinyinDrafts/${A}/slots/${slot}`, A)), 'owner may delete own draft pointer');
});

test('Firestore: drafts are private to their teacher; invalid drafts are refused', async () => {
  assert(allowed(await commit(A, saveDraftBatch(A, versionDoc(A, 'v1764800000003-0123abcf'), draftDoc(A, 'v1764800000003-0123abcf')))));
  assert(denied(await fsReq('GET', `/pinyinDrafts/${A}/slots/${slot}`, B)), 'another teacher cannot read');
  assert(denied(await fsReq('GET', `/pinyinAudioVersions/v1764800000003-0123abcf`, B)), 'another teacher cannot read the version');
  assert(denied(await commit(B, [createWithTime(`pinyinDrafts/${A}/slots/${slot}`, draftDoc(A, vB), 'updatedAt')])), 'cannot write into another teacher’s drafts');
  assert(denied(await commit(B, [createWithTime(`pinyinDrafts/${B}/slots/${slot}`, draftDoc(B, 'v1764800000003-0123abcf'), 'updatedAt')])), 'cannot point at another teacher’s version');
  assert(denied(await commit(X, saveDraftBatch(X, versionDoc(X, vB), draftDoc(X, vB)))), 'signed-in non-teacher denied');
  assert(denied(await commit(B, saveDraftBatch(B, versionDoc(B, vB, {mimeType: 'audio/mp4', container: 'mp4', codec: 'aac'}), draftDoc(B, vB, {mimeType: 'audio/mp4', container: 'mp4', codec: 'aac'})))), 'MP4/AAC refused (WebM/Opus standard)');
  assert(denied(await commit(B, saveDraftBatch(B, versionDoc(B, vB, {storagePath: 'pinyin/initials/x/y.webm'}), draftDoc(B, vB)))), 'wrong storage path refused');
  assert(denied(await commit(B, saveDraftBatch(B, versionDoc(B, vB, {sizeBytes: 2_000_000}), draftDoc(B, vB, {sizeBytes: 2_000_000})))), 'oversize refused');
  assert(denied(await commit(B, [createWithTime(`pinyinDrafts/${B}/slots/${slot}`, draftDoc(B, 'v1764800000009-00000000'), 'updatedAt')])), 'draft without an existing version refused');
});

test('Firestore: only Functions publish; teachers read history; existing rules unchanged', async () => {
  assert(denied(await fsReq('PATCH', '/pinyinPublished/initials', A, {fields: fields({schemaVersion: 1})})), 'teachers cannot write the manifest directly');
  assert(denied(await fsReq('PATCH', '/pinyinPublications/initials--r1', A, {fields: fields({schemaVersion: 1})})), 'teachers cannot write history');
  assert((await fsReq('GET', '/pinyinPublications/initials--r1', A)).status === 404, 'teachers may read history (none yet)');
  assert(denied(await fsReq('PATCH', '/vocabularyTeacherVoices/x--y', null, {fields: fields({setId: 'x'})})), 'regression: Teacher Voice writes still need a teacher');
  assert(denied(await fsReq('GET', '/units/some-unit')), 'regression: Units stay teacher-only');
});

test('Storage: immutable WebM/Opus objects, owner-only reads, no client delete', async () => {
  const path = `pinyin/initials/${slot}/${vA}.webm`;
  assert(allowed(await upload(A, path)), 'teacher uploads own WebM/Opus');
  assert(denied(await upload(A, path)), 'no overwrite of an existing object');
  assert(denied(await upload(A, `pinyin/initials/${slot}/v1764800000004-0123abcd.webm`, {ownerUid: B})), 'cannot claim another owner');
  assert(denied(await upload(A, `pinyin/initials/${slot}/v1764800000005-0123abcd.webm`, {contentType: 'audio/mp4'})), 'MP4 refused');
  assert(denied(await upload(A, `pinyin/initials/${slot}/v1764800000006-0123abcd.webm`, {bytes: 1024 * 1024 + 1})), 'oversize refused');
  assert(denied(await upload(A, `pinyin/initials/${slot}/not-a-version.webm`)), 'bad file name refused');
  assert(denied(await upload(X, `pinyin/initials/${slot}/v1764800000007-0123abcd.webm`)), 'non-teacher refused');
  assert(denied(await upload(null, `pinyin/initials/${slot}/v1764800000008-0123abcd.webm`)), 'anonymous refused');
  assert(allowed(await storageGet(A, path)), 'owner reads own object');
  assert(denied(await storageGet(B, path)), 'another teacher cannot read it');
  assert(denied(await storageGet(null, path)), 'anonymous cannot read without a token');
  assert(denied(await storageDelete(A, path)), 'clients never delete');
  assert.equal((await storageGet(A, `pinyin/initials/${slot}/v1764800000099-0123abcd.webm`)).status, 404, 'a teacher sees not-found for a missing object (retry check)');
  assert(denied(await storageGet(X, `pinyin/initials/${slot}/v1764800000099-0123abcd.webm`)), 'non-teachers get no existence information');
  assert(denied(await storageGet(null, 'units/u1/l1/worked-example-a.webp')), 'regression: worked examples stay teacher-only');
});
