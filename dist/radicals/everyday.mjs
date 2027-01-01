// Everyday Life: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). The owner's pictures are group sheets of five: `sheet` is the owner's file, `cell` the place
// in it (0 the radical, 1 to 4 the examples); scripts/radicals/build-pictures.mjs cuts them into the web copies (`asset`).
const picture = (folder, cell, name) => Object.freeze({sheet: `${folder}.png`, cell, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: every copy of the radical is coloured. 琴 has two 王; 丝 is two 纟 that share the line below.
const example = (folder, cell, hanzi, pinyin, english, name, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, cell, name), ...more});
const sourceFolder = 'Radicals_Everyday_Life_Transparent_PNG_Sheets';
export const CONTENT = Object.freeze({
  speech: Object.freeze({
    hanzi: '言', pinyin: 'yan zi pang', name: '言字旁', english: 'Speech', variant: Object.freeze({from: '言', to: '讠', play: true}),
    sourceFolder, picture: picture('speech', 0, 'speech'),
    examples: Object.freeze([
      example('speech', 1, '说', 'shuo', 'speak', 'speak'), example('speech', 2, '谢', 'xie', 'thank', 'thank'),
      example('speech', 3, '诗', 'shi', 'poem', 'poem'), example('speech', 4, '警', 'jing', 'police', 'police')
    ]),
    note: 'Characters with 言 or 讠 are often related to speech or language.'
  }),
  food: Object.freeze({
    hanzi: '食', pinyin: 'shi zi pang', name: '食字旁', english: 'Food', variant: Object.freeze({from: '食', to: '饣', play: true}),
    sourceFolder, picture: picture('food', 0, 'food'),
    examples: Object.freeze([
      example('food', 1, '饭', 'fan', 'cooked rice', 'rice'), // not 米 (owner)
      example('food', 0, '餐', 'can', 'meal', 'meal', {picture: Object.freeze({...picture('food', 0, 'meal'), sheet: 'Watercolor breakfast with toast and berries.png'})}), // the owner's own breakfast picture
      example('food', 3, '饿', 'e', 'hungry', 'hungry'), example('food', 2, '饱', 'bao', 'full', 'full')
    ]),
    note: 'Characters with 食 or 饣 are often related to food or eating.'
  }),
  metal: Object.freeze({
    hanzi: '金', pinyin: 'jin zi pang', name: '金字旁', english: 'Metal', variant: Object.freeze({from: '金', to: '钅', play: true}),
    sourceFolder, picture: picture('metal', 0, 'metal'),
    examples: Object.freeze([
      example('metal', 1, '钱', 'qian', 'money', 'money'), example('metal', 2, '锁', 'suo', 'lock', 'lock'),
      example('metal', 3, '钉', 'ding', 'nail', 'nail'), example('metal', 4, '针', 'zhen', 'needle', 'needle')
    ]),
    note: 'Characters with 金 or 钅 are often related to metal.'
  }),
  thread: Object.freeze({
    hanzi: '纟', pinyin: 'jiao si pang', name: '绞丝旁', english: 'Thread', variant: Object.freeze({from: '糸', to: '纟'}),
    sourceFolder, picture: picture('thread', 0, 'thread'),
    examples: Object.freeze([
      example('thread', 1, '红', 'hong', 'red', 'red'), example('thread', 2, '纸', 'zhi', 'paper', 'paper'),
      example('thread', 3, '线', 'xian', 'thread', 'spool'), example('thread', 4, '丝', 'si', 'silk', 'silk', {radicalStrokes: [0, 1, 2, 3, 4]})
    ]),
    note: 'Characters with 纟 are often related to silk, thread or cloth.'
  }),
  jade: Object.freeze({
    hanzi: '王', pinyin: 'wang zi pang', name: '王字旁', english: 'Jade', variant: Object.freeze({from: '玉', to: '王'}),
    sourceFolder, picture: picture('jade', 0, 'jade'),
    examples: Object.freeze([
      example('jade', 1, '球', 'qiu', 'ball', 'ball'), example('jade', 2, '珠', 'zhu', 'pearl', 'pearl'),
      example('jade', 3, '玩', 'wan', 'play', 'play'), example('jade', 4, '琴', 'qin', 'piano', 'piano', {radicalStrokes: [0, 1, 2, 3, 4, 5, 6, 7]})
    ]),
    note: 'Characters with 王 are often related to jade or precious things.'
  }),
  knife: Object.freeze({
    hanzi: '刀', pinyin: 'dao zi pang', name: '刀字旁', english: 'Knife', variant: Object.freeze({from: '刀', to: '刂', play: true}),
    sourceFolder, picture: picture('knife', 0, 'knife'),
    examples: Object.freeze([
      example('knife', 1, '切', 'qie', 'cut', 'cut'), example('knife', 2, '削', 'xiao', 'peel', 'peel'),
      example('knife', 3, '剪', 'jian', 'snip', 'snip'), example('knife', 4, '刃', 'ren', 'blade', 'blade')
    ]),
    note: 'Characters with 刀 or 刂 are often related to knives or cutting.'
  })
});
