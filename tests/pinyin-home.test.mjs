// Pinyin home restructure (owner request, 16 Dec 2026): the Pinyin page shows two sections, Basics
// (Initials, Finals, Tones) then Practice (Sorting, Syllable Builder, Tongue Twisters). Basics keeps the
// former Pinyin Chart illustration and colour, Practice the former Games ones. Existing routes and
// features stay; nothing unbuilt is implemented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {basicsPage, practicePage, initialsFinalsPage, initialsChartPage, PINYIN_ROUTES} from '../dist/pinyin/pinyin-view.mjs';
import {parseRoute} from '../dist/routing.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function learningSource() {
  const app = read('dist/app.mjs');
  return app.slice(app.indexOf('const learning={'), app.indexOf('function about()'));
}
function learningCards(page) {
  const context = vm.createContext({art: (...args) => `<svg class="clip-art" data-art="${args.join(',')}"></svg>`, arrow: '→'});
  return vm.runInContext(`${learningSource()};learningPage(${JSON.stringify(page)})`, context);
}

test('Pinyin page: exactly two cards, Basics before Practice', () => {
  const html = learningCards('pinyin');
  const titles = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map(m => m[1]);
  assert.deepEqual(titles, ['Basics', 'Practice']);
  for (const removed of ['Initials & Finals', 'Tones', 'Pinyin Chart', 'Games', 'Useful Words', 'Listen and repeat'])
    assert(!html.includes(removed), removed);
});

test('Basics and Practice keep the Pinyin Chart and Games illustrations and colours', () => {
  const html = learningCards('pinyin');
  const cards = html.split('<article class="learning-card ').slice(1);
  // Same sprite regions as the former Pinyin Chart (566,281,166,102) and Games (1060,281,141,105) cards.
  assert.match(cards[0], /^yellow">\s*<svg class="clip-art" data-art="pinyin,566,281,166,102">/);
  assert.match(cards[1], /^blue">\s*<svg class="clip-art" data-art="pinyin,1060,281,141,105">/);
  assert.match(html, /^<section class="banner learning-banner pink">.*data-art="pinyin,1015,130,460,105,banner-art"/s);  // banner unchanged
  assert(!/<img|\.webp|\.png/.test(html), 'no new illustration files');
});

test('Pinyin cards are whole-card links; no arrows, circles or extra decoration', () => {
  const html = learningCards('pinyin');
  assert.match(html, /<a class="catalog-resource-open" href="#\/pinyin\/basics" aria-label="Open Basics"><\/a>/);
  assert.match(html, /<a class="catalog-resource-open" href="#\/pinyin\/practice" aria-label="Open Practice"><\/a>/);
  assert(!/→|class="circle"|Introduction|badge/.test(html));
  for (const page of [basicsPage({chartAvailable: true}), basicsPage({chartAvailable: false}), practicePage()]) {
    assert(!/[→←‹›]/.test(page)); assert(!/class="[^"]*\bcircle\b/.test(page)); assert(!/<svg/.test(page));
  }
});

test('the two-card grid is scoped to the Pinyin page; Hanzi has its own four-card grid (Hanzi Redesign Phase A)', () => {
  assert.match(learningCards('pinyin'), /<div class="learning-grid pinyin-sections">/);
  const hanzi = learningCards('hanzi');
  assert.match(hanzi, /<div class="learning-grid hanzi-sections">/);
  assert.equal(hanzi.split('<article class="learning-card ').length - 1, 4);
  const css = read('dist/pinyin/pinyin.css');
  // Always two equal halves of the page width (owner, 16 Dec 2026): no cap, and no breakpoint changes the columns.
  assert.match(css, /\.learning-grid\.pinyin-sections\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);max-width:none\}/);
  assert.equal((css.match(/pinyin-sections[^{]*\{[^}]*grid-template-columns/g) || []).length, 1);
  assert(!/(^|\})\s*\.learning-grid\{/m.test(css), 'no unscoped learning-grid rule');
});

