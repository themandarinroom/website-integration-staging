import {referencesForTopic,learningReferencesSection,referenceView,wireReferenceView,publishedReferences} from './learning-references.mjs';
import {loadJourney} from './journey-data.mjs';
import {renderJourney} from './journey-view.mjs';
import {renderUnit,focusLesson} from './unit-viewer/unit-renderer.mjs';
import {getStudentUnit} from './unit-viewer/student-data.mjs';
import {LINKS,TOPICS,yearLabel,selectResources,selectByYears,topicYears,sortTopicResources} from './catalog.mjs';
import {loadVocabulary,loadUnits,loadTeacherVoice} from './public-data.mjs';
import {parseRoute,readFilters,resourceRoute,robotsFor,ALL_YEARS,readYears,vocabularyRoute,yearFilterLabel} from './routing.mjs?v=radicals-i-3';
import {basicsPage as hanziBasicsPage,sightCharactersPage,practicePage as hanziPracticePage,comingSoonPage as hanziComingSoonPage,HANZI_COMING_SOON_PAGES,HANZI_TITLES} from './hanzi/hanzi-view.mjs?v=radicals-i-3';
import {initialsFinalsPage,initialsChartPage,basicsPage,practicePage} from './pinyin/pinyin-view.mjs?v=pinyin-home-4';
import {INITIALS_CHART_AVAILABLE} from './pinyin/availability.mjs?v=pinyin-1';

