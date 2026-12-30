// Read-only audit of published content for Typing Practice Phase C. Anonymous GET/query only; writes nothing online.
//   node scripts/typing-content/audit.mjs [report.json]
import fs from 'node:fs';
import {publishedQuery, decodeFields} from '../../dist/public-data.mjs';
import {fromVocabularyItem, fromSpeakingLine, collect} from '../../dist/typing/content.mjs';
import {parseLexicon, createCandidateEngine} from '../../dist/typing/candidates.mjs';
import lexicon from '../../dist/typing/lexicon-data.mjs';

const ROOT = 'https://firestore.googleapis.com/v1/projects/the-mandarin-room/databases/(default)/documents';
const rows = await (await fetch(`${ROOT}:runQuery`, {method: 'POST', body: JSON.stringify(publishedQuery)})).json();
const sets = rows.filter(r => r.document).map(r => decodeFields(r.document.fields)).filter(s => !s.deleted);
const vocabulary = sets.flatMap(s => s.items.map(i => fromVocabularyItem(i, s.id)));
// Speaking Practice cannot be listed without a teacher account; only each year's current practice is public.
const speaking = [], years = [];
for (let y = 0; y <= 6; y++) {
  const id = y ? `year-${y}` : 'prep', r = await fetch(`${ROOT}/yearLevels/${id}`);
  if (!r.ok) { years.push(`${id}: none published (${r.status})`); continue; }
  const p = decodeFields((await r.json()).fields); years.push(`${id}: ${p.lessonTitle}`);
  for (const line of ['core', 'challenge']) speaking.push(fromSpeakingLine(p.practices?.[line], id, line));
}
const engine = createCandidateEngine(parseLexicon(lexicon));
const {levels, skipped} = collect([...vocabulary, ...speaking]);
// Rank of each Level 1 and Level 2 text as one choice (9 = last on the first page).
const beyond = [...levels[1], ...levels[2]].map(l => [l.text, engine.candidates(l.pinyin.join('').replace(/ü/g, 'v')).findIndex(c => c.text === l.text) + 1]).filter(([, n]) => n < 1 || n > 9)
  .map(([text, n]) => `${text}: ${n ? `choice ${n}` : 'type in parts'}`);
const report = {date: new Date().toISOString(), sets: sets.length, vocabularyItems: vocabulary.length, speakingYears: years, speakingLines: speaking.length,
  lessons: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v.length])), notOnFirstPage: beyond,
  level4: levels[4].map(l => `${l.text}  (${l.source})`), skipped: skipped.map(s => `${s.text}  (${s.source}): ${s.problem}`)};
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
