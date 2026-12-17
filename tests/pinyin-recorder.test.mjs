// Pinyin v0.1 Phase C: teacher recording (local drafts). Pure modules are tested with fakes; the real microphone,
// MediaRecorder and IndexedDB are exercised by the browser tests (see the Phase C report), not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {RECORDING_SLOTS, INITIALS} from '../dist/pinyin/initials-content.mjs';
import {tasksFor, filterTasks, progress, adjacentId, nextMissingId, CHARTS, FILTERS, ROLE_LABELS} from '../dist/pinyin-recorder/recording-tasks.mjs';
import {chooseMimeType, audioExtension, mapGetUserMediaError, validateTake, createBrowserRecorder, inspectAudioFormat, MAX_TAKE_MS, REQUIRED_MIME_TYPE} from '../dist/pinyin-recorder/browser-recorder.mjs';
import {createDraftStore, createLocalDraftStore, memoryKv, localDbNameFor, LOCAL_DB_NAME} from '../dist/pinyin-recorder/draft-store.mjs';
import {createRecorderSession, createPreviewPlayer} from '../dist/pinyin-recorder/recorder-session.mjs';
import {PINYIN_RECORDER_AVAILABLE} from '../dist/pinyin-recorder/availability.mjs';
import {adminPanel} from '../dist/admin-session.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const recorderFiles = fs.readdirSync(path.join(root, 'dist/pinyin-recorder')).sort();
const code = file => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const tasks = tasksFor('initials');

// ---------- fakes ----------
const blob = (size = 2048, type = 'audio/webm;codecs=opus') => new Blob([new Uint8Array(size)], {type});
const WEBM = {container: 'webm', codec: 'opus'};
function fakeRecorder({failStart = null, result = () => ({blob: blob(), mimeType: 'audio/webm;codecs=opus', durationMs: 1400, size: 2048, ...WEBM})} = {}) {
  const calls = {start: 0, stop: 0, cancel: 0};
  let state = 'inactive';
  return {
    calls,
    async start() { calls.start++; await null; if (failStart) throw failStart; state = 'recording'; },
    async stop() { calls.stop++; state = 'inactive'; const r = result(); return r; },
    cancel() { calls.cancel++; state = 'inactive'; },
    get state() { return state; }
  };
}
function fakePlayer() {
  const calls = {play: 0, stop: 0};
  return {calls, async play(b, {onEnded}) { calls.play++; this.onEnded = onEnded; }, stop() { calls.stop++; }};
}
function session({kv = memoryKv(), recorder = fakeRecorder(), player = fakePlayer()} = {}) {
  const store = createDraftStore(kv);
  const views = [];
  const s = createRecorderSession({tasks, store, recorder, player, onChange: view => views.push(view)});
  return {s, store, recorder, player, views, kv};
}

// ---------- content registry reuse ----------
test('the recorder uses the accepted registry: the same 46 slot IDs and content, no second list', () => {
  assert.equal(tasks.length, 46);
  assert.deepEqual(tasks.map(t => t.id), RECORDING_SLOTS.map(s => s.id));
  for (const task of tasks) {
    const entry = INITIALS.find(e => e.initial === task.initial);
    assert.deepEqual([task.emoji, task.hanzi, task.pinyin, task.colour], [entry.emoji, entry.hanzi, entry.pinyin, entry.colour]);
    assert.equal(task.prompt, task.role === 'initial' ? entry.initial : entry.pinyin);
    assert.equal(task.roleLabel, ROLE_LABELS[task.role]);
  }
  for (const file of recorderFiles.filter(f => f.endsWith('.mjs'))) {
    const source = code(`dist/pinyin-recorder/${file}`);
    for (const word of ['爸爸', '苹果', '三明治', 'han bao bao', '\u{1F468}']) assert(!source.includes(word), `${file} must not copy content (${word})`);
  }
  assert.match(read('dist/pinyin-recorder/recording-tasks.mjs'), /from '\.\.\/pinyin\/initials-content\.mjs'/);
  assert.deepEqual(CHARTS.map(c => [c.id, c.available]), [['initials', true], ['finals', false], ['tones', false]]);
  assert.deepEqual(tasksFor('finals'), []);
});

test('recording sequence: b, 爸爸, p, 苹果, m, 妹妹 … w, 五', () => {
  assert.deepEqual(tasks.slice(0, 6).map(t => [t.role === 'initial' ? t.initial : t.hanzi]).flat(), ['b', '爸爸', 'p', '苹果', 'm', '妹妹']);
  assert.deepEqual([tasks.at(-2).initial, tasks.at(-1).hanzi], ['w', '五']);
  assert.deepEqual(tasks.map(t => t.position), Array.from({length: 46}, (_, i) => i + 1));
});

