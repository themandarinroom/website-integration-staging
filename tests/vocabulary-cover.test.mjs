import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {vocabularyResources} from '../dist/catalog.mjs';
import {publishedQuery,decodeFields} from '../dist/public-data.mjs';

const base={id:'prep-colours-i',yearLevel:0,title:'Colours I',chineseTitle:'颜色 I',description:'',published:true,
  items:[{id:'red',chinese:'红色',pinyin:'hong se',english:'red',image:'https://example.org/red.png',audio:{aiEnabled:true}}]};
const uploaded='https://firebasestorage.googleapis.com/v0/b/the-mandarin-room.firebasestorage.app/o/vocabulary%2Fprep-colours-i%2Fcover%2Fimage-1794991838909.webp?alt=media&token=t';

test('the public query requests the saved cover field and still excludes private fields',()=>{
  const fields=publishedQuery.structuredQuery.select.fields.map(f=>f.fieldPath);
  assert.ok(fields.includes('coverImage'));
  for(const hidden of ['coverImageStoragePath','updatedBy','updatedAt'])assert.ok(!fields.includes(hidden));
});
test('uploaded, external and AI-generated covers all map to the card',()=>{
  for(const coverImage of [uploaded,'https://example.org/cover.png','https://firebasestorage.googleapis.com/v0/b/x/o/vocabulary%2Fs%2Fcover%2Fimage-1.webp?alt=media'])
    assert.equal(vocabularyResources([{...base,coverImage}])[0].coverImage,coverImage);
});
test('missing, removed or unsafe covers fall back to no cover',()=>{
  for(const coverImage of [undefined,null,'','http://example.org/a.png','javascript:alert(1)','data:image/png;base64,AAAA','https://user:pw@example.org/a.png'])
    assert.equal(vocabularyResources([{...base,coverImage}])[0].coverImage,'');
});
test('a Firestore REST document with a cover decodes end to end',()=>{
  const fields={id:{stringValue:'prep-colours-i'},yearLevel:{integerValue:'0'},title:{stringValue:'Colours I'},chineseTitle:{stringValue:'颜色 I'},description:{stringValue:''},published:{booleanValue:true},coverImage:{stringValue:uploaded},items:{arrayValue:{values:[]}}};
  assert.equal(vocabularyResources([decodeFields(fields)])[0].coverImage,uploaded);
  assert.equal(vocabularyResources([decodeFields({...fields,coverImage:{nullValue:null}})])[0].coverImage,'');
});
test('card renderer uses the saved cover first and keeps the old artwork as the load-failure fallback',()=>{
  const app=fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
  assert.match(app,/resource\.coverImage\?`<img class="clip-art catalog-cover catalog-saved-cover" src="\$\{escape\(resource\.coverImage\)\}"/);
  assert.match(app,/<template data-cover-fallback>\$\{defaultArt\}<\/template>/);
  assert.match(app,/catalog-placeholder" lang="zh-Hans" aria-hidden="true">文</);
  assert.match(app,/function wireCatalogCovers\(\)/);
  assert.match(app,/\n  wireCatalogCovers\(\);\n/);
});
test('Numbers 0-10, Family and Age show the owner pictures; a saved cover still wins',()=>{
  const app=fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
  for(const name of ['numbers','family','age']){
    const bytes=fs.readFileSync(new URL(`../dist/assets/vocabulary-covers/${name}.webp`,import.meta.url));
    assert.equal(bytes.subarray(0,4).toString('latin1')+bytes.subarray(8,12).toString('latin1'),'RIFFWEBP');
    assert.ok(bytes.length<60000,`${name}.webp stays small for classroom iPads`);
  }
  const maps=app.slice(app.indexOf('const SPRITE='),app.indexOf('const yearBadge=')),card=app.slice(app.indexOf('function topicCard('),app.indexOf('function topics('));
  const context=vm.createContext({art:()=>'<svg data-sprite></svg>',yearBadge:()=>'',escape:s=>String(s),yearLabel:y=>`Year ${y}`,resourceRoute:()=>'',allResources:()=>[],topicYears:()=>[],state:{},arrow:''});
  vm.runInContext(maps+card,context);
  const html=(id,coverImage='')=>context.topicCard({id:'people'},{type:'vocabulary',id,title:'T',chinese:'',year:3,url:'u',coverImage});
  for(const [id,name] of [['prep-numbers','numbers'],['year2-family','family'],['year3-age','age']])
    assert.ok(html(id).includes(`<div class="topic-top"><img class="clip-art catalog-cover" src="assets/vocabulary-covers/${name}.webp"`),id);
  assert.match(html('year1-body-parts'),/<div class="topic-top"><svg data-sprite>/);
  assert.match(html('year3-age','https://example.com/age.webp'),/<div class="topic-top"><img class="clip-art catalog-cover catalog-saved-cover" src="https:\/\/example\.com\/age\.webp"/);
});
