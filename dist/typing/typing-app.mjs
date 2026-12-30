// Typing Practice behaviour: connects the page to the session, the native keyboard adapter or the on-screen keyboard.
import {createSession, isHan} from './session.mjs';
import {createNativeInput} from './native-input.mjs';
import {createWebKeyboard} from './web-keyboard.mjs';
import {joinLessons} from './lessons.mjs';
import {EXERCISES, buildExercise, coverOf, findExercise} from './exercises.mjs';
import {loadVocabulary} from '../public-data.mjs';
import {createDiagnostics, deviceInfo, diagnosticsAllowed, scoreChange, viewportInfo} from './diagnostics.mjs';
import {createTimer, formatTime, saveTime} from './timer.mjs';
import {exercisesPage, fieldAtCursor, levelsPage, practicePage, readTypingParams, typingRoute, wordsPage} from './typing-view.mjs';

const MIN_HANZI = 24;                                       // px; pinyin is always half. Small enough to show a whole exercise at once
const SCROLL_HANZI = 36;                                    // used when the text has to scroll anyway
const START_HANZI = {1: 96, 2: 80, 3: 72, 4: 56, 5: 56};
export const BUILD = 'typing-c-12';                           // written into diagnostics files
const OPENING = /[“‘（《]/u;


let vocabulary = null;                                      // published sets: one request per visit, again after a failure
let diagnosticsStore = null;                                // kept while the tester moves between levels; never saved

/** Shows the page for these route parameters inside `root`. Returns a function that removes everything again. */
export function mountTyping(root, params, {win = window} = {}) {
  const options = readTypingParams(params, win.navigator, diagnosticsAllowed(win.location.hostname));
  if (!options.level) { root.innerHTML = levelsPage(options); return () => {}; }
  const exercise = findExercise(options.level, options.set);
  let release = () => {}, left = false;
  const leave = () => { left = true; release(); };
  if (!exercise) {
    root.innerHTML = exercisesPage(options);
    (vocabulary ||= loadVocabulary()).then(sets => { if (!left) showCovers(root, sets); }, () => { vocabulary = null; });
    return leave;
  }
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
  return leave;
}

// Pictures are decoration: a card works without one.
function showCovers(root, sets) {
  for (const box of root.querySelectorAll('[data-cover]')) {
    const exercise = EXERCISES.find(e => e.id === box.dataset.cover), src = coverOf(exercise, sets);
    if (!src || src === exercise.art) continue;
    const img = root.ownerDocument.createElement('img');
    img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.addEventListener('error', () => { if (exercise.art && img.getAttribute('src') !== exercise.art) img.src = exercise.art; else img.remove(); });
    img.src = src; box.replaceChildren(img);
  }
}

