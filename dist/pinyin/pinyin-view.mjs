// Pinyin pages: pure HTML renderers (no DOM, no network, no Firebase, no audio, no microphone).
// Each card has two independent audio targets carrying stable recording-slot IDs (initial sound; emoji + example word).
// Phase B rendered them as plain regions. Phase E renders them as buttons only when student audio is enabled
// (`audio: true`); playback itself lives in chart-audio.mjs and never derives audio identity from visible text.
import {INITIALS, GROUPS} from './initials-content.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export const PINYIN_ROUTES = Object.freeze({pinyin: '#/pinyin', initialsFinals: '#/pinyin/initials-finals', initials: '#/pinyin/initials'});

// Parent-page titles are plain links (no arrows); the current page is the h1 below them.
function trail(links) {
  return `<nav class="pinyin-trail" aria-label="Breadcrumb">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join('<span class="pinyin-trail-sep" aria-hidden="true">/</span>')}</nav>`;
}

function navCard({href, colour, title, chinese, description, sample, available}) {
  const body = `<span class="pinyin-nav-sample" lang="zh-Latn-pinyin" aria-hidden="true">${sample}</span><h2>${title} <span lang="zh-Hans">${chinese}</span></h2><p>${description}</p>`;
  return available
    ? `<a class="pinyin-nav-card ${colour}" href="${href}">${body}</a>`
    : `<article class="pinyin-nav-card ${colour} is-unavailable">${body}<span class="badge">Coming soon</span></article>`;
}

export function initialsFinalsPage({chartAvailable}) {
  return `<section class="pinyin-page">${trail([[PINYIN_ROUTES.pinyin, 'Pinyin']])}
  <header class="pinyin-heading"><h1>Initials &amp; Finals <span lang="zh-Hans">声母和韵母</span></h1>
  <p>An initial begins a syllable; a final follows it. Some syllables have no initial.</p></header>
  <div class="pinyin-nav-grid">
    ${navCard({href: PINYIN_ROUTES.initials, colour: 'pink', title: 'Initials', chinese: '声母', description: 'The 23 sounds that begin a syllable, each with an example word.', sample: 'b p m f', available: chartAvailable})}
    ${navCard({colour: 'blue', title: 'Finals', chinese: '韵母', description: 'The sounds that end a syllable.', sample: 'a o e', available: false})}
  </div></section>`;
}

// Example labels never wrap. On narrow cards each label shrinks only as far as its length needs:
// the class picks a width factor (in em, measured for Avenir Next with about 5% margin) used by pinyin.css.
export function labelFit(pinyin) {
  const length = String(pinyin).length;
  return length >= 11 ? 'fit-l' : length >= 9 ? 'fit-m' : length >= 7 ? 'fit-s' : 'fit-xs';
}

// With audio, each target is a native button (keyboard and touch); its accessible name says which kind of sound it is.
function target(kind, slot, label, inner, audio) {
  return audio
    ? `<button type="button" class="pinyin-target pinyin-target-${kind}" data-slot="${esc(slot)}" aria-label="${esc(label)}">${inner}</button>`
    : `<div class="pinyin-target pinyin-target-${kind}" data-slot="${esc(slot)}">${inner}</div>`;
}

export function chartCard(entry, {audio = false} = {}) {
  const {initial, emoji, hanzi, pinyin, row, column, colour, slots} = entry;
  return `<div class="pinyin-card ${colour} pinyin-r${row} pinyin-c${column}" data-initial="${esc(initial)}">
    ${target('initial', slots.initial, `Initial ${initial}`, `<span class="pinyin-letter" lang="zh-Latn-pinyin">${esc(initial)}</span>`, audio)}
    ${target('example', slots.example, `Example word ${hanzi} ${pinyin}`, `<span class="pinyin-emoji" aria-hidden="true">${emoji}</span><span class="pinyin-word"><span class="pinyin-hanzi" lang="zh-Hans">${esc(hanzi)}</span><span class="pinyin-example ${labelFit(pinyin)}" lang="zh-Latn-pinyin">${esc(pinyin)}</span></span>`, audio)}
  </div>`;
}

export function initialsChart({showHanzi = false, audio = false} = {}) {
  return `<div class="pinyin-chart${showHanzi ? ' show-hanzi' : ''}${audio ? ' has-audio' : ''}" id="pinyin-chart" role="group" aria-label="Initials chart">${GROUPS.map(group =>
    `<div class="pinyin-group" data-group="${group.id}">${INITIALS.filter(entry => entry.group === group.id).map(entry => chartCard(entry, {audio})).join('')}</div>`).join('')}</div>`;
}

function displayToggle(showHanzi) {
  const option = (mode, label, pressed) => `<button type="button" class="pinyin-mode" data-pinyin-mode="${mode}" aria-pressed="${pressed}">${label}</button>`;
  return `<div class="pinyin-modes" role="group" aria-label="Display">${option('pinyin', 'Pinyin', !showHanzi)}${option('hanzi', 'Pinyin + Hanzi', showHanzi)}</div>`;
}

export const AUDIO_HINT = 'Tap a letter or a word to listen.';

export function initialsChartPage({chartAvailable, showHanzi = false, audio = false}) {
  const parents = trail([[PINYIN_ROUTES.pinyin, 'Pinyin'], [PINYIN_ROUTES.initialsFinals, 'Initials &amp; Finals']]);
  if (!chartAvailable) return `<section class="pinyin-page">${parents}<header class="pinyin-heading"><h1>Initials <span lang="zh-Hans">声母</span></h1></header>
    <p class="empty-state">The Initials chart is coming soon.</p></section>`;
  // Compact heading (breadcrumb + note on one line, title + display toggle on the next) so that the whole
  // chart fits one landscape iPad screen below the unchanged site header.
  return `<section class="pinyin-page pinyin-chart-page"><div class="pinyin-topline">${parents}
  ${audio ? `<p class="pinyin-preview-note pinyin-audio-hint" id="pinyin-audio-hint">${AUDIO_HINT}</p>` : '<p class="pinyin-preview-note" role="note">Preview: audio is not available yet. Teacher recordings will be added before release.</p>'}</div>
  <header class="pinyin-heading pinyin-chart-heading"><h1>Initials <span lang="zh-Hans">声母</span></h1>${displayToggle(showHanzi)}</header>
  ${initialsChart({showHanzi, audio})}</section>`;
}
