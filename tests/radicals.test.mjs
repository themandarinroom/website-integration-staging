// Radicals (owner brief, 1 January 2027): home, Explorer template, Nature (Phases A to C).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {RADICAL_GROUPS, RADICALS, OPEN_RADICALS, radicalHref, radicalPage} from '../dist/radicals/radicals.mjs';
import {CONTENT} from '../dist/radicals/nature.mjs';
import {CONTENT as PEOPLE} from '../dist/radicals/people.mjs';
import {STROKES as PEOPLE_STROKES} from '../dist/radicals/strokes-people.mjs';
import {CONTENT as EVERYDAY} from '../dist/radicals/everyday.mjs';
import {STROKES as EVERYDAY_STROKES} from '../dist/radicals/strokes-everyday.mjs';
import {CONTENT as FORMS} from '../dist/radicals/shapes.mjs';
import {STROKES as FORM_STROKES} from '../dist/radicals/strokes-shapes.mjs';
import {CONTENT as SKY} from '../dist/radicals/sky.mjs';
import {STROKES as SKY_STROKES} from '../dist/radicals/strokes-sky.mjs';
import {CONTENT as ANIMALS} from '../dist/radicals/animals.mjs';
import {STROKES as ANIMAL_STROKES} from '../dist/radicals/strokes-animals.mjs';
import {SHAPES} from '../dist/radicals/radical-shapes.mjs';
import {STROKES} from '../dist/radicals/strokes-nature.mjs';
import {radicalsHomePage, explorerPage} from '../dist/radicals/radicals-view.mjs';
import {VERSION} from '../dist/radicals/version.mjs';
import {basicsPage, HANZI_TITLES} from '../dist/hanzi/hanzi-view.mjs';
import {parseRoute} from '../dist/routing.mjs';
const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const water = RADICALS.find(r => r.slug === 'water'), page = explorerPage(water, CONTENT.water, STROKES);

