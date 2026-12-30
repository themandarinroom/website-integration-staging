// Chinese Typing Phase B: scoring session, native-keyboard adapter, candidate engine, on-screen keyboard, lessons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createSession, ENTRY} from '../dist/typing/session.mjs';
import {createNativeInput, diffEdit, reportedEdit} from '../dist/typing/native-input.mjs';
import {parseLexicon, createCandidateEngine} from '../dist/typing/candidates.mjs';
import {createWebKeyboard, ROWS, PUNCTUATION} from '../dist/typing/web-keyboard.mjs';
import {LEVELS, LESSONS, joinLessons, lesson as makeLesson, validateLesson} from '../dist/typing/lessons.mjs';
import {createDiagnostics, diagnosticsAllowed, scoreChange, REASONS} from '../dist/typing/diagnostics.mjs';
import {plainPinyin, fromVocabularyItem, fromSpeakingLine, withReviewedUnits, collect} from '../dist/typing/content.mjs';
import {EXERCISES, buildExercise, coverOf, exercisesFor, findExercise} from '../dist/typing/exercises.mjs';
import {createTimer, formatTime, saveTime} from '../dist/typing/timer.mjs';
import lexiconText from '../dist/typing/lexicon-data.mjs';
import {fieldAtCursor, recommendedMode, readTypingParams, typingRoute, levelsPage, practicePage, exercisesPage, wordsPage} from '../dist/typing/typing-view.mjs';
import {parseRoute} from '../dist/routing.mjs';

const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
// The published sets on 30 Dec 2026 (text and pinyin only). The page always reads the current ones.
const SETS = JSON.parse(read('tests/fixtures/typing-sets.json'));
const ALL = [...EXERCISES.flatMap(e => buildExercise(e, SETS).lessons)];
const lexicon = parseLexicon(lexiconText);
const engine = createCandidateEngine(lexicon);
const SENTENCE = LESSONS[0]; // 我喜欢打篮球。
const score = s => { const {points, bonus} = s.snapshot(); return [points, bonus]; };
function type(parts, lesson = SENTENCE) { const s = createSession(lesson); parts.forEach(p => s.append(p)); return s; }

// ---- Session and scoring -------------------------------------------------------------------------------------------
test('owner scoring table: 我喜欢打篮球。 by submission', () => {
  for (const [input, points, bonus] of [
    ['我/喜/欢/打/篮/球', 6, 0], ['我/喜欢/打/篮球', 6, 2], ['我喜欢/打篮球', 6, 2],
    ['我/喜欢打/篮球', 6, 1], ['我喜欢打/篮球', 6, 1], ['我喜欢打篮球', 6, 0], ['我/喜欢打篮/球', 6, 0]
  ]) assert.deepEqual(score(type(input.split('/'))), [points, bonus], input);
});
test('a complete sentence never earns the bonus, with or without its punctuation, even if the data lists it as a unit', () => {
  assert.deepEqual(score(type(['我喜欢打篮球。'])), [6, 0]);
  const bad = {...SENTENCE, units: [...SENTENCE.units, {start: 0, text: '我喜欢打篮球'}]};
  assert.deepEqual(score(type(['我喜欢打篮球'], bad)), [6, 0]);
});
test('one submission earns at most one bonus, although units overlap', () => {
  assert.equal(type(['我喜欢']).snapshot().bonus, 1); // contains 喜欢 as well
  assert.equal(type(['我', '喜欢']).snapshot().bonus, 1);
});
test('punctuation: exact Chinese marks only, needed to finish, worth no points', () => {
  const s = type(['我喜欢打篮球']);
  assert.equal(s.snapshot().complete, false);
  s.append('.'); assert.equal(s.snapshot().complete, false); assert.equal(s.snapshot().done.includes(6), false);
  s.backspace(); s.append('。');
  assert.deepEqual([s.snapshot().complete, s.snapshot().points, s.snapshot().done.includes(6)], [true, 6, true]);
  assert.equal(type(['你好', ',谢谢'], LESSONS[2]).snapshot().points, 2);
});
test('a unit submitted together with its following punctuation still earns its bonus', () => {
  assert.deepEqual(score(type(['你好，', '谢谢！'], LESSONS[2])), [4, 2]);
});
test('wrong text: no points, no deduction, nothing after it counts until it is fixed; then intact submissions count', () => {
  const s = type(['我', '喜换', '打篮球']);
  assert.deepEqual(score(s), [2, 0]);
  s.edit(2, 1, '欢');
  assert.deepEqual(score(s), [6, 1]); // 打篮球 was one submission; 喜 + 欢 were not
});
test('deleting takes back points and the broken bonus; retyping gives no more than the text is worth', () => {
  const s = type(['我喜欢']);
  assert.deepEqual(score(s), [3, 1]);
  s.backspace(); assert.deepEqual(score(s), [2, 0]);
  for (let i = 0; i < 20; i++) { s.append('欢'); assert.deepEqual(score(s), [3, 0]); s.backspace(); }
  s.reset(); assert.deepEqual(score(s), [0, 0]);
});
test('inserting inside a submission breaks its bonus; removing the insertion restores it', () => {
  const s = type(['我喜欢']);
  s.edit(2, 0, '大'); assert.deepEqual(score(s), [2, 0]);
  s.edit(2, 1); assert.deepEqual(score(s), [3, 1]);
});
test('blocked entry earns nothing; unclear entry earns points but no bonus', () => {
  const s = createSession(SENTENCE);
  s.append('我喜欢', ENTRY.blocked); assert.deepEqual(score(s), [0, 0]); assert.equal(s.snapshot().progress, 3);
  s.reset(); s.append('我喜欢', ENTRY.unclear); assert.deepEqual(score(s), [3, 0]);
});
test('line breaks and spaces are layout: optional, never wrong, worth nothing', () => {
  const lesson = makeLesson(5, '大家好！\n我叫安娜。', 'da jia hao wo jiao an na', [[0, '大家'], [5, '我叫'], [7, '安娜']], [[0, '大家好'], [5, '我叫安娜']]);
  const without = type(['大家好', '！', '我叫', '安娜', '。'], lesson).snapshot();
  const withBreak = type(['大家好', '！', '\n', '我叫', ' ', '安娜', '。'], lesson).snapshot();
  assert.deepEqual([withBreak.points, withBreak.bonus, withBreak.progress], [without.points, without.bonus, without.progress]);
  assert.deepEqual([without.points, without.bonus], [7, 2]);
});

