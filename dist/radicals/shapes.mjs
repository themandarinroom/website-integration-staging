// Shapes & Structures: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). The owner's pictures are group sheets of five: `sheet` is the owner's file, `cell` the place
// in it (0 the radical, 1 to 4 the examples); scripts/radicals/build-pictures.mjs cuts them into the web copies (`asset`).
const picture = (folder, cell, name) => Object.freeze({sheet: `${folder}.png`, cell, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: the 大 under the first stroke of 天 and at the bottom of 美, and the 小 at the bottom of 乐.
const example = (folder, cell, hanzi, pinyin, english, name, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, cell, name), ...more});
const sourceFolder = 'Radicals_Shapes_Structures_Transparent_PNG_Sheets_v2';
export const CONTENT = Object.freeze({
  big: Object.freeze({
    hanzi: '大', pinyin: 'da zi tou', name: '大字头', english: 'Big',
    sourceFolder, picture: picture('big', 0, 'big'), pictureSize: 'large',
    examples: Object.freeze([
      example('big', 1, '天', 'tian', 'sky', 'sky', {radicalStrokes: [1, 2, 3]}), example('big', 2, '太', 'tai', 'too', 'too'),
      example('big', 3, '美', 'mei', 'beautiful', 'beautiful', {radicalStrokes: [6, 7, 8]}), example('big', 4, '夸', 'kua', 'praise', 'praise')
    ]),
    note: 'Characters with 大 are often related to size or people.'
  }),
  small: Object.freeze({
    hanzi: '小', pinyin: 'xiao zi tou', name: '小字头', english: 'Small',
    sourceFolder, picture: picture('small', 0, 'small'), pictureSize: 'small',
    examples: Object.freeze([
      example('small', 1, '少', 'shao', 'few', 'few'), example('small', 2, '尖', 'jian', 'sharp', 'sharp'),
      example('small', 3, '尘', 'chen', 'dust', 'dust'), example('small', 4, '乐', 'le', 'happy', 'happy', {radicalStrokes: [2, 3, 4]})
    ]),
    note: 'Characters with 小 are often related to small things or amounts.'
  }),
  enclosure: Object.freeze({
    hanzi: '囗', pinyin: 'guo zi kuang', name: '国字框', english: 'Enclosure',
    sourceFolder, picture: picture('enclosure', 0, 'enclosure'),
    examples: Object.freeze([
      example('enclosure', 1, '国', 'guo', 'country', 'country'), example('enclosure', 2, '园', 'yuan', 'garden', 'garden'),
      example('enclosure', 3, '回', 'hui', 'return', 'return'), example('enclosure', 4, '图', 'tu', 'picture', 'picture')
    ]),
    note: 'Characters with 囗 are often related to borders or enclosed places.'
  }),
  roof: Object.freeze({
    hanzi: '宀', pinyin: 'bao gai tou', name: '宝盖头', english: 'Roof',
    sourceFolder, picture: picture('roof', 0, 'roof'),
    examples: Object.freeze([
      example('roof', 1, '家', 'jia', 'home', 'home'), example('roof', 2, '宝', 'bao', 'treasure', 'treasure'),
      example('roof', 3, '室', 'shi', 'room', 'room'), example('roof', 4, '客', 'ke', 'guest', 'guest')
    ]),
    note: 'Characters with 宀 are often related to homes or buildings.'
  }),
  door: Object.freeze({
    hanzi: '门', pinyin: 'men zi kuang', name: '门字框', english: 'Door',
    sourceFolder, picture: picture('door', 0, 'door'),
    examples: Object.freeze([
      example('door', 1, '问', 'wen', 'ask', 'ask'), example('door', 2, '闪', 'shan', 'flash', 'flash'),
      example('door', 3, '闷', 'men', 'stuffy', 'stuffy'), example('door', 4, '闭', 'bi', 'close', 'close')
    ]),
    note: 'Characters with 门 are often related to doors or openings.'
  }),
  eye: Object.freeze({
    hanzi: '目', pinyin: 'mu zi pang', name: '目字旁', english: 'Eye',
    sourceFolder, picture: picture('eye', 0, 'eye'),
    examples: Object.freeze([
      example('eye', 1, '眼', 'yan', 'eye', 'eyes'), example('eye', 2, '睡', 'shui', 'sleep', 'sleep'),
      example('eye', 3, '眉', 'mei', 'eyebrow', 'eyebrow'), example('eye', 4, '看', 'kan', 'look', 'look')
    ]),
    note: 'Characters with 目 are often related to eyes or seeing.'
  })
});
