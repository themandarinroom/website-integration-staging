// The exercises of Levels 1–3, as grouped by the owner (30 Dec 2026). Levels 4 and 5 still use lessons.mjs.
//   sets        published Vocabulary Library sets, in this order; the same text is used once per exercise
//   kind        characters: only the single characters of those sets · words: every item · phrases: the item is one unit
//   characters  a fixed list instead of sets: [character, pinyin]
//   cover, art  the picture is the saved cover of the first set (or of `cover`); `art` is the site's own picture for a set
//               without a saved cover, the same one its Vocabulary card shows
// Pure: the page passes in the published sets. The engines never see this file.
import {fromCharacter, fromPhrase, fromVocabularyItem, fromWord, collect} from './content.mjs';

export const EXERCISES = Object.freeze([
  {level: 1, id: 'numbers', name: 'Numbers', chinese: '数字', kind: 'characters', sets: ['prep-numbers'], art: 'assets/vocabulary-covers/numbers.webp'},
  {level: 1, id: 'nature', name: 'Nature', chinese: '自然', kind: 'characters', sets: ['year1-nature-i', 'year2-nature-ii', 'year3-nature-iii']},
  {level: 1, id: 'animals', name: 'Pets & Chinese Zodiac', chinese: '宠物和生肖', kind: 'characters', sets: ['year1-pets', 'year2-chinese-zodiac']},
  {level: 1, id: 'pronouns', name: 'Pronouns & Gender', chinese: '人称和性别', kind: 'characters', cover: 'year2-personal-pronouns',
    characters: [['你', 'ni'], ['您', 'nin'], ['我', 'wo'], ['他', 'ta'], ['她', 'ta'], ['它', 'ta'], ['男', 'nan'], ['女', 'nü']]},
  {level: 2, id: 'family', name: 'Family', chinese: '家庭', kind: 'words', sets: ['year2-family'], art: 'assets/vocabulary-covers/family.webp'},
  {level: 2, id: 'colours', name: 'Colours', chinese: '颜色', kind: 'words', sets: ['prep-colours-i', 'year1-colours-ii']},
  {level: 2, id: 'fruit', name: 'Fruit', chinese: '水果', kind: 'words', sets: ['year3-fruit', 'year3-fruit-ii']},
  {level: 2, id: 'food', name: 'Food', chinese: '食物', kind: 'words', sets: ['year3-food-i', 'year3-food-ii']},
  {level: 2, id: 'countries', name: 'Countries', chinese: '国家', kind: 'words', sets: ['year5-countries', 'year5-countries-ii', 'year5-countries-iii']},
  {level: 2, id: 'australia', name: 'Australian States and Territories', chinese: '澳大利亚各州和直辖区', kind: 'words', sets: ['year4-australian-states']},
  {level: 3, id: 'festivals', name: 'Chinese New Year & Christmas', chinese: '春节和圣诞节', kind: 'phrases', sets: ['year5-chinese-new-year-iii', 'year6-christmas-iii']}
].map(Object.freeze));

export const exercisesFor = level => EXERCISES.filter(e => e.level === level);
export const findExercise = (level, id) => EXERCISES.find(e => e.level === level && e.id === id) || null;

export const coverOf = (exercise, vocabulary = []) => vocabulary.find(s => s.id === (exercise.cover || exercise.sets[0]))?.coverImage || exercise.art || '';

/** {lessons, skipped, missing}: `missing` lists sets that are not published. `vocabulary` = [{id, items: [{id, chinese, pinyin}]}]. */
export function buildExercise(exercise, vocabulary = []) {
  if (exercise.characters) return {...pick(exercise, exercise.characters.map(([c, p]) => fromCharacter(c, p, `list:${exercise.id}`))), missing: []};
  const sets = exercise.sets.map(id => [id, vocabulary.find(s => s.id === id)]);
  const make = {characters: fromVocabularyItem, words: fromWord, phrases: fromPhrase}[exercise.kind];
  return {...pick(exercise, sets.flatMap(([id, set]) => (set?.items || []).map(item => make(item, id)))), missing: sets.filter(([, set]) => !set).map(([id]) => id)};
}
function pick({level}, results) {
  const {levels, skipped} = collect(results);
  return {lessons: levels[level], skipped};
}