// ---- Native keyboard adapter: a fake text field that behaves like a browser ---------------------------------------
function nativeField(lesson = SENTENCE) {
  const session = createSession(lesson), blocked = [], input = createNativeInput(session, {onBlocked: t => blocked.push(t)});
  const field = {value: '', caret: 0}, state = () => ({...field});
  const put = (text, from = field.caret, to = from) => { field.value = field.value.slice(0, from) + text + field.value.slice(to); field.caret = from + text.length; };
  return {
    session, input, field, blocked, state,
    // pinyin letters appear in the field while composing, then `text` replaces them
    compose(letters, text, {from = field.caret, to = from, after = null} = {}) {
      input.compositionStart(); let end = to;
      for (let i = 1; i <= letters.length; i++) { put(letters.slice(0, i), from, end); end = field.caret; input.input({inputType: 'insertCompositionText', data: letters.slice(0, i), isComposing: true}, state()); }
      const during = score(session);
      put(text, from, end);
      input.input({inputType: 'insertFromComposition', data: text, isComposing: true}, state());
      input.compositionEnd(text, state());
      if (after) after();
      return during;
    },
    insert(text, inputType = 'insertText') { if (!input.beforeInput(inputType)) return; put(text); input.input({inputType, data: text}, state()); },
    remove(from, to) { put('', from, to); input.input({inputType: 'deleteContentBackward'}, state()); }
  };
}
test('IME: nothing is judged while pinyin is unconfirmed; compositionend is one submission', () => {
  const f = nativeField();
  assert.deepEqual(f.compose('woxihuan', '我喜欢'), [0, 0]);
  assert.deepEqual(score(f.session), [3, 1]);
  assert.deepEqual(f.compose('da', '打'), [3, 1]);
  f.compose('lanqiu', '篮球'); f.insert('。');
  assert.deepEqual([...score(f.session), f.session.snapshot().complete], [6, 2, true]);
});
test('IME: input after compositionend and repeated compositionend events do not count twice', () => {
  const f = nativeField();
  f.compose('woxihuan', '我喜欢', {after: () => {
    f.input.input({inputType: 'insertFromComposition', data: '我喜欢'}, f.state());
    f.input.input({inputType: 'insertText', data: '我喜欢'}, f.state());
    f.input.compositionEnd('我喜欢', f.state());
  }});
  assert.deepEqual(score(f.session), [3, 1]); assert.equal(f.session.value(), '我喜欢');
});
test('IME: the final text may arrive only after compositionend', () => {
  const f = nativeField();
  f.input.compositionStart(); f.field.value = 'woxihuan'; f.field.caret = 8;
  f.input.compositionEnd('我喜欢', f.state());
  f.field.value = '我喜欢'; f.field.caret = 3;
  f.input.input({inputType: 'insertFromComposition', data: '我喜欢'}, f.state());
  assert.deepEqual(score(f.session), [3, 1]);
});
test('IME: a cancelled composition changes nothing; a predicted word after a commit is its own submission', () => {
  const f = nativeField();
  f.compose('wo', '我'); f.compose('xi', '');
  assert.deepEqual(score(f.session), [1, 0]);
  f.insert('喜欢'); assert.deepEqual(score(f.session), [3, 1]);
});
test('IME: boundary not confirmed by the field → points without bonus, never a guess', () => {
  const f = nativeField();
  f.field.value = '我喜欢'; f.field.caret = 3;
  f.input.input({inputType: 'insertText', data: null}, f.state());
  assert.deepEqual(score(f.session), [3, 0]);
  const g = nativeField(); g.insert('我喜欢', 'insertReplacementText'); assert.deepEqual(score(g.session), [3, 0]);
});
test('IME: editing in the middle keeps the submissions around it', () => {
  const f = nativeField();
  f.compose('woxihuan', '我喜欢'); f.compose('de', '大'); f.compose('lanqiu', '篮球');
  assert.deepEqual(score(f.session), [3, 1]);
  f.remove(3, 4); f.compose('da', '打', {from: 3});
  assert.deepEqual(score(f.session), [6, 2]);
  f.compose('xihuan', '喜欢', {from: 1, to: 3}); // select 喜欢 and type the same word again
  assert.deepEqual([f.session.value(), ...score(f.session)], ['我喜欢打篮球', 6, 2]);
});
test('paste, drop and unknown sources: cancelled where possible, and worth nothing if text still arrives', () => {
  const f = nativeField();
  for (const t of ['insertFromPaste', 'insertFromDrop', 'insertFromYank']) assert.equal(f.input.beforeInput(t), false);
  assert.equal(f.blocked.length, 3);
  for (const inputType of ['insertFromPaste', 'insertFromDrop', '', 'somethingNew']) {
    const g = nativeField(); g.field.value = '我喜欢打篮球'; g.field.caret = 6;
    g.input.input({inputType, data: '我喜欢打篮球'}, g.state());
    assert.deepEqual(score(g.session), [0, 0], inputType || '(empty)');
  }
});
test('undo and redo bring back the original submissions, not extra points', () => {
  const f = nativeField();
  f.compose('woxihuan', '我喜欢'); f.remove(2, 3); assert.deepEqual(score(f.session), [2, 0]);
  f.field.value = '我喜欢'; f.field.caret = 3; f.input.input({inputType: 'historyUndo'}, f.state());
  assert.deepEqual(score(f.session), [3, 1]);
});
test('edit detection: repeated characters are placed by the caret', () => {
  const c = s => Array.from(s);
  assert.deepEqual(diffEdit(c('妈'), c('妈妈'), 1), {start: 0, remove: 0, text: '妈'});
  assert.deepEqual(diffEdit(c('妈'), c('妈妈'), 2), {start: 1, remove: 0, text: '妈'});
  assert.deepEqual(reportedEdit(c('我'), c('我喜欢'), 3, '我喜欢'), {start: 0, remove: 1, text: '我喜欢'});
  assert.equal(reportedEdit(c('我'), c('我喜欢'), 3, '打球'), null);
});

