// Adapter for the device's own Chinese keyboard (iPad Simplified Chinese – Pinyin, and any other system IME).
// It turns text-field events into session edits. It has no DOM access: the page passes in plain event details.
//
// One submission = one compositionend, or one input event that inserts text outside a composition.
// The boundary is taken from the text the browser reports (event.data) and checked against the field. If the two do
// not agree, the characters still count but the bonus is not awarded: boundaries are never guessed.
import {ENTRY, toChars} from './session.mjs';

const TYPED = new Set(['insertText', 'insertCompositionText', 'insertFromComposition']);
// Typed by the student, but the browser is replacing text by itself, so the submission is not certain.
const UNCLEAR = new Set(['insertReplacementText']);
const LINE_BREAK = new Set(['insertLineBreak', 'insertParagraph']);
const BLOCKED_BEFORE = new Set(['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop', 'insertFromYank', 'insertTranspose', 'insertLink']);
const HISTORY = new Set(['historyUndo', 'historyRedo']);
const HISTORY_LIMIT = 200;

const same = (a, b) => a.length === b.length && a.every((ch, i) => ch === b[i]);

/** Smallest edit from `before` to `after`; the caret settles ties between repeated characters. */
export function diffEdit(before, after, caret = after.length) {
  let suffix = 0;
  const suffixLimit = Math.min(before.length, after.length, Math.max(0, after.length - caret));
  while (suffix < suffixLimit && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  let prefix = 0;
  const prefixLimit = Math.min(before.length, after.length) - suffix;
  while (prefix < prefixLimit && before[prefix] === after[prefix]) prefix++;
  // Without a usable caret the text after the edit may still be unchanged.
  while (suffix < Math.min(before.length, after.length) - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  return {start: prefix, remove: before.length - prefix - suffix, text: after.slice(prefix, after.length - suffix).join('')};
}

/** The edit that put exactly `data` just before the caret, or null when the field does not confirm it. */
export function reportedEdit(before, after, caret, data) {
  const inserted = toChars(data);
  const start = caret - inserted.length;
  if (!inserted.length || start < 0 || !same(after.slice(start, caret), inserted)) return null;
  const tail = after.slice(caret);
  const remove = before.length - tail.length - start;
  if (remove < 0 || !same(before.slice(0, start), after.slice(0, start)) || !same(before.slice(before.length - tail.length), tail)) return null;
  return {start, remove, text: data};
}

export function createNativeInput(session, {onChange = () => {}, onBlocked = () => {}, log = () => {}} = {}) {
  let composing = false;
  let history = new Map();
  const remember = () => {
    history.delete(session.value()); history.set(session.value(), session.save());
    if (history.size > HISTORY_LIMIT) history.delete(history.keys().next().value);
  };
  remember();

  // field = {value, caret}: the text field after the event; caret in UTF-16 units, as selectionStart reports it.
  function settle(field, data, entry) {
    const before = toChars(session.value()), after = toChars(field.value);
    const caret = toChars(field.value.slice(0, field.caret ?? field.value.length)).length;
    const reported = entry === ENTRY.typed && data ? reportedEdit(before, after, caret, data) : null;
    if (same(before, after) && !(reported && reported.remove)) return; // repeated or empty event
    const edit = reported || diffEdit(before, after, caret);
    // One character has no inner boundary, so it needs no confirmation; removals have no submission at all.
    const certain = reported || toChars(edit.text).length <= 1;
    session.edit(edit.start, edit.remove, edit.text, entry === ENTRY.typed && !certain ? ENTRY.unclear : entry);
    log('commit', {text: edit.text, start: edit.start, remove: edit.remove, entry: entry === ENTRY.typed && !certain ? ENTRY.unclear : entry});
    remember();
    onChange();
  }

  return {
    get composing() { return composing; },
    compositionStart() { composing = true; onChange(); },
    compositionEnd(data, field) {
      const wasComposing = composing;
      composing = false;
      // A second compositionend for the same text must not count again.
      if (!wasComposing && field.value === session.value()) return;
      settle(field, data, ENTRY.typed);
      onChange();
    },
    /** Returns false when the browser should cancel the event. */
    beforeInput(inputType) {
      if (!BLOCKED_BEFORE.has(inputType)) return true;
      onBlocked(inputType);
      return false;
    },
    input({inputType = '', data = null, isComposing = false}, field) {
      // While pinyin is unconfirmed nothing is judged or scored.
      if (composing || isComposing) return;
      if (field.value === session.value()) return;
      if (HISTORY.has(inputType) && history.has(field.value)) {
        session.restore(history.get(field.value)); log('restore', {text: field.value}); onChange(); return;
      }
      if (inputType.startsWith('delete') || LINE_BREAK.has(inputType)) return settle(field, null, ENTRY.typed);
      if (TYPED.has(inputType)) return settle(field, data, ENTRY.typed);
      settle(field, null, UNCLEAR.has(inputType) ? ENTRY.unclear : ENTRY.blocked);
    },
    reset() { composing = false; history = new Map(); remember(); }
  };
}
