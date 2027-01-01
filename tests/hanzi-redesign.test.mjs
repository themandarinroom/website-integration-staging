// Hanzi Redesign Phase A (owner brief, Dec 2026): the Hanzi page shows four sections (Dictionary, Basics,
// Sight Characters, Practice); Basics, Sight Characters and Practice open section pages with two, two and three
// cards; nothing unbuilt is implemented. Cards share the page width equally at every size, as on Pinyin.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {basicsPage, sightCharactersPage, practicePage, comingSoonPage, HANZI_ROUTES, HANZI_TITLES, HANZI_COMING_SOON_PAGES, HANZI_ART} from '../dist/hanzi/hanzi-view.mjs';
import {parseRoute, HANZI_PAGES, robotsFor} from '../dist/routing.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('dist/app.mjs');

function learningCards(page) {
  const source = app.slice(app.indexOf('const learning={'), app.indexOf('function about()'));
  const context = vm.createContext({art: (...args) => `<svg class="clip-art" data-art="${args.join(',')}"></svg>`, arrow: '→'});
  return vm.runInContext(`${source};learningPage(${JSON.stringify(page)})`, context);
}
const titles = html => [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map(m => m[1]);
const paragraphs = html => [...html.matchAll(/<h2>[^<]+<\/h2><p>([^<]+)<\/p>/g)].map(m => m[1]);

test('Hanzi page: subtitle, then exactly four cards in the approved order with the approved subtitles', () => {
  const html = learningCards('hanzi');
  assert.match(html, /<h1>Hanzi<\/h1><p>Explore, recognise and use Chinese characters\.<\/p>/);
  assert.deepEqual(titles(html), ['Dictionary', 'Basics', 'Sight Characters', 'Practice']);
  assert.deepEqual(paragraphs(html), ['Look up Chinese characters.', 'Explore strokes and radicals.',
    'Learn to recognise Chinese characters.', 'Practise typing, sorting and building characters.']);
  for (const removed of ['Character Games', 'Stroke Order', 'Basic Characters', 'Writing Practice', 'Character Library', 'Culture & Meaning'])
    assert(!html.includes(removed), removed);
});

// Owner instruction (16 Dec 2026): the four Hanzi card illustrations are replaced by the owner-supplied set.
const HOME_ART = [['dictionary', 446, 457, 'blue'], ['basics', 431, 436, 'yellow'], ['sight-characters', 511, 430, 'pink'], ['practice', 494, 385, 'green']];
test('Hanzi cards use the owner-supplied illustrations and keep their colours (Basics: peach → yellow)', () => {
  const cards = learningCards('hanzi').split('<article class="learning-card ').slice(1);
  HOME_ART.forEach(([id, w, h, colour], i) => assert(cards[i].startsWith(`${colour}"><img class="clip-art learning-art" src="assets/hanzi/home-${id}.webp" width="${w}" height="${h}" alt="" decoding="async">`), id));
  for (const [id, w, h] of HOME_ART) {
    const file = fs.readFileSync(path.join(root, `dist/assets/hanzi/home-${id}.webp`));
    assert.equal(file.subarray(0, 4).toString(), 'RIFF'); assert.equal(file.subarray(8, 12).toString(), 'WEBP');
    assert(file.includes(Buffer.from('ALPH')), `${id}: transparent`);
    assert(file.length < 100 * 1024, `${id}: under 100 KB`);
    const vp8x = file.indexOf('VP8X'); assert(vp8x > 0);
    const size = o => file[vp8x + o] | file[vp8x + o + 1] << 8 | file[vp8x + o + 2] << 16;
    assert.deepEqual([size(12) + 1, size(15) + 1], [w, h], `${id}: declared size`);
  }
  assert.match(learningCards('pinyin'), /data-art="pinyin,1060,281,141,105"/);                 // the Pinyin card is unchanged
  assert.match(learningCards('hanzi'), /^<section class="banner learning-banner green">.*data-art="hanzi,1000,121,442,116,banner-art"/s);
});

test('Hanzi cards are whole-card links; no arrows, circles, badges or Chinese titles', () => {
  const html = learningCards('hanzi');
  for (const [id, title] of [['dictionary', 'Dictionary'], ['basics', 'Basics'], ['sight-characters', 'Sight Characters'], ['practice', 'Practice']])
    assert.match(html, new RegExp(`<a class="catalog-resource-open" href="#/hanzi/${id}" aria-label="Open ${title}"></a>`));
  assert(!/→|class="circle"|badge|data-learning/.test(html));
  assert(!/<h2>[^<]*[\u4e00-\u9fff]/.test(html), 'no Chinese card titles');
});

test('section pages: titles, subtitles, cards and whole-card links', () => {
  const pages = [
    [basicsPage(), 'Basics', 'Explore the building blocks of Chinese characters.', 'hanzi-nav-grid-2', 'yellow',
      [['Strokes', 'Learn basic strokes and stroke order.', HANZI_ROUTES.strokes], ['Radicals', 'Discover common radicals and character families.', HANZI_ROUTES.radicals]]],
    [sightCharactersPage(), 'Sight Characters', 'Recognise Chinese characters and discover the stories behind them.', 'hanzi-nav-grid-2', 'pink',
      [['Origins', 'Discover the origins of Chinese characters.', HANZI_ROUTES.origins], ['36 Characters', 'Explore Chinese characters through an animated story.', HANZI_ROUTES.thirtySix]]],
    [practicePage(), 'Practice', 'Build your Chinese character skills through interactive activities.', 'pinyin-nav-grid-3', 'lavender',
      [['Typing Practice', 'Type Chinese using Pinyin.', HANZI_ROUTES.typing], ['Sorting', 'Sort characters into groups.', HANZI_ROUTES.sorting], ['Character Builder', 'Build characters using components.', HANZI_ROUTES.builder]]]
  ];
  for (const [html, title, subtitle, grid, colour, cards] of pages) {
    assert.match(html, new RegExp(`<h1>${title}</h1>\\s*<p>${subtitle.replace('.', '\\.')}</p>`));
    assert.match(html, /<nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#\/hanzi">Hanzi<\/a><\/nav>/);   // back to Hanzi
    assert.match(html, new RegExp(`<div class="pinyin-nav-grid ${grid}">`));
    assert.deepEqual(titles(html), cards.map(c => c[0]));
    assert.deepEqual(paragraphs(html), cards.map(c => c[1]));
    for (const [, , href] of cards) assert(html.includes(`<a class="pinyin-nav-card ${colour}" href="${href}">`), href);
    assert(!/[→←‹›]|class="circle"|<button|Introduction/.test(html));
    assert(!/<h[12]>[^<]*[\u4e00-\u9fff]/.test(html), 'no Chinese titles');
  }
});

// Typing Practice and Radicals are open; the other five cards stay Coming soon.
test('every card is honest about its state: only Typing Practice and Radicals are available, with no pretend controls', () => {
  assert.equal(practicePage().split('<span class="badge">Coming soon</span>').length - 1, 2);
  assert(!/badge/.test(practicePage().split('class="pinyin-nav-card')[1]), 'Typing Practice has no badge');
  assert.equal(sightCharactersPage().split('<span class="badge">Coming soon</span>').length - 1, 2);
  const [, strokes, radicals] = basicsPage().split('class="pinyin-nav-card');
  assert.match(strokes, /<span class="badge">Coming soon<\/span>/); assert(!/badge|Coming soon/.test(radicals), 'Radicals has no badge');
  assert.deepEqual([...HANZI_COMING_SOON_PAGES].sort(), ['hanzi-36-characters', 'hanzi-character-builder', 'hanzi-dictionary', 'hanzi-origins', 'hanzi-sorting', 'hanzi-strokes']);
  for (const page of HANZI_COMING_SOON_PAGES) {
    const html = comingSoonPage(page);
    assert.match(html, new RegExp(`<h1>${HANZI_TITLES[page]}</h1>`));
    assert.match(html, /<span class="badge">Coming soon<\/span>/);
    assert.match(html, /<a href="#\/hanzi">Hanzi<\/a>/);
    assert(!/<button|<input|<form|progress|%/.test(html));
  }
  assert.match(comingSoonPage('hanzi-strokes'), /<a href="#\/hanzi\/basics">Basics<\/a>/);
  assert.match(comingSoonPage('hanzi-origins'), /<a href="#\/hanzi\/sight-characters">Sight Characters<\/a>/);
  assert.match(comingSoonPage('hanzi-sorting'), /<a href="#\/hanzi\/practice">Practice<\/a>/);
});

test('routes: every Hanzi route resolves, with or without a trailing slash; nav marks Hanzi', () => {
  const expected = {'#/hanzi': 'hanzi', [HANZI_ROUTES.dictionary]: 'hanzi-dictionary', [HANZI_ROUTES.basics]: 'hanzi-basics',
    [HANZI_ROUTES.strokes]: 'hanzi-strokes', [HANZI_ROUTES.radicals]: 'hanzi-radicals', [HANZI_ROUTES.sight]: 'hanzi-sight-characters',
    [HANZI_ROUTES.origins]: 'hanzi-origins', [HANZI_ROUTES.thirtySix]: 'hanzi-36-characters', [HANZI_ROUTES.practice]: 'hanzi-practice',
    [HANZI_ROUTES.typing]: 'hanzi-typing', [HANZI_ROUTES.sorting]: 'hanzi-sorting', [HANZI_ROUTES.builder]: 'hanzi-character-builder'};
  assert.equal(Object.keys(expected).length, 12);
  for (const [hash, page] of Object.entries(expected)) {
    assert.deepEqual([parseRoute(hash).page, parseRoute(hash).redirect], [page, null], hash);
    assert.equal(parseRoute(hash + '/').page, page, hash + '/');
    assert.equal(robotsFor(page), 'noindex');
  }
  assert.equal(Object.keys(HANZI_PAGES).length, 47); // the 11 of Phase A and the 36 radicals
  // Unknown Hanzi paths keep opening the Hanzi page, as before; other sections are unaffected.
  assert.equal(parseRoute('#/hanzi/unknown').page, 'hanzi');
  assert.equal(parseRoute('#/pinyin/practice').page, 'pinyin-practice');
  assert.match(app, /page\.startsWith\('pinyin-'\)\?'pinyin':page\.startsWith\('hanzi-'\)\?'hanzi':page\)\)a\.setAttribute\('aria-current','page'\)/);
  for (const page of Object.values(HANZI_PAGES)) assert(HANZI_TITLES[page], page);
  assert.match(app, /'hanzi-basics':hanziBasicsPage,'hanzi-sight-characters':sightCharactersPage,'hanzi-practice':hanziPracticePage,'hanzi-typing':[^,]+,\.\.\.Object\.fromEntries\(HANZI_COMING_SOON_PAGES/);
  assert.match(app, /hanzi:'Hanzi',\.\.\.HANZI_TITLES,/);
});

test('layout: cards have no fixed width and share the page width equally at every size', () => {
  const css = read('dist/hanzi/hanzi.css');
  assert.match(css, /\.learning-grid\.hanzi-sections\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\);max-width:none\}/);
  assert.match(css, /\.pinyin-nav-grid\.hanzi-nav-grid-2\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);max-width:none\}/);
  assert.equal((css.match(/grid-template-columns/g) || []).length, 2, 'no breakpoint changes the number of columns');
  assert(!/(^|[{};\s])(max-|min-)?width:\s*\d/.test(css.replace(/@media\([^)]*\)/g, '')), 'no fixed card widths');
  assert.match(read('dist/pinyin/pinyin.css'), /\.pinyin-nav-grid\.pinyin-nav-grid-3\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);max-width:none\}/);
});

