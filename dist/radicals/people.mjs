// People & Body: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). The owner's pictures are group sheets of five: `sheet` is the owner's file, `cell` the place
// in it (0 the radical, 1 to 4 the examples); scripts/radicals/build-pictures.mjs cuts them into the web copies (`asset`).
const picture = (folder, cell, name, sheet = `${folder}.png`) => Object.freeze({sheet, cell, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: which strokes are coloured, where the stroke data names another part, or only one of several: every 人 in
// 从, every 心 in 蕊 and every 月 in 朋 is coloured, as both 木 in 林 (owner).
const example = (folder, cell, hanzi, pinyin, english, name, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, cell, name, more.sheet), ...(more.radicalStrokes && {radicalStrokes: more.radicalStrokes})});
const sourceFolder = 'Radicals_People_Body_Transparent_PNG_Sheets';
const MOUTH = 'Watercolor singer and children stickers.png'; // the owner's second sheet, with larger pictures
export const CONTENT = Object.freeze({
  person: Object.freeze({
    hanzi: '人', pinyin: 'ren zi pang', name: '人字旁', english: 'Person', variant: Object.freeze({from: '人', to: '亻', play: true}),
    sourceFolder, picture: picture('person', 0, 'person'),
    examples: Object.freeze([
      example('person', 1, '你', 'ni', 'you', 'you'), example('person', 2, '他', 'ta', 'he', 'he'),
      example('person', 3, '休', 'xiu', 'rest', 'rest'), example('person', 4, '从', 'cong', 'follow', 'follow', {radicalStrokes: [0, 1, 2, 3]})
    ]),
    note: 'Characters with 人 or 亻 are often related to people.'
  }),
  woman: Object.freeze({
    hanzi: '女', pinyin: 'nü zi pang', name: '女字旁', english: 'Female',
    sourceFolder, picture: picture('woman', 0, 'woman', 'female.png'),
    examples: Object.freeze([
      example('woman', 1, '妈', 'ma', 'mum', 'mum', {sheet: 'female.png'}), example('woman', 2, '姐', 'jie', 'older sister', 'older-sister', {sheet: 'female.png'}),
      example('woman', 3, '妹', 'mei', 'younger sister', 'younger-sister', {sheet: 'female.png'}), example('woman', 4, '安', 'an', 'peace', 'safe', {sheet: 'female.png', radicalStrokes: [3, 4, 5]})
    ]),
    note: 'Characters with 女 are often related to women or girls.'
  }),
  mouth: Object.freeze({
    hanzi: '口', pinyin: 'kou zi pang', name: '口字旁', english: 'Mouth',
    sourceFolder, picture: picture('mouth', 0, 'mouth', MOUTH),
    examples: Object.freeze([
      example('mouth', 1, '吃', 'chi', 'eat', 'eat', {sheet: MOUTH}), example('mouth', 2, '喝', 'he', 'drink', 'drink', {sheet: MOUTH}),
      example('mouth', 3, '唱', 'chang', 'sing', 'sing', {sheet: MOUTH}), example('mouth', 4, '和', 'he', 'harmony', 'harmony', {sheet: MOUTH})
    ]),
    note: 'Characters with 口 are often related to the mouth or speaking.'
  }),
  heart: Object.freeze({
    hanzi: '心', pinyin: 'xin zi pang', name: '心字旁', english: 'Heart', variant: Object.freeze({from: '心', to: '忄', play: true}),
    sourceFolder, picture: picture('heart', 0, 'heart'),
    examples: Object.freeze([
      example('heart', 1, '快', 'kuai', 'fast', 'fast'), example('heart', 2, '怕', 'pa', 'afraid', 'afraid'),
      example('heart', 3, '想', 'xiang', 'think', 'think'), example('heart', 4, '蕊', 'rui', 'stamen', 'stamen', {radicalStrokes: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]})
    ]),
    note: 'Characters with 心 or 忄 are often related to feelings or thoughts.'
  }),
  hand: Object.freeze({
    hanzi: '手', pinyin: 'shou zi pang', name: '手字旁', english: 'Hand', variant: Object.freeze({from: '手', to: '扌', play: true}),
    sourceFolder, picture: picture('hand', 0, 'hand'),
    examples: Object.freeze([
      example('hand', 1, '打', 'da', 'hit', 'hit'), example('hand', 2, '拍', 'pai', 'clap', 'clap'),
      example('hand', 3, '拿', 'na', 'hold', 'hold'), example('hand', 4, '掌', 'zhang', 'palm', 'palm')
    ]),
    note: 'Characters with 手 or 扌 are often related to hands or actions.'
  }),
  moon: Object.freeze({
    hanzi: '月', pinyin: 'yue zi pang', name: '月字旁', english: 'Moon',
    sourceFolder, picture: picture('moon', 0, 'moon'),
    examples: Object.freeze([
      example('moon', 1, '肩', 'jian', 'shoulder', 'shoulder'), example('moon', 2, '膝', 'xi', 'knee', 'knee'),
      example('moon', 3, '朋', 'peng', 'friend', 'friend', {radicalStrokes: [0, 1, 2, 3, 4, 5, 6, 7]}), example('moon', 4, '明', 'ming', 'bright', 'bright', {radicalStrokes: [4, 5, 6, 7]})
    ]),
    note: 'Characters with 月 are often related to the body or the moon.'
  })
});
