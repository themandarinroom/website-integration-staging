// Hanzi pages (Hanzi Redesign Phase A): pure HTML renderers (no DOM, no network, no Firebase, no audio).
// Owner-approved information architecture:
//   Hanzi → Dictionary · Basics (Strokes, Radicals) · Sight Characters (Origins, 36 Characters)
//         · Practice (Typing Practice, Sorting, Character Builder)
// The section pages reuse the Pinyin Basics/Practice card components (pinyin.css): breadcrumb trail, heading,
// whole-card links and equal-width card grids. No Chinese titles, arrows, circles or Introduction badges.
// Typing Practice (dist/typing/) and Radicals (dist/radicals/) are built. The other five activities are not, so their cards
// open an honest Coming soon page.
import {OPEN_RADICALS, radicalPage} from '../radicals/radicals.mjs?v=radicals-i-3';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export const HANZI_ROUTES = Object.freeze({
  hanzi: '#/hanzi',
  dictionary: '#/hanzi/dictionary',
  basics: '#/hanzi/basics', strokes: '#/hanzi/basics/strokes', radicals: '#/hanzi/basics/radicals',
  sight: '#/hanzi/sight-characters', origins: '#/hanzi/sight-characters/origins', thirtySix: '#/hanzi/sight-characters/36-characters',
  practice: '#/hanzi/practice', typing: '#/hanzi/practice/typing', sorting: '#/hanzi/practice/sorting', builder: '#/hanzi/practice/character-builder'
});

// Browser-tab titles for the app (… · The Mandarin Room).
export const HANZI_TITLES = Object.freeze({
  'hanzi-dictionary': 'Dictionary', 'hanzi-basics': 'Basics', 'hanzi-strokes': 'Strokes', 'hanzi-radicals': 'Radicals',
  ...Object.fromEntries(OPEN_RADICALS.map(r => [radicalPage(r.slug), `${r.hanzi} · Radicals`])),
  'hanzi-sight-characters': 'Sight Characters', 'hanzi-origins': 'Origins', 'hanzi-36-characters': '36 Characters',
  'hanzi-practice': 'Practice', 'hanzi-typing': 'Typing Practice', 'hanzi-sorting': 'Sorting', 'hanzi-character-builder': 'Character Builder'
});

// Parent-page titles are plain links (no arrows); the current page is the h1 below them.
function trail(links) {
  return `<nav class="pinyin-trail" aria-label="Breadcrumb">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join('<span class="pinyin-trail-sep" aria-hidden="true">/</span>')}</nav>`;
}

// H01–H07 card illustrations: owner-supplied (16 Dec 2026), transparent WebP, 640 px wide, cut to the artwork.
// Decorative: the card title says the same. [file, width, height]
export const HANZI_ART = Object.freeze({
  strokes: ['h01-strokes', 640, 402], radicals: ['h02-radicals', 640, 431], origins: ['h03-origins', 640, 629],
  thirtySix: ['h04-36-characters', 640, 427], typing: ['h05-typing-practice', 640, 432], sorting: ['h06-sorting', 640, 417],
  builder: ['h07-character-builder', 640, 478]
});
function cardArt(id) {
  const [file, width, height] = HANZI_ART[id];
  return `<img class="pinyin-nav-art" src="assets/hanzi/${file}.webp" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;
}

// Every card is one whole-card link. A card whose activity is not built yet carries a Coming soon badge.
function navCard({href, colour, title, description, art, available}) {
  return `<a class="pinyin-nav-card ${colour}" href="${href}">${cardArt(art)}<h2>${title}</h2><p>${description}</p>${available ? '' : '<span class="badge">Coming soon</span>'}</a>`;
}

function sectionPage({title, subtitle, grid, cards}) {
  return `<section class="pinyin-page hanzi-page">${trail([[HANZI_ROUTES.hanzi, 'Hanzi']])}
  <header class="pinyin-heading"><h1>${title}</h1>
  <p>${subtitle}</p></header>
  <div class="pinyin-nav-grid ${grid}">
    ${cards.map(navCard).join('\n    ')}
  </div></section>`;
}

export function basicsPage() {
  return sectionPage({title: 'Basics', subtitle: 'Explore the building blocks of Chinese characters.', grid: 'hanzi-nav-grid-2', cards: [
    {href: HANZI_ROUTES.strokes, colour: 'yellow', title: 'Strokes', description: 'Learn basic strokes and stroke order.', art: 'strokes', available: false},
    {href: HANZI_ROUTES.radicals, colour: 'yellow', title: 'Radicals', description: 'Discover common radicals and character families.', art: 'radicals', available: true}
  ]});
}

export function sightCharactersPage() {
  return sectionPage({title: 'Sight Characters', subtitle: 'Recognise Chinese characters and discover the stories behind them.', grid: 'hanzi-nav-grid-2', cards: [
    {href: HANZI_ROUTES.origins, colour: 'pink', title: 'Origins', description: 'Discover the origins of Chinese characters.', art: 'origins', available: false},
    {href: HANZI_ROUTES.thirtySix, colour: 'pink', title: '36 Characters', description: 'Explore Chinese characters through an animated story.', art: 'thirtySix', available: false}
  ]});
}

export function practicePage() {
  return sectionPage({title: 'Practice', subtitle: 'Build your Chinese character skills through interactive activities.', grid: 'pinyin-nav-grid-3', cards: [
    {href: HANZI_ROUTES.typing, colour: 'lavender', title: 'Typing Practice', description: 'Type Chinese using Pinyin.', art: 'typing', available: true},
    {href: HANZI_ROUTES.sorting, colour: 'lavender', title: 'Sorting', description: 'Sort characters into groups.', art: 'sorting', available: false},
    {href: HANZI_ROUTES.builder, colour: 'lavender', title: 'Character Builder', description: 'Build characters using components.', art: 'builder', available: false}
  ]});
}

// Not-yet-built pages: the page title, its status and the way back. No pretend controls or progress.
const COMING_SOON = Object.freeze({
  'hanzi-dictionary': [[[HANZI_ROUTES.hanzi, 'Hanzi']], 'Dictionary'],
  'hanzi-strokes': [[[HANZI_ROUTES.hanzi, 'Hanzi'], [HANZI_ROUTES.basics, 'Basics']], 'Strokes'],
  'hanzi-origins': [[[HANZI_ROUTES.hanzi, 'Hanzi'], [HANZI_ROUTES.sight, 'Sight Characters']], 'Origins'],
  'hanzi-36-characters': [[[HANZI_ROUTES.hanzi, 'Hanzi'], [HANZI_ROUTES.sight, 'Sight Characters']], '36 Characters'],
  'hanzi-sorting': [[[HANZI_ROUTES.hanzi, 'Hanzi'], [HANZI_ROUTES.practice, 'Practice']], 'Sorting'],
  'hanzi-character-builder': [[[HANZI_ROUTES.hanzi, 'Hanzi'], [HANZI_ROUTES.practice, 'Practice']], 'Character Builder']
});
export const HANZI_COMING_SOON_PAGES = Object.freeze(Object.keys(COMING_SOON));

export function comingSoonPage(page) {
  const [links, title] = COMING_SOON[page];
  return `<section class="pinyin-page hanzi-page">${trail(links)}
  <header class="pinyin-heading"><h1>${esc(title)}</h1>
  <p><span class="badge">Coming soon</span></p>
  <p>This page is not available yet.</p></header></section>`;
}