// ---- Candidates ------------------------------------------------------------------------------------------------------
const texts = letters => engine.candidates(letters).map(c => c.text);
test('candidates: characters, words, phrases, sentences, unfinished syllables, ü as v, syllable mark', () => {
  assert(texts('shi').slice(0, 9).includes('是') && texts('shi').includes('十'));
  assert(texts('ta').slice(0, 3).join('') === '他她它');
  assert.equal(texts('xihuan')[0], '喜欢');
  assert(texts('woxihuan').includes('我喜欢'));
  assert(texts('xihuanda').includes('喜欢打')); // not a bonus unit, still available
  assert(texts('woxihuandalanqiu').includes('我喜欢打篮球'));
  assert(texts('xih').includes('喜欢'));
  assert.equal(texts('nv')[0], '女'); assert.equal(texts('nü')[0], '女'); assert.equal(texts('lvse')[0], '绿色');
  assert.equal(texts("xi'an")[0], '西安'); assert(texts('xian').includes('西安') && texts('xian').includes('先'));
  assert.deepEqual(texts('xqz'), []);
  assert.equal(engine.segment('woxihuandalanqiu'), 'wo xi huan da lan qiu'); assert.equal(engine.segment('lvse'), 'lü se');
});
test('candidates are independent of the exercise and of scoring', () => {
  const source = read('dist/typing/candidates.mjs');
  assert(!/import|lesson|bonus unit.*=|snapshot/.test(source.replace(/\/\/.*$/gm, '')));
  assert.equal(engine.candidates.length, 1); // letters only
  assert(!/candidates|lexicon/.test(read('dist/typing/session.mjs').replace(/\/\/.*$/gm, '')));
  assert.notEqual(texts('da')[0], '打'); // the answer 打 is not promoted
});
test('every exercise can be typed: each character, and each bonus unit as one submission', () => {
  for (const l of ALL) {
    const letters = (start, n) => l.pinyin.slice(start, start + n).join('').replace(/ü/g, 'v');
    Array.from(l.text).forEach((c, i) => { if (l.pinyin[i]) assert(texts(letters(i, 1)).includes(c), `${c} ${l.pinyin[i]}`); });
    for (const u of l.units) {
      const offered = texts(letters(u.start, Array.from(u.text).length)).slice(0, 18).includes(u.text);
      // Known limit of the word list: on the page keyboard these take 借 + 一支铅笔 and 合上 + 书, also 1 bonus each.
      assert.equal(offered, !['借一支铅笔', '合上书'].includes(u.text), u.text);
    }
  }
});
test('every character of every listed word can also be typed by itself', () => {
  const missing = [];
  for (const [key, list] of lexicon.words) for (const [word] of list) Array.from(word).forEach((c, i) => {
    if (!(lexicon.words.get(key.split(' ')[i]) || []).some(([w]) => w === c)) missing.push(`${c} (${word})`);
  });
  assert.deepEqual(missing, []);
});
test('word list: suitable for primary students, common classroom words present, small enough', () => {
  const all = [...lexicon.words.values()].flat().map(([w]) => w);
  const deny = read('scripts/typing-lexicon/denylist.txt').split('\n').filter(l => l && !l.startsWith('#'));
  assert.deepEqual(all.filter(w => deny.some(d => w.includes(d))), []);
  for (const w of ['袋鼠', '考拉', '悉尼', '墨尔本', '铅笔', '书包', '冰淇淋', '爷爷', '奶奶', '星期一']) assert(all.includes(w), w);
  assert(fs.statSync(new URL('../dist/typing/lexicon-data.mjs', import.meta.url)).size < 400 * 1024);
  assert.match(read('dist/typing/LICENSE-lexicon.txt'), /Android Open Source Project[\s\S]*Apache License/);
});

