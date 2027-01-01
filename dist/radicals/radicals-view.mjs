// Radicals home and the Radical Explorer: pure HTML (no DOM, no network). One Explorer template serves every radical.
import {RADICAL_GROUPS, RADICALS_PATH, radicalHref} from './radicals.mjs?v=radicals-i-3';
import {SHAPES} from './radical-shapes.mjs?v=radicals-i-3';
import {versionTag} from './version.mjs?v=radicals-i-3';
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
const BACK = '<svg class="rad-back" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4-8 8 8 8"/></svg>'; // as in the owner's final design
const ARROW = '<svg class="rad-back" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4.5M11 5.5 4.5 12l6.5 6.5"/></svg>';
const REPLAY = '<svg viewBox="2.2 1.5 19.6 19.6" aria-hidden="true"><path d="M4.5 12.5a7.5 7.5 0 1 0 2.4-5.5"/><path d="M6.4 2.6v4.7h4.7"/></svg>'; // one arrow, anticlockwise = play again (owner, 1 January 2027)
const trail = links => `<div class="rad-top"><nav class="pinyin-trail" aria-label="Breadcrumb">${links.join('<span class="pinyin-trail-sep" aria-hidden="true">/</span>')}</nav>${versionTag()}</div>`;
const zh = text => `<span lang="zh-Hans">${text}</span>`;

// A character drawn from its real strokes. `radical` = the strokes in the group's colour; the others are black.
export function glyph({outlines, viewBox = '0 0 1024 1024', radical = []}, className) {
  return `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true"><g transform="translate(0 900) scale(1 -1)">${outlines.map((d, i) => `<path${radical.includes(i) ? ' class="rad-part"' : ''} d="${d}"/>`).join('')}</g></svg>`;
}
// An open radical is a link. A radical whose page is not ready is shown, but it does not pretend to open.
function radicalTile({hanzi, slug, open}, className, current = false) {
  const shape = className === 'rad-card' ? `<span lang="zh-Hans" aria-hidden="true">${hanzi}</span>` : glyph(SHAPES[hanzi], 'rad-glyph');
  return open ? `<a class="${className}" href="${radicalHref(slug)}"${current ? ' aria-current="page"' : ''} aria-label="${hanzi}" lang="zh-Hans">${shape}</a>`
    : `<span class="${className} is-closed" role="link" aria-disabled="true" aria-label="${hanzi} (not open yet)">${shape}</span>`;
}

export function radicalsHomePage() {
  return `<section class="pinyin-page hanzi-page rad-page rad-home">${trail([`<a class="rad-up" href="#/hanzi/basics" aria-label="Back to Basics">${ARROW}</a><a href="#/hanzi">Hanzi</a>`, '<a href="#/hanzi/basics">Basics</a>'])}
  <header class="pinyin-heading"><h1>Radicals</h1></header>
  ${RADICAL_GROUPS.map(g => `<section class="rad-group rad-${g.id}" aria-labelledby="rad-${g.id}"><h2 id="rad-${g.id}">${g.name.replace('&', '&amp;')}</h2><div class="rad-row">${g.radicals.map(r => radicalTile(r, 'rad-card')).join('')}</div></section>`).join('\n  ')}</section>`;
}

const picture = ({asset, width, height}, className) => `<img class="${className}" src="${asset}" width="${width}" height="${height}" alt="" decoding="async">`;
const say = text => `<button type="button" class="rad-say" data-say="${text}" aria-label="Listen to ${text}">${SPEAKER}</button>`;

export function explorerPage(radical, content, strokes) {
  const group = RADICAL_GROUPS.find(g => g.id === radical.groupId), c = content;
  return `<section class="pinyin-page hanzi-page rad-page rad-explorer rad-${group.id}">${trail([`<a href="#${RADICALS_PATH}">${BACK}Radicals</a>`, `<span class="rad-here">${group.name.replace('&', '&amp;')}</span>`])}
  <nav class="rad-switch" aria-label="${group.name.replace('&', '&amp;')} radicals">${group.radicals.map(r => radicalTile(r, 'rad-tab', r.slug === radical.slug)).join('')}</nav>
  <div class="rad-columns">
    <section class="rad-main" aria-label="Radical">
      <p class="rad-pinyin" lang="zh-Latn-pinyin">${c.pinyin}</p>
      <div class="rad-name"><h1 lang="zh-Hans">${c.name}</h1>${say(c.name)}</div>
      <div class="rad-big"><div class="rad-strokes" role="img" aria-label="${c.hanzi}" data-strokes></div><button type="button" class="rad-replay" data-replay aria-label="Play the strokes again">${REPLAY}</button></div>
      ${picture(c.picture, c.pictureSize ? `rad-main-art is-${c.pictureSize}` : 'rad-main-art')}
      <p class="rad-meaning">${c.english}</p>
      ${c.variant ? `<div class="rad-variant${c.variant.play ? ' is-played' : ''}"><span class="rad-forms" role="img" aria-label="Original form: ${c.variant.from} becomes ${c.variant.to}">${glyph(strokes[c.variant.from], 'rad-form')}<span aria-hidden="true">→</span>${c.variant.play ? '<span class="rad-form" data-form-strokes></span>' : glyph(SHAPES[c.variant.to] ?? strokes[c.variant.to], 'rad-form')}</span>${c.variant.play ? `<button type="button" class="rad-replay" data-form-replay aria-label="Play the strokes of ${c.variant.to} again">${REPLAY}</button>` : ''}</div>` : '<div class="rad-no-form"></div>'}
    </section>
    <section class="rad-family" aria-labelledby="rad-family-title"><h2 id="rad-family-title">Character Family</h2>
      <div class="rad-examples">${c.examples.map(e => `<div class="rad-example">
        ${picture(e.picture, 'rad-art')}
        <p class="rad-pinyin" lang="zh-Latn-pinyin">${e.pinyin}</p>
        <div class="rad-hanzi"><span role="img" aria-label="${e.hanzi}" data-hanzi="${e.hanzi}">${glyph(strokes[e.hanzi], 'rad-char')}</span>${say(e.hanzi)}</div>
        <p class="rad-english">${e.english}</p></div>`).join('')}</div>
    </section>
  </div>
  <p class="rad-note">${c.note.replace(/[\u2e80-\u2fdf\u4e00-\u9fff]/g, zh)}</p>
  <p class="sr-only" role="status" data-rad-status></p>
  <p class="sight-break" data-rad-break aria-hidden="true" hidden><strong>Listening Break</strong> <span></span></p></section>`;
}
