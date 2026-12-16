// Browser check for Pinyin Management (Phase C). Not part of `npm test`.
// Runs headless Google Chrome with Chrome's FAKE microphone (--use-fake-device-for-media-stream: a synthetic tone),
// so the real getUserMedia → MediaRecorder → IndexedDB → playback path is exercised without a person.
// This is a SIMULATED microphone, not a physical-microphone test.
// Usage: node dev/serve.mjs 8852 &   then   node tests/browser/pinyin-recorder.browser.mjs <outputDir> [baseUrl]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] || 'pinyin-recorder-browser-results');
const base = process.argv[3] || 'http://localhost:8852';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(outDir, {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Instrumentation injected before page scripts: counts microphone requests, live tracks and object URLs.
const INSTRUMENT = `(() => {
  const log = window.__mic = {calls: 0, tracks: [], urlsCreated: 0, urlsRevoked: 0};
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) { const real = md.getUserMedia.bind(md); md.getUserMedia = async c => { log.calls++; const s = await real(c); log.tracks.push(...s.getTracks()); return s; }; }
  const c = URL.createObjectURL, r = URL.revokeObjectURL;
  URL.createObjectURL = o => { log.urlsCreated++; return c(o); }; URL.revokeObjectURL = u => { log.urlsRevoked++; return r(u); };
  window.__liveTracks = () => log.tracks.filter(t => t.readyState === 'live').length;
})();`;

async function launch(flags, port, profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-chrome-'))) {
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', ...flags], {stdio: 'ignore'});
  let version;
  for (let i = 0; i < 50 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let id = 0; const pending = new Map(), listeners = [];
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach(fn => fn(m)); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); ws.send(JSON.stringify({id: n, method, params, sessionId})); });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const page = (method, params) => send(method, params, sessionId);
  await page('Page.enable'); await page('Runtime.enable');
  const dialogs = [];
  // Unsaved work makes the page ask before leaving (beforeunload). Record it, then accept so the run can continue.
  listeners.push(m => { if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(m.params.type); send('Page.handleJavaScriptDialog', {accept: true}, sessionId).catch(() => {}); } });
  await page('Page.addScriptToEvaluateOnNewDocument', {source: INSTRUMENT});
  const evaluate = async expr => { const r = await page('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const goto = async url => { const loaded = new Promise(r => { const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } }; listeners.push(fn); }); await page('Page.navigate', {url}); await loaded; await sleep(500); };
  const viewport = (width, height) => page('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width < 600});
  const shot = async name => { const {data} = await page('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64')); };
  const close = () => { try { ws.close(); } catch {} proc.kill(); };
  return {evaluate, goto, viewport, shot, close, page, dialogs};
}

const view = 'JSON.parse(JSON.stringify((({task,take,draft,phase,message,progress,can,playing})=>({id:task?.id,take,draft,phase,message,progress,can,playing}))(__pinyinReview.session.view())))';
const click = act => `document.querySelector('[data-act="${act}"]').click()`;
const until = async (b, expr, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.evaluate(expr)) return true; await sleep(100); } return false; };