const main=document.querySelector('#main');
const state={vocabulary:[],units:[],vocabularyStatus:'loading',unitsStatus:'loading'};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let releaseReferenceView=()=>{};
// Typing Practice loads only when its page opens; leaving the page removes its key listeners.
let releaseTyping=()=>{};
function openTyping(params,isCurrent){
  import('./typing/typing-app.mjs?v=typing-c-12').then(({mountTyping})=>{if(isCurrent())releaseTyping=mountTyping(main,params);})
    .catch(()=>{if(isCurrent())main.innerHTML='<p role="alert">Typing Practice could not load. Please reload the page.</p>';});
}
// Radicals: the home page and one Explorer page per open radical, loaded only when opened. Leaving stops speech and strokes.
const radicalSlug=page=>page==='hanzi-radicals'?null:page.startsWith('hanzi-radical-')?page.slice(14):undefined;
let releaseRadicals=()=>{};
function openRadicals(slug,isCurrent){
  import('./radicals/radicals-app.mjs?v=radicals-i-3').then(({loadRadicals})=>loadRadicals(slug)).then(mount=>{if(isCurrent())releaseRadicals=mount(main);})
    .catch(()=>{if(isCurrent())main.innerHTML='<p role="alert">This page could not load. Please reload the page.</p>';});
}
const allResources=()=>[...state.vocabulary,...state.units];
const arrow='<span aria-hidden="true">→</span>';
const icons={book:'<path d="M12 5C8 2 4 3 2 4v16c3-2 7-2 10 0 3-2 7-2 10 0V4c-3-1-7-2-10 1ZM12 5v15"/>',
  file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h8"/>',
  grid:'<rect x="2" y="2" width="8" height="8" rx="1"/><rect x="14" y="2" width="8" height="8" rx="1"/><rect x="2" y="14" width="8" height="8" rx="1"/><rect x="14" y="14" width="8" height="8" rx="1"/>',
  shuffle:'<path d="M2 6h4c4 0 8 12 12 12h4m-4-4 4 4-4 4M2 18h4c4 0 8-12 12-12h4m-4-4 4 4-4 4"/>',
  mic:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 11v2a7 7 0 0 0 14 0v-2M12 20v3M8 23h8"/>',
  headphones:'<path d="M3 16v-4a9 9 0 0 1 18 0v4"/><rect x="2" y="13" width="5" height="8" rx="2"/><rect x="17" y="13" width="5" height="8" rx="2"/>',
  puzzle:'<path d="M12 3 22 20H2z"/><path d="M7 11.5h10L12 20z"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.book}</svg>`;
// Clip supplied, approved illustrations in the browser; the PNG files remain unchanged.
function art(source,x,y,w,h,className='') {
  const height=source==='topics'?1024:source==='pinyin'?500:source==='hanzi'?524:1024;
  return `<svg class="clip-art ${className}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" overflow="hidden"><image href="assets/${source}.png" width="1536" height="${height}"/></svg></svg>`;
}
// Full illustration bounds in the transparent cover sheet (unchanged file; clipped in the browser).
const SPRITE={numbers:[65,230,250,220],family:[470,230,250,220],food:[790,230,270,220],animals:[1210,230,250,220],weather:[65,480,250,220],countries:[470,480,220,220],school:[790,480,280,220],colours:[1200,480,280,220],'body-parts':[65,700,260,230],time:[470,700,250,250],people:[790,700,280,250],culture:[1210,700,250,250]};
// Fixed, owner-approved topic illustrations (v1.1, 25 Nov 2026). They never follow a vocabulary set's cover.
// Free Time, Time & Weather, Social Interactions, Nature and Community are the supplied transparent PNGs, framed on
// their artwork bounds in the browser; the files keep the supplied pixels.
const TOPIC_ART={numbers:['topic-covers-transparent',...SPRITE.numbers],colours:['topic-covers-transparent',...SPRITE.colours],
  people:['topic-covers-transparent',...SPRITE.people],animals:['topic-covers-transparent',...SPRITE.animals],
  'social-interactions':['topic-social-interactions',70,30,1444,996],'food-drinks':['topic-covers-transparent',...SPRITE.food],
  school:['topic-covers-transparent',...SPRITE.school],'free-time':['topic-free-time',352,0,830,1024],
  countries:['topic-covers-transparent',...SPRITE.countries],'time-weather':['topic-time-weather',240,50,1035,955],
  culture:['topic-covers-transparent',...SPRITE.culture],nature:['topic-nature',0,20,1536,984],community:['topic-community',0,40,1536,970]};
// Vocabulary cards without a saved cover keep the artwork they showed before the topic restructure.
// Numbers 0-10, Family and Age use the owner's own pictures (19 Dec 2026): image paths instead of sprite bounds.
const SET_FALLBACK_ART={'prep-numbers':'assets/vocabulary-covers/numbers.webp','year1-body-parts':SPRITE['body-parts'],'year2-family':'assets/vocabulary-covers/family.webp','year3-age':'assets/vocabulary-covers/age.webp'};
// Landscape-shaped artworks (wider than 1.3:1, i.e. the v1.1 scenes) get a wider box so they read at the same visual size.
const topicArt=id=>{const a=TOPIC_ART[id];return a?art(...a,a[3]/a[4]>1.3?'wide-art':''):'';};
const yearBadge=year=>`<span class="year-badge year-${year}">${yearLabel(year)}</span>`;
function route() {
  const current=parseRoute(location.hash);
  if(current.redirect)history.replaceState(history.state,'',current.redirect);
  return current;
}
function loadingOrEmpty(type,message) {
  const status=state[`${type}Status`];
  if(status==='loading')return `<p class="empty-state" role="status">Loading published ${type==='units'?'units':'vocabulary'}…</p>`;
  if(status==='error')return `<p class="empty-state">${type==='units'?'Units':'Vocabulary'} could not be loaded. <button class="text-button" data-action="retry">Try again</button> or open the existing library.</p>`;
  return `<p class="empty-state">${message}</p>`;
}
function resourceCard(resource,{cover=false}={}) {
  const image=cover?resource.items?.find(item=>item.image)?.image:null;
  return `<a class="resource-link" ${resource.type==='unit'?`href="${escape(resource.url)}" data-unit="${escape(resource.id)}"`:`href="${escape(resource.url)}"`}>
    ${image?`<div class="resource-cover"><img src="${escape(image)}" alt="" data-resource-image loading="lazy" referrerpolicy="no-referrer"></div>`:cover?`<div class="resource-cover resource-cover-text" lang="zh-Hans">${escape(resource.chinese||resource.title)}</div>`:''}${yearBadge(resource.year)} <span class="badge">${resource.type==='unit'?'Unit':'Vocabulary'}</span><strong>${escape(resource.title)} ${resource.type==='unit'?arrow:''}</strong>
    ${resource.chinese?`<p lang="zh-Hans">${escape(resource.chinese)}</p>`:''}<p>${resource.type==='unit'?`${resource.lessons.length} lesson${resource.lessons.length===1?'':'s'}`:escape(resource.description)}</p></a>`;
}
function choosePreview() {
  const chosen=[];
  // Real published image-bearing items, preferring pets to match the approved visual concept.
  const sets=selectResources(state.vocabulary,readFilters(route().params)).sort((a,b)=>Number(b.topics.includes('animals'))-Number(a.topics.includes('animals')));
  const seen=new Set();
  for(const set of sets)for(let index=0;index<set.items.length;index++){
    const item=set.items[index]; if(!item.image||seen.has(item.chinese))continue;
    seen.add(item.chinese); chosen.push({set,item,index}); if(chosen.length===6)return chosen;
  }
  return chosen;
}
function wordCards() {
  const previews=choosePreview();
  if(!previews.length)return loadingOrEmpty('vocabulary','No published vocabulary images are available yet. Explore the library for all published sets.');
  return `<div class="word-grid">${previews.map(({set,item,index},i)=>`<article class="word-card">
    <a href="${escape(set.url)}&item=${index+1}" aria-label="Explore ${escape(item.english||item.chinese)}"><div class="word-image"><img src="${escape(item.image)}" alt="${escape(item.english||item.chinese)}" decoding="async" referrerpolicy="no-referrer"></div></a>
    <div class="word-content"><strong lang="zh-Hans">${escape(item.chinese)}</strong><span class="pinyin" lang="zh-Latn-pinyin">${escape(item.pinyin)}</span>
    <div class="audio-buttons"><button class="audio-button" data-ai="${i}" ${!item.aiEnabled||!canSpeak()?'disabled':''} aria-label="AI Voice: ${escape(item.chinese)}">▶ AI Voice</button><button class="audio-button" data-teacher="${i}" disabled aria-label="Teacher Voice: ${escape(item.chinese)}">Checking…</button></div></div></article>`).join('')}</div>`;
}
function activityTiles() {
  return `<div class="activity-grid"><a class="activity-card yellow" href="${LINKS.randomiser}" aria-label="Open Word Randomiser Local Mode"><span class="symbol">${icon('shuffle')}</span><h3>Word Randomiser</h3><p>Turn vocabulary into fun classroom activities.</p></a>
  <a class="activity-card lavender" href="${LINKS.speaking}" aria-label="Open Speaking Practice"><span class="symbol">${icon('mic')}</span><h3>Speaking Practice</h3><p>Build confidence with listening and speaking practice.</p></a>
  <a class="activity-card green" href="#/activities/listening-games" aria-label="Open Listening Masters"><span class="symbol">${icon('headphones')}</span><h3>Listening Masters</h3><p>Develop your Mandarin listening skills through games and practice.</p></a>
  <a class="activity-card pink" href="#/activities/vocabulary-games" aria-label="Open Vocabulary Games"><span class="symbol">${icon('puzzle')}</span><h3>Vocabulary Games</h3><p>Match Chinese words with their pinyin, English and pictures.</p></a></div>`;
}
// Listening Masters: each game is one link covering the whole card. Titles and descriptions are HTML text; covers carry no lettering.
const LISTENING_GAMES=[
  {id:'bingo',title:'Bingo',href:LINKS.bingo,description:'Listen to a Chinese word, find it on your board and make a Bingo!',
    cover:'bingo-cover',alt:'Two smiling children beside a red Bingo board of picture cards (apple, panda, football, car, sun, flower, fish, book and house) labelled with Chinese words, surrounded by gold stars.'},
  {id:'great-wall',title:'Build The Great Wall',href:LINKS.greatWall,description:'Listen, answer and build the Great Wall brick by brick!',
    cover:'great-wall-cover',alt:'The Great Wall winding over green mountains to a stone watchtower, with a red dragon banner and a trowel resting on a stack of bricks.'},
  {id:'dictation',title:'Dictation',href:LINKS.dictation,description:'Listen, write, check and improve.',
    cover:'dictation-cover',alt:'Two children wearing headphones write on paper pads beside a notebook of dictation answers: hong se, red; lan se, blue; 十二, twelve; and a question mark for number four.'}
];
function gameCard(game) {
  return `<a class="game-card" href="${game.href}" target="_blank" rel="noopener noreferrer" data-game="${game.id}" aria-labelledby="game-${game.id}-title game-${game.id}-hint" aria-describedby="game-${game.id}-description">
    <div class="game-cover"><img src="assets/listening-games/${game.cover}-800.webp" srcset="assets/listening-games/${game.cover}-800.webp 800w, assets/listening-games/${game.cover}-1600.webp 1600w" sizes="(max-width: 700px) 100vw, 50vw" width="1600" height="900" alt="${escape(game.alt)}" decoding="async"></div>
    <div class="game-copy"><h2 id="game-${game.id}-title">${game.title}</h2><p id="game-${game.id}-description">${game.description}</p><span class="game-play" id="game-${game.id}-hint">Play · opens in a new tab</span></div></a>`;
}
// Vocabulary Games: whole-card links with no arrow or badge (owner decision, D3). Initially only Tarsia Puzzle.
const VOCABULARY_GAMES=[
  {id:'tarsia',title:'Tarsia Puzzle',href:LINKS.tarsia,description:'Match each word with its partner and fit the triangles together to complete the puzzle!',
    cover:'tarsia-cover',alt:'A hexagon puzzle of coloured triangles matching xióng māo, 熊猫, panda, a panda picture, bamboo and 竹子 zhú zi, with two loose pieces showing the Chinese flag with 中国 Zhōng guó and the Temple of Heaven.'}
];
function vocabularyGameCard(game) {
  return `<a class="game-card" href="${game.href}" target="_blank" rel="noopener noreferrer" data-game="${game.id}" aria-labelledby="game-${game.id}-title game-${game.id}-hint" aria-describedby="game-${game.id}-description">
    <div class="game-cover"><img src="assets/vocabulary-games/${game.cover}-800.webp" srcset="assets/vocabulary-games/${game.cover}-800.webp 800w, assets/vocabulary-games/${game.cover}-1600.webp 1600w" sizes="(max-width: 700px) 100vw, 50vw" width="1600" height="900" alt="${escape(game.alt)}" decoding="async"></div>
    <div class="game-copy"><h2 id="game-${game.id}-title">${game.title}</h2><p id="game-${game.id}-description">${game.description}</p><span class="game-play"><span id="game-${game.id}-hint">Play · opens in a new tab</span></span></div></a>`;
}
function vocabularyGamesPage() {
  return `<a class="back-link" href="#/activities">← Back to Activities</a><header class="page-intro activities-intro"><h1>Vocabulary Games</h1></header><section class="game-grid" aria-label="Vocabulary games">${VOCABULARY_GAMES.map(vocabularyGameCard).join('')}</section>`;
}
function listeningGamesPage() {
  return `<a class="back-link" href="#/activities">← Back to Activities</a><header class="page-intro activities-intro"><h1>Listening Masters</h1><p>Develop your Mandarin listening skills through games and practice.</p></header><section class="game-grid" aria-label="Listening Masters">${LISTENING_GAMES.map(gameCard).join('')}</section>`;
}
function yearActivities(year) {
  const vocab=selectResources(state.vocabulary,{year});
  return `<a class="resource-link" href="${LINKS.speaking}?year=${year===0?'prep':'year-'+year}"><strong>Speaking Practice ${arrow}</strong><p>Open this year’s published practice channel. The app will explain if no practice is published.</p></a>
    ${vocab.length?`<a class="resource-link" href="${LINKS.randomiser}?set=${encodeURIComponent(vocab[0].id)}"><strong>Word Randomiser ${arrow}</strong><p>Start with ${escape(vocab[0].title)} in Local Mode.</p></a>`:'<p class="muted">Word Randomiser will be available here when vocabulary for this year is published.</p>'}
    <a class="resource-link" href="#/activities/listening-games"><strong>Listening Masters ${arrow}</strong><p>Play Bingo and Build The Great Wall, or practise with Dictation.</p></a>`;
}
// Homepage year-level card line icons (24px grid, stroked in the year colour): Prep → Year 6.
const YEAR_CARDS=[
  '<path d="M12 4c5 0 9 3.1 9 7s-4 7-9 7c-1.1 0-2.1-.1-3-.4L4.5 19.5l1.4-3.7C4.1 14.5 3 12.8 3 11c0-3.9 4-7 9-7z"/>',
  '<ellipse cx="12" cy="16.2" rx="4.3" ry="3.6"/><circle cx="5.6" cy="10.6" r="1.9"/><circle cx="9.4" cy="6.4" r="2"/><circle cx="14.6" cy="6.4" r="2"/><circle cx="18.4" cy="10.6" r="1.9"/>',
  '<circle cx="7" cy="6.5" r="2.5"/><circle cx="17" cy="6.5" r="2.5"/><circle cx="12" cy="11.6" r="2"/><path d="M2.5 19v-2.2A4.5 4.5 0 0 1 9.6 13M21.5 19v-2.2a4.5 4.5 0 0 0-7.1-3.8M8.4 20v-.4a3.6 3.6 0 0 1 7.2 0v.4"/>',
  '<path d="M12 8.2c-1.6-1.1-4.2-1.4-6 .2-2.3 2-2 6.1-.3 9.1 1.4 2.5 3.4 3.9 4.7 3.5.6-.2 1-.5 1.6-.5s1 .3 1.6.5c1.3.4 3.3-1 4.7-3.5 1.7-3 2-7.1-.3-9.1-1.8-1.6-4.4-1.3-6-.2z"/><path d="M12 8.2c0-2.1.7-3.8 2.3-4.9M12.6 5.6c1.4-.6 3.1-.5 4.3.4-1.3 1.1-3 1.2-4.3-.4z"/>',
  '<path d="M3 10.5 12 6l9 4.5M5 9.6V20h14V9.6M3 20h18M10 20v-4.2h4V20M12 6V2.5h3.4l-.9 1 .9 1H12"/><circle cx="12" cy="11.2" r="1.5"/><path d="M7 13.8h1.6M15.4 13.8H17"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.4 2.5 3.7 5.6 3.7 9s-1.3 6.5-3.7 9c-2.4-2.5-3.7-5.6-3.7-9S9.6 5.5 12 3z"/>',
  '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>'
];
function home(params) {
  const raw=params.get('year'); const selected=/^[0-6]$/.test(raw||'')?Number(raw):null;
  const vocab=selectResources(state.vocabulary,{year:selected}); const units=selectResources(state.units,{year:selected});
  return `<h1 class="sr-only">The Mandarin Room: Primary Mandarin Teaching Resources</h1>
  <section class="home-hero" aria-label="Welcome"><img class="home-hero-art" src="assets/home-hero-1755.webp" srcset="assets/home-hero-900.webp 900w, assets/home-hero-1755.webp 1755w" sizes="(min-width:1755px) 1755px, 100vw" width="1755" height="609" fetchpriority="high" decoding="async" alt="Primary Mandarin Teaching Resources. Seven students from Prep to Year 6 walk up an accessible ramp with handrails, carrying schoolbags in their year-level colours. A Year 1 boy helps push a Year 2 girl in a wheelchair, a Year 3 boy carries a basketball, and a kookaburra, koala and kangaroo watch from the bush."></section>
  <nav class="year-cards" aria-label="Choose your year level">${YEAR_CARDS.map((icon,y)=>`<a class="year-level-card year-${y}" href="#/journey?year=${y}" ${selected===y?'aria-current="true"':''}><svg class="year-level-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icon}</svg><span class="year-level-name">${yearLabel(y)}</span></a>`).join('')}</nav>
  ${selected!==null?`<section class="resource-area"><h2 id="year-resource-heading" tabindex="-1">${yearLabel(selected)} resources</h2><p class="muted">Published vocabulary and public units for this year.</p><div class="resource-columns"><section class="resource-panel"><h3>Vocabulary</h3>${vocab.length?vocab.map(resourceCard).join(''):loadingOrEmpty('vocabulary','No published vocabulary for this year yet.')}<a class="button secondary panel-action" href="#/vocabulary?year=${selected}">Explore Vocabulary ${arrow}</a></section><section class="resource-panel"><h3>Activities</h3>${yearActivities(selected)}<a class="button secondary panel-action" href="#/activities">Explore Activities ${arrow}</a></section></div></section>`:''}`;
}
// Vocabulary year-level filter: a disclosure button and a panel of checkboxes ("All year levels", then Prep → Year 6).
// The cards update on every change; the panel stays open until Done, Escape or a click outside it.
let yearFilterOpen=false;
function vocabularyCards(params) {
  const years=readYears(params);
  if(!years.length)return '<p class="empty-state">Select a year level to explore vocabulary.</p>';
  const {topic,query}=readFilters(params);
  const shown=selectByYears(state.vocabulary,years,{topic,query});
  return shown.length?shown.map(resource=>topicCard(TOPICS.find(topic=>resource.topics.includes(topic.id))||{colour:'aqua'},resource)).join(''):loadingOrEmpty('vocabulary',years.length===1?'No published vocabulary for this year level yet.':'No published vocabulary for these year levels yet.');
}
function yearFilter(params) {
  const years=readYears(params), all=years.length===ALL_YEARS.length;
  const chevron='<svg class="year-filter-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
  return `<div class="year-filter" data-year-filter><button type="button" class="year-filter-button" id="year-filter-button" aria-haspopup="true" aria-expanded="${yearFilterOpen}" aria-controls="year-filter-panel"><span class="sr-only">Year levels: </span><span id="year-filter-label">${yearFilterLabel(years)}</span>${chevron}</button>
  <div class="year-filter-panel" id="year-filter-panel" role="group" aria-label="Filter vocabulary by year level"${yearFilterOpen?'':' hidden'}>
  <label class="year-filter-option year-filter-all"><input type="checkbox" id="year-filter-all" data-year-all${all?' checked':''}><span>All year levels</span></label>
  <div class="year-filter-years">${ALL_YEARS.map(y=>`<label class="year-filter-option"><input type="checkbox" id="year-filter-${y}" value="${y}" data-year${years.includes(y)?' checked':''}><span class="year-filter-dot year-${y}" aria-hidden="true"></span><span>${yearLabel(y)}</span></label>`).join('')}</div>
  <div class="year-filter-actions"><button type="button" class="year-filter-clear" data-year-clear>Clear</button><button type="button" class="button year-filter-done" data-year-done>Done</button></div></div></div>`;
}
function catalogPage(type,params) {
  const vocabulary=type==='vocabulary';
  if(vocabulary)return `<div class="catalog-heading vocabulary-heading"><h1>Vocabulary</h1>${yearFilter(params)}</div>
  <div class="topic-grid catalog-cards" id="vocabulary-cards" aria-live="polite">${vocabularyCards(params)}</div>`;
  const resources=vocabulary?state.vocabulary:state.units;
  const shown=selectResources(resources,readFilters(params));
  return `<div class="catalog-heading"><h1>${vocabulary?'Vocabulary':'Units'}</h1><a class="inline-link" href="${resourceRoute(type)}">Show all</a></div>
  <div class="topic-grid catalog-cards">${shown.length?shown.map(resource=>topicCard(TOPICS.find(topic=>resource.topics.includes(topic.id))||{colour:'aqua'},resource)).join(''):loadingOrEmpty(vocabulary?'vocabulary':'units','No resources match this year yet.')}</div>`;
}
function activitiesPage() {
  return `<header class="page-intro activities-intro"><h1>Activities</h1></header><section class="activities-page" aria-label="Classroom activities">${activityTiles()}</section><aside class="live-preview"><h2>Live classroom preview</h2><p class="muted">Try the separate Word Randomiser staging environment for live sessions.</p><a class="button secondary" href="${LINKS.live}">Open Live Word Randomiser — staging ${arrow}</a></aside>`;
}
function topicCard(topic,resource=null) {
  // Reuse the Topics card sizing; active Vocabulary and Topics badges share the main card destination.
  if(resource && typeof resource==='object') {
    const title=escape(resource.title);
    const legacy=SET_FALLBACK_ART[resource.id];
    const defaultArt=resource.id==='year4-australian-states'?'<img class="clip-art catalog-cover" src="assets/australia-states.png" alt="Australian states and territories with a red location pin at Melbourne" loading="lazy">':typeof legacy==='string'?`<img class="clip-art catalog-cover" src="${legacy}" alt="" loading="lazy" decoding="async">`:legacy?art('topic-covers-transparent',...legacy):topicArt(topic.id)||'<span class="clip-art catalog-placeholder" lang="zh-Hans" aria-hidden="true">文</span>';
    // A saved Vocabulary Set cover (uploaded, URL or AI-generated) takes the artwork slot; if it fails to load,
    // wireCatalogCovers() swaps in the card's previous default artwork.
    const artwork=resource.coverImage?`<img class="clip-art catalog-cover catalog-saved-cover" src="${escape(resource.coverImage)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-catalog-cover><template data-cover-fallback>${defaultArt}</template>`:defaultArt;
    return `<article class="topic-card year-${resource.year}"><div class="topic-top">${artwork}<div class="topic-copy"><h2>${title}</h2>${resource.chinese?`<div class="chinese-title" lang="zh-Hans">${escape(resource.chinese)}</div>`:''}</div></div>${resource.type==='unit'?`<span class="circle" aria-hidden="true">${arrow}</span>`:''}<a class="catalog-resource-open" href="${escape(resource.url)}" ${resource.type==='unit'?`data-unit="${escape(resource.id)}"`:''} aria-label="Open ${title}"></a><div class="year-tags">${resource.type==='unit'?`<a href="${resourceRoute('units',{year:resource.year})}" class="year-badge year-${resource.year}" aria-label="Filter ${yearLabel(resource.year)}">${yearLabel(resource.year)}</a>`:yearBadge(resource.year)}</div></article>`;
  }
  const years=topicYears(allResources(),topic.id);
  const hasReferences=referencesForTopic(topic.id).length>0;
  const empty=state.vocabularyStatus==='loading'||state.unitsStatus==='loading'?'Loading resources…':state.vocabularyStatus==='error'||state.unitsStatus==='error'?'Library temporarily unavailable':'Resources coming soon';
  return `<article class="topic-card ${topic.colour}"><div class="topic-top">${topicArt(topic.id)}<div class="topic-copy"><h2>${topic.title}</h2><div class="chinese-title" lang="zh-Hans">${topic.chinese}</div><p>${topic.description}</p></div></div>${years.length||hasReferences?`<a href="#/topics?topic=${topic.id}" class="catalog-resource-open" aria-label="Explore ${topic.title}"></a>`:''}<div class="year-tags">${years.length?years.map(yearBadge).join(''):hasReferences?'':`<span class="muted">${empty}</span>`}${hasReferences?'<span class="reference-years">All year levels</span>':''}</div></article>`;
}
function topics(params) {
  const topic=TOPICS.find(t=>t.id===params.get('topic'));
  if(topic){
    const year=/^[0-6]$/.test(params.get('year')||'')?Number(params.get('year')):null;
    const resources=sortTopicResources(selectResources(allResources(),{topic:topic.id,year}));
    const vocabulary=resources.filter(item=>item.type==='vocabulary'),units=resources.filter(item=>item.type==='unit');
    const status=state.vocabularyStatus;
    const empty=status==='loading'?'<p class="empty-state" role="status">Loading published resources…</p>':status==='error'?'<p class="empty-state">Vocabulary is temporarily unavailable. <button class="text-button" data-action="retry">Try again</button></p>':`<p class="empty-state">No published resources for ${topic.title}${year!==null?' in '+yearLabel(year):''} yet. Resources coming soon.</p>`;
    // The same cards as the Vocabulary page (saved cover, titles, year label, existing student view).
    return `<a class="back-link" href="#/topics">← All Topics</a><section class="banner ${topic.colour}"><div><h1>${topic.title} <span lang="zh-Hans">${topic.chinese}</span></h1><p class="subtitle">${topic.description}</p></div></section>
    ${year!==null?`<p><a class="inline-link" href="#/topics?topic=${topic.id}">View all available year levels</a></p>`:''}
    ${learningReferencesSection(topic.id,{year})}
    <section class="topic-vocabulary" aria-labelledby="topic-vocabulary-heading"><h2 id="topic-vocabulary-heading">Vocabulary Sets</h2>${vocabulary.length?`<div class="topic-grid catalog-cards topic-collection">${vocabulary.map(resource=>topicCard(topic,resource)).join('')}</div>`:empty}</section>
    ${units.length?`<section class="topic-units" aria-labelledby="topic-units-heading"><h2 id="topic-units-heading">Units</h2><div class="topic-grid catalog-cards topic-collection">${units.map(resource=>topicCard(topic,resource)).join('')}</div></section>`:''}
    <p class="data-note">Sets appear here automatically from the Vocabulary Library, using the topics chosen for each set.</p>`;
  }
  return `<div class="catalog-heading topics-heading"><h1>Topics</h1><label class="topic-search">${icon('search')}<input id="topic-filter" type="search" placeholder="Search topics (e.g. animals, 动物, food…)" aria-label="Search topics"></label></div><div class="topic-grid" id="topic-grid">${TOPICS.map(topic=>topicCard(topic)).join('')}</div><p class="data-note" id="topic-count" role="status">${TOPICS.length} topics · Year badges reflect published resources.</p>`;
}
const learning={
  pinyin:{title:'Pinyin',colour:'pink',description:'Pinyin (<span lang="zh-Hans">拼音</span>) is the official system for writing Mandarin sounds with the English alphabet, using tone marks to show how each syllable is said.',banner:[1015,130,460,105],items:[
    // Two sections (owner decision, 16 Dec 2026). Each keeps the illustration and colour of the card it
    // replaces: Basics was Pinyin Chart (yellow), Practice was Games (blue).
    ['basics','Basics','Initials, finals and tones.',566,281,166,102,'yellow',true],
    ['practice','Practice','Sorting, syllable building and tongue twisters.',1060,281,141,105,'blue',true]
  ]},
  // Hanzi Redesign Phase A (owner-approved information architecture, Dec 2026): four sections, keeping the
  // colours of the cards they replace (Character Games blue, Stroke Order peach → site yellow, Basic Characters
  // pink, Writing Practice green). Illustrations: owner-supplied transparent WebP set (16 Dec 2026); the optional
  // 10th value is an image file (x and y unused, w and h its pixel size) or the name of a sprite sheet.
  hanzi:{title:'Hanzi',colour:'green',description:'Explore, recognise and use Chinese characters.',banner:[1000,121,442,116],items:[
    ['dictionary','Dictionary','Look up Chinese characters.',0,0,446,457,'blue',true,'assets/hanzi/home-dictionary.webp'],
    ['basics','Basics','Explore strokes and radicals.',0,0,431,436,'yellow',true,'assets/hanzi/home-basics.webp'],
    ['sight-characters','Sight Characters','Learn to recognise Chinese characters.',0,0,511,430,'pink',true,'assets/hanzi/home-sight-characters.webp'],
    ['practice','Practice','Practise typing, sorting and building characters.',0,0,494,385,'green',true,'assets/hanzi/home-practice.webp']
  ]}
};
// Learning cards that open a page (one full-card link, no arrow) instead of an introduction dialog.
const LEARNING_LINKS={'pinyin:basics':'#/pinyin/basics','pinyin:practice':'#/pinyin/practice',
  'hanzi:dictionary':'#/hanzi/dictionary','hanzi:basics':'#/hanzi/basics','hanzi:sight-characters':'#/hanzi/sight-characters','hanzi:practice':'#/hanzi/practice'};
