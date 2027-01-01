// Makes the web copies of the owner's Radicals pictures. The owner's files are only read, never changed.
// Haze too faint to be part of the painting (opacity 16 of 255 or less) is cleared in the web copy, so no backdrop shows.
//   node scripts/radicals/build-pictures.mjs <owner's picture folder>      [folder for the cut pictures as PNG, or -] [one radical, such as dog]      (needs cwebp, ffmpeg)
// Each picture is named in the group's content file; a missing or wrong-size picture stops the script. Nothing is replaced.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url)), owner = process.argv[2], pngs = process.argv[3] === '-' ? undefined : process.argv[3], only = process.argv[4];
if (!owner) throw new Error('Usage: build-pictures.mjs <picture folder>');
// A picture with a stronger glow left around it needs a higher limit. Look at the web copy on white and on the panel colour.
const CLEAR = {'flower.png': 96};
// Group sheets of five pictures: where the owner's README says to cut, [row y, upper x1, upper x2, lower x].
const CUTS = {'dog.png': [505, 530, 1019, 521], 'insect.png': [503, 477, 1029, 479], 'bird.png': [509, 514, 996, 467], 'fish.png': [526, 467, 1019, 505], 'horse.png': [506, 495, 1041, 471], 'ox.png': [503, 511, 1018, 502],
  'Watercolor cattle and jail stickers.png': [503, 511, 1018, 502],
  'person.png': [501, 432, 971, 515], 'female.png': [505, 441, 1027, 438], 'Watercolor singer and children stickers.png': [472, 520, 979, 662], 'heart.png': [502, 494, 989, 502], 'hand.png': [509, 491, 999, 509], 'moon.png': [529, 500, 999, 662],
  'speech.png': [449, 431, 990, 768], 'food.png': [454, 533, 1005, 729], 'metal.png': [494, 522, 1085, 723], 'thread.png': [528, 487, 1005, 676], 'jade.png': [458, 522, 997, 751], 'knife.png': [550, 464, 1004, 731],
  'sun.png': [498, 517, 960, 764], 'rain.png': [524, 514, 1007, 752], 'foot.png': [512, 488, 1012, 686], 'movement.png': [546, 522, 1012, 737], 'walk.png': [491, 390, 898, 793], 'step.png': [482, 493, 1083, 706],
  'big.png': [498, 535, 1029, 770], 'small.png': [422, 510, 1041, 838], 'enclosure.png': [491, 505, 997, 891], 'roof.png': [495, 483, 1067, 750], 'door.png': [524, 427, 1046, 818], 'eye.png': [469, 449, 982, 670]};
const MARGIN = .94, SINGLE = {'Watercolor breakfast with toast and berries.png': '1254,1254'}; // one picture on its own sheet, not 3:2
// One picture of a sheet: cut, cleaned of haze and of single faint specks, and centred on a clear 3:2 canvas. Never enlarged.
function cell(from, index, to, [W, H]) {
  const [y, a, b, c] = CUTS[path.basename(from)] ?? [H, W, W, W], [x0, y0, x1, y1] = [[0, 0, a, y], [a, 0, b, y], [b, 0, W, y], [0, y, c, H], [c, y, W, H]][index], w = x1 - x0, h = y1 - y0;
  const all = execFileSync('ffmpeg', ['-v', 'error', '-i', from, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], {maxBuffer: 1e8}), p = Buffer.alloc(w * h * 4);
  for (let j = 0; j < h; j++) all.copy(p, j * w * 4, ((y0 + j) * W + x0) * 4, ((y0 + j) * W + x1) * 4);
  const alpha = i => p[i * 4 + 3], seen = new Uint8Array(w * h); let l = w, r = 0, t = h, d = 0;
  for (let i = 0; i < w * h; i++) if (alpha(i) <= 16) p[i * 4 + 3] = 0;
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !alpha(s)) continue;
    const part = [s]; seen[s] = 1; let strong = 0;
    for (let n = 0; n < part.length; n++) { const i = part[n], x = i % w; strong = Math.max(strong, alpha(i));
      for (const dy of [-w, 0, w]) for (const dx of [-1, 0, 1]) { const k = i + dy + dx; if (k >= 0 && k < w * h && Math.abs(k % w - x) < 2 && !seen[k] && alpha(k)) { seen[k] = 1; part.push(k); } } }
    if (part.length < 12 && strong < 40) { for (const i of part) p[i * 4 + 3] = 0; continue; }
    for (const i of part) { const x = i % w, v = (i - x) / w; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, v); d = Math.max(d, v); }
  }
  if (l < 2 || t < 2 || r > w - 3 || d > h - 3) throw new Error(`${from} picture ${index}: it touches the cut line`);
  const pw = r - l + 1, ph = d - t + 1, cw = Math.ceil(Math.max(640, pw / MARGIN, ph / MARGIN * 1.5) / 6) * 6, ch = cw / 1.5, out = Buffer.alloc(cw * ch * 4), ox = (cw - pw) >> 1, oy = (ch - ph) >> 1;
  for (let j = 0; j < ph; j++) p.copy(out, ((oy + j) * cw + ox) * 4, ((t + j) * w + l) * 4, ((t + j) * w + r + 1) * 4);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cw}x${ch}`, '-i', '-', to], {input: out});
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-radicals-'));
const {RADICAL_GROUPS} = await import(pathToFileURL(path.join(root, 'dist/radicals/radicals.mjs')).href);
for (const {id, radicals} of RADICAL_GROUPS) for (const {slug} of radicals.filter(r => r.open && (!only || r.slug === only))) {
  const c = (await import(pathToFileURL(path.join(root, `dist/radicals/${id}.mjs`)).href)).CONTENT[slug];
  for (const {source: single, sheet, cell: index, asset, width} of [c.picture, ...c.examples.map(e => e.picture)]) {
    const source = sheet ?? single;
    const from = path.join(owner, c.sourceFolder, source), png = fs.readFileSync(from), to = path.join(root, 'dist', asset);
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)], colourType = png[25];
    if (size.join() !== (SINGLE[source] ?? '1536,1024') || colourType !== 6) throw new Error(`${from}: expected a 1536 x 1024 PNG with transparency, found ${size} type ${colourType}`);
    fs.mkdirSync(path.dirname(to), {recursive: true});
    const clean = path.join(temp, source);
    if (sheet) { cell(from, index, clean, size); if (pngs) { const keep = path.join(pngs, slug, `${path.basename(asset, '.webp')}.png`); fs.mkdirSync(path.dirname(keep), {recursive: true}); fs.copyFileSync(clean, keep); } }
    else execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `format=rgba,lutrgb=a='if(lte(val,${CLEAR[source] ?? 16}),0,val)'`, clean]);
    execFileSync('cwebp', ['-quiet', '-q', '82', '-alpha_q', '100', '-m', '6', '-resize', String(width), String(Math.round(width / 1.5)), clean, '-o', to]);
    console.log(asset, `${Math.round(png.length / 1024)} KB -> ${Math.round(fs.statSync(to).size / 1024)} KB`);
  }
}
