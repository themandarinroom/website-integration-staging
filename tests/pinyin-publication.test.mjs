// Pinyin Phase D3 (website side): Review & Publish logic, the store's calls to the trusted publication Functions, and
// the consistency of the chart copy used by the Functions. The Functions themselves are tested in the Vocabulary
// Library worktree (functions-pinyin/test: unit + local emulators).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewChart, draftProblem, reviewKey, newRequestId, describeHistoryEntry} from '../dist/pinyin-recorder/review-model.mjs';
import {createCloudDraftStore} from '../dist/pinyin-recorder/cloud-draft-store.mjs';
import {tasksFor} from '../dist/pinyin-recorder/recording-tasks.mjs';
import {pinyinChartsJson} from '../scripts/export-pinyin-charts.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tasks = tasksFor('initials');
let n = 0;
const draft = (slotId, over = {}) => ({slotId, versionId: `v${String(1764900000000 + n++)}-${'0'.repeat(7)}${n % 10}`, mimeType: 'audio/webm;codecs=opus', sizeBytes: 12000, durationMs: 1500, ...over});
const allDrafts = () => new Map(tasks.map(task => [task.id, draft(task.id)]));
const manifestFrom = (drafts, revision = 1) => ({revision, recordings: Object.fromEntries([...drafts].map(([slotId, d]) => [slotId, {versionId: d.versionId, url: `https://example.test/${d.versionId}`, mimeType: d.mimeType, durationMs: d.durationMs, sizeBytes: d.sizeBytes}]))});

test('first publication: ready only with all 46 valid drafts', () => {
  const drafts = allDrafts();
  const ready = reviewChart({tasks, drafts});
  assert.equal(ready.ready, true);
  assert.deepEqual([ready.counts.total, ready.counts.complete, ready.counts.new, ready.nextRevision], [46, 46, 46, 1]);
  assert.equal(Object.keys(ready.selection).length, 46);
  assert.deepEqual(ready.roles, {initial: {done: 23, total: 23}, example: {done: 23, total: 23}});

  drafts.delete('initials--w--example');
  drafts.delete('initials--b--initial');
  const blocked = reviewChart({tasks, drafts});
  assert.equal(blocked.ready, false);
  assert.equal(blocked.counts.missing, 2);
  assert.match(blocked.blockers[0], /2 recordings missing/);
  assert.equal(blocked.firstIncomplete, 'initials--b--initial', 'the first incomplete slot in recording order');
  assert.deepEqual(blocked.roles.initial, {done: 22, total: 23});
});

test('invalid drafts block publication and are named', () => {
  assert.equal(draftProblem(draft('x', {mimeType: 'audio/mp4'})), 'not WebM/Opus');
  assert.equal(draftProblem(draft('x', {sizeBytes: 2 * 1024 * 1024})), 'file size');
  assert.equal(draftProblem(draft('x', {durationMs: 100})), 'length');
  assert.equal(draftProblem(draft('x', {versionId: 'local-1'})), 'not a cloud draft');
  const drafts = allDrafts();
  drafts.set('initials--p--initial', draft('initials--p--initial', {mimeType: 'audio/mp4'}));
  const review = reviewChart({tasks, drafts});
  assert.equal(review.ready, false);
  assert.equal(review.counts.invalid, 1);
  assert.equal(review.firstIncomplete, 'initials--p--initial');
  assert.equal(review.selection['initials--p--initial'], undefined, 'an invalid draft is never selected');
});

test('updating one recording: only the replaced slot is selected; the other 45 carry over', () => {
  const drafts = allDrafts();
  const published = manifestFrom(drafts, 3);
  const unchanged = reviewChart({tasks, drafts, published});
  assert.equal(unchanged.ready, false);
  assert.match(unchanged.blockers[0], /Nothing new to publish/);
  drafts.set('initials--zh--example', draft('initials--zh--example'));
  const review = reviewChart({tasks, drafts, published});
  assert.equal(review.ready, true);
  assert.deepEqual(Object.keys(review.selection), ['initials--zh--example']);
  assert.deepEqual([review.counts.replaced, review.counts.unchanged, review.nextRevision], [1, 45, 4]);
});

