// Pinyin Initials (声母) chart: static teaching content. Owner-approved mapping, 25 Nov 2026.
// Source: Pinyin_visual chart_initials.pdf (23 entries, its order, its grouping and its 9-column layout).
// Illustrations are native Unicode emoji only: no image files, libraries or downloads.
// Student Pinyin is tone-mark-free and syllable-spaced, as in the PDF. No English is shown.
// This file holds no audio data. Recording metadata will live apart from it (Phase A report, section F).

export const CHART_ID = 'initials';
export const CONTENT_VERSION = 'initials-v1';
export const RECORDING_ROLES = Object.freeze(['initial', 'example']);

// Phonetic groups in teaching order. The colour is a soft site token; it only distinguishes groups.
export const GROUPS = Object.freeze([
  Object.freeze({id: 'b-p-m-f', colour: 'pink', members: Object.freeze(['b', 'p', 'm', 'f'])}),
  Object.freeze({id: 'd-t-n-l', colour: 'peach', members: Object.freeze(['d', 't', 'n', 'l'])}),
  Object.freeze({id: 'g-k-h', colour: 'yellow', members: Object.freeze(['g', 'k', 'h'])}),
  Object.freeze({id: 'j-q-x', colour: 'blue', members: Object.freeze(['j', 'q', 'x'])}),
  Object.freeze({id: 'zh-ch-sh-r', colour: 'mint', members: Object.freeze(['zh', 'ch', 'sh', 'r'])}),
  Object.freeze({id: 'z-c-s', colour: 'lavender', members: Object.freeze(['z', 'c', 's'])}),
  Object.freeze({id: 'y-w', colour: 'aqua', members: Object.freeze(['y', 'w'])})
]);

// [initial, emoji, hanzi, pinyin, row, column] in chart order. Row/column place each card in the
// original 9 × 4 layout; empty columns are the PDF's gaps.
const ROWS = [
  ['b', '\u{1F468}', '爸爸', 'ba ba', 1, 1],
  ['p', '\u{1F34E}', '苹果', 'ping guo', 1, 2],
  ['m', '\u{1F467}', '妹妹', 'mei mei', 1, 3],
  ['f', '✈️', '飞机', 'fei ji', 1, 4],
  ['d', '\u{1F476}', '弟弟', 'di di', 1, 6],
  ['t', '\u{1F9D1}', '头', 'tou', 1, 7],
  ['n', '\u{1F91D}', '你好', 'ni hao', 1, 8],
  ['l', '\u{1F535}', '蓝色', 'lan se', 1, 9],
  ['g', '\u{1F466}', '哥哥', 'ge ge', 2, 1],
  ['k', '\u{1F60A}', '快乐', 'kuai le', 2, 2],
  ['h', '\u{1F354}', '汉堡包', 'han bao bao', 2, 3],
  ['j', '\u{1F1E8}\u{1F1E6}', '加拿大', 'jia na da', 2, 7],
  ['q', '7️⃣', '七', 'qi', 2, 8],
  ['x', '\u{1F64F}', '谢谢', 'xie xie', 2, 9],
  ['zh', '\u{1F1E8}\u{1F1F3}', '中国', 'zhong guo', 3, 1],
  ['ch', '\u{1F7E0}', '橙色', 'cheng se', 3, 2],
  ['sh', '⛰️', '山', 'shan', 3, 3],
  ['r', '\u{1F1EF}\u{1F1F5}', '日本', 'ri ben', 3, 5],
  ['z', '\u{1F7E3}', '紫色', 'zi se', 3, 7],
  ['c', '\u{1F353}', '草莓', 'cao mei', 3, 8],
  ['s', '\u{1F96A}', '三明治', 'san ming zhi', 3, 9],
  ['y', '\u{1F440}', '眼睛', 'yan jing', 4, 4],
  ['w', '\u{1F590}️', '五', 'wu', 4, 6]
];

const groupOf = initial => GROUPS.find(group => group.members.includes(initial));

// Stable recording-slot ID for future Teacher audio, e.g. "initials--zh--example".
export const recordingSlotId = (initial, role) => `${CHART_ID}--${initial}--${role}`;

export const INITIALS = Object.freeze(ROWS.map(([initial, emoji, hanzi, pinyin, row, column]) => Object.freeze({
  id: initial, initial, emoji, hanzi, pinyin, row, column,
  group: groupOf(initial).id, colour: groupOf(initial).colour,
  slots: Object.freeze({initial: recordingSlotId(initial, 'initial'), example: recordingSlotId(initial, 'example')})
})));

// All 46 slots in the approved recording order: b, 爸爸, p, 苹果, m, 妹妹 … w, 五.
export const RECORDING_SLOTS = Object.freeze(INITIALS.flatMap(entry => RECORDING_ROLES.map(role => Object.freeze({
  id: entry.slots[role], chartId: CHART_ID, initial: entry.initial, role
}))));
