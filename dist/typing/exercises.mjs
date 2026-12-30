// The exercises of all five levels, as grouped and approved by the owner (30 Dec 2026).
//   sets        published Vocabulary Library sets, in this order; the same text is used once per exercise
//   kind        characters: only the single characters of those sets · words: every item · phrases: the item is one unit
//               `only` = the phrases the owner chose from those sets; `units` = more bonus words by phrase
//               sentences: the full sentences; `units` = the owner's bonus words by sentence, `mark` = final mark to add
//   characters  a fixed list instead of sets: [character, pinyin, English]
//   lines       a short text approved by the owner: [text, pinyin, English, bonus words] by line
//   test        for testers: not on the cards, and only where diagnostics are allowed (never on the public website)
//   cover, art  the picture is the saved cover of the first set (or of `cover`); `art` is the site's own picture for a set
//               without a saved cover, the same one its Vocabulary card shows
// Pure: the page passes in the published sets. The engines never see this file.
import {LESSONS} from './lessons.mjs';
import {fromCharacter, fromLine, fromPhrase, fromSentence, fromVocabularyItem, fromWord, collect} from './content.mjs';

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
  {level: 3, id: 'classroom-routines', name: 'Classroom Routines', chinese: '课堂常规', kind: 'phrases', sets: ['prep-classroom-routines-i', 'year1-classroom-routines-ii', 'year2-classroom-routines-iii'],
    only: ['站起来', '听我说', '看这里', '放下手', '跟我读', '打开书', '合上书', '再说一遍', '保持安静', '收拾东西', '等一下'], units: {'合上书': ['合上']}}, // the page keyboard offers 合上 + 书
  {level: 3, id: 'greetings-manners', name: 'Greetings & Manners', chinese: '问候与礼貌用语', kind: 'phrases', sets: ['prep-greetings-manners-i', 'year1-greetings-manners-ii', 'year2-greetings-manners-iii'],
    only: ['不客气', '早上好', '上午好', '下午好', '晚上好', '对不起', '没关系', '不好意思', '打扰一下']},
  {level: 4, id: 'how-are-you', name: 'How Are You?', chinese: '你好吗', kind: 'sentences', sets: ['year2-how-are-you'],
    units: {'我很好。': ['很好'], '我不好。': ['不好'], '我马马虎虎。': ['马马虎虎']}},
  {level: 4, id: 'age', name: 'Age', chinese: '年龄', kind: 'sentences', sets: ['year3-age'], art: 'assets/vocabulary-covers/age.webp',
    units: {'你几岁？': ['几岁'], '我两岁。': ['两岁'], '我八岁。': ['八岁'], '我九岁。': ['九岁'], '我十岁。': ['十岁']}},
  {level: 4, id: 'permission', name: 'Asking Permission', chinese: '我可以……吗？', kind: 'sentences', sets: ['year3-classroom-communication-ii'],
    units: {'我可以去厕所吗？': [...MAY_I, '厕所', '去厕所'], '我可以喝水吗？': [...MAY_I, '喝水'], '我可以出去吗？': [...MAY_I, '出去'], '我可以进来吗？': [...MAY_I, '进来'],
      '我可以试试吗？': [...MAY_I, '试试'], '我可以借一支铅笔吗？': [...MAY_I, '铅笔', '一支铅笔', '借一支铅笔']}},
  {level: 4, id: 'classroom', name: 'Classroom Communication', chinese: '课堂用语', kind: 'sentences', sets: ['year2-classroom-communication-i'], mark: '。',
    units: {'我懂了。': ['懂了'], '我不懂。': ['不懂'], '我知道。': ['知道'], '我不知道。': ['知道', '不知道'], '请帮我。': ['帮我'], '我做完了。': ['做完', '做完了']}},
  {level: 4, id: 'sample', name: 'Test sentences', chinese: '测试句', test: true},
  {level: 5, id: 'about-me', name: 'About Me', chinese: '自我介绍', cover: 'year6-leisure-i', lines: [
      ['大家好！', 'da jia hao', 'Hello, everyone!', ['大家']],
      ['我叫安娜。', 'wo jiao an na', 'My name is Anna.', ['我叫', '安娜']],
      ['我今年十一岁。', 'wo jin nian shi yi sui', 'I am eleven years old this year.', ['今年', '我今年', '十一', '十一岁']],
      ['我是澳大利亚人。', 'wo shi ao da li ya ren', 'I am Australian.', ['我是', '澳大利亚', '澳大利亚人']],
      ['我喜欢画画和游泳。', 'wo xi huan hua hua he you yong', 'I like drawing and swimming.', ['喜欢', '我喜欢', '画画', '游泳']],
      ['你呢？', 'ni ne', 'What about you?', []]
    ]},
  {level: 5, id: 'my-family', name: 'My Family', chinese: '我的家', cover: 'year2-family', art: 'assets/vocabulary-covers/family.webp', lines: [
      ['我家有五个人：', 'wo jia you wu ge ren', 'There are five people in my family:', ['我家', '五个', '五个人']],
      ['爸爸、妈妈、哥哥、妹妹和我。', 'ba ba ma ma ge ge mei mei he wo', 'Dad, Mum, my big brother, my little sister and me.', ['爸爸', '妈妈', '哥哥', '妹妹']],
      ['爸爸喜欢做饭。', 'ba ba xi huan zuo fan', 'Dad likes cooking.', ['爸爸', '喜欢', '做饭']],
      ['妈妈喜欢读书。', 'ma ma xi huan du shu', 'Mum likes reading.', ['妈妈', '喜欢', '读书']],
      ['我们有一只小狗。', 'wo men you yi zhi xiao gou', 'We have a little dog.', ['我们', '一只', '小狗', '一只小狗']],
      ['它很可爱！', 'ta hen ke ai', 'It is very cute!', ['可爱', '很可爱']]
    ]},
  {level: 5, id: 'my-favourite-food', name: 'My Favourite Food', chinese: '我喜欢的食物', cover: 'year3-food-i', lines: [
      ['我喜欢吃水果。', 'wo xi huan chi shui guo', 'I like eating fruit.', ['喜欢', '我喜欢', '水果', '吃水果']],
      ['我喜欢苹果、草莓和西瓜。', 'wo xi huan ping guo cao mei he xi gua', 'I like apples, strawberries and watermelon.', ['喜欢', '我喜欢', '苹果', '草莓', '西瓜']],
      ['弟弟不喜欢香蕉。', 'di di bu xi huan xiang jiao', "My little brother doesn't like bananas.", ['弟弟', '喜欢', '不喜欢', '香蕉']],
      ['他喜欢吃冰淇淋和巧克力。', 'ta xi huan chi bing qi lin he qiao ke li', 'He likes eating ice cream and chocolate.', ['喜欢', '他喜欢', '冰淇淋', '巧克力']],
      ['我们都喜欢喝果汁！', 'wo men dou xi huan he guo zhi', 'We both like drinking juice!', ['我们', '喜欢', '果汁', '喝果汁']],
      ['你喜欢吃什么？', 'ni xi huan chi shen me', 'What do you like to eat?', ['喜欢', '你喜欢', '什么', '吃什么']]
    ]},
  {level: 5, id: 'chinese-new-year', name: 'Chinese New Year', chinese: '过春节', cover: 'year5-chinese-new-year-i', lines: [
      ['春节到了！', 'chun jie dao le', 'Chinese New Year is here!', ['春节', '到了']],
      ['我们吃饺子和年糕。', 'wo men chi jiao zi he nian gao', 'We eat dumplings and New Year cake.', ['我们', '饺子', '吃饺子', '年糕']],
      ['爸爸妈妈给我红包。', 'ba ba ma ma gei wo hong bao', 'Mum and Dad give me a red envelope.', ['爸爸', '妈妈', '爸爸妈妈', '给我', '红包']],
      ['我和姐姐看舞龙、舞狮。', 'wo he jie jie kan wu long wu shi', 'My big sister and I watch the dragon dance and the lion dance.', ['姐姐', '舞龙', '看舞龙', '舞狮']],
      ['我说：“新年快乐！恭喜发财！”', 'wo shuo xin nian kuai le gong xi fa cai', 'I say, “Happy New Year! Wishing you prosperity!”', ['新年', '快乐', '新年快乐', '恭喜', '发财', '恭喜发财']]
    ]}
].map(Object.freeze));

