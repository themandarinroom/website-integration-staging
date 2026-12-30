// Chinese Typing Phase B: automated browser check (headless Chrome via the DevTools protocol; read-only site).
//   node tests/browser/typing.browser.mjs <outDir> <base URL of dist/> [part]
// Parts are independent: keyboard, native, exercises, and one per screen size (default: all, one after another). `list` prints them.
//   Fast: node … list | xargs -P 7 -I{} node … <outDir> <base> {}
// Emulated viewports and Chrome's own composition events. This is NOT a real iPad or Chromebook acceptance test.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {findExercise} from '../../dist/typing/exercises.mjs';

const outDir = path.resolve(process.argv[2] || 'typing-browser-results');
const base = (process.argv[3] || 'http://localhost:8860/').replace(/\/?$/, '/');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// "keyboard-open" sizes stand in for the space left above the iPad keyboard.
const SIZES = {'chromebook-1366x768': [1366, 768, 'interactive'], 'chromebook-1366x768-browser-window': [1366, 625, 'interactive'], 'chromebook-1280x720': [1280, 720, 'interactive'], 'chromebook-1280x720-browser-window': [1280, 580, 'interactive'], desktop: [1440, 900, 'interactive'],
  'ipad-portrait': [810, 1080, 'native'], 'ipad-landscape': [1080, 810, 'native'], 'ipad-portrait-keyboard-open': [810, 640, 'native'], 'ipad-landscape-keyboard-open': [1080, 340, 'native'],
  'ipad-portrait-interactive': [810, 1010, 'interactive'], 'ipad-landscape-interactive': [1080, 740, 'interactive'], 'phone-native': [375, 667, 'native']};
const PARTS = [...Object.keys(SIZES), 'keyboard', 'native', 'mac', 'exercises'], part = process.argv[4] || 'all', PORT = 9334 + PARTS.indexOf(part) + 1;
if (process.argv[2] === 'list') { console.log(PARTS.join('\n')); process.exit(0); }
if (part !== 'all' && !PARTS.includes(part)) throw new Error(`Unknown part ${part}`);
const runs = name => part === 'all' || part === name;
fs.mkdirSync(path.join(outDir, 'screenshots'), {recursive: true});
const results = [];
const check = (name, ok, detail = {}) => { results.push({name, ok: Boolean(ok), ...detail}); console.log(`${ok ? '✔' : '✖'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`); };
const same = (name, actual, expected) => check(name, JSON.stringify(actual) === JSON.stringify(expected), {actual, expected});
const sizes = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tmr-typing-'));
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run'], {stdio: 'ignore'});
let up; for (let i = 0; i < 50 && !up; i++) { try { up = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); } }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, {method: 'PUT'})).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, {once: true}));
let id = 0; const pending = new Map(), problems = [];
ws.addEventListener('message', ({data}) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) problems.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
});
const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; pending.set(n, m => m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result)); ws.send(JSON.stringify({id: n, method, params})); });
const evaluate = async expression => { const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
for (const d of ['Runtime', 'Log', 'Page']) await send(`${d}.enable`);
const size = (width, height, mobile = false) => Promise.all([send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile}), send('Emulation.setTouchEmulationEnabled', {enabled: mobile})]);
async function open(hash) {
  await send('Page.navigate', {url: 'about:blank'}); await send('Page.navigate', {url: base + hash});
  const ready = /set=/.test(hash) ? '.typing-practice' : '.typing-practice,.typing-home'; // the "loading words" page is not the exercise yet
  for (let i = 0; i < 150; i++) { await sleep(100); if (await evaluate(`!!document.querySelector('${ready}') && !/Loading/.test(document.querySelector('#typing-candidates')?.textContent||'')`)) return; }
}
const shot = async name => fs.writeFileSync(path.join(outDir, 'screenshots', `${name}.png`), Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).data, 'base64'));

const CODES = {' ': 'Space', '.': 'Period', ',': 'Comma', '?': 'Slash', '!': 'Digit1', '\\': 'Backslash', ':': 'Semicolon', ';': 'Semicolon', '"': 'Quote', "'": 'Quote'};
const VK = {Backspace: 8, Enter: 13, Escape: 27, ' ': 32, Shift: 16};
const codeOf = k => /^[a-z]$/i.test(k) ? `Key${k.toUpperCase()}` : /^\d$/.test(k) ? `Digit${k}` : k === 'Shift' ? 'ShiftLeft' : CODES[k] || k;
const down = (key, extra = {}) => send('Input.dispatchKeyEvent', {type: 'keyDown', key, code: codeOf(key), windowsVirtualKeyCode: VK[key] || key.toUpperCase().charCodeAt(0), ...(key.length === 1 ? {text: key} : {}), ...extra});
const release = key => send('Input.dispatchKeyEvent', {type: 'keyUp', key, code: codeOf(key), windowsVirtualKeyCode: VK[key] || key.toUpperCase().charCodeAt(0)});
const tap = async key => { await down(key); await release(key); };
const keys = async text => { for (const c of text) await tap(c); };
const centre = sel => evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
const mouse = (type, [x, y]) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
const click = async sel => { const p = await centre(sel); await mouse('mousePressed', p); await mouse('mouseReleased', p); };
const read = () => evaluate(`(()=>{const q=s=>document.querySelector(s);const f=q('#typing-field');const shown=[...document.querySelectorAll('.typing-cell.done,.typing-cell.wrong')].map(e=>e.lastChild.textContent).join('');return {
  text:f?f.value:shown,shown,wrong:[...document.querySelectorAll('.typing-cell.wrong')].map(e=>e.lastChild.textContent).join(''),cursor:+(q('.typing-cell.caret')?.dataset.slot??-1),count:q('#typing-count').textContent,buffer:q('.typing-buffer')?.textContent||'',
  points:+q('#typing-points').textContent,bonus:+q('#typing-bonus').textContent,done:document.querySelectorAll('.typing-cell.done').length,
  next:!q('#typing-finish').disabled,status:q('#typing-status').textContent,active:[...document.querySelectorAll('.typing-key.active')].map(k=>k.dataset.code),
  choices:[...document.querySelectorAll('[data-choice]')].map(b=>b.lastChild.textContent)}})()`);
