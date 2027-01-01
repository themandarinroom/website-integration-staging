// Listening Break for the Hanzi pages with sound (owner, 31 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createListeningBreak, listeningBreak, SIGHT_LISTEN_GUARD} from '../dist/sight-characters/listening-break.mjs';

const setup = () => { let time = 1e12; const data = new Map(), storage = {get: k => data.get(k) ?? null, set: (k, v) => data.set(k, v), remove: k => data.delete(k)}; return {data, storage, now: () => time, wait: ms => { time += ms; }}; };

test('the rule is the owner’s: 5 taps in 2 seconds, 30 seconds of rest', () => {
  assert.deepEqual([SIGHT_LISTEN_GUARD.TAP_LIMIT, SIGHT_LISTEN_GUARD.WINDOW_MS, SIGHT_LISTEN_GUARD.COOLDOWN_MS], [5, 2000, 30000]);
});
test('the guard is the Vocabulary Library’s own file, unchanged', () => {
  assert.equal(createHash('sha1').update(fs.readFileSync(new URL('../dist/sight-characters/listen-guard.mjs', import.meta.url))).digest('hex'), '78768d3364c4203644274d64702a6a6a4cb3a757');
});
test('the fifth fast tap starts the break; it ends after exactly 30 seconds', () => {
  const t = setup(), b = createListeningBreak(t);
  for (let i = 0; i < 4; i++) { assert.equal(b.request(), true); t.wait(200); }
  assert.equal(b.request(), false); assert.equal(b.secondsLeft(), 30);
  t.wait(1000); assert.equal(b.secondsLeft(), 29); assert.equal(b.request(), false);
  t.wait(28999); assert.equal(b.secondsLeft(), 1); assert.equal(b.request(), false, 'a tap in the break does not make it longer or shorter');
  t.wait(1); assert.equal(b.secondsLeft(), 0); assert.equal(b.request(), true);
});
test('normal listening never starts it', () => {
  const t = setup(), b = createListeningBreak(t);
  for (let i = 0; i < 40; i++) { assert.equal(b.request(), true); t.wait(510); }
});
test('a refresh, or a break started in another tab, is kept; only the end time is stored', () => {
  const t = setup(), a = createListeningBreak(t), open = createListeningBreak(t);
  for (let i = 0; i < 5; i++) a.request();
  assert.equal(createListeningBreak(t).secondsLeft(), 30, 'after a refresh'); assert.equal(open.request(), false, 'the other tab');
  assert.deepEqual([...t.data.keys()], ['tmr-sight-characters-listen-break-until']); assert.equal(Number([...t.data.values()][0]), t.now() + 30000);
  t.wait(30000); assert.equal(open.request(), true);
});
test('it works without browser storage', () => {
  const t = setup(), b = createListeningBreak({now: t.now}); // no window here, so nothing can be stored
  for (let i = 0; i < 5; i++) b.request();
  assert.equal(b.request(), false); t.wait(30000); assert.equal(b.request(), true); assert.equal(typeof listeningBreak.request, 'function');
});
