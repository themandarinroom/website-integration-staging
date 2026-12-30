// Typing Practice pages: pure HTML renderers (no DOM, no network). Behaviour is in typing-app.mjs.
import {LEVELS} from './lessons.mjs';
import {exercisesFor, findExercise} from './exercises.mjs';
import {ROWS} from './web-keyboard.mjs';

const html = text => text.replace(/&/g, '&amp;');
export const TYPING_ROUTE = '#/hanzi/practice/typing';
export const MODES = Object.freeze({native: 'Native Chinese Keyboard', interactive: 'Interactive Pinyin Keyboard'});

/** Recommended keyboard: tablets and phones use their own, computers use the one on the page. Only a default. */
export function recommendedMode({userAgent = '', platform = '', maxTouchPoints = 0} = {}) {
  if (/CrOS/.test(userAgent)) return 'interactive';
  const iPad = /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  return iPad || /Android/.test(userAgent) ? 'native' : 'interactive';
}

/** On a Mac the system draws its choices beside the text field, so the field may stand at the cursor. An iPad keeps its choices on its own keyboard. */
export const fieldAtCursor = ({platform = '', maxTouchPoints = 0} = {}) => platform === 'MacIntel' && maxTouchPoints === 0;

/** The choices live in the address (no browser storage): ?level=1&set=numbers&keyboard=native */
export function readTypingParams(params, device, allowLog = false) {
  const level = Number(params.get('level'));
  const keyboard = params.get('keyboard');
  const exercise = findExercise(level, params.get('set'));
  return {level: LEVELS.some(l => l.id === level) ? level : null, set: exercise && (allowLog || !exercise.test) ? exercise.id : null, mode: MODES[keyboard] ? keyboard : recommendedMode(device), log: allowLog && params.get('log') === '1'};
}
export function typingRoute({level = null, set = null, mode = null, log = false} = {}) {
  const query = [level && `level=${level}`, set && `set=${set}`, mode && `keyboard=${mode}`, log && 'log=1'].filter(Boolean).join('&');
  return TYPING_ROUTE + (query ? `?${query}` : '');
}