export const exercisesFor = level => EXERCISES.filter(e => e.level === level && !e.test);
export const findExercise = (level, id) => EXERCISES.find(e => e.level === level && e.id === id) || null;

export const coverOf = (exercise, vocabulary = []) => vocabulary.find(s => s.id === (exercise.cover || exercise.sets[0]))?.coverImage || exercise.art || '';

/** {lessons, skipped, missing}: `missing` lists sets that are not published. `vocabulary` = [{id, items: [{id, chinese, pinyin}]}]. */
export function buildExercise(exercise, vocabulary = []) {
  if (exercise.test) return {lessons: LESSONS, skipped: [], missing: []};
  if (exercise.characters) return {...pick(exercise, exercise.characters.map(([c, p, english]) => withEnglish(fromCharacter(c, p, `list:${exercise.id}`), english))), missing: []};
  if (exercise.lines) return {...pick(exercise, exercise.lines.map(([text, pinyin, english, units]) => withEnglish(fromLine(text, pinyin, units, `text:${exercise.id}`), english))), missing: []};
  const sets = exercise.sets.map(id => [id, vocabulary.find(s => s.id === id)]);
  const make = {characters: fromVocabularyItem, words: fromWord, phrases: (item, id) => fromPhrase(item, id, exercise.units), sentences: (item, id) => fromSentence(item, id, exercise)}[exercise.kind];
  return {...pick(exercise, sets.flatMap(([id, set]) => (set?.items || []).filter(item => !exercise.only || exercise.only.includes(String(item.chinese || '').trim())).map(item => withEnglish(make(item, id), item.english)))), missing: sets.filter(([, set]) => !set).map(([id]) => id)};
}
const withEnglish = (result, english) => result.lesson ? {...result, lesson: {...result.lesson, english: String(english || '').trim()}} : result;
function pick({level}, results) {
  const {levels, skipped} = collect(results);
  return {lessons: levels[level], skipped};
}
