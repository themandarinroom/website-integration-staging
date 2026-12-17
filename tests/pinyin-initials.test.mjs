// Pinyin v0.1 Phase B: Initials content, recording-slot IDs, layout, routes, display modes, the Production
// release gate and the static-only boundary (no audio, microphone, Firebase, network or image assets).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {CHART_ID, CONTENT_VERSION, INITIALS, GROUPS, RECORDING_SLOTS, RECORDING_ROLES, recordingSlotId} from '../dist/pinyin/initials-content.mjs';
import {INITIALS_CHART_AVAILABLE} from '../dist/pinyin/availability.mjs';
import {initialsFinalsPage, initialsChartPage, initialsChart, PINYIN_ROUTES} from '../dist/pinyin/pinyin-view.mjs';
import {parseRoute, resourceRoute} from '../dist/routing.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Owner-approved mapping (Phase A review, 25 Nov 2026), written as code points so variation selectors are explicit.
const APPROVED = [
  ['b', '\u{1F468}', '爸爸', 'ba ba'], ['p', '\u{1F34E}', '苹果', 'ping guo'], ['m', '\u{1F467}', '妹妹', 'mei mei'],
  ['f', '✈️', '飞机', 'fei ji'], ['d', '\u{1F476}', '弟弟', 'di di'], ['t', '\u{1F9D1}', '头', 'tou'],
  ['n', '\u{1F91D}', '你好', 'ni hao'], ['l', '\u{1F535}', '蓝色', 'lan se'], ['g', '\u{1F466}', '哥哥', 'ge ge'],
  ['k', '\u{1F60A}', '快乐', 'kuai le'], ['h', '\u{1F354}', '汉堡包', 'han bao bao'], ['j', '\u{1F1E8}\u{1F1E6}', '加拿大', 'jia na da'],
  ['q', '7️⃣', '七', 'qi'], ['x', '\u{1F64F}', '谢谢', 'xie xie'], ['zh', '\u{1F1E8}\u{1F1F3}', '中国', 'zhong guo'],
  ['ch', '\u{1F7E0}', '橙色', 'cheng se'], ['sh', '⛰️', '山', 'shan'], ['r', '\u{1F1EF}\u{1F1F5}', '日本', 'ri ben'],
  ['z', '\u{1F7E3}', '紫色', 'zi se'], ['c', '\u{1F353}', '草莓', 'cao mei'], ['s', '\u{1F96A}', '三明治', 'san ming zhi'],
  ['y', '\u{1F440}', '眼睛', 'yan jing'], ['w', '\u{1F590}️', '五', 'wu']
];

test('exactly 23 unique initials in the PDF order', () => {
  assert.equal(INITIALS.length, 23);
  assert.equal(new Set(INITIALS.map(e => e.id)).size, 23);
  assert.deepEqual(INITIALS.map(e => e.initial), APPROVED.map(([i]) => i));
  for (const entry of INITIALS) assert.equal(entry.id, entry.initial);
});

test('example words, Hanzi and emoji match the approved mapping exactly', () => {
  for (const [index, [initial, emoji, hanzi, pinyin]] of APPROVED.entries()) {
    const entry = INITIALS[index];
    assert.equal(entry.initial, initial);
    assert.equal(entry.emoji, emoji, `${initial} emoji`);
    assert.equal(entry.hanzi, hanzi, `${initial} hanzi`);
    assert.equal(entry.pinyin, pinyin, `${initial} pinyin`);
  }
});

test('student Pinyin is lowercase, tone-mark-free and syllable-spaced; no English is stored', () => {
  for (const entry of INITIALS) {
    assert.match(entry.pinyin, /^[a-z]+( [a-z]+)*$/, entry.initial);
    assert.match(entry.initial, /^[a-z]{1,2}$/);
    assert.equal(entry.pinyin.split(' ').length, [...entry.hanzi].length, `${entry.initial}: one syllable per character`);
    assert(!('english' in entry));
  }
});