const b = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], 9333);
try {
  await b.viewport(1440, 900);
  const harness = `${base}/dev/pinyin-recorder-review.html`;
  await b.goto(harness);
  await until(b, 'Boolean(window.__pinyinReview?.session)');
  await b.evaluate(`(async () => { for (const d of await indexedDB.databases()) if (d.name.startsWith('tmr-pinyin-local-drafts-review')) await new Promise(r => { const req = indexedDB.deleteDatabase(d.name); req.onsuccess = req.onerror = req.onblocked = () => r(); }); })()`);
  await b.goto(harness); await until(b, 'Boolean(window.__pinyinReview?.session?.view().loaded)');
  check('no microphone request on page load', (await b.evaluate('__mic.calls')) === 0);
  await b.shot('01-review-1440-initial');

  await b.evaluate(click('record'));
  check('Record starts a real recording (fake device)', await until(b, `${view}.phase === 'recording'`), {});
  check('exactly one microphone request after Record', (await b.evaluate('__mic.calls')) === 1);
  await sleep(1600);
  await b.shot('02-review-recording');
  await b.evaluate(click('stop'));
  await until(b, `${view}.take !== null`);
  const take = (await b.evaluate(view)).take;
  check('Stop produces a take with real content', take && take.size > 0 && take.durationMs >= 1400, {take});
  check('microphone tracks released after Stop', (await b.evaluate('__liveTracks()')) === 0);
  await b.shot('03-review-unsaved-take');

  await b.evaluate(click('preview'));
  check('Preview plays the take', await until(b, `${view}.playing === true`, 3000));
  await until(b, `${view}.playing === false`, 6000);
  await b.evaluate(click('save-next'));
  await until(b, `${view}.id === 'initials--b--example'`);
  let v = await b.evaluate(view);
  check('Save & Next saves locally and advances to 爸爸', v.id === 'initials--b--example' && v.progress.saved === 1, {progress: v.progress});
  check('no autoplay on the next slot', v.playing === false);
  await b.shot('04-review-saved-next');

  // Inspect the stored audio: container, codec decodability and decoded duration.
  const stored = await b.evaluate(`(async () => { const {localDbNameFor} = await import('/dist/pinyin-recorder/draft-store.mjs'); return localDbNameFor('review-teacher-a', {prefix: 'tmr-pinyin-local-drafts-review'}); })().then(name => new Promise(r => { const q = indexedDB.open(name); q.onsuccess = () => { const g = q.result.transaction('drafts').objectStore('drafts').get('initials--b--initial'); g.onsuccess = async () => { const rec = g.result; const buf = await rec.blob.arrayBuffer(); const head = [...new Uint8Array(buf.slice(0, 4))].map(x => x.toString(16).padStart(2,'0')).join(''); let decodedMs = null, decodeError = null; try { const ctx = new OfflineAudioContext(1, 1, 48000); const audio = await ctx.decodeAudioData(buf.slice(0)); decodedMs = Math.round(audio.duration * 1000); } catch (e) { decodeError = String(e); } const {blob, ...meta} = rec; r({meta, blobType: rec.blob.type, blobSize: rec.blob.size, magic: head, decodedMs, decodeError}); }; }; }))`);
  check('local draft stored in IndexedDB with its real MIME type', stored.meta.storage === 'local' && stored.blobType === stored.meta.mimeType, {stored});
  check('stored audio decodes in the browser', stored.decodedMs > 0, {decodedMs: stored.decodedMs, magic: stored.magic});

  // Persistence across reload.
  await b.goto(harness); await until(b, `${view}.progress?.saved === 1`);
  v = await b.evaluate(view);
  check('local draft survives a page reload', v.progress.saved === 1);
  await b.evaluate(`__pinyinReview.session.select('initials--b--initial')`);
  await b.evaluate(click('preview'));
  check('a saved local draft can be previewed after reload', await until(b, `${view}.playing === true`, 3000));
  await until(b, `${view}.playing === false`, 6000);
  await b.evaluate(`__pinyinReview.session.select('initials--b--example')`);

  // Save failure and retry.
  await b.evaluate(`document.querySelector('#review-fail-save').checked = true`);
  await b.evaluate(click('record')); await until(b, `${view}.phase === 'recording'`); await sleep(900);
  await b.evaluate(click('stop')); await until(b, `${view}.take !== null`);
  await b.evaluate(click('save-next')); await until(b, `${view}.phase === 'idle' && ${view}.message?.kind === 'error'`);
  v = await b.evaluate(view);
  check('save failure keeps the take on the same slot with a clear error', v.id === 'initials--b--example' && v.take && v.message.kind === 'error', {message: v.message});
  await b.shot('05-review-save-failed');
  await b.evaluate(`document.querySelector('#review-fail-save').checked = false`);
  await b.evaluate(click('save-next')); await until(b, `${view}.id === 'initials--p--initial'`);
  check('retry after failure saves and advances', (await b.evaluate(view)).progress.saved === 2);

  // Unsaved take protected from navigation.
  await b.evaluate(click('record')); await until(b, `${view}.phase === 'recording'`); await sleep(700);
  const disabledWhileRecording = await b.evaluate(`['next','previous','skip'].every(a => document.querySelector('[data-act="'+a+'"]').disabled)`);
  check('navigation is disabled while recording', disabledWhileRecording);
  await b.evaluate(click('stop')); await until(b, `${view}.take !== null`);
  await b.evaluate(click('next'));
  v = await b.evaluate(view);
  check('first Next on an unsaved take only warns', v.id === 'initials--p--initial' && v.take && v.message.kind === 'warning');
  await b.shot('06-review-unsaved-warning');
  await b.evaluate(click('next'));
  check('second Next discards and moves', (await b.evaluate(view)).id === 'initials--p--example');

  // Rapid repeated presses.
  const callsBefore = await b.evaluate('__mic.calls');
  await b.evaluate(`for (let i = 0; i < 5; i++) document.querySelector('[data-act="record"]').click()`);
  await until(b, `${view}.phase === 'recording'`); await sleep(500);
  check('five rapid Record presses make one microphone request', (await b.evaluate('__mic.calls')) - callsBefore === 1);

  // Page hidden while recording (synthetic visibilitychange) and pagehide.
  await b.evaluate(`Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'}); document.dispatchEvent(new Event('visibilitychange'))`);
  await until(b, `${view}.phase === 'idle'`);
  check('hiding the page stops recording, keeps the take and releases the microphone', (await b.evaluate(view)).take && (await b.evaluate('__liveTracks()')) === 0, {simulated: 'synthetic visibilitychange'});
  await b.evaluate(`Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'visible'})`);
  await b.evaluate(click('rerecord')); await b.evaluate(click('rerecord')); await until(b, `${view}.phase === 'recording'`);
  await b.evaluate(`window.dispatchEvent(new PageTransitionEvent('pagehide'))`);
  await sleep(300);
  check('pagehide releases the microphone', (await b.evaluate('__liveTracks()')) === 0, {simulated: 'synthetic pagehide'});
  const urls = await b.evaluate('({created: __mic.urlsCreated, revoked: __mic.urlsRevoked})');
  check('every temporary preview URL was revoked', urls.created === urls.revoked, urls);

  // Filters, overview and layouts. Leaving with an unsaved take must trigger the browser's leave-page prompt.
  const dialogsBefore = b.dialogs.length;
  await b.goto(harness); await until(b, `${view}.progress?.saved === 2`);
  check('leaving with an unsaved take triggers the leave-page prompt', b.dialogs.slice(dialogsBefore).includes('beforeunload'), {dialogs: b.dialogs});
  await b.evaluate(`{ const s = document.querySelector('#recorder-filter'); s.value = 'missing'; s.dispatchEvent(new Event('change')); }`);
  check('Missing filter hides saved slots', (await b.evaluate(`__pinyinReview.session.view().list.length`)) === 44);
  await b.evaluate(`{ const s = document.querySelector('#recorder-filter'); s.value = 'all'; s.dispatchEvent(new Event('change')); }`);
  for (const [w, h, name] of [[1440, 900, '07-review-1440-progress'], [1080, 810, '08-review-ipad-landscape'], [810, 1080, '09-review-ipad-portrait'], [375, 812, '10-review-mobile']]) {
    await b.viewport(w, h); await sleep(300);
    const overflow = await b.evaluate('document.documentElement.scrollWidth > innerWidth');
    check(`no horizontal overflow at ${w}×${h}`, !overflow);
    await b.shot(name);
  }
  await b.viewport(1440, 900);

  // Real page and student pages: no microphone on load.
  await b.goto(`${base}/dist/pinyin-recorder.html`); await sleep(2500);
  const real = await b.evaluate(`({mic: __mic.calls, workspaceHidden: document.querySelector('#recorder-workspace')?.hidden, signInVisible: document.querySelector('#recorder-sign-in') && !document.querySelector('#recorder-sign-in').hidden, status: document.querySelector('#recorder-auth-status')?.textContent})`);
  check('real recorder page: signed out, workspace hidden, no microphone request', real.mic === 0 && real.workspaceHidden === true, real);
  await b.shot('11-real-page-signed-out');
  for (const hash of ['#/pinyin', '#/pinyin/initials-finals', '#/pinyin/initials', '#/pinyin/initials?hanzi=1']) {
    await b.goto(`${base}/dist/index.html?check=${encodeURIComponent(hash)}${hash}`); await sleep(400);   // new document per route
    check(`student page ${hash}: no microphone request`, (await b.evaluate('__mic.calls')) === 0);
  }
} finally { b.close(); }

