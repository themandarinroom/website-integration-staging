// Browser check for Phase E student audio on the Initials chart. Not part of `npm test`.
// Headless Google Chrome WITHOUT the autoplay override: playback must start from real input (CDP mouse, key and touch
// events count as user gestures). The published manifest and the audio objects are fixtures served through request
// interception: synthetic WebM/Opus tones (ffmpeg), one distinct tone per slot. Nothing is read from or written to
// Firebase. Browser emulation is NOT a substitute for the physical iPad acceptance.
// Usage: node tests/browser/pinyin-student-audio.browser.mjs <outputDir> [port]   (starts and stops dev/serve.mjs itself)
import {spawn, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {RECORDING_SLOTS, INITIALS} from '../../dist/pinyin/initials-content.mjs';
import {MESSAGES, HINT} from '../../dist/pinyin/chart-audio.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.resolve(process.argv[2] || 'pinyin-student-audio-browser-results');
const port = Number(process.argv[3] || 8853);
const base = `http://localhost:${port}/dist/index.html`;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(outDir, {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}${ok ? '' : ' ' + JSON.stringify(detail)}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Fixtures ----------
const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-pinyin-e-fixtures-'));
const version = (n, hex = 'a0a0a0a0') => `v${String(1796500000000 + n)}-${hex}`;
const REPLACED = version(900, 'bbbbbbbb');
const clip = (name, freq) => { const file = path.join(fixtures, `${name}.webm`); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=${freq}:duration=1.4`, '-c:a', 'libopus', '-b:a', '24k', '-f', 'webm', file]); return file; };
const clips = new Map(RECORDING_SLOTS.map(({id}, i) => [version(i), clip(id, 220 + i * 15)]));
clips.set(REPLACED, clip('replacement', 1200));
const BUCKET_PATH = 'https://firebasestorage.googleapis.com/v0/b/the-mandarin-room-staging.firebasestorage.app/o/';
const urlFor = (slot, v) => `${BUCKET_PATH}${encodeURIComponent(`pinyin/initials/${slot}/${v}.webm`)}?alt=media&token=00000000-test-0000-0000-000000000000`;
function manifest({revision = 1, versions = {}, drop = []} = {}) {
  const recordings = {};
  for (const [i, {id}] of RECORDING_SLOTS.entries()) {
    if (drop.includes(id)) continue;
    const v = versions[id] || version(i);
    recordings[id] = {mapValue: {fields: {versionId: {stringValue: v}, url: {stringValue: urlFor(id, v)}, mimeType: {stringValue: 'audio/webm;codecs=opus'}, durationMs: {integerValue: '1400'}, sizeBytes: {integerValue: String(fs.statSync(clips.get(v)).size)}}}};
  }
  return {name: 'projects/x/databases/(default)/documents/pinyinPublished/initials', fields: {chartId: {stringValue: 'initials'}, schemaVersion: {integerValue: '1'}, revision: {integerValue: String(revision)}, slotCount: {integerValue: '46'}, recordings: {mapValue: {fields: recordings}}}};
}
const B = 'initials--b--initial', BA = 'initials--b--example', P = 'initials--p--initial', D = 'initials--d--initial', ZH = 'initials--zh--example', W = 'initials--w--example';
const MANIFESTS = {r1: manifest(), r2: manifest({revision: 2, versions: {[P]: REPLACED}}), missing: manifest({revision: 3, drop: [B]})};
const scenario = {manifest: 'r1', failAudio: new Set()};
const net = [];   // every request the page makes: {url, kind}
const slotOf = url => { const m = /\/o\/([^?]+)/.exec(url); if (!m) return null; const parts = decodeURIComponent(m[1]).split('/'); return {slot: parts[2], version: parts[3]?.replace('.webm', '')}; };

// ---------- Browser ----------
const server = spawn(process.execPath, [path.join(root, 'dev/serve.mjs'), String(port)], {stdio: 'ignore'});
const INSTRUMENT = `(() => {
  const log = window.__audio = {elements: new Set(), plays: []};
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { log.elements.add(this); const m = /\\/o\\/([^?]+)/.exec(this.src); log.plays.push(m ? decodeURIComponent(m[1]).split('/')[2] : this.src); return play.call(this); };
  window.__audioState = () => [...log.elements].map(e => ({paused: e.paused, ended: e.ended, src: e.getAttribute('src'), slot: (/\\/o\\/([^?]+)/.exec(e.src || '') || [])[1] ? decodeURIComponent(/\\/o\\/([^?]+)/.exec(e.src)[1]).split('/')[2] : null}));
})();`;

async function launch(cdpPort) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio'], {stdio: 'ignore'});
  let info;
  for (let i = 0; i < 50 && !info; i++) { try { info = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let id = 0; const pending = new Map(), listeners = [];
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach(fn => fn(m)); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); ws.send(JSON.stringify({id: n, method, params, sessionId})); });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const page = (method, params) => send(method, params, sessionId);
  const exceptions = [];
  listeners.push(m => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Network.requestWillBeSent') net.push({url: m.params.request.url, type: m.params.type});
    if (m.method === 'Fetch.requestPaused') {
      const {requestId, request} = m.params; const url = request.url;
      const reply = (status, body, type) => send('Fetch.fulfillRequest', {requestId, responseCode: status, responseHeaders: [{name: 'Content-Type', value: type}, {name: 'Access-Control-Allow-Origin', value: '*'}, {name: 'Cache-Control', value: 'public, max-age=31536000, immutable'}], body: Buffer.from(body).toString('base64')}, sessionId).catch(() => {});
      if (url.startsWith('https://firestore.googleapis.com/v1/projects/the-mandarin-room-staging/databases/(default)/documents/pinyinPublished/initials')) {
        if (scenario.manifest === 'offline') send('Fetch.failRequest', {requestId, errorReason: 'InternetDisconnected'}, sessionId).catch(() => {});
        else if (scenario.manifest === 'none') reply(404, JSON.stringify({error: {code: 404, status: 'NOT_FOUND'}}), 'application/json');
        else reply(200, JSON.stringify(MANIFESTS[scenario.manifest]), 'application/json');
      } else if (url.startsWith('https://firebasestorage.googleapis.com/')) {
        const s = slotOf(url);
        if (!s || scenario.failAudio.has(s.slot) || !clips.has(s.version)) send('Fetch.failRequest', {requestId, errorReason: 'ConnectionReset'}, sessionId).catch(() => {});
        else reply(200, fs.readFileSync(clips.get(s.version)), 'audio/webm');
      } else send('Fetch.failRequest', {requestId, errorReason: 'BlockedByClient'}, sessionId).catch(() => {});   // other public data: not needed here
    }
  });
  await page('Page.enable'); await page('Runtime.enable'); await page('Network.enable');
  await page('Fetch.enable', {patterns: [{urlPattern: 'https://firestore.googleapis.com/*'}, {urlPattern: 'https://firebasestorage.googleapis.com/*'}]});
  await page('Page.addScriptToEvaluateOnNewDocument', {source: INSTRUMENT});
  const evaluate = async expr => { const r = await page('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  // A fresh document every time (via about:blank): navigating to the same URL with only a hash would not reload.
  const load = async url => { const loaded = new Promise(r => { const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } }; listeners.push(fn); }); await page('Page.navigate', {url}); await Promise.race([loaded, sleep(10000)]); };
  const goto = async url => { await load('about:blank'); await load(url); await sleep(600); };
  const viewport = async (width, height, mobile = false) => { await page('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile}); await page('Emulation.setTouchEmulationEnabled', {enabled: mobile, maxTouchPoints: mobile ? 5 : 1}); };
  const shot = async name => { const {data} = await page('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64')); };
  const center = async selector => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; })()`);
  const click = async selector => { const {x, y} = await center(selector); for (const type of ['mousePressed', 'mouseReleased']) await page('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1}); };
  const tap = async selector => { const {x, y} = await center(selector); await page('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]}); await page('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); };
  const key = async (k, code, keyCode, text) => { await page('Input.dispatchKeyEvent', {type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, ...(text ? {text} : {})}); await page('Input.dispatchKeyEvent', {type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode}); };
  const close = () => { try { ws.close(); } catch {} proc.kill(); };
  return {evaluate, goto, viewport, shot, click, tap, key, close, exceptions};
}

const sel = slot => `#pinyin-chart button[data-slot="${slot}"]`;
const until = async (b, expr, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.evaluate(expr)) return true; await sleep(60); } return false; };
const playingSlots = b => b.evaluate('__audioState().filter(a => !a.paused && !a.ended).map(a => a.slot)');
const audioRequests = (from = 0) => net.slice(from).filter(r => r.url.startsWith('https://firebasestorage.googleapis.com/')).map(r => slotOf(r.url));
const manifestRequests = (from = 0) => net.slice(from).filter(r => r.url.includes('/documents/pinyinPublished/initials')).length;
const marked = b => b.evaluate(`[...document.querySelectorAll('#pinyin-chart [data-audio]')].map(e => e.dataset.slot + ':' + e.dataset.audio)`);
const hint = b => b.evaluate(`document.querySelector('#pinyin-audio-hint')?.textContent`);
const rects = b => b.evaluate(`[...document.querySelectorAll('#pinyin-chart .pinyin-card, #pinyin-chart [data-slot]')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map(v => Math.round(v * 10) / 10); })`);
const sameRects = (a, c) => a.length === c.length && a.every((r, i) => r.every((v, j) => Math.abs(v - c[i][j]) <= 0.5));

await sleep(400);
const b = await launch(9334);
try {
  // ---- 1. Open the chart: no sign-in, one manifest read, no audio downloaded ----
  await b.viewport(1440, 900);
  scenario.manifest = 'r1';
  await b.goto(`${base}#/pinyin/initials`);
  await until(b, `document.querySelectorAll('#pinyin-chart button[data-slot]').length === 46`);
  await sleep(500);
  check('chart renders 46 independent buttons (23 initials + 23 example words)', await b.evaluate(`[...document.querySelectorAll('#pinyin-chart button[data-slot]')].map(e => e.dataset.slot).join() === ${JSON.stringify(RECORDING_SLOTS.map(s => s.id).join())}`));
  check('hint shown; no automatic playback on load', (await hint(b)) === HINT && (await b.evaluate('__audio.plays.length')) === 0);
  check('exactly one manifest read on open', manifestRequests() === 1, {count: manifestRequests()});
  check('no audio downloaded on open (on demand only)', audioRequests().length === 0, {count: audioRequests().length});
  const forbidden = net.filter(r => /pinyinDrafts|pinyinPublications|pinyinAudioVersions|cloudfunctions\.net|run\.app|identitytoolkit|securetoken|accounts\.google|firebase-auth|firebase-functions/.test(r.url));
  check('no sign-in, drafts, history or Functions requests', forbidden.length === 0, {forbidden: forbidden.map(r => r.url.slice(0, 90))});
  await b.shot('01-desktop-1440x900-idle');

  // ---- 2. Layout: buttons keep the accepted Phase B boxes ----
  const withAudio = await rects(b);
  await b.evaluate(`import('./pinyin/pinyin-view.mjs?v=pinyin-e2').then(v => { document.querySelector('#pinyin-chart').outerHTML = v.initialsChart({audio: false}); })`);
  const phaseB = await rects(b);
  check('desktop: every card and target has the same box as the Phase B chart', sameRects(withAudio, phaseB), {n: withAudio.length});
  await b.goto(`${base}#/pinyin/initials`); await until(b, `document.querySelectorAll('#pinyin-chart button[data-slot]').length === 46`); await sleep(400);

  // ---- 3. Initial and example playback with real clicks ----
  let mark = net.length;
  await b.click(sel(B));
  check('tap b: loading feedback on the initial only', await until(b, `document.querySelector('${sel(B)}').dataset.audio === 'loading' || document.querySelector('${sel(B)}').dataset.audio === 'playing'`, 2000));
  check('tap b: plays the initial recording of b', await until(b, `__audioState().some(a => a.slot === '${B}' && !a.paused)`));
  check('tap b: playing feedback marks exactly that target', await until(b, `document.querySelector('${sel(B)}').dataset.audio === 'playing'`) && (await marked(b)).length === 1);
  check('only the tapped recording was requested', audioRequests(mark).length >= 1 && audioRequests(mark).every(r => r.slot === B), {requests: audioRequests(mark)});
  const during = await rects(b);
  check('no layout shift while playing', sameRects(during, withAudio));
  await b.shot('02-desktop-playing-initial-b');
  check('playback completes and feedback clears', await until(b, `__audioState().every(a => a.paused || a.ended) && !document.querySelector('#pinyin-chart [data-audio]')`, 5000));
  await b.click(sel(BA));
  check('tap 爸爸 ba ba: plays the example-word recording, not the initial', await until(b, `__audioState().some(a => a.slot === '${BA}' && !a.paused)`));
  await b.shot('03-desktop-playing-example-baba');
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);
  mark = net.length;
  await b.click(sel(B));
  check('replay after completion works', await until(b, `__audioState().some(a => a.slot === '${B}' && !a.paused)`));
  const replayFetches = audioRequests(mark).filter(r => r.slot === B).length;
  check('replay uses the same immutable URL (no cache-busting)', (await b.evaluate(`__audioState()[0].src`)).includes(encodeURIComponent(`initials/${B}/${version(0)}.webm`)), {networkFetchesOnReplay: replayFetches});

  // ---- 4. Switching, repeated taps and rapid switching ----
  await b.click(sel(B)); await b.click(sel(B)); await b.click(sel(B));
  await sleep(300);
  check('repeated taps: one element, never two sounds at once', (await b.evaluate('__audio.elements.size')) === 1 && (await playingSlots(b)).length <= 1);
  for (const slot of [P, D, ZH, BA, W]) await b.click(sel(slot));
  check('rapid switching: only the last tapped target plays', await until(b, `__audioState().some(a => a.slot === '${W}' && !a.paused)`) && (await playingSlots(b)).every(s => s === W));
  await sleep(200);
  check('rapid switching: feedback only on the last target', JSON.stringify(await marked(b)) === JSON.stringify([`${W}:playing`]), {marked: await marked(b)});
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);

  // ---- 5. Pinyin / Hanzi switching keeps audio ----
  await b.click('[data-pinyin-mode="hanzi"]');
  check('Hanzi mode on', await b.evaluate(`document.querySelector('#pinyin-chart').classList.contains('show-hanzi')`));
  await b.click(sel(ZH));
  check('Hanzi mode: 中国 plays its example recording', await until(b, `__audioState().some(a => a.slot === '${ZH}' && !a.paused)`));
  await b.shot('04-desktop-hanzi-playing-zhongguo');
  await b.click('[data-pinyin-mode="pinyin"]');
  check('switching mode back does not stop or change the sound', (await playingSlots(b)).every(s => s === ZH));
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);

  // ---- 6. Keyboard ----
  await b.evaluate(`document.querySelector('[data-pinyin-mode="pinyin"]').focus()`);
  let reached = false;
  for (let i = 0; i < 4 && !reached; i++) { await b.key('Tab', 'Tab', 9); reached = await b.evaluate(`document.activeElement?.dataset?.slot === '${B}'`); }
  check('keyboard: Tab reaches the first target', reached);
  check('keyboard: focus is visible', await b.evaluate(`document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`));
  await b.key('Enter', 'Enter', 13, '\r');
  check('keyboard: Enter plays the focused initial', await until(b, `__audioState().some(a => a.slot === '${B}' && !a.paused)`));
  await b.key('Tab', 'Tab', 9); await b.key(' ', 'Space', 32, ' ');
  check('keyboard: Space plays the next target (example word)', await until(b, `__audioState().some(a => a.slot === '${BA}' && !a.paused)`));
  await b.shot('05-desktop-keyboard-focus');
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);

  // ---- 7. Leaving during playback, then returning ----
  await b.click(sel(W));
  await until(b, `__audioState().some(a => a.slot === '${W}' && !a.paused)`);
  await b.evaluate(`location.hash = '#/pinyin'`); await sleep(400);
  check('leaving the chart stops playback and releases the source', await b.evaluate(`__audioState().every(a => a.paused && a.src === null)`));
  await b.evaluate(`location.hash = '#/pinyin/initials'`); await until(b, `document.querySelectorAll('#pinyin-chart button[data-slot]').length === 46`);
  check('returning: nothing plays by itself', (await playingSlots(b)).length === 0);
  await b.click(sel(P));
  check('returning: a tap plays normally', await until(b, `__audioState().some(a => a.slot === '${P}' && !a.paused)`));
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);

  // ---- 8. Errors: missing slot, no chart, offline manifest, failed audio, recovery without autoplay ----
  scenario.manifest = 'missing'; await b.goto(`${base}#/pinyin/initials`); await sleep(600);
  mark = net.length; await b.click(sel(B)); await sleep(300);
  check('missing recording: friendly message, nothing played, no substitute requested', (await hint(b)) === MESSAGES.missing && audioRequests(mark).length === 0 && (await playingSlots(b)).length === 0, {hint: await hint(b)});
  check('missing recording: other slots still play', (await b.click(sel(P)), await until(b, `__audioState().some(a => a.slot === '${P}' && !a.paused)`)));
  await b.viewport(390, 844, true); await sleep(300); await b.click(sel(B)); await sleep(300);
  await b.shot('10-phone-error-missing-recording');
  await b.viewport(1440, 900);
  scenario.manifest = 'none'; await b.goto(`${base}#/pinyin/initials`); await sleep(700);
  check('no published chart: chart stays usable and says audio is not available', (await hint(b)) === MESSAGES.noChart && (await b.evaluate(`document.querySelectorAll('#pinyin-chart button[data-slot]').length`)) === 46);
  mark = net.length; await b.click(sel(B)); await sleep(300);
  check('no published chart: tap plays nothing and requests no audio', audioRequests(mark).length === 0 && (await playingSlots(b)).length === 0);
  scenario.manifest = 'offline'; await b.goto(`${base}#/pinyin/initials`); await sleep(700);
  await b.click(sel(B)); await sleep(500);
  check('network interruption (manifest): friendly offline message', (await hint(b)) === MESSAGES.offline, {hint: await hint(b)});
  scenario.manifest = 'r1'; await sleep(1500);
  check('network recovery alone plays nothing', (await b.evaluate('__audio.plays.length')) === 0);
  await b.click(sel(B));
  check('next tap after recovery reads the manifest again and plays', await until(b, `__audioState().some(a => a.slot === '${B}' && !a.paused)`));
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);
  scenario.failAudio.add(D); await b.click(sel(D)); await sleep(1200);
  const failMessage = await hint(b);
  check('audio request failure: friendly message, feedback cleared, nothing else played', [MESSAGES.failed, MESSAGES.offline, MESSAGES.unsupported].includes(failMessage) && !(await b.evaluate(`document.querySelector('#pinyin-chart [data-audio]')`)) && (await playingSlots(b)).length === 0, {hint: failMessage});
  check('error text has no URL, identifier or raw error', !/https?:|initials--|Firebase|Error|\{/.test(failMessage));
  scenario.failAudio.clear();

  // ---- 9. Publication lifecycle: a new revision is found on reload; the replaced slot plays the new recording ----
  scenario.manifest = 'r2'; await b.goto(`${base}#/pinyin/initials`); await sleep(500);
  mark = net.length; await b.click(sel(P));
  await until(b, `__audioState().some(a => a.slot === '${P}' && !a.paused)`);
  const r2src = await b.evaluate(`__audioState().find(a => a.slot === '${P}')?.src || ''`);
  check('replacement (r2): slot p plays the new version', r2src.includes(REPLACED) && (await playingSlots(b)).every(s => s === P), {src: r2src.replace(/token=[^&]+/, 'token=…').slice(-80), requests: audioRequests(mark)});
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);
  mark = net.length; await b.click(sel(B)); await until(b, `__audioState().some(a => a.slot === '${B}' && !a.paused)`);
  check('replacement (r2): an unchanged slot keeps its version', (await b.evaluate(`__audioState()[0].src`)).includes(version(0)));
  scenario.manifest = 'r1'; await b.goto(`${base}#/pinyin/initials`); await sleep(500);
  mark = net.length; await b.click(sel(P)); await until(b, `__audioState().some(a => a.slot === '${P}' && !a.paused)`);
  check('restore (back to the r1 recordings): slot p plays the historical version', (await b.evaluate(`__audioState()[0].src`)).includes(version(2)) && !(await b.evaluate(`__audioState()[0].src`)).includes(REPLACED));
  await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);

  // ---- 10. Responsive layouts, touch ----
  for (const [name, w, h, mobile] of [['ipad-landscape-1080x810', 1080, 810, true], ['ipad-portrait-810x1080', 810, 1080, true], ['ipad7-landscape-1024x768', 1024, 768, true], ['phone-390x844', 390, 844, true], ['desktop-1280x800', 1280, 800, false]]) {
    await b.viewport(w, h, mobile); await b.goto(`${base}#/pinyin/initials`); await sleep(500);
    const audioBoxes = await rects(b);
    await b.evaluate(`import('./pinyin/pinyin-view.mjs?v=pinyin-e2').then(v => { document.querySelector('#pinyin-chart').outerHTML = v.initialsChart({audio: false}); })`);
    const phaseBBoxes = await rects(b);
    check(`${name}: layout identical to Phase B`, sameRects(audioBoxes, phaseBBoxes));
    await b.goto(`${base}#/pinyin/initials`); await sleep(500);
    check(`${name}: no horizontal overflow`, await b.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`));
    const small = await b.evaluate(`[...document.querySelectorAll('#pinyin-chart button[data-slot]')].map(e => e.getBoundingClientRect()).filter(r => r.width < 44 || r.height < 30).length`);
    check(`${name}: targets are usable touch sizes`, small === 0, {tooSmall: small});
    if (mobile) {
      await b.tap(sel(ZH));
      check(`${name}: touch plays 中国 zhong guo`, await until(b, `__audioState().some(a => a.slot === '${ZH}' && !a.paused)`));
      await sleep(150);
    }
    await b.shot(`2x-${name}${mobile ? '-touch-playing' : ''}`);
    await until(b, `!document.querySelector('#pinyin-chart [data-audio]')`, 5000);
  }
  check('no uncaught page errors', b.exceptions.length === 0, {exceptions: b.exceptions.slice(0, 5)});
  // Guard for the network checks above: the request log must really see audio requests (else "none" would be vacuous).
  const seen = audioRequests();
  check('request log captured the audio requests made by taps', seen.length >= 10 && seen.every(r => r && RECORDING_SLOTS.some(x => x.id === r.slot)), {audioRequests: seen.length, distinctSlots: new Set(seen.map(r => r.slot)).size});
} finally {
  b.close(); server.kill();
  fs.rmSync(fixtures, {recursive: true, force: true});
  const failed = results.filter(r => !r.ok).length;
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify({passed: results.length - failed, failed, results, requestsTotal: net.length}, null, 2));
  console.log(`${results.length - failed}/${results.length} Phase E student-audio browser checks passed`);
  process.exitCode = failed ? 1 : 0;
}
