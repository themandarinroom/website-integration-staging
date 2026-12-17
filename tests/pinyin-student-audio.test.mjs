// Phase E: student audio on the Initials chart (published manifest + coordinated player). Node only, no network:
// fetch and the audio element are fakes, so every lifecycle and race case is deterministic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {INITIALS, RECORDING_SLOTS} from '../dist/pinyin/initials-content.mjs';
import {initialsChart, initialsChartPage, AUDIO_HINT} from '../dist/pinyin/pinyin-view.mjs';
import {MANIFEST_URL, MANIFEST_REUSE_MS, parseManifest, audioUrlMatches, loadPublishedManifest, resetManifestCache} from '../dist/pinyin/published-manifest.mjs';
import {createChartPlayer, MESSAGES, HINT, SLOT_LABELS} from '../dist/pinyin/chart-audio.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const BUCKET_PATH = 'https://firebasestorage.googleapis.com/v0/b/the-mandarin-room-staging.firebasestorage.app/o/';
const version = (n, hex = 'a0a0a0a0') => `v${String(1796500000000 + n)}-${hex}`;
const urlFor = (slot, v) => `${BUCKET_PATH}${encodeURIComponent(`pinyin/initials/${slot}/${v}.webm`)}?alt=media&token=00000000-test-0000-0000-000000000000`;

// Firestore REST document in the live shape (field names confirmed read-only on 16 Dec 2026).
function manifestDoc({revision = 1, versions = {}, drop = [], override = {}, top = {}} = {}) {
  const recordings = {};
  for (const [i, {id}] of RECORDING_SLOTS.entries()) {
    if (drop.includes(id)) continue;
    const v = versions[id] || version(i);
    const entry = {versionId: {stringValue: v}, url: {stringValue: urlFor(id, v)}, mimeType: {stringValue: 'audio/webm;codecs=opus'}, durationMs: {integerValue: '1200'}, sizeBytes: {integerValue: '18650'}, ...(override[id] || {})};
    recordings[id] = {mapValue: {fields: entry}};
  }
  return {fields: {chartId: {stringValue: 'initials'}, schemaVersion: {integerValue: '1'}, revision: {integerValue: String(revision)}, slotCount: {integerValue: '46'},
    contentVersion: {stringValue: 'initials-v1'}, action: {stringValue: 'publish'}, publishedAt: {timestampValue: '2026-12-06T06:00:17.898Z'}, recordings: {mapValue: {fields: recordings}}, ...top}};
}
const okManifest = options => parseManifest(manifestDoc(options));

// Minimal HTMLAudioElement stand-in: records sources, plays and pauses; tests fire events and settle play() by hand.
class FakeAudio {
  static created = 0;
  constructor() { FakeAudio.created++; this.listeners = {}; this.attrs = {}; this.paused = true; this.plays = []; this.pauses = 0; this.loads = 0; this.error = null; this.canPlay = 'probably'; this.preload = 'auto'; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type) { (this.listeners[type] || []).forEach(fn => fn()); }
  get src() { return this.attrs.src ?? ''; }
  set src(value) { this.attrs.src = value; }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  removeAttribute(name) { delete this.attrs[name]; }
  load() { this.loads++; }
  pause() { this.paused = true; this.pauses++; }
  canPlayType() { return this.canPlay; }
  play() { this.paused = false; let settle; const p = new Promise((resolve, reject) => { settle = {resolve, reject}; }); this.plays.push({src: this.src, ...settle}); return p; }
}
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness({manifest = okManifest(), online = true} = {}) {
  const audios = [], events = [], timers = [];
  let loads = 0;
  const player = createChartPlayer({
    loadManifest: async () => { loads++; return typeof manifest === 'function' ? manifest() : manifest; },
    createAudio: () => { const a = new FakeAudio(); audios.push(a); return a; },
    onChange: event => events.push(event), isOnline: () => online,
    setTimer: (fn, ms) => { timers.push({fn, ms, cleared: false}); return timers.length - 1; }, clearTimer: id => { if (timers[id]) timers[id].cleared = true; }
  });
  return {player, audios, events, timers, get loads() { return loads; }, last: () => events.at(-1)};
}
const B = 'initials--b--initial', BA = 'initials--b--example', P = 'initials--p--initial', ZH = 'initials--zh--example';

// ---------- Data integrity ----------

