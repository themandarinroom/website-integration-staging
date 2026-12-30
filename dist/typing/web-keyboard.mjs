// On-screen Pinyin keyboard: one state machine for physical keys and screen keys. Pure (no DOM).
// The page tells it which key went down or up; it answers with edits to the typing session.
import {ENTRY, toChars} from './session.mjs';
import {MAX_LETTERS} from './candidates.mjs';

export const PAGE_SIZE = 9;

// Chinese punctuation by the character the key gives. Quotes open and close in turn.
export const PUNCTUATION = Object.freeze({'.': '。', ',': '，', '?': '？', '!': '！', '\\': '、', ':': '：', ';': '；', '(': '（', ')': '）', '<': '《', '>': '》'});
const QUOTES = new Set(["'", '"']);

const letters = row => [...row].map(k => ({code: `Key${k}`, key: k.toLowerCase(), label: k}));
const digits = [...'1234567890'].map((k, i) => ({code: `Digit${k}`, key: k, label: k, shift: '!@#$%^&*()'[i]}));
export const ROWS = Object.freeze([
  [...digits, {code: 'Backspace', key: 'Backspace', label: 'Delete', size: 'wide'}],
  [...letters('QWERTYUIOP'), {code: 'Backslash', key: '\\', shift: '|', label: '、', hint: '\\'}],
  [...letters('ASDFGHJKL'), {code: 'Semicolon', key: ';', shift: ':', label: '；', shiftLabel: '：', top: '：'}, {code: 'Quote', key: "'", shift: '"', label: '“ ”', shiftLabel: '“ ”'}, {code: 'Enter', key: 'Enter', label: 'Enter', size: 'wide'}],
  [{code: 'ShiftLeft', key: 'Shift', label: 'Shift', size: 'wide'}, ...letters('ZXCVBNM'), {code: 'Comma', key: ',', shift: '<', label: '，', shiftLabel: '《'}, {code: 'Period', key: '.', shift: '>', label: '。', shiftLabel: '》'}, {code: 'Slash', key: '/', shift: '?', label: '/', shiftLabel: '？', top: '？'}],
  [{code: 'Escape', key: 'Escape', label: 'Esc', size: 'wide'}, {code: 'Space', key: ' ', label: 'Space', size: 'space'}]
]);
digits[0].shiftLabel = '！'; digits[0].top = '！'; digits[8].shiftLabel = '（'; digits[9].shiftLabel = '）';
const BY_CODE = new Map(ROWS.flat().map(k => [k.code, k]));
/** Right Shift and the number pad light the same screen keys. */
export const screenCode = code => code === 'ShiftRight' ? 'ShiftLeft' : code === 'NumpadEnter' ? 'Enter' : code;
export const keyByCode = code => BY_CODE.get(screenCode(code)) || null;