// ---- On-screen keyboard --------------------------------------------------------------------------------------------
function board(lesson = SENTENCE) {
  const session = createSession(lesson), k = createWebKeyboard({session, engine});
  const code = key => /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : {' ': 'Space', '.': 'Period', ',': 'Comma', '?': 'Slash', '!': 'Digit1', '\\': 'Backslash', ':': 'Semicolon', ';': 'Semicolon', '"': 'Quote', "'": 'Quote'}[key] || key;
  const tap = key => { k.keyDown({code: code(key), key}); k.keyUp({code: code(key)}); };
  return {session, k, tap, keys: text => { for (const c of text) tap(c); }, screen: c => { k.screenDown(c, 1); k.screenUp(c, 1); },
    pick(text) { for (let i = 0; i < 20; i++) { const at = k.state().candidates.indexOf(text); if (at >= 0) return tap(String(at + 1)); k.turnPage(1); } assert.fail(`no candidate ${text}`); }};
}
test('physical keys: typing, number keys, Space = first, Escape, Backspace, Enter', () => {
  const b = board();
  b.keys('woxihuan'); assert.equal(b.k.state().reading, 'wo xi huan'); assert.deepEqual(score(b.session), [0, 0]);
  b.tap(' '); assert.deepEqual([b.session.value(), ...score(b.session)], ['我喜欢', 3, 1]);
  b.keys('da'); b.tap('Backspace'); assert.equal(b.k.state().buffer, 'd'); b.tap('Escape'); assert.equal(b.k.state().buffer, '');
  b.keys('da'); b.pick('打'); assert.equal(b.session.value(), '我喜欢打');
  b.keys('lanqiu'); b.tap('Enter'); assert.deepEqual(score(b.session), [6, 2]);
  b.tap('Backspace'); assert.deepEqual([b.session.value(), ...score(b.session)], ['我喜欢打篮', 5, 1]);
  b.tap('Enter'); assert.equal(b.session.value(), '我喜欢打篮');
});
test('choosing part of the pinyin keeps the rest: each choice is one submission', () => {
  const b = board(); b.keys('woxihuandalanqiu');
  b.pick('我'); assert.equal(b.k.state().buffer, 'xihuandalanqiu');
  b.pick('喜欢'); b.pick('打篮球');
  assert.deepEqual([b.session.value(), ...score(b.session)], ['我喜欢打篮球', 6, 2]);
});
test('a whole sentence chosen at once: six points, no bonus; an unrewarded group can be submitted', () => {
  const b = board(); b.keys('woxihuandalanqiu'); b.pick('我喜欢打篮球'); b.tap('.');
  assert.deepEqual([...score(b.session), b.session.snapshot().complete], [6, 0, true]);
  const c = board(); c.keys('wo'); c.pick('我'); c.keys('xihuanda'); c.pick('喜欢打'); c.keys('lanqiu'); c.tap(' ');
  assert.deepEqual(score(c.session), [6, 1]);
});
test('screen keys and physical keys share one state; highlight follows both and clears on blur', () => {
  const b = board();
  b.k.keyDown({code: 'KeyW', key: 'w'}); assert(b.k.state().held.has('KeyW'));
  b.k.screenDown('KeyO', 1); assert.deepEqual([...b.k.state().held].sort(), ['KeyO', 'KeyW']);
  b.k.keyUp({code: 'KeyW'}); assert.deepEqual([...b.k.state().held], ['KeyO']);
  b.k.releaseAll(); assert.equal(b.k.state().held.size, 0);
  assert.equal(b.k.state().buffer, 'wo'); b.screen('Space'); assert.equal(b.session.value(), '我');
  b.k.keyDown({code: 'ShiftRight', key: 'Shift'}); assert(b.k.state().shift && b.k.state().held.has('ShiftLeft'));
  b.k.keyUp({code: 'ShiftRight'}); assert(!b.k.state().shift);
});
test('holding a key types it once; holding Backspace repeats but stops at the end of the pinyin', () => {
  const b = board(); b.keys('wo'); b.tap(' '); b.k.keyDown({code: 'KeyA', key: 'a'});
  for (let i = 0; i < 10; i++) b.k.keyDown({code: 'KeyA', key: 'a', repeat: true});
  assert.equal(b.k.state().buffer, 'a');
  b.k.keyDown({code: 'Backspace', key: 'Backspace'}); for (let i = 0; i < 10; i++) b.k.keyDown({code: 'Backspace', key: 'Backspace', repeat: true});
  assert.deepEqual([b.k.state().buffer, b.session.value()], ['', '我']);
  b.k.keyDown({code: 'Backspace', key: 'Backspace'}); assert.equal(b.session.value(), '');
});
test('punctuation map, Shift on both keyboards, and Shift labels', () => {
  const b = board();
  for (const [key, mark] of [['.', '。'], [',', '，'], ['?', '？'], ['!', '！'], ['\\', '、'], [':', '：'], [';', '；'], ['"', '“'], ['"', '”'], ["'", '“'], ["'", '”']]) {
    b.tap(key); assert.equal(Array.from(b.session.value()).at(-1), mark, key);
  }
  const s = board(); s.screen('ShiftLeft'); assert(s.k.state().shift); s.screen('Slash'); assert.equal(s.session.value(), '？'); assert(!s.k.state().shift);
  s.screen('ShiftLeft'); s.screen('Digit1'); s.screen('ShiftLeft'); s.screen('Semicolon'); s.screen('Semicolon'); assert.equal(s.session.value(), '？！：；');
  const labels = Object.fromEntries(ROWS.flat().filter(k => k.shiftLabel).map(k => [k.code, k.shiftLabel]));
  assert.deepEqual([labels.Slash, labels.Digit1, labels.Semicolon], ['？', '！', '：']);
  assert.equal(PUNCTUATION['.'], '。');
});
test('punctuation confirms waiting pinyin as its own submission', () => {
  const b = board(LESSONS[2]); b.keys('nihao'); b.tap(','); b.keys('xiexie'); b.tap('!');
  assert.deepEqual([b.session.value(), ...score(b.session), b.session.snapshot().complete], ['你好，谢谢！', 4, 2, true]);
});
test('caret: fix a wrong character in the middle without retyping the rest', () => {
  const b = board(); b.keys('wo'); b.pick('我'); b.keys('xihuan'); b.tap(' '); b.keys('da'); b.pick('大'); b.keys('lanqiu'); b.tap(' ');
  assert.deepEqual(score(b.session), [3, 1]);
  b.k.moveCaret(4); b.tap('Backspace'); b.keys('da'); b.pick('打');
  assert.deepEqual([b.session.value(), ...score(b.session)], ['我喜欢打篮球', 6, 2]);
});
test('unknown and browser keys are left to the browser', () => {
  const b = board();
  for (const [code, key] of [['F5', 'F5'], ['Tab', 'Tab'], ['Escape', 'Escape'], ['PageDown', 'PageDown']]) assert.equal(b.k.keyDown({code, key}), false, key);
  assert.match(read('dist/typing/typing-app.mjs'), /e\.ctrlKey \|\| e\.metaKey \|\| e\.altKey \|\| e\.key === 'Tab'/);
});