// Owner-supplied final illustrations (16 Dec 2026): transparent WebP, 640 px wide, under 100 KB, sizes as declared.
function webpSize(file) {
  const vp8x = file.indexOf('VP8X'); assert(vp8x > 0, 'extended WebP');
  const n = o => file[vp8x + o] | file[vp8x + o + 1] << 8 | file[vp8x + o + 2] << 16;
  return [n(12) + 1, n(15) + 1];
}
test('H01–H07 illustrations: the owner-supplied set, transparent WebP, declared sizes, no placeholders left', () => {
  assert.deepEqual(Object.values(HANZI_ART).map(a => a[0]), ['h01-strokes', 'h02-radicals', 'h03-origins', 'h04-36-characters', 'h05-typing-practice', 'h06-sorting', 'h07-character-builder']);
  for (const [name, width, height] of Object.values(HANZI_ART)) {
    const file = fs.readFileSync(path.join(root, `dist/assets/hanzi/${name}.webp`));
    assert.equal(file.subarray(8, 12).toString(), 'WEBP', name);
    assert(file.includes(Buffer.from('ALPH')), `${name}: transparent`);
    assert(file.length < 100 * 1024, `${name}: under 100 KB`);
    assert.deepEqual(webpSize(file), [width, height], `${name}: declared size`);
    assert.equal(width, 640);
  }
  for (const html of [basicsPage(), sightCharactersPage(), practicePage()])
    for (const [img] of html.matchAll(/<img [^>]*>/g)) {
      assert.match(img, /^<img class="pinyin-nav-art" src="assets\/hanzi\/h0[1-7]-[a-z0-9-]+\.webp" width="640" height="\d+" alt="" loading="lazy" decoding="async">$/);
    }
  assert(!fs.readdirSync(path.join(root, 'dist/assets/hanzi')).some(f => /placeholder/.test(f)), 'placeholders removed');
  assert(!/placeholder|Temporary/i.test(read('dist/hanzi/hanzi-view.mjs')));
});

test('wiring: stylesheet and modules are cache-busted and allowlisted; the old Basic Characters dialog code is kept', () => {
  const index = read('dist/index.html');
  assert.match(index, /<link rel="stylesheet" href="hanzi\/hanzi\.css\?v=hanzi-a-2">/);
  assert.match(app, /from '\.\/hanzi\/hanzi-view\.mjs\?v=radicals-i-3'/);
  const verify = read('scripts/verify-payload.mjs');
  for (const file of ['hanzi/hanzi-view.mjs', 'hanzi/hanzi.css', ...HOME_ART.map(([id]) => `assets/hanzi/home-${id}.webp`), ...Object.values(HANZI_ART).map(([n]) => `assets/hanzi/${n}.webp`)])
    assert(verify.includes(`'${file}'`), file);
  assert.match(read('package.json'), /node --check dist\/hanzi\/hanzi-view\.mjs/);
  // Not reachable from the new cards, but not deleted (no unapproved removal of existing content).
  assert.match(app, /if\(key==='hanzi:basic'\)showModal\('Basic Characters'/);
  assert(!/staging/i.test(read('dist/hanzi/hanzi-view.mjs') + read('dist/hanzi/hanzi.css')));
});
