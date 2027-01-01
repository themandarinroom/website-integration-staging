import {TOPICS,LEGACY_TOPIC_IDS} from './catalog.mjs';
import {OPEN_RADICALS,RADICALS_PATH,radicalPage} from './radicals/radicals.mjs?v=radicals-h-1';

// Hanzi sub-page paths → app page names (see dist/hanzi/hanzi-view.mjs HANZI_ROUTES).
export const HANZI_PAGES=Object.freeze({
  '/hanzi/dictionary':'hanzi-dictionary',
  '/hanzi/basics':'hanzi-basics','/hanzi/basics/strokes':'hanzi-strokes','/hanzi/basics/radicals':'hanzi-radicals',
  ...Object.fromEntries(OPEN_RADICALS.map(r=>[`${RADICALS_PATH}/${r.slug}`,radicalPage(r.slug)])),
  '/hanzi/sight-characters':'hanzi-sight-characters','/hanzi/sight-characters/origins':'hanzi-origins',
  '/hanzi/sight-characters/36-characters':'hanzi-36-characters',
  '/hanzi/practice':'hanzi-practice','/hanzi/practice/typing':'hanzi-typing','/hanzi/practice/sorting':'hanzi-sorting',
  '/hanzi/practice/character-builder':'hanzi-character-builder'
});
export function parseRoute(hash='') {
  const raw=hash.replace(/^#/,'')||'/';
  const split=raw.indexOf('?');
  const path=split<0?raw:raw.slice(0,split);
  const params=new URLSearchParams(split<0?'':raw.slice(split+1));
  const name=path.split('/')[1]||'home';
  // Sub-page of Activities; the top-level navigation still marks Activities as current.
  if(path.replace(/\/$/,'')==='/activities/listening-games')return {page:'listening-games',params,redirect:null};
  if(path.replace(/\/$/,'')==='/activities/vocabulary-games')return {page:'vocabulary-games',params,redirect:null};
  // Sub-pages of Pinyin; the top-level navigation still marks Pinyin as current.
  if(path.replace(/\/$/,'')==='/pinyin/basics')return {page:'pinyin-basics',params,redirect:null};
  if(path.replace(/\/$/,'')==='/pinyin/practice')return {page:'pinyin-practice',params,redirect:null};
  if(path.replace(/\/$/,'')==='/pinyin/initials-finals')return {page:'pinyin-initials-finals',params,redirect:null};
  if(path.replace(/\/$/,'')==='/pinyin/initials')return {page:'pinyin-initials',params,redirect:null};
  // Sub-pages of Hanzi (Hanzi Redesign Phase A); the top-level navigation still marks Hanzi as current.
  // Any other /hanzi/… path keeps opening the Hanzi page, as before.
  const hanziPage=HANZI_PAGES[path.replace(/\/$/,'')];
  if(hanziPage)return {page:hanziPage,params,redirect:null};
  // A radical that does not exist opens the Radicals home.
  if(path.startsWith(`${RADICALS_PATH}/`))return {page:'hanzi-radicals',params,redirect:null};
  if(name==='units')return {page:'home',params:new URLSearchParams(),redirect:'#/'};
  // Links to a pre-November 2026 topic (e.g. ?topic=family) open its new topic and keep working after refresh.
  const legacyTopic=LEGACY_TOPIC_IDS[params.get('topic')];
  if(legacyTopic){params.set('topic',legacyTopic);return {page:name==='year-levels'?'home':name,params,redirect:`#${name==='year-levels'?'/':path}?${params.toString()}`};}
  const legacy=name==='year-levels';
  const query=params.toString();
  return {page:legacy?'home':name,params,redirect:legacy?`#/${query?'?'+query:''}`:null};
}
export function readFilters(params) {
  const year=params.get('year');
  const topic=params.get('topic');
  return {year:/^[0-6]$/.test(year||'')?Number(year):null,
    topic:TOPICS.some(t=>t.id===topic)?topic:null,query:params.get('q')||''};
}
// Vocabulary year-level filter (multi-select). The selection lives in the URL hash, so Back from a vocabulary set
// restores it and a fresh visit to #/vocabulary shows All year levels. No browser storage.
// No parameter → all seven; year=N → one (existing links); years=1,3 → several; years=none → nothing selected.
export const ALL_YEARS=Object.freeze([0,1,2,3,4,5,6]);
export function readYears(params) {
  const several=params.get('years');
  if(several==='none')return [];
  if(several!==null){
    const years=ALL_YEARS.filter(y=>several.split(',').includes(String(y)));
    return years.length?years:[...ALL_YEARS];
  }
  const one=params.get('year');
  return /^[0-6]$/.test(one||'')?[Number(one)]:[...ALL_YEARS];
}
export function vocabularyRoute(years,{topic=null,query=''}={}) {
  const chosen=ALL_YEARS.filter(y=>Array.isArray(years)&&years.includes(y));
  const params=new URLSearchParams();
  if(chosen.length===1)params.set('year',String(chosen[0]));
  else if(chosen.length===0)params.set('years','none');
  else if(chosen.length<ALL_YEARS.length)params.set('years',chosen.join(','));
  if(TOPICS.some(t=>t.id===topic))params.set('topic',topic);
  if(query.trim())params.set('q',query.trim());
  const encoded=params.toString().replace(/%2C/g,',');
  return `#/vocabulary${encoded?'?'+encoded:''}`;
}
export function yearFilterLabel(years) {
  const count=ALL_YEARS.filter(y=>years.includes(y)).length;
  if(count===ALL_YEARS.length)return 'All year levels';
  if(count===0)return 'Select year levels';
  if(count===1){const y=ALL_YEARS.find(y=>years.includes(y));return y===0?'Prep':`Year ${y}`;}
  return `${count} year levels`;
}
export function resourceRoute(page,{year=null,topic=null,query=''}={}) {
  const params=new URLSearchParams();
  if(Number.isInteger(year)&&year>=0&&year<=6)params.set('year',String(year));
  if(TOPICS.some(t=>t.id===topic))params.set('topic',topic);
  if(query.trim())params.set('q',query.trim());
  const encoded=params.toString();
  return `#/${page==='home'?'':page}${encoded?'?'+encoded:''}`;
}
// 2026 Public Beta indexing policy: only the homepage may be indexed; every other route (Journeys, Units,
// catalogues, search, unknown pages) asks search engines not to index it. This is not access control:
// unpublished content is refused by Firestore rules whatever this says.
export function robotsFor(page) { return page==='home' ? null : 'noindex'; }