function runPractice(root, options, lessons, win) {
  const doc = root.ownerDocument;
  root.innerHTML = practicePage(options);
  const stop = new AbortController();
  const on = (target, type, handler, extra = {}) => target?.addEventListener(type, handler, {signal: stop.signal, ...extra});
  const $ = id => root.querySelector(`#typing-${id}`);
  const page = root.querySelector('.typing-practice');
  const prompt = $('prompt'), status = $('status');
  const native = options.mode === 'native', paragraph = options.level === 5;
  const field = native ? $('field') : prompt;                // where the keyboard focus lives
  const floating = native && fieldAtCursor(win.navigator);     // Mac: the field stands at the cursor and shows only the unconfirmed pinyin
  if (floating) { page.dataset.field = 'cursor'; field.wrap = 'off'; field.placeholder = ''; }
  const lesson = joinLessons(lessons), text = Array.from(lesson.text);
  const slots = text.flatMap((ch, i) => /\s/u.test(ch) ? [] : [i]); // the characters to type, in order
  let session, input, keyboard, engine = null, shown = null, note = '', cells = [], finished = false, composed = '';
  doc.documentElement.classList.add('typing-active');
  // The clock: from the first key to Finish. It never touches the session or the points.
  const timer = createTimer(() => win.performance.now()), clock = $('clock');
  const drawClock = () => { const time = formatTime(timer.elapsed()); if (clock.textContent !== time) clock.textContent = time; };
  const ticking = win.setInterval(drawClock, 200); stop.signal.addEventListener('abort', () => win.clearInterval(ticking));
  const diagnostics = options.log ? diagnosticsStore ||= createDiagnostics({now: () => win.performance.now()}) : null;
  const record = (type, detail) => diagnostics?.record(type, detail);

  // ---- Model text --------------------------------------------------------------------------------------------
  function buildPrompt() {
    prompt.replaceChildren(); cells = [];
    // A short text is one paragraph: its sentences run on, and so does its English below. Everywhere else each item stands alone.
    const shownItems = paragraph ? [{start: 0, length: text.length, english: lesson.items.map(i => i.english).join(' ')}] : lesson.items;
    for (const item of shownItems) {
      const box = doc.createElement('div'); box.className = 'typing-item'; prompt.append(box);
      const english = item.english.split('\n');
      let line = null, group = null, joinNext = false;
      const newLine = () => {
        const part = doc.createElement('div'), below = doc.createElement('div'); part.className = 'typing-part'; below.className = 'typing-english'; below.lang = 'en';
        line = doc.createElement('div'); line.className = 'typing-line'; below.textContent = english[box.children.length] || '';
        part.append(line, below); box.append(part); group = null; joinNext = false;
      };
      newLine();
      for (let i = item.start; i < item.start + item.length; i++) {
        const ch = text[i];
        if (ch === '\n') { if (!paragraph) newLine(); continue; }
        // Punctuation stays on the line of the character it belongs to.
        const opening = OPENING.test(ch);
        if (!group || (!joinNext && (isHan(ch) || opening))) { group = doc.createElement('span'); group.className = 'typing-group'; line.append(group); }
        joinNext = opening;
        const cell = makeCell(ch, lesson.pinyin[i]); cell.dataset.slot = slots.indexOf(i);
        group.append(cell); cells.push(cell);
      }
    }
  }
  function makeCell(ch, pinyin = '') {
    const cell = doc.createElement('span'), top = doc.createElement('span'), char = doc.createElement('span');
    cell.className = `typing-cell${isHan(ch) ? '' : ' mark'}`; top.className = 'typing-pinyin'; char.className = 'typing-hanzi';
    top.textContent = pinyin || '\u00a0'; top.lang = 'zh-Latn-pinyin'; char.textContent = ch;
    cell.append(top, char); return cell;
  }
  // Largest size that shows the whole exercise, chosen from the space only, so typing never changes sizes or positions.
  function fitPrompt() {
    const set = size => prompt.style.setProperty('--hanzi', `${size}px`), start = START_HANZI[options.level];
    // First with one sentence per line; if that makes the text small, the sentences run on.
    for (const compact of [false, true]) {
      const smallest = !compact && options.level === 4 ? SCROLL_HANZI : MIN_HANZI;
      prompt.classList.toggle('compact', compact);
      for (let size = start; size >= smallest; size -= 2) { set(size); if (prompt.scrollHeight <= prompt.clientHeight + 1 && prompt.scrollWidth <= prompt.clientWidth + 1) return; }
    }
    set(Math.min(SCROLL_HANZI, start));
  }
  function followPrompt(slot) {
    const cell = cells[Math.min(slot, cells.length - 1)];
    if (!cell || prompt.scrollHeight <= prompt.clientHeight) return;
    const box = prompt.getBoundingClientRect(), at = cell.getBoundingClientRect();
    // Scroll only the text, never the page (that would fight the iPad keyboard).
    if (at.top < box.top || at.bottom > box.bottom) prompt.scrollTop += at.top - box.top - 4;
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------
  function hint(s) {
    if (s.complete) return 'Well done!';
    if (engine === false) return 'The word list could not load. Check your connection and reload the page.';
    if (floating && !s.value) return note || 'Type with your Chinese keyboard.';
    if (!s.wrong) return note;
    if (/[a-z]/i.test(s.wrong)) return native ? 'Switch to your Chinese keyboard.' : 'Check your typing.';
    if (!isHan(s.expected) && /[!-~]/.test(s.wrong)) return 'Use Chinese punctuation.';
    return 'Delete the red part and try again.';
  }
  // Grey = not typed yet, black = typed correctly, red = what was typed instead. The cursor stands at the next place to type.
  function drawText(s, caret) {
    const typed = Array.from(s.value).filter(c => !/\s/u.test(c));
    prompt.querySelectorAll('.extra').forEach(c => c.remove());
    cells.forEach((cell, n) => {
      const target = text[slots[n]], ch = typed[n], right = ch === target;
      cell.classList.toggle('done', right); cell.classList.toggle('wrong', ch !== undefined && !right); cell.classList.toggle('caret', n === caret);
      const show = ch ?? target; if (cell.lastChild.textContent !== show) cell.lastChild.textContent = show;
    });
    for (const ch of typed.slice(cells.length)) { const cell = makeCell(ch); cell.classList.add('wrong', 'extra'); [...prompt.querySelectorAll('.typing-line')].at(-1).append(cell); }
    followPrompt(caret);
  }
  const letters = value => Array.from(value).filter(c => !/\s/u.test(c)).length;
  // On a Mac the field itself is not seen, so the cursor in the text shows where its caret is (arrow keys, a click on a character).
  const caretSlot = s => !native ? keyboard.state().caret : letters(floating && !input.composing ? field.value.slice(0, field.selectionStart) : s.value);
  function draw() {
    const s = session.snapshot();
    if (s.value || (!native && keyboard?.state().buffer)) timer.start();
    if (shown) {
      const points = s.points - shown.points, bonus = s.bonus - shown.bonus;
      if (s.value !== shown.value) note = [points > 0 && `+${points} Character Point${points === 1 ? '' : 's'}`, bonus > 0 && `+${bonus} Word & Phrase Bonus`].filter(Boolean).join(' · ');
    }
    shown = s;
    $('points').textContent = s.points;
    $('bonus').textContent = s.bonus;
    const typedTo = slots[s.progress] ?? text.length;
    $('count').textContent = `${lesson.items.filter(i => i.start + i.length <= typedTo).length} / ${lesson.items.length}`;
    drawText(s, caretSlot(s));
    const message = hint(s);
    if (status.textContent !== message) status.textContent = message;
    $('finish').disabled = !s.complete;
    if (!native) drawKeyboard(); else if (floating && !input.composing) placeField();
  }
  function drawKeyboard() {
    const k = keyboard.state();
    $('buffer').textContent = k.reading;
    const list = $('candidates');
    if (!engine) list.textContent = engine === false ? 'The word list could not load. Check your connection and reload the page.' : 'Loading the word list…';
    else if (!k.candidates.length) list.textContent = k.buffer ? 'No match. Check the Pinyin.' : '';
    else list.replaceChildren(...k.candidates.map((text, i) => {
      const b = doc.createElement('button'), n = doc.createElement('small');
      b.type = 'button'; b.tabIndex = -1; b.dataset.choice = i; n.textContent = i + 1; b.append(n, text); return b;
    }));
    $('choices').hidden = !k.buffer; placeChoices();
    $('prev').disabled = k.page === 0; $('more').disabled = k.page >= k.pages - 1;
    page.querySelectorAll('.typing-key').forEach(b => {
      b.classList.toggle('active', k.held.has(b.dataset.code) || (b.dataset.code === 'ShiftLeft' && k.shift));
      if (b.dataset.shiftLabel) { const label = k.shift ? b.dataset.shiftLabel : b.dataset.label; const main = b.querySelector('.typing-key-main'); if (main.textContent !== label) main.textContent = label; }
    });
  }

  // The choices stand at the cursor, like in other Chinese keyboards: just below the character to type, or above it when there
  // is no room. They never cover that character or the keys. Only the cursor decides the place, never the expected answer.
  function placeChoices() {
    const box = $('choices'); if (box && !box.hidden) placeAtCursor(box, keyboard.state().caret, $('keyboard').getBoundingClientRect().top);
  }
  function placeAtCursor(box, caret, bottom) {
    const cell = cells[Math.min(caret, cells.length - 1)], GAP = 4;
    const outer = page.getBoundingClientRect(), at = cell.getBoundingClientRect(), english = cell.closest('.typing-part').lastChild.getBoundingClientRect();
    const {offsetWidth: width, offsetHeight: height} = box, end = bottom - GAP;
    // Keep the English of this word readable when it is right below.
    const below = (!paragraph && english.height && english.top - at.bottom < at.height / 2 ? english.bottom : at.bottom) + GAP;
    const top = [below, at.bottom, at.top - GAP - height].find(y => y >= outer.top && y + height <= end) ?? Math.max(outer.top, end - height);
    const left = Math.max(outer.left + 8, Math.min(caret < cells.length ? at.left : at.right, outer.right - 8 - width));
    box.style.transform = `translate(${Math.round(left - outer.left)}px,${Math.round(top - outer.top)}px)`;
  }

  // Mac: the field keeps the whole typed text, moved out of sight to the left, so that its own caret is at the left edge of the
  // box and the box is at the cursor. The system then opens its choices there. Layout only: value, selection and events stay untouched.
  let fieldSlot = 0; const ruler = floating ? doc.createElement('canvas').getContext('2d') : null;
  const textWidth = value => { const s = win.getComputedStyle(field); ruler.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return ruler.measureText(value).width; };
  function placeField(pinyin = null) {
    if (pinyin === null) { fieldSlot = letters(field.value.slice(0, field.selectionStart)); field.style.textIndent = `${-textWidth(field.value.slice(0, field.selectionStart))}px`; }
    field.style.width = `${Math.min(page.clientWidth - 16, Math.max(96, Math.ceil(textWidth(pinyin || '')) + 28))}px`;
    placeAtCursor(field, fieldSlot, page.getBoundingClientRect().bottom); field.scrollLeft = 0;
  }

  // ---- Diagnostics (testers only; see diagnostics.mjs) ---------------------------------------------------------
  // Watches the session from outside, so scoring runs the same code with or without it.
  function observeSession() {
    record('exercise', {level: options.level, set: options.set, keyboard: options.mode, text: lesson.text});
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
    const report = () => JSON.stringify(diagnostics.report({build: BUILD, exportedAt: new Date().toISOString(), level: options.level, set: options.set, keyboard: options.mode, device: deviceInfo(win)}), null, 1);
    const show = open => { $('log').hidden = !open; keyboard?.releaseAll(); if (open) { if (native) field.blur(); $('log-text').value = report(); } };
    on($('log-open'), 'click', () => show(true)); on($('log-close'), 'click', () => { show(false); field.focus({preventScroll: true}); });
    on($('log-clear'), 'click', () => { diagnostics.clear(); show(true); });
    on($('log-copy'), 'click', async () => { const t = $('log-text'); try { await win.navigator.clipboard.writeText(t.value); } catch { t.select(); doc.execCommand('copy'); } });
    on($('log-export'), 'click', () => {
      const url = win.URL.createObjectURL(new win.Blob([report()], {type: 'application/json'})), a = doc.createElement('a');
      a.href = url; a.download = `typing-diagnostics-L${options.level}${options.set ? `-${options.set}` : ''}-${options.mode}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      a.click(); win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
    });
    const key = e => record(e.type, {key: e.key, code: e.code, keyCode: e.keyCode, repeat: e.repeat, isComposing: e.isComposing, ...(native ? {} : {pinyin: keyboard.state().buffer, lit: [...keyboard.state().held]})});
    for (const type of ['keydown', 'keyup']) on(doc, type, key);
    if (!native) for (const area of [$('keyboard'), $('choices')]) on(area, 'pointerdown', e => { const k = e.target.closest('[data-code],[data-choice]'); if (k) record('screen-key', k.dataset.code ? {code: k.dataset.code} : {choice: Number(k.dataset.choice) + 1, text: k.lastChild.textContent}); });
  }

  // ---- Exercises ---------------------------------------------------------------------------------------------
  function load() {
    session = createSession(lesson); shown = null; note = ''; timer.reset(); drawClock();
    if (diagnostics) observeSession();
    buildPrompt();
    if (native) {
      field.value = '';
      input = createNativeInput(session, {onChange: draw, log: record,
        onBlocked: () => { note = 'Please type the text yourself.'; status.textContent = note; }});
    } else keyboard = createWebKeyboard({session, engine: {candidates: b => engine ? engine.candidates(b) : [], segment: b => engine ? engine.segment(b) : b}, onChange: draw});
    layout(); draw();
    field.focus({preventScroll: true});
  }
  // English under each word or sentence. The field keeps the focus, so the iPad keyboard stays open and pinyin is not lost.
  on($('english'), 'mousedown', e => e.preventDefault());
  on($('english'), 'click', () => {
    const show = prompt.classList.toggle('english'), button = $('english');
    button.setAttribute('aria-pressed', show); button.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} English`); button.firstElementChild.textContent = show ? 'Hide' : 'Show';
    record('english', {show}); layout();
  });
  on($('restart'), 'click', () => { if (native) field.blur(); load(); });
  on($('finish'), 'click', () => { if (!finished && session.snapshot().complete) finish(); });
  function finish() {
    const {points, bonus} = session.snapshot(), time = timer.stop(); drawClock();
    // One record per exercise and keyboard. The number of characters is part of the key: when the words change, old times no longer compare.
    const best = saveTime(win, [options.level, options.set || 'all', options.mode, slots.length, ...(options.log ? ['test'] : [])].join('/'), time);
    const box = doc.createElement('div'); box.className = 'typing-finish'; box.setAttribute('role', 'status');
    box.innerHTML = `<h2>${options.set ? 'Exercise' : 'Level'} complete!</h2><p>Character Points: <b>${points}</b></p><p>Word &amp; Phrase Bonus: <b>${bonus}</b></p>
      <dl class="typing-times"><div><dt>Your time</dt><dd>${formatTime(time, true)}</dd></div><div><dt>Best today</dt><dd>${formatTime(best.today, true)}</dd></div><div><dt>Best ever</dt><dd>${formatTime(best.best, true)}</dd></div></dl>
      ${best.record ? '<p class="typing-record">New record!</p>' : ''}${best.saved ? '' : '<p>This browser does not keep times.</p>'}<div><a class="primary" href="${typingRoute({level: options.set && options.level, mode: options.mode, log: options.log})}">${options.set ? 'Exercises' : 'Levels'}</a><button type="button">Play again</button></div>`;
    finished = true; keyboard?.releaseAll(); if (native) field.blur();
    page.append(box);
    box.querySelector('button').addEventListener('click', () => { box.remove(); finished = false; load(); });
    box.querySelector('a').focus();
  }

  // ---- Size: follow the visible area so the iPad keyboard never covers the text or the score --------------------
  function layout() {
    const view = win.visualViewport;
    page.style.setProperty('--typing-height', `${Math.round(view ? view.height : win.innerHeight)}px`);
    page.style.setProperty('--typing-top', `${Math.round(view ? view.offsetTop : 0)}px`);
    fitPrompt(); if (shown) followPrompt(shown.progress);
    placeChoices(); if (floating && shown) placeField(input.composing ? composed : null);
    if (view) record('viewport', viewportInfo(win));
  }
  on(win, 'resize', layout);
  if (win.visualViewport) { on(win.visualViewport, 'resize', layout); on(win.visualViewport, 'scroll', layout); }
  doc.fonts?.ready.then(() => { if (!stop.signal.aborted) layout(); });

  // ---- Native keyboard -----------------------------------------------------------------------------------------
  if (native) {
    const state = () => ({value: field.value, caret: field.selectionStart});
    const seen = e => record(e.type, {inputType: e.inputType, data: e.data, isComposing: e.isComposing, value: field.value, selection: [field.selectionStart, field.selectionEnd]});
    on(field, 'compositionstart', e => { seen(e); timer.start(); if (floating) { placeField(); page.classList.add('composing'); } input.compositionStart(); });
    on(field, 'compositionupdate', e => { seen(e); composed = e.data || ''; if (floating) placeField(composed); });
    on(field, 'compositionend', e => { seen(e); composed = ''; page.classList.remove('composing'); input.compositionEnd(e.data, state()); });
    on(field, 'beforeinput', e => { seen(e); if (!input.beforeInput(e.inputType) || (!e.isComposing && /^insert(LineBreak|Paragraph)$/.test(e.inputType))) e.preventDefault(); });
    on(field, 'input', e => { seen(e); input.input({inputType: e.inputType, data: e.data, isComposing: e.isComposing}, state()); });
    for (const type of ['paste', 'drop']) on(field, type, e => { e.preventDefault(); note = 'Please type the text yourself.'; status.textContent = note; record(type); });
    if (floating) {
      on(doc, 'selectionchange', () => { if (shown && !finished && !input.composing && doc.activeElement === field && field.value === session.value()) { drawText(shown, caretSlot(shown)); placeField(); } });
      on(prompt, 'scroll', () => placeField(input.composing ? composed : null));
      // A click anywhere but on a control keeps the field ready; a click on a typed character moves the cursor there.
      on(page, 'mousedown', e => {
        if (finished || e.target.closest('button,a,textarea')) return;
        e.preventDefault(); if (doc.activeElement !== field) field.focus({preventScroll: true});
        const cell = e.target.closest('[data-slot]'); if (!cell || input.composing) return;
        const box = cell.getBoundingClientRect(), at = Math.min(field.value.length, Number(cell.dataset.slot) + (e.clientX > box.left + box.width / 2 ? 1 : 0));
        field.setSelectionRange(at, at);
      });
    }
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

    const board = $('keyboard'), choices = $('choices');
    on(prompt, 'scroll', placeChoices);
    let hold = 0, lastPointer = 0;
    const endHold = () => { win.clearTimeout(hold); hold = 0; };
    // Keep the focus where it is, so the physical keyboard keeps working after a tap or click.
    for (const area of [board, choices]) on(area, 'mousedown', e => e.preventDefault());
    on(board, 'pointerdown', e => {
      const key = e.target.closest('.typing-key'); if (!key || e.button) return;
      const {code} = key.dataset, id = e.pointerId; lastPointer = win.performance.now();
      keyboard.screenDown(code, id);
      if (code === 'Backspace') { const again = () => { keyboard.screenDown(code, id, true); hold = win.setTimeout(again, 90); }; endHold(); hold = win.setTimeout(again, 450); }
      const up = event => { if (event.pointerId !== id) return; endHold(); keyboard.screenUp(code, id); win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up); };
      on(win, 'pointerup', up); on(win, 'pointercancel', up);
    });
    for (const area of [board, choices]) on(area, 'contextmenu', e => e.preventDefault());
    for (const area of [board, choices]) on(area, 'click', e => {
      const choice = e.target.closest('[data-choice]');
      if (choice) keyboard.choose(Number(choice.dataset.choice));
      else if (e.target.closest('#typing-prev')) keyboard.turnPage(-1);
      else if (e.target.closest('#typing-more')) keyboard.turnPage(1);
      else {
        // VoiceOver, Switch Control and similar send a click without a pointer press.
        const key = e.target.closest('.typing-key');
        if (key && e.detail === 0 && win.performance.now() - lastPointer > 700) { keyboard.screenDown(key.dataset.code, 'click'); keyboard.screenUp(key.dataset.code, 'click'); }
      }
      if (doc.activeElement === doc.body || area.contains(doc.activeElement)) field.focus({preventScroll: true});
    });
    on(prompt, 'click', e => {
      const cell = e.target.closest('[data-slot]');
      if (!cell || keyboard.state().buffer) return;
      const box = cell.getBoundingClientRect();
      keyboard.moveCaret(Number(cell.dataset.slot) + (e.clientX > box.left + box.width / 2 ? 1 : 0));
    });
  }

  if (diagnostics) wireDiagnostics();

  load();
  return () => { stop.abort(); doc.documentElement.classList.remove('typing-active'); };
}
