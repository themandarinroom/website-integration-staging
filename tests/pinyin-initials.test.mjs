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
  assert.deepEqual(PINYIN_ROUTES, {pinyin: '#/pinyin', initialsFinals: '#/pinyin/initials-finals', initials: '#/pinyin/initials'});
});

test('parent-page titles link back; no arrows or circular buttons are introduced', () => {
  const nav = initialsFinalsPage({chartAvailable: true});
  const chart = initialsChartPage({chartAvailable: true});
  assert.match(nav, /<nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#\/pinyin">Pinyin<\/a><\/nav>/);
  assert.match(chart, /<a href="#\/pinyin">Pinyin<\/a><span class="pinyin-trail-sep" aria-hidden="true">\/<\/span><a href="#\/pinyin\/initials-finals">Initials &amp; Finals<\/a>/);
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

test('website wiring: the Initials & Finals dialog is replaced by a page; Tones is unchanged; nav marks Pinyin', () => {
  const app = read('dist/app.mjs');
  assert(!app.includes("key==='pinyin:initials'"));
  assert.match(app, /const LEARNING_LINKS=\{'pinyin:initials':'#\/pinyin\/initials-finals'\};/);
  assert.match(app, /<a class="catalog-resource-open" href="\$\{LEARNING_LINKS/);
  assert.match(app, /if\(key==='pinyin:tones'\)showModal/);
  assert.match(app, /page\.startsWith\('pinyin-'\)\?'pinyin'/);
  assert.match(app, /'pinyin-initials-finals':'Initials & Finals','pinyin-initials':'Initials'/);
  assert.match(app, /history\.replaceState\(history\.state,'',hanzi\?'#\/pinyin\/initials\?hanzi=1':'#\/pinyin\/initials'\)/);
  assert.match(read('dist/index.html'), /<link rel="stylesheet" href="pinyin\/pinyin\.css\?v=pinyin-1">/);
});

test('static-only boundary: no microphone, audio, speech, Firebase, network, storage or image assets', () => {
  const files = fs.readdirSync(path.join(root, 'dist/pinyin')).sort();
  assert.deepEqual(files, ['availability.mjs', 'initials-content.mjs', 'pinyin-view.mjs', 'pinyin.css']);
  // Code only: comments may name what is deliberately absent.
  const source = files.map(f => read(`dist/pinyin/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/; \/\/.*$/gm, ';')).join('\n');
  for (const pattern of [/getUserMedia/, /MediaRecorder/, /mediaDevices/, /new Audio|<audio|\.play\(/, /speechSynthesis|SpeechSynthesisUtterance/,
    /firebase|firestore|storage\b|gstatic/i, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon/, /localStorage|sessionStorage|indexedDB/,
    /<img|url\(|\.png|\.webp|\.svg|\.jpe?g|\.gif/i, /https?:\/\//, /import\(/])
    assert(!pattern.test(source), `pinyin files must not contain ${pattern}`);
  const pinyinApp = read('dist/app.mjs').match(/function wirePinyinModes\(\)\{[\s\S]*?\n\}/)[0];
  assert(!/fetch|firebase|Audio|getUserMedia|localStorage/.test(pinyinApp));
  for (const file of ['dist/app.mjs', 'dist/index.html']) assert(!/getUserMedia|MediaRecorder/.test(read(file)), file);
});
