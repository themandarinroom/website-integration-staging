// Hanzi Redesign Phase A: automated browser check (headless Chrome via the DevTools protocol; no Firebase writes).
// Serve dist/ (e.g. `node dev/serve.mjs 8860`, then base http://localhost:8860/dist/, or any static server on dist/):
//   node tests/browser/hanzi-redesign.browser.mjs <outDir> <base URL of dist/>
// Emulated viewports only. This is NOT a real-device (iPad, phone) acceptance test.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] || 'hanzi-browser-results');
const base = (process.argv[3] || 'http://localhost:8860/').replace(/\/?$/, '/');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(path.join(outDir, 'screenshots'), {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const VIEWPORTS = {desktop: [1440, 900, false], 'ipad-landscape': [1080, 810, true], 'ipad-portrait': [810, 1080, true], mobile: [375, 812, true]};
const PAGES = {
  hanzi: ['#/hanzi', 'Hanzi', 4], basics: ['#/hanzi/basics', 'Basics', 2], 'sight-characters': ['#/hanzi/sight-characters', 'Sight Characters', 2],
  practice: ['#/hanzi/practice', 'Practice', 3], dictionary: ['#/hanzi/dictionary', 'Dictionary', 0], strokes: ['#/hanzi/basics/strokes', 'Strokes', 0],
  radicals: ['#/hanzi/basics/radicals', 'Radicals', 0], origins: ['#/hanzi/sight-characters/origins', 'Origins', 0],
  '36-characters': ['#/hanzi/sight-characters/36-characters', '36 Characters', 0], typing: ['#/hanzi/practice/typing', 'Typing Practice', 0],
  sorting: ['#/hanzi/practice/sorting', 'Sorting', 0], 'character-builder': ['#/hanzi/practice/character-builder', 'Character Builder', 0]
};
const REGRESSION = {home: '#/', pinyin: '#/pinyin', 'pinyin-basics': '#/pinyin/basics', 'pinyin-practice': '#/pinyin/practice', vocabulary: '#/vocabulary',
  topics: '#/topics', activities: '#/activities', 'listening-games': '#/activities/listening-games', 'vocabulary-games': '#/activities/vocabulary-games', about: '#/about'};

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-hanzi-'));
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars'], {stdio: 'ignore'});
let version; for (let i = 0; i < 50 && !version; i++) { try { version = await (await fetch('http://127.0.0.1:9333/json/version')).json(); } catch { await sleep(200); } }
const target = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', {method: 'PUT'})).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, {once: true}));
let id = 0; const pending = new Map(); const problems = [];
ws.addEventListener('message', ({data}) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) problems.push(`${msg.params.type}: ${msg.params.args.map(a => a.value ?? a.description).join(' ')}`);
  if (msg.method === 'Runtime.exceptionThrown') problems.push(`exception: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`log: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
});
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)); ws.send(JSON.stringify({id: n, method, params})); });
const evaluate = async expression => (await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})).result.value;
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');

// Pages loaded only when opened (Typing Practice, Radicals) need longer on a real host than on this computer: wait for the heading.
const opened = async () => { for (let i = 0; i < 80 && !await evaluate(`!!document.querySelector('main h1')`); i++) await sleep(100); };
async function go(hash, {reload = false} = {}) {
  if (reload) await send('Page.reload', {ignoreCache: true}); else await send('Page.navigate', {url: base + hash});
  await sleep(900);
  await opened();
  // Wait for visible images; lazy images below the fold may never load, so cap the wait.
  await evaluate(`Promise.race([Promise.all([...document.images].filter(i=>i.loading!=='lazy'||i.getBoundingClientRect().top<innerHeight).map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;}))),new Promise(r=>setTimeout(r,4000))])`);
  await sleep(150);
}
async function shot(file) {
  const {data} = await send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
  fs.writeFileSync(path.join(outDir, 'screenshots', file), Buffer.from(data, 'base64'));
}
const measure = `(() => {
  const grid = document.querySelector('.hanzi-sections, .pinyin-nav-grid');
  const cards = grid ? [...grid.children] : [];
  const rects = cards.map(c => c.getBoundingClientRect());
  return {h1: document.querySelector('main h1')?.textContent.trim(), title: document.title,
    nav: document.querySelector('.site-header nav [aria-current=page]')?.dataset.page,
    cards: cards.length, widths: rects.map(r => Math.round(r.width)), tops: rects.map(r => Math.round(r.top)), heights: rects.map(r => Math.round(r.height)),
    gridWidth: grid ? Math.round(grid.getBoundingClientRect().width) : 0,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    brokenImages: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src),
    links: [...document.querySelectorAll('main a[href^="#"]')].map(a => a.getAttribute('href')),
    arrows: /[→]/.test(document.querySelector('main').textContent) || !!document.querySelector('main .circle'),
    minTarget: Math.min(...[...document.querySelectorAll('main .pinyin-nav-card, main .learning-card')].map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))};
})()`;