test('six groups of six, in the owner’s order; addresses are unique', () => {
  assert.deepEqual(RADICAL_GROUPS.map(g => [g.name, g.radicals.map(r => r.hanzi).join('')]), [['People & Body', '人女口心手月'], ['Nature', '氵木艹火山土'],
    ['Animals', '犬虫鸟鱼马牛'], ['Everyday Life', '言食金纟王刀'], ['Sky & Movement', '日雨足辶走彳'], ['Shapes & Structures', '大小囗宀门目']]);
  assert.equal(new Set(RADICALS.map(r => r.hanzi)).size, 36); assert.equal(new Set(RADICALS.map(r => r.slug)).size, 36);
  for (const r of RADICALS) assert(SHAPES[r.hanzi].outlines.length > 1, r.hanzi);
});
test('all 36 radicals are open links', () => {
  assert.deepEqual(OPEN_RADICALS.map(r => r.hanzi), [...'人女口心手月氵木艹火山土犬虫鸟鱼马牛言食金纟王刀日雨足辶走彳大小囗宀门目']);
  const home = radicalsHomePage();
  assert.equal(home.split('class="rad-card').length - 1, 36); assert.equal(home.split('aria-disabled="true"').length - 1, 0);
  assert.deepEqual([...home.matchAll(/<a class="rad-card" href="([^"]+)"/g)].map(m => m[1]), ['person', 'woman', 'mouth', 'heart', 'hand', 'moon', 'water', 'wood', 'grass', 'fire', 'mountain', 'earth', 'dog', 'insect', 'bird', 'fish', 'horse', 'ox', 'speech', 'food', 'metal', 'thread', 'jade', 'knife', 'sun', 'rain', 'foot', 'movement', 'walk', 'step', 'big', 'small', 'enclosure', 'roof', 'door', 'eye'].map(s => `#/hanzi/basics/radicals/${s}`));
  assert(!/<img|san dian shui|Coming soon|<button/.test(home), 'cards show the radical only');
});
test('routes, titles and the entry card', () => {
  assert.equal(parseRoute(radicalHref('water')).page, radicalPage('water')); assert.equal(parseRoute(radicalHref('water') + '/').page, radicalPage('water'));
  for (const s of ['huge', 'nothing']) assert.equal(parseRoute(radicalHref(s)).page, 'hanzi-radicals');
  assert.equal(HANZI_TITLES['hanzi-radical-water'], '氵 · Radicals');
  assert.match(basicsPage(), /<a class="pinyin-nav-card yellow" href="#\/hanzi\/basics\/radicals"><img [^>]*h02-radicals\.webp[^>]*><h2>Radicals<\/h2><p>Discover common radicals and character families\.<\/p><\/a>/);
});
test('氵: the owner’s content, in the owner’s order, without tones', () => {
  const c = CONTENT.water;
  assert.deepEqual([c.pinyin, c.name, c.hanzi, c.english, c.variant.from, c.variant.to, c.note], ['san dian shui', '三点水', '氵', 'Water', '水', '氵', 'Characters with 氵 are often related to water or liquids.']);
  assert.deepEqual(c.examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.source]), [['河', 'he', 'river', 'river.png'], ['湖', 'hu', 'lake', 'lake.png'], ['海', 'hai', 'sea', 'sea.png'], ['洗', 'xi', 'wash', 'wash.png']]);
  assert(!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(page)); assert(!/Stroke Order|strokes?:|\d strokes/i.test(page));
  const order = ['rad-pinyin', '<h1', 'data-say="三点水"', 'data-strokes', 'data-replay', 'water.webp', 'Water</p>', 'rad-variant'].map(s => page.indexOf(s));
  assert(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), String(order));
  const first = page.slice(page.indexOf('class="rad-example"')), parts = ['river.webp', '>he<', 'data-hanzi="河"', 'data-say="河"', '>river<'].map(s => first.indexOf(s));
  assert(parts.every((n, i) => n > 0 && (!i || n > parts[i - 1])), String(parts));
});
test('each example is one whole character whose first three strokes, the 氵, are coloured', () => {
  for (const [hanzi, count] of [['河', 8], ['湖', 12], ['海', 10], ['洗', 9]]) { assert.equal(STROKES[hanzi].outlines.length, count); assert.deepEqual(STROKES[hanzi].radical, [0, 1, 2], hanzi); }
  assert.equal(page.split('class="rad-part"').length - 1, 12);
  assert.deepEqual([STROKES['氵'].outlines.length, STROKES['氵'].medians.length], [3, 3]);
});
test('the replay arrow turns anticlockwise', () => {
  const arc = / 0 1 0 [\d.]+-[\d.]+"/;
  assert.match(page.slice(page.indexOf('data-replay')), arc);
});
test('木 and 艹: content, and the strokes that are coloured', () => {
  const rows = s => CONTENT[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.source, STROKES[e.hanzi].outlines.length, STROKES[e.hanzi].radical.length].join(' '));
  assert.deepEqual(rows('wood'), ['树 shu tree tree.png 9 4', '林 lin woods woods.png 8 8', '桃 tao peach peach.png 10 4', '桥 qiao bridge bridge.png 10 4']);
  assert.deepEqual(rows('grass'), ['花 hua flower flower.png 7 3', '草 cao grass grass.png 9 3', '茶 cha tea tea.png 9 3', '菜 cai vegetables vegetables.png 11 3']);
  for (const c of [CONTENT.wood, CONTENT.grass]) for (const e of c.examples) assert.deepEqual(STROKES[e.hanzi].radical, e.hanzi === '林' ? [0, 1, 2, 3, 4, 5, 6, 7] : [...STROKES[c.hanzi].outlines.keys()], e.hanzi); // 林: both 木 (owner)
  const html = s => explorerPage(RADICALS.find(r => r.slug === s), CONTENT[s], STROKES);
  assert(!html('wood').includes('rad-variant')); assert.match(html('grass'), /Original form: 艸 becomes 艹/);
  for (const s of ['wood', 'grass']) { assert.equal(html(s).match(/aria-current="page"[^>]*aria-label="(.)"/)[1], CONTENT[s].hanzi); assert(!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html(s))); }
});
test('火, 山 and 土: content, and the strokes that are coloured', () => {
  const rows = s => CONTENT[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.source, STROKES[e.hanzi].outlines.length, STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('fire'), ['灯 deng lamp lamp.png 6 0,1,2,3', '烧 shao burn burn.png 10 0,1,2,3', '炒 chao stir-fry stirfry.png 8 0,1,2,3', '灭 mie extinguish extinguish.png 5 1,2,3,4']);
  assert.deepEqual(rows('mountain'), ['岛 dao island island.png 7 4,5,6', '峰 feng peak peak.png 10 0,1,2', '岩 yan rock rock.png 8 0,1,2', '峡 xia gorge gorge.png 9 0,1,2']);
  assert.deepEqual(rows('earth'), ['地 di ground ground.png 6 0,1,2', '墨 mo ink ink.png 15 12,13,14', '坐 zuo sit sit.png 7 4,5,6', '墙 qiang wall wall.png 14 0,1,2']);
  for (const [s, name] of [['fire', '火字旁'], ['mountain', '山字旁'], ['earth', '土字旁']]) { const html = explorerPage(RADICALS.find(r => r.slug === s), CONTENT[s], STROKES); assert(html.includes(`<h1 lang="zh-Hans">${name}</h1>`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html)); }
});
test('People & Body: content, and the strokes that are coloured', () => {
  const rows = s => PEOPLE[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.asset.split('/').pop(), PEOPLE_STROKES[e.hanzi].outlines.length, PEOPLE_STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('person'), ['你 ni you you.webp 7 0,1', '他 ta he he.webp 5 0,1', '休 xiu rest rest.webp 6 0,1', '从 cong follow follow.webp 4 0,1,2,3']);
  assert.deepEqual(rows('woman'), ['妈 ma mum mum.webp 6 0,1,2', '姐 jie older sister older-sister.webp 8 0,1,2', '妹 mei younger sister younger-sister.webp 8 0,1,2', '安 an peace safe.webp 6 3,4,5']);
  assert.deepEqual(rows('mouth'), ['吃 chi eat eat.webp 6 0,1,2', '喝 he drink drink.webp 12 0,1,2', '唱 chang sing sing.webp 11 0,1,2', '和 he harmony harmony.webp 8 5,6,7']);
  assert.deepEqual(rows('heart'), ['快 kuai fast fast.webp 7 0,1,2', '怕 pa afraid afraid.webp 8 0,1,2', '想 xiang think think.webp 13 9,10,11,12', '蕊 rui stamen stamen.webp 15 3,4,5,6,7,8,9,10,11,12,13,14']);
  assert.deepEqual(rows('hand'), ['打 da hit hit.webp 5 0,1,2', '拍 pai clap clap.webp 8 0,1,2', '拿 na hold hold.webp 10 6,7,8,9', '掌 zhang palm palm.webp 12 8,9,10,11']);
  assert.deepEqual(rows('moon'), ['肩 jian shoulder shoulder.webp 8 4,5,6,7', '膝 xi knee knee.webp 15 0,1,2,3', '朋 peng friend friend.webp 8 0,1,2,3,4,5,6,7', '明 ming bright bright.webp 8 4,5,6,7']);
  assert.deepEqual(Object.values(PEOPLE).map(c => c.english), ['Person', 'Female', 'Mouth', 'Heart', 'Hand', 'Moon']); // Female: owner
  const html = s => explorerPage(RADICALS.find(r => r.slug === s), PEOPLE[s], PEOPLE_STROKES);
  for (const [s, name, form] of [['person', '人字旁', '人 becomes 亻'], ['woman', '女字旁'], ['mouth', '口字旁'], ['heart', '心字旁', '心 becomes 忄'], ['hand', '手字旁', '手 becomes 扌'], ['moon', '月字旁']]) {
    assert(html(s).includes(`<h1 lang="zh-Hans">${name}</h1>`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html(s)), s);
    if (form) assert(html(s).includes(`Original form: ${form}`)); else assert(!html(s).includes('rad-variant'));
    assert.deepEqual([PEOPLE[s].picture, ...PEOPLE[s].examples.map(e => e.picture)].map(p => `${p.sheet} ${p.cell}`), [0, 1, 2, 3, 4].map(n => `${{woman: 'female', mouth: 'Watercolor singer and children stickers'}[s] ?? s}.png ${n}`), 'five places of one sheet, in order');
  }
});
test('Everyday Life: content, and the strokes that are coloured', () => {
  const rows = s => EVERYDAY[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.asset.split('/').pop(), EVERYDAY_STROKES[e.hanzi].outlines.length, EVERYDAY_STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('speech'), ['说 shuo speak speak.webp 9 0,1', '谢 xie thank thank.webp 12 0,1', '诗 shi poem poem.webp 8 0,1', '警 jing police police.webp 19 12,13,14,15,16,17,18']);
  assert.deepEqual(rows('food'), ['饭 fan cooked rice rice.webp 7 0,1,2', '餐 can meal meal.webp 16 7,8,9,10,11,12,13,14,15', '饿 e hungry hungry.webp 10 0,1,2', '饱 bao full full.webp 8 0,1,2']);
  assert.deepEqual(rows('metal'), ['钱 qian money money.webp 10 0,1,2,3,4', '锁 suo lock lock.webp 12 0,1,2,3,4', '钉 ding nail nail.webp 7 0,1,2,3,4', '针 zhen needle needle.webp 7 0,1,2,3,4']);
  assert.deepEqual(rows('thread'), ['红 hong red red.webp 6 0,1,2', '纸 zhi paper paper.webp 7 0,1,2', '线 xian thread spool.webp 8 0,1,2', '丝 si silk silk.webp 5 0,1,2,3,4']);
  assert.deepEqual(rows('jade'), ['球 qiu ball ball.webp 11 0,1,2,3', '珠 zhu pearl pearl.webp 10 0,1,2,3', '玩 wan play play.webp 8 0,1,2,3', '琴 qin piano piano.webp 12 0,1,2,3,4,5,6,7']);
  assert.deepEqual(rows('knife'), ['切 qie cut cut.webp 4 2,3', '削 xiao peel peel.webp 9 7,8', '剪 jian snip snip.webp 11 9,10', '刃 ren blade blade.webp 3 0,1']);
  assert.deepEqual(Object.values(EVERYDAY).map(c => c.english), ['Speech', 'Food', 'Metal', 'Thread', 'Jade', 'Knife']);
  for (const [s, name, form] of [['speech', '言字旁', '言 becomes 讠'], ['food', '食字旁', '食 becomes 饣'], ['metal', '金字旁', '金 becomes 钅'], ['thread', '绞丝旁', '糸 becomes 纟'], ['jade', '王字旁', '玉 becomes 王'], ['knife', '刀字旁', '刀 becomes 刂']]) {
    const html = explorerPage(RADICALS.find(r => r.slug === s), EVERYDAY[s], EVERYDAY_STROKES);
    assert(html.includes(`<h1 lang="zh-Hans">${name}</h1>`) && html.includes(`Original form: ${form}`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html), s);
    assert.deepEqual([EVERYDAY[s].picture, ...EVERYDAY[s].examples.map(e => e.picture)].map(p => `${p.sheet} ${p.cell}`), s === 'food' ? ['food.png 0', 'food.png 1', 'Watercolor breakfast with toast and berries.png 0', 'food.png 3', 'food.png 2'] : [0, 1, 2, 3, 4].map(n => `${s}.png ${n}`), 'the right place of the right sheet');
  }
});
test('Shapes & Structures: content, and the strokes that are coloured', () => {
  const rows = s => FORMS[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.asset.split('/').pop(), FORM_STROKES[e.hanzi].outlines.length, FORM_STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('big'), ['天 tian sky sky.webp 4 1,2,3', '太 tai too too.webp 4 0,1,2', '美 mei beautiful beautiful.webp 9 6,7,8', '夸 kua praise praise.webp 6 0,1,2']);
  assert.deepEqual(rows('small'), ['少 shao few few.webp 4 0,1,2', '尖 jian sharp sharp.webp 6 0,1,2', '尘 chen dust dust.webp 6 0,1,2', '乐 le happy happy.webp 5 2,3,4']);
  assert.deepEqual(rows('enclosure'), ['国 guo country country.webp 8 0,1,7', '园 yuan garden garden.webp 7 0,1,6', '回 hui return return.webp 6 0,1,5', '图 tu picture picture.webp 8 0,1,7']);
  assert.deepEqual(rows('roof'), ['家 jia home home.webp 10 0,1,2', '宝 bao treasure treasure.webp 8 0,1,2', '室 shi room room.webp 9 0,1,2', '客 ke guest guest.webp 9 0,1,2']);
  assert.deepEqual(rows('door'), ['问 wen ask ask.webp 6 0,1,2', '闪 shan flash flash.webp 5 0,1,2', '闷 men stuffy stuffy.webp 7 0,1,2', '闭 bi close close.webp 6 0,1,2']);
  assert.deepEqual(rows('eye'), ['眼 yan eye eyes.webp 11 0,1,2,3,4', '睡 shui sleep sleep.webp 13 0,1,2,3,4', '眉 mei eyebrow eyebrow.webp 9 4,5,6,7,8', '看 kan look look.webp 9 4,5,6,7,8']);
  assert.deepEqual(Object.values(FORMS).map(c => c.english), ['Big', 'Small', 'Enclosure', 'Roof', 'Door', 'Eye']);
  assert.deepEqual(Object.values(FORMS).map(c => c.pictureSize), ['large', 'small', undefined, undefined, undefined, undefined]); // owner: a big elephant, a small ant
  for (const [s, name] of [['big', '大字头'], ['small', '小字头'], ['enclosure', '国字框'], ['roof', '宝盖头'], ['door', '门字框'], ['eye', '目字旁']]) {
    const html = explorerPage(RADICALS.find(r => r.slug === s), FORMS[s], FORM_STROKES);
    assert(html.includes(`<h1 lang="zh-Hans">${name}</h1>`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html) && !html.includes('rad-variant'), s);
    assert.deepEqual([FORMS[s].picture, ...FORMS[s].examples.map(e => e.picture)].map(p => `${p.sheet} ${p.cell}`), [0, 1, 2, 3, 4].map(n => `${s}.png ${n}`), 'five places of one sheet, in order');
  }
});
test('Sky & Movement: content, and the strokes that are coloured', () => {
  const rows = s => SKY[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.asset.split('/').pop(), SKY_STROKES[e.hanzi].outlines.length, SKY_STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('sun'), ['晶 jing crystal crystal.webp 12 0,1,2,3,4,5,6,7,8,9,10,11', '晴 qing sunny sunny.webp 12 0,1,2,3', '白 bai white white.webp 5 1,2,3,4', '草 cao grass grass.webp 9 3,4,5,6']);
  assert.deepEqual(rows('rain'), ['雪 xue snow snow.webp 11 0,1,2,3,4,5,6,7', '雷 lei thunder thunder.webp 13 0,1,2,3,4,5,6,7', '雾 wu fog fog.webp 13 0,1,2,3,4,5,6,7', '霉 mei mould mould.webp 15 0,1,2,3,4,5,6,7']);
  assert.deepEqual(rows('foot'), ['跑 pao run run.webp 12 0,1,2,3,4,5,6', '跳 tiao jump jump.webp 13 0,1,2,3,4,5,6', '踢 ti kick kick.webp 15 0,1,2,3,4,5,6', '路 lu road road.webp 13 0,1,2,3,4,5,6']);
  assert.deepEqual(rows('movement'), ['进 jin enter enter.webp 7 4,5,6', '近 jin near near.webp 7 4,5,6', '远 yuan far far.webp 7 4,5,6', '迎 ying welcome welcome.webp 7 4,5,6']);
  assert.deepEqual(rows('walk'), ['起 qi get up get-up.webp 10 0,1,2,3,4,5,6', '赶 gan hurry hurry.webp 10 0,1,2,3,4,5,6', '超 chao overtake overtake.webp 12 0,1,2,3,4,5,6', '越 yue go over go-over.webp 12 0,1,2,3,4,5,6']);
  assert.deepEqual(rows('step'), ['往 wang towards towards.webp 8 0,1,2', '行 xing walk walk.webp 6 0,1,2', '待 dai wait wait.webp 9 0,1,2', '街 jie street street.webp 12 0,1,2']);
  assert.deepEqual(Object.values(SKY).map(c => c.english), ['Sun', 'Rain', 'Foot', 'Movement', 'Walk', 'Step']); // owner
  for (const [s, name, form] of [['sun', '日字旁'], ['rain', '雨字头'], ['foot', '足字旁', '足 becomes ⻊'], ['movement', '走之底', '辵 becomes 辶'], ['walk', '走字旁'], ['step', '双人旁']]) {
    const html = explorerPage(RADICALS.find(r => r.slug === s), SKY[s], SKY_STROKES);
    assert(html.includes(`<h1 lang="zh-Hans">${name}</h1>`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html), s);
    if (form) assert(html.includes(`Original form: ${form}`)); else assert(!html.includes('rad-variant'));
    assert.deepEqual([SKY[s].picture, ...SKY[s].examples.map(e => e.picture)].map(p => `${p.sheet} ${p.cell}`), [0, 1, 2, 3, 4].map(n => `${s}.png ${n}`), 'five places of one sheet, in order');
  }
  assert.equal(SKY_STROKES['⻊'].outlines.length, 7);
});
test('Animals: content, and the strokes that are coloured', () => {
  const rows = s => ANIMALS[s].examples.map(e => [e.hanzi, e.pinyin, e.english, e.picture.asset.split('/').pop(), ANIMAL_STROKES[e.hanzi].outlines.length, ANIMAL_STROKES[e.hanzi].radical.join()].join(' '));
  assert.deepEqual(rows('dog'), ['狗 gou dog puppy.webp 8 0,1,2', '猫 mao cat cat.webp 11 0,1,2', '哭 ku cry cry.webp 10 6,7,8,9', '默 mo silent silent.webp 16 12,13,14,15']);
  assert.deepEqual(rows('insect'), ['虹 hong rainbow rainbow.webp 9 0,1,2,3,4,5', '蛇 she snake snake.webp 11 0,1,2,3,4,5', '蚊 wen mosquito mosquito.webp 10 0,1,2,3,4,5', '虾 xia prawn shrimp.webp 9 0,1,2,3,4,5']);
  assert.deepEqual(rows('bird'), ['鸡 ji chicken chicken.webp 7 2,3,4,5,6', '鸭 ya duck duck.webp 10 5,6,7,8,9', '鹅 e goose goose.webp 12 7,8,9,10,11', '鹰 ying eagle eagle.webp 18 13,14,15,16,17']);
  assert.deepEqual(rows('fish'), ['鲨 sha shark shark.webp 15 7,8,9,10,11,12,13,14', '鲸 jing whale whale.webp 16 0,1,2,3,4,5,6,7', '鲑 gui salmon salmon.webp 14 0,1,2,3,4,5,6,7', '鲜 xian fresh fresh.webp 14 0,1,2,3,4,5,6,7']);
  assert.deepEqual(rows('horse'), ['骑 qi ride ride.webp 11 0,1,2', '妈 ma mum mum.webp 6 3,4,5', '驴 lü donkey donkey.webp 7 0,1,2', '驰 chi gallop gallop.webp 6 0,1,2']);
  assert.deepEqual(rows('ox'), ['牢 lao jail jail.webp 7 3,4,5,6', '牵 qian lead lead.webp 9 5,6,7,8', '物 wu things things.webp 8 0,1,2,3', '牧 mu herd herd.webp 8 0,1,2,3']);
  const html = s => explorerPage(RADICALS.find(r => r.slug === s), ANIMALS[s], ANIMAL_STROKES);
  for (const [s, name, form] of [['dog', '犬字旁', '犬 becomes 犭'], ['insect', '虫字旁'], ['bird', '鸟字旁'], ['fish', '鱼字旁'], ['horse', '马字旁'], ['ox', '牛字旁', '牛 becomes 牜']]) {
    assert(html(s).includes(`<h1 lang="zh-Hans">${name}</h1>`) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(html(s)), s);
    if (form) assert(html(s).includes(`Original form: ${form}`)); else assert(!html(s).includes('rad-variant'));
    assert.deepEqual([ANIMALS[s].picture, ...ANIMALS[s].examples.map(e => e.picture)].map(p => `${p.sheet} ${p.cell}`), [0, 1, 2, 3, 4].map(n => `${s === 'ox' && n === 1 ? 'Watercolor cattle and jail stickers.png' : `${s}.png`} ${n}`), 'five places of one sheet, in order');
  }
  assert.deepEqual([ANIMAL_STROKES['犭'].outlines.length, ANIMAL_STROKES['牜'].outlines.length], [3, 4]);
  assert.match(html('dog'), /Characters with <span lang="zh-Hans">犬<\/span> or <span lang="zh-Hans">犭<\/span> are/);
});
test('pictures: transparent WebP, 3:2, light', () => {
  for (const p of [...Object.values(CONTENT), ...Object.values(ANIMALS), ...Object.values(PEOPLE), ...Object.values(EVERYDAY), ...Object.values(SKY), ...Object.values(FORMS)].flatMap(c => [c.picture, ...c.examples.map(e => e.picture)])) {
    const f = fs.readFileSync(new URL(`../dist/${p.asset}`, import.meta.url)), x = f.indexOf('VP8X'), n = o => f[x + o] | f[x + o + 1] << 8 | f[x + o + 2] << 16;
    assert(f.includes(Buffer.from('ALPH')) && f.length < 100 * 1024, p.asset); assert.deepEqual([n(12) + 1, n(15) + 1], [p.width, p.height]);
  }
});
test('voice, strokes and Listening Break are the shared modules; the page itself keeps nothing', () => {
  const code = read('dist/radicals/radicals-app.mjs');
  for (const m of ['voice', 'listening-break', 'stroke-player']) assert(code.includes(`from '../sight-characters/${m}.mjs?v=`), m);
  assert(!/localStorage|setTimeout|cooldown/i.test(code));
  // Leaving a page cancels only that page's own speech: in Chrome on a Mac an unneeded cancel can silence the browser.
  assert.match(read('dist/app.mjs'), /if\(currentUtterance&&'speechSynthesis'in window\)window\.speechSynthesis\.cancel\(\)/);
});
test('AI Voice: names a Mandarin voice; Chrome on a Mac never cancels unstarted speech; iPad speaks inside the tap', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const log = []; let current = null, wedged = false;
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.speechSynthesis = {getVoices: () => [{name: 'Eddy', lang: 'zh-CN'}, {name: 'Tingting', lang: 'zh-CN'}],
    speak(u) { log.push(`speak ${u.text} ${u.voice.name}`); current = {u, started: false}; },
    cancel() { log.push('cancel'); if (current && !current.started) wedged = true; const c = current; current = null; c?.u.onerror?.(); }};
  const start = () => { current.started = true; current.u.onstart(); };
  try {
    const agent = value => Object.defineProperty(globalThis, 'navigator', {value: {userAgent: value}, configurable: true});
    agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0 Safari/537.36');
    const mac = await import('../dist/sight-characters/voice.mjs?mac'), ends = [];
    mac.sayHanzi('人', r => ends.push(`人 ${r}`)); mac.sayHanzi('口', r => ends.push(`口 ${r}`)); mac.sayHanzi('山', r => ends.push(`山 ${r}`));
    assert.deepEqual(log, ['speak 人 Tingting']); start(); assert.deepEqual(log.slice(1), ['cancel', 'speak 山 Tingting']); assert.equal(wedged, false);
    start(); mac.stopSpeaking(); assert.deepEqual(ends, ['人 stopped', '口 stopped', '山 stopped'], 'a skipped request is told too, so its button does not stay lit'); assert.equal(log.at(-1), 'cancel');
    log.length = 0; current = null; agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15');
    const pad = await import('../dist/sight-characters/voice.mjs?pad');
    pad.sayHanzi('左'); pad.sayHanzi('右'); assert.deepEqual(log, ['speak 左 Tingting', 'cancel', 'speak 右 Tingting']);
  } finally { Object.defineProperty(globalThis, 'navigator', saved); delete globalThis.speechSynthesis; delete globalThis.SpeechSynthesisUtterance; }
});

