// Writes the JSON copy of the Pinyin chart registry that the publication Functions use
// (vocabularylibrary functions-pinyin/charts.json). The content registry (dist/pinyin/initials-content.mjs) stays the
// only edited source; tests/pinyin-charts-export.test.mjs checks that the copy matches.
//   node scripts/export-pinyin-charts.mjs [outFile]      (prints to stdout without an argument)
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {CHART_ID, CONTENT_VERSION, RECORDING_SLOTS} from '../dist/pinyin/initials-content.mjs';

export function pinyinChartsJson() {
  const charts = {[CHART_ID]: {contentVersion: CONTENT_VERSION, slots: RECORDING_SLOTS.map(slot => slot.id)}};
  return JSON.stringify({schemaVersion: 1, generatedBy: 'website scripts/export-pinyin-charts.mjs', charts}, null, 2) + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (out) fs.writeFileSync(out, pinyinChartsJson()); else process.stdout.write(pinyinChartsJson());
}
