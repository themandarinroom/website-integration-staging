// Phase D2 end-to-end check: real Firebase Web SDK + recorder UI + cloud draft store + PROPOSED rules, against the
// LOCAL emulators only (demo-pinyin). Headless Chrome with Chrome's fake microphone (simulated input, real WebM/Opus).
// Run (from the repository root, with `node dev/serve.mjs 8852` serving this checkout):
//   PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH firebase emulators:exec --only auth,firestore,storage --project demo-pinyin \
//     --config docs/proposals/pinyin-phase-d/firebase.emulator.json "node tests/browser/pinyin-cloud.emulator-browser.mjs <outDir>"
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] || 'pinyin-cloud-results');
const base = process.argv[3] || 'http://localhost:8852';
const project = process.env.GCLOUD_PROJECT || 'demo-pinyin';
if (!project.startsWith('demo-') || !process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run inside firebase emulators:exec with a demo- project.');
const FS = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const ST = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${project}.appspot.com/o`;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(outDir, {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const adminGet = async url => { const r = await fetch(url, {headers: {Authorization: 'Bearer owner'}}); return {status: r.status, body: r.ok ? await r.json() : null}; };
const seedTeacher = uid => fetch(`${FS}/authorizedTeachers/${uid}`, {method: 'PATCH', headers: {'Content-Type': 'application/json', Authorization: 'Bearer owner'}, body: JSON.stringify({fields: {active: {booleanValue: true}}})});
const fval = v => v && (v.stringValue ?? v.integerValue ?? v.booleanValue);

const INSTRUMENT = `(() => { const log = window.__mic = {calls: 0, tracks: []}; const md = navigator.mediaDevices; if (md?.getUserMedia) { const real = md.getUserMedia.bind(md); md.getUserMedia = async c => { log.calls++; const s = await real(c); log.tracks.push(...s.getTracks()); return s; }; } window.__liveTracks = () => log.tracks.filter(t => t.readyState === 'live').length; })();`;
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
const view = 'JSON.parse(JSON.stringify((({task,take,draft,phase,message,progress,playing,storeKind})=>({id:task?.id,take,draft,phase,message,progress,playing,storeKind}))(__pinyinCloud.ui.session.view())))';
const click = act => `document.querySelector('[data-act="${act}"]').click()`;
const harness = `${base}/dev/pinyin-cloud-emulator.html`;
const ready = 'Boolean(window.__pinyinCloud?.ui?.session?.view().loaded) && !document.querySelector("#recorder-workspace").hidden';

let uidA, uidB, firstVersion, firstPath;
const b = await launch(9350);
try {
  await b.goto(harness);
  await until(b, 'Boolean(window.__pinyinCloud)');
  // 1. Not yet authorised: denied, no workspace, no microphone.
  await b.evaluate(`document.querySelector('#emu-teacher-a').click()`);
  await until(b, 'document.querySelector("#recorder-auth-status").textContent.includes("not authorised")');
  uidA = await b.evaluate('__pinyinCloud.services.auth.currentUser.uid');
  check('signed-in but unauthorised account: denied, workspace hidden, no microphone', await b.evaluate('document.querySelector("#recorder-workspace").hidden && __mic.calls === 0'));
  // 2. Authorise A (admin bypass in the emulator), sign in again.
  await seedTeacher(uidA);
  await b.evaluate(`__pinyinCloud.services.authSdk.signOut(__pinyinCloud.services.auth)`); await sleep(500);
  await b.evaluate(`document.querySelector('#emu-teacher-a').click()`);
  check('authorised teacher: cloud workspace opens', await until(b, ready));
  check('the notice says cloud drafts, private to the teacher', await b.evaluate(`document.querySelector('#recorder-local-note').textContent.startsWith('Cloud drafts.') && ${view}.storeKind === 'cloud'`));
  await b.shot('01-cloud-signed-in');
  // 3. Record → Stop → Save & Next.
  await b.evaluate(click('record')); await until(b, `${view}.phase === 'recording'`); await sleep(1500);
  await b.evaluate(click('stop')); await until(b, `${view}.take !== null`);
  const take = (await b.evaluate(view)).take;
  check('take is WebM/Opus (inspected bytes)', take.mimeType === 'audio/webm;codecs=opus', {take});
  await b.evaluate(click('save-next'));
  check('Save & Next uploads, saves the draft and advances', await until(b, `${view}.progress.saved === 1 && ${view}.id === 'initials--b--example'`, 20000), {message: (await b.evaluate(view)).message});
  await b.shot('02-cloud-saved-next');
  // 4. What is stored (admin read of the emulator).
  const draft = await adminGet(`${FS}/pinyinDrafts/${uidA}/slots/initials--b--initial`);
  firstVersion = fval(draft.body?.fields?.versionId); firstPath = fval(draft.body?.fields?.storagePath);
  const version = await adminGet(`${FS}/pinyinAudioVersions/${firstVersion}`);
  const object = await adminGet(`${ST}/${encodeURIComponent(firstPath)}`);
  check('private draft + immutable version record in Firestore', draft.status === 200 && version.status === 200 && fval(version.body.fields.ownerUid) === uidA, {versionId: firstVersion});
  check('Storage object: WebM/Opus content type, private no-store, owner metadata', object.status === 200 && object.body.contentType === 'audio/webm;codecs=opus' && object.body.cacheControl === 'private, no-store' && object.body.metadata?.ownerUid === uidA && /^pinyin\/initials\/initials--b--initial\/v\d{13}-[0-9a-f]{8}\.webm$/.test(firstPath),
    {path: firstPath, contentType: object.body?.contentType, cacheControl: object.body?.cacheControl, size: object.body?.size});
  // 5. Preview the saved draft (rules-enforced getBlob).
  await b.evaluate(`__pinyinCloud.ui.session.select('initials--b--initial')`);
  await b.evaluate(click('preview'));
  check('saved cloud draft previews (getBlob through the rules)', await until(b, `${view}.playing === true`, 8000), {message: (await b.evaluate(view)).message});
  await until(b, `${view}.playing === false`, 8000);
  await b.evaluate(`__pinyinCloud.ui.session.select('initials--b--example')`);
  // 6. Network failure during save: stay, keep take; retry succeeds with one object.
  await b.evaluate(click('record')); await until(b, `${view}.phase === 'recording'`); await sleep(1200);
  await b.evaluate(click('stop')); await until(b, `${view}.take !== null`);
  await b.offline(true);
  await b.evaluate(click('save-next'));
  await until(b, `${view}.phase === 'idle' && ${view}.message?.kind === 'error'`, 30000);
  let v = await b.evaluate(view);
  check('offline save fails clearly, stays on the slot and keeps the take', v.id === 'initials--b--example' && v.take && v.message.kind === 'error', {message: v.message});
  await b.shot('03-cloud-save-failed');
  await b.offline(false); await sleep(800);
  await b.evaluate(click('save-next'));
  check('retry after reconnecting saves and advances', await until(b, `${view}.progress.saved === 2 && ${view}.id === 'initials--p--initial'`, 30000), {message: (await b.evaluate(view)).message});
  const objects = (await adminGet(`${ST}?prefix=${encodeURIComponent('pinyin/initials/initials--b--example/')}`)).body?.items || [];
  check('exactly one object for the retried slot', objects.length === 1, {objects: objects.map(o => o.name)});
  // 7. The client cannot write the published chart.
  const publishAttempt = await b.evaluate(`(async () => { const {firestoreSdk: f, db} = __pinyinCloud.services; try { await f.setDoc(f.doc(db, 'pinyinPublished', 'initials'), {schemaVersion: 1}); return 'written'; } catch (e) { return e.code; } })()`);
  check('client write to pinyinPublished is denied by the rules', publishAttempt === 'permission-denied', {publishAttempt});
  // 8. Remove draft (two-step): pointer only.
  await b.evaluate(`__pinyinCloud.ui.session.select('initials--b--initial')`);
  await b.evaluate(click('delete')); await b.evaluate(click('delete'));
  await until(b, `${view}.progress.saved === 1`);
  const afterDelete = [await adminGet(`${FS}/pinyinDrafts/${uidA}/slots/initials--b--initial`), await adminGet(`${FS}/pinyinAudioVersions/${firstVersion}`), await adminGet(`${ST}/${encodeURIComponent(firstPath)}`)];
  check('removing a draft deletes only the pointer (version and object kept)', afterDelete[0].status === 404 && afterDelete[1].status === 200 && afterDelete[2].status === 200);
  await b.shot('04-cloud-after-remove');
  // 9. Teacher B: no access to A's drafts.
  await b.evaluate(`__pinyinCloud.services.authSdk.signOut(__pinyinCloud.services.auth)`); await sleep(500);
  await b.evaluate(`document.querySelector('#emu-teacher-b').click()`);
  await until(b, 'Boolean(__pinyinCloud.services.auth.currentUser)');
  uidB = await b.evaluate('__pinyinCloud.services.auth.currentUser.uid');
  await seedTeacher(uidB);
  await b.evaluate(`__pinyinCloud.services.authSdk.signOut(__pinyinCloud.services.auth)`); await sleep(500);
  await b.evaluate(`document.querySelector('#emu-teacher-b').click()`);
  await until(b, ready);
  check('teacher B starts with no drafts', (await b.evaluate(view)).progress.saved === 0);
  const peek = await b.evaluate(`(async () => { const {firestoreSdk: f, db} = __pinyinCloud.services; try { await f.getDoc(f.doc(db, 'pinyinDrafts', '${uidA}', 'slots', 'initials--b--example')); return 'read'; } catch (e) { return e.code; } })()`);
  check('teacher B cannot read teacher A’s draft (rules)', peek === 'permission-denied', {peek});
  const peekAudio = await b.evaluate(`(async () => { const {storageSdk: s, storage} = __pinyinCloud.services; try { await s.getBlob(s.ref(storage, '${firstPath}')); return 'read'; } catch (e) { return e.code; } })()`);
  check('teacher B cannot read teacher A’s audio, even after A previewed it in the same browser (rules + no-store)', peekAudio === 'storage/unauthorized', {peekAudio});
} finally { b.close(); }

// 10. Another computer (fresh browser profile): teacher A resumes from the cloud.
const c = await launch(9351);
try {
  await c.goto(harness); await until(c, 'Boolean(window.__pinyinCloud)');
  await c.evaluate(`document.querySelector('#emu-teacher-a').click()`);
  await until(c, ready);
  check('another computer: the same teacher resumes from the cloud drafts', await until(c, `${view}.progress.saved === 1`), {progress: (await c.evaluate(view)).progress});
  await c.shot('05-cloud-other-computer');
} finally { c.close(); }

fs.writeFileSync(path.join(outDir, 'cloud-emulator-results.json'), JSON.stringify({project, environment: 'local emulators only (auth, firestore, storage); proposed rules', microphone: 'Chrome fake device (simulated input)', results}, null, 2));
const failed = results.filter(r => !r.ok);
console.log(`${results.length - failed.length}/${results.length} cloud emulator checks passed`);
process.exitCode = failed.length ? 1 : 0;
