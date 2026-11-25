import {TOPICS,LEGACY_TOPIC_IDS} from './catalog.mjs';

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
  if(path.replace(/\/$/,'')==='/pinyin/initials-finals')return {page:'pinyin-initials-finals',params,redirect:null};
  if(path.replace(/\/$/,'')==='/pinyin/initials')return {page:'pinyin-initials',params,redirect:null};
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
