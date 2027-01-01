// Nature: the learning content of each open radical. One record gives one complete Radical Explorer page.
// Pinyin has no tones (owner). pictures: `source` is the owner's file name, `asset` the web copy made by
// scripts/radicals/build-pictures.mjs. `variant` only where the radical differs from its original form.
const picture = (folder, name) => Object.freeze({source: `${name}.png`, asset: `assets/hanzi/radicals/${folder}/${name}.webp`, width: 640, height: 427});
// radicalStrokes: which strokes are coloured, where it is more than the one radical part named in the stroke data.
const example = (folder, hanzi, pinyin, english, file, more = {}) => Object.freeze({hanzi, pinyin, english, picture: picture(folder, file), ...more});
export const CONTENT = Object.freeze({
  water: Object.freeze({
    hanzi: '氵', pinyin: 'san dian shui', name: '三点水', english: 'Water', variant: Object.freeze({from: '水', to: '氵'}),
    sourceFolder: 'Radicals_Water_Transparent_PNG', picture: picture('water', 'water'),
    examples: Object.freeze([
      example('water', '河', 'he', 'river', 'river'), example('water', '湖', 'hu', 'lake', 'lake'),
      example('water', '海', 'hai', 'sea', 'sea'), example('water', '洗', 'xi', 'wash', 'wash')
    ]),
    note: 'Characters with 氵 are often related to water or liquids.'
  }),
  wood: Object.freeze({
    hanzi: '木', pinyin: 'mu zi pang', name: '木字旁', english: 'Wood', // 木 keeps its form, so no variant is shown
    sourceFolder: 'Radicals_Wood_Transparent_PNG', picture: picture('wood', 'wood'),
    examples: Object.freeze([
      example('wood', '树', 'shu', 'tree', 'tree'), example('wood', '林', 'lin', 'woods', 'woods', {radicalStrokes: [0, 1, 2, 3, 4, 5, 6, 7]}), // both 木 (owner)
      example('wood', '桃', 'tao', 'peach', 'peach'), example('wood', '桥', 'qiao', 'bridge', 'bridge')
    ]),
    note: 'Characters with 木 are often related to trees or wood.'
  }),
  grass: Object.freeze({
    hanzi: '艹', pinyin: 'cao zi tou', name: '草字头', english: 'Grass', variant: Object.freeze({from: '艸', to: '艹'}),
    sourceFolder: 'Radicals_Grass_Transparent_PNG', picture: picture('grass', 'grass_radical'),
    examples: Object.freeze([
      example('grass', '花', 'hua', 'flower', 'flower'), example('grass', '草', 'cao', 'grass', 'grass'),
      example('grass', '茶', 'cha', 'tea', 'tea'), example('grass', '菜', 'cai', 'vegetables', 'vegetables')
    ]),
    note: 'Characters with 艹 are often related to plants.'
  }),
  fire: Object.freeze({
    hanzi: '火', pinyin: 'huo zi pang', name: '火字旁', english: 'Fire',
    sourceFolder: 'Radicals_Fire_Transparent_PNG', picture: picture('fire', 'fire'),
    examples: Object.freeze([
      example('fire', '灯', 'deng', 'lamp', 'lamp'), example('fire', '烧', 'shao', 'burn', 'burn'),
      example('fire', '炒', 'chao', 'stir-fry', 'stirfry'), example('fire', '灭', 'mie', 'extinguish', 'extinguish')
    ]),
    note: 'Characters with 火 are often related to fire or heat.'
  }),
  mountain: Object.freeze({
    hanzi: '山', pinyin: 'shan zi pang', name: '山字旁', english: 'Mountain',
    sourceFolder: 'Radicals_Mountain_Transparent_PNG', picture: picture('mountain', 'mountain'),
    examples: Object.freeze([
      example('mountain', '岛', 'dao', 'island', 'island'), example('mountain', '峰', 'feng', 'peak', 'peak'),
      example('mountain', '岩', 'yan', 'rock', 'rock'), example('mountain', '峡', 'xia', 'gorge', 'gorge')
    ]),
    note: 'Characters with 山 are often related to mountains or rocks.'
  }),
  earth: Object.freeze({
    hanzi: '土', pinyin: 'tu zi pang', name: '土字旁', english: 'Soil',
    sourceFolder: 'Radicals_Soil_Transparent_PNG', picture: picture('earth', 'soil'),
    examples: Object.freeze([
      example('earth', '地', 'di', 'ground', 'ground'), example('earth', '墨', 'mo', 'ink', 'ink'),
      example('earth', '坐', 'zuo', 'sit', 'sit'), example('earth', '墙', 'qiang', 'wall', 'wall')
    ]),
    note: 'Characters with 土 are often related to soil or the ground.'
  })
});