test('filters and progress', () => {
  const saved = new Set(['initials--b--initial', 'initials--b--example', 'initials--p--initial']);
  const has = id => saved.has(id);
  assert.deepEqual(FILTERS.map(f => f.id), ['all', 'initial', 'example', 'missing']);
  assert.equal(filterTasks(tasks, 'all', has).length, 46);
  assert(filterTasks(tasks, 'initial', has).every(t => t.role === 'initial') && filterTasks(tasks, 'initial', has).length === 23);
  assert(filterTasks(tasks, 'example', has).every(t => t.role === 'example') && filterTasks(tasks, 'example', has).length === 23);
  assert.equal(filterTasks(tasks, 'missing', has).length, 43);
  assert(!filterTasks(tasks, 'missing', has).some(t => saved.has(t.id)));
  assert.deepEqual(progress(tasks, has), {total: 46, saved: 3, remaining: 43, percent: 7});
  assert.deepEqual(progress(tasks, () => true), {total: 46, saved: 46, remaining: 0, percent: 100});
  assert.equal(adjacentId(tasks, 'initials--b--initial', 1), 'initials--b--example');
  assert.equal(adjacentId(tasks, 'initials--b--initial', -1), null);
  assert.equal(adjacentId(tasks, 'initials--w--example', 1), null);
  assert.equal(nextMissingId(tasks, 'initials--b--initial', has), 'initials--p--example');
  assert.equal(nextMissingId(tasks, 'initials--b--initial', () => true), null);
});

// ---------- browser recorder (fake MediaRecorder and microphone) ----------
function fakeMedia({denied = null, typeSupported = type => type === 'audio/webm;codecs=opus'} = {}) {
  const tracks = [];
  const log = {getUserMedia: 0, constraints: null};
  class Track extends EventTarget { constructor() { super(); this.readyState = 'live'; } stop() { this.readyState = 'ended'; } }
  class FakeMR extends EventTarget {
    static isTypeSupported(type) { return typeSupported(type); }
    constructor(stream, options) { super(); this.stream = stream; this.mimeType = options.mimeType || 'audio/webm'; this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; const e = new Event('dataavailable'); e.data = new Blob([new Uint8Array(1500)], {type: this.mimeType}); this.dispatchEvent(e); this.dispatchEvent(new Event('stop')); }
  }
  const mediaDevices = {async getUserMedia(constraints) { log.getUserMedia++; log.constraints = constraints; if (denied) throw denied; const t = new Track(); tracks.push(t); return {getTracks: () => [t]}; }};
  return {mediaDevices, FakeMR, tracks, log};
}