// ---- Lessons, levels, pages ------------------------------------------------------------------------------------------
test('five levels, valid lessons, one engine for all of them', () => {
  assert.deepEqual(LEVELS.map(l => l.name), ['Characters', 'Words', 'Phrases', 'Sentences', 'Short Texts']);
  for (const {id} of LEVELS) assert(ALL.some(l => l.level === id));
  for (const l of ALL) {
    assert.deepEqual(validateLesson(l), [], l.text);
    const s = createSession(l); Array.from(l.text).forEach(c => s.append(c));
    const han = l.pinyin.filter(Boolean).length;
    assert.deepEqual([s.snapshot().points, s.snapshot().bonus, s.snapshot().complete], [han, 0, true], l.text);
  }
  assert.deepEqual(LESSONS[0].units.map(u => u.text), ['我喜欢', '喜欢', '打篮球', '篮球']);
  assert(validateLesson({...SENTENCE, units: [{start: 2, text: '喜欢'}]}).length);
});
test('keyboard choice: recommended by device, always changeable, kept in the address', () => {
  const p = q => new URLSearchParams(q);
  assert.equal(recommendedMode({userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', platform: 'MacIntel', maxTouchPoints: 5}), 'native'); // iPadOS
  assert.equal(recommendedMode({userAgent: 'Mozilla/5.0 (X11; CrOS x86_64) Chrome', maxTouchPoints: 10}), 'interactive');
  assert.equal(recommendedMode({userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0}), 'interactive');
  // The field stands at the cursor on a Mac only; iPadOS also says MacIntel, but has touch
  assert.deepEqual([['MacIntel', 0], ['MacIntel', 5], ['iPad', 5], ['Linux x86_64', 0], ['Win32', 0]].map(([platform, maxTouchPoints]) => fieldAtCursor({platform, maxTouchPoints})), [true, false, false, false, false]);
  assert.deepEqual(readTypingParams(p('level=4&keyboard=interactive'), {userAgent: 'iPad'}), {level: 4, set: null, mode: 'interactive', log: false});
  assert.equal(readTypingParams(p('level=9&keyboard=x'), {userAgent: 'iPad'}).level, null);
  assert.equal(readTypingParams(p('level=4&log=1'), {}).log, false); // needs a place where diagnostics are allowed
  assert.equal(readTypingParams(p('level=4&log=1'), {}, true).log, true);
  assert.equal(parseRoute(typingRoute({level: 4, mode: 'native'})).page, 'hanzi-typing');
  assert.equal((levelsPage({mode: 'native'}).match(/data-typing-mode/g) || []).length, 2);
});
test('pages: native mode has no on-screen keyboard; both scores always shown; no locked levels', () => {
  const native = practicePage({level: 4, mode: 'native'}), web = practicePage({level: 4, mode: 'interactive'});
  assert(/<textarea id="typing-field"/.test(native) && !/typing-keyboard/.test(native));
  for (const page of [native, web]) assert.match(page, /<footer class="typing-credit"><span>App created by Wei Wang<\/span><span>The Mandarin Room © 2026<\/span><span>Typing v\d+\.\d+ · [A-Z][a-z]{2} \d{4}<\/span><\/footer>/);
  assert(web.indexOf('typing-credit') > web.indexOf('id="typing-keyboard"'));
  assert(/typing-keyboard/.test(web) && !/<textarea/.test(web)); // no text field, so no system keyboard pops up
  for (const h of [native, web]) { assert.match(h, /Character Points/); assert.match(h, /Word &amp; Phrase Bonus/); assert.equal((h.match(/<h1>/g) || []).length, 1); }
  assert(!/disabled|lock/i.test(levelsPage({mode: 'native'})));
});
test('display rules: pinyin is half the Hanzi size; grey to type, black when right, red when wrong; colour only, no strike-through or ticks', () => {
  const css = read('dist/typing/typing.css');
  assert.match(css, /\.typing-hanzi\{font-size:var\(--hanzi\)/); assert.match(css, /\.typing-pinyin\{font-size:calc\(var\(--hanzi\)\/2\)\}/);
  assert.match(css, /\.typing-cell\{[^}]*color:#7c8791\}/); assert.match(css, /\.typing-cell\.done\{color:#111111\}/); assert.match(css, /\.typing-cell\.wrong\{color:#c62828\}/);
  assert(!/line-through|✓/.test(css.replace(/\/\*.*?\*\//gs, '')));
});
test('app wiring: loaded on demand, cleaned up on leaving, not re-rendered when site data arrives', () => {
  const app = read('dist/app.mjs');
  assert.match(app, /import\('\.\/typing\/typing-app\.mjs/); assert(!/^import .*typing\//m.test(app));
  assert.match(app, /releaseTyping\(\);releaseTyping=\(\)=>\{\};/);
  assert.match(app, /if\(route\(\)\.page==='hanzi-typing'\)return;/);
  for (const f of fs.readdirSync(new URL('../dist/typing/', import.meta.url))) if (/mjs$/.test(f) && f !== 'lexicon-data.mjs') {
    assert(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|sessionStorage|indexedDB|cookie|firebase|googleapis/i.test(read(`dist/typing/${f}`)), f);
    if (f !== 'timer.mjs') assert(!/localStorage/.test(read(`dist/typing/${f}`)), f); // shortest times only
  }
});

// ---- Diagnostics ------------------------------------------------------------------------------------------------------
test('every submission has one reason, and the bonus is exactly the awarded ones', () => {
  const reasons = (parts, change = s => s) => { const s = type(parts); change(s); const a = s.snapshot(); assert.equal(a.bonus, a.submissions.filter(x => x.reason === 'awarded').length); return a.submissions.map(x => `${x.text}:${x.reason}`); };
  assert.deepEqual(reasons(['我喜欢', '打篮球。']), ['我喜欢:awarded', '打篮球。:awarded']);
  assert.deepEqual(reasons(['我', '喜欢打', '篮球', '。']), ['我:single-character', '喜欢打:not-approved', '篮球:awarded', '。:no-hanzi']);
  assert.deepEqual(reasons(['我喜欢打篮球。']), ['我喜欢打篮球。:complete-sentence']);
  assert.deepEqual(reasons(['我喜欢', '大篮球']), ['我喜欢:awarded', '大篮球:after-mistake']);
  assert.deepEqual(reasons(['我喜欢'], s => { s.backspace(); s.append('欢'); }), ['我喜:changed', '欢:single-character']);
  const s = createSession(SENTENCE); s.append('我喜欢', ENTRY.unclear); s.append('打篮球', ENTRY.blocked);
  assert.deepEqual(s.snapshot().submissions.map(x => x.reason), ['unclear', 'blocked']);
  for (const r of ['awarded', 'unclear', 'blocked', 'changed', 'after-mistake', 'not-approved', 'complete-sentence', 'no-hanzi', 'single-character']) assert(REASONS[r], r);
});
test('diagnostics: hidden on the public website, limited in size, exportable, and never able to break the exercise', () => {
  for (const h of ['localhost', '127.0.0.1', 'some-site--chinese-typing-abc123.web.app']) assert(diagnosticsAllowed(h), h);
  for (const h of ['themandarinroom.au', 'www.themandarinroom.au', 'the-mandarin-room.web.app', 'the-mandarin-room.firebaseapp.com', 'themandarinroom.github.io', 'x--y.web.app.evil.com']) assert(!diagnosticsAllowed(h), h);
  let t = 0; const d = createDiagnostics({now: () => ++t, limit: 3});
  for (let i = 0; i < 5; i++) d.record('input', {i});
  const r = JSON.parse(JSON.stringify(d.report({build: 'x'})));
  assert.deepEqual([r.format, r.version, r.dropped, r.events.map(e => e.i)], ['tmr-typing-diagnostics', 1, 2, [2, 3, 4]]);
  d.clear(); assert.equal(d.size, 0);
  const broken = createDiagnostics({now: () => { throw new Error('x'); }}); assert.doesNotThrow(() => broken.record('input'));
  assert(!/id="typing-log/.test(practicePage({level: 4, mode: 'native'}))); assert.match(practicePage({level: 4, mode: 'native', log: true}), /Export JSON/);
});
test('diagnostics: score changes show points, bonus and the decision', () => {
  const s = createSession(SENTENCE), a = s.snapshot(), b = s.append('我喜欢'), c = s.backspace();
  assert.deepEqual(scoreChange(a, b), {text: '我喜欢', position: 3, total: 7, points: 3, pointsChange: 3, bonus: 1, bonusChange: 1, submissions: [{text: '我喜欢', at: 0, bonus: true, reason: 'awarded'}]});
  assert.deepEqual([scoreChange(b, c).pointsChange, scoreChange(b, c).bonusChange], [-1, -1]);
});

// ---- Phase C preparation: content sources ----------------------------------------------------------------------------
test('published content becomes ordinary lessons; what does not fit is left out with a reason, never repaired', () => {
  assert.equal(plainPinyin("Lǜ sè"), 'lü se'); assert.equal(plainPinyin("nǚ'ér"), 'nü er');
  const v = (chinese, pinyin) => fromVocabularyItem({id: 'x', chinese, pinyin}, 'set');
  assert.deepEqual([v('鸡', 'ji'), v('绿色', 'lü se'), v('你几岁？', 'ni ji sui')].map(r => r.lesson.level), [1, 2, 4]);
  assert.deepEqual(v('绿色', 'lü se').lesson.units, [{start: 0, text: '绿色'}]);
  assert.match(v('绿色', 'lü').problem, /pinyin/); assert.match(v('A 班', 'a ban').problem, /letters/);
  const line = words => fromSpeakingLine({words}, 'year-6', 'core');
  const ok = line([{hanzi: '我', pinyin: 'wo'}, {hanzi: '有', pinyin: 'you'}, {hanzi: '妈妈、', pinyin: 'ma ma'}, {hanzi: '爸爸', pinyin: 'ba ba'}]);
  assert.deepEqual([ok.lesson.text, ok.lesson.level, ok.lesson.units], ['我有妈妈、爸爸', 4, []]); // word boxes are not bonus units
  assert.match(line([{hanzi: '我叫', pinyin: 'wo jiao'}, {hanzi: 'Charlie', pinyin: ''}]).problem, /letters/);
  assert.match(line([]).problem, /no Chinese/);
  assert.deepEqual(withReviewedUnits(ok, [[2, '妈妈']]).lesson.units, [{start: 2, text: '妈妈'}]);
  assert.match(withReviewedUnits(ok, [[3, '妈妈']]).problem, /not in the text/);
  const all = collect([v('鸡', 'ji'), v('鸡', 'ji'), v('A', 'a'), ok]);
  assert.deepEqual([all.levels[1].length, all.levels[4].length, all.skipped.length], [1, 1, 2]);
});
test('Levels 1–3: the exercises and contents the owner chose', () => {
  const texts = (level, id) => buildExercise(findExercise(level, id), SETS).lessons.map(l => l.text);
  assert.deepEqual([1, 2, 3, 4, 5].map(l => exercisesFor(l).length), [4, 6, 3, 4, 4]);
  assert.equal(texts(1, 'numbers').join(''), '零一二三四五六七八九十');
  assert.equal(texts(1, 'nature').join(''), '日月山水云河湖海岛树花草根果');
  assert.equal(texts(1, 'animals').join(''), '狗猫马鸟鼠牛虎兔龙蛇羊猴鸡猪'); // 马 and 狗 are in both sets, used once
  assert.equal(texts(1, 'pronouns').join(''), '你您我他她它男女');
  assert.deepEqual(['family', 'colours', 'fruit', 'food', 'countries', 'australia'].map(id => texts(2, id).length), [7, 15, 20, 17, 26, 8]);
  assert.deepEqual(texts(3, 'festivals'), ['新年快乐！', '恭喜发财！', '万事如意！', '年年有余！', '圣诞快乐！', '假期愉快！']);
  for (const e of EXERCISES) { const r = buildExercise(e, SETS); assert.deepEqual(r.missing, []); assert(r.lessons.length); for (const s of r.skipped) assert.equal(s.problem, 'same text already included'); }
  assert.deepEqual(buildExercise(findExercise(2, 'family'), []), {lessons: [], skipped: [], missing: ['year2-family']});
});
test('Level 4: the owner\'s four exercises, sentences and bonus words', () => {
  const units = id => Object.fromEntries(buildExercise(findExercise(4, id), SETS).lessons.map(l => [l.text, l.units.map(u => u.text).join('/')]));
  assert.deepEqual(units('how-are-you'), {'你好吗？': '', '我很好。': '很好', '我不好。': '不好', '我马马虎虎。': '马马虎虎', '很棒！': ''});
  assert.deepEqual(units('age'), {'你几岁？': '几岁', '我两岁。': '两岁', '我八岁。': '八岁', '我九岁。': '九岁', '我十岁。': '十岁'});
  assert.deepEqual(units('permission'), {'我可以去厕所吗？': '可以/我可以/厕所/去厕所', '我可以喝水吗？': '可以/我可以/喝水', '我可以出去吗？': '可以/我可以/出去', '我可以进来吗？': '可以/我可以/进来',
    '我可以试试吗？': '可以/我可以/试试', '我可以借一支铅笔吗？': '可以/我可以/铅笔/一支铅笔/借一支铅笔'}); // 可以 and 不可以 of the same set are not sentences
  assert.deepEqual(units('classroom'), {'我懂了。': '懂了', '我不懂。': '不懂', '我知道。': '知道', '我不知道。': '知道/不知道', '请帮我。': '帮我', '我做完了。': '做完/做完了'});
  for (const e of exercisesFor(4)) { const {lessons} = buildExercise(e, SETS); for (const key of Object.keys(e.units)) assert(lessons.some(l => l.text === key), key); // no bonus words without a sentence
    for (const l of lessons) { assert.deepEqual(validateLesson(l), []); const s = createSession(l); s.append(l.text); assert.deepEqual([s.snapshot().points, s.snapshot().bonus], [l.pinyin.filter(Boolean).length, 0], l.text); } }
  const pencil = buildExercise(findExercise(4, 'permission'), SETS).lessons.at(-1), s = createSession(pencil); for (const p of ['我可以', '借一支铅笔', '吗', '？']) s.append(p);
  assert.deepEqual([s.snapshot().points, s.snapshot().bonus, s.snapshot().complete], [9, 2, true]);
  // The owner's standard test sentences: testers only
  const q = new URLSearchParams('level=4&set=sample'); assert.equal(readTypingParams(q, {}, true).set, 'sample'); assert.equal(readTypingParams(q, {}, false).set, null);
  assert(!/sample|Test/.test(exercisesPage({level: 4, mode: 'native'})));
});
test('English: every word, sentence and line of a short text has its own; it never reaches the session', () => {
  for (const l of ALL) { const lines = l.english.split('\n'); assert.equal(lines.length, l.text.split('\n').length, l.text); assert(lines.every(x => x.trim()), l.text); }
  const english = (level, id) => buildExercise(findExercise(level, id), SETS).lessons.map(l => l.english);
  assert.deepEqual(english(1, 'pronouns'), ['you', 'you (polite)', 'I', 'he', 'she', 'it', 'male', 'female']);
  assert.equal(english(2, 'family')[0], 'dad'); assert.equal(english(4, 'classroom')[0], 'I understand.');
  assert.deepEqual(joinLessons(LESSONS).items.map(i => i.english), LESSONS.map(l => l.english));
  assert(!/english/i.test(read('dist/typing/session.mjs'))); assert.match(practicePage({level: 4, mode: 'native'}), /aria-label="Show English"/);
});
test('Level 3: the phrases the owner chose from Classroom Routines and Greetings & Manners', () => {
  for (const [id, points] of [['classroom-routines', 36], ['greetings-manners', 29]]) {
    const e = findExercise(3, id), {lessons, skipped, missing} = buildExercise(e, SETS); assert.deepEqual([skipped, missing], [[], []]);
    assert.deepEqual(lessons.map(l => l.text), e.only); const s = createSession(joinLessons(lessons)); for (const l of lessons) s.append(l.text);
    assert.deepEqual([s.snapshot().points, s.snapshot().bonus, s.snapshot().complete], [points, e.only.length, true]);
  }
  const close = buildExercise(findExercise(3, 'classroom-routines'), SETS).lessons.find(l => l.text === '合上书'); assert.deepEqual(score(type(['合上', '书'], close)), [3, 1]);
});
test('Level 5: the four approved short texts', () => {
  const made = Object.fromEntries(exercisesFor(5).map(e => [e.id, buildExercise(e, [])])); // no published set is needed
  for (const {lessons, skipped} of Object.values(made)) { assert.deepEqual(skipped, []); for (const l of lessons) { const s = createSession(l); s.append(l.text); assert.equal(s.snapshot().bonus, 0, l.text); } }
  assert.deepEqual(Object.values(made).map(m => [m.lessons.length, m.lessons.flatMap(l => l.pinyin).filter(Boolean).length]), [[6, 30], [6, 39], [6, 48], [5, 39]]);
  const play = (id, parts) => { const s = createSession(joinLessons(made[id].lessons)); for (const p of parts.split('/')) s.append(p); const r = s.snapshot(); return [r.points, r.bonus, r.complete]; };
  assert.deepEqual(play('about-me', '大家/好/！/我叫/安娜/。/我/今年/十一岁/。/我是/澳大利亚人/。/我/喜欢/画画/和/游泳/。/你呢/？'), [30, 10, true]);
  assert.deepEqual(play('my-family', '我家/有/五个/人/：/爸爸/、/妈妈/、/哥哥/、/妹妹/和/我/。/爸爸/喜欢/做饭/。/妈妈/喜欢/读书/。/我们/有/一只/小狗/。/它/很/可爱/！'), [39, 16, true]);
  assert.deepEqual(play('my-favourite-food', '我/喜欢/吃/水果/。/我喜欢/苹果/、/草莓/和/西瓜/。/弟弟/不喜欢/香蕉/。/他喜欢/吃/冰淇淋/和/巧克力/。/我们/都/喜欢/喝果汁/！/你喜欢/吃什么/？'), [48, 17, true]);
  assert.deepEqual(play('chinese-new-year', '春节/到了/！/我们/吃饺子/和/年糕/。/爸爸/妈妈/给我/红包/。/我/和/姐姐/看舞龙/、/舞狮/。/我/说/：/“/新年/快乐/！/恭喜/发财/！/”'), [39, 16, true]);
});
test('Levels 1–3: a whole word or phrase earns 1 bonus, a single character none, ！ no points', () => {
  for (const e of EXERCISES.filter(e => e.level < 4)) for (const l of buildExercise(e, SETS).lessons) {
    const words = l.text.replace('！', ''), n = Array.from(words).length, s = createSession(l); s.append(words);
    assert.deepEqual([s.snapshot().points, s.snapshot().bonus], [n, n > 1 ? 1 : 0], l.text);
    if (words !== l.text) { assert.equal(s.snapshot().complete, false); s.append('！'); }
    assert.deepEqual([s.snapshot().points, s.snapshot().bonus, s.snapshot().complete], [n, n > 1 ? 1 : 0, true], l.text);
  }
});
test('Levels 1–3: addresses and pages', () => {
  const p = q => readTypingParams(new URLSearchParams(q), {});
  assert.equal(p('level=2&set=fruit').set, 'fruit'); assert.equal(p('level=1&set=fruit').set, null); assert.equal(p('level=4&set=x').set, null);
  assert.equal(typingRoute({level: 2, set: 'fruit', mode: 'native'}), '#/hanzi/practice/typing?level=2&set=fruit&keyboard=native');
  for (const level of [1, 2, 3, 4, 5]) assert.equal((exercisesPage({level, mode: 'native'}).match(/&set=/g) || []).length, exercisesFor(level).length);
  assert.match(practicePage({level: 1, set: 'animals', mode: 'native'}), /Pets &amp; Chinese Zodiac/);
  assert(!/typing-retry/.test(wordsPage({level: 1, set: 'nature', mode: 'native'}))); assert.match(wordsPage({level: 1, set: 'nature', mode: 'native'}, true), /typing-retry/);
});
test('a whole exercise is one text: same points and bonus, positions kept, nothing to press between items', () => {
  for (const list of [...EXERCISES.map(e => buildExercise(e, SETS).lessons)]) {
    const all = joinLessons(list), s = createSession(all); assert.deepEqual(validateLesson(all), []); assert.equal(all.items.length, list.length);
    let points = 0, bonus = 0;
    for (const l of list) { // each item typed as one submission, then its mark
      const single = createSession(l), body = l.text.replace(/[。？！]$/u, ''), mark = l.text.slice(body.length);
      for (const part of [body, mark]) if (part) { single.append(part); s.append(part); }
      points += single.snapshot().points; bonus += single.snapshot().bonus;
    }
    assert.deepEqual([s.snapshot().points, s.snapshot().bonus, s.snapshot().complete], [points, bonus, true]);
  }
  const family = joinLessons(buildExercise(findExercise(2, 'family'), SETS).lessons), s = createSession(family); s.append('爸爸妈妈');
  assert.deepEqual([s.snapshot().points, s.snapshot().bonus], [4, 0]); // two words in one submission are not one unit
});
test('cards: level and title only; exercises show English, Chinese and the cover of the first set', () => {
  const levels = levelsPage({mode: 'native'}); assert.match(levels, /<h2><span>Level 1<\/span> Characters<\/h2><\/a>/); assert(!/\p{Script=Han}/u.test(levels));
  const vocabulary = SETS.map(s => ({...s, coverImage: `https://x/${s.id}`}));
  assert.equal(coverOf(findExercise(1, 'nature'), vocabulary), 'https://x/year1-nature-i'); // I before II and III
  assert.equal(coverOf(findExercise(3, 'festivals'), vocabulary), 'https://x/year5-chinese-new-year-iii');
  assert.equal(coverOf(findExercise(1, 'pronouns'), [{id: 'year2-personal-pronouns', coverImage: 'https://x/p'}]), 'https://x/p');
  assert.equal(coverOf(findExercise(2, 'family'), SETS), 'assets/vocabulary-covers/family.webp');
  for (const e of EXERCISES) if (e.art) assert(fs.existsSync(new URL(`../dist/${e.art}`, import.meta.url)));
  const chinese = exercisesPage({level: 2, mode: 'native'}).match(/\p{Script=Han}+/gu); assert.deepEqual(chinese, exercisesFor(2).map(e => e.chinese)); // titles, no samples
});
test('engines stay independent of the content source', () => {
  for (const f of ['session', 'native-input', 'web-keyboard', 'candidates']) assert(!/lessons|content|exercises/.test((read(`dist/typing/${f}.mjs`).match(/^import .*$/gm) || []).join()), f);
  for (const f of ['content', 'exercises']) assert(!/from '\.\/(session|candidates|native-input|web-keyboard)/.test(read(`dist/typing/${f}.mjs`)), f);
});

test('clock: starts once, stops once, starts again only after a reset', () => {
  let t = 1000; const c = createTimer(() => t); assert.equal(c.stop(), 0); t = 5000; c.start(); t = 6000; c.start(); t = 9000; assert.equal(c.elapsed(), 4000);
  c.stop(); t = 20000; assert.equal(c.stop(), 4000); c.start(); assert.equal(c.elapsed(), 4000); c.reset(); assert.equal(c.elapsed(), 0); c.start(); t = 20500; assert.equal(c.elapsed(), 500);
  assert.deepEqual([0, 42690, 59999, 60000, 6000000].map(n => formatTime(n)), ['00:00', '00:42', '00:59', '01:00', '100:00']); assert.equal(formatTime(42690, true), '00:42.6');
});
test('times: best today and best ever, per exercise, kept in this browser only', () => {
  const data = new Map(), store = {localStorage: {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)}}, d = (day, h = 9) => new Date(2026, 11, day, h);
  assert.deepEqual(saveTime(store, 'a', 9000, d(30)), {today: 9000, best: 9000, record: false, saved: true});       // the first time is no record
  assert.deepEqual(saveTime(store, 'a', 12000, d(30, 23)), {today: 9000, best: 9000, record: false, saved: true});
  assert.deepEqual(saveTime(store, 'a', 11000, d(31, 0)), {today: 11000, best: 9000, record: false, saved: true});   // a new day
  assert.deepEqual(saveTime(store, 'a', 8000, d(31)), {today: 8000, best: 8000, record: true, saved: true});
  assert.equal(saveTime(store, 'a', 8000, d(31)).record, false); assert.equal(saveTime(store, 'b', 20000, d(31)).best, 20000);
  assert.deepEqual(JSON.parse([...data.values()][0]), {a: {best: 8000, day: '2026-12-31', today: 8000}, b: {best: 20000, day: '2026-12-31', today: 20000}}); // times and a date, nothing else
  for (const bad of ['{', '[]', 'null', '{"a":{"best":"x","day":"2026-12-31","today":null}}']) { data.set([...data.keys()][0], bad); assert.equal(saveTime(store, 'a', 7000, d(31)).best, 7000); }
  assert.deepEqual(saveTime({get localStorage() { throw new Error('blocked'); }}, 'a', 7000, d(31)), {today: 7000, best: 7000, record: false, saved: false});
  assert.match(practicePage({level: 1, set: 'numbers', mode: 'native'}), /id="typing-clock" role="timer"/);
});
