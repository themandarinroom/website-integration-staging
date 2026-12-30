// Turns published teaching content into typing lessons. Pure: no network, no page. exercises.mjs decides which content
// goes together. Input engine, candidate engine and scoring do not import this file; they only
// receive a finished lesson, so a new content source never changes how typing works.
import {lesson, validateLesson} from './lessons.mjs';

const HAN = /\p{Script=Han}/u;
const SENTENCE_END = /[。？！]$/u;
const MARKS = /^[\p{Script=Han}，。？！、；：“”‘’（）《》…]+$/u;
const hanCount = text => Array.from(text).filter(c => HAN.test(c)).length;

/** 'Lǜ sè' → 'lü se': tones off, ü kept, one space between syllables. */
export function plainPinyin(pinyin) {
  return String(pinyin || '').toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC')
    .replace(/u:|v/g, 'ü').replace(/[^a-zü]+/g, ' ').trim();
}

/** Lesson, or the reason this content cannot be typed as it is. Nothing is corrected or guessed. */
function build(level, text, pinyin, source, units = []) {
  if (!text) return {source, text, problem: 'no Chinese text'};
  if (!MARKS.test(text)) return {source, text, problem: 'contains letters, digits, spaces or English punctuation'};
  const plain = text.replace(/[。？！]$/u, '');
  const made = lesson(level, text, plainPinyin(pinyin), units, level >= 4 ? [[0, plain]] : [], source);
  const problems = validateLesson(made);
  return problems.length ? {source, text, problem: problems[0]} : {source, text, lesson: made};
}

/** Vocabulary Library item. One character → Level 1, a word or phrase → Level 2 (the item itself earns the bonus),
 *  text with a sentence mark → Level 4 (no units: those need review). */
export function fromVocabularyItem(item, setId) {
  const text = String(item.chinese || '').trim(), source = `vocabulary:${setId}/${item.id}`;
  if (SENTENCE_END.test(text)) return build(4, text, item.pinyin, source);
  return hanCount(text) === 1 ? build(1, text, item.pinyin, source) : build(2, text, item.pinyin, source, [[0, text]]);
}

const read = (item, setId) => [String(item.chinese || '').trim(), item.pinyin, `vocabulary:${setId}/${item.id}`];

/** Any item of a word exercise → Level 2. A single character is typed too, but one character never earns the bonus. */
export function fromWord(item, setId) {
  const [text, pinyin, source] = read(item, setId);
  return build(2, text, pinyin, source, hanCount(text) > 1 ? [[0, text]] : []);
}

/** An item the owner chose as a phrase → Level 3. The words before the final mark are the bonus unit, with any
 *  smaller ones a person chose. */
export function fromPhrase(item, setId, units = {}) {
  const [text, pinyin, source] = read(item, setId);
  return build(3, text, pinyin, source, [[0, text.replace(SENTENCE_END, '')], ...(units[text] || []).map(word => [text.indexOf(word), word])]);
}

/** A full sentence → Level 4, with the bonus words a person chose for it. `mark` closes a sentence published without a final
 *  mark, for typing only. Items that are not sentences come back as words and are left out by Level 4. */
export function fromSentence(item, setId, {mark = '', units = {}} = {}) {
  let [text, pinyin, source] = read(item, setId);
  if (!SENTENCE_END.test(text)) { if (!mark) return fromWord(item, setId); text += mark; }
  return build(4, text, pinyin, source, (units[text] || []).map(word => [text.indexOf(word), word]));
}

/** One line of an approved short text, with its approved bonus words → Level 5. */
export const fromLine = (text, pinyin, units, source) => build(5, text, pinyin, source, units.map(word => [text.indexOf(word), word]));

/** One character from a fixed list → Level 1. */
export const fromCharacter = (character, pinyin, source) => build(1, character, pinyin, source);

/** One Speaking Practice line ({words: [{hanzi, pinyin}]}) → Level 4. Its word boxes are not treated as bonus units. */
export function fromSpeakingLine(line, practiceId, lineId) {
  const words = Array.isArray(line?.words) ? line.words : [];
  return build(4, words.map(w => String(w.hanzi || '').trim()).join(''), words.map(w => w.pinyin || '').join(' '), `speaking:${practiceId}/${lineId}`);
}

/** Reviewed bonus units for one text: [[position, words], …] chosen by a person. */
export function withReviewedUnits(result, units) {
  if (!result.lesson) return result;
  const {level, text, pinyin} = result.lesson;
  return build(level, text, pinyin.filter(Boolean).join(' '), result.source, units);
}

/** Lessons by level (the same text is kept once) and everything that was left out, with the reason. */
export function collect(results) {
  const levels = {1: [], 2: [], 3: [], 4: [], 5: []}, skipped = [], seen = new Set();
  for (const r of results) {
    if (!r.lesson) { skipped.push(r); continue; }
    const key = `${r.lesson.level}|${r.text}`;
    if (seen.has(key)) { skipped.push({...r, problem: 'same text already included'}); continue; }
    seen.add(key); levels[r.lesson.level].push(r.lesson);
  }
  return {levels, skipped};
}
