import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
// Optional argument: another payload folder to check (e.g. build/production). Default: dist/.
const root=process.argv[2]?new URL('file://'+path.resolve(process.argv[2])+'/'):new URL('../dist/',import.meta.url);
const allowed=new Set(['unit-management-layout.css','unit-management.html','unit-management.mjs','teacher-unit-data.mjs','publication-model.mjs','teacher-units/index.js','teacher-units/styles.css','teacher-units/library-order.mjs','units/index.html','admin-session.mjs','journey-model.mjs','journey-data.mjs','journey-view.mjs','journey-admin.mjs','journey-admin.html','journey.css','.nojekyll','index.html','robots.txt','styles.css','tmr-tokens.css','app.mjs','catalog.mjs','public-data.mjs','routing.mjs','learning-references.mjs','assets/learning-references/number-chart-0-100/number_chart_0_100.svg','assets/learning-references/number-chart-0-100/number_chart_0_100.png','assets/learning-references/number-chart-0-100/number_chart_0_100.pdf','assets/emblem.svg','assets/year-staircase.png','assets/home-hero-1755.webp','assets/home-hero-900.webp','assets/topics.png','assets/pinyin.png','assets/hanzi.png','assets/about.png','assets/australia-states.png','assets/topic-covers-transparent.png','assets/topic-time-weather.png','assets/topic-free-time.png','assets/topic-social-interactions.png','assets/topic-nature.png','assets/topic-community.png','assets/vocabulary-covers/numbers.webp','assets/vocabulary-covers/family.webp','assets/vocabulary-covers/age.webp','unit-viewer/unit-renderer.mjs','unit-viewer/student-data.mjs','unit-viewer/student-view.css','unit-viewer/firebase.js','unit-viewer/firebase-config.js','unit-publication.html','unit-publication.mjs','unit-publication.css','assets/listening-games/bingo-cover-800.webp','assets/listening-games/bingo-cover-1600.webp','assets/listening-games/great-wall-cover-800.webp','assets/listening-games/great-wall-cover-1600.webp','assets/vocabulary-games/tarsia-cover-800.webp','assets/vocabulary-games/tarsia-cover-1600.webp','pinyin/initials-content.mjs','pinyin/availability.mjs','pinyin/pinyin-view.mjs','pinyin/pinyin.css','assets/pinyin/basics-initials.webp','assets/pinyin/basics-finals.webp','assets/pinyin/basics-tones.webp','assets/pinyin/practice-sorting.webp','assets/pinyin/practice-syllable-builder.webp','assets/pinyin/practice-tongue-twisters.webp','hanzi/hanzi-view.mjs','hanzi/hanzi.css','assets/hanzi/home-dictionary.webp','assets/hanzi/home-basics.webp','assets/hanzi/home-sight-characters.webp','assets/hanzi/home-practice.webp','assets/hanzi/h01-strokes.webp','assets/hanzi/h02-radicals.webp','assets/hanzi/h03-origins.webp','assets/hanzi/h04-36-characters.webp','assets/hanzi/h05-typing-practice.webp','assets/hanzi/h06-sorting.webp','assets/hanzi/h07-character-builder.webp','pinyin-recorder.html','pinyin-recorder/availability.mjs','pinyin-recorder/recording-tasks.mjs','pinyin-recorder/browser-recorder.mjs','pinyin-recorder/draft-store.mjs','pinyin-recorder/recorder-session.mjs','pinyin-recorder/recorder-ui.mjs','pinyin-recorder/recorder-app.mjs','pinyin-recorder/cloud-draft-store.mjs','pinyin-recorder/review-model.mjs','pinyin-recorder/review-ui.mjs','pinyin-recorder/recorder.css']);
function walk(dir,prefix=''){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const relative=prefix+entry.name;const file=path.join(dir,entry.name);
  if(entry.isSymbolicLink())throw new Error('Symlinks are prohibited: '+relative);
  if(entry.isDirectory())walk(file,relative+'/');
  else{if(!allowed.delete(relative))throw new Error('Unexpected deployment file: '+relative);
   if(/\.(mjs|js|html|css|svg|txt)$/.test(relative)){
    const content=fs.readFileSync(file,'utf8');
    if(/PRIVATE KEY|service_account|client_secret|refresh_token|gh[pousr]_[A-Za-z0-9]{20,}/.test(content))throw new Error('Potential secret in '+relative);
   }
  }
 }
}
walk(fileURLToPath(root));if(allowed.size)throw new Error('Missing files: '+[...allowed].join(', '));
console.log('Deployment payload verified: 95 allowlisted static files; no backend, credentials, rules or private content.');
