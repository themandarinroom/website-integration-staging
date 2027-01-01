// Animals: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). The owner's pictures are group sheets of five: `sheet` is the owner's file, `cell` the place
// in it (0 the radical, 1 to 4 the examples); scripts/radicals/build-pictures.mjs cuts them into the web copies (`asset`).
const picture = (folder, cell, name, sheet = `${folder}.png`) => Object.freeze({sheet, cell, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: which strokes are coloured, where the stroke data names another part of the character as its radical.
const example = (folder, cell, hanzi, pinyin, english, name, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, cell, name), ...more});
const sourceFolder = 'Radicals_Animals';
export const CONTENT = Object.freeze({
  dog: Object.freeze({
    hanzi: '犬', pinyin: 'quan zi pang', name: '犬字旁', english: 'Dog', variant: Object.freeze({from: '犬', to: '犭', play: true}),
    sourceFolder, picture: picture('dog', 0, 'dog'),
    examples: Object.freeze([
      example('dog', 1, '狗', 'gou', 'dog', 'puppy'), example('dog', 2, '猫', 'mao', 'cat', 'cat'),
      example('dog', 3, '哭', 'ku', 'cry', 'cry', {radicalStrokes: [6, 7, 8, 9]}), example('dog', 4, '默', 'mo', 'silent', 'silent', {radicalStrokes: [12, 13, 14, 15]})
    ]),
    note: 'Characters with 犬 or 犭 are often related to dogs or other animals.'
  }),
  insect: Object.freeze({
    hanzi: '虫', pinyin: 'chong zi pang', name: '虫字旁', english: 'Insect',
    sourceFolder, picture: picture('insect', 0, 'insect'),
    examples: Object.freeze([
      example('insect', 1, '虹', 'hong', 'rainbow', 'rainbow'), example('insect', 2, '蛇', 'she', 'snake', 'snake'),
      example('insect', 3, '蚊', 'wen', 'mosquito', 'mosquito'), example('insect', 4, '虾', 'xia', 'prawn', 'shrimp')
    ]),
    note: 'Characters with 虫 are often related to insects or other small creatures.'
  }),
  bird: Object.freeze({
    hanzi: '鸟', pinyin: 'niao zi pang', name: '鸟字旁', english: 'Bird',
    sourceFolder, picture: picture('bird', 0, 'bird'),
    examples: Object.freeze([
      example('bird', 1, '鸡', 'ji', 'chicken', 'chicken'), example('bird', 2, '鸭', 'ya', 'duck', 'duck'),
      example('bird', 3, '鹅', 'e', 'goose', 'goose'), example('bird', 4, '鹰', 'ying', 'eagle', 'eagle')
    ]),
    note: 'Characters with 鸟 are often related to birds.'
  }),
  fish: Object.freeze({
    hanzi: '鱼', pinyin: 'yu zi pang', name: '鱼字旁', english: 'Fish',
    sourceFolder, picture: picture('fish', 0, 'fish'),
    examples: Object.freeze([
      example('fish', 1, '鲨', 'sha', 'shark', 'shark'), example('fish', 2, '鲸', 'jing', 'whale', 'whale'),
      example('fish', 3, '鲑', 'gui', 'salmon', 'salmon'), example('fish', 4, '鲜', 'xian', 'fresh', 'fresh')
    ]),
    note: 'Characters with 鱼 are often related to fish or sea animals.'
  }),
  horse: Object.freeze({
    hanzi: '马', pinyin: 'ma zi pang', name: '马字旁', english: 'Horse',
    sourceFolder, picture: picture('horse', 0, 'horse'),
    examples: Object.freeze([
      example('horse', 1, '骑', 'qi', 'ride', 'ride'), example('horse', 2, '妈', 'ma', 'mum', 'mum', {radicalStrokes: [3, 4, 5]}), // 马 gives the sound
      example('horse', 3, '驴', 'lü', 'donkey', 'donkey'), example('horse', 4, '驰', 'chi', 'gallop', 'gallop')
    ]),
    note: 'Characters with 马 are often related to horses.'
  }),
  ox: Object.freeze({
    hanzi: '牛', pinyin: 'niu zi pang', name: '牛字旁', english: 'Ox', variant: Object.freeze({from: '牛', to: '牜', cutFrom: '物', strokes: 4, play: true}), // the source has no 牜 of its own
    sourceFolder, picture: picture('ox', 0, 'ox'),
    examples: Object.freeze([
      example('ox', 1, '牢', 'lao', 'jail', 'jail', {picture: picture('ox', 1, 'jail', 'Watercolor cattle and jail stickers.png')}), example('ox', 2, '牵', 'qian', 'lead', 'lead', {radicalStrokes: [5, 6, 7, 8]}), // 牢: jail, with its own sheet (owner)
      example('ox', 3, '物', 'wu', 'things', 'things'), example('ox', 4, '牧', 'mu', 'herd', 'herd')
    ]),
    note: 'Characters with 牛 or 牜 are often related to cattle.'
  })
});