export function levelsPage({mode, log}) {
  return `<section class="pinyin-page hanzi-page typing-home">
  <nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#/hanzi">Hanzi</a><span class="pinyin-trail-sep" aria-hidden="true">/</span><a href="#/hanzi/practice">Practice</a></nav>
  <header class="pinyin-heading"><h1>Typing Practice</h1>
  <p>Type Chinese using Pinyin.</p></header>
  <div class="typing-modes" role="group" aria-label="Keyboard">${Object.entries(MODES).map(([id, label]) =>
    `<a href="${typingRoute({mode: id, log})}" data-typing-mode="${id}"${id === mode ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</div>
  <p class="typing-mode-note">${mode === 'native'
    ? 'Uses the Chinese keyboard on your device. On an iPad, choose Simplified Chinese – Pinyin.'
    : 'Type on your own keyboard or tap the keys on the screen. Choose a word with 1–9, or press Space for the first one.'}</p>
  <div class="typing-levels">${LEVELS.map(l =>
    `<a class="pinyin-nav-card ${l.colour}" href="${typingRoute({level: l.id, mode, log})}"><h2><span>Level ${l.id}</span> ${l.name}</h2></a>`).join('')}</div>
  </section>`;
}

const typingTrail = ({mode, log}) => `<nav class="pinyin-trail" aria-label="Breadcrumb"><a href="#/hanzi">Hanzi</a><span class="pinyin-trail-sep" aria-hidden="true">/</span><a href="#/hanzi/practice">Practice</a><span class="pinyin-trail-sep" aria-hidden="true">/</span><a href="${typingRoute({mode, log})}">Typing</a></nav>`;

/** The exercises of one level (Levels 1–4). */
export function exercisesPage({level, mode, log}) {
  const {name, colour} = LEVELS.find(l => l.id === level);
  return `<section class="pinyin-page hanzi-page typing-home">
  ${typingTrail({mode, log})}
  <header class="pinyin-heading"><h1>Level ${level} ${name}</h1></header>
  <div class="typing-levels typing-exercises${exercisesFor(level).length === 4 ? ' four' : ''}">${exercisesFor(level).map(e =>
    `<a class="pinyin-nav-card ${colour}" href="${typingRoute({level, set: e.id, mode, log})}"><span class="typing-cover" data-cover="${e.id}">${e.art ? `<img src="${e.art}" alt="">` : ''}</span><h2>${html(e.name)}</h2><p lang="zh-Hans">${e.chinese}</p></a>`).join('')}</div>
  </section>`;
}

/** Shown while the words load, and when they cannot be loaded. */
export function wordsPage({level, set, mode, log}, failed = false) {
  return `<section class="pinyin-page hanzi-page typing-words">
  ${typingTrail({mode, log})}
  <header class="pinyin-heading"><h1>${html(findExercise(level, set).name)}</h1></header>
  ${failed ? `<p role="alert">The words could not load. Check your connection and try again.</p>
  <div class="typing-modes"><button type="button" id="typing-retry">Try again</button><a href="${typingRoute({level, mode, log})}">Exercises</a></div>` : '<p role="status">Loading the words…</p>'}
  </section>`;
}

function keyButton(k) {
  const main = `<span class="typing-key-main">${k.label}</span>`;
  const small = k.top || k.hint ? `<span class="typing-key-small">${k.top || k.hint}</span>` : '';
  return `<button type="button" tabindex="-1" class="typing-key${k.size ? ` ${k.size}` : ''}${/^(Comma|Period|Semicolon|Quote|Backslash|Slash)$/.test(k.code) ? ' mark' : ''}" data-code="${k.code}"${k.shiftLabel ? ` data-label="${k.label}" data-shift-label="${k.shiftLabel}"` : ''}>${small}${main}</button>`;
}

/** Same line and wording as the footers of the other tools. */
export const VERSION = 'v0.1 · Dec 2026';
const CREDIT = `<footer class="typing-credit"><span>App created by Wei Wang</span><span>The Mandarin Room © 2026</span><span>Typing ${VERSION}</span></footer>`;
const STATUS = '<p class="typing-status" id="typing-status" role="status" aria-live="polite"></p>';
/** The iPad types into its text field; the page keyboard types straight into the text, so it needs no field. */
export function practicePage({level, set = null, mode, log}) {
  const {name} = findExercise(level, set) || LEVELS.find(l => l.id === level);
  return `<section class="typing-practice" data-mode="${mode}" data-level="${level}">
  <header class="typing-bar">
    <a class="typing-back" href="${typingRoute({level: set && level, mode, log})}">${set ? 'Exercises' : 'Levels'}</a>
    <h1><b>${html(name)}</b> <span id="typing-count"></span></h1>
    ${log ? '<button type="button" id="typing-log-open">Diagnostics</button>' : ''}
    <dl class="typing-score"><div><dt>Character Points</dt><dd id="typing-points">0</dd></div><div><dt>Word &amp; Phrase Bonus</dt><dd id="typing-bonus">0</dd></div></dl>
    <span class="typing-clock" id="typing-clock" role="timer" aria-label="Time">00:00</span>
  </header>
  <div class="typing-stage">
    <div class="typing-prompt" id="typing-prompt" lang="zh-Hans"${mode === 'native' ? '' : ' role="group" aria-label="Text to type" tabindex="0"'}></div>
    <div class="typing-entry">
      ${mode === 'native' ? '<textarea id="typing-field" class="typing-field" lang="zh-Hans" rows="1" aria-label="Type in Chinese" placeholder="Type in Chinese" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>' : STATUS}
      <button type="button" id="typing-english" aria-pressed="false" aria-label="Show English"><span>Show</span> English</button>
      <button type="button" id="typing-restart">Restart</button>
      <button type="button" id="typing-finish" class="primary" disabled>Finish</button>
    </div>
    ${mode === 'native' ? STATUS : ''}
  </div>
  ${mode === 'interactive' ? `<div class="typing-choices" id="typing-choices" role="group" aria-label="Choices" hidden>
    <span class="typing-buffer" id="typing-buffer" lang="zh-Latn-pinyin"></span>
    <div class="typing-candidates"><button type="button" tabindex="-1" id="typing-prev" aria-label="Previous choices">‹</button><div id="typing-candidates" lang="zh-Hans"></div><button type="button" tabindex="-1" id="typing-more" aria-label="More choices">›</button></div>
  </div>
  <div class="typing-keyboard" id="typing-keyboard" role="group" aria-label="Pinyin keyboard">
    ${ROWS.map(row => `<div class="typing-row">${row.map(keyButton).join('')}</div>`).join('\n    ')}
  </div>` : ''}
  ${CREDIT}
  ${log ? '<div class="typing-log" id="typing-log" role="dialog" aria-label="IME Diagnostics" hidden><h2>IME Diagnostics</h2><p>For testing only. The record stays on this device until you export it. Do not type names.</p><textarea id="typing-log-text" readonly aria-label="Diagnostics record"></textarea><div><button type="button" id="typing-log-export" class="primary">Export JSON</button><button type="button" id="typing-log-copy">Copy</button><button type="button" id="typing-log-clear">Clear</button><button type="button" id="typing-log-close">Close</button></div></div>' : ''}
  </section>`;
}
