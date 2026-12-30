// The clock of an exercise and its shortest times. Times stay in this browser: no names, nothing is sent anywhere.
// This is the only file of the tool that may store anything (guarded by tests/typing-engine.test.mjs).
const STORE = 'tmr-typing-times-v1';

/** 00:42 for the running clock, 00:42.6 for results. Always cut, never rounded up, so both agree. */
export function formatTime(ms, tenths = false) {
  const t = Math.max(0, Math.floor(ms / 100)), two = n => String(n).padStart(2, '0');
  return `${two(Math.floor(t / 600))}:${two(Math.floor(t / 10) % 60)}${tenths ? `.${t % 10}` : ''}`;
}

/** Runs from the first start() to stop(); more calls change nothing until reset(). */
export function createTimer(now) {
  let from = null, to = null;
  return {
    start() { from ??= now(); },
    stop() { if (from !== null) to ??= now(); return this.elapsed(); },
    reset() { from = to = null; },
    elapsed: () => from === null ? 0 : (to ?? now()) - from
  };
}

const dayOf = date => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`; // the local day
const valid = n => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Adds one finished time and returns the shortest of today and of all time, this one included.
 *  `record` = shorter than every earlier time. `saved` is false when the browser does not allow storage. */
export function saveTime(win, key, ms, date = new Date()) {
  let all = {}, saved = true;
  try { const read = JSON.parse(win.localStorage.getItem(STORE)); if (read && typeof read === 'object' && !Array.isArray(read)) all = read; } catch { /* unreadable: start again */ }
  const old = all[key] || {}, day = dayOf(date), before = valid(old.best) ? old.best : null;
  const today = old.day === day && valid(old.today) ? Math.min(old.today, ms) : ms;
  const best = before === null ? ms : Math.min(before, ms);
  all[key] = {best, day, today};
  try { win.localStorage.setItem(STORE, JSON.stringify(all)); } catch { saved = false; }
  return {today, best, record: before !== null && ms < before, saved};
}
