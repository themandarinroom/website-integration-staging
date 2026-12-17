import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {ALL_YEARS,readYears,vocabularyRoute,yearFilterLabel,parseRoute,readFilters} from '../dist/routing.mjs';
import {selectByYears,vocabularyResources,selectResources,TOPICS,yearLabel} from '../dist/catalog.mjs';

const app=fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../dist/styles.css',import.meta.url),'utf8');
const params=hash=>parseRoute(hash).params;

// Published sets as Firestore returns them (one integer yearLevel each), plus rows the page must keep hiding.
const rows=[
  ['prep-numbers',0],['prep-colours-i',0],['year1-pets',1],['year2-family',2],['year3-age',3],['year3-fruit',3],
  ['year4-weather',4],['year5-countries',5],['year6-christmas-i',6]
].map(([id,yearLevel])=>({id,yearLevel,title:id,published:true,topicIds:['numbers'],items:[]}));
const hidden=[
  {id:'year6-d2-cors-test',published:true,deleted:true,yearLevel:6,title:'Deleted'},
  {id:'draft-set',published:false,yearLevel:2,title:'Draft'},
  {id:'no-year-set',published:true,title:'No year'},
  {id:'all-years-set',published:true,yearLevel:'all',title:'All'},
  {id:'year-seven-set',published:true,yearLevel:7,title:'Seven'}
];
const sets=vocabularyResources([...rows,...hidden]);
const ids=list=>list.map(r=>r.id);