const pick = async text => { for (let i = 0; i < 15; i++) { const at = (await read()).choices.indexOf(text); if (at >= 0) return tap(String(at + 1)); await click('#typing-more'); } throw new Error(`no choice ${text}`); };
const geometry = () => evaluate(`[...document.querySelectorAll('.typing-cell,.typing-hanzi,.typing-pinyin')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(n=>Math.round(n*100)/100)})`);
const layout = () => evaluate(`(()=>{const box=s=>document.querySelector(s)?.getBoundingClientRect();const out=s=>{const r=box(s);return !r||(r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.height>0)};
  const c=document.querySelector('.typing-cell:not(.mark)');const px=s=>parseFloat(getComputedStyle(c.querySelector(s)).fontSize);
  const mid=e=>{const r=e.getBoundingClientRect();return r.left+r.width/2};const p=document.querySelector('#typing-prompt');
  return {visible:['.typing-bar','#typing-points','#typing-bonus','#typing-clock','#typing-prompt','#typing-field','#typing-finish','#typing-restart','.typing-keyboard'].filter(s=>!out(s)),
   overflow:document.documentElement.scrollWidth-innerWidth,hanzi:px('.typing-hanzi'),pinyin:px('.typing-pinyin'),
   off:Math.max(...[...document.querySelectorAll('.typing-cell:not(.mark)')].map(e=>Math.abs(mid(e.children[0])-mid(e.children[1])))),
   prompt:p.clientHeight,scrolls:p.scrollHeight>p.clientHeight+1,keyboardShare:document.querySelector('.typing-keyboard')?Math.round(box('.typing-keyboard').height/innerHeight*100):0,
   minKey:Math.min(...[...document.querySelectorAll('.typing-key')].map(k=>Math.min(k.offsetWidth,k.offsetHeight)),999),
   scoreLines:Math.max(...[...document.querySelectorAll('.typing-score dt')].map(e=>Math.round(e.offsetHeight/parseFloat(getComputedStyle(e).fontSize)))),
   corner:[...document.querySelectorAll('.typing-bar>*')].every(e=>e.id==='typing-clock'||e.getBoundingClientRect().right<=box('#typing-clock').left+1),
   nameCut:(b=>b.scrollWidth-b.clientWidth)(document.querySelector('.typing-bar h1 b')),
   header:getComputedStyle(document.querySelector('.site-header')).display}})()`);