test('another teacher (no drafts) sees the published chart as complete and nothing to publish', () => {
  const published = manifestFrom(allDrafts(), 2);
  const review = reviewChart({tasks, drafts: new Map(), published});
  assert.deepEqual([review.counts.complete, review.counts.published, review.ready], [46, 46, false]);
  const mine = new Map([['initials--b--initial', draft('initials--b--initial')]]);
  const contribution = reviewChart({tasks, drafts: mine, published});
  assert.equal(contribution.ready, true, 'one own draft plus 45 published recordings is a complete chart');
  assert.deepEqual(Object.keys(contribution.selection), ['initials--b--initial']);
});

test('request IDs: one per review, stable key, safe format', () => {
  const a = reviewKey('initials', 2, {'initials--p--initial': 'v2', 'initials--b--initial': 'v1'});
  const b = reviewKey('initials', 2, {'initials--b--initial': 'v1', 'initials--p--initial': 'v2'});
  assert.equal(a, b, 'the key ignores selection order');
  assert.notEqual(a, reviewKey('initials', 3, {'initials--b--initial': 'v1', 'initials--p--initial': 'v2'}));
  assert.match(newRequestId(), /^pub-[0-9a-f]{24}$/);
  assert.match(newRequestId(), /^[A-Za-z0-9_-]{8,64}$/, 'matches the server pattern');
});

test('history entries: active revision and restore availability', () => {
  const entry = describeHistoryEntry({revision: 2, action: 'publish', previousRevision: 1, changedSlots: ['a'], publishedBy: 'me'}, {uid: 'me', activeRevision: 3});
  assert.deepEqual([entry.what, entry.who, entry.active, entry.canRestore], ['Published 1 change', 'you', false, true]);
  const restored = describeHistoryEntry({revision: 3, action: 'restore', sourceRevision: 1, publishedBy: 'other'}, {uid: 'me', activeRevision: 3});
  assert.deepEqual([restored.what, restored.who, restored.active, restored.canRestore], ['Restored r1', 'another teacher', true, false]);
});

function fakeServices({respond}) {
  const calls = [];
  const docs = new Map();
  return {
    calls, docs,
    services: {
      db: {}, storage: {},
      firestoreSdk: {
        doc: (db, ...s) => ({path: s.join('/')}), collection: (db, ...s) => ({path: s.join('/')}),
        async getDoc(ref) { const d = docs.get(ref.path); return {exists: () => Boolean(d), data: () => d}; },
        async getDocs(col) { return {docs: [...docs].filter(([p]) => p.startsWith(`${col.path}/`)).map(([, d]) => ({data: () => d}))}; }
      },
      storageSdk: {},
      functions: {region: 'australia-southeast1'},
      functionsSdk: {httpsCallable: (functions, name, options) => async data => { calls.push({name, data, options}); return {data: await respond(name, data)}; }}
    }
  };
}

test('cloud store: publish and restore go to the trusted callables with the reviewed selection', async () => {
  const fake = fakeServices({respond: async (name, data) => ({chartId: 'initials', revision: name === 'publishPinyinChart' ? data.expectedRevision + 1 : 5, action: name})});
  const store = createCloudDraftStore({services: fake.services, uid: 'me'});
  const out = await store.publish({expectedRevision: 2, slots: {'initials--b--initial': 'v1764900000000-00000000'}, requestId: 'pub-abc12345'});
  assert.equal(out.revision, 3);
  assert.deepEqual(fake.calls[0], {name: 'publishPinyinChart', data: {chartId: 'initials', expectedRevision: 2, slots: {'initials--b--initial': 'v1764900000000-00000000'}, requestId: 'pub-abc12345'}, options: {timeout: 70_000}});
  await store.restore({fromRevision: 1, expectedRevision: 4, requestId: 'pub-def12345'});
  assert.deepEqual(fake.calls[1].data, {chartId: 'initials', fromRevision: 1, expectedRevision: 4, requestId: 'pub-def12345'});
});

