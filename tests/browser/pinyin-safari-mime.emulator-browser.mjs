// D2.8 fix check: genuine WebKit-recorded WebM/Opus bytes, labelled the way Safari labels them
// ('audio/webm; codecs=opus'), saved through the REAL Firebase Web SDK against the LOCAL emulators running an exact
// copy of the live Staging rules. Shows that the pre-fix upload (browser label as contentType) is refused, and that the
// fixed cloud store saves the take with the canonical type. Emulators only (demo-pinyin); nothing is deployed.
// Run (from the repository root, serving this checkout with `node dev/serve.mjs <port>`):
//   PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH firebase emulators:exec --only auth,firestore,storage --project demo-pinyin \
//     --config <emulator config> "node tests/browser/pinyin-safari-mime.emulator-browser.mjs <outDir> <webkit-sample.webm> [base]"
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] || 'pinyin-safari-mime-results');
const sample = fs.readFileSync(process.argv[3]);
const base = process.argv[4] || 'http://localhost:8853';
const project = process.env.GCLOUD_PROJECT || 'demo-pinyin';
if (!project.startsWith('demo-')) throw new Error('Emulators with a demo- project only.');
fs.mkdirSync(outDir, {recursive: true});
const FS = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const ST = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${project}.appspot.com/o`;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const results = [];
const check = (name, ok, detail = {}) => { results.push({...detail, name, ok: Boolean(ok)}); console.log(`${ok ? '✔' : '✖'} ${name}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const adminGet = async url => { const r = await fetch(url, {headers: {Authorization: 'Bearer owner'}}); return {status: r.status, body: r.ok ? await r.json() : null}; };
const seedTeacher = uid => fetch(`${FS}/authorizedTeachers/${uid}`, {method: 'PATCH', headers: {'Content-Type': 'application/json', Authorization: 'Bearer owner'}, body: JSON.stringify({fields: {active: {booleanValue: true}}})});
const INSTRUMENT = '';
async function launch(port) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-cloud-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'], {stdio: 'ignore'});
  let version; for (let i = 0; i < 50 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(version.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let id = 0; const pending = new Map(), listeners = [];
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach(fn => fn(m)); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); ws.send(JSON.stringify({id: n, method, params, sessionId})); });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const page = (m, p) => send(m, p, sessionId);
  await page('Page.enable'); await page('Runtime.enable'); await page('Network.enable');
  listeners.push(m => { if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', {accept: true}, sessionId).catch(() => {}); });
  await page('Page.addScriptToEvaluateOnNewDocument', {source: INSTRUMENT});
  await page('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  const evaluate = async expr => { const r = await page('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const goto = async url => { const loaded = new Promise(r => { const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } }; listeners.push(fn); }); await page('Page.navigate', {url}); await loaded; await sleep(800); };
  const shot = async name => { const {data} = await page('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64')); };
  const offline = on => page('Network.emulateNetworkConditions', {offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  return {evaluate, goto, shot, offline, close: () => { try { ws.close(); } catch {} proc.kill(); }};
}
const until = async (b, expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await b.evaluate(expr)) return true; } catch {} await sleep(150); } return false; };
const SAFARI = 'audio/webm; codecs=opus', CANONICAL = 'audio/webm;codecs=opus', slot = 'initials--p--initial';
const b = await launch(9360);
try {
  await b.goto(`${base}/dev/pinyin-cloud-emulator.html`);
  await until(b, 'Boolean(window.__pinyinCloud)');
  await b.evaluate(`__pinyinCloud.signInAs(__pinyinCloud.TEACHERS.a).then(() => true)`);
  await until(b, 'Boolean(__pinyinCloud.services.auth.currentUser)');
  const uid = await b.evaluate('__pinyinCloud.services.auth.currentUser.uid');
  await seedTeacher(uid);
  await b.evaluate(`window.__bytes = Uint8Array.from(atob(${JSON.stringify(sample.toString('base64'))}), c => c.charCodeAt(0)); true`);
  check('the sample is genuine WebM/Opus (the recorder byte check)', await b.evaluate(`import('/dist/pinyin-recorder/browser-recorder.mjs').then(m => { const f = m.inspectAudioFormat(__bytes); return f.container === 'webm' && f.codec === 'opus'; })`));

  // BEFORE the fix: the browser's own label was sent as the contentType (cloud-draft-store at 641417b).
  const before = await b.evaluate(`(async () => { const {storageSdk: st, storage} = __pinyinCloud.services;
    const blob = new Blob([__bytes], {type: '${SAFARI}'});
    try { await st.uploadBytes(st.ref(storage, 'pinyin/initials/${slot}/v1765000000001-00000001.webm'), blob, {contentType: blob.type, cacheControl: 'private, no-store', customMetadata: {ownerUid: '${uid}'}}); return {ok: true}; }
    catch (e) { return {ok: false, code: e.code, message: e.message}; } })()`);
  check('before the fix: the real SDK upload with the Safari label is refused (storage/unauthorized)', !before.ok && before.code === 'storage/unauthorized', before);

  // AFTER the fix: the cloud store saves the same Safari-labelled take with the canonical type.
  const after = await b.evaluate(`(async () => { const m = await import('/dist/pinyin-recorder/cloud-draft-store.mjs');
    const s = m.createCloudDraftStore({services: __pinyinCloud.services, uid: '${uid}'});
    try { const meta = await s.saveDraft('${slot}', new Blob([__bytes], {type: '${SAFARI}'}), {durationMs: 1550}); const back = await s.getDraftAudio('${slot}');
      return {ok: true, meta, previewBytes: back.size}; }
    catch (e) { return {ok: false, code: e.code, message: e.message}; } })()`);
  check('after the fix: the Safari-labelled take saves (upload + version + draft)', after.ok, after);
  if (after.ok) {
    const obj = await adminGet(`${ST}/${encodeURIComponent(after.meta.storagePath)}`);
    check('stored object: contentType audio/webm;codecs=opus, private no-store, owner metadata', obj.body?.contentType === CANONICAL && obj.body?.cacheControl === 'private, no-store' && obj.body?.metadata?.ownerUid === uid, {contentType: obj.body?.contentType});
    check('stored object: same bytes as the WebKit recording', Number(obj.body?.size) === sample.length && after.previewBytes === sample.length, {size: obj.body?.size});
    const draft = await adminGet(`${FS}/pinyinDrafts/${uid}/slots/${slot}`), version = await adminGet(`${FS}/pinyinAudioVersions/${after.meta.versionId}`);
    check('Firestore draft and version record mimeType audio/webm;codecs=opus', draft.body?.fields?.mimeType?.stringValue === CANONICAL && version.body?.fields?.mimeType?.stringValue === CANONICAL);
  }
  // A Chrome-labelled take is unchanged by the fix.
  const chrome = await b.evaluate(`(async () => { const m = await import('/dist/pinyin-recorder/cloud-draft-store.mjs');
    const s = m.createCloudDraftStore({services: __pinyinCloud.services, uid: '${uid}'});
    try { const meta = await s.saveDraft('initials--m--initial', new Blob([__bytes], {type: '${CANONICAL}'}), {durationMs: 1550}); return {ok: true, mimeType: meta.mimeType}; }
    catch (e) { return {ok: false, code: e.code, message: e.message}; } })()`);
  check('a Chrome-labelled take still saves the same way', chrome.ok && chrome.mimeType === CANONICAL, chrome);
} finally { b.close(); }
fs.writeFileSync(path.join(outDir, 'safari-mime-emulator-results.json'), JSON.stringify({project, environment: 'local emulators only; exact copy of the live Staging rules', sample: 'WebKit-recorded generated tone', results}, null, 2));
const failed = results.filter(r => !r.ok);
console.log(`${results.length - failed.length}/${results.length} Safari MIME emulator checks passed`);
process.exitCode = failed.length ? 1 : 0;
