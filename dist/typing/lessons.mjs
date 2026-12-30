// The five levels, the lesson format, and the Phase B sample texts: Level 5, and the owner's test sentences for Level 4
// (exercise `sample`, testers only). Levels 1–4 come from the Vocabulary Library (exercises.mjs). The engine does not care where a lesson comes from.
//   text       Chinese text; '\n' is a line break for layout
//   pinyin     one entry per character of text ('' for punctuation and line breaks), no tones, ü written as ü
//   units      approved words / phrases that earn the bonus: {start, text}; start = position in text
//   sentences  complete sentences (without the final punctuation): never earn the bonus
export const LEVELS = Object.freeze([
  {id: 1, name: 'Characters', colour: 'mint'},
  {id: 2, name: 'Words', colour: 'blue'},
  {id: 3, name: 'Phrases', colour: 'yellow'},
  {id: 4, name: 'Sentences', colour: 'lavender'},
  {id: 5, name: 'Short Texts', colour: 'pink'}
]);

// `english` is shown on request (Show English), one line per line of text. It never affects typing or points.
// Units and sentences are written as [position, text]. validateLesson checks every one against the text.
export function lesson(level, text, pinyin, units = [], sentences = [], source = 'phase-b-sample', english = '') {
  const syllables = pinyin.split(' ').filter(Boolean);
  const spans = list => list.map(([start, span]) => Object.freeze({start, text: span}));
  return Object.freeze({
    level, text, pinyin: Array.from(text).map(c => /\p{Script=Han}/u.test(c) ? syllables.shift() ?? '' : ''),
    units: spans(units), sentences: spans(sentences), source, english, unusedPinyin: syllables.length
  });
}

export const LESSONS = Object.freeze({
  4: [
    lesson(4, '我喜欢打篮球。', 'wo xi huan da lan qiu', [[0, '我喜欢'], [1, '喜欢'], [3, '打篮球'], [4, '篮球']], [[0, '我喜欢打篮球']], 'phase-b-sample', 'I like playing basketball.'),
    lesson(4, '你几岁了？', 'ni ji sui le', [[1, '几岁']], [[0, '你几岁了']], 'phase-b-sample', 'How old are you?'),
    lesson(4, '你好，谢谢！', 'ni hao xie xie', [[0, '你好'], [3, '谢谢']], [[0, '你好，谢谢']], 'phase-b-sample', 'Hello, thank you!')
  ],
  5: [
    lesson(5, '大家好！\n我叫安娜。\n我今年十一岁。\n我喜欢打篮球。', 'da jia hao wo jiao an na wo jin nian shi yi sui wo xi huan da lan qiu',
      [[0, '大家'], [0, '大家好'], [5, '我叫'], [7, '安娜'], [11, '我今年'], [12, '今年'], [14, '十一'], [14, '十一岁'], [19, '我喜欢'], [20, '喜欢'], [22, '打篮球'], [23, '篮球']],
      [[0, '大家好'], [5, '我叫安娜'], [11, '我今年十一岁'], [19, '我喜欢打篮球']], 'phase-b-sample',
      'Hello, everyone!\nMy name is Anna.\nI am eleven years old this year.\nI like playing basketball.'),
    lesson(5, '我喜欢苹果、香蕉和西瓜；\n妹妹喜欢葡萄。\n妈妈问：“你呢？”', 'wo xi huan ping guo xiang jiao he xi gua mei mei xi huan pu tao ma ma wen ni ne',
      [[0, '我喜欢'], [1, '喜欢'], [3, '苹果'], [6, '香蕉'], [9, '西瓜'], [13, '妹妹'], [15, '喜欢'], [17, '葡萄'], [21, '妈妈']],
      [[0, '我喜欢苹果、香蕉和西瓜'], [13, '妹妹喜欢葡萄'], [21, '妈妈问'], [26, '你呢']], 'phase-b-sample',
      'I like apples, bananas and watermelon;\nmy little sister likes grapes.\nMum asks, “What about you?”')
  ]
});

/** A whole exercise as one text, one item per line, so everything is on the screen and typing runs on from item to item.
 *  Line breaks are layout for the session: never typed, wrong or worth points. `items` = [{start, length, english}]. */
export function joinLessons(lessons) {
  const text = [], pinyin = [], units = [], sentences = [], items = [];
  for (const l of lessons) {
    if (text.length) { text.push('\n'); pinyin.push(''); }
    const start = text.length, chars = Array.from(l.text), move = s => ({start: s.start + start, text: s.text});
    text.push(...chars); pinyin.push(...l.pinyin); units.push(...l.units.map(move)); sentences.push(...l.sentences.map(move));
    items.push({start, length: chars.length, english: l.english || ''});
  }
  return {level: lessons[0].level, text: text.join(''), pinyin, units, sentences, items, unusedPinyin: 0};
}

/** Problems in one lesson (empty array = good). Any future provider should pass its lessons through this. */
export function validateLesson(l) {
  const chars = Array.from(l.text), problems = [];
  if (l.pinyin.length !== chars.length) problems.push('pinyin does not line up with the text');
  if (l.unusedPinyin) problems.push('more pinyin than characters');
  chars.forEach((c, i) => {
    const han = /\p{Script=Han}/u.test(c);
    if (han !== !!l.pinyin[i]) problems.push(`pinyin at ${i} (${c})`);
    if (l.pinyin[i] && !/^[a-zü]+$/.test(l.pinyin[i])) problems.push(`pinyin has tones or capitals at ${i}`);
  });
  for (const span of [...l.units, ...l.sentences])
    if (chars.slice(span.start, span.start + Array.from(span.text).length).join('') !== span.text) problems.push(`span ${span.start} ${span.text} is not in the text`);
  for (const u of l.units) if (Array.from(u.text).length < 2 || !/^\p{Script=Han}+$/u.test(u.text)) problems.push(`unit ${u.text}`);
  return problems;
}