test('audio chart: 23 initial and 23 example buttons, in registry order, with distinct accessible names', () => {
  const html = initialsChart({audio: true});
  const buttons = [...html.matchAll(/<button type="button" class="pinyin-target pinyin-target-(initial|example)" data-slot="([^"]+)" aria-label="([^"]+)">/g)];
  assert.equal(buttons.length, 46);
  assert.equal(buttons.filter(m => m[1] === 'initial').length, 23);
  assert.equal(buttons.filter(m => m[1] === 'example').length, 23);
  assert.deepEqual(buttons.map(m => m[2]), RECORDING_SLOTS.map(slot => slot.id));
  for (const [, kind, slot, label] of buttons) {
    const entry = INITIALS.find(e => e.slots[kind] === slot);
    assert.equal(label, kind === 'initial' ? `Initial ${entry.initial}` : `Example word ${entry.hanzi} ${entry.pinyin}`);
    assert.equal(SLOT_LABELS[slot], label);
  }
  assert.equal(new Set(buttons.map(m => m[3])).size, 46);
  assert(!/style="|<audio|onclick/.test(html));
  // Same slot mapping in Pinyin and Pinyin + Hanzi mode: the mode only toggles a class.
  assert.equal(initialsChart({audio: true, showHanzi: true}).replace(' show-hanzi', ''), html);
  const page = initialsChartPage({chartAvailable: true, audio: true});
  assert.match(page, new RegExp(`<p class="pinyin-preview-note pinyin-audio-hint" id="pinyin-audio-hint">${AUDIO_HINT}</p>`));
  assert.equal(AUDIO_HINT, HINT);
  assert(!/audio is not available yet/.test(page));
});

test('manifest: a valid published chart maps all 46 slots to their own recordings', () => {
  const manifest = okManifest({revision: 8});
  assert.equal(manifest.ok, true); assert.equal(manifest.revision, 8);
  assert.equal(manifest.slots.size, 46); assert.deepEqual(manifest.invalidSlots, []);
  for (const [i, {id}] of RECORDING_SLOTS.entries()) {
    const entry = manifest.slots.get(id);
    assert.equal(entry.versionId, version(i)); assert.equal(entry.url, urlFor(id, version(i)));
    assert.deepEqual(Object.keys(entry).sort(), ['durationMs', 'mimeType', 'sizeBytes', 'url', 'versionId']);
  }
});

test('manifest: missing or malformed chart is unavailable as a whole', () => {
  for (const doc of [null, {}, {fields: {}}, manifestDoc({top: {chartId: {stringValue: 'finals'}}}), manifestDoc({top: {schemaVersion: {integerValue: '2'}}}),
    manifestDoc({top: {revision: {integerValue: '0'}}}), manifestDoc({top: {recordings: {stringValue: 'x'}}}), manifestDoc({drop: RECORDING_SLOTS.map(s => s.id)})])
    assert.deepEqual(parseManifest(doc), {ok: false, reason: 'invalid'});
});

test('manifest: a missing or invalid slot disables only that slot; a URL for another slot or bucket is refused', () => {
  const other = version(99);
  const manifest = okManifest({drop: [B], override: {
    [BA]: {mimeType: {stringValue: 'audio/mp4'}},
    [P]: {url: {stringValue: urlFor(B, version(2))}},                                  // points at slot b's object
    [ZH]: {url: {stringValue: urlFor(ZH, version(29)).replace('the-mandarin-room-staging', 'the-mandarin-room')}},
    'initials--m--initial': {versionId: {stringValue: 'v123'}},
    'initials--m--example': {durationMs: {integerValue: '0'}},
    'initials--f--initial': {url: {stringValue: urlFor('initials--f--initial', other)}}   // URL version ≠ versionId
  }});
  assert.equal(manifest.ok, true);
  assert.deepEqual([...manifest.invalidSlots].sort(), [B, BA, 'initials--f--initial', 'initials--m--example', 'initials--m--initial', P, ZH].sort());
  assert.equal(manifest.slots.size, 46 - 7);
  assert.equal(audioUrlMatches('not a url', B, version(0)), false);
  assert.equal(audioUrlMatches(urlFor(B, version(0)).replace(/&token=[^&]+/, ''), B, version(0)), false);
  assert.equal(audioUrlMatches(urlFor(B, version(0)), B, version(0)), true);
});

test('manifest loading: one anonymous get of pinyinPublished/initials, reused briefly, re-read later; failures retry', async () => {
  assert.equal(MANIFEST_URL, 'https://firestore.googleapis.com/v1/projects/the-mandarin-room-staging/databases/(default)/documents/pinyinPublished/initials');
  const calls = []; let now = 1000, status = 200, body = manifestDoc({revision: 3}), fail = false;
  const fetchImpl = async (url, options) => { calls.push({url, options}); if (fail) throw new TypeError('offline'); return {status, ok: status >= 200 && status < 300, json: async () => body}; };
  const load = () => loadPublishedManifest({fetchImpl, now: () => now});
  resetManifestCache();
  const [a, b] = await Promise.all([load(), load()]);
  assert.equal(calls.length, 1, 'concurrent opens share one read'); assert.equal(a, b); assert.equal(a.revision, 3);
  assert.equal(calls[0].url, MANIFEST_URL);
  assert.equal(calls[0].options.credentials, 'omit'); assert.equal(calls[0].options.cache, 'no-store'); assert.equal(calls[0].options.referrerPolicy, 'no-referrer');
  now += MANIFEST_REUSE_MS - 1; await load(); assert.equal(calls.length, 1, 'reused within the window');
  body = manifestDoc({revision: 4}); now += 2;
  assert.equal((await load()).revision, 4, 'after the window a new revision is discovered'); assert.equal(calls.length, 2);
  resetManifestCache(); status = 404;
  assert.deepEqual(await load(), {ok: false, reason: 'none'});
  resetManifestCache(); status = 503;
  assert.equal((await load()).reason, 'unavailable'); await load(); assert.equal(calls.length, 5, 'a failed read is not cached');
  resetManifestCache(); fail = true;
  assert.equal((await load()).reason, 'unavailable');
  resetManifestCache();
});

// ---------- Playback lifecycle ----------

test('initial and example playback: on-demand, one element, loading → playing → idle', async () => {
  const h = harness();
  await h.player.prepare();
  assert.equal(h.audios.length, 0, 'preparing downloads no audio');
  h.player.play(B);
  const [audio] = h.audios;
  assert.equal(audio.preload, 'none'); assert.equal(audio.src, urlFor(B, version(0)));
  assert.equal(audio.plays.length, 1, 'play() is called inside the tap'); assert.deepEqual(h.last(), {state: 'loading', slot: B, message: ''});
  audio.fire('playing'); assert.equal(h.last().state, 'playing');
  audio.fire('ended'); assert.deepEqual(h.last(), {state: 'idle', slot: null, message: ''});
  h.player.play(BA);
  assert.equal(h.audios.length, 1); assert.equal(audio.src, urlFor(BA, version(1)), 'the example word has its own recording');
});

test('replay and switching: no overlap, no stale sound, late answers ignored', async () => {
  const h = harness(); await h.player.prepare();
  h.player.play(B); const audio = h.audios[0]; const first = audio.plays[0];
  h.player.play(B);                                     // replay of the same target restarts it
  assert(audio.pauses >= 2); assert.equal(audio.plays.length, 2); assert.equal(audio.src, urlFor(B, version(0)));
  h.player.play(P);
  first.reject(Object.assign(new Error('interrupted'), {name: 'AbortError'})); await tick();
  assert.equal(h.last().state, 'loading', 'an aborted older request is not an error'); assert.equal(h.last().slot, P);
  audio.src = urlFor(B, version(0)); audio.fire('playing'); audio.src = urlFor(P, version(2));   // late event from b
  assert.equal(h.last().slot, P); assert.equal(h.last().state, 'loading');
  // Rapid taps across many targets: only the last one is playing, one element only.
  for (const {id} of RECORDING_SLOTS.slice(0, 12)) h.player.play(id);
  assert.equal(audio.src, urlFor(RECORDING_SLOTS[11].id, version(11))); assert.equal(h.audios.length, 1);
  audio.fire('playing'); assert.deepEqual(h.player.state, {slot: RECORDING_SLOTS[11].id, state: 'playing'});
});

test('tap before the manifest is ready waits for it and plays only the latest tap', async () => {
  let resolve; const pending = new Promise(r => { resolve = r; });
  const h = harness({manifest: () => pending});
  h.player.play(B); h.player.play(P);
  assert.equal(h.audios.length, 0);
  resolve(okManifest()); await tick(); await tick();
  assert.equal(h.audios.length, 1); assert.equal(h.audios[0].src, urlFor(P, version(2))); assert.equal(h.audios[0].plays.length, 1);
});

test('errors: missing recording, no chart, offline, unsupported format, blocked play, load timeout — never a substitute', async () => {
  let h = harness({manifest: okManifest({drop: [B]})}); await h.player.prepare();
  h.player.play(B);
  assert.deepEqual(h.last(), {state: 'error', slot: B, message: MESSAGES.missing});
  assert.equal(h.audios.length, 0, 'no other recording is played instead');

  h = harness({manifest: {ok: false, reason: 'none'}}); h.player.play(B); await tick();
  assert.equal(h.last().message, MESSAGES.noChart); assert.equal(h.audios.length, 0);
  h = harness({manifest: {ok: false, reason: 'unavailable'}}); h.player.play(B); await tick();
  assert.equal(h.last().message, MESSAGES.offline);

  h = harness(); await h.player.prepare(); h.player.play(B);
  let audio = h.audios[0]; audio.error = {code: 2}; audio.fire('error');
  assert.equal(h.last().message, MESSAGES.offline); assert.equal(audio.getAttribute('src'), null, 'failed source released');
  h.player.play(B); audio.error = {code: 4}; audio.canPlay = ''; audio.fire('error');
  assert.equal(h.last().message, MESSAGES.unsupported);
  h.player.play(B); audio.error = {code: 4}; audio.canPlay = 'maybe'; audio.fire('error');
  assert.equal(h.last().message, MESSAGES.failed);
  h.player.play(P); audio.plays.at(-1).reject(Object.assign(new Error('gesture'), {name: 'NotAllowedError'})); await tick();
  assert.deepEqual(h.last(), {state: 'error', slot: P, message: MESSAGES.blocked});
  h.player.play(P); const timer = h.timers.at(-1); assert.equal(timer.ms, 15000);
  timer.fn(); assert.equal(h.last().message, MESSAGES.failed); assert.equal(audio.getAttribute('src'), null);
  h.player.play(P); audio.fire('playing'); assert(h.timers.at(-1).cleared, 'timer cleared once sound plays');
});

test('no automatic playback: preparing, failures and network recovery never start a sound', async () => {
  let online = false; let result = {ok: false, reason: 'unavailable'};
  const h = harness({manifest: () => result});
  await h.player.prepare(); assert.equal(h.audios.length, 0);
  h.player.play(B); await tick(); assert.equal(h.last().message, MESSAGES.offline);
  result = okManifest(); online = true; await tick();
  assert.equal(h.audios.length, 0, 'recovery alone plays nothing');
  h.player.play(B); await tick(); assert.equal(h.audios[0].src, urlFor(B, version(0)), 'the next tap retries the manifest and plays');
});

test('leaving and returning: stop releases the source; a released player ignores taps', async () => {
  const h = harness(); await h.player.prepare(); h.player.play(ZH);
  const audio = h.audios[0]; audio.fire('playing');
  h.player.stop();
  assert.equal(audio.paused, true); assert.equal(audio.getAttribute('src'), null); assert(audio.loads >= 1);
  assert.deepEqual(h.last(), {state: 'idle', slot: null, message: ''});
  h.player.release(); h.player.play(B); assert.equal(audio.plays.length, 1, 'no play after release');
  const again = harness(); await again.player.prepare(); again.player.play(B); assert.equal(again.audios[0].src, urlFor(B, version(0)));
});

test('publication lifecycle: replacement, restore and failed publication follow the active manifest only', async () => {
  const r1 = okManifest({revision: 1});
  const r2 = okManifest({revision: 2, versions: {[P]: version(500, 'bbbbbbbb')}});   // single-slot replacement
  const r3 = okManifest({revision: 3});                                              // restore of r1 as r3
  const playUrl = async (manifest, slot) => { const h = harness({manifest}); await h.player.prepare(); h.player.play(slot); return h.audios[0].src; };
  assert.equal(await playUrl(r1, P), urlFor(P, version(2)));
  assert.equal(await playUrl(r2, P), urlFor(P, version(500, 'bbbbbbbb')), 'the replaced slot plays the new recording');
  for (const {id} of RECORDING_SLOTS.filter(s => s.id !== P)) assert.equal(r2.slots.get(id).url, r1.slots.get(id).url, `${id} unchanged`);
  assert.notEqual(r2.slots.get(P).url, r1.slots.get(P).url, 'new version = new URL, so a cached old recording cannot be reused');
  assert.equal(await playUrl(r3, P), urlFor(P, version(2)), 'after a restore the historical recording plays');
  // A failed publication never changes the manifest: the chart keeps r1 and keeps playing it.
  assert.equal(await playUrl(r1, B), urlFor(B, version(0)));
});

// ---------- Boundaries ----------

test('student audio boundary: published manifest only, no SDK, sign-in, drafts, history, Functions or storage APIs', () => {
  for (const file of ['dist/pinyin/published-manifest.mjs', 'dist/pinyin/chart-audio.mjs']) {
    const code = read(file).replace(/^\s*\/\/.*$/gm, '').replace(/\/\/ [^\n]*$/gm, '');
    for (const pattern of [/gstatic|firebase-app|firebase-auth|firebase-storage|firebase-firestore|import\(/, /getAuth|signIn|currentUser|idToken/i,
      /pinyinDrafts|pinyinPublications|pinyinAudioVersions|authorizedTeachers/, /cloudfunctions|run\.app|httpsCallable|publishPinyin|restorePinyin/i,
      /localStorage|sessionStorage|indexedDB|caches\.|serviceWorker/, /speechSynthesis|SpeechSynthesisUtterance|getUserMedia|MediaRecorder/, /XMLHttpRequest|WebSocket|sendBeacon/,
      /autoplay|\.autoplay|preload\s*=\s*'auto'/])
      assert(!pattern.test(code), `${file} must not contain ${pattern}`);
  }
  const manifestCode = read('dist/pinyin/published-manifest.mjs');
  assert.equal((manifestCode.match(/fetchImpl\(/g) || []).length, 1, 'exactly one network read: the manifest');
  assert.equal((manifestCode.match(/the-mandarin-room-staging/g) || []).length, 1, 'one project line for the production rewrite');
  assert(!/fetch\(/.test(read('dist/pinyin/chart-audio.mjs')), 'the player never fetches audio itself: the audio element loads on demand');
});

test('layout: Phase B rules unchanged except a zero padding reset; feedback never changes size', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.pinyin-target\{display:flex;flex-direction:column;align-items:center;width:100%;border-radius:10px;padding:0\}/);
  const reset = css.match(/button\.pinyin-target\{([^}]*)\}/)[1];
  assert.match(reset, /border:0;background:transparent;margin:0;font:inherit;color:inherit/);
  assert(!/(^|;)(padding|width|height|min-height|display)\s*:/.test(reset), 'the reset leaves the Phase B box untouched');
  for (const [, rule] of css.matchAll(/button\.pinyin-target\[data-audio="(?:loading|playing)"\][^{]*\{([^}]*)\}/g))
    assert(!/(^|;)(padding|margin|width|height|border(?!-radius)|font-size|line-height|display)\s*:/.test(rule), `feedback rule changes layout: ${rule}`);
  assert.match(css, /button\.pinyin-target:focus-visible\{outline:3px solid #216daf/);
});

test('app wiring: audio is wired only on the Initials chart, behind the release gate, and released on navigation', () => {
  const app = read('dist/app.mjs');
  assert.match(app, /import \{wireChartAudio\} from '\.\/pinyin\/chart-audio\.mjs\?v=pinyin-e1';/);
  assert.match(app, /'pinyin-initials':\(\)=>initialsChartPage\(\{chartAvailable:INITIALS_CHART_AVAILABLE,showHanzi:params\.get\('hanzi'\)==='1',audio:INITIALS_CHART_AVAILABLE\}\)/);
  assert.match(app, /releasePinyinAudio\(\);releasePinyinAudio=\(\)=>\{\};/);
  assert.match(app, /if\(page==='pinyin-initials'\)\{wirePinyinModes\(\);if\(INITIALS_CHART_AVAILABLE\)releasePinyinAudio=wireChartAudio\(main,\{announce\}\);\}/);
  assert.equal((app.match(/wireChartAudio\(/g) || []).length, 1);
  const html = read('dist/index.html');
  assert.match(html, /media-src https:\/\/firebasestorage\.googleapis\.com;/, 'existing CSP already allows published audio');
  assert.match(html, /connect-src 'self' https:\/\/\*\.googleapis\.com/, 'existing CSP already allows the manifest read');
});

test('production build: chart stays Coming soon and the manifest points at the Production project', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-pinyin-e-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build-production.mjs'), out], {stdio: 'pipe'});
    const built = fs.readFileSync(path.join(out, 'pinyin/published-manifest.mjs'), 'utf8');
    assert.match(built, /const PINYIN_PROJECT = 'the-mandarin-room';/); assert(!/staging/i.test(built));
    assert.equal((await import(pathToFileURL(path.join(out, 'pinyin/availability.mjs')).href)).INITIALS_CHART_AVAILABLE, false);
  } finally { fs.rmSync(out, {recursive: true, force: true}); }
});
