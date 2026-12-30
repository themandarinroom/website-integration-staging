// Typing Practice behaviour: connects the page to the session, the native keyboard adapter or the on-screen keyboard.
import {createSession, isHan} from './session.mjs';
import {createNativeInput} from './native-input.mjs';
import {createWebKeyboard} from './web-keyboard.mjs';
import {LESSONS} from './lessons.mjs';
import {buildExercise, exercisesFor, findExercise} from './exercises.mjs';
import {loadVocabulary} from '../public-data.mjs';
import {createDiagnostics, deviceInfo, diagnosticsAllowed, scoreChange, viewportInfo} from './diagnostics.mjs';
import {exercisesPage, levelsPage, practicePage, readTypingParams, typingRoute, wordsPage} from './typing-view.mjs';

const MIN_HANZI = 32;                                       // px; pinyin is always half
const SCROLL_HANZI = 36;                                    // used when the text has to scroll anyway
const START_HANZI = {1: 96, 2: 80, 3: 72, 4: 56, 5: 44};
export const BUILD = 'typing-c-1';                           // written into diagnostics files
const OPENING = /[“‘（《]/u;

const ONE_LINE_MIN = 40;                                    // Levels 1–3: smaller text rather than a word split over two lines

let vocabulary = null;                                      // published sets: one request per visit, again after a failure
let diagnosticsStore = null;                                // kept while the tester moves between levels; never saved

/** Shows the page for these route parameters inside `root`. Returns a function that removes everything again. */
export function mountTyping(root, params, {win = window} = {}) {
  const options = readTypingParams(params, win.navigator, diagnosticsAllowed(win.location.hostname));
  if (!options.level) { root.innerHTML = levelsPage(options); return () => {}; }
  if (!exercisesFor(options.level).length) return runPractice(root, options, LESSONS[options.level], win);
  const exercise = findExercise(options.level, options.set);
  if (!exercise) { root.innerHTML = exercisesPage(options); return () => {}; }

  let release = () => {}, left = false;
  async function open() {
    root.innerHTML = wordsPage(options);
    try {
      const sets = exercise.sets ? await (vocabulary ||= loadVocabulary()) : [];
      if (left) return;
      const {lessons} = buildExercise(exercise, sets);
      if (!lessons.length) throw new Error('No published words');
      release = runPractice(root, options, lessons, win);
    } catch {
      vocabulary = null;
      if (left) return;
      root.innerHTML = wordsPage(options, true);
      root.querySelector('#typing-retry').addEventListener('click', open);
    }
  }
  open();
  return () => { left = true; release(); };
}

