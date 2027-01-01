// The 36 radicals in six groups (owner brief, 1 January 2027): content, order and group names. Data only.
// 犬 instead of 犭, 人 心 手 instead of 亻 忄 扌, and 言 食 金 刀 instead of 讠 饣 钅 刂: owner, 1 January 2027.
// A radical opens when its learning page is complete: set `open` to true and add its content to the group's file
// (people.mjs, nature.mjs, animals.mjs, everyday.mjs, sky.mjs, shapes.mjs). Its card, its place in the switcher, its address and its tab title all follow from here.
const group = (id, name, ...radicals) => Object.freeze({id, name, radicals: Object.freeze(radicals.map(([hanzi, slug, open = false]) => Object.freeze({hanzi, slug, open, groupId: id})))});
export const RADICAL_GROUPS = Object.freeze([
  group('people', 'People & Body', ['人', 'person', true], ['女', 'woman', true], ['口', 'mouth', true], ['心', 'heart', true], ['手', 'hand', true], ['月', 'moon', true]),
  group('nature', 'Nature', ['氵', 'water', true], ['木', 'wood', true], ['艹', 'grass', true], ['火', 'fire', true], ['山', 'mountain', true], ['土', 'earth', true]),
  group('animals', 'Animals', ['犬', 'dog', true], ['虫', 'insect', true], ['鸟', 'bird', true], ['鱼', 'fish', true], ['马', 'horse', true], ['牛', 'ox', true]),
  group('everyday', 'Everyday Life', ['言', 'speech', true], ['食', 'food', true], ['金', 'metal', true], ['纟', 'thread', true], ['王', 'jade', true], ['刀', 'knife', true]),
  group('sky', 'Sky & Movement', ['日', 'sun', true], ['雨', 'rain', true], ['足', 'foot', true], ['辶', 'movement', true], ['走', 'walk', true], ['彳', 'step', true]),
  group('shapes', 'Shapes & Structures', ['大', 'big', true], ['小', 'small', true], ['囗', 'enclosure', true], ['宀', 'roof', true], ['门', 'door', true], ['目', 'eye', true])
]);
export const RADICALS_PATH = '/hanzi/basics/radicals';
export const RADICALS = Object.freeze(RADICAL_GROUPS.flatMap(g => g.radicals));
export const OPEN_RADICALS = Object.freeze(RADICALS.filter(r => r.open));
export const radicalHref = slug => `#${RADICALS_PATH}/${slug}`;
export const radicalPage = slug => `hanzi-radical-${slug}`;
