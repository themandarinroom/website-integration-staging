// Typing session: what has been typed, where each submission starts and ends, and what it is worth.
// Pure and platform-independent. Both keyboards and all five levels use it; it knows nothing about candidates.
//
// The typed text is a list of characters, each remembering the submission it came from. Points and bonus are always
// computed from the current text, never added up, so deleting, retyping or repeated events cannot farm points.

export const toChars = text => Array.from(text ?? '');
export const isHan = ch => /\p{Script=Han}/u.test(ch);
const isSpace = ch => /\s/u.test(ch);
const isPunctuation = ch => /[\p{P}\p{S}]/u.test(ch);

// How a submission was entered.
//   typed:   its boundary is known → character points and, for an approved unit, the bonus
//   unclear: typed, but the boundary could not be observed → character points only
//   blocked: not typed (paste, drop, unknown source) → no points
export const ENTRY = Object.freeze({typed: 'typed', unclear: 'unclear', blocked: 'blocked'});

// Punctuation earns no points (carried over from Phase A). Change it here.
export const DEFAULT_RULES = Object.freeze({pointsPerHan: 1, pointsPerPunctuation: 0, bonusPerUnit: 1});

export function createSession(lesson, rules = DEFAULT_RULES) {
  // Line breaks and spaces are layout: they are never required, wrong or worth points. `at` maps back to lesson.text.
  const target = [];
  toChars(lesson.text).forEach((ch, at) => { if (!isSpace(ch)) target.push({ch, at}); });
  const targetIndex = new Map(target.map((t, i) => [t.at, i]));
  const sentences = new Set((lesson.sentences || []).map(s => `${targetIndex.get(s.start)}|${s.text}`));
  // A complete sentence is never a bonus unit, whatever the lesson data says.
  const units = new Set((lesson.units || []).map(u => `${targetIndex.get(u.start)}|${u.text}`).filter(key => !sentences.has(key)));

  let typed = [];           // [{ch, commit, order}]
  let commits = new Map();  // commit id → {entry, size}
  let nextCommit = 1;

  const value = () => typed.map(t => t.ch).join('');

  function snapshot() {
    const visible = typed.filter(t => !isSpace(t.ch));
    let progress = 0;
    while (progress < target.length && progress < visible.length && visible[progress].ch === target[progress].ch) progress++;

    let points = 0;
    for (let i = 0; i < progress; i++) {
      if (commits.get(visible[i].commit).entry === ENTRY.blocked) continue;
      points += isHan(visible[i].ch) ? rules.pointsPerHan : rules.pointsPerPunctuation;
    }

    // Every submission still in the text, with the one reason it does or does not earn the bonus.
    const submissions = [], bonusUnits = [];
    for (let i = 0; i < visible.length;) {
      const {commit} = visible[i];
      let end = i;
      while (end < visible.length && visible[end].commit === commit) end++;
      const {entry, size} = commits.get(commit);
      const run = visible.slice(i, end);
      // Whole submission still present, in order and in one piece?
      const intact = run.length === size && run.every((t, n) => t.order === n);
      // Some input methods submit "word + punctuation" together; the unit is the text before that punctuation.
      let last = run.length;
      while (last > 0 && isPunctuation(run[last - 1].ch)) last--;
      const text = run.slice(0, last).map(t => t.ch).join(''), key = `${i}|${text}`;
      const reason = entry === ENTRY.blocked ? 'blocked' : last === 0 ? 'no-hanzi' : i + last > progress ? 'after-mistake' : !intact ? 'changed'
        : last === 1 ? 'single-character' : entry !== ENTRY.typed ? 'unclear' : units.has(key) ? 'awarded' : sentences.has(key) ? 'complete-sentence' : 'not-approved';
      const start = target[i]?.at ?? null;
      submissions.push({start, text: run.map(t => t.ch).join(''), reason});
      if (reason === 'awarded') bonusUnits.push({start, text});
      i = end;
    }

    const done = target.slice(0, progress).map(t => t.at);
    return {
      value: value(), length: typed.length, progress, total: target.length, done, next: target[progress]?.at ?? null,
      points, bonus: bonusUnits.length * rules.bonusPerUnit, bonusUnits, submissions,
      wrong: visible.length > progress ? visible[progress].ch : '',
      expected: target[progress]?.ch ?? '',
      complete: progress === target.length && visible.length === target.length
    };
  }

  return {
    snapshot,
    value,
    /** Replace `remove` characters at `start` with one submission of `text`. Positions count code points. */
    edit(start, remove, text = '', entry = ENTRY.typed) {
      const chars = toChars(text);
      const from = Math.max(0, Math.min(start, typed.length));
      const id = nextCommit++;
      let order = 0;
      const added = chars.map(ch => ({ch, commit: id, order: isSpace(ch) ? -1 : order++}));
      if (added.length) commits.set(id, {entry, size: order});
      typed = [...typed.slice(0, from), ...added, ...typed.slice(from + Math.max(0, remove))];
      return snapshot();
    },
    append(text, entry = ENTRY.typed) { return this.edit(typed.length, 0, text, entry); },
    backspace(caret = typed.length) { return caret > 0 ? this.edit(caret - 1, 1) : snapshot(); },
    reset() { typed = []; commits = new Map(); return snapshot(); },
    // Used for Undo/Redo: a remembered state comes back with its original submissions.
    save: () => ({typed, commits: new Map(commits)}),
    restore(state) { typed = state.typed; commits = new Map([...commits, ...state.commits]); return snapshot(); }
  };
}