function runPractice(root, options, lessons, win) {
  const doc = root.ownerDocument;
  root.innerHTML = practicePage(options);
  const stop = new AbortController();
  const on = (target, type, handler, extra = {}) => target?.addEventListener(type, handler, {signal: stop.signal, ...extra});
  const $ = id => root.querySelector(`#typing-${id}`);
  const page = root.querySelector('.typing-practice');
  const field = $('field'), prompt = $('prompt'), status = $('status');
  const native = options.mode === 'native';
  const results = lessons.map(() => ({points: 0, bonus: 0})); // one slot per exercise: repeating one replaces its score
  let index = 0, session, input, keyboard, engine = null, shown = null, note = '', cells = [];
  doc.documentElement.classList.add('typing-active');
  const diagnostics = options.log ? diagnosticsStore ||= createDiagnostics({now: () => win.performance.now()}) : null;
  const record = (type, detail) => diagnostics?.record(type, detail);

  // ---- Model text --------------------------------------------------------------------------------------------
  function buildPrompt(lesson) {
    prompt.replaceChildren(); cells = [];
    let group = null, joinNext = false;
    Array.from(lesson.text).forEach((ch, i) => {
      if (ch === '\n') { const br = doc.createElement('span'); br.className = 'typing-break'; prompt.append(br); group = null; joinNext = false; return; }
      // Punctuation stays on the line of the character it belongs to.
      const opening = OPENING.test(ch);
      if (!group || (!joinNext && (isHan(ch) || opening))) { group = doc.createElement('span'); group.className = 'typing-group'; prompt.append(group); }
      joinNext = opening;
      const cell = doc.createElement('span'), top = doc.createElement('span'), char = doc.createElement('span');
      cell.className = `typing-cell${isHan(ch) ? '' : ' mark'}`; top.className = 'typing-pinyin'; char.className = 'typing-hanzi';
      top.textContent = lesson.pinyin[i] || '\u00a0'; top.lang = 'zh-Latn-pinyin'; char.textContent = ch;
      cell.append(top, char); group.append(cell); cells[i] = cell;
    });
  }
  // Largest size that fits the space, chosen from the space only, so typing never changes sizes or positions.
  function fitPrompt() {
    let size = START_HANZI[options.level];
    if (options.level <= 3 && cells.length) {
      const oneLine = () => cells.every(c => !c || c.offsetTop === cells[0].offsetTop) && prompt.scrollHeight <= prompt.clientHeight + 1 && prompt.scrollWidth <= prompt.clientWidth + 1;
      for (let s = size; s >= ONE_LINE_MIN; s -= 4) { prompt.style.setProperty('--hanzi', `${s}px`); if (oneLine()) return; }
    }
    prompt.style.setProperty('--hanzi', `${size}px`);
    while (size > MIN_HANZI && (prompt.scrollHeight > prompt.clientHeight + 1 || prompt.scrollWidth > prompt.clientWidth + 1)) { size -= 4; prompt.style.setProperty('--hanzi', `${size}px`); }
    if (prompt.scrollHeight > prompt.clientHeight + 1) prompt.style.setProperty('--hanzi', `${Math.min(SCROLL_HANZI, START_HANZI[options.level])}px`);
  }
  function followPrompt(next) {
    const cell = cells[next];
    if (!cell || prompt.scrollHeight <= prompt.clientHeight) return;
    const box = prompt.getBoundingClientRect(), at = cell.getBoundingClientRect();
    // Scroll only the model text, never the page (that would fight the iPad keyboard).
    if (at.top < box.top || at.bottom > box.bottom) prompt.scrollTop += at.top - box.top - 4;
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------
  function hint(s) {
    if (s.complete) return 'Well done!';
    if (!s.wrong) return note;
    if (/[a-z]/i.test(s.wrong)) return native ? 'Switch to your Chinese keyboard.' : 'Check your typing.';
    if (!isHan(s.expected) && /[!-~]/.test(s.wrong)) return 'Use Chinese punctuation.';
    const last = s.done.length ? Array.from(lessons[index].text)[s.done[s.done.length - 1]] : '';
    return last ? `Check your typing after “${last}”.` : 'Check your typing.';
  }
  function draw() {
    const s = session.snapshot();
    if (shown) {
      const points = s.points - shown.points, bonus = s.bonus - shown.bonus;
      if (s.value !== shown.value) note = [points > 0 && `+${points} Character Point${points === 1 ? '' : 's'}`, bonus > 0 && `+${bonus} Word & Phrase Bonus`].filter(Boolean).join(' · ');
    }
    shown = s;
    results[index] = {points: s.points, bonus: s.bonus};
    $('points').textContent = results.reduce((n, r) => n + r.points, 0);
    $('bonus').textContent = results.reduce((n, r) => n + r.bonus, 0);
    const done = new Set(s.done);
    cells.forEach((cell, i) => cell.classList.toggle('done', done.has(i)));
    followPrompt(s.next);
    const text = hint(s);
    if (status.textContent !== text) status.textContent = text;
    $('next').disabled = !s.complete;
    if (!native) drawKeyboard(s);
  }
  function drawKeyboard(s) {
    const k = keyboard.state();
    const chars = Array.from(s.value), nodes = [];
    const caret = doc.createElement('span'); caret.className = 'typing-caret';
    const tail = () => { if (k.buffer) { const b = doc.createElement('span'); b.className = 'typing-buffer'; b.lang = 'zh-Latn-pinyin'; b.textContent = k.reading; nodes.push(b); } nodes.push(caret); };
    chars.forEach((ch, i) => { if (i === k.caret) tail(); const c = doc.createElement(ch === '\n' ? 'br' : 'span'); if (ch !== '\n') c.textContent = ch; c.dataset.at = i; nodes.push(c); });
    if (k.caret >= chars.length) tail();
    field.replaceChildren(...nodes);
    if (field.scrollHeight > field.clientHeight) field.scrollTop = Math.max(0, caret.offsetTop - field.clientHeight + caret.offsetHeight + 8);
    const list = $('candidates');
    if (!engine) list.textContent = engine === false ? 'The word list could not load. Check your connection and reload the page.' : 'Loading the word list…';
    else if (!k.candidates.length) list.textContent = k.buffer ? 'No match. Check the Pinyin.' : '';
    else list.replaceChildren(...k.candidates.map((text, i) => {
      const b = doc.createElement('button'), n = doc.createElement('small');
      b.type = 'button'; b.tabIndex = -1; b.dataset.choice = i; n.textContent = i + 1; b.append(n, text); return b;
    }));
    $('prev').disabled = k.page === 0; $('more').disabled = k.page >= k.pages - 1;
    page.querySelectorAll('.typing-key').forEach(b => {
      b.classList.toggle('active', k.held.has(b.dataset.code) || (b.dataset.code === 'ShiftLeft' && k.shift));
      if (b.dataset.shiftLabel) { const label = k.shift ? b.dataset.shiftLabel : b.dataset.label; const main = b.querySelector('.typing-key-main'); if (main.textContent !== label) main.textContent = label; }
    });
  }

  // ---- Diagnostics (testers only; see diagnostics.mjs) ---------------------------------------------------------
  // Watches the session from outside, so scoring runs the same code with or without it.
  function observeSession(lesson) {
    record('exercise', {level: options.level, set: options.set, number: index + 1, keyboard: options.mode, text: lesson.text});
    for (const name of ['edit', 'restore']) {
      const original = session[name];
      session[name] = function (...args) {
        const before = session.snapshot(), after = original.apply(session, args);
        if (name === 'edit') record('confirmed', {text: args[2] || '', at: args[0], removed: args[1], entry: args[2] ? args[3] || 'typed' : 'delete'});
        else record('undo-redo', {text: after.value});
        record('score', scoreChange(before, after));
        return after;
      };
    }
  }
  function wireDiagnostics() {
    const text = () => JSON.stringify(diagnostics.report({build: BUILD, exportedAt: new Date().toISOString(), level: options.level, set: options.set, keyboard: options.mode, device: deviceInfo(win)}), null, 1);
    const show = open => { $('log').hidden = !open; keyboard?.releaseAll(); if (open) { if (native) field.blur(); $('log-text').value = text(); } };
    on($('log-open'), 'click', () => show(true)); on($('log-close'), 'click', () => { show(false); field.focus({preventScroll: true}); });
    on($('log-clear'), 'click', () => { diagnostics.clear(); show(true); });
    on($('log-copy'), 'click', async () => { const t = $('log-text'); try { await win.navigator.clipboard.writeText(t.value); } catch { t.select(); doc.execCommand('copy'); } });
    on($('log-export'), 'click', () => {
      const url = win.URL.createObjectURL(new win.Blob([text()], {type: 'application/json'})), a = doc.createElement('a');
      a.href = url; a.download = `typing-diagnostics-L${options.level}${options.set ? `-${options.set}` : ''}-${options.mode}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      a.click(); win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
    });
    const key = e => record(e.type, {key: e.key, code: e.code, keyCode: e.keyCode, repeat: e.repeat, isComposing: e.isComposing, ...(native ? {} : {pinyin: keyboard.state().buffer, lit: [...keyboard.state().held]})});
    for (const type of ['keydown', 'keyup']) on(doc, type, key);
    if (!native) on($('keyboard'), 'pointerdown', e => { const k = e.target.closest('[data-code],[data-choice]'); if (k) record('screen-key', k.dataset.code ? {code: k.dataset.code} : {choice: Number(k.dataset.choice) + 1, text: k.lastChild.textContent}); });
  }

  // ---- Exercises ---------------------------------------------------------------------------------------------
  function load() {
    const lesson = lessons[index];
    session = createSession(lesson); shown = null; note = '';
    if (diagnostics) observeSession(lesson);
    $('count').textContent = `${index + 1} / ${lessons.length}`;
    $('next').textContent = index === lessons.length - 1 ? 'Finish' : 'Next';
    buildPrompt(lesson);
    if (native) {
      field.value = '';
      input = createNativeInput(session, {onChange: draw, log: record,
        onBlocked: () => { note = 'Please type the text yourself.'; status.textContent = note; }});
    } else keyboard = createWebKeyboard({session, engine: {candidates: b => engine ? engine.candidates(b) : [], segment: b => engine ? engine.segment(b) : b}, onChange: draw});
    layout(); draw();
    field.focus({preventScroll: true});
  }
  on($('restart'), 'click', () => { if (native) field.blur(); results[index] = {points: 0, bonus: 0}; load(); });
  on($('next'), 'click', () => {
    if (!session.snapshot().complete) return;
    if (index + 1 < lessons.length) { index++; if (native) field.blur(); load(); } else finish();
  });
  function finish() {
    const sum = key => results.reduce((n, r) => n + r[key], 0);
    const box = doc.createElement('div'); box.className = 'typing-finish'; box.setAttribute('role', 'status');
    box.innerHTML = `<h2>${options.set ? 'Exercise' : 'Level'} complete!</h2><p>Character Points: <b>${sum('points')}</b></p><p>Word &amp; Phrase Bonus: <b>${sum('bonus')}</b></p><div><a class="primary" href="${typingRoute({level: options.set && options.level, mode: options.mode, log: options.log})}">${options.set ? 'Exercises' : 'Levels'}</a><button type="button">Play again</button></div>`;
    finished = true; keyboard?.releaseAll(); if (native) field.blur();
    page.append(box);
    box.querySelector('button').addEventListener('click', () => { box.remove(); finished = false; index = 0; results.forEach((r, i) => { results[i] = {points: 0, bonus: 0}; }); load(); });
    box.querySelector('a').focus();
  }
  let finished = false;

  // ---- Size: follow the visible area so the iPad keyboard never covers the text or the score --------------------
  function layout() {
    const view = win.visualViewport;
    page.style.setProperty('--typing-height', `${Math.round(view ? view.height : win.innerHeight)}px`);
    page.style.setProperty('--typing-top', `${Math.round(view ? view.offsetTop : 0)}px`);
    fitPrompt(); if (shown) followPrompt(shown.next);
    if (view) record('viewport', viewportInfo(win));
  }
  on(win, 'resize', layout);
  if (win.visualViewport) { on(win.visualViewport, 'resize', layout); on(win.visualViewport, 'scroll', layout); }
  doc.fonts?.ready.then(() => { if (!stop.signal.aborted) layout(); });

  // ---- Native keyboard -----------------------------------------------------------------------------------------
  if (native) {
    const state = () => ({value: field.value, caret: field.selectionStart});
    const seen = e => record(e.type, {inputType: e.inputType, data: e.data, isComposing: e.isComposing, value: field.value, selection: [field.selectionStart, field.selectionEnd]});
    on(field, 'compositionstart', e => { seen(e); input.compositionStart(); });
    on(field, 'compositionupdate', seen);
    on(field, 'compositionend', e => { seen(e); input.compositionEnd(e.data, state()); });
    on(field, 'beforeinput', e => { seen(e); if (!input.beforeInput(e.inputType)) e.preventDefault(); });
    on(field, 'input', e => { seen(e); input.input({inputType: e.inputType, data: e.data, isComposing: e.isComposing}, state()); });
    for (const type of ['paste', 'drop']) on(field, type, e => { e.preventDefault(); note = 'Please type the text yourself.'; status.textContent = note; record(type); });
  }

  // ---- On-screen keyboard and physical keys --------------------------------------------------------------------
  if (!native) {
    import('./lexicon-data.mjs').then(async ({default: text}) => {
      const {parseLexicon, createCandidateEngine} = await import('./candidates.mjs');
      engine = createCandidateEngine(parseLexicon(text));
    }).catch(() => { engine = false; }).then(() => { if (!stop.signal.aborted) { keyboard.refresh(); } });

    const ours = e => !finished && !($('log') && !$('log').hidden) && !(e.target.closest?.('input,textarea,select,[contenteditable]')) &&
      // Space and Enter keep working on a focused button or link.
      !((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('a,button'));
    on(doc, 'keydown', e => {
      if (e.isComposing || e.key === 'Process' || e.keyCode === 229) { note = 'Turn off the other Chinese keyboard to use this one.'; status.textContent = note; return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || !ours(e)) return; // browser and accessibility shortcuts
      if (keyboard.keyDown({code: e.code, key: e.key, repeat: e.repeat})) e.preventDefault();
    });
    on(doc, 'keyup', e => {
      // macOS sends no keyup for keys released while Command is down.
      if (e.key === 'Meta') keyboard.releaseAll(); else keyboard.keyUp({code: e.code});
    });
    on(win, 'blur', () => keyboard.releaseAll());
    on(doc, 'visibilitychange', () => { if (doc.hidden) keyboard.releaseAll(); });

    const board = $('keyboard');
    let hold = 0, lastPointer = 0;
    const endHold = () => { win.clearTimeout(hold); hold = 0; };
    // Keep the focus where it is, so the physical keyboard keeps working after a tap or click.
    on(board, 'mousedown', e => e.preventDefault());
    on(board, 'pointerdown', e => {
      const key = e.target.closest('.typing-key'); if (!key || e.button) return;
      const {code} = key.dataset, id = e.pointerId; lastPointer = win.performance.now();
      keyboard.screenDown(code, id);
      if (code === 'Backspace') { const again = () => { keyboard.screenDown(code, id, true); hold = win.setTimeout(again, 90); }; endHold(); hold = win.setTimeout(again, 450); }
      const up = event => { if (event.pointerId !== id) return; endHold(); keyboard.screenUp(code, id); win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up); };
      on(win, 'pointerup', up); on(win, 'pointercancel', up);
    });
    on(board, 'contextmenu', e => e.preventDefault());
    on(board, 'click', e => {
      const choice = e.target.closest('[data-choice]');
      if (choice) keyboard.choose(Number(choice.dataset.choice));
      else if (e.target.closest('#typing-prev')) keyboard.turnPage(-1);
      else if (e.target.closest('#typing-more')) keyboard.turnPage(1);
      else {
        // VoiceOver, Switch Control and similar send a click without a pointer press.
        const key = e.target.closest('.typing-key');
        if (key && e.detail === 0 && win.performance.now() - lastPointer > 700) { keyboard.screenDown(key.dataset.code, 'click'); keyboard.screenUp(key.dataset.code, 'click'); }
      }
      if (doc.activeElement === doc.body || board.contains(doc.activeElement)) field.focus({preventScroll: true});
    });
    on(field, 'click', e => {
      const at = e.target.closest('[data-at]');
      if (!at || keyboard.state().buffer) return;
      const box = at.getBoundingClientRect();
      keyboard.moveCaret(Number(at.dataset.at) + (e.clientX > box.left + box.width / 2 ? 1 : 0));
    });
  }

  if (diagnostics) wireDiagnostics();

  load();
  return () => { stop.abort(); doc.documentElement.classList.remove('typing-active'); };
}