export function createWebKeyboard({session, engine, onChange = () => {}}) {
  let buffer = '';
  let page = 0;
  let caret = 0;           // in the confirmed text, code points
  let stickyShift = false; // screen Shift: applies to the next key
  let guardDelete = false; // a held Delete that used up the pinyin must not run on into confirmed text
  const held = new Map();  // screen code → Set of sources ('key:KeyA', 'pointer:3')
  let list = [];

  const refresh = () => { list = buffer ? engine.candidates(buffer) : []; page = 0; };
  const pages = () => Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const visible = () => list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const isShift = () => stickyShift || held.has('ShiftLeft');

  function insert(text) { session.edit(caret, 0, text, ENTRY.typed); caret += toChars(text).length; }
  // Each chosen candidate is one submission. Pinyin it does not cover stays, ready for the next choice.
  function choose(candidate) { if (!candidate) return false; insert(candidate.text); buffer = buffer.slice(candidate.letters); refresh(); return true; }
  function quote() {
    const before = toChars(session.value()).slice(0, caret);
    return before.filter(c => c === '“').length > before.filter(c => c === '”').length ? '”' : '“';
  }

  function act(key, repeat) {
    if (key === 'Backspace') {
      if (!repeat) guardDelete = false;
      if (buffer) { buffer = buffer.slice(0, -1); guardDelete = !buffer; refresh(); return true; }
      if (guardDelete || !caret) return true;
      session.backspace(caret); caret--; return true;
    }
    if (repeat && !/^Arrow/.test(key)) return true; // holding any other key types it once
    if (key === 'Escape') { if (!buffer) return false; buffer = ''; refresh(); return true; }
    if (/^[a-z]$/i.test(key)) { if (buffer.length < MAX_LETTERS) { buffer += key.toLowerCase(); refresh(); } return true; }
    if (key === "'" && buffer) { if (!buffer.endsWith("'")) { buffer += "'"; refresh(); } return true; } // xi'an
    if (/^[0-9]$/.test(key)) { if (buffer && key !== '0') choose(visible()[key - 1]); return true; }
    if (key === ' ') { if (buffer) choose(visible()[0]); return true; }
    if (key === 'Enter') { if (buffer) choose(visible()[0]); return true; } // no line breaks: the cursor moves on by itself
    if (buffer && (key === 'ArrowDown' || key === 'ArrowRight')) { page = Math.min(pages() - 1, page + 1); return true; }
    if (buffer && (key === 'ArrowUp' || key === 'ArrowLeft')) { page = Math.max(0, page - 1); return true; }
    if (key === 'ArrowLeft') { caret = Math.max(0, caret - 1); return true; }
    if (key === 'ArrowRight') { caret = Math.min(session.snapshot().length, caret + 1); return true; }
    if (PUNCTUATION[key] || QUOTES.has(key)) {
      // Confirm waiting pinyin first, as its own submission. Pinyin that cannot be converted is never thrown away.
      while (buffer) if (!choose(list[0])) return true;
      insert(QUOTES.has(key) ? quote() : PUNCTUATION[key]);
      return true;
    }
    return false;
  }
  function press(code, source) { const id = screenCode(code); if (!held.has(id)) held.set(id, new Set()); held.get(id).add(source); }
  function lift(code, source) { const id = screenCode(code); const set = held.get(id); if (!set) return; set.delete(source); if (!set.size) held.delete(id); }

  return {
    state: () => ({buffer, reading: buffer ? engine.segment(buffer) : '', candidates: visible().map(c => c.text), page, pages: pages(), caret, shift: isShift(), held: new Set(held.keys())}),
    /** The word list has finished loading: look up pinyin typed in the meantime. */
    refresh() { refresh(); onChange(); },
    /** Physical key. Returns true when the page should prevent the browser's own action. */
    keyDown({code, key, repeat = false}) {
      const known = !!keyByCode(code);
      if (known) press(code, `key:${code}`);
      if (key === 'Shift') { onChange(); return false; }
      const handled = act(key, repeat);
      if (handled) stickyShift = false;
      if (known || handled) onChange();
      return handled || (known && key.length === 1);
    },
    keyUp({code}) { lift(code, `key:${code}`); onChange(); },
    /** Screen key: same actions, same highlight. `repeat` is a long press. */
    screenDown(code, pointer = 0, repeat = false) {
      const item = keyByCode(code);
      if (!item) return;
      press(code, `pointer:${pointer}`);
      if (item.key === 'Shift') { if (!repeat) stickyShift = !stickyShift; lift(code, `pointer:${pointer}`); } else {
        const shifted = isShift() && item.shift;
        stickyShift = false;
        act(shifted ? item.shift : item.key, repeat);
      }
      onChange();
    },
    screenUp(code, pointer = 0) { lift(code, `pointer:${pointer}`); onChange(); },
    choose(index) { const ok = choose(visible()[index]); onChange(); return ok; },
    turnPage(step) { page = Math.max(0, Math.min(pages() - 1, page + step)); onChange(); },
    moveCaret(at) { caret = Math.max(0, Math.min(session.snapshot().length, at)); onChange(); },
    /** Window lost focus: no key may stay lit. Unconfirmed pinyin is kept. */
    releaseAll() { held.clear(); stickyShift = false; onChange(); },
    reset() { buffer = ''; caret = session.snapshot().length; held.clear(); stickyShift = false; refresh(); onChange(); }
  };
}
