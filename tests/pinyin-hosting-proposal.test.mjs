// Option A Hosting header PROPOSAL (docs/proposals/…proposed.json), Phase C review only: nothing here is deployed.
// Firebase does not document how two matching header rules with the same key combine, and Hosting regex is RE2
// (no lookahead). The proposal therefore must give every served path exactly one rule per header key.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const proposal = json('docs/proposals/firebase.hosting-default.pinyin-recorder.proposed.json');
const current = json('firebase.hosting-default.json');

// Minimal Firebase-style glob for the patterns used here: `**/`, `**`, `*`, `@(a|b)`, literals.
export function globToRegExp(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    if (glob.startsWith('**/', i)) { out += '(?:.*/)?'; i += 2; }
    else if (glob.startsWith('**', i)) { out += '.*'; i += 1; }
    else if (glob[i] === '*') out += '[^/]*';
    else if (glob.startsWith('@(', i)) { const end = glob.indexOf(')', i); out += `(?:${glob.slice(i + 2, end).split('|').map(s => s.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('|')})`; i = end; }
    else out += glob[i].replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp(`^${out.startsWith('(?:.*/)?') ? '/?' : ''}${out}$`);
}
const matches = (rule, url) => rule.regex ? new RegExp(rule.regex).test(url) : globToRegExp(rule.source).test(url);
const walk = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const served = ['/', '/units', '/units/', ...walk(path.join(root, 'dist')).map(f => '/' + path.relative(path.join(root, 'dist'), f).split(path.sep).join('/')).filter(u => !/\/\./.test(u))];
const pp = (config, url) => config.hosting.headers.filter(rule => matches(rule, url)).flatMap(rule => rule.headers.filter(h => h.key === 'Permissions-Policy').map(h => h.value));

test('the glob helper agrees with the existing configuration examples', () => {
  assert(globToRegExp('**/*.@(mjs|js)').test('/app.mjs'));
  assert(globToRegExp('**/*.@(mjs|js)').test('/pinyin/pinyin-view.mjs'));
  assert(!globToRegExp('**/*.@(mjs|js)').test('/index.html'));
  assert(globToRegExp('/units/**').test('/units/index.html'));
  assert(globToRegExp('/@(a|b).html').test('/b.html') && !globToRegExp('/@(a|b).html').test('/c.html'));
  assert(globToRegExp('/').test('/') && !globToRegExp('/').test('/x'));
});

test('proposal: every served path matches exactly one rule for each header key', () => {
  for (const url of served) {
    const counts = {};
    for (const rule of proposal.hosting.headers.filter(rule => matches(rule, url))) for (const h of rule.headers) counts[h.key] = (counts[h.key] || 0) + 1;
    for (const [key, n] of Object.entries(counts)) assert.equal(n, 1, `${url}: ${key} set by ${n} matching rules`);
    assert.equal(counts['Permissions-Policy'], 1, `${url}: must receive exactly one Permissions-Policy (fail closed)`);
  }
});

test('proposal: only /pinyin-recorder.html may use the microphone; everything else keeps microphone=()', () => {
  for (const url of served) {
    const [value] = pp(proposal, url);
    if (url === '/pinyin-recorder.html') assert.equal(value, 'camera=(), microphone=(self), geolocation=(), payment=()');
    else assert.equal(value, 'camera=(), microphone=(), geolocation=(), payment=()', url);
  }
  const recorderRules = proposal.hosting.headers.filter(rule => matches(rule, '/pinyin-recorder.html'));
  const keys = recorderRules.flatMap(rule => rule.headers.map(h => `${h.key}: ${h.value}`));
  assert(keys.includes('X-Frame-Options: DENY') && keys.includes("Content-Security-Policy: frame-ancestors 'none'"));
  assert(keys.includes('X-Robots-Tag: noindex, nofollow'));
  assert.match(proposal._proposal.status, /PROPOSAL ONLY/);
});

test('the live configuration is unchanged in Phase C: the recorder page is still blocked from the microphone', () => {
  assert.deepEqual(pp(current, '/pinyin-recorder.html'), ['camera=(), microphone=(), geolocation=(), payment=()']);
  assert(!JSON.stringify(current).includes('microphone=(self)'));
  // Pre-existing gap, fixed by the proposal: /units/ gets no Permissions-Policy today.
  assert.deepEqual(pp(current, '/units/'), []);
});

// ---- Phase D1 final proposal: change set A alone (recorder), with set B kept separate ----
const proposalA = json('docs/proposals/pinyin-phase-d/firebase.hosting-default.A-recorder.proposed.json');
const KNOWN_GAPS = url => url === '/units' || url === '/units/' || url.endsWith('.pdf');   // fixed only by change set B

test('set A: every served path has at most one rule per header key; all but the known set-B gaps get exactly one Permissions-Policy', () => {
  for (const url of served) {
    const counts = {};
    for (const rule of proposalA.hosting.headers.filter(rule => matches(rule, url))) for (const h of rule.headers) counts[h.key] = (counts[h.key] || 0) + 1;
    for (const [key, n] of Object.entries(counts)) assert.equal(n, 1, `${url}: ${key} set by ${n} matching rules`);
    if (KNOWN_GAPS(url)) assert.equal(counts['Permissions-Policy'], undefined, `${url}: set A must not silently fix set-B gaps`);
    else assert.equal(counts['Permissions-Policy'], 1, `${url}: exactly one Permissions-Policy`);
  }
});

test('set A: only /pinyin-recorder.html may use the microphone; it is noindex and unframeable', () => {
  for (const url of served.filter(u => !KNOWN_GAPS(u))) {
    const [value] = pp(proposalA, url);
    assert.equal(value, url === '/pinyin-recorder.html' ? 'camera=(), microphone=(self), geolocation=(), payment=()' : 'camera=(), microphone=(), geolocation=(), payment=()', url);
  }
  const keys = proposalA.hosting.headers.filter(rule => matches(rule, '/pinyin-recorder.html')).flatMap(rule => rule.headers.map(h => `${h.key}: ${h.value}`));
  assert(keys.includes('X-Frame-Options: DENY') && keys.includes("Content-Security-Policy: frame-ancestors 'none'") && keys.includes('X-Robots-Tag: noindex, nofollow'));
  assert.equal(proposalA._proposal.set, 'A');
  const b = json('docs/proposals/pinyin-phase-d/hosting-B-units-pdf.delta.json');
  assert.equal(b._proposal.set, 'B');
});