test('emoji are plain Unicode text with emoji presentation where needed', () => {
  for (const entry of INITIALS) {
    assert(/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(entry.emoji), entry.initial);
    assert(!/[<>/.]/.test(entry.emoji));
  }
  for (const initial of ['f', 'q', 'sh', 'w']) assert(INITIALS.find(e => e.initial === initial).emoji.includes('️'), `${initial} needs U+FE0F`);
});

test('exactly 46 stable recording slots, in the approved recording order', () => {
  assert.deepEqual(RECORDING_ROLES, ['initial', 'example']);
  assert.equal(RECORDING_SLOTS.length, 46);
  assert.equal(new Set(RECORDING_SLOTS.map(s => s.id)).size, 46);
  assert.deepEqual(RECORDING_SLOTS.slice(0, 6).map(s => s.id), ['initials--b--initial', 'initials--b--example', 'initials--p--initial', 'initials--p--example', 'initials--m--initial', 'initials--m--example']);
  assert.equal(RECORDING_SLOTS.at(-1).id, 'initials--w--example');
  for (const slot of RECORDING_SLOTS) {
    assert.match(slot.id, /^initials--[a-z]{1,2}--(initial|example)$/);
    assert.equal(slot.id, recordingSlotId(slot.initial, slot.role));
    assert.equal(slot.chartId, CHART_ID);
  }
  assert.equal(CHART_ID, 'initials'); assert.equal(CONTENT_VERSION, 'initials-v1');
});

test('phonetic groups and their order match the approved grouping', () => {
  assert.deepEqual(GROUPS.map(g => g.members), [['b', 'p', 'm', 'f'], ['d', 't', 'n', 'l'], ['g', 'k', 'h'], ['j', 'q', 'x'], ['zh', 'ch', 'sh', 'r'], ['z', 'c', 's'], ['y', 'w']]);
  assert.deepEqual(GROUPS.flatMap(g => g.members), INITIALS.map(e => e.initial));
  assert.equal(new Set(GROUPS.map(g => g.colour)).size, GROUPS.length, 'each group has its own soft colour');
  for (const entry of INITIALS) assert(GROUPS.find(g => g.id === entry.group).members.includes(entry.initial));
});

test('wide layout reproduces the PDF 9-column arrangement with its gaps', () => {
  const grid = Array.from({length: 4}, () => Array(9).fill('.'));
  for (const e of INITIALS) { assert.equal(grid[e.row - 1][e.column - 1], '.', `${e.initial} overlaps`); grid[e.row - 1][e.column - 1] = e.initial; }
  assert.deepEqual(grid.map(row => row.join(' ')), [
    'b p m f . d t n l',
    'g k h . . . j q x',
    'zh ch sh . r . z c s',
    '. . . y . w . . .'
  ]);
});

test('Pinyin routes resolve to their pages; existing routes are unchanged', () => {
  assert.equal(parseRoute('#/pinyin').page, 'pinyin');
  assert.equal(parseRoute('#/pinyin/initials-finals').page, 'pinyin-initials-finals');
  assert.equal(parseRoute('#/pinyin/initials').page, 'pinyin-initials');
  assert.equal(parseRoute('#/pinyin/initials/').page, 'pinyin-initials');
  const withMode = parseRoute('#/pinyin/initials?hanzi=1');
  assert.equal(withMode.page, 'pinyin-initials'); assert.equal(withMode.params.get('hanzi'), '1'); assert.equal(withMode.redirect, null);
  assert.equal(parseRoute('#/activities/listening-games').page, 'listening-games');
  for (const page of ['home', 'vocabulary', 'activities', 'topics', 'pinyin', 'hanzi', 'about']) assert.equal(parseRoute(resourceRoute(page)).page, page);
  assert.deepEqual(PINYIN_ROUTES, {pinyin: '#/pinyin', basics: '#/pinyin/basics', practice: '#/pinyin/practice', initialsFinals: '#/pinyin/initials-finals', initials: '#/pinyin/initials'});
});