test('only Radicals is released: nothing of an unreleased section is in the payload', () => {
  assert.deepEqual(fs.readdirSync(new URL('../dist/sight-characters/', import.meta.url)).sort(), ['ARPHICPL.txt', 'listen-guard.mjs', 'listening-break.mjs', 'stroke-player.mjs', 'voice.mjs']);
  assert.deepEqual(fs.readdirSync(new URL('../dist/assets/hanzi/', import.meta.url), {withFileTypes: true}).filter(d => d.isDirectory()).map(d => d.name), ['radicals']);
  for (const f of ['dist/app.mjs', 'dist/routing.mjs', 'dist/hanzi/hanzi-view.mjs', 'dist/index.html']) assert(!/sight-characters\/[\w-]+\.(mjs|css)|hanzi-sight-(?!characters)/.test(read(f)), f);
});
test('version: at the top right of both pages, and the newest entry of the record', () => {
  for (const html of [page, radicalsHomePage()]) assert.match(html, new RegExp(`</nav><p class="rad-version">v${VERSION.replaceAll('.', '\\.')}</p></div>`));
  assert.equal(read('docs/RADICALS.md').match(/^### v(\d+\.\d+\.\d+)/m)[1], VERSION);
});
test('wiring: loaded only when opened, kept when the site data arrives, released on leaving', () => {
  const app = read('dist/app.mjs');
  assert.match(app, /releaseRadicals\(\);releaseRadicals=\(\)=>\{\};/); assert.match(app, /if\(route\(\)\.page\.startsWith\('hanzi-radical'\)\)return;/);
  for (const f of fs.readdirSync(new URL('../dist/radicals/', import.meta.url))) { assert(read('scripts/verify-payload.mjs').includes(`'radicals/${f}'`), f);
    if (f.endsWith('.mjs')) for (const [, s] of read(`dist/radicals/${f}`).matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.match(s, /\?v=radicals-i-3$/, `${f}: ${s}`); }
});
test('The ten second forms of the owner are written stroke by stroke, with their own replay arrow; the others stay still', () => {
  const played = [];
  for (const [all, strokes] of [[CONTENT, STROKES], [PEOPLE, PEOPLE_STROKES], [ANIMALS, ANIMAL_STROKES], [EVERYDAY, EVERYDAY_STROKES], [SKY, SKY_STROKES], [FORMS, FORM_STROKES]]) for (const [slug, c] of Object.entries(all)) {
    const html = explorerPage(RADICALS.find(r => r.slug === slug), c, strokes), form = c.variant?.play && strokes[c.variant.to];
    assert.equal(html.includes('data-form-replay'), Boolean(form), slug); assert.equal(html.includes('data-form-strokes'), Boolean(form), slug);
    if (form) { assert.equal(form.medians.length, form.outlines.length); assert.match(form.viewBox, /^-?\d+ -?\d+ \d+ \d+$/); played.push(c.variant.to + form.medians.length); }
  }
  assert.equal(played.join(' '), '亻2 忄3 扌3 犭3 牜4 讠2 饣3 钅5 刂2 ⻊7');
});
