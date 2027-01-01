// Radicals: automated browser check (headless Chrome via the DevTools protocol; no Firebase writes).
//   node dev/serve.mjs 8894 &
//   node tests/browser/radicals.browser.mjs <outDir> [base URL] [part]
// Emulated viewports only. This is NOT a real-device (iPad, Chromebook, Safari) acceptance test.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const out = path.resolve(process.argv[2] || 'radicals-results'), base = process.argv[3] || 'http://localhost:8894/dist/index.html', part = process.argv[4];
fs.mkdirSync(out, {recursive: true});
const VIEWS = {desktop: [1440, 1000, false], chromebook: [1366, 657, false], 'ipad7-landscape': [1080, 720, true, 2], 'ipad-landscape-full': [1080, 810, true, 2], 'ipad-portrait': [810, 1010, true, 2], phone: [375, 700, true, 2]};
// Each viewport runs once for Nature (with the home page), and once for each of the other open groups.
const PARTS = [...Object.keys(VIEWS).flatMap(v => [v, `${v}-animals`, `${v}-people`, `${v}-everyday`, `${v}-sky`, `${v}-shapes`]), 'behaviour', 'behaviour-animals', 'behaviour-people', 'behaviour-everyday', 'behaviour-sky', 'behaviour-shapes', 'break'], group = part?.match(/-(animals|people|everyday|sky|shapes)$/)?.[1], kind = part?.replace(/-(animals|people|everyday|sky|shapes)$/, ''), colour = {animals: 'rgb(192, 100, 15)', people: 'rgb(51, 102, 176)', everyday: 'rgb(122, 74, 158)', sky: 'rgb(43, 115, 133)', shapes: 'rgb(163, 74, 102)'}[group] ?? 'rgb(79, 152, 25)';
if (!part) {
  const codes = []; const queue = [...PARTS];
  const worker = async () => { for (let p; (p = queue.shift());) { const c = spawn(process.execPath, [process.argv[1], out, base, p], {stdio: 'inherit'}); codes.push(await new Promise(r => c.on('exit', r))); } };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  const all = PARTS.map(p => JSON.parse(fs.readFileSync(path.join(out, `results-${p}.json`), 'utf8')));
  console.log(`TOTAL ${all.flat().filter(r => r.ok).length}/${all.flat().length} passed`); process.exit(codes.some(Boolean) ? 1 : 0);
}
const results = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, detail) => { results.push({name: `${part}: ${name}`, ok: Boolean(ok), detail}); if (!ok) console.log(`✖ ${part}: ${name} ${JSON.stringify(detail ?? '')}`); };
const port = 9500 + PARTS.indexOf(part);
const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-rad-'))}`, '--no-first-run', '--hide-scrollbars'], {stdio: 'ignore'});
process.on('exit', () => proc.kill());
let up; for (let i = 0; i < 60 && !up; i++) { try { up = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(150); } }
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {method: 'PUT'})).json();
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, {once: true}));
let id = 0; const pending = new Map(), problems = [];
ws.addEventListener('message', ({data}) => { const m = JSON.parse(data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) problems.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url || ''}`); });
const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; pending.set(n, m => m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result)); ws.send(JSON.stringify({id: n, method, params})); });
const js = async expression => { const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', {enabled: true});
// Records speech and every start of the stroke animation.
await send('Page.addScriptToEvaluateOnNewDocument', {source: `(()=>{let now=null;window.__said=[];window.__plays=0;window.__forms=0;window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Tingting',lang:'zh-CN',localService:true}],speak(u){window.__said.push(u.text+'|'+u.voice?.name);now=u;setTimeout(()=>{if(now!==u)return;u.onstart?.();setTimeout(()=>{if(now!==u)return;now=null;u.onend?.()},300)},10)},cancel(){const u=now;now=null;u?.onerror?.()}}});
 new MutationObserver(l=>{for(const m of l)if(m.oldValue!==null&&m.target.dataset?.state==='playing'){if(m.target.closest('[data-form-strokes]'))window.__forms++;else window.__plays++}}).observe(document,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['data-state']})})()`});
const HOME = '#/hanzi/basics/radicals', WATER = `${HOME}/water`;
const until = async (test, ms = 20000) => { for (let t = 0; t < ms; t += 60) { if (await js(test).catch(() => false)) return true; await sleep(60); } return false; };
const ready = `[...document.querySelectorAll('.rad-page')].length===1&&[...document.images].every(i=>i.complete)`;
const go = async hash => { await send('Page.navigate', {url: 'about:blank'}); await send('Page.navigate', {url: base + hash}); await until(ready); await sleep(150); };
const view = async ([w, h, touch, dpr = 1]) => { await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: dpr, mobile: touch}); await send('Emulation.setTouchEmulationEnabled', {enabled: touch}); };
const shot = async name => { const h = await js('document.documentElement.scrollHeight'), w = await js('innerWidth'); fs.writeFileSync(path.join(out, `${part}-${name}.png`), Buffer.from((await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: {x: 0, y: 0, width: w, height: h, scale: 1}})).data, 'base64')); };
const press = async selector => { const [x, y] = await js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1}); };
const FORMS = {person: '亻', heart: '忄', hand: '扌', dog: '犭', ox: '牜', speech: '讠', food: '饣', metal: '钅', knife: '刂', foot: '⻊'}, FORM_STROKES = {person: 2, heart: 3, hand: 3, dog: 3, ox: 4, speech: 2, food: 3, metal: 5, knife: 2, foot: 7}, formDone = `document.querySelector('[data-form-strokes] svg')?.dataset.state==='done'`;
const done = `document.querySelector('.hc-strokes')?.dataset.state==='done'`;

if (VIEWS[kind]) {
  await view(VIEWS[kind]); const phone = kind === 'phone';
  if (!group) {
  await go(HOME);
  const h = await js(`(()=>{const c=[...document.querySelectorAll('.rad-card')],g=[...document.querySelectorAll('.rad-group')];return {n:c.length,g:g.map(x=>x.querySelector('h2').textContent+':'+[...x.querySelectorAll('.rad-card')].map(y=>y.textContent).join('')),cols:new Set([...g[0].querySelectorAll('.rad-card')].map(x=>Math.round(x.getBoundingClientRect().x))).size,bg:new Set(g.map(x=>getComputedStyle(x).backgroundColor)).size,over:document.documentElement.scrollWidth-innerWidth,small:c.filter(x=>x.offsetHeight<44||x.offsetWidth<44).length,v:document.querySelector('.rad-version').textContent}})()`);
  check('home: six groups, 36 radicals in order, six colours', h.n === 36 && h.bg === 6 && h.g.join('|') === 'People & Body:人女口心手月|Nature:氵木艹火山土|Animals:犬虫鸟鱼马牛|Everyday Life:言食金纟王刀|Sky & Movement:日雨足辶走彳|Shapes & Structures:大小囗宀门目', h);
  check(`home: ${phone ? 3 : 6} in a row, no sideways scroll, large enough to tap`, h.cols === (phone ? 3 : 6) && h.over <= 0 && !h.small, h);
  await shot('home');
  }
  for (const [slug, usual, other = {}] /* first and last coloured stroke, or three separate ones */ of group === 'shapes'
    ? [['big', [0, 2], {0: [1, 3], 2: [6, 8]}], ['small', [0, 2], {3: [2, 4]}], ['enclosure', [0, 1, 7], {1: [0, 1, 6], 2: [0, 1, 5]}], ['roof', [0, 2]], ['door', [0, 2]], ['eye', [0, 4], {2: [4, 8], 3: [4, 8]}]]
    : group === 'sky' ? [['sun', [0, 3], {0: [0, 11], 2: [1, 4], 3: [3, 6]}], ['rain', [0, 7]], ['foot', [0, 6]], ['movement', [4, 6]], ['walk', [0, 6]], ['step', [0, 2]]]
    : group === 'everyday' ? [['speech', [0, 1], {3: [12, 18]}], ['food', [0, 2], {1: [7, 15]}], ['metal', [0, 4]], ['thread', [0, 2], {3: [0, 4]}], ['jade', [0, 3], {3: [0, 7]}], ['knife', [2, 3], {1: [7, 8], 2: [9, 10], 3: [0, 1]}]]
    : group === 'people' ? [['person', [0, 1], {3: [0, 3]}], ['woman', [0, 2], {3: [3, 5]}], ['mouth', [0, 2], {3: [5, 7]}], ['heart', [0, 2], {2: [9, 12], 3: [3, 14]}], ['hand', [0, 2], {2: [6, 9], 3: [8, 11]}], ['moon', [0, 3], {0: [4, 7], 2: [0, 7], 3: [4, 7]}]]
    : group === 'animals' ? [['dog', [0, 2], {2: [6, 9], 3: [12, 15]}], ['insect', [0, 5]], ['bird', [], {0: [2, 6], 1: [5, 9], 2: [7, 11], 3: [13, 17]}], ['fish', [0, 7], {0: [7, 14]}], ['horse', [0, 2], {1: [3, 5]}], ['ox', [0, 3], {0: [3, 6], 1: [5, 8]}]]
    : [['water', [0, 2]], ['wood', [0, 3], {1: [0, 7]}], ['grass', [0, 2]], ['fire', [0, 3], {3: [1, 4]}], ['mountain', [0, 2], {0: [4, 6]}], ['earth', [0, 2], {1: [12, 14], 2: [4, 6]}]]) {
  await go(`${HOME}/${slug}`); await until(done);
  await until(`[...document.querySelectorAll('.rad-page img')].every(i=>i.naturalWidth)`, 20000); // a real host is slower than this computer
  const e = await js(`(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),m=q('.rad-main'),f=q('.rad-family'),t=q('.rad-top'),v=q('.rad-version'),all=[...document.querySelectorAll('.rad-explorer button')].map(b=>b.getBoundingClientRect()),hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
    const glyphs=[...document.querySelectorAll('.rad-char,.rad-name h1,.rad-english,.rad-art')].map(x=>x.getBoundingClientRect());
    return {m:[m.top,m.bottom,m.right],f:[f.top,f.bottom,f.left],over:document.documentElement.scrollWidth-innerWidth,small:all.filter(r=>r.width<44||r.height<44).length,hits:all.some((a,i)=>all.some((b,j)=>i<j&&hit(a,b)))||all.some(a=>glyphs.some(b=>hit(a,b))),
    outside:[...document.querySelectorAll('.rad-page *')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&!x.closest('.sr-only')&&(r.right>innerWidth+1||r.left<-1)}).length,
    img:[...document.querySelectorAll('.rad-page img')].map(i=>[i.naturalWidth,Math.abs(i.clientWidth/i.clientHeight-i.naturalWidth/i.naturalHeight)<.03]),vr:Math.abs(v.right-t.right)<2,bottom:q('.rad-note').bottom+scrollY,
    parts:[...document.querySelectorAll('.rad-char')].map(c=>[...c.querySelectorAll('path')].map(p=>getComputedStyle(p).fill)),frames:[...document.querySelectorAll('.rad-example')].every(x=>{const s=getComputedStyle(x);return s.borderStyle==='none'&&s.boxShadow==='none'&&s.backgroundColor==='rgba(0, 0, 0, 0)'})}})()`);
  check(`${slug}: nothing outside the page, no overlaps, buttons at least 44 px`, e.over <= 0 && !e.outside && !e.hits && !e.small, e);
  check(`${slug}: five pictures loaded in their own proportions`, e.img.length === 5 && e.img.every(i => i[0] === 640 && i[1]), e.img);
  check(`${slug}: only the strokes of the radical are in the colour of the group, the others black`, e.parts.length === 4 && e.parts.every((p, n) => p.every((c, i) => c === (((r = other[n] ?? usual) => r.length === 3 ? r.includes(i) : i >= r[0] && i <= r[1])() ? colour : 'rgb(0, 0, 0)'))), e.parts);
  check(`${slug}: examples have no frame, background or shadow; version at the right edge`, e.frames && e.vr);
  check(`${slug}: ${phone ? 'one column' : 'two columns with level top and bottom'}`, phone ? e.f[0] >= e.m[1] : Math.abs(e.m[0] - e.f[0]) < 1 && Math.abs(e.m[1] - e.f[1]) < 1 && e.f[2] > e.m[2], e);
  results.push({name: `${part}: ${slug}: page bottom ${Math.round(e.bottom)} of ${VIEWS[kind][1]} px`, ok: true});
  check(`${slug}: no stroke touches the replay arrow, and it stays in the panel`, await js(`(()=>{const r=document.querySelector('.rad-replay svg').getBoundingClientRect(),m=document.querySelector('.rad-main').getBoundingClientRect();return r.right<m.right-4&&[...document.querySelectorAll('.rad-strokes .hc-stroke-ghost')].map(p=>p.getBoundingClientRect()).every(p=>p.right<r.left||p.left>r.right||p.bottom<r.top||p.top>r.bottom)})()`));
  if (FORMS[slug]) {
    await until(formDone); await sleep(60);
    const g = await js(`(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),a=box('[data-form-replay] svg'),m=box('.rad-main'),b=box('[data-form-replay]'),s=document.querySelector('[data-form-strokes]');return {n:s.querySelectorAll('.hc-stroke-line').length,clear:[...document.querySelectorAll('.rad-forms path')].filter(p=>!p.closest('defs')).map(p=>p.getBoundingClientRect()).every(p=>p.right<a.left||p.bottom<a.top),right:a.left>=s.getBoundingClientRect().right-4&&a.top>s.getBoundingClientRect().top+s.offsetHeight/2,inside:a.right<m.right-4&&a.bottom<m.bottom-4,size:[a.width,a.height,b.width,b.height].join(),fill:getComputedStyle(s.querySelector('.hc-stroke-ghost')).fill,viewBox:s.firstElementChild.getAttribute('viewBox')}})()`);
    check(`${slug}: ${FORMS[slug]} is written in ${g.n} strokes, its arrow at the lower right touches nothing and stays in the panel`, g.n === FORM_STROKES[slug] && g.clear && g.right && g.inside && g.size === '18,18,44,44' && g.fill === 'rgb(17, 17, 17)' && g.viewBox !== '0 0 1024 1024', g);
  } else check(`${slug}: one replay arrow`, await js(`document.querySelectorAll('.rad-replay').length===1`));
  await shot(slug);
  }
}
if (part === 'behaviour') {
  await view(VIEWS.desktop); await go('#/hanzi/basics');
  check('entry card: no Coming soon, opens Radicals', await js(`(()=>{const c=document.querySelector('a[href="${HOME}"]');return !/Coming soon/.test(c.textContent)&&!!c.querySelector('img')})()`));
  await press(`a[href="${HOME}"]`); check('Radicals home opens', await until(`location.hash==='${HOME}'&&document.querySelectorAll('.rad-card').length===36`));
  check('all 36 radicals are open', await js(`document.querySelectorAll('a.rad-card').length===36&&!document.querySelector('.is-closed')`));
  await press(`a[href="${WATER}"]`); await until(`!!document.querySelector('.hc-strokes')`);
  check('strokes start by themselves', await js('window.__plays') === 1, await js('window.__plays'));
  await until(done); await sleep(2500); check('strokes play once, not in a loop', await js('window.__plays') === 1 && await js(done));
  check('no sound by itself', (await js('window.__said.length')) === 0);
  await send('Emulation.setDeviceMetricsOverride', {width: 1000, height: 800, deviceScaleFactor: 1, mobile: false}); await sleep(500); await press('[data-say="三点水"]'); await sleep(500);
  check('resize and sound do not replay the strokes', await js('window.__plays') === 1);
  await view(VIEWS.desktop); for (const c of '河湖海洗') { await press(`[data-say="${c}"]`); await sleep(650); }
  check('five speakers say the right words with the named Mandarin voice', (await js('window.__said.join()')) === ['三点水', ...'河湖海洗'].map(x => `${x}|Tingting`).join(), await js('window.__said'));
  await press('[data-replay]'); await sleep(200); check('replay works, without sound', await js('window.__plays') === 2 && await js(`window.__said.length`) === 5);
  for (let i = 0; i < 8; i++) await press('[data-replay]'); check('replay never starts a Listening Break', await js(`document.querySelector('[data-rad-break]').hidden`));
  const icon = await js(`(()=>{const b=document.querySelector('.rad-replay'),s=getComputedStyle(b),r=b.firstElementChild.getBoundingClientRect();return [r.width,r.height,b.offsetWidth,b.offsetHeight,s.backgroundColor,s.borderStyle,s.color].join()})()`);
  check('replay icon: 18 px, black, no background or border, 44 px target', icon === '18,18,44,44,rgba(0, 0, 0, 0),none,rgb(0, 0, 0)', icon);
  const ink = await js(`(()=>{const s=document.querySelector('.rad-replay svg'),v=s.viewBox.baseVal,w=parseFloat(getComputedStyle(s).strokeWidth)/2;return [...s.querySelectorAll('path')].map(p=>p.getBBox()).every(b=>b.x-w>=v.x&&b.y-w>=v.y&&b.x+b.width+w<=v.x+v.width&&b.y+b.height+w<=v.y+v.height)})()`);
  check('replay icon: the whole arrow is inside its picture, nothing is cut off', ink);
  const r = await js(`(()=>{const r=document.querySelector('.rad-replay').getBoundingClientRect();return [r.x+scrollX,r.y+scrollY]})()`);
  fs.writeFileSync(path.join(out, 'replay-icon.png'), Buffer.from((await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: {x: r[0], y: r[1], width: 44, height: 44, scale: 8}})).data, 'base64'));
  await send('Page.reload'); await until(done); check('refresh keeps the page and plays once', await js(`location.hash==='${WATER}'&&window.__plays===1&&window.__said.length===0`)); await sleep(3000); check('late site data does not replay', await js('window.__plays') === 1);
  for (const [slug, words] of [['wood', '木字旁树林桃桥'], ['grass', '草字头花草茶菜'], ['fire', '火字旁灯烧炒灭'], ['mountain', '山字旁岛峰岩峡'], ['earth', '土字旁地墨坐墙']]) {
    await js('window.__plays=0;window.__said.length=0'); await press(`.rad-tab[href="${HOME}/${slug}"]`); await until(`location.hash.endsWith('${slug}')&&document.querySelectorAll('.rad-tab[aria-current]').length===1`); await until(done); await sleep(600);
    check(`switching to ${slug}: the strokes play once, no sound`, await js('window.__plays===1&&window.__said.length===0'), await js('window.__plays'));
    for (const w of [words.slice(0, 3), ...words.slice(3)]) { await press(`[data-say="${w}"]`); await sleep(650); }
    check(`${slug}: five speakers say the right words`, (await js('window.__said.join()')) === [words.slice(0, 3), ...words.slice(3)].map(x => `${x}|Tingting`).join(), await js('window.__said'));
  }
  await js('history.back()'); await until(`location.hash.endsWith('mountain')`); check('browser Back goes to the radical before', await until(`document.querySelector('h1')?.textContent==='山字旁'`)); await js('history.go(-4)'); await until(`document.querySelector('h1')?.textContent==='三点水'`);
  await js('history.back()'); check('browser Back returns to the Radicals home', await until(`location.hash==='${HOME}'&&!!document.querySelector('.rad-home')`));
  await js('history.forward()'); await until(`!!document.querySelector('.rad-explorer')`); await press('.pinyin-trail a'); check('“Radicals” returns to the home', await until(`!!document.querySelector('.rad-home')`));
  await press('.rad-up'); check('the arrow returns to Basics', await until(`location.hash==='#/hanzi/basics'`));
  await go(`${HOME}/nothing`); check('an address that is not a radical shows the Radicals home', await js(`!!document.querySelector('.rad-home')`));
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]}); await go(WATER); check('reduced motion: the strokes still finish', await until(done));
}
if (kind === 'behaviour' && group) {
  await view(VIEWS.desktop); await go(HOME); let first = true;
  for (const [slug, words] of group === 'shapes' ? [['big', '大字头天太美夸'], ['small', '小字头少尖尘乐'], ['enclosure', '国字框国园回图'], ['roof', '宝盖头家宝室客'], ['door', '门字框问闪闷闭'], ['eye', '目字旁眼睡眉看']] : group === 'sky' ? [['sun', '日字旁晶晴白草'], ['rain', '雨字头雪雷雾霉'], ['foot', '足字旁跑跳踢路'], ['movement', '走之底进近远迎'], ['walk', '走字旁起赶超越'], ['step', '双人旁往行待街']] : group === 'everyday' ? [['speech', '言字旁说谢诗警'], ['food', '食字旁饭餐饿饱'], ['metal', '金字旁钱锁钉针'], ['thread', '绞丝旁红纸线丝'], ['jade', '王字旁球珠玩琴'], ['knife', '刀字旁切削剪刃']] : group === 'people' ? [['person', '人字旁你他休从'], ['woman', '女字旁妈姐妹安'], ['mouth', '口字旁吃喝唱和'], ['heart', '心字旁快怕想蕊'], ['hand', '手字旁打拍拿掌'], ['moon', '月字旁肩膝朋明']] : [['dog', '犬字旁狗猫哭默'], ['insect', '虫字旁虹蛇蚊虾'], ['bird', '鸟字旁鸡鸭鹅鹰'], ['fish', '鱼字旁鲨鲸鲑鲜'], ['horse', '马字旁骑妈驴驰'], ['ox', '牛字旁牢牵物牧']]) {
    await js('window.__plays=0;window.__forms=0;window.__said.length=0'); await press(`${first ? '.rad-card' : '.rad-tab'}[href="${HOME}/${slug}"]`); first = false;
    await until(`location.hash.endsWith('${slug}')&&document.querySelectorAll('.rad-tab[aria-current]').length===1`); await until(done); await sleep(600);
    if (FORMS[slug]) {
      check(`${slug}: ${FORMS[slug]} is written after the radical`, await until(formDone) && await js('window.__forms') === 1, await js('window.__forms'));
      await press('[data-form-replay]'); await sleep(250); check(`${slug}: its arrow writes only ${FORMS[slug]} again`, await js(`window.__forms===2&&window.__plays===1&&document.querySelector('[data-form-strokes] svg').dataset.state==='playing'`), await js('[window.__forms,window.__plays]'));
      await until(formDone); await sleep(900); check(`${slug}: it does not repeat by itself`, await js('window.__forms===2'));
    }
    check(`opening ${slug}: the strokes play once, no sound`, await js('window.__plays===1&&window.__said.length===0'), await js('window.__plays'));
    for (const w of [words.slice(0, 3), ...words.slice(3)]) { await press(`[data-say="${w}"]`); await sleep(650); }
    check(`${slug}: five speakers say the right words`, (await js('window.__said.join()')) === [words.slice(0, 3), ...words.slice(3)].map(x => `${x}|Tingting`).join(), await js('window.__said'));
  }
}
if (part === 'break') {
  await view(VIEWS['ipad7-landscape']); await go(WATER); const rest = `!document.querySelector('[data-rad-break]').hidden`, five = `[...document.querySelectorAll('[data-say]')].forEach(b=>b.click())`;
  await js(five); const start = Date.now(); check('five quick taps start the break', await js(rest));
  await sleep(900); const heard = await js('window.__said.join()'), count = await js('window.__said.length'); check('the fifth tap makes no sound', !heard.includes('洗'), heard);
  await shot('notice'); check('the notice does not cover the version', await js(`(()=>{const a=document.querySelector('.sight-break').getBoundingClientRect(),b=document.querySelector('.rad-version').getBoundingClientRect();return a.right<=b.left})()`));
  await js(`document.querySelector('[data-say]').click()`); await sleep(400); check('no sound during the break', await js('window.__said.length') === count);
  await js(`document.querySelector('[data-replay]').click()`); await sleep(100); check('strokes still play', await js(`document.querySelector('.hc-strokes').dataset.state==='playing'`));
  await go(WATER); check('a refresh keeps the break', await js(rest)); await go(HOME); await press(`a[href="${WATER}"]`); await until(`!!document.querySelector('.rad-explorer')`); check('leaving and coming back keeps it', await js(rest));
  await go(`${HOME}/sun`); await until(`!!document.querySelector('[data-rad-break]')`); check('the break goes on in another group', await js(rest));
  await go(WATER); await js('window.__said.length=0'); await until(`document.querySelector('[data-rad-break]').hidden`, 32000); const took = Date.now() - start;
  check('it ends by itself after 30 seconds, without sound', took > 29000 && took < 32500 && await js('window.__said.length') === 0, took);
  await press('[data-say="河"]'); await sleep(100); check('sound works again', await js('window.__said.length') === 1);
}
check('no console errors', problems.length === 0, problems);
fs.writeFileSync(path.join(out, `results-${part}.json`), JSON.stringify(results, null, 1));
ws.close(); process.exit(results.every(r => r.ok) ? 0 : 1);