// Pinyin learning cards follow the site card-navigation style: the whole card is one native link or
// button (no arrow, no Introduction badge). Hanzi cards follow the same style (Hanzi Redesign Phase A).
function learningAction(page,id,title,ready) {
  const key=`${page}:${id}`;
  if(LEARNING_LINKS[key])return `<a class="catalog-resource-open" href="${LEARNING_LINKS[key]}" aria-label="Open ${title}"></a>`;
  if(ready&&page==='pinyin')return `<button type="button" class="catalog-resource-open learning-card-open" data-learning="${key}" aria-label="Open ${title}"></button>`;
  if(ready)return `<button class="circle" data-learning="${key}" aria-label="Explore ${title}">${arrow}</button><span class="badge">Introduction</span>`;
  return '<span class="badge">Coming soon</span>';
}
// Decorative card illustration: a whole image file, or a region of a sprite sheet.
const cardArt=(sheet,x,y,w,h)=>sheet.endsWith('.webp')?`<img class="clip-art learning-art" src="${sheet}" width="${w}" height="${h}" alt="" decoding="async">`:art(sheet,x,y,w,h);
function learningPage(page) {
  const config=learning[page];
  return `<section class="banner learning-banner ${config.colour}"><div><h1>${config.title}</h1><p>${config.description}</p></div>${art(page,...config.banner,'banner-art')}</section><div class="learning-grid${page==='pinyin'?' pinyin-sections':page==='hanzi'?' hanzi-sections':''}">${config.items.map(([id,title,description,x,y,w,h,colour,ready,sheet=page])=>`<article class="learning-card ${colour}">${cardArt(sheet,x,y,w,h)}<h2>${title}</h2><p>${description}</p>${learningAction(page,id,title,ready)}</article>`).join('')}</div>`;
}
function about() {
  return `<section class="about-intro"><div><h1>About</h1><h2>The Mandarin Room</h2><p>The Mandarin Room is a free educational platform created by a primary school Mandarin teacher in Australia. It brings together vocabulary, structured lessons, interactive activities, Pinyin and Chinese character learning resources to make Mandarin learning engaging, accessible and enjoyable.</p></div><div class="about-chinese" lang="zh-Hans"><h2>关于我们</h2><p>The Mandarin Room 是一个由澳大利亚小学中文教师创建的免费中文学习平台，汇集中文词汇、教学单元、互动活动、汉语拼音及汉字学习资源，致力于让中文学习变得有趣、轻松且富有意义。</p></div>${art('about',980,109,519,261)}</section>
  <div class="about-grid"><section class="about-card pink"><div class="card-title"><span aria-hidden="true">💗</span><div><h2>Our Vision</h2><h3 lang="zh-Hans">我们的愿景</h3></div></div><p>To make Chinese language learning engaging, accessible and meaningful for all students.</p><p lang="zh-Hans">让每一位学生都能以有趣、易于接触且有意义的方式学习中文。</p>${art('about',365,491,112,141)}</section>
  <section class="about-card blue"><div class="card-title"><span aria-hidden="true">👥</span><div><h2>Our Resources</h2><h3 lang="zh-Hans">我们的资源</h3></div></div><p>Explore vocabulary, units, activities and cultural content designed for primary learners.</p><p lang="zh-Hans">提供词汇、教学单元、课堂活动和文化内容，专为小学学习者设计。</p>${art('about',818,470,155,172)}</section>
  <section class="about-card yellow"><div class="card-title"><span aria-hidden="true">⭐</span><div><h2>For Students and Teachers</h2><h3 lang="zh-Hans">面向学生与教师</h3></div></div><p>Free to explore, easy to use, and designed to support Mandarin learning in classrooms and at home.</p><p lang="zh-Hans">免费使用，操作简单，适合课堂教学和家庭学习。</p>${art('about',1310,472,192,190)}</section></div>
  <section class="contact" aria-labelledby="contact-title"><div class="contact-copy"><h2 id="contact-title">Contact Admin</h2><h3 lang="zh-Hans">联系管理员</h3><p>Have a question, suggestion or feedback? We’d love to hear from you!</p><p lang="zh-Hans">如有问题、建议或意见，欢迎与我们联系。</p><span class="badge">Coming soon · 暂未开放</span>${art('about',415,734,235,227)}</div>
  <form class="contact-form" aria-describedby="contact-unavailable"><p class="data-note" id="contact-unavailable">Contact delivery is not configured yet. This form is unavailable and does not collect or send information. Planned address: info@themandarinroom.au.</p><fieldset disabled><legend class="sr-only">Contact form — coming soon</legend><div class="form-row"><label>Name 姓名（可选）<input name="name" autocomplete="off" placeholder="Your name 您的姓名"></label><label>Email 邮箱（必填）<input type="email" name="email" required autocomplete="off" placeholder="your@email.com"></label></div><label>Message 留言（必填）<textarea name="message" required placeholder="Type your message here…&#10;请输入您的留言…"></textarea></label><button type="submit" class="button">Send Message 发送留言</button></fieldset></form></section>`;
}
function searchPage(params) {
  const query=params.get('q')||'';
  const resources=selectResources(allResources(),{query});
  return `<section class="banner green"><div><h1>Search resources</h1><p class="subtitle">Find published vocabulary and published units.</p></div><label class="topic-search">${icon('search')}<input id="resource-search" type="search" value="${escape(query)}" placeholder="Search in English or Chinese…" aria-label="Search published resources"></label></section><p class="search-summary" id="search-summary" role="status">${resources.length} resources${query?' found':''}</p><div class="results-grid" id="search-results">${resources.map(resourceCard).join('')||'<p class="no-results">No matching public resources. Try another word.</p>'}</div>${state.vocabularyStatus==='error'||state.unitsStatus==='error'?'<p class="notice">Some resources could not be loaded. <button class="text-button" data-action="retry">Try again</button></p>':''}`;
}
let studentViewRequest=0;
let currentAudio=null;
let currentUtterance=null;
function stopAudio(){if(currentAudio){currentAudio.pause();currentAudio=null;}if(currentUtterance&&'speechSynthesis'in window)window.speechSynthesis.cancel();currentUtterance=null;}
function canSpeak(){return 'speechSynthesis'in window && 'SpeechSynthesisUtterance'in window;}
const voicePromises=new Map();
function teacherVoice(setId,itemId){const key=setId+'--'+itemId;if(!voicePromises.has(key))voicePromises.set(key,loadTeacherVoice(setId,itemId));return voicePromises.get(key);}
function announce(message){const el=document.querySelector('#audio-status')||document.querySelector('#announcement');el.textContent=message;}
function wireAudio(){
  choosePreview().forEach(({set,item},i)=>{
    const button=main.querySelector(`[data-teacher="${i}"]`);if(!button)return;
    teacherVoice(set.id,item.id).then(url=>{
      if(!button.isConnected)return;button.textContent=url?'▶ Teacher':'No recording';button.disabled=!url;
      button.setAttribute('aria-label',url?`Teacher Voice: ${item.chinese}`:`No Teacher Voice recording for ${item.chinese}`);
      if(url){const audio=new Audio();audio.preload='none';audio.src=url;
        button.onclick=()=>{stopAudio();currentAudio=audio;audio.currentTime=0;audio.play().then(()=>announce(`Playing Teacher Voice: ${item.chinese}`)).catch(()=>announce('Teacher Voice could not play. Open the Vocabulary Library to try its audio controls.'));};
        audio.onended=()=>announce('Teacher Voice finished.');audio.onerror=()=>announce('Teacher Voice could not load. Please try again in the Vocabulary Library.');}
    });
    const ai=main.querySelector(`[data-ai="${i}"]`);if(ai)ai.onclick=()=>{
      if(!canSpeak())return;stopAudio();currentUtterance=new SpeechSynthesisUtterance(item.chinese);currentUtterance.lang='zh-CN';currentUtterance.rate=.82;
      currentUtterance.onstart=()=>announce(`Playing AI Voice: ${item.chinese}`);
      currentUtterance.onend=()=>announce('AI Voice finished.');currentUtterance.onerror=()=>announce('AI Voice is unavailable on this device. Use Teacher Voice where a recording is available.');
      window.speechSynthesis.speak(currentUtterance);
    };
  });
  main.querySelectorAll('.word-image img').forEach(img=>img.addEventListener('error',()=>{
    const fallback=document.createElement('span');fallback.className='missing';fallback.textContent='文';fallback.setAttribute('aria-label','Image unavailable');img.replaceWith(fallback);
  }));
}
// Pinyin + Hanzi display mode: kept in the URL (?hanzi=1), never in browser storage.
function wirePinyinModes(){
  main.querySelectorAll('[data-pinyin-mode]').forEach(button=>button.addEventListener('click',()=>{
    const hanzi=button.dataset.pinyinMode==='hanzi';
    main.querySelector('#pinyin-chart')?.classList.toggle('show-hanzi',hanzi);
    main.querySelectorAll('[data-pinyin-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    history.replaceState(history.state,'',hanzi?'#/pinyin/initials?hanzi=1':'#/pinyin/initials');
  }));
}
// Saved Vocabulary covers fall back to the card's default artwork when the image cannot load.
function wireCatalogCovers(){
  main.querySelectorAll('img[data-catalog-cover]').forEach(img=>{
    const fallback=()=>{const template=img.nextElementSibling;if(!img.isConnected)return;if(template?.matches('template[data-cover-fallback]')){img.replaceWith(template.content.cloneNode(true));template.remove();}else img.remove();};
    if(img.complete&&img.naturalWidth===0&&img.getAttribute('src'))fallback();else img.addEventListener('error',fallback,{once:true});
  });
}
// Route-level robots meta (#route-robots); a page's own static robots meta is never removed.
function setRouteRobots(value){let m=document.getElementById('route-robots');if(!value){m?.remove();return;}if(!m){m=document.createElement('meta');m.name='robots';m.id='route-robots';document.head.append(m);}m.content=value;}
function setYearFilterOpen(open,{focusButton=false,reveal=true}={}){
  const filter=main.querySelector('[data-year-filter]');yearFilterOpen=open&&!!filter;if(!filter)return;
  const button=filter.querySelector('#year-filter-button'),panel=filter.querySelector('#year-filter-panel');
  button.setAttribute('aria-expanded',String(yearFilterOpen));panel.hidden=!yearFilterOpen;
  if(yearFilterOpen){
    // Keep the panel inside the viewport: use the room below the button, or on short screens (phone landscape)
    // cap it and scroll the page just enough to show it whole. The list scrolls inside the panel if needed.
    const room=window.innerHeight-panel.getBoundingClientRect().top-12;
    panel.style.maxHeight=`${Math.min(520,room>=240?room:Math.max(160,Math.min(300,window.innerHeight-24)))}px`;
    const overflow=panel.getBoundingClientRect().bottom-(window.innerHeight-12);
    if(reveal&&overflow>0)window.scrollBy(0,overflow);
  }
  if(focusButton)button.focus();
}
function syncYearFilter(years){
  const filter=main.querySelector('[data-year-filter]');if(!filter)return;
  const all=filter.querySelector('[data-year-all]');
  all.checked=years.length===ALL_YEARS.length;all.indeterminate=years.length>0&&years.length<ALL_YEARS.length;
  filter.querySelectorAll('[data-year]').forEach(box=>{box.checked=years.includes(Number(box.value));});
  filter.querySelector('#year-filter-label').textContent=yearFilterLabel(years);
}
function applyYears(years){
  const {topic,query}=readFilters(route().params);
  // replaceState: no hashchange, so the page (and the open panel) is not re-rendered; Back from a set restores this URL.
  history.replaceState(history.state,'',vocabularyRoute(years,{topic,query}));
  syncYearFilter(years);
  const cards=main.querySelector('#vocabulary-cards');if(cards){cards.innerHTML=vocabularyCards(route().params);wireCatalogCovers();}
}
function wireYearFilter(){
  const filter=main.querySelector('[data-year-filter]');if(!filter)return;
  syncYearFilter(readYears(route().params));
  if(yearFilterOpen)setYearFilterOpen(true,{reveal:false});
  filter.querySelector('#year-filter-button').addEventListener('click',()=>{setYearFilterOpen(!yearFilterOpen);if(yearFilterOpen)filter.querySelector('#year-filter-all').focus();});
  filter.addEventListener('change',event=>{
    const box=event.target;
    if(box.matches('[data-year-all]'))applyYears(box.checked?[...ALL_YEARS]:[]);
    else if(box.matches('[data-year]'))applyYears([...filter.querySelectorAll('[data-year]:checked')].map(b=>Number(b.value)));
  });
  filter.querySelector('[data-year-clear]').addEventListener('click',()=>applyYears([]));
  filter.querySelector('[data-year-done]').addEventListener('click',()=>setYearFilterOpen(false,{focusButton:true}));
  filter.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&yearFilterOpen){event.preventDefault();setYearFilterOpen(false,{focusButton:true});return;}
    if((event.key==='ArrowDown'||event.key==='ArrowUp')&&yearFilterOpen){
      const items=[...filter.querySelectorAll('#year-filter-panel input,#year-filter-panel button')];const at=items.indexOf(document.activeElement);
      if(at<0&&document.activeElement!==filter.querySelector('#year-filter-button'))return;
      event.preventDefault();items[(at+(event.key==='ArrowDown'?1:items.length-1))%items.length]?.focus();
    }
  });
  // Keyboard users tabbing out of the panel close it (relatedTarget is null for taps on iPad, so taps never close it here).
  filter.addEventListener('focusout',event=>{if(yearFilterOpen&&event.relatedTarget&&!filter.contains(event.relatedTarget))setYearFilterOpen(false);});
}
document.addEventListener('pointerdown',event=>{const filter=main.querySelector('[data-year-filter]');if(yearFilterOpen&&filter&&!filter.contains(event.target))setYearFilterOpen(false);});
window.addEventListener('resize',()=>{if(yearFilterOpen)setYearFilterOpen(true,{reveal:false});});
function render({focus=false}={}){
  releaseReferenceView();releaseReferenceView=()=>{};
  releaseTyping();releaseTyping=()=>{};
  releaseRadicals();releaseRadicals=()=>{};
  const {page,params}=route();
  const viewRequest=++studentViewRequest;
  main.classList.toggle('year-level-page',page==='home');
  const renderers={reference:()=>referenceView(params.get('id'),params.get('topic')),journey:()=>'<section id="journey-view"><p role="status">Loading Learning Journey…</p></section>',unit:()=>'<section class="student-unit-view" id="student-unit-view"><p role="status">Loading Unit…</p></section>',home:()=>home(params),vocabulary:()=>catalogPage('vocabulary',params),units:()=>catalogPage('units',params),activities:activitiesPage,'listening-games':listeningGamesPage,'vocabulary-games':vocabularyGamesPage,topics:()=>topics(params),pinyin:()=>learningPage('pinyin'),'pinyin-basics':()=>basicsPage({chartAvailable:INITIALS_CHART_AVAILABLE}),'pinyin-practice':practicePage,'pinyin-initials-finals':()=>initialsFinalsPage({chartAvailable:INITIALS_CHART_AVAILABLE}),'pinyin-initials':()=>initialsChartPage({chartAvailable:INITIALS_CHART_AVAILABLE,showHanzi:params.get('hanzi')==='1'}),hanzi:()=>learningPage('hanzi'),'hanzi-basics':hanziBasicsPage,'hanzi-sight-characters':sightCharactersPage,'hanzi-practice':hanziPracticePage,'hanzi-typing':()=>'<p class="loading">Loading Typing Practice…</p>',...Object.fromEntries(HANZI_COMING_SOON_PAGES.map(name=>[name,()=>hanziComingSoonPage(name)])),about,search:()=>searchPage(params)};
  if(radicalSlug(page)!==undefined)renderers[page]=()=>'<p class="loading">Loading Radicals…</p>';
  main.innerHTML=renderers[page]?renderers[page]():`<section class="banner green"><div><h1>Page not found</h1><p class="subtitle"><a class="inline-link" href="#/">Return Home</a></p></div></section>`;
  document.title=`${({'home':'Home',journey:'Learning Journey',vocabulary:'Vocabulary',units:'Units',unit:'Unit',activities:'Activities','listening-games':'Listening Masters','vocabulary-games':'Vocabulary Games',topics:'Topics',reference:'Learning Reference',pinyin:'Pinyin','pinyin-basics':'Basics','pinyin-practice':'Practice','pinyin-initials-finals':'Initials & Finals','pinyin-initials':'Initials',hanzi:'Hanzi',...HANZI_TITLES,about:'About',search:'Search'})[page]||'Page not found'} · The Mandarin Room`;
  setRouteRobots(robotsFor(page));
  document.querySelectorAll('nav [data-page]').forEach(a=>{if(a.dataset.page===(page==='unit'||page==='journey'?'home':page==='listening-games'||page==='vocabulary-games'?'activities':page==='reference'?'topics':page.startsWith('pinyin-')?'pinyin':page.startsWith('hanzi-')?'hanzi':page))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(page==='journey'){
    const raw=params.get('year'), grade=/^[0-6]$/.test(raw||'')?Number(raw):null;
    if(grade===null)document.querySelector('#journey-view').innerHTML='<h1>Choose your year level</h1><p><a href="#/">Return to the homepage</a></p>';
    else loadJourney(grade).then(journey=>{if(viewRequest!==studentViewRequest)return;const container=document.querySelector('#journey-view');if(container)container.innerHTML=renderJourney(journey,grade);});
  }
  if(page==='unit')getStudentUnit(params.get('unit')).then(unit=>{
    if(viewRequest!==studentViewRequest)return;
    const container=document.querySelector('#student-unit-view');if(!container)return;
    container.innerHTML=renderUnit(unit,{student:true,backHref:'#/'}).replace('← All units','← Choose your year level');
    if(unit)document.title=`${unit.englishTitle} · The Mandarin Room`;
    focusLesson(container,params.get('lesson'));
  });
  if(page==='vocabulary'){wireAudio();wireYearFilter();}
  if(page==='reference'){releaseReferenceView=wireReferenceView(main)||(()=>{});const item=publishedReferences().find(item=>item.id===params.get('id'));if(item)document.title=`${item.title} · The Mandarin Room`;}
  if(page==='pinyin-initials')wirePinyinModes();
  if(page==='hanzi-typing')openTyping(params,()=>viewRequest===studentViewRequest);
  if(radicalSlug(page)!==undefined)openRadicals(radicalSlug(page),()=>viewRequest===studentViewRequest);
  wireCatalogCovers();
  const activeNav=document.querySelector('.site-header nav [aria-current=page]');
  if(activeNav){const nav=activeNav.parentElement,linkRect=activeNav.getBoundingClientRect(),navRect=nav.getBoundingClientRect();if(linkRect.left<navRect.left)nav.scrollLeft-=navRect.left-linkRect.left+8;else if(linkRect.right>navRect.right)nav.scrollLeft+=linkRect.right-navRect.right+8;}
  const topicInput=document.querySelector('#topic-filter');if(topicInput)topicInput.addEventListener('input',()=>{
    const q=topicInput.value.trim().toLowerCase();const matched=TOPICS.filter(t=>`${t.title} ${t.chinese} ${t.description}`.toLowerCase().includes(q));
    document.querySelector('#topic-grid').innerHTML=matched.map(topic=>topicCard(topic)).join('')||'<p class="no-results">No matching topics. Try another word.</p>';
    document.querySelector('#topic-count').textContent=`${matched.length} topic${matched.length===1?'':'s'}`;
  });
  const search=document.querySelector('#resource-search');if(search)search.addEventListener('input',()=>{
    const resources=selectResources(allResources(),{query:search.value});
    document.querySelector('#search-summary').textContent=`${resources.length} resources found`;
    document.querySelector('#search-results').innerHTML=resources.map(resourceCard).join('')||'<p class="no-results">No matching public resources. Try another word.</p>';
    history.replaceState(null,'',`#/search${search.value?'?q='+encodeURIComponent(search.value):''}`);
  });
  const form=document.querySelector('.contact-form');if(form)form.addEventListener('submit',e=>e.preventDefault());
  if(focus){main.focus({preventScroll:true});window.scrollTo(0,0);if(page==='home' && /^[0-6]$/.test(params.get('year')||'')){document.querySelector('#year-resource-heading')?.focus({preventScroll:true});main.querySelector('.resource-area')?.scrollIntoView({block:'start'});}}
}
const backdrop=document.querySelector('#modal'),modal=backdrop.querySelector('.modal');let returnFocus=null;
function showModal(title,html){returnFocus=document.activeElement;document.querySelector('#modal-content').innerHTML=`<h2 id="modal-title">${title}</h2>${html}`;backdrop.hidden=false;document.body.style.overflow='hidden';main.setAttribute('aria-hidden','true');document.querySelector('.site-header').setAttribute('aria-hidden','true');document.querySelector('.site-footer').setAttribute('aria-hidden','true');modal.focus();}
let adminMode=false,adminSessionPromise;
function closeModal(){adminMode=false;backdrop.hidden=true;document.body.style.overflow='';main.removeAttribute('aria-hidden');document.querySelector('.site-header').removeAttribute('aria-hidden');document.querySelector('.site-footer').removeAttribute('aria-hidden');if(returnFocus?.isConnected)returnFocus.focus();}
document.querySelector('#modal-close').onclick=closeModal;
backdrop.addEventListener('click',e=>{if(e.target===backdrop)closeModal();});
document.addEventListener('keydown',e=>{
  if(backdrop.hidden)return;if(e.key==='Escape'){closeModal();return;}
  if(e.key==='Tab'){const controls=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')];const first=controls[0],last=controls[controls.length-1];
    if(e.shiftKey&&(document.activeElement===first||document.activeElement===modal)){e.preventDefault();last?.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===modal)){e.preventDefault();first?.focus();}}
});
document.querySelector('#admin-open').onclick=async()=>{
  adminMode=true;
  showModal('Admin Login','<p>Sign in to manage The Mandarin Room.</p><p role="status">Loading Google sign-in…</p><p class="data-note">Authorised administrators only</p>');
  try{
    if(!adminSessionPromise)adminSessionPromise=import('./admin-session.mjs?v=units-admin-1').then(({startAdminSession})=>startAdminSession(panel=>{
      if(adminMode&&!backdrop.hidden)document.querySelector('#modal-content').innerHTML=`<h2 id="modal-title">${panel.title}</h2>${panel.html}`;
    })).catch(error=>{adminSessionPromise=null;throw error;});
    const session=await adminSessionPromise;if(adminMode&&!backdrop.hidden)session.open();
  }catch(error){if(adminMode&&!backdrop.hidden)document.querySelector('#modal-content').innerHTML=`<h2 id="modal-title">Admin Login</h2><p role="status">Sign-in unavailable: ${escape(error.message)}</p><p>Close and reopen Teacher Login to try again.</p>`;}
};
backdrop.addEventListener('click',async event=>{const action=event.target.closest('[data-admin-action]');if(action&&adminSessionPromise)(await adminSessionPromise).act(action.dataset.adminAction);});
document.querySelector('#privacy-open').onclick=()=>showModal('Privacy',`<p>This integration frontend has no analytics, advertising trackers, student accounts or student information forms. It does not save search terms or curriculum content in browser storage.</p><p>Published resources and images are loaded from existing Google Firebase and GitHub Pages services. Those services receive ordinary network requests. Existing applications retain their own authentication, storage and microphone behaviour.</p><p>The contact form is disabled and sends nothing. Student speaking recordings remain under the existing app’s device-local workflow.</p>`);
function openUnit(id){if(state.units.some(unit=>unit.id===id))location.hash=`#/unit?unit=${encodeURIComponent(id)}`;}
function openLearning(key){
  if(key==='pinyin:tones')showModal('Four Tones & Neutral Tone',`<p>Mandarin uses four main tones and a neutral tone. A tone can change a word’s meaning.</p><div class="tone-grid"><span><b lang="zh-Latn-pinyin">mā</b>1 · high and level</span><span><b lang="zh-Latn-pinyin">má</b>2 · rising</span><span><b lang="zh-Latn-pinyin">mǎ</b>3 · low / dipping</span><span><b lang="zh-Latn-pinyin">mà</b>4 · falling</span><span><b lang="zh-Latn-pinyin">ma</b>Neutral · light</span></div><p>The third tone often stays low in connected speech. Neutral-tone syllables have no tone mark. Listening and pronunciation practice are coming soon.</p>`);
  if(key==='hanzi:basic')showModal('Basic Characters',`<p>Start by noticing the shape and meaning of a few common characters.</p><div class="character-examples"><span><b lang="zh-Hans">人</b><span lang="zh-Latn-pinyin">rén</span> · person</span><span><b lang="zh-Hans">口</b><span lang="zh-Latn-pinyin">kǒu</span> · mouth</span><span><b lang="zh-Hans">山</b><span lang="zh-Latn-pinyin">shān</span> · mountain</span></div><p>Verified stroke-order demonstrations and writing practice are coming soon.</p>`);
}
main.addEventListener('click',event=>{
  const unit=event.target.closest('[data-unit]');if(unit){event.preventDefault();openUnit(unit.dataset.unit);return;}
  const action=event.target.closest('[data-action]');if(action){if(action.dataset.action==='retry')refreshData();return;}
  const learningButton=event.target.closest('[data-learning]');if(learningButton)openLearning(learningButton.dataset.learning);
});
window.addEventListener('hashchange',()=>{stopAudio();closeModal();yearFilterOpen=false;render({focus:true});});
let refreshVersion=0;
async function refreshData(){
  const version=++refreshVersion;state.vocabularyStatus='loading';state.unitsStatus='loading';render();
  const [vocabulary,units]=await Promise.allSettled([loadVocabulary(),loadUnits()]);if(version!==refreshVersion)return;
  state.vocabularyStatus=vocabulary.status==='fulfilled'?'ready':'error';state.unitsStatus=units.status==='fulfilled'?'ready':'error';
  state.vocabulary=vocabulary.status==='fulfilled'?vocabulary.value:[];state.units=units.status==='fulfilled'?units.value:[];
  // The static reference view does not consume these results. Keep its zoom, focus and full-screen state.
  if(route().page==='reference')return;
  // Typing Practice does not use them either: a re-render would throw away the student's exercise.
  if(route().page==='hanzi-typing')return;
  // Nor does Radicals: a re-render would play the strokes again.
  if(route().page.startsWith('hanzi-radical'))return;
  // Preserve an in-progress search while initial public data finishes loading.
  const active=document.activeElement;const activeId=active?.id;const value=(active instanceof HTMLInputElement||active instanceof HTMLSelectElement)?active.value:null;
  render();if(activeId&&value!==null){const input=document.getElementById(activeId);if(input){input.value=value;input.focus();input.dispatchEvent(new Event('input'));}}
}
refreshData();

document.querySelector('.skip-link').addEventListener('click',event=>{event.preventDefault();main.focus();main.scrollIntoView();});