test('T01 default: no year parameter selects all seven year levels and shows every eligible set',()=>{
  assert.deepEqual(readYears(params('#/vocabulary')),[0,1,2,3,4,5,6]);
  assert.deepEqual(ids(selectByYears(sets,readYears(params('#/vocabulary')))),ids(sets));
  assert.equal(sets.length,9);
});
test('T02 one year level: existing ?year=N links and single selections show only that year',()=>{
  for(const y of ALL_YEARS){
    assert.deepEqual(readYears(params(`#/vocabulary?year=${y}`)),[y]);
    assert(selectByYears(sets,[y]).every(r=>r.year===y));
    assert.equal(vocabularyRoute([y]),`#/vocabulary?year=${y}`);
  }
  assert.deepEqual(ids(selectByYears(sets,[3])),['year3-age','year3-fruit']);
});
test('T03/T04 several year levels: OR logic, combined sets in the existing order; removing one updates the result',()=>{
  assert.deepEqual(ids(selectByYears(sets,[3,0])),['prep-numbers','prep-colours-i','year3-age','year3-fruit']);
  assert.deepEqual(ids(selectByYears(sets,[0])),['prep-numbers','prep-colours-i']);
  assert.deepEqual(readYears(params('#/vocabulary?years=5,1,3')),[1,3,5]);
  assert.equal(vocabularyRoute([5,1,3]),'#/vocabulary?years=1,3,5');
});
test('T06 a set is listed once even when it is supplied twice; selections never duplicate',()=>{
  const doubled=[...sets,sets[0]];
  assert.equal(selectByYears(doubled,ALL_YEARS).filter(r=>r.id==='prep-numbers').length,1);
  assert.deepEqual(readYears(params('#/vocabulary?years=2,2,2,4')),[2,4]);
});
test('T07 empty selection is its own state (years=none), never read as All year levels',()=>{
  assert.equal(vocabularyRoute([]),'#/vocabulary?years=none');
  assert.deepEqual(readYears(params('#/vocabulary?years=none')),[]);
  assert.deepEqual(selectByYears(sets,[]),[]);
});
test('T08 button labels follow the agreed table',()=>{
  assert.equal(yearFilterLabel([0,1,2,3,4,5,6]),'All year levels');
  assert.equal(yearFilterLabel([0]),'Prep');
  assert.equal(yearFilterLabel([3]),'Year 3');
  assert.equal(yearFilterLabel([1,4]),'2 year levels');
  assert.equal(yearFilterLabel([0,2,6]),'3 year levels');
  assert.equal(yearFilterLabel([0,1,2,3,4,5]),'6 year levels');
  assert.equal(yearFilterLabel([]),'Select year levels');
});
test('T11 the selection round-trips through the URL hash (Back from a set restores it); All writes a clean URL',()=>{
  for(const years of [[],[0],[2,5],[0,1,2,3,4,6],[...ALL_YEARS]])assert.deepEqual(readYears(params(vocabularyRoute(years))),years);
  assert.equal(vocabularyRoute([...ALL_YEARS]),'#/vocabulary');
  assert.equal(vocabularyRoute([1,2],{topic:'numbers',query:'数字'}),'#/vocabulary?years=1,2&topic=numbers&q=%E6%95%B0%E5%AD%97');
  assert.deepEqual(readFilters(params(vocabularyRoute([1,2],{topic:'numbers'}))).topic,'numbers');
  // Malformed or unknown values fall back to All rather than an empty page.
  for(const bad of ['years=','years=7,8','years=abc','year=9'])assert.deepEqual(readYears(new URLSearchParams(bad)),[...ALL_YEARS]);
  // No browser storage: the filter is URL-only, consistent with the site's privacy statement.
  assert(!/localStorage|sessionStorage|indexedDB/.test(app));
});
test('T15 published-content visibility is unchanged: unpublished, deleted and invalid-year sets stay hidden under every selection',()=>{
  for(const id of hidden.map(h=>h.id))assert(!ids(sets).includes(id));
  assert.deepEqual(ids(selectByYears(sets,ALL_YEARS)),ids(selectResources(sets)));
  // The filter reads the existing yearLevel only; no separate mapping of sets to year levels.
  assert(!/year[1-6]-[a-z-]+'\s*:\s*\[?\d/.test(fs.readFileSync(new URL('../dist/catalog.mjs',import.meta.url),'utf8')));
});

// Render the Vocabulary page markup in isolation.
function renderPage(hash,{status='ready',open=false}={}) {
  const source=app.slice(app.indexOf('let yearFilterOpen=false;'),app.indexOf('function activitiesPage('));
  const context=vm.createContext({ALL_YEARS,readYears,readFilters,yearFilterLabel,yearLabel,selectByYears,TOPICS,
    state:{vocabulary:status==='loading'?[]:sets,vocabularyStatus:status},escape:s=>String(s),resourceRoute:()=>'#/units',
    topicCard:(topic,r)=>`<article class="topic-card" data-id="${r.id}"></article>`,
    loadingOrEmpty:(type,message)=>status==='loading'?'<p class="empty-state" role="status">Loading published vocabulary…</p>':`<p class="empty-state">${message}</p>`});
  vm.runInContext(source+`;yearFilterOpen=${open};`,context);
  return context.catalogPage('vocabulary',params(hash));
}
test('T05/T08 markup: "Show all" is replaced by the year-level button with chevron, All first and separated, Prep → Year 6, Clear and Done',()=>{
  const html=renderPage('#/vocabulary');
  assert(!html.includes('Show all'));assert(!html.includes('View All'));
  assert.match(html,/class="catalog-heading vocabulary-heading"><h1>Vocabulary<\/h1><div class="year-filter"/);
  assert.match(html,/<button type="button" class="year-filter-button" id="year-filter-button" aria-haspopup="true" aria-expanded="false" aria-controls="year-filter-panel">/);
  assert.match(html,/<span id="year-filter-label">All year levels<\/span><svg class="year-filter-chevron"/);
  assert.match(html,/id="year-filter-panel" role="group" aria-label="Filter vocabulary by year level" hidden>/);
  const labels=[...html.matchAll(/<input type="checkbox"[^>]*>(?:<span[^>]*aria-hidden="true"><\/span>)?<span>([^<]+)<\/span>/g)].map(m=>m[1]);
  assert.deepEqual(labels,['All year levels','Prep','Year 1','Year 2','Year 3','Year 4','Year 5','Year 6']);
  assert(html.indexOf('year-filter-all')<html.indexOf('year-filter-years'),'All year levels sits above the separated year list');
  assert.equal((html.match(/data-year checked/g)||[]).length,7);assert.match(html,/data-year-all checked/);
  assert.match(html,/data-year-clear>Clear<\/button><button type="button" class="button year-filter-done" data-year-done>Done<\/button>/);
  assert.equal((html.match(/<article class="topic-card"/g)||[]).length,9);
});
test('T03/T07 markup: selections check the right boxes; the empty state is the agreed message',()=>{
  const two=renderPage('#/vocabulary?years=0,3');
  assert.match(two,/2 year levels/);assert.match(two,/value="0" data-year checked/);assert.match(two,/value="3" data-year checked/);
  assert.doesNotMatch(two,/data-year-all checked/);assert.equal((two.match(/<article/g)||[]).length,4);
  const none=renderPage('#/vocabulary?years=none');
  assert.match(none,/Select year levels/);assert.match(none,/<p class="empty-state">Select a year level to explore vocabulary\.<\/p>/);
  assert.doesNotMatch(none,/<article/);
  assert.match(renderPage('#/vocabulary',{status:'loading'}),/Loading published vocabulary/);
  assert.match(renderPage('#/vocabulary',{open:true}),/aria-expanded="true"[^]*role="group" aria-label="Filter vocabulary by year level">/);
});
test('T05/T09/T10 behaviour wiring: All toggles every year, indeterminate for partial, updates in place, Done/Escape/outside close',()=>{
  assert.match(app,/applyYears\(box\.checked\?\[\.\.\.ALL_YEARS\]:\[\]\)/);
  assert.match(app,/all\.indeterminate=years\.length>0&&years\.length<ALL_YEARS\.length/);
  assert.match(app,/history\.replaceState\(history\.state,'',vocabularyRoute\(years,\{topic,query\}\)\)/);
  assert.match(app,/data-year-clear\]'\)\.addEventListener\('click',\(\)=>applyYears\(\[\]\)\)/);
  assert.match(app,/data-year-done\]'\)\.addEventListener\('click',\(\)=>setYearFilterOpen\(false,\{focusButton:true\}\)\)/);
  assert.match(app,/event\.key==='Escape'&&yearFilterOpen/);
  assert.match(app,/document\.addEventListener\('pointerdown'/);
  assert.match(app,/if\(page==='vocabulary'\)\{wireAudio\(\);wireYearFilter\(\);\}/);
});
test('T13/T14 layout: 44 px targets, 22 px checkboxes, panel bounded by the viewport, existing tokens',()=>{
  assert.match(css,/\.year-filter-option\{[^}]*min-height:var\(--tmr-control-height,44px\)/);
  assert.match(css,/\.year-filter-option input\{[^}]*width:22px;height:22px/);
  assert.match(css,/\.year-filter-panel\{[^}]*right:0;[^}]*width:min\(260px,calc\(100vw - 32px\)\);max-height:min\(520px,calc\(100vh - 140px\)\);overflow-y:auto/);
  // vh, not dvh: older iPad Safari ignores the whole declaration if it meets an unknown unit.
  assert.doesNotMatch(css.slice(css.indexOf('Vocabulary year-level filter')),/dvh/);
  // On phones the heading row wraps, keeping the button right-aligned rather than overflowing the page.
  assert.match(css,/\.vocabulary-heading\{[^}]*flex-wrap:wrap/);assert.match(css,/\.year-filter\{[^}]*margin-left:auto/);
  // The panel is capped to the visible height when opened, and scrolled into view on short screens.
  assert.match(app,/panel\.style\.maxHeight=/);assert.match(app,/if\(reveal&&overflow>0\)window\.scrollBy\(0,overflow\)/);
  assert.match(css,/\.year-filter-button\{[^}]*border-radius:var\(--tmr-radius-button,10px\)/);
  assert.doesNotMatch(css.slice(css.indexOf('Vocabulary year-level filter')),/transition|animation/);
});