test('cloud store: server refusals keep their message; no answer means "unconfirmed" (safe to retry)', async () => {
  const fail = error => fakeServices({respond: async () => { throw error; }});
  const stale = createCloudDraftStore({services: fail(Object.assign(new Error('The published chart changed since you reviewed it.'), {code: 'functions/aborted', details: {currentRevision: 4}})).services, uid: 'me'});
  await assert.rejects(stale.publish({expectedRevision: 3, slots: {}, requestId: 'pub-x1234567'}), error => error.code === 'aborted' && /changed since/.test(error.message) && error.details.currentRevision === 4);
  const missing = createCloudDraftStore({services: fail(Object.assign(new Error('2 of 46 recordings are missing.'), {code: 'functions/failed-precondition', details: {missing: ['a', 'b']}})).services, uid: 'me'});
  await assert.rejects(missing.publish({expectedRevision: 0, slots: {}, requestId: 'pub-x1234567'}), error => error.code === 'failed-precondition' && error.details.missing.length === 2);
  for (const code of ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal']) {
    const offline = createCloudDraftStore({services: fail(Object.assign(new Error('x'), {code})).services, uid: 'me'});
    await assert.rejects(offline.publish({expectedRevision: 0, slots: {}, requestId: 'pub-x1234567'}), error => error.code === 'unconfirmed' && /retry safely/.test(error.message));
  }
  const noSdk = createCloudDraftStore({services: {...fakeServices({respond: async () => ({})}).services, functionsSdk: null}, uid: 'me'});
  await assert.rejects(noSdk.publish({expectedRevision: 0, slots: {}, requestId: 'pub-x1234567'}), error => error.code === 'unavailable');
});

test('cloud store: publication history is read newest first and filtered to the chart', async () => {
  const fake = fakeServices({respond: async () => ({})});
  fake.docs.set('pinyinPublications/initials--r1', {chartId: 'initials', revision: 1, action: 'publish', previousRevision: null, publishedBy: 'a', changedSlots: ['x'], publishedAt: {toDate: () => new Date('2026-12-06T01:00:00Z')}});
  fake.docs.set('pinyinPublications/initials--r2', {chartId: 'initials', revision: 2, action: 'restore', sourceRevision: 1, previousRevision: 1, publishedBy: 'b', changedSlots: []});
  fake.docs.set('pinyinPublications/finals--r1', {chartId: 'finals', revision: 1, action: 'publish'});
  const list = await createCloudDraftStore({services: fake.services, uid: 'me'}).listPublications();
  assert.deepEqual(list.map(entry => [entry.revision, entry.action]), [[2, 'restore'], [1, 'publish']]);
  assert.equal(list[1].publishedAt, '2026-12-06T01:00:00.000Z');
  assert.equal(list[0].sourceRevision, 1);
});

test('recorder page: Functions SDK version matches the site, CSP allows the callables and published audio only', () => {
  const app = fs.readFileSync(path.join(root, 'dist/pinyin-recorder/recorder-app.mjs'), 'utf8');
  const shared = fs.readFileSync(path.join(root, 'dist/unit-viewer/firebase.js'), 'utf8');
  assert.equal(app.match(/FIREBASE_VERSION = '([\d.]+)'/)[1], shared.match(/FIREBASE_VERSION = "([\d.]+)"/)[1]);
  assert.match(app, /getFunctions\(services\.app, FUNCTIONS_REGION\)/);
  assert.match(app, /FUNCTIONS_REGION = 'australia-southeast1'/);
  const html = fs.readFileSync(path.join(root, 'dist/pinyin-recorder.html'), 'utf8');
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /media-src 'self' blob: https:\/\/firebasestorage\.googleapis\.com;/);
  assert.match(csp, /connect-src 'self' https:\/\/\*\.googleapis\.com https:\/\/\*\.cloudfunctions\.net https:\/\/\*\.run\.app /);
  assert.match(csp, /form-action 'none'/);
});

test('the Functions chart copy matches the content registry (46 slots, same order)', () => {
  const generated = JSON.parse(pinyinChartsJson());
  assert.equal(generated.charts.initials.slots.length, 46);
  assert.deepEqual(generated.charts.initials.slots, tasks.map(task => task.id));
  assert.equal(generated.charts.initials.contentVersion, 'initials-v1');
  const dir = process.env.PINYIN_FUNCTIONS_DIR || path.join(root, '../vocabularylibrary-pinyin-fns/functions-pinyin');
  const copy = path.join(dir, 'charts.json');
  if (!fs.existsSync(copy)) return;   // the Functions worktree is a sibling checkout; without it only the export is checked
  assert.equal(fs.readFileSync(copy, 'utf8'), pinyinChartsJson(), `${copy} is out of date: run node scripts/export-pinyin-charts.mjs ${copy}`);
});
