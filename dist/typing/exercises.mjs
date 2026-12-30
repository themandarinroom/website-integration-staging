// The exercises of Levels 1–4, as grouped by the owner (30 Dec 2026). Level 5 still uses lessons.mjs.
//   sets        published Vocabulary Library sets, in this order; the same text is used once per exercise
//   kind        characters: only the single characters of those sets · words: every item · phrases: the item is one unit
//               sentences: the full sentences; `units` = the owner's bonus words by sentence, `mark` = final mark to add
//   characters  a fixed list instead of sets: [character, pinyin, English]
//   test        for testers: not on the cards, and only where diagnostics are allowed (never on the public website)
//   cover, art  the picture is the saved cover of the first set (or of `cover`); `art` is the site's own picture for a set
//               without a saved cover, the same one its Vocabulary card shows
// Pure: the page passes in the published sets. The engines never see this file.
import {LESSONS} from './lessons.mjs';
import {fromCharacter, fromPhrase, fromSentence, fromVocabularyItem, fromWord, collect} from './content.mjs';

const MAY_I = ['可以', '我可以'];

export const EXERCISES = Object.freeze([
  {level: 1, id: 'numbers', name: 'Numbers', chinese: '数字', kind: 'characters', sets: ['prep-numbers'], art: 'assets/vocabulary-covers/numbers.webp'},
  {level: 1, id: 'nature', name: 'Nature', chinese: '自然', kind: 'characters', sets: ['year1-nature-i', 'year2-nature-ii', 'year3-nature-iii']},
  {level: 1, id: 'animals', name: 'Pets & Chinese Zodiac', chinese: '宠物和生肖', kind: 'characters', sets: ['year1-pets', 'year2-chinese-zodiac']},
  {level: 1, id: 'pronouns', name: 'Pronouns & Gender', chinese: '人称和性别', kind: 'characters', cover: 'year2-personal-pronouns',
    characters: [['你', 'ni', 'you'], ['您', 'nin', 'you (polite)'], ['我', 'wo', 'I'], ['他', 'ta', 'he'], ['她', 'ta', 'she'], ['它', 'ta', 'it'], ['男', 'nan', 'male'], ['女', 'nü', 'female']]},
  {level: 2, id: 'family', name: 'Family', chinese: '家庭', kind: 'words', sets: ['year2-family'], art: 'assets/vocabulary-covers/family.webp'},
  {level: 2, id: 'colours', name: 'Colours', chinese: '颜色', kind: 'words', sets: ['prep-colours-i', 'year1-colours-ii']},
  {level: 2, id: 'fruit', name: 'Fruit', chinese: '水果', kind: 'words', sets: ['year3-fruit', 'year3-fruit-ii']},
  {level: 2, id: 'food', name: 'Food', chinese: '食物', kind: 'words', sets: ['year3-food-i', 'year3-food-ii']},
  {level: 2, id: 'countries', name: 'Countries', chinese: '国家', kind: 'words', sets: ['year5-countries', 'year5-countries-ii', 'year5-countries-iii']},
  {level: 2, id: 'australia', name: 'Australian States and Territories', chinese: '澳大利亚各州和直辖区', kind: 'words', sets: ['year4-australian-states']},
  {level: 3, id: 'festivals', name: 'Chinese New Year & Christmas', chinese: '春节和圣诞节', kind: 'phrases', sets: ['year5-chinese-new-year-iii', 'year6-christmas-iii']},
  {level: 4, id: 'how-are-you', name: 'How Are You?', chinese: '你好吗', kind: 'sentences', sets: ['year2-how-are-you'],
    units: {'我很好。': ['很好'], '我不好。': ['不好'], '我马马虎虎。': ['马马虎虎']}},
  {level: 4, id: 'age', name: 'Age', chinese: '年龄', kind: 'sentences', sets: ['year3-age'], art: 'assets/vocabulary-covers/age.webp',
    units: {'你几岁？': ['几岁'], '我两岁。': ['两岁'], '我八岁。': ['八岁'], '我九岁。': ['九岁'], '我十岁。': ['十岁']}},
  {level: 4, id: 'permission', name: 'Asking Permission', chinese: '我可以……吗？', kind: 'sentences', sets: ['year3-classroom-communication-ii'],
    units: {'我可以去厕所吗？': [...MAY_I, '厕所', '去厕所'], '我可以喝水吗？': [...MAY_I, '喝水'], '我可以出去吗？': [...MAY_I, '出去'], '我可以进来吗？': [...MAY_I, '进来'],
      '我可以试试吗？': [...MAY_I, '试试'], '我可以借一支铅笔吗？': [...MAY_I, '铅笔', '一支铅笔', '借一支铅笔']}},
  {level: 4, id: 'classroom', name: 'Classroom Communication', chinese: '课堂用语', kind: 'sentences', sets: ['year2-classroom-communication-i'], mark: '。',
    units: {'我懂了。': ['懂了'], '我不懂。': ['不懂'], '我知道。': ['知道'], '我不知道。': ['知道', '不知道'], '请帮我。': ['帮我'], '我做完了。': ['做完', '做完了']}},
  {level: 4, id: 'sample', name: 'Test sentences', chinese: '测试句', test: true}
].map(Object.freeze));

export const exercisesFor = level => EXERCISES.filter(e => e.level === level && !e.test);
export const findExercise = (level, id) => EXERCISES.find(e => e.level === level && e.id === id) || null;

export const coverOf = (exercise, vocabulary = []) => vocabulary.find(s => s.id === (exercise.cover || exercise.sets[0]))?.coverImage || exercise.art || '';

/** {lessons, skipped, missing}: `missing` lists sets that are not published. `vocabulary` = [{id, items: [{id, chinese, pinyin}]}]. */
export function buildExercise(exercise, vocabulary = []) {
  if (exercise.test) return {lessons: LESSONS[exercise.level], skipped: [], missing: []};
  if (exercise.characters) return {...pick(exercise, exercise.characters.map(([c, p, english]) => withEnglish(fromCharacter(c, p, `list:${exercise.id}`), english))), missing: []};
  const sets = exercise.sets.map(id => [id, vocabulary.find(s => s.id === id)]);
  const make = {characters: fromVocabularyItem, words: fromWord, phrases: fromPhrase, sentences: (item, id) => fromSentence(item, id, exercise)}[exercise.kind];
  return {...pick(exercise, sets.flatMap(([id, set]) => (set?.items || []).map(item => withEnglish(make(item, id), item.english)))), missing: sets.filter(([, set]) => !set).map(([id]) => id)};
}
const withEnglish = (result, english) => result.lesson ? {...result, lesson: {...result.lesson, english: String(english || '').trim()}} : result;
function pick({level}, results) {
  const {levels, skipped} = collect(results);
  return {lessons: levels[level], skipped};
}