let s;
try {
  // 1. On-screen keyboard with physical keys, at Chromebook size
  if (runs('keyboard')) {
  await size(1366, 768); await open('#/hanzi/practice/typing?level=4&set=sample&keyboard=interactive');
  const before = await geometry();
  await down('w'); same('physical keydown lights the screen key', (await read()).active, ['KeyW']);
  await release('w'); same('physical keyup clears it', (await read()).active, []);
  await keys('oxihuan'); s = await read();
  same('pinyin is shown, not judged, while typing', [s.buffer, s.text, s.points, s.done], ['wo xi huan', '', 0, 0]);
  await shot('chromebook-1366-typing');
  await tap(' '); s = await read(); same('Space confirms the first choice: 我喜欢 = 3 + 1', [s.text, s.points, s.bonus, s.done], ['我喜欢', 3, 1, 3]);
  same('finished text changes colour only (positions and sizes identical)', await geometry(), before);
  check('pinyin and Hanzi change colour together', await evaluate(`(()=>{const c=document.querySelector('.typing-cell.done');const [a,b]=[...c.children].map(e=>getComputedStyle(e).color);return a===b&&a!==getComputedStyle(document.querySelector('.typing-cell:not(.done)')).color})()`));
  await keys('dalanqiu'); check('answer pinyin gives choices', (await read()).choices.includes('打篮球')); await pick('打篮球');
  await tap('.'); s = await read(); same('我喜欢 / 打篮球 / 。 = 6 + 2; the cursor is at the next sentence', [s.text, s.points, s.bonus, s.next, s.cursor, s.count], ['我喜欢打篮球。', 6, 2, false, 7, '1 / 3']);
  await tap('Backspace'); await tap('Backspace'); s = await read(); same('Backspace takes back the points and the bonus', [s.points, s.bonus, s.done, s.next], [5, 1, 5, false]);
  await click('#typing-restart'); s = await read(); same('Restart clears the exercise', [s.text, s.points, s.bonus], ['', 0, 0]);
  await tap('d'); s = await read(); same('physical keys still work after a click on Restart', s.buffer, 'd');
  await tap('Escape'); same('Escape clears the pinyin', (await read()).buffer, '');
  for (const [parts, points, bonus] of [['wo xi huan da lan qiu|我 喜 欢 打 篮 球', 6, 0], ['wo xihuanda lanqiu|我 喜欢打 篮球', 6, 1], ['woxihuanda lanqiu|我喜欢打 篮球', 6, 1], ['woxihuandalanqiu|我喜欢打篮球', 6, 0]]) {
    await click('#typing-restart'); const [py, zh] = parts.split('|').map(x => x.split(' '));
    for (let i = 0; i < py.length; i++) { await keys(py[i]); await pick(zh[i]); }
    s = await read(); same(`owner table: ${zh.join('/')}`, [s.points, s.bonus], [points, bonus]);
  }
  // held keys, Shift, blur
  await click('#typing-restart'); await down('a'); for (let i = 0; i < 8; i++) await down('a', {autoRepeat: true}); await release('a');
  same('holding a letter types it once', (await read()).buffer, 'a'); await tap('Escape');
  await down('Shift', {modifiers: 8}); check('Shift lights and switches the labels', await evaluate(`document.querySelector('[data-code=ShiftLeft]').classList.contains('active')&&document.querySelector('[data-code=Slash] .typing-key-main').textContent==='？'`));
  await down('?', {modifiers: 8}); same('Shift + / gives ？', (await read()).text, '？'); await evaluate(`window.dispatchEvent(new Event('blur'))`); same('losing focus clears every highlight', (await read()).active, []);
  await release('?'); await release('Shift'); await tap('Backspace');
  // every letter, digit and mark: physical key lights exactly its own screen key
  const wrong = []; for (const k of [...'qwertyuiopasdfghjklzxcvbnm1234567890,.;\\']) { await down(k); const a = (await read()).active; await release(k); if (a.join() !== codeOf(k) || (await read()).active.length) wrong.push([k, a]); }
  same('all 40 keys: physical and screen key in step', wrong, []); await click('#typing-restart');
  await down('n'); await down('i'); same('two keys held at once both light', (await read()).active.sort(), ['KeyI', 'KeyN']); await release('n'); await release('i'); await tap('Escape');
  // screen keys and choices with the mouse, then the physical keyboard again
  const w = await centre('[data-code=KeyW]'); await mouse('mousePressed', w); same('pressing a screen key lights it', (await read()).active, ['KeyW']); await mouse('mouseReleased', w); same('releasing it clears it', (await read()).active, []);
  await click('[data-code=KeyO]'); same('screen keys type the same pinyin once each', (await read()).buffer, 'wo');
  await click('[data-choice="0"]'); await keys('xihuan'); await tap('1'); s = await read(); same('click a choice, then type and press 1', [s.text, s.points, s.bonus], ['我喜欢', 3, 1]);
  await click('[data-code=ShiftLeft]'); await click('[data-code=Digit1]'); same('screen Shift + 1 gives ！', (await read()).text, '我喜欢！');
  await tap('Backspace'); await tap('Enter'); s = await read(); same('Enter without pinyin does nothing', [s.text, s.cursor], ['我喜欢', 3]);
  const allowed = await evaluate(`['r','l'].map(key=>{const e=new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),ctrlKey:true,bubbles:true,cancelable:true});document.dispatchEvent(e);return e.defaultPrevented})`);
  same('Ctrl shortcuts are left to the browser', [allowed, (await read()).buffer], [[false, false], '']);
  await click('#typing-restart'); await keys('wo'); await pick('我'); await keys('xihuan'); await tap(' '); await keys('da'); await pick('大'); s = await read();
  same('a wrong character: shown in red, no points, no deduction', [s.points, s.bonus, s.done, s.wrong, s.cursor, s.status], [3, 1, 3, '大', 4, 'Delete the red part and try again.']);
  await shot('wrong-character');
  same('colours: grey, black, red', await evaluate(`['.typing-cell:not(.done):not(.wrong)','.typing-cell.done','.typing-cell.wrong'].map(q=>getComputedStyle(document.querySelector(q)).color)`), ['rgb(124, 135, 145)', 'rgb(17, 17, 17)', 'rgb(198, 40, 40)']);
  // on to the next sentences without pressing anything, then finish
  await tap('Backspace'); s = await read(); same('Backspace brings the grey text back', [s.wrong, s.cursor], ['', 3]); await keys('da'); await pick('打'); await keys('lanqiu'); await tap(' '); await tap('.');
  for (const [py, zh, mark] of [['nijisuile', '你几岁了', '?'], ['nihao', '你好', ','], ['xiexie', '谢谢', '!']]) { await keys(py); await pick(zh); if (mark === ',') await tap(','); else await down(mark, {modifiers: 8}), await release(mark); }
  s = await read(); same('all sentences done: Finish opens', [s.next, s.points, s.status, s.count], [true, 14, 'Well done!', '3 / 3']);
  await evaluate(`document.querySelector('[data-slot="1"]').click()`); same('clicking a character moves the cursor there', (await read()).cursor, 1);

  // Finishing an exercise, then playing again
  await open('#/hanzi/practice/typing?level=2&keyboard=interactive'); await click('.typing-exercises a'); for (let i = 0; i < 60 && !await evaluate(`!!document.querySelector('.typing-practice')&&!/Loading/.test(document.querySelector('#typing-candidates').textContent)`); i++) await sleep(100);
  // The clock and the shortest times
  const clock = () => evaluate(`document.querySelector('#typing-clock').textContent`), seconds = t => t.split(':').reduce((m, x) => m * 60 + +x, 0);
  const times = () => evaluate(`[...document.querySelectorAll('.typing-times dd')].map(e=>e.textContent)`), FAMILY = [['baba', '爸爸'], ['mama', '妈妈'], ['gege', '哥哥'], ['jiejie', '姐姐'], ['wo', '我'], ['didi', '弟弟'], ['meimei', '妹妹']];
  await sleep(1200); same('the clock waits for the first key', await clock(), '00:00'); await tap('b'); await sleep(1400); check('it runs from the first key', seconds(await clock()) >= 1);
  await click('#typing-restart'); await sleep(400); same('Restart puts it back to zero', await clock(), '00:00');
  for (const [py, zh] of [['baba', '爸爸'], ['mama', '妈妈'], ['gege', '哥哥'], ['jiejie', '姐姐'], ['wo', '我'], ['didi', '弟弟'], ['meimei', '妹妹']]) { await keys(py); await pick(zh); await sleep(200); } await click('#typing-finish');
  same('Level 2 Family finished: 13 points, 6 bonus', await evaluate(`[...document.querySelectorAll('.typing-finish b')].map(b=>+b.textContent)`), [13, 6]); await shot('level-complete');
  const first = await times(); check('Finish shows your time, best today and best ever', first.length === 3 && first.every(t => /^\d\d:\d\d\.\d$/.test(t)) && first[0] === first[1] && first[0] === first[2] && seconds(first[0]) > 0, {first});
  const stopped = await clock(); await sleep(1200); same('the clock stands still after Finish', [await clock(), first[0].startsWith(stopped)], [stopped, true]);
  await tap('a'); await click('.typing-finish button'); s = await read(); same('Play again starts from zero', [s.points, s.bonus, s.buffer, s.text], [0, 0, '', '']);
  same('and the clock too', await clock(), '00:00');
  // Yesterday: 1 s. Today: 500 s. Only today's best changes now.
  const stored = change => evaluate(`(()=>{const k='tmr-typing-times-v1',a=JSON.parse(localStorage.getItem(k)),e=Object.values(a)[0];(${change})(e);localStorage.setItem(k,JSON.stringify(a));return Object.keys(a)})()`);
  same('one record, without any name', await stored('e=>{e.best=1000;e.today=500000}'), ['2/family/interactive/13']);
  for (const [py, zh] of FAMILY) { await keys(py); await pick(zh); await sleep(200); } await click('#typing-finish'); let t = await times(); same('best today is new, best ever stays', [t[0] === t[1], t[2], await evaluate(`!!document.querySelector('.typing-record')`)], [true, '00:01.0', false]);
  await stored('e=>{e.best=400000;e.today=1000;e.day="2020-1-1"}'); await click('.typing-finish button');
  for (const [py, zh] of FAMILY) { await keys(py); await pick(zh); await sleep(200); } await click('#typing-finish'); t = await times(); same('another day counts from new; a shorter time is a record', [t[0] === t[1], t[0] === t[2], await evaluate(`!!document.querySelector('.typing-record')`)], [true, true, true]); await shot('new-record');
  await size(375, 667, true); await sleep(200); check('phone: the results fit', await evaluate(`[...document.querySelectorAll('.typing-finish *')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})`)); await shot('phone-new-record');
  await size(810, 640, true); await open('#/hanzi/practice/typing?level=2&set=family&keyboard=native&log=1'); const tight = await layout(); check('iPad with Diagnostics: clock visible in the corner', !tight.visible.length && tight.corner && tight.overflow <= 0, tight); await shot('ipad-diagnostics');
  }

  // 2. Native keyboard: real composition events from Chrome
  const compose = async (letters, text) => { for (let i = 1; i <= letters.length; i++) await send('Input.imeSetComposition', {text: letters.slice(0, i), selectionStart: i, selectionEnd: i}); const mid = await read(); await send('Input.insertText', {text}); return mid; };
  if (runs('native')) {
  await size(810, 1080, true); await open('#/hanzi/practice/typing?level=4&set=sample&keyboard=native');
  check('native mode shows no website keyboard', await evaluate(`!document.querySelector('.typing-keyboard')&&document.querySelector('#typing-field').tagName==='TEXTAREA'`));
  await evaluate(`document.querySelector('#typing-field').focus()`);
  const mid = await compose('woxihuan', '我喜欢'); same('IME: nothing judged during composition', [mid.points, mid.bonus, mid.done, mid.status], [0, 0, 0, '']);
  s = await read(); same('IME: 我喜欢 confirmed once = 3 + 1', [s.text, s.points, s.bonus], ['我喜欢', 3, 1]);
  await compose('dalanqiu', '打篮球'); await send('Input.insertText', {text: '.'}); s = await read(); same('IME: English full stop is not accepted and is red', [s.points, s.bonus, s.wrong, s.status], [6, 2, '.', 'Use Chinese punctuation.']);
  await tap('Backspace'); await send('Input.insertText', {text: '。'}); s = await read(); same('IME: Chinese full stop completes the sentence', [s.points, s.bonus, s.count, s.cursor], [6, 2, '1 / 3', 7]);
  await evaluate(`document.querySelector('#typing-field').setSelectionRange(1,3)`); await tap('Backspace'); s = await read(); same('IME: deleting in the middle takes back what no longer matches', [s.text, s.points, s.bonus], ['我打篮球。', 1, 0]);
  await compose('xihuan', '喜欢'); s = await read(); same('IME: retyping in the middle: 我喜欢 is broken, 喜欢 and 打篮球 count', [s.text, s.points, s.bonus, s.wrong], ['我喜欢打篮球。', 6, 2, '']);
  await click('#typing-restart'); await evaluate(`document.querySelector('#typing-field').focus()`); await compose('woxihuandalanqiu', '我喜欢打篮球'); s = await read(); same('IME: whole sentence at once = 6 + 0', [s.points, s.bonus], [6, 0]);
  await click('#typing-restart');
  const pasted = await evaluate(`(()=>{const f=document.querySelector('#typing-field');f.focus();const d=new DataTransfer();d.setData('text/plain','我喜欢打篮球。');const e=new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true});f.dispatchEvent(e);return e.defaultPrevented})()`);
  s = await read(); same('paste is refused', [pasted, s.text, s.points, s.status], [true, '', 0, 'Please type the text yourself.']);

  // The clock starts with unconfirmed pinyin; a click into the field alone does not start it
  await click('#typing-restart'); await click('#typing-field'); await sleep(700); same('native: clock waits', await evaluate(`document.querySelector('#typing-clock').textContent`), '00:00');
  await send('Input.imeSetComposition', {text: 'wo', selectionStart: 2, selectionEnd: 2}); await sleep(1300); check('native: clock runs from the first letter', await evaluate(`document.querySelector('#typing-clock').textContent!=='00:00'`)); await send('Input.insertText', {text: '我'});
  // Show English in the middle of an unconfirmed word: focus, pinyin and score stay
  await click('#typing-restart'); await evaluate(`document.querySelector('#typing-field').focus()`); await compose('woxihuan', '我喜欢'); await send('Input.imeSetComposition', {text: 'dalan', selectionStart: 5, selectionEnd: 5}); await click('#typing-english');
  s = await read(); same('Show English keeps focus, pinyin and score', [s.text, s.points, s.bonus, await evaluate('document.activeElement.id')], ['我喜欢dalan', 3, 1, 'typing-field']);
  await send('Input.insertText', {text: '打篮球'}); s = await read(); same('then the word counts as usual', [s.text, s.points, s.bonus], ['我喜欢打篮球', 6, 2]);

  check('the button reads Hide English, with a space', await evaluate(`(()=>{const b=document.querySelector('#typing-english'),r=document.createRange();r.selectNodeContents(b.lastChild);return b.textContent==='Hide English'&&r.getBoundingClientRect().left-b.firstElementChild.getBoundingClientRect().right>=3})()`));
  // Diagnostics: same scores with and without; every event recorded; JSON export; hidden by default
  const run = async log => { await open(`#/hanzi/practice/typing?level=4&set=sample&keyboard=native${log ? '&log=1' : ''}`); await evaluate(`document.querySelector('#typing-field').focus()`);
    const steps = []; for (const [py, zh] of [['woxihuan', '我喜欢'], ['da', '大'], [null, null], ['dalanqiu', '打篮球'], ['', '。']]) { if (py === null) await tap('Backspace'); else await compose(py, zh); const {text, points, bonus, done, status, next} = await read(); steps.push([text, points, bonus, done, status, next]); } return steps; };
  const plain = await run(false); check('diagnostics hidden without &log=1', await evaluate(`!document.querySelector('[id^=typing-log]')`));
  same('diagnostics do not change text, scores or messages', await run(true), plain);
  await size(810, 600, true); await sleep(300); await click('#typing-log-open');
  const report = JSON.parse(await evaluate(`document.querySelector('#typing-log-text').value`)); await shot('diagnostics');
  const types = new Set(report.events.map(e => e.type)), scores = report.events.filter(e => e.type === 'score');
  check('diagnostics record events, confirmed text, scores and the visible area', ['exercise', 'compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'input', 'confirmed', 'score', 'viewport'].every(t => types.has(t)), {types: [...types]});
  same('diagnostics: point and bonus changes', scores.map(e => [e.pointsChange, e.bonusChange]), [[3, 1], [0, 0], [0, 0], [3, 1], [0, 0]]);
  same('diagnostics: reasons', scores.map(e => e.submissions.map(x => x.reason).join()), ['awarded', 'awarded,after-mistake', 'awarded', 'awarded,awarded', 'awarded,awarded,no-hanzi']);
  check('diagnostics: device facts, no identity', report.format === 'tmr-typing-diagnostics' && report.device.userAgent && report.device.visualViewport.height && !/student|name|email/i.test(Object.keys(report).join()), report.device);
  const saved = await evaluate(`new Promise(ok=>{const old=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(t=>ok(t));return old.call(URL,b)};HTMLAnchorElement.prototype.click=function(){window.savedName=this.download};document.querySelector('#typing-log-export').click()})`);
  check('diagnostics export as a JSON file', JSON.parse(saved).events.length >= report.events.length && /^typing-diagnostics-L4-sample-native-.*\.json$/.test(await evaluate('window.savedName')));
  await click('#typing-log-clear'); same('Clear empties the record', JSON.parse(await evaluate(`document.querySelector('#typing-log-text').value`)).events, []);
  await click('#typing-log-close'); check('diagnostics close', await evaluate(`document.querySelector('#typing-log').hidden`));
  same('nothing stored in the browser', await evaluate(`[localStorage.length,sessionStorage.length,document.cookie]`), [0, 0, '']);

  // The keyboard opens, changes height and closes while pinyin is unconfirmed
  await size(810, 1010, true); await open('#/hanzi/practice/typing?level=4&set=sample&keyboard=native'); await evaluate(`document.querySelector('#typing-field').focus()`);
  for (const [i, h] of [[2, 640], [5, 590], [8, 640]]) { await send('Input.imeSetComposition', {text: 'woxihuan'.slice(0, i), selectionStart: i, selectionEnd: i}); await size(810, h, true); await sleep(150); }
  s = await read(); same('resizing during composition: nothing judged', [s.points, s.bonus, s.done], [0, 0, 0]);
  await send('Input.insertText', {text: '我喜欢'}); s = await read(); const l = await layout();
  same('resizing during composition: confirmed once, all visible', [s.text, s.points, s.bonus, l.visible], ['我喜欢', 3, 1, []]);
  await size(810, 1010, true);
  }

  // Mac with its own Chinese keyboard: the field stands at the cursor, so the system opens its choices there. The iPad field stays below.
  if (runs('mac')) {
    const spot = () => evaluate(`(()=>{const f=document.querySelector('#typing-field'),r=f.getBoundingClientRect(),c=document.querySelector('.typing-cell.caret')||[...document.querySelectorAll('.typing-cell')].at(-1),k=c.getBoundingClientRect(),s=getComputedStyle(f);
      return {dx:Math.round(r.left-k.left),right:Math.round(innerWidth-r.right),dy:Math.round(r.top-k.bottom),inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,covers:r.top<k.bottom-1&&r.bottom>k.top+1&&r.left<k.right&&r.right>k.left,seen:s.color!=='rgba(0, 0, 0, 0)',room:Math.round(r.width),scroll:f.scrollLeft,slot:+(document.querySelector('.typing-cell.caret')?.dataset.slot??-1),focus:document.activeElement===f}})()`);
    for (const [w, h] of [[1440, 780], [1280, 600]]) {
      await size(w, h);
      for (const q of ['1&set=numbers', '2&set=countries', '3&set=classroom-routines', '4&set=how-are-you', '5&set=my-favourite-food']) for (const english of [false, true]) {
        await open(`#/hanzi/practice/typing?level=${q}&keyboard=native`); if (english) await click('#typing-english');
        const chars = await evaluate(`[...document.querySelectorAll('.typing-hanzi')].map(c=>c.textContent)`), bad = [];
        for (let i = 0; i < chars.length; i++) {
          await send('Input.imeSetComposition', {text: 'zhuang', selectionStart: 6, selectionEnd: 6}); const at = await spot();
          if (!at.inside || at.covers || !at.seen || !at.focus || at.scroll || at.slot !== i || at.room < 90 || at.dx > 1 || (at.dx < -1 && at.right > 10) /* moved left only at the right edge; 1 px = rounding */ || Math.abs(at.dy) > 120) bad.push([i, at]);
          if (i === Math.floor(chars.length / 2)) await shot(`mac-${w}x${h}-L${q.replace('&set=', '-')}${english ? '-english' : ''}`);
          await send('Input.insertText', {text: chars[i]});
        }
        const end = await read(); same(`mac ${w}x${h} L${q}${english ? ' English' : ''}: the field stands at every character, covers none, full points`, [bad.slice(0, 3), end.wrong, end.points, end.next], [[], '', chars.filter(c => /\p{Script=Han}/u.test(c)).length, true]);
        check(`mac ${w}x${h} L${q}${english ? ' English' : ''}: nothing scrolls, field unseen when idle`, await evaluate(`(()=>{const p=document.querySelector('#typing-prompt');return document.documentElement.scrollWidth<=innerWidth&&p.scrollHeight<=p.clientHeight+1&&getComputedStyle(document.querySelector('#typing-field')).color==='rgba(0, 0, 0, 0)'})()`));
      }
    }
    await size(1440, 780); await open('#/hanzi/practice/typing?level=4&set=sample&keyboard=native');
    await compose('woxihuan', '我喜欢'); await compose('dalanqiu', '打篮球'); s = await read(); same('mac: 6 + 2 as before', [s.text, s.points, s.bonus, s.cursor], ['我喜欢打篮球', 6, 2, 6]);
    for (let i = 0; i < 2; i++) await send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, commands: ['moveLeft']}); await sleep(60); same('mac: arrow keys move the cursor in the text', (await read()).cursor, 4);
    await tap('Backspace'); s = await read(); same('mac: Backspace deletes before the cursor', [s.text, s.cursor], ['我喜欢篮球', 3]);
    await compose('da', '打'); s = await read(); same('mac: typing goes in at the cursor', [s.text, s.wrong, s.points, s.cursor], ['我喜欢打篮球', '', 6, 4]);
    await click('[data-slot="1"] .typing-pinyin'); await sleep(60); s = await read(); check('mac: a click on a character moves the cursor there', [1, 2].includes(s.cursor) && (await spot()).focus, s);
    await click('.typing-bar h1'); check('mac: a click elsewhere keeps the field ready', (await spot()).focus);
    await click('#typing-restart'); s = await read(); same('mac: Restart: empty, cursor at the start, ready', [s.text, s.cursor, s.points, s.status, (await spot()).focus], ['', 0, 0, 'Type with your Chinese keyboard.', true]);
    await size(810, 1080, true); await open('#/hanzi/practice/typing?level=4&set=sample&keyboard=native'); check('iPad: the field stays below the text', await evaluate(`!document.querySelector('.typing-practice').dataset.field&&getComputedStyle(document.querySelector('#typing-field')).position==='static'`));
  }

  if (runs('exercises')) {
  // Every exercise of Levels 1–5 from start to finish: each word typed as one submission, on one line, fully visible
  const EXPECTED = {'1&set=numbers': [11, 0, 11], '1&set=nature': [14, 0, 14], '1&set=animals': [14, 0, 14], '1&set=pronouns': [8, 0, 8], '2&set=family': [13, 6, 7], '2&set=colours': [33, 15, 15], '2&set=fruit': null, '2&set=food': null, '2&set=countries': null, '2&set=australia': null, '3&set=festivals': [24, 6, 6], '3&set=classroom-routines': [36, 11, 11], '3&set=greetings-manners': [29, 9, 9], '4&set=how-are-you': [16, 0, 5], '4&set=age': [15, 0, 5], '4&set=permission': [40, 0, 6], '4&set=classroom': [20, 0, 6], '5&set=about-me': [30, 0, 6], '5&set=my-family': [39, 0, 6], '5&set=my-favourite-food': [48, 0, 6], '5&set=chinese-new-year': [39, 0, 5]};
  await size(810, 640, true);
  for (const [q, expected] of Object.entries(EXPECTED)) {
    await open(`#/hanzi/practice/typing?level=${q}&keyboard=native`); let points = 0, bonus = 0; const bad = [], before = await geometry();
    let items = await evaluate(`[...document.querySelectorAll('.typing-item')].map(e=>[...e.querySelectorAll('.typing-hanzi')].map(c=>c.textContent).join(''))`);
    if (q.startsWith('5')) { const lines = findExercise(5, q.split('=')[1]).lines.map(l => l[0]); if (items.length !== 1 || items[0] !== lines.join('')) bad.push(['not one paragraph', items]); items = lines; }
    const n = items.length; let slot = 0;
    const l = await layout(); if (l.visible.length || l.scrolls || l.off >= .6) bad.push(l);
    await evaluate(`document.querySelector('#typing-field').focus()`);
    for (const text of items) {
      const words = text.replace(/[。？！]$/u, ''), mark = text.slice(words.length), count = [...words].length; slot += [...text].length;
      await compose('a', words); if (mark) await send('Input.insertText', {text: mark});
      points += count; bonus += count > 1 && !q.startsWith('4'); const now = await read(); if (now.wrong || now.done !== slot || (text !== items.at(-1) && now.cursor !== slot)) bad.push([text, now]);
    }
    if (JSON.stringify(await geometry()) !== JSON.stringify(before)) bad.push('text moved'); await shot(`done-L${q.replace('&set=', '-')}`); await click('#typing-finish');
    const total = await evaluate(`[...document.querySelectorAll('.typing-finish b')].map(b=>+b.textContent)`);
    same(`L${q}: ${n} items on one screen, cursor moves on, totals right`, [total, n, bad], [expected?.slice(0, 2) ?? [points, bonus], expected?.[2] ?? n, []]);
  }
  // The word list cannot be reached: a message and Try again, not an empty page
  await send('Network.enable'); await send('Network.setBlockedURLs', {urls: ['*firestore.googleapis.com*']}); const quiet = problems.length;
  await send('Page.navigate', {url: 'about:blank'}); await send('Page.navigate', {url: base + '#/hanzi/practice/typing?level=1&set=nature&keyboard=native'}); for (let i = 0; i < 80 && !await evaluate(`!!document.querySelector('#typing-retry')`); i++) await sleep(100);
  check('words cannot load: message with Try again', await evaluate(`!!document.querySelector('#typing-retry')`)); await shot('words-failed');
  await send('Network.setBlockedURLs', {urls: []}); await sleep(200); problems.length = quiet; await click('#typing-retry'); for (let i = 0; i < 80 && !await evaluate(`!!document.querySelector('.typing-practice')`); i++) await sleep(100);
  check('Try again loads the words', await evaluate(`document.querySelector('.typing-hanzi')?.textContent==='日'`));

  }

  // 3. Layout at each size, every level.
  for (const [name, [w, h, mode]] of Object.entries(SIZES)) {
    if (!runs(name)) continue;
    await size(w, h, /ipad|phone/.test(name));
    await open(`#/hanzi/practice/typing?keyboard=${mode}`);
    const home = await evaluate(`({over:document.documentElement.scrollWidth-innerWidth,hanzi:/\\p{Script=Han}/u.test(document.querySelector('.typing-levels').textContent),cards:document.querySelectorAll('.typing-levels a').length,widths:new Set([...document.querySelectorAll('.typing-levels a')].map(a=>Math.round(a.getBoundingClientRect().width))).size})`);
    same(`${name}: level page`, home, {over: 0, hanzi: false, cards: 5, widths: 1}); await shot(`${name}-levels`);
    for (const [level, count] of [[1, 4], [2, 6], [3, 3], [4, 4], [5, 4]]) {
      await open(`#/hanzi/practice/typing?level=${level}&keyboard=${mode}`);
      same(`${name}: L${level} exercises`, await evaluate(`[document.documentElement.scrollWidth-innerWidth,document.querySelectorAll('.typing-exercises a').length]`), [0, count]); for (let i = 0; i < 150 && await evaluate(`[...document.querySelectorAll('.typing-cover')].some(c=>!c.querySelector('img')?.naturalWidth)`); i++) await sleep(100);
      const covers = await evaluate(`[...document.querySelectorAll('.typing-cover')].map(c=>{const i=c.querySelector('img');return i?(i.naturalWidth?'shown':i.complete?'failed':'loading'):'none'})`); check(`${name}: L${level} covers shown`, covers.length === count && covers.every(c => c === 'shown'), {covers}); await evaluate(`Promise.all([...document.querySelectorAll('.typing-cover img')].map(i=>i.decode())).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))`); await shot(`${name}-L${level}-exercises`);
    }
    for (const q of ['1&set=animals', '1&set=numbers', '2&set=countries', '2&set=fruit', '2&set=australia', '3&set=festivals', '3&set=classroom-routines', '3&set=greetings-manners', '4&set=how-are-you', '4&set=permission', '4&set=classroom', '5&set=about-me', '5&set=my-family', '5&set=my-favourite-food', '5&set=chinese-new-year']) {
      await open(`#/hanzi/practice/typing?level=${q}&keyboard=${mode}`); const l = await layout();
      check(`${name} L${q}: everything visible, 2:1, centred`, !l.visible.length && l.overflow <= 0 && l.pinyin * 2 === l.hanzi && l.off < 0.6 && l.hanzi >= 24 && l.header === 'none' && l.scoreLines <= 2 && l.corner && (name.startsWith('phone') || l.nameCut <= 1) && (name.startsWith('phone') || !l.scrolls) && l.prompt >= 60 && (mode === 'native' || (l.keyboardShare >= 42 && l.keyboardShare <= 56 && l.minKey >= 44)), l);
      if (q.startsWith('5')) {
        // Chinese paragraph: one block, first line two characters in, every other line from the same left edge, no line starts with a closing mark or ends with an opening one
        const p = await evaluate(`(()=>{const line=document.querySelector('.typing-line').getBoundingClientRect(),rows=[];for(const c of document.querySelectorAll('.typing-cell')){const r=c.getBoundingClientRect(),t=Math.round(r.top);let row=rows.find(x=>x.top===t);if(!row)rows.push(row={top:t,left:r.left-line.left,cell:r.width,text:''});row.text+=c.lastChild.textContent}
          return {blocks:document.querySelectorAll('.typing-line').length,indent:rows[0].left/parseFloat(getComputedStyle(document.querySelector('.typing-hanzi')).fontSize)/1.16,edges:rows.slice(1).map(r=>Math.round(r.left)),rows:rows.map(r=>r.text)}})()`);
        check(`${name} L${q}: one paragraph, first line two characters in`, p.blocks === 1 && Math.abs(p.indent - 2) < .02 && p.edges.length > 0 && p.edges.every(x => x === 0) && !p.rows.some(t => /^[。，、！？：；”]/u.test(t) || /“$/u.test(t)), p);
      }
      const credit = await evaluate(`(()=>{const c=document.querySelector('.typing-credit'),r=c.getBoundingClientRect(),above=(document.querySelector('.typing-keyboard')||document.querySelector('.typing-stage')).getBoundingClientRect();return {shown:r.height>0,below:r.top>=above.bottom-1,inside:r.bottom<=innerHeight+1,cut:[...c.children].some(s=>s.scrollWidth>s.clientWidth+1)}})()`);
      same(`${name} L${q}: credit line at the bottom (left out only where there is little height)`, credit, SIZES[name][1] <= 520 ? {...credit, shown: false} : {shown: true, below: true, inside: true, cut: false});
      const hidden = await evaluate(`[...document.querySelectorAll('.typing-english')].every(e=>!e.offsetHeight)`); await click('#typing-english');
      const en = await layout(), under = await evaluate(`(()=>{const m=r=>r.left+r.width/2;return [...document.querySelectorAll('.typing-part')].map(p=>{const [a,b]=[...p.children].map(e=>e.getBoundingClientRect()),c=getComputedStyle(p.children[1]);return !!p.children[1].textContent&&b.top>=a.bottom-1&&Math.abs(m(a)-m(b))<1&&parseFloat(c.fontSize)===parseFloat(getComputedStyle(p.querySelector('.typing-pinyin')).fontSize)&&c.color==='rgb(59, 146, 209)'}).every(Boolean)})()`);
      check(`${name} L${q}: Show English puts it under every word, everything visible`, hidden && under && !en.visible.length && en.overflow <= 0 && en.scoreLines <= 2, {hidden, under, en}); await shot(`${name}-L${q.replace('&set=', '-')}-english`);
      await click('#typing-english'); const back = await layout(); check(`${name} L${q}: Hide English restores the page`, back.hanzi === l.hanzi, {back: back.hanzi, before: l.hanzi});
      sizes.push(`${name} ${q} English: ${en.hanzi}px${en.scrolls ? ' scrolls' : ''}`);
      if (mode === 'interactive') {
        // The choices stand at the cursor: first, middle and last character; short and long pinyin; with and without English
        const bad = [], n = await evaluate(`document.querySelectorAll('.typing-cell').length`), spot = () => evaluate(`(()=>{const r=e=>e.getBoundingClientRect(),b=r(document.querySelector('.typing-choices')),c=r(document.querySelector('.typing-cell.caret')),k=r(document.querySelector('.typing-keyboard'));
          return {inside:b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=k.top,clear:b.top>=c.bottom-1||b.bottom<=c.top+1,near:Math.round(Math.min(Math.abs(b.top-c.bottom),Math.abs(c.top-b.bottom))),beside:b.left<=c.right&&b.right>=c.left,choices:document.querySelectorAll('[data-choice]').length,cell:Math.round(c.height)}})()`);
        let typed = 0; same(`${name} L${q}: no choices on the screen before typing`, await evaluate(`document.querySelector('.typing-choices').offsetHeight`), 0);
        for (const slot of [0, Math.floor(n / 2), n - 1]) {
          while (typed < slot) { await tap('.'); typed++; }
          for (const english of [false, true]) { if (english) await evaluate(`document.querySelector('#typing-english').click()`);
            for (const py of ['wo', 'woxihuandalanqiu']) { await keys(py); const p = await spot(); if (!p.inside || !p.clear || !p.beside || !p.choices || p.near > 8 + (english ? p.cell : 0)) bad.push([slot, english, py, p]); if (slot === Math.floor(n / 2) && !english && py === 'wo') await shot(`${name}-L${q.replace('&set=', '-')}-choices-${slot}`); await tap('Escape'); }
            if (english) await evaluate(`document.querySelector('#typing-english').click()`); }
        }
        same(`${name} L${q}: choices stand at the cursor, clear of the character and the keys`, bad, []);
      }
      sizes.push(`${name} ${q}: ${l.hanzi}px${l.scrolls ? ' scrolls' : ''}`); await shot(`${name}-L${q.replace('&set=', '-')}`);
    }
  }
  // 4. Leaving the page: listeners and full-window layout are gone; the site is back
  if (runs('keyboard')) {
  await size(1366, 768); await open('#/hanzi/practice/typing?level=1&set=numbers&keyboard=interactive'); await evaluate(`location.hash='#/hanzi/practice'`); await sleep(500);
  same('leaving restores the site header', await evaluate(`[document.documentElement.className,getComputedStyle(document.querySelector('.site-header')).display!=='none',document.querySelector('main h1').textContent]`), ['', true, 'Practice']);
  check('after leaving, letter keys are not captured', await evaluate(`(()=>{const e=new KeyboardEvent('keydown',{key:'a',code:'KeyA',bubbles:true,cancelable:true});document.dispatchEvent(e);return !e.defaultPrevented})()`));
  await shot('practice-page');
  }
  same('no console errors', problems, []);
} catch (error) { check('script completed', false, {error: String(error.stack || error)}); }
const failed = results.filter(r => !r.ok).length;
fs.writeFileSync(path.join(outDir, `results-${part}.json`), JSON.stringify({browser: up?.Browser, base, date: new Date().toISOString(), kind: 'emulated viewports, headless Chrome; not physical devices', passed: results.length - failed, failed, sizes, results}, null, 1));
console.log(`${part}: ${results.length - failed}/${results.length} passed (${up?.Browser})`);
ws.close(); proc.kill(); process.exitCode = failed ? 1 : 0;