for (const [vp, [width, height, mobile]] of Object.entries(VIEWPORTS)) {
  await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile});
  await send('Emulation.setTouchEmulationEnabled', {enabled: mobile});
  for (const [name, [hash, h1, cards]] of Object.entries(PAGES)) {
    problems.length = 0;
    await go(hash);
    const m = await evaluate(measure);
    const label = `${vp} ${hash}`;
    check(`${label}: heading "${h1}", nav marks Hanzi`, m.h1 === h1 && m.nav === 'hanzi', m);
    check(`${label}: ${cards} cards`, m.cards === cards, {cards: m.cards});
    if (cards) {
      const equal = Math.max(...m.widths) - Math.min(...m.widths) <= 1 && new Set(m.tops).size === 1;
      check(`${label}: cards share one row equally (${m.widths.join('/')} px of ${m.gridWidth})`, equal, m);
      check(`${label}: cards in a row have equal height`, Math.max(...m.heights) - Math.min(...m.heights) <= 1, {heights: m.heights});
    }
    check(`${label}: no horizontal overflow`, m.overflow <= 0, {overflow: m.overflow});
    check(`${label}: no broken images`, m.brokenImages.length === 0, {broken: m.brokenImages});
    check(`${label}: no arrows or circles`, !m.arrows);
    check(`${label}: no console errors`, problems.length === 0, {problems: [...problems]});
    await shot(`${vp}-${name}.png`);
  }
}

// Navigation on desktop: card clicks, Back, Forward, refresh, breadcrumb.
await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
await send('Emulation.setTouchEmulationEnabled', {enabled: false});
problems.length = 0;
const clickTo = async (selector) => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(500); return evaluate('location.hash'); };
await go('#/hanzi');
for (const [href] of [['#/hanzi/dictionary'], ['#/hanzi/basics'], ['#/hanzi/sight-characters'], ['#/hanzi/practice']]) {
  await go('#/hanzi');
  check(`Hanzi card opens ${href}`, await clickTo(`.hanzi-sections a[href="${href}"]`) === href);
}
await go('#/hanzi');
await clickTo('.hanzi-sections a[href="#/hanzi/basics"]');
const sub = await clickTo('a.pinyin-nav-card[href="#/hanzi/basics/strokes"]');
check('Basics → Strokes card', sub === '#/hanzi/basics/strokes');
await evaluate('history.back()'); await sleep(500);
check('Back returns to Basics', await evaluate('location.hash') === '#/hanzi/basics' && await evaluate(`document.querySelector('main h1').textContent`) === 'Basics');
await evaluate('history.back()'); await sleep(500);
check('Back again returns to Hanzi', await evaluate('location.hash') === '#/hanzi' && await evaluate(`document.querySelector('main h1').textContent`) === 'Hanzi');
await evaluate('history.forward()'); await sleep(500);
check('Forward returns to Basics', await evaluate(`document.querySelector('main h1').textContent`) === 'Basics');
await go('#/hanzi/practice/typing');
await go('', {reload: true});
check('Refresh keeps the current page (Typing Practice)', await evaluate(`document.querySelector('main h1').textContent`) === 'Typing Practice');
check('Breadcrumb leads back to Practice', await clickTo('.pinyin-trail a[href="#/hanzi/practice"]') === '#/hanzi/practice');
check('Hanzi pages set browser-tab titles', await evaluate('document.title') === 'Practice · The Mandarin Room');
for (const [page, [hash]] of Object.entries(PAGES)) {
  await go(hash);
  const links = (await evaluate(measure)).links.filter(l => l.startsWith('#/hanzi'));
  for (const link of links) { await go(link); const h1 = await evaluate(`document.querySelector('main h1')?.textContent`); check(`${page}: link ${link} opens a page`, h1 && h1 !== 'Page not found', {h1}); }
}
check('navigation: no console errors', problems.length === 0, {problems: [...problems]});

// Regression: other sections still render with no console errors (desktop and mobile).
for (const [vp, [width, height, mobile]] of [['desktop', VIEWPORTS.desktop], ['mobile', VIEWPORTS.mobile]]) {
  await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile});
  for (const [name, hash] of Object.entries(REGRESSION)) {
    problems.length = 0;
    await go(hash);
    const m = await evaluate(measure);
    const ok = m.title !== 'Page not found · The Mandarin Room' && m.overflow <= 0 && m.brokenImages.length === 0;
    check(`regression ${vp} ${hash}: renders, no overflow or broken images, no console errors`, ok && problems.length === 0, {title: m.title, overflow: m.overflow, broken: m.brokenImages, problems: [...problems]});
    await shot(`regression-${vp}-${name}.png`);
  }
}

ws.close(); proc.kill();
const failed = results.filter(r => !r.ok);
fs.writeFileSync(path.join(outDir, 'browser-results.json'), JSON.stringify({base, chrome: version?.Browser, at: new Date().toISOString(), total: results.length, passed: results.length - failed.length, failed: failed.length, results}, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