// Permission denied (second browser: prompts are denied).
const d = await launch(['--deny-permission-prompts', '--use-fake-device-for-media-stream'], 9334);
try {
  await d.goto(`${base}/dev/pinyin-recorder-review.html`); await until(d, 'Boolean(window.__pinyinReview?.session?.view().loaded)');
  await d.evaluate(click('record')); await until(d, `${view}.message?.kind === 'error'`);
  const v = await d.evaluate(view);
  check('permission denied: clear message, not recording, no live tracks', v.phase === 'idle' && /not allowed/.test(v.message.text) && (await d.evaluate('__liveTracks()')) === 0, {message: v.message});
  await d.shot('12-review-permission-denied');
} finally { d.close(); }

// Sign-out during recording/preview and per-teacher isolation (harness: simulated teachers A and B through the gate).
const so = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], 9337);
const signedIn = 'Boolean(window.__pinyinReview?.session?.view().loaded) && !document.querySelector("#recorder-workspace").hidden';
try {
  await so.goto(`${base}/dev/pinyin-recorder-review.html`); await until(so, signedIn);
  await so.evaluate(click('record')); await until(so, `${view}.phase === 'recording'`); await sleep(800);
  await so.evaluate(`document.querySelector('#review-sign-out').click()`);
  await until(so, 'window.__pinyinReview.session === null');
  const afterRec = await so.evaluate(`({hidden: document.querySelector('#recorder-workspace').hidden, live: __liveTracks(), session: __pinyinReview.session})`);
  check('sign-out during recording: session ended, workspace hidden, microphone released', afterRec.hidden && afterRec.live === 0 && afterRec.session === null, afterRec);

  // Teacher A saves one draft.
  await so.evaluate(`document.querySelector('#review-teacher-a').click()`); await until(so, signedIn);
  check('the unsaved take from before sign-out is not carried into the new session', (await so.evaluate(view)).take === null);
  await so.evaluate(click('record')); await until(so, `${view}.phase === 'recording'`); await sleep(800);
  await so.evaluate(click('stop')); await until(so, `${view}.take !== null`);
  // Sign out with an unsaved take: the first press only warns.
  await so.evaluate(`document.querySelector('#recorder-sign-out').click()`); await sleep(200);
  const warned = await so.evaluate(`({message: document.querySelector('#recorder-message').textContent, hidden: document.querySelector('#recorder-workspace').hidden})`);
  check('Sign out with an unsaved recording warns first and keeps the teacher signed in', /unsaved recording/.test(warned.message) && !warned.hidden, warned);
  await so.evaluate(click('save')); await until(so, `${view}.progress.saved === 1`);
  await so.evaluate(click('preview')); await until(so, `${view}.playing === true`, 3000);
  await so.evaluate(`document.querySelector('#review-sign-out').click()`); await until(so, 'window.__pinyinReview.session === null');
  const afterPrev = await so.evaluate(`({created: __mic.urlsCreated, revoked: __mic.urlsRevoked, hidden: document.querySelector('#recorder-workspace').hidden})`);
  check('sign-out during preview: playback stopped and its URL revoked', afterPrev.created === afterPrev.revoked && afterPrev.hidden, afterPrev);

  // Teacher B on the same browser profile sees none of A's drafts; B's own draft is not visible to A.
  await so.evaluate(`document.querySelector('#review-teacher-b').click()`); await until(so, signedIn);
  await until(so, `${view}.progress !== undefined`);
  const bView = await so.evaluate(view);
  check('teacher B does not see teacher A’s local drafts (same browser profile)', bView.progress.saved === 0 && !bView.draft, {progress: bView.progress});
  await so.evaluate(click('record')); await until(so, `${view}.phase === 'recording'`); await sleep(700);
  await so.evaluate(click('stop')); await until(so, `${view}.take !== null`);
  await so.evaluate(click('save-next')); await until(so, `${view}.progress.saved === 1`);
  await so.evaluate(`document.querySelector('#review-teacher-a').click()`); await until(so, signedIn);
  await until(so, `${view}.progress.saved === 1`);
  const aDrafts = await so.evaluate(`[...__pinyinReview.session.view().drafts.values()].map(d => d.revision)`);
  check('switching back to teacher A shows only A’s own draft', aDrafts.length === 1, {aDrafts});
  const dbs = await so.evaluate(`indexedDB.databases().then(list => list.map(d => d.name).filter(n => n.startsWith('tmr-pinyin-local-drafts')))`);
  check('one local database per teacher, named by a hash (no uid in the name)', dbs.length === 2 && dbs.every(n => /--[0-9a-f]{32}$/.test(n) && !/review-teacher/.test(n)), {dbs});
} finally { so.close(); }