test('routes: Basics and Practice resolve; every earlier Pinyin route still works', () => {
  assert.equal(PINYIN_ROUTES.basics, '#/pinyin/basics');
  assert.equal(PINYIN_ROUTES.practice, '#/pinyin/practice');
  assert.equal(parseRoute('#/pinyin/basics').page, 'pinyin-basics');
  assert.equal(parseRoute('#/pinyin/basics/').page, 'pinyin-basics');
  assert.equal(parseRoute('#/pinyin/practice').page, 'pinyin-practice');
  assert.equal(parseRoute('#/pinyin').page, 'pinyin');
  assert.equal(parseRoute('#/pinyin/initials-finals').page, 'pinyin-initials-finals');
  assert.equal(parseRoute('#/pinyin/initials').page, 'pinyin-initials');
  const app = read('dist/app.mjs');
  assert.match(app, /'pinyin-basics':\(\)=>basicsPage\(\{chartAvailable:INITIALS_CHART_AVAILABLE\}\),'pinyin-practice':practicePage/);
  assert.match(app, /'pinyin-initials-finals':\(\)=>initialsFinalsPage/);
  assert.match(app, /'pinyin-basics':'Basics','pinyin-practice':'Practice'/);
  assert.match(app, /page\.startsWith\('pinyin-'\)\?'pinyin'/);   // nav keeps Pinyin current on sub-pages
});