test('MIME choice, file extensions and error mapping', () => {
  assert.equal(REQUIRED_MIME_TYPE, 'audio/webm;codecs=opus');
  assert.equal(chooseMimeType(t => true), 'audio/webm;codecs=opus');
  assert.equal(chooseMimeType(t => t.startsWith('audio/mp4')), '', 'no MP4 fallback (WebM/Opus decision)');
  assert.equal(chooseMimeType(() => false), '');
  assert.equal(chooseMimeType(undefined), '');
  assert.equal(audioExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(audioExtension('audio/mp4'), 'm4a');
  assert.equal(audioExtension('audio/mp4;codecs=mp4a.40.2'), 'm4a');
  assert.equal(audioExtension(''), 'bin');
  assert.equal(mapGetUserMediaError({name: 'NotAllowedError', message: 'Permission denied'}), 'permission-denied');
  assert.equal(mapGetUserMediaError({name: 'NotAllowedError', message: 'Permission denied by permissions policy'}), 'blocked-by-policy');
  assert.equal(mapGetUserMediaError({name: 'NotFoundError'}), 'no-microphone');
  assert.equal(mapGetUserMediaError({name: 'NotReadableError'}), 'microphone-busy');
  assert.equal(mapGetUserMediaError({name: 'Weird'}), 'start-failed');
  assert.equal(validateTake({size: 0, durationMs: 1000, ...WEBM}), 'empty');
  assert.equal(validateTake({size: 900, durationMs: 1200, container: 'mp4', codec: 'aac'}), 'wrong-format');
  assert.equal(validateTake({size: 900, durationMs: 1200}), 'wrong-format', 'unknown bytes are never kept');
  assert.equal(validateTake({size: 900, durationMs: 120, ...WEBM}), 'too-short');
  assert.equal(validateTake({size: 900, durationMs: MAX_TAKE_MS + 5000, ...WEBM}), 'too-long');
  assert.equal(validateTake({size: 2_000_000, durationMs: 2000, ...WEBM}), 'too-large');
  assert.equal(validateTake({size: 900, durationMs: 1200, ...WEBM}), null);
});

test('microphone lifecycle: requested only on start, tracks released on stop, cancel and failure', async () => {
  const media = fakeMedia();
  let t = 1000;
  const rec = createBrowserRecorder({mediaDevices: media.mediaDevices, MediaRecorderImpl: media.FakeMR, now: () => t, setTimer: () => 1, clearTimer: () => {}});
  assert.equal(media.log.getUserMedia, 0, 'creating the recorder must not touch the microphone');
  await rec.start();
  assert.equal(media.log.getUserMedia, 1); assert.deepEqual(media.log.constraints, {audio: true});
  assert.equal(rec.hasLiveTracks, true);
  t = 2400;
  const take = await rec.stop();
  assert.equal(take.durationMs, 1400); assert.equal(take.size, 1500); assert.equal(take.mimeType, 'audio/webm;codecs=opus');
  assert.equal(media.tracks[0].readyState, 'ended'); assert.equal(rec.hasLiveTracks, false);
  await rec.start(); rec.cancel();
  assert.equal(media.tracks[1].readyState, 'ended');
  const denied = fakeMedia({denied: Object.assign(new Error('Permission denied'), {name: 'NotAllowedError'})});
  const rec2 = createBrowserRecorder({mediaDevices: denied.mediaDevices, MediaRecorderImpl: denied.FakeMR});
  await assert.rejects(rec2.start(), error => error.code === 'permission-denied');
  assert.equal(rec2.state, 'inactive');
  const none = createBrowserRecorder({mediaDevices: undefined, MediaRecorderImpl: undefined});
  await assert.rejects(none.start(), error => error.code === 'unsupported');
});

test('auto-stop at the time limit and interruption are reported', async () => {
  const media = fakeMedia();
  let timerFn = null, autoStopped = 0, interrupted = 0;
  const rec = createBrowserRecorder({mediaDevices: media.mediaDevices, MediaRecorderImpl: media.FakeMR, setTimer: fn => { timerFn = fn; return 7; }, clearTimer: () => {}, onAutoStop: () => autoStopped++, onInterrupted: () => interrupted++});
  await rec.start();
  timerFn(); assert.equal(autoStopped, 1);
  media.tracks[0].dispatchEvent(new Event('ended')); assert.equal(interrupted, 1);
  await rec.stop();
});

// ---------- local draft store ----------
test('draft store: save, list, load audio, replace one draft per slot, delete', async () => {
  let clock = 1_000;
  const store = createDraftStore(memoryKv(), {now: () => clock});
  assert.equal(store.kind, 'local');
  const first = await store.saveDraft('initials--b--initial', blob(1000), {chartId: 'initials', initial: 'b', role: 'initial', durationMs: 1234.4});
  assert.deepEqual([first.slotId, first.sizeBytes, first.durationMs, first.mimeType, first.storage], ['initials--b--initial', 1000, 1234, 'audio/webm;codecs=opus', 'local']);
  assert(!('blob' in first));
  const replaced = await store.saveDraft('initials--b--initial', blob(3000, 'audio/mp4'), {chartId: 'initials', initial: 'b', role: 'initial', durationMs: 900});
  assert(replaced.revision > first.revision, 'a replacement gets a newer revision even within the same millisecond');
  const list = await store.listDrafts('initials');
  assert.equal(list.length, 1); assert.equal(list[0].sizeBytes, 3000); assert.equal(list[0].mimeType, 'audio/mp4');
  assert.equal((await store.getDraftAudio('initials--b--initial')).size, 3000);
  await store.deleteDraft('initials--b--initial');
  assert.deepEqual(await store.listDrafts('initials'), []);
  assert.equal(await store.getDraftAudio('initials--b--initial'), null);
  await assert.rejects(store.saveDraft('bad id', blob(), {}), e => e.code === 'invalid-slot');
  await assert.rejects(store.saveDraft('initials--b--initial', blob(0), {}), e => e.code === 'empty');
  assert.equal(LOCAL_DB_NAME, 'tmr-pinyin-local-drafts');
});

// ---------- batch session ----------
test('Record → Stop → Preview → Save & Next saves locally and advances without autoplay', async () => {
  const {s, recorder, player} = session();
  await s.load();
  assert.equal(s.view().task.id, 'initials--b--initial');
  await s.record(); assert.equal(s.view().phase, 'recording'); assert(s.view().can.stop);
  await s.stop(); assert.equal(s.view().take.durationMs, 1400); assert(s.view().can.save);
  await s.preview(); assert.equal(player.calls.play, 1);
  await s.save({advance: true});
  const v = s.view();
  assert.equal(v.task.id, 'initials--b--example'); assert.equal(v.take, null); assert.equal(v.progress.saved, 1);
  assert.equal(v.drafts.get('initials--b--initial').storage, 'local');
  assert.equal(player.calls.play, 1, 'moving to the next slot never plays audio');
  assert.equal(recorder.calls.start, 1);
  assert.match(v.message.text, /Saved b locally\. Next: ba ba\./);
});

test('a failed save keeps the recording on the same slot and a retry succeeds', async () => {
  let fail = true;
  const {s} = session({kv: memoryKv({failPuts: () => fail})});
  await s.load(); await s.record(); await s.stop();
  await s.save({advance: true});
  let v = s.view();
  assert.equal(v.task.id, 'initials--b--initial'); assert(v.take, 'recording preserved'); assert(v.saveFailed);
  assert.equal(v.message.kind, 'error'); assert.match(v.message.text, /still here/);
  fail = false;
  await s.save({advance: true});
  v = s.view();
  assert.equal(v.task.id, 'initials--b--example'); assert.equal(v.progress.saved, 1); assert(!v.saveFailed);
});

test('unsaved recordings are protected from navigation and replacement (warn once, repeat to confirm)', async () => {
  const {s, recorder} = session();
  await s.load(); await s.record(); await s.stop();
  assert.equal(s.next(), false);
  assert.equal(s.view().task.id, 'initials--b--initial'); assert.equal(s.view().message.kind, 'warning'); assert(s.view().take);
  assert.equal(s.next(), true, 'the same action again discards and moves');
  assert.equal(s.view().task.id, 'initials--b--example'); assert.equal(s.view().take, null);
  await s.record(); await s.stop();
  await s.record();
  assert.equal(recorder.calls.start, 2, 'first Record press on an unsaved take only warns');
  assert(s.view().take);
  await s.record();
  assert.equal(recorder.calls.start, 3); assert.equal(s.view().phase, 'recording');
  assert.equal(s.view().take, null, 'the old take is replaced once the new recording starts');
  assert.equal(s.view().can.next, false, 'no navigation during recording');
  assert.equal(s.next(), false);
});

test('rapid repeated presses start one recording and one save', async () => {
  const {s, recorder, kv} = session();
  await s.load();
  await Promise.all([s.record(), s.record(), s.record()]);
  assert.equal(recorder.calls.start, 1);
  await Promise.all([s.stop(), s.stop()]);
  assert.equal(recorder.calls.stop, 1);
  let puts = 0; const put = kv.put; kv.put = async r => { puts++; return put(r); };
  await Promise.all([s.save({advance: true}), s.save({advance: true})]);
  assert.equal(puts, 1); assert.equal(s.view().task.id, 'initials--b--example');
});

test('microphone errors, invalid takes and interruptions', async () => {
  const denied = Object.assign(new Error('Microphone access was not allowed.'), {code: 'permission-denied'});
  let {s} = session({recorder: fakeRecorder({failStart: denied})});
  await s.load(); await s.record();
  assert.equal(s.view().phase, 'idle'); assert.match(s.view().message.text, /not allowed/);
  ({s} = session({recorder: fakeRecorder({result: () => ({blob: blob(100), mimeType: 'audio/webm', durationMs: 80, size: 100, ...WEBM})})}));
  await s.load(); await s.record(); await s.stop();
  assert.equal(s.view().take, null); assert.match(s.view().message.text, /too short/);
  ({s} = session({recorder: fakeRecorder({result: () => ({blob: blob(0), mimeType: 'audio/webm', durationMs: 900, size: 0, ...WEBM})})}));
  await s.load(); await s.record(); await s.stop();
  assert.equal(s.view().take, null); assert.match(s.view().message.text, /Nothing was recorded/);
  ({s} = session());
  await s.load(); await s.record(); await s.stop('interrupted');
  assert(s.view().take); assert.equal(s.view().message.kind, 'warning');
  const failing = fakeRecorder(); failing.stop = async () => { throw new Error('boom'); };
  ({s} = session({recorder: failing}));
  await s.load(); await s.record(); await s.stop();
  assert.equal(s.view().phase, 'idle'); assert.equal(failing.calls.cancel, 1, 'a failed stop still releases the microphone');
});

test('leaving or hiding the page stops recording and releases the microphone', async () => {
  const {s, recorder, player} = session();
  await s.load(); await s.record();
  assert(s.hasUnsavedWork());
  await s.suspend('hidden');
  assert.equal(s.view().phase, 'idle'); assert(s.view().take, 'the part recorded is kept as unsaved');
  assert.equal(recorder.calls.stop, 1);
  s.dispose();
  assert.equal(recorder.calls.cancel, 1); assert(player.calls.stop >= 1);
});

test('replacing an existing local draft keeps the old draft until the new one is saved', async () => {
  const {s, store} = session();
  await s.load(); await s.record(); await s.stop(); await s.save();
  const before = s.view().draft;
  await s.record(); await s.stop();
  assert.equal((await store.listDrafts('initials'))[0].revision, before.revision, 'still the old draft while the new take is unsaved');
  await s.save();
  assert((await store.listDrafts('initials'))[0].revision > before.revision);
  assert.equal(s.view().progress.saved, 1);
});

test('Missing filter, Skip, direct selection and two-step delete', async () => {
  const {s} = session();
  await s.load();
  s.setFilter('missing'); await s.record(); await s.stop(); await s.save({advance: true});
  assert.equal(s.view().task.id, 'initials--b--example');
  assert(!s.view().list.some(t => t.id === 'initials--b--initial'));
  assert.equal(s.skip(), true); assert.equal(s.view().task.id, 'initials--p--initial');
  assert.equal(s.select('initials--b--initial'), true);
  await s.deleteDraft(); assert.equal(s.view().progress.saved, 1); assert.equal(s.view().message.kind, 'warning');
  await s.deleteDraft(); assert.equal(s.view().progress.saved, 0);
  s.setFilter('example'); assert.equal(s.view().task.role, 'example');
});

test('preview player: one preview at a time and temporary URLs are revoked', async () => {
  const revoked = [], created = [];
  class FakeAudio { constructor(url) { this.url = url; } async play() {} pause() {} }
  const player = createPreviewPlayer({AudioImpl: FakeAudio, createUrl: () => { const u = `blob:${created.length}`; created.push(u); return u; }, revokeUrl: u => revoked.push(u)});
  await player.play(blob());
  await player.play(blob());
  assert.deepEqual(revoked, ['blob:0'], 'starting a second preview stops and revokes the first');
  player.stop(); assert.deepEqual(revoked, ['blob:0', 'blob:1']); assert.equal(player.activeUrl, null);
});

// ---------- boundaries ----------
test('authentication boundary: the microphone is reachable only after authorised-teacher verification', () => {
  const ui = read('dist/pinyin-recorder/recorder-ui.mjs'), app = read('dist/pinyin-recorder/recorder-app.mjs');
  assert.match(ui, /if \(!button \|\| button\.disabled \|\| !session \|\| !authorised\) return;/);
  assert.match(ui, /q\('#recorder-workspace'\)\.hidden = !authorised;/);
  assert.match(ui, /if \(authorised\) startSession\(next\.uid\);/);
  assert.match(ui, /else endSession\(\);/);
  assert.match(app, /import\('\.\.\/admin-session\.mjs'\)/);
  assert.match(app, /await assertAuthorisedTeacher\(services\);/);
  const withMic = recorderFiles.filter(f => /getUserMedia/.test(code(`dist/pinyin-recorder/${f}`)));
  assert.deepEqual(withMic, ['browser-recorder.mjs'], 'only the recorder adapter touches the microphone');
  const rec = code('dist/pinyin-recorder/browser-recorder.mjs');
  assert.equal((rec.match(/getUserMedia\(/g) || []).length, 1);
  assert(rec.indexOf('getUserMedia(') > rec.indexOf('async function start()'), 'getUserMedia only inside start()');
  // Phase D2: only the cloud draft store talks to Firestore/Storage. No recorder code ever deletes Storage objects, asks for
  // a download URL (token URLs bypass rules), or writes the published chart or its history (Functions only).
  for (const f of recorderFiles.filter(f => f.endsWith('.mjs') && f !== 'cloud-draft-store.mjs')) assert(!/\b(setDoc|updateDoc|addDoc|deleteDoc|writeBatch|runTransaction|uploadBytes|uploadBytesResumable|getStorage|deleteObject|getDownloadURL)\b/.test(code(`dist/pinyin-recorder/${f}`)), `${f}: no Firebase writes or Storage`);
  const cloud = code('dist/pinyin-recorder/cloud-draft-store.mjs');
  assert(!/\b(deleteObject|getDownloadURL|updateDoc|runTransaction)\b/.test(cloud), 'the cloud store never deletes objects or creates download URLs');
  // Phase D3: the store READS the published chart and its history; only the trusted callables write them.
  const publicationRefs = cloud.match(/fs\.\w+\(fs\.(?:doc|collection)\(db, 'pinyinPubli\w+'/g) || [];
  assert.deepEqual(publicationRefs, ["fs.getDoc(fs.doc(db, 'pinyinPublished'", "fs.getDocs(fs.collection(db, 'pinyinPublications'"], 'the published chart and history are read-only here');
  assert(!/(?:set|add|update|delete)Doc\([^)]*pinyinPubli|batch\.\w+\([^)]*pinyinPubli/.test(cloud), 'no client write to pinyinPublished or pinyinPublications');
  assert.match(cloud, /httpsCallable\(services\.functions, name/, 'publishing goes through the trusted callables');
});

test('student pages stay microphone-free; chart content and the audio-off pages are unchanged from the accepted Pinyin home', async () => {
  const sha = file => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
  const hash = text => crypto.createHash('sha256').update(text).digest('hex');
  // Content and release gate: byte-identical to Phase B (23 initials, emoji, words, groups, slot IDs).
  assert.deepEqual(Object.fromEntries(['availability.mjs', 'initials-content.mjs'].map(f => [f, sha(`dist/pinyin/${f}`)])), {
    'availability.mjs': 'd9f171e667b4ef3ea558bc2d30022bcfa7642bb54d02261bfa3bd2eca6f8b5f6',
    'initials-content.mjs': '0deeade5609a0ae0ee204b847caafd65ef639fffd8284fdda0bc0d6d7fc60c58'
  });
  // Phase E (student audio) changes pinyin-view.mjs and pinyin.css. With audio off, every rendered page is
  // byte-identical to the accepted Pinyin home module (production fc961b7, pinyin-view.mjs sha dc4ad7fb…,
  // owner accepted 16 Dec 2026); the chart and Initials & Finals renders are also unchanged from Phase B.
  const view = await import('../dist/pinyin/pinyin-view.mjs');
  assert.deepEqual({
    chart: hash(view.initialsChart()), chartHanzi: hash(view.initialsChart({showHanzi: true})),
    page: hash(view.initialsChartPage({chartAvailable: true})), pageOff: hash(view.initialsChartPage({chartAvailable: false})),
    nav: hash(view.initialsFinalsPage({chartAvailable: true})), basics: hash(view.basicsPage({chartAvailable: true})),
    basicsOff: hash(view.basicsPage({chartAvailable: false})), practice: hash(view.practicePage())
  }, {
    chart: '762e8ac1d6d0856b737848ae89f66de58dc0c4aeb9da7c667704a975ab106cd6',
    chartHanzi: '5de98d5a79d89211dcb22dc422a4d1a7eeddf9a3ccc8533afa0f1b93ac509258',
    page: '56eef8907cd193bfecc4cebe8b457f6c848dfcac808decda5f294182acf85c14',
    pageOff: '3a2ea0c087faaaebc4ce39dca83d98833b9b497d0ea5be196f61b9546b8fe2a3',
    nav: '90e9cd78067b0e8f2ea6fbc2f366b2535db0604ecd5a4b544ddc6dba8128a352',
    basics: 'b5cddde75ea6552a09abb0387af6bf92932a15aff551ad28fce0b671ce5eb561',
    basicsOff: '908a3136a6909a54dba6692938fb594f40b10a35a9a2417ca2a1ad94e45d60d6',
    practice: '9d805a1fbf7140e00c84bd4960ae0e9e9e71f6a01adc19124a1696c866083af6'
  });
  const walk = dir => fs.readdirSync(path.join(root, dir), {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
  const outside = walk('dist').filter(f => /\.(mjs|js|html)$/.test(f) && !f.startsWith('dist/pinyin-recorder'));
  for (const f of outside) assert(!/getUserMedia|MediaRecorder|mediaDevices/.test(read(f)), `${f} must not record`);
  assert(!/pinyin-recorder\//.test(read('dist/index.html')) && !/pinyin-recorder\//.test(read('dist/app.mjs')), 'the student app never loads recorder code');
  assert.match(read('dist/admin-session.mjs'), /import \{PINYIN_RECORDER_AVAILABLE\} from '\.\/pinyin-recorder\/availability\.mjs';/);
});

test('recorder page: physical document, noindex, CSP allows only local blob preview, no microphone on load', () => {
  const html = read('dist/pinyin-recorder.html');
  assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(html, /media-src 'self' blob:/);
  assert.match(html, /form-action 'none'/); assert.match(html, /object-src 'none'/);
  assert.match(html, /<script type="module" src="pinyin-recorder\/recorder-app\.mjs"><\/script>/);
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  assert(!/getUserMedia/.test(read('dist/pinyin-recorder/recorder-app.mjs')) && !/getUserMedia/.test(read('dist/pinyin-recorder/recorder-ui.mjs')));
  assert(!/\b(play|record|start)\(\)/.test(code('dist/pinyin-recorder/recorder-app.mjs')), 'nothing records or plays on load');
});

test('local drafts are always labelled as local, never as uploaded or published', async () => {
  const ui = read('dist/pinyin-recorder/recorder-ui.mjs');
  assert.match(ui, /<strong>Local drafts only\.<\/strong> Recordings are saved in this browser on this computer\. They are not uploaded, not published and not available to students\./);
  // D3.6: the local wording never claims upload or publication; "Published" is used only for a cloud draft that is the
  // active published version (draftListLabel).
  const {STORE_TEXT, draftListLabel} = await import('../dist/pinyin-recorder/recorder-ui.mjs');
  assert.equal(STORE_TEXT.local.status, 'Saved on this device'); assert.equal(STORE_TEXT.local.listLabel, 'Saved on this device');
  const {saved, status, listLabel} = STORE_TEXT.local;
  assert(!/\b(uploaded|published|live for students|cloud)\b/i.test(`${saved} ${status} ${listLabel}`));
  assert.equal(STORE_TEXT.cloud.status, 'Cloud draft'); assert.equal(STORE_TEXT.cloud.listLabel, 'Cloud draft');
  assert.equal(draftListLabel('local', {versionId: 'v1'}, {versionId: 'v1'}), 'Saved on this device');
  assert.equal(draftListLabel('cloud', {versionId: 'v1'}, null), 'Cloud draft');
  assert.equal(draftListLabel('cloud', {versionId: 'v2'}, {versionId: 'v1'}), 'Cloud draft');
  assert.equal(draftListLabel('cloud', {versionId: 'v1'}, {versionId: 'v1'}), 'Published');
  assert.equal(draftListLabel('cloud', null, {versionId: 'v1'}), '');
  assert(!/saved locally/i.test(ui), 'a cloud draft is never described as saved locally');
  assert.equal((ui.match(/\bPublished\b/g) || []).length, 1, 'the word Published appears only as the published-version label');
});

test('D3.6: teacher-facing publication wording makes no claim about what students hear', () => {
  const review = read('dist/pinyin-recorder/review-ui.mjs') + read('dist/pinyin-recorder/cloud-draft-store.mjs');
  for (const phrase of [/Students now hear/i, /Students currently hear/i, /will change for students/i, /Students will hear/i, /students keep/i, /Students still see/i, /students will be able to hear/i])
    assert(!phrase.test(review), `misleading wording remains: ${phrase}`);
  assert.match(review, /Recordings published successfully as r\$\{out\.revision\}/);
  assert.match(review, /Active publication: r\$\{pub\.revision\}/);
});

test('release gates: Staging payload shows the recorder; the Production build hides it and keeps Initials Coming soon', async () => {
  assert.equal(PINYIN_RECORDER_AVAILABLE, true);
  assert(adminPanel({phase: 'authorised'}).html.includes('href="pinyin-recorder.html"'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-pinyin-rec-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build-production.mjs'), out], {stdio: 'pipe'});
    assert.equal((await import(pathToFileURL(path.join(out, 'pinyin-recorder/availability.mjs')).href)).PINYIN_RECORDER_AVAILABLE, false);
    assert.equal((await import(pathToFileURL(path.join(out, 'pinyin/availability.mjs')).href)).INITIALS_CHART_AVAILABLE, false);
    const built = await import(pathToFileURL(path.join(out, 'admin-session.mjs')).href);
    const panel = built.adminPanel({phase: 'authorised'}).html;
    assert(!panel.includes('pinyin-recorder')); assert.equal([...panel.matchAll(/href=/g)].length, 5);
    const html = fs.readFileSync(path.join(out, 'pinyin-recorder.html'), 'utf8');
    assert(html.includes('https://the-mandarin-room.firebaseapp.com') && !/staging/i.test(html));
  } finally { fs.rmSync(out, {recursive: true, force: true}); }
});

// ---------- per-teacher local drafts (isolation fix, 4 Dec 2026) ----------
test('local drafts: one database per teacher account, named by a hash of the uid', async () => {
  const a = await localDbNameFor('uid-teacher-a'), a2 = await localDbNameFor('uid-teacher-a'), b = await localDbNameFor('uid-teacher-b');
  assert.equal(a, a2, 'stable for the same account');
  assert.notEqual(a, b, 'different accounts get different databases');
  assert.match(a, /^tmr-pinyin-local-drafts--[0-9a-f]{32}$/);
  assert(!a.includes('uid-teacher-a'), 'the uid itself is not in the name');
  assert.notEqual(a, LOCAL_DB_NAME, 'never the old shared database');
  await assert.rejects(localDbNameFor(''), e => e.code === 'no-account');
  await assert.rejects(localDbNameFor(undefined), e => e.code === 'no-account');
  assert.throws(() => createLocalDraftStore({}), e => e.code === 'no-account');
});

test('two teachers’ stores never see each other’s drafts; closing a store closes its backend', async () => {
  const kvA = memoryKv(), kvB = memoryKv();
  let closed = 0; kvA.close = () => { closed++; };
  const A = createDraftStore(kvA), B = createDraftStore(kvB);
  await A.saveDraft('initials--b--initial', blob(1000), {chartId: 'initials', initial: 'b', role: 'initial', durationMs: 900});
  assert.equal((await A.listDrafts('initials')).length, 1);
  assert.equal((await B.listDrafts('initials')).length, 0);
  assert.equal(await B.getDraftAudio('initials--b--initial'), null);
  A.close(); assert.equal(closed, 1);
  B.close();   // a backend without close() is fine
});

test('the page wires a per-teacher store and ends the session on sign-out or account change', () => {
  const ui = read('dist/pinyin-recorder/recorder-ui.mjs'), app = read('dist/pinyin-recorder/recorder-app.mjs');
  assert.match(app, /return createCloudDraftStore\(\{services: gate\.services, uid\}\);/);
  assert.match(app, /maxUploadRetryTime = 30_000;/);
  assert.match(app, /onState\(\{phase: 'authorised', name: user\.email \|\| user\.displayName, uid: user\.uid\}\)/);
  assert.match(ui, /if \(session && sessionUid === uid\) return;\n    endSession\(\);/, 'a different account always gets a fresh session');
  assert.match(ui, /session\?\.dispose\(\);\n    sessionStore\?\.close\?\.\(\);/, 'ending a session releases recorder, playback and store');
  assert.match(ui, /if \(authorised && !next\.uid\)/, 'no account id, no workspace');
  assert.match(ui, /if \(owned === session\) update\(view\);/, 'a previous teacher’s session can never update the screen');
  assert.match(ui, /press Sign out again to discard it/);
});

// ---------- D2.1: WebM/Opus enforcement ----------
const webmHeader = () => { const head = [0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, ...Buffer.from('webm'), 0x00, 0x00]; const tail = Buffer.from('....A_OPUS....OpusHead'); return Uint8Array.from([...head, ...Array(40).fill(0), ...tail]); };

test('byte inspection: WebM/EBML + Opus recognised; MP4, empty and plain bytes rejected', () => {
  assert.deepEqual(inspectAudioFormat(webmHeader()), {container: 'webm', codec: 'opus'});
  const mp4 = Uint8Array.from([0, 0, 0, 0x24, ...Buffer.from('ftypisom'), ...Buffer.from('mp4a')]);
  assert.deepEqual(inspectAudioFormat(mp4), {container: 'unknown', codec: 'unknown'});
  assert.deepEqual(inspectAudioFormat(new Uint8Array(0)), {container: 'unknown', codec: 'unknown'});
  const noOpus = webmHeader().slice(0, 20);
  assert.deepEqual(inspectAudioFormat(noOpus), {container: 'webm', codec: 'unknown'});
});

test('a browser without WebM/Opus recording gets the Chrome message and no microphone request', async () => {
  const media = fakeMedia({typeSupported: type => type.startsWith('audio/mp4')});
  const rec = createBrowserRecorder({mediaDevices: media.mediaDevices, MediaRecorderImpl: media.FakeMR});
  await assert.rejects(rec.start(), error => error.code === 'format-unsupported' && /Google Chrome/.test(error.message));
  assert.equal(media.log.getUserMedia, 0, 'the microphone is never requested');
  assert.equal(rec.state, 'inactive');
});

test('a take whose bytes are not WebM/Opus is not kept', async () => {
  const {s} = session({recorder: fakeRecorder({result: () => ({blob: blob(), mimeType: 'audio/webm;codecs=opus', durationMs: 1400, size: 2048, container: 'unknown', codec: 'unknown'})})});
  await s.load(); await s.record(); await s.stop();
  assert.equal(s.view().take, null);
  assert.match(s.view().message.text, /not WebM\/Opus/);
});

test('the recorder reports the inspected container and codec of each take', async () => {
  const media = fakeMedia();
  const rec = createBrowserRecorder({mediaDevices: media.mediaDevices, MediaRecorderImpl: media.FakeMR, setTimer: () => 1, clearTimer: () => {}});
  await rec.start();
  const take = await rec.stop();
  assert.deepEqual([take.container, take.codec], ['unknown', 'unknown'], 'the fake recorder writes zero bytes, so it is reported as unknown');
});
