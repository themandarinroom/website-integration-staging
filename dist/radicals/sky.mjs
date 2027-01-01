// Sky & Movement: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). The owner's pictures are group sheets of five: `sheet` is the owner's file, `cell` the place
// in it (0 the radical, 1 to 4 the examples); scripts/radicals/build-pictures.mjs cuts them into the web copies (`asset`).
const picture = (folder, cell, name) => Object.freeze({sheet: `${folder}.png`, cell, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: every copy of the radical is coloured, and nothing else: three 日 in 晶, the 日 inside 白 and 草, and only
// the left part 彳 of 行 and 街.
const example = (folder, cell, hanzi, pinyin, english, name, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, cell, name), ...more});
const sourceFolder = 'Radicals_Sky_Movement_Transparent_PNG_Sheets_v2';
export const CONTENT = Object.freeze({
  sun: Object.freeze({
    hanzi: '日', pinyin: 'ri zi pang', name: '日字旁', english: 'Sun',
    sourceFolder, picture: picture('sun', 0, 'sun'),
    examples: Object.freeze([
      example('sun', 1, '晶', 'jing', 'crystal', 'crystal', {radicalStrokes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}), example('sun', 2, '晴', 'qing', 'sunny', 'sunny'),
      example('sun', 3, '白', 'bai', 'white', 'white', {radicalStrokes: [1, 2, 3, 4]}), example('sun', 4, '草', 'cao', 'grass', 'grass', {radicalStrokes: [3, 4, 5, 6]})
    ]),
    note: 'Characters with 日 are often related to the sun or light.'
  }),
  rain: Object.freeze({
    hanzi: '雨', pinyin: 'yu zi tou', name: '雨字头', english: 'Rain',
    sourceFolder, picture: picture('rain', 0, 'rain'),
    examples: Object.freeze([
      example('rain', 1, '雪', 'xue', 'snow', 'snow'), example('rain', 2, '雷', 'lei', 'thunder', 'thunder'),
      example('rain', 3, '雾', 'wu', 'fog', 'fog'), example('rain', 4, '霉', 'mei', 'mould', 'mould')
    ]),
    note: 'Characters with 雨 are often related to rain or weather.'
  }),
  foot: Object.freeze({
    hanzi: '足', pinyin: 'zu zi pang', name: '足字旁', english: 'Foot', variant: Object.freeze({from: '足', to: '⻊', cutFrom: '跑', strokes: 7, play: true}),
    sourceFolder, picture: picture('foot', 0, 'foot'),
    examples: Object.freeze([
      example('foot', 1, '跑', 'pao', 'run', 'run'), example('foot', 2, '跳', 'tiao', 'jump', 'jump'),
      example('foot', 3, '踢', 'ti', 'kick', 'kick'), example('foot', 4, '路', 'lu', 'road', 'road')
    ]),
    note: 'Characters with 足 or ⻊ are often related to feet or movement.'
  }),
  movement: Object.freeze({
    hanzi: '辶', pinyin: 'zou zhi di', name: '走之底', english: 'Movement', variant: Object.freeze({from: '辵', to: '辶'}),
    sourceFolder, picture: picture('movement', 0, 'movement'),
    examples: Object.freeze([
      example('movement', 1, '进', 'jin', 'enter', 'enter'), example('movement', 2, '近', 'jin', 'near', 'near'),
      example('movement', 3, '远', 'yuan', 'far', 'far'), example('movement', 4, '迎', 'ying', 'welcome', 'welcome')
    ]),
    note: 'Characters with 辶 are often related to movement or distance.'
  }),
  walk: Object.freeze({
    hanzi: '走', pinyin: 'zou zi pang', name: '走字旁', english: 'Walk',
    sourceFolder, picture: picture('walk', 0, 'walk'),
    examples: Object.freeze([
      example('walk', 1, '起', 'qi', 'get up', 'get-up'), example('walk', 2, '赶', 'gan', 'hurry', 'hurry'),
      example('walk', 3, '超', 'chao', 'overtake', 'overtake'), example('walk', 4, '越', 'yue', 'go over', 'go-over')
    ]),
    note: 'Characters with 走 are often related to walking or running.'
  }),
  step: Object.freeze({
    hanzi: '彳', pinyin: 'shuang ren pang', name: '双人旁', english: 'Step',
    sourceFolder, picture: picture('step', 0, 'step'),
    examples: Object.freeze([
      example('step', 1, '往', 'wang', 'towards', 'towards'), example('step', 2, '行', 'xing', 'walk', 'walk', {radicalStrokes: [0, 1, 2]}),
      example('step', 3, '待', 'dai', 'wait', 'wait'), example('step', 4, '街', 'jie', 'street', 'street', {radicalStrokes: [0, 1, 2]})
    ]),
    note: 'Characters with 彳 are often related to walking or roads.'
  })
});