test('Basics: Initials links to the chart, Finals is Coming soon, Tones opens the existing dialog', () => {
  const html = basicsPage({chartAvailable: true});
  assert.match(html, /<nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#\/pinyin">Pinyin<\/a><\/nav>/);
  const titles = [...html.matchAll(/<h2>(\w+) <span/g)].map(m => m[1]);
  assert.deepEqual(titles, ['Initials', 'Finals', 'Tones']);
  assert.match(html, /<a class="pinyin-nav-card blue" href="#\/pinyin\/initials">/);
  assert.match(html, /<article class="pinyin-nav-card peach is-unavailable">.*Finals.*<span class="badge">Coming soon<\/span><\/article>/s);
  assert.match(html, /<button type="button" class="pinyin-nav-card lavender" data-learning="pinyin:tones">/);
  const app = read('dist/app.mjs');
  assert.match(app, /if\(key==='pinyin:tones'\)showModal\('Four Tones & Neutral Tone'/);   // dialog content unchanged
  assert.match(app, /const learningButton=event\.target\.closest\('\[data-learning\]'\);if\(learningButton\)openLearning/);
});

test('Practice: Sorting, Syllable Builder and Tongue Twisters are Coming soon, with no controls', () => {
  const html = practicePage();
  const titles = [...html.matchAll(/<h2>([\w ]+?) <span/g)].map(m => m[1]);
  assert.deepEqual(titles, ['Sorting', 'Syllable Builder', 'Tongue Twisters']);
  assert.equal((html.match(/<span class="badge">Coming soon<\/span>/g) || []).length, 3);
  assert(!/<a class="pinyin-nav-card|<button|data-learning/.test(html));
});

test('Initials chart breadcrumb goes through Basics; the old Initials & Finals page still renders', () => {
  assert.match(initialsChartPage({chartAvailable: true}), /<a href="#\/pinyin">Pinyin<\/a><span class="pinyin-trail-sep" aria-hidden="true">\/<\/span><a href="#\/pinyin\/basics">Basics<\/a>/);
  assert.match(initialsChartPage({chartAvailable: false}), /<a href="#\/pinyin\/basics">Basics<\/a>/);
  assert.match(initialsFinalsPage({chartAvailable: true}), /<a class="pinyin-nav-card pink" href="#\/pinyin\/initials">/);
});

test('Production build: Basics shows Initials as Coming soon (release gate kept), Tones still opens', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-pinyin-home-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build-production.mjs'), out], {stdio: 'pipe'});
    const {INITIALS_CHART_AVAILABLE} = await import(pathToFileURL(path.join(out, 'pinyin/availability.mjs')).href);
    assert.equal(INITIALS_CHART_AVAILABLE, false);
    const view = await import(pathToFileURL(path.join(out, 'pinyin/pinyin-view.mjs')).href);
    const html = view.basicsPage({chartAvailable: INITIALS_CHART_AVAILABLE});
    assert(!html.includes('href="#/pinyin/initials"'));
    assert.match(html, /<article class="pinyin-nav-card blue is-unavailable">.*Initials.*Coming soon/s);
    assert.match(html, /data-learning="pinyin:tones"/);
  } finally { fs.rmSync(out, {recursive: true, force: true}); }
});

test('page styles: whole-card buttons look like the link cards; hover never underlines a card', () => {
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /a\.pinyin-nav-card:hover\{box-shadow:0 3px 12px #14223918;text-decoration:none\}/);
  assert.match(css, /button\.pinyin-nav-card\{border:0;margin:0;font:inherit;text-align:left;cursor:pointer;width:100%;/);
  assert.match(css, /button\.pinyin-nav-card:focus-visible\{outline:3px solid #216daf;outline-offset:4px\}/);
  // Basics / Practice: always three equal thirds of the page width (owner, 16 Dec 2026); smaller screens only
  // tighten spacing and type, never the column count.
  assert.match(css, /\.pinyin-nav-grid\.pinyin-nav-grid-3\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);max-width:none\}/);
  assert.equal((css.match(/pinyin-nav-grid-3[^{]*\{[^}]*grid-template-columns/g) || []).length, 1);
  assert.match(css, /@media\(max-width:700px\)\{\.pinyin-nav-grid\{grid-template-columns:1fr\}/);   // old Initials & Finals page unchanged
});

test('cache keys: changed modules and styles are re-fetched', () => {
  const index = read('dist/index.html');
  assert.match(index, /app\.mjs\?v=listening-masters-1/);
  assert.match(index, /pinyin\/pinyin\.css\?v=pinyin-home-4/);
  const app = read('dist/app.mjs');
  assert.match(app, /from '\.\/routing\.mjs\?v=hanzi-a-1'/);
  assert.match(app, /from '\.\/pinyin\/pinyin-view\.mjs\?v=pinyin-home-4'/);
});

// ---- Card illustrations (owner approved "使用插图", 16 Dec 2026) ----
const ART_FILES = {'basics-initials': [640, 544], 'basics-finals': [640, 520], 'basics-tones': [640, 520],
  'practice-sorting': [640, 488], 'practice-syllable-builder': [640, 419], 'practice-tongue-twisters': [640, 517]};

function webpSize(file) {   // VP8 (lossy) frame header: 14-bit width/height after the start code
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  const at = b.indexOf(Buffer.from([0x9d, 0x01, 0x2a]), 12);
  return [b.readUInt16LE(at + 3) & 0x3fff, b.readUInt16LE(at + 5) & 0x3fff];
}

test('six owner-supplied illustrations: same-site WebP, declared sizes, small, allowlisted', () => {
  assert.deepEqual(fs.readdirSync(path.join(root, 'dist/assets/pinyin')).sort(), Object.keys(ART_FILES).map(f => `${f}.webp`).sort());
  const allow = read('scripts/verify-payload.mjs');
  for (const [name, size] of Object.entries(ART_FILES)) {
    const file = path.join(root, `dist/assets/pinyin/${name}.webp`);
    assert.deepEqual(webpSize(file), size, name);
    // 100 KB: the Basics art (owner replacement, 16 Dec) keeps its watercolour paper texture at quality 80.
    assert(fs.statSync(file).size < 100000, `${name} under 100 KB`);
    assert(allow.includes(`'assets/pinyin/${name}.webp'`), `${name} allowlisted`);
  }
});

test('each Basics and Practice card shows its illustration, decorative, with declared dimensions', () => {
  const expect = [[basicsPage({chartAvailable: true}), ['basics-initials', 'basics-finals', 'basics-tones']],
    [basicsPage({chartAvailable: false}), ['basics-initials', 'basics-finals', 'basics-tones']],
    [practicePage(), ['practice-sorting', 'practice-syllable-builder', 'practice-tongue-twisters']]];
  for (const [html, names] of expect) {
    const imgs = [...html.matchAll(/<img class="pinyin-nav-art" src="assets\/pinyin\/([\w-]+)\.webp" width="(\d+)" height="(\d+)" alt="" loading="lazy" decoding="async">/g)];
    assert.deepEqual(imgs.map(m => m[1]), names);
    for (const [, name, w, h] of imgs) assert.deepEqual([Number(w), Number(h)], ART_FILES[name]);
    assert(!html.includes('pinyin-nav-sample'), 'illustration replaces the sample letters');
    assert.equal((html.match(/<img/g) || []).length, 3);
  }
  // The Pinyin home cards keep the original Pinyin Chart and Games artwork (no new image there).
  assert(!learningCards('pinyin').includes('assets/pinyin/'));
  const css = read('dist/pinyin/pinyin.css');
  assert.match(css, /\.pinyin-nav-art\{display:block;width:100%;height:auto;aspect-ratio:4\/3;object-fit:contain;mix-blend-mode:multiply;margin:0 0 6px\}/);
});