test('parent-page titles link back; no arrows or circular buttons are introduced', () => {
  const nav = initialsFinalsPage({chartAvailable: true});
  const chart = initialsChartPage({chartAvailable: true});
  assert.match(nav, /<nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#\/pinyin">Pinyin<\/a><\/nav>/);
  assert.match(chart, /<a href="#\/pinyin">Pinyin<\/a><span class="pinyin-trail-sep" aria-hidden="true">\/<\/span><a href="#\/pinyin\/basics">Basics<\/a>/);
  for (const html of [nav, chart, initialsFinalsPage({chartAvailable: false}), initialsChartPage({chartAvailable: false})]) {
    assert(!/[→←‹›]/.test(html)); assert(!/class="[^"]*\bcircle\b/.test(html)); assert(!/back-link/.test(html));
  }
});

test('Initials & Finals page: Initials is one full-card link; Finals stays Coming soon', () => {
  const html = initialsFinalsPage({chartAvailable: true});
  assert.equal((html.match(/<a class="pinyin-nav-card/g) || []).length, 1);
  assert.match(html, /<a class="pinyin-nav-card pink" href="#\/pinyin\/initials">/);
  assert.match(html, /<article class="pinyin-nav-card blue is-unavailable">.*Finals.*<span class="badge">Coming soon<\/span><\/article>/s);
});

test('display modes: Pinyin by default, Pinyin + Hanzi on request; never English', () => {
  const plain = initialsChartPage({chartAvailable: true});
  const hanzi = initialsChartPage({chartAvailable: true, showHanzi: true});
  assert.match(plain, /class="pinyin-chart" id="pinyin-chart"/);
  assert.match(hanzi, /class="pinyin-chart show-hanzi" id="pinyin-chart"/);
  assert.match(plain, /data-pinyin-mode="pinyin" aria-pressed="true">Pinyin</);
  assert.match(plain, /data-pinyin-mode="hanzi" aria-pressed="false">Pinyin \+ Hanzi</);
  assert.match(hanzi, /data-pinyin-mode="hanzi" aria-pressed="true"/);
  for (const e of INITIALS) { assert(plain.includes(`>${e.pinyin}</span>`)); assert(plain.includes(`>${e.hanzi}</span>`)); }
  const visible = plain.replace(/<[^>]+>/g, ' ');
  assert(!/\b(dad|apple|sister|plane|head|hello|blue|brother|happy|hamburger|canada|seven|thank|china|orange|mountain|japan|purple|strawberry|sandwich|eyes|five)\b/i.test(visible));
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.pinyin-hanzi\{display:none/); assert.match(css, /\.pinyin-chart\.show-hanzi \.pinyin-hanzi\{display:block\}/);
});

test('every card has two future audio regions with the 46 slot IDs, none presented as a working control', () => {
  const html = initialsChart();
  assert.deepEqual([...html.matchAll(/data-slot="([^"]+)"/g)].map(m => m[1]), RECORDING_SLOTS.map(s => s.id));
  assert.equal((html.match(/class="pinyin-card /g) || []).length, 23);
  assert.equal((html.match(/pinyin-target pinyin-target-initial/g) || []).length, 23);
  assert.equal((html.match(/pinyin-target pinyin-target-example/g) || []).length, 23);
  assert(!/<button|<a |tabindex|role="button"|onclick|data-audio|aria-pressed/.test(html), 'no inactive audio controls');
  assert(!/style="/.test(html), 'no inline styles (CSP style-src self)');
  assert.match(initialsChartPage({chartAvailable: true}), /Preview: audio is not available yet\./);
});

test('narrow screens use grouped rows, not the desktop grid', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /@media\(min-width:1000px\)\{\s*\.pinyin-chart\{display:grid;grid-template-columns:repeat\(9,minmax\(0,1fr\)\)/);
  assert.match(css, /@media\(max-width:999px\)\{\s*\.pinyin-chart\{display:flex;flex-direction:column/);
  assert.match(css, /\.pinyin-group\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.equal((initialsChart().match(/class="pinyin-group"/g) || []).length, 7);
});

test('release gate: the Staging payload shows the chart; the Production build keeps Initials Coming soon', async () => {
  assert.equal(INITIALS_CHART_AVAILABLE, true);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-pinyin-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build-production.mjs'), out], {stdio: 'pipe'});
    const built = await import(pathToFileURL(path.join(out, 'pinyin/availability.mjs')).href);
    assert.equal(built.INITIALS_CHART_AVAILABLE, false);
    const view = await import(pathToFileURL(path.join(out, 'pinyin/pinyin-view.mjs')).href);
    const navPage = view.initialsFinalsPage({chartAvailable: built.INITIALS_CHART_AVAILABLE});
    const chartPage = view.initialsChartPage({chartAvailable: built.INITIALS_CHART_AVAILABLE});
    assert(!navPage.includes('href="#/pinyin/initials"'));
    assert.equal((navPage.match(/Coming soon/g) || []).length, 2);
    assert(!chartPage.includes('pinyin-card') && !chartPage.includes('data-slot') && /coming soon/i.test(chartPage));
    assert(!/staging/i.test(fs.readFileSync(path.join(out, 'pinyin/availability.mjs'), 'utf8')));
  } finally { fs.rmSync(out, {recursive: true, force: true}); }
  const app = read('dist/app.mjs');
  assert.match(app, /'pinyin-initials-finals':\(\)=>initialsFinalsPage\(\{chartAvailable:INITIALS_CHART_AVAILABLE\}\)/);
  assert.match(app, /'pinyin-initials':\(\)=>initialsChartPage\(\{chartAvailable:INITIALS_CHART_AVAILABLE,/);
});

test('website wiring: the Initials & Finals dialog stays replaced by a page; Tones is unchanged; nav marks Pinyin', () => {
  const app = read('dist/app.mjs');
  assert(!app.includes("key==='pinyin:initials'"));
  assert.match(app, /const LEARNING_LINKS=\{'pinyin:basics':'#\/pinyin\/basics','pinyin:practice':'#\/pinyin\/practice',\n/);
  assert.match(app, /'pinyin-initials-finals':\(\)=>initialsFinalsPage/);   // old route kept, no longer linked from the Pinyin page
  assert.match(app, /<a class="catalog-resource-open" href="\$\{LEARNING_LINKS/);
  assert.match(app, /if\(key==='pinyin:tones'\)showModal/);
  assert.match(app, /page\.startsWith\('pinyin-'\)\?'pinyin'/);
  assert.match(app, /'pinyin-initials-finals':'Initials & Finals','pinyin-initials':'Initials'/);
  assert.match(app, /history\.replaceState\(history\.state,'',hanzi\?'#\/pinyin\/initials\?hanzi=1':'#\/pinyin\/initials'\)/);
  assert.match(read('dist/index.html'), /<link rel="stylesheet" href="pinyin\/pinyin\.css\?v=pinyin-e2">/);
});

test('static-only boundary: no microphone, audio, speech, Firebase, network, storage or image assets', () => {
  // Phase E adds exactly two student-audio modules (tested in tests/pinyin-student-audio.test.mjs); every other
  // Pinyin file keeps the static-only boundary.
  assert.deepEqual(fs.readdirSync(path.join(root, 'dist/pinyin')).sort(), ['availability.mjs', 'chart-audio.mjs', 'initials-content.mjs', 'pinyin-view.mjs', 'pinyin.css', 'published-manifest.mjs']);
  const files = ['availability.mjs', 'initials-content.mjs', 'pinyin-view.mjs', 'pinyin.css'];
  // Code only: comments may name what is deliberately absent.
  const source = files.map(f => read(`dist/pinyin/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/; \/\/.*$/gm, ';')).join('\n');
  // Only exception (owner approved 16 Dec 2026): the Basics/Practice card illustration, one exact same-site template.
  const ART_IMG = '<img class="pinyin-nav-art" src="assets/pinyin/${file}.webp" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">';
  assert.equal(source.split(ART_IMG).length - 1, 1, 'the card illustration template appears exactly once');
  const scanned = source.replace(ART_IMG, '');
  for (const pattern of [/getUserMedia/, /MediaRecorder/, /mediaDevices/, /new Audio|<audio|\.play\(/, /speechSynthesis|SpeechSynthesisUtterance/,
    /firebase|firestore|storage\b|gstatic/i, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon/, /localStorage|sessionStorage|indexedDB/,
    /<img|url\(|\.png|\.webp|\.svg|\.jpe?g|\.gif/i, /https?:\/\//, /import\(/])
    assert(!pattern.test(scanned), `pinyin files must not contain ${pattern}`);
  const pinyinApp = read('dist/app.mjs').match(/function wirePinyinModes\(\)\{[\s\S]*?\n\}/)[0];
  assert(!/fetch|firebase|Audio|getUserMedia|localStorage/.test(pinyinApp));
  for (const file of ['dist/app.mjs', 'dist/index.html']) assert(!/getUserMedia|MediaRecorder/.test(read(file)), file);
});

// ---- Phase B refinement (owner decisions, 25 Nov 2026) ----
import vm from 'node:vm';
import {labelFit} from '../dist/pinyin/pinyin-view.mjs';

test('example labels never wrap: one line, spaces kept, a length class on every label', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.pinyin-example\{font-size:var\(--label-size\);font-weight:500;line-height:1\.25;white-space:nowrap\}/);
  assert(!/\.pinyin-example[^{]*\{[^}]*(text-overflow|overflow:hidden|-webkit-line-clamp)/.test(css), 'no clipping or ellipsis');
  const html = initialsChart();
  const labels = [...html.matchAll(/<span class="pinyin-example (fit-(?:xs|s|m|l))" lang="zh-Latn-pinyin">([^<]+)<\/span>/g)];
  assert.equal(labels.length, 23);
  for (const [, cls, text] of labels) { assert.equal(cls, labelFit(text)); assert(!text.includes('&nbsp;') && !text.includes('<br')); }
  const fit = Object.fromEntries(labels.map(([, cls, text]) => [text, cls]));
  assert.equal(fit['han bao bao'], 'fit-l'); assert.equal(fit['san ming zhi'], 'fit-l');
  assert.equal(fit['jia na da'], 'fit-m'); assert.equal(fit['zhong guo'], 'fit-m');
  assert.equal(fit['ping guo'], 'fit-s'); assert.equal(fit['ba ba'], 'fit-xs'); assert.equal(fit.qi, 'fit-xs');
});

test('responsive label typography: shrink only narrow cards, per length class, with a fallback size', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.pinyin-card\{container-type:inline-size;/);
  const factors = Object.fromEntries([...css.matchAll(/\.pinyin-example\.(fit-\w+)\{font-size:min\(var\(--label-size\),calc\(100cqi \/ ([\d.]+)\)\)\}/g)].map(m => [m[1], Number(m[2])]));
  assert.deepEqual(Object.keys(factors), ['fit-xs', 'fit-s', 'fit-m', 'fit-l']);
  assert(factors['fit-xs'] < factors['fit-s'] && factors['fit-s'] < factors['fit-m'] && factors['fit-m'] < factors['fit-l']);
  // Widest measured labels (em, Avenir Next): ni hao 2.83, ping guo 4.18, zhong guo 4.94, han bao bao 5.78.
  for (const [cls, widest] of [['fit-xs', 2.83], ['fit-s', 4.18], ['fit-m', 4.94], ['fit-l', 5.78]]) assert(factors[cls] >= widest * 1.04, cls);
  assert.match(css, /\.pinyin-chart\{--label-size:clamp\(14px,1\.3vw,22px\)\}/);          // larger screens unchanged
  assert.match(css, /@media\(max-width:999px\)\{[\s\S]*?\.pinyin-chart\{--label-size:18px\}/);
  assert.match(css, /@media\(max-width:520px\)\{[\s\S]*?\.pinyin-chart\{--label-size:13px\}/);
});

test('landscape compaction is page-scoped: the site header and global styles are untouched', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /main:has\(\.pinyin-chart-page\)\{padding-top:12px\}/);
  assert.match(css, /@media\(min-width:1000px\) and \(max-height:920px\)\{\s*\.pinyin-chart\{--pinyin-gap:8px\}/);
  assert(!/\.site-header|(^|\})\s*main\{|\bnav\b\s*\{/m.test(css), 'no global header, nav or main rules');
  const page = initialsChartPage({chartAvailable: true});
  assert.match(page, /<section class="pinyin-page pinyin-chart-page"><div class="pinyin-topline"><nav class="pinyin-trail"[\s\S]*<p class="pinyin-preview-note" role="note">Preview: audio is not available yet\./);
});

function learningCards(page) {
  const app = read('dist/app.mjs');
  const source = app.slice(app.indexOf('const learning={'), app.indexOf('function about()'));
  const context = vm.createContext({art: () => '<svg class="clip-art" aria-hidden="true"></svg>', arrow: '<span aria-hidden="true">→</span>'});
  return vm.runInContext(`${source};learningPage(${JSON.stringify(page)})`, context);
}

test('Pinyin learning cards: whole-card navigation, no arrows or Introduction badges, destinations kept', () => {
  const html = learningCards('pinyin');
  const cards = html.split('<article class="learning-card ').slice(1);
  // Pinyin home restructure (16 Dec 2026): two sections, Basics then Practice; Tones moved into Basics.
  assert.equal(cards.length, 2);
  assert(!html.includes('class="circle"') && !html.includes('→') && !html.includes('Introduction') && !html.includes('Coming soon'));
  assert.match(cards[0], /^yellow">.*<h2>Basics<\/h2>.*<a class="catalog-resource-open" href="#\/pinyin\/basics" aria-label="Open Basics"><\/a>/s);
  assert.match(cards[1], /^blue">.*<h2>Practice<\/h2>.*<a class="catalog-resource-open" href="#\/pinyin\/practice" aria-label="Open Practice"><\/a>/s);
  for (const card of cards) assert.match(card, /<svg class="clip-art"/);           // illustrations kept
  const app = read('dist/app.mjs');
  assert.match(app, /if\(key==='pinyin:tones'\)showModal\('Four Tones & Neutral Tone'/);  // Tones dialog unchanged
  assert.match(app, /const learningButton=event\.target\.closest\('\[data-learning\]'\);if\(learningButton\)openLearning/);
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.learning-card-open\{background:transparent;border:0;/);
  assert.match(read('dist/styles.css'), /\.catalog-resource-open:focus-visible\{outline:3px solid/);   // visible focus
});

// Hanzi Redesign Phase A: the Hanzi cards now follow the same whole-card style (no arrow, no Introduction badge).
test('Hanzi cards are whole-card links like the Pinyin cards (Hanzi Redesign Phase A)', () => {
  const html = learningCards('hanzi');
  assert.match(html, /<a class="catalog-resource-open" href="#\/hanzi\/basics" aria-label="Open Basics"><\/a>/);
  assert(!/class="circle"|→|Introduction|badge/.test(html));
});

test('approved content is preserved, including t, l, ch and z', () => {
  const pick = id => INITIALS.find(e => e.initial === id);
  assert.deepEqual([pick('t').emoji, pick('t').hanzi, pick('t').pinyin], ['\u{1F9D1}', '头', 'tou']);
  assert.deepEqual([pick('l').emoji, pick('l').hanzi, pick('l').pinyin], ['\u{1F535}', '蓝色', 'lan se']);
  assert.deepEqual([pick('ch').emoji, pick('ch').hanzi, pick('ch').pinyin], ['\u{1F7E0}', '橙色', 'cheng se']);
  assert.deepEqual([pick('z').emoji, pick('z').hanzi, pick('z').pinyin], ['\u{1F7E3}', '紫色', 'zi se']);
  assert.deepEqual(GROUPS.map(g => g.colour), ['pink', 'peach', 'yellow', 'blue', 'mint', 'lavender', 'aqua']);
});