// Browser restart: same Chrome profile, closed and reopened.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-chrome-restart-'));
const r1 = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], 9335, profile);
try {
  await r1.goto(`${base}/dev/pinyin-recorder-review.html`); await until(r1, 'Boolean(window.__pinyinReview?.session?.view().loaded)');
  await r1.evaluate(click('record')); await until(r1, `${view}.phase === 'recording'`); await sleep(900);
  await r1.evaluate(click('stop')); await until(r1, `${view}.take !== null`);
  await r1.evaluate(click('save-next')); await until(r1, `${view}.progress.saved === 1`);
} finally { r1.close(); }
await sleep(1500);
const r2 = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], 9336, profile);
try {
  await r2.goto(`${base}/dev/pinyin-recorder-review.html`); await until(r2, 'Boolean(window.__pinyinReview?.session?.view().loaded)');
  const saved = await r2.evaluate(`${view}.progress.saved`);
  check('local draft survives closing and reopening the browser (same profile)', saved === 1, {saved});
} finally { r2.close(); }

fs.writeFileSync(path.join(outDir, 'browser-results.json'), JSON.stringify({base, chrome: CHROME, microphone: 'Chrome fake device (synthetic), not a physical microphone', results}, null, 2));
const failed = results.filter(r => !r.ok);
console.log(`${results.length - failed.length}/${results.length} browser checks passed`);
process.exitCode = failed.length ? 1 : 0;
