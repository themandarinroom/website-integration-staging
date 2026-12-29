// Typing Practice pages: pure HTML renderers (no DOM, no network). Behaviour is in typing-app.mjs.
import {LEVELS} from './lessons.mjs';
import {ROWS} from './web-keyboard.mjs';

export const TYPING_ROUTE = '#/hanzi/practice/typing';
export const MODES = Object.freeze({native: 'Native Chinese Keyboard', interactive: 'Interactive Pinyin Keyboard'});

/** Recommended keyboard: tablets and phones use their own, computers use the one on the page. Only a default. */
export function recommendedMode({userAgent = '', platform = '', maxTouchPoints = 0} = {}) {
  if (/CrOS/.test(userAgent)) return 'interactive';
  const iPad = /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  return iPad || /Android/.test(userAgent) ? 'native' : 'interactive';
}

/** The choices live in the address (no browser storage): ?level=4&keyboard=native */
export function readTypingParams(params, device, allowLog = false) {
  const level = Number(params.get('level'));
  const keyboard = params.get('keyboard');
  return {level: LEVELS.some(l => l.id === level) ? level : null, mode: MODES[keyboard] ? keyboard : recommendedMode(device), log: allowLog && params.get('log') === '1'};
}
export function typingRoute({level = null, mode = null, log = false} = {}) {
  const query = [level && `level=${level}`, mode && `keyboard=${mode}`, log && 'log=1'].filter(Boolean).join('&');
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
    `<a class="pinyin-nav-card ${l.colour}" href="${typingRoute({level: l.id, mode, log})}"><span class="typing-sample" lang="zh-Hans">${l.sample}</span><h2>${l.id}. ${l.name}</h2><p>${l.description}</p></a>`).join('')}</div>
  </section>`;
}

function keyButton(k) {
  const main = `<span class="typing-key-main">${k.label}</span>`;
  const small = k.top || k.hint ? `<span class="typing-key-small">${k.top || k.hint}</span>` : '';
  return `<button type="button" tabindex="-1" class="typing-key${k.size ? ` ${k.size}` : ''}${/^(Comma|Period|Semicolon|Quote|Backslash|Slash)$/.test(k.code) ? ' mark' : ''}" data-code="${k.code}"${k.shiftLabel ? ` data-label="${k.label}" data-shift-label="${k.shiftLabel}"` : ''}>${small}${main}</button>`;
}

export function practicePage({level, mode, log}) {
  const {name} = LEVELS.find(l => l.id === level);
  return `<section class="typing-practice" data-mode="${mode}" data-level="${level}">
  <header class="typing-bar">
    <a class="typing-back" href="${typingRoute({mode, log})}">Levels</a>
    <h1>${name} <span id="typing-count"></span></h1>
    ${log ? '<button type="button" id="typing-log-open">Diagnostics</button>' : ''}
    <dl class="typing-score"><div><dt>Character Points</dt><dd id="typing-points">0</dd></div><div><dt>Word &amp; Phrase Bonus</dt><dd id="typing-bonus">0</dd></div></dl>
  </header>
  <div class="typing-stage">
    <div class="typing-prompt" id="typing-prompt" lang="zh-Hans"></div>
    <div class="typing-entry">
      ${mode === 'native'
    ? '<textarea id="typing-field" class="typing-field" lang="zh-Hans" rows="1" aria-label="Type in Chinese" placeholder="Type in Chinese" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>'
    : '<div id="typing-field" class="typing-field" lang="zh-Hans" role="textbox" aria-multiline="true" aria-label="Type in Chinese" tabindex="0"></div>'}
      <button type="button" id="typing-restart">Restart</button>
      <button type="button" id="typing-next" class="primary" disabled>Next</button>
    </div>
    <p class="typing-status" id="typing-status" role="status" aria-live="polite"></p>
  </div>
  ${mode === 'interactive' ? `<div class="typing-keyboard" id="typing-keyboard" role="group" aria-label="Pinyin keyboard">
    <div class="typing-candidates"><button type="button" tabindex="-1" id="typing-prev" aria-label="Previous choices">‹</button><div id="typing-candidates" lang="zh-Hans"></div><button type="button" tabindex="-1" id="typing-more" aria-label="More choices">›</button></div>
    ${ROWS.map(row => `<div class="typing-row">${row.map(keyButton).join('')}</div>`).join('\n    ')}
  </div>` : ''}
  ${log ? '<div class="typing-log" id="typing-log" role="dialog" aria-label="IME Diagnostics" hidden><h2>IME Diagnostics</h2><p>For testing only. The record stays on this device until you export it. Do not type names.</p><textarea id="typing-log-text" readonly aria-label="Diagnostics record"></textarea><div><button type="button" id="typing-log-export" class="primary">Export JSON</button><button type="button" id="typing-log-copy">Copy</button><button type="button" id="typing-log-clear">Clear</button><button type="button" id="typing-log-close">Close</button></div></div>' : ''}
  </section>`;
}
