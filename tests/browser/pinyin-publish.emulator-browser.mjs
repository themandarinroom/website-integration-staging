// Phase D3 end-to-end check of Review & Publish: real Firebase Web SDK + the recorder UI + the publication Functions,
// against the LOCAL emulators only (demo-pinyin: Auth, Firestore, Storage, Functions) with the proposed rules.
// Synthetic WebM/Opus drafts are uploaded through the real cloud store (rules apply); one slot is recorded through the
// UI with Chrome's fake microphone. Run from the repository root, with `node dev/serve.mjs <port>` serving this checkout:
//   PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH firebase emulators:exec --project demo-pinyin \
//     --config docs/proposals/pinyin-phase-d/firebase.d3-emulator.json \
//     "node tests/browser/pinyin-publish.emulator-browser.mjs <outDir> http://localhost:<port>"
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] || 'pinyin-publish-results');
const base = process.argv[3] || 'http://localhost:8852';
const project = process.env.GCLOUD_PROJECT || 'demo-pinyin';
if (!project.startsWith('demo-') || !process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run inside firebase emulators:exec with a demo- project.');
const FS = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(outDir, {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const seedTeacher = uid => fetch(`${FS}/authorizedTeachers/${uid}`, {method: 'PATCH', headers: {'Content-Type': 'application/json', Authorization: 'Bearer owner'}, body: JSON.stringify({fields: {active: {booleanValue: true}}})});

async function launch(port) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-publish-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'], {stdio: 'ignore'});
  let version; for (let i = 0; i < 50 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(version.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let id = 0; const pending = new Map(), listeners = [], errors = [];
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach(fn => fn(m)); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); ws.send(JSON.stringify({id: n, method, params, sessionId})); });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const page = (m, p) => send(m, p, sessionId);
  await page('Page.enable'); await page('Runtime.enable'); await page('Network.enable');
  listeners.push(m => {
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', {accept: true}, sessionId).catch(() => {});
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  });
  const size = (width, height, mobile = false) => page('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile});
  await size(1440, 900);
  const evaluate = async expr => { const r = await page('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const goto = async url => { const loaded = new Promise(r => { const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } }; listeners.push(fn); }); await page('Page.navigate', {url}); await loaded; await sleep(800); };
  const shot = async (name, full = true) => {
    const metrics = await page('Page.getLayoutMetrics');
    const height = Math.ceil(metrics.cssContentSize?.height || 900);
    const {data} = await page('Page.captureScreenshot', {format: 'png', captureBeyondViewport: full, ...(full ? {clip: {x: 0, y: 0, width: metrics.cssLayoutViewport.clientWidth, height: Math.min(height, 6000), scale: 1}} : {})});
    fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64'));
  };
  const offline = on => page('Network.emulateNetworkConditions', {offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  return {evaluate, goto, shot, offline, size, errors, close: () => { try { ws.close(); } catch {} proc.kill(); }};
}
const until = async (b, expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await b.evaluate(expr)) return true; } catch {} await sleep(150); } return false; };
const ready = 'Boolean(window.__pinyinCloud?.ui?.session?.view().loaded) && !document.querySelector("#recorder-workspace").hidden';
const text = selector => `document.querySelector(${JSON.stringify(selector)}).textContent`;
const clickSel = selector => `document.querySelector(${JSON.stringify(selector)}).click()`;
const view = 'JSON.parse(JSON.stringify((({task,take,draft,phase,message,progress})=>({id:task?.id,take,draft,phase,message,progress}))(__pinyinCloud.ui.session.view())))';
// Uploads synthetic WebM/Opus drafts through the real cloud store (real SDK; the proposed rules apply).
const SEED = `async (slots, seed) => {
  const {createCloudDraftStore} = await import('/dist/pinyin-recorder/cloud-draft-store.mjs');
  const {services} = __pinyinCloud;
  const store = createCloudDraftStore({services, uid: services.auth.currentUser.uid});
  const bytes = i => { const b = new Uint8Array(6000 + i); b.set([0x1a,0x45,0xdf,0xa3,0x9f,0x42,0x82,0x84]); b.set(new TextEncoder().encode('webm'), 8); b.set(new TextEncoder().encode('A_OPUS'), 60); b.set(new TextEncoder().encode('OpusHead'), 90); b.fill(seed % 200, 200); return b; };
  let i = 0;
  for (const slot of slots) await store.saveDraft(slot, new Blob([bytes(i++)], {type: 'audio/webm;codecs=opus'}), {durationMs: 1400});
  await __pinyinCloud.ui.session.load();
  return slots.length;
}`;
const manifest = async () => { const r = await fetch(`${FS}/pinyinPublished/initials`); return r.ok ? await r.json() : null; };
const revisionOf = m => Number(m?.fields?.revision?.integerValue || 0);
const signIn = async (b, who) => {
  await b.evaluate(`__pinyinCloud.services.authSdk.signOut(__pinyinCloud.services.auth)`); await sleep(400);
  await b.evaluate(clickSel(`#emu-teacher-${who}`));
  await until(b, `Boolean(__pinyinCloud.services.auth.currentUser)`);
  const uid = await b.evaluate('__pinyinCloud.services.auth.currentUser.uid');
  await seedTeacher(uid);
  await b.evaluate(`__pinyinCloud.services.authSdk.signOut(__pinyinCloud.services.auth)`); await sleep(400);
  await b.evaluate(clickSel(`#emu-teacher-${who}`));
  await until(b, ready);
  return uid;
};

const b = await launch(9361);
try {
  await b.goto(`${base}/dev/pinyin-cloud-emulator.html`);
  await until(b, 'Boolean(window.__pinyinCloud)');
  await signIn(b, 'a');
  const slots = await b.evaluate(`__pinyinCloud.ui.session.view().list.map(t => t.id)`);
  check('the recorder lists the 46 accepted slots', slots.length === 46);
  check('Record / Review & Publish switch is shown for cloud drafts', await b.evaluate(`!document.querySelector('#recorder-modes').hidden`));

  // 1. 45 of 46 drafts: Review blocks publication and offers the missing slot.
  await b.evaluate(`(${SEED})(${JSON.stringify(slots.filter(s => s !== 'initials--w--example'))}, 1)`);
  await b.evaluate(clickSel('[data-mode="review"]'));
  await until(b, `!document.querySelector('#recorder-review').hidden && document.querySelector('#review-history').textContent.includes('No publications')`);
  check('incomplete chart: 1 missing, Publish disabled, first missing slot offered',
    await b.evaluate(`document.querySelector('#review-publish').disabled && ${text('#review-readiness')}.includes('1 recording missing') && ${text('#review-open-missing')}.includes('五')`), {readiness: await b.evaluate(text('#review-readiness'))});
  check('recording workspace is hidden while reviewing', await b.evaluate(`document.querySelector('#recorder-record').hidden`));
  await b.shot('01-review-incomplete');

  // 2. Jump to the missing slot, record it through the UI (Save & Next behaviour unchanged).
  await b.evaluate(clickSel('#review-open-missing'));
  check('"Record …" opens the missing slot in the recording workspace', await until(b, `${view}.id === 'initials--w--example' && !document.querySelector('#recorder-record').hidden`));
  await b.evaluate(clickSel('[data-act="record"]')); await until(b, `${view}.phase === 'recording'`); await sleep(1500);
  await b.evaluate(clickSel('[data-act="stop"]')); await until(b, `${view}.take !== null`);
  await b.evaluate(clickSel('[data-act="save-next"]'));
  check('the last slot is recorded and saved with Save & Next', await until(b, `${view}.progress.saved === 46`, 30000), {message: (await b.evaluate(view)).message});

  // 3. Ready: publish with an explicit confirmation.
  await b.evaluate(clickSel('[data-mode="review"]'));
  check('complete chart: Ready to publish r1 (46 new)', await until(b, `!document.querySelector('#review-publish').disabled && ${text('#review-readiness')}.includes('46 recordings will change')`));
  await b.shot('02-review-ready');
  await b.evaluate(clickSel('#review-publish'));
  check('Publish asks for confirmation first', await b.evaluate(`!document.querySelector('#review-confirm').hidden && ${text('#review-confirm-text')}.includes('first publication')`));
  await b.shot('03-publish-confirm');
  await b.evaluate(`document.querySelector('#review-confirm-yes').click(); document.querySelector('#review-confirm-yes').click();`);   // double press
  check('published r1 (one publication despite a double press)', await until(b, `${text('#review-message')}.includes('published successfully as r1') && !${text('#review-message')}.includes('Students')`, 40000), {message: await b.evaluate(text('#review-message'))});
  const m1 = await manifest();
  check('students can read the manifest (anonymous get): r1, 46 recordings', revisionOf(m1) === 1 && Object.keys(m1.fields.recordings.mapValue.fields).length === 46);
  check('history shows r1 as Active', await until(b, `document.querySelector('#review-history .is-active')?.textContent.includes('r1')`));
  // The slot recorded through the UI is real WebM/Opus audio (the seeded ones are synthetic bytes, not decodable).
  const publishedUrl = await b.evaluate(`__pinyinCloud.ui.session.view().publishedManifest.recordings['initials--w--example'].url`);
  const fetched = await fetch(publishedUrl);
  check('the published URL serves the recording anonymously (no sign-in, token URL)', fetched.status === 200 && (await fetched.arrayBuffer()).byteLength > 1000, {status: fetched.status, url: publishedUrl.replace(/token=.*/, 'token=…')});
  const playError = await b.evaluate(`new Promise(resolve => { const a = new Audio(${JSON.stringify('__URL__')}); a.oncanplay = () => resolve('ok'); a.onerror = () => resolve('error ' + (a.error && a.error.code)); a.load(); setTimeout(() => resolve('timeout'), 8000); })`.replace('__URL__', publishedUrl));
  check('the published recording (recorded in the UI) loads in an audio element', playError === 'ok', {playError});
  await b.shot('04-published-r1');

  // 4. Replace one recording → r2 (45 carried over).
  await b.evaluate(`(${SEED})(['initials--zh--example'], 7)`);
  check('one new draft: Ready to publish r2 with 1 replaced', await until(b, `${text('#review-readiness')}.includes('1 recording will change') && ${text('#review-publish')} === 'Publish r2'`), {readiness: await b.evaluate(text('#review-readiness'))});
  check('students still get r1 before publishing', revisionOf(await manifest()) === 1);
  await b.shot('05-review-one-replaced');
  await b.evaluate(clickSel('#review-publish')); await b.evaluate(clickSel('#review-confirm-yes'));
  check('published r2', await until(b, `${text('#review-message')}.includes('published successfully as r2')`, 40000));

  // 5. Roll back to r1 → r3, with confirmation; newer publications kept.
  await until(b, `Boolean(document.querySelector('[data-restore="1"]'))`);
  await b.evaluate(clickSel('[data-restore="1"]'));
  check('Restore asks for confirmation and explains the outcome', await b.evaluate(`${text('#review-confirm-text')}.includes('Restore r1?') && ${text('#review-confirm-text')}.includes('r2 and every other publication stay in the history')`));
  await b.shot('06-restore-confirm');
  await b.evaluate(clickSel('#review-confirm-yes'));
  check('restored r1 as r3', await until(b, `${text('#review-message')}.includes('Restored r1 as r3')`, 40000), {message: await b.evaluate(text('#review-message'))});
  check('history lists r3 (active), r2 and r1', await until(b, `document.querySelectorAll('#review-history li').length === 3 && document.querySelector('#review-history .is-active').textContent.includes('Restored r1')`));
  check('after the rollback the draft differs from published again (drafts untouched)', await until(b, `${text('#review-readiness')}.includes('1 recording will change')`));
  await b.shot('07-history-after-restore');

  // 6. Teacher B: sees the published chart, nothing of A's drafts; can contribute their own slot.
  await b.evaluate(clickSel('[data-mode="record"]'));
  await signIn(b, 'b');
  check('teacher B starts with no drafts (A’s drafts stay private)', (await b.evaluate(view)).progress.saved === 0);
  await b.evaluate(clickSel('[data-mode="review"]'));
  check('teacher B: 46 published, nothing to publish, history visible', await until(b, `${text('#review-readiness')}.includes('Nothing new to publish') && document.querySelectorAll('#review-history li').length === 3 && ${text('#review-history')}.includes('another teacher')`));
  await b.shot('08-teacher-b-review');

  // 7. A stale review is refused (another publication finished first) and the page refreshes.
  await b.evaluate(`(${SEED})(['initials--x--initial'], 9)`);
  await until(b, `${text('#review-publish')} === 'Publish r4'`);
  await b.evaluate(`(async () => { const {createCloudDraftStore} = await import('/dist/pinyin-recorder/cloud-draft-store.mjs'); const s = __pinyinCloud.services; return createCloudDraftStore({services: s, uid: s.auth.currentUser.uid}).restore({fromRevision: 2, expectedRevision: 3, requestId: 'e2e-other-tab-1'}); })()`);
  await b.evaluate(clickSel('#review-publish')); await b.evaluate(clickSel('#review-confirm-yes'));
  check('stale review: refused with "changed since you reviewed", nothing published over it', await until(b, `${text('#review-message')}.includes('changed since you reviewed')`, 30000) && revisionOf(await manifest()) === 4, {message: await b.evaluate(text('#review-message'))});
  check('the page reloads the current publication (now offers r5)', await until(b, `${text('#review-publish')} === 'Publish r5'`));
  await b.shot('09-stale-review');

  // 8. Network failure during publication: unknown outcome, nothing lost; retry is safe.
  await b.offline(true);
  await b.evaluate(clickSel('#review-publish')); await b.evaluate(clickSel('#review-confirm-yes'));
  check('offline publish: clear "could not be confirmed" message, chart unchanged', await until(b, `${text('#review-message')}.includes('could not be confirmed') || ${text('#review-message')}.includes('reloaded')`, 90000) && revisionOf(await manifest()) === 4, {message: await b.evaluate(text('#review-message'))});
  await b.shot('10-offline-publish');
  await b.offline(false); await sleep(1500);
  await b.evaluate(clickSel('#review-publish')); await b.evaluate(clickSel('#review-confirm-yes'));
  check('retry after reconnecting publishes r5 once', await until(b, `${text('#review-message')}.includes('published successfully as r5')`, 40000) && revisionOf(await manifest()) === 5, {message: await b.evaluate(text('#review-message'))});

  // 9. Layouts. D3.6: on iPad 9 sizes (810×1080 portrait, 1080×810 landscape, touch emulation) the mode switch is on screen
  // without scrolling, and Review & Publish keeps Publish, the history and Restore reachable, with no sideways overflow.
  const reachable = `(() => { const v = el => el && !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
    const sw = document.querySelector('#recorder-modes'); const r = sw.getBoundingClientRect();
    const buttons = [...sw.querySelectorAll('[data-mode]')];
    return {switchOnScreen: v(sw) && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
      bothModes: buttons.length === 2 && buttons.every(btn => v(btn) && btn.getBoundingClientRect().height >= 44),
      noSidewaysOverflow: document.documentElement.scrollWidth <= innerWidth,
      publish: v(document.querySelector('#review-publish')), history: document.querySelectorAll('#review-history li').length >= 1,
      restore: [...document.querySelectorAll('[data-restore]')].some(v)}; })()`;
  for (const [w, h, name] of [[810, 1080, '11a-ipad9-portrait'], [1080, 810, '11b-ipad9-landscape']]) {
    await b.size(w, h, true); await sleep(400); await b.evaluate('window.scrollTo(0, 0)');
    const r = await b.evaluate(reachable);
    check(`iPad 9 ${w}×${h}: Record / Review & Publish switch on screen, Publish, history and Restore reachable`, Object.values(r).every(Boolean), r);
    await b.shot(name);
  }
  await b.size(820, 1180, true); await sleep(400); await b.shot('11-review-ipad-portrait');
  await b.size(390, 844, true); await sleep(400); await b.shot('12-review-mobile');
  await b.size(1440, 900);
  check('no uncaught page errors', b.errors.length === 0, {errors: b.errors});
} catch (error) {
  check('run completed', false, {error: error.message});
} finally {
  b.close();
}
const passed = results.filter(r => r.ok).length;
console.log(`\n${passed}/${results.length} D3 Review & Publish browser checks passed`);
fs.writeFileSync(path.join(outDir, 'publish-browser-results.json'), JSON.stringify({environment: 'local emulators only (demo-pinyin): auth, firestore, storage, functions; proposed rules; synthetic WebM/Opus drafts + one fake-microphone recording', results}, null, 2));
process.exitCode = passed === results.length ? 0 : 1;
