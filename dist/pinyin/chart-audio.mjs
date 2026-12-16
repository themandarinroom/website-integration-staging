// Student Pinyin audio (Phase E): one coordinated player for the Initials chart.
// - Playback only ever starts from a student's tap; nothing plays on load, after an error or after the network returns.
// - One audio element for the whole chart: a new tap stops the previous sound, so sounds never overlap.
// - Each tap gets a request number; a late answer for an older tap is ignored, so a stale sound never plays.
// - Audio is fetched on demand only (preload none). Published audio URLs are immutable per version and served with
//   long-lived cache headers, so a replay uses the browser cache; a new published version has a new URL.
// - A missing or broken recording is reported; another recording is never played in its place.
import {INITIALS, RECORDING_SLOTS} from './initials-content.mjs';
import {loadPublishedManifest} from './published-manifest.mjs';

export const LOAD_TIMEOUT_MS = 15_000;
export const HINT = 'Tap a letter or a word to listen.';
export const MESSAGES = Object.freeze({
  noChart: 'Audio isn’t available yet.',
  offline: 'Audio couldn’t load. Check the internet, then tap again.',
  missing: 'This sound isn’t available yet.',
  failed: 'This sound couldn’t play. Tap to try again.',
  unsupported: 'This device can’t play the recording.',
  blocked: 'Tap again to listen.'
});

const SLOT_IDS = new Set(RECORDING_SLOTS.map(slot => slot.id));

// Spoken and visible names: the slot ID decides the audio; these labels are for people only.
export const SLOT_LABELS = Object.freeze(Object.fromEntries(INITIALS.flatMap(entry => [
  [entry.slots.initial, `Initial ${entry.initial}`],
  [entry.slots.example, `Example word ${entry.hanzi} ${entry.pinyin}`]
])));

export function createChartPlayer({loadManifest = loadPublishedManifest, createAudio = () => new Audio(), onChange = () => {},
  isOnline = () => globalThis.navigator?.onLine !== false, setTimer = setTimeout, clearTimer = clearTimeout, timeoutMs = LOAD_TIMEOUT_MS} = {}) {
  let audio = null, manifest = null, request = 0, current = null, timer = null, released = false;

  const emit = (state, slot = current?.slot ?? null, message = '') => onChange({state, slot, message});
  const stopTimer = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
  const isCurrent = id => !released && current && current.id === id;

  function fail(id, message) {
    if (!isCurrent(id)) return;
    const slot = current.slot;
    stopTimer(); silence(); current = null;
    emit('error', slot, message);
  }
  function silence() {
    if (!audio) return;
    audio.pause();
    if (audio.getAttribute('src') !== null) { audio.removeAttribute('src'); audio.load(); }
  }
  function element() {
    if (audio) return audio;
    audio = createAudio();
    audio.preload = 'none';
    audio.addEventListener('playing', () => { if (current && audio.src === current.url) { stopTimer(); current.state = 'playing'; emit('playing'); } });
    audio.addEventListener('ended', () => { if (current && audio.src === current.url) { stopTimer(); current = null; emit('idle', null); } });
    audio.addEventListener('error', () => {
      if (!current || audio.src !== current.url) return;
      const code = audio.error?.code;
      fail(current.id, !isOnline() || code === 2 ? MESSAGES.offline : code === 3 || (code === 4 && !canPlayWebm()) ? MESSAGES.unsupported : MESSAGES.failed);
    });
    return audio;
  }
  function canPlayWebm() {
    try { return element().canPlayType('audio/webm; codecs="opus"') !== ''; } catch { return true; }
  }
  function start(id, entry) {
    if (!isCurrent(id)) return;
    const el = element();
    current.url = entry.url;
    el.pause();
    el.src = entry.url;              // the same element is reused; the previous source is replaced, never mixed
    stopTimer();
    timer = setTimer(() => fail(id, isOnline() ? MESSAGES.failed : MESSAGES.offline), timeoutMs);
    let attempt;
    try { attempt = el.play(); } catch (error) { attempt = Promise.reject(error); }
    Promise.resolve(attempt).catch(error => {
      if (!isCurrent(id) || el.src !== entry.url) return;   // superseded by a newer tap or stopped: not an error
      const name = error?.name;
      fail(id, name === 'NotAllowedError' ? MESSAGES.blocked : name === 'NotSupportedError' ? (isOnline() ? MESSAGES.unsupported : MESSAGES.offline) : name === 'AbortError' ? MESSAGES.failed : (isOnline() ? MESSAGES.failed : MESSAGES.offline));
    });
  }
  function choose(id, result) {
    if (!isCurrent(id)) return;
    if (!result.ok) { fail(id, result.reason === 'unavailable' ? MESSAGES.offline : MESSAGES.noChart); return; }
    const entry = result.slots.get(current.slot);
    if (!entry) { fail(id, MESSAGES.missing); return; }
    start(id, entry);
  }

  return {
    // Prepare the published chart without downloading any audio. Never plays anything.
    async prepare() {
      const result = await loadManifest();
      if (!released && result.ok) manifest = result;
      return result;
    },
    play(slot) {
      if (released || !SLOT_IDS.has(slot)) return;
      const id = ++request;
      stopTimer(); silence();
      current = {id, slot, state: 'loading', url: null};
      emit('loading');
      // A prepared manifest starts the sound inside the tap itself (needed by iPad Safari); otherwise read it first.
      if (manifest) { choose(id, manifest); return; }
      loadManifest().then(result => { if (!released && result.ok) manifest = result; choose(id, result); }, () => choose(id, {ok: false, reason: 'unavailable'}));
    },
    stop() {
      request++; stopTimer(); silence();
      const had = current; current = null;
      if (had) emit('idle', null);
    },
    release() {
      this.stop(); released = true; audio = null; manifest = null;
    },
    get state() { return current ? {slot: current.slot, state: current.state} : {slot: null, state: 'idle'}; },
    get manifestRevision() { return manifest?.revision ?? null; }
  };
}

// Connects the rendered chart (buttons with data-slot) to one player. Returns a release function for the router.
export function wireChartAudio(root, {announce = () => {}, playerOptions = {}, doc = globalThis.document, win = globalThis.window} = {}) {
  const chart = root.querySelector('#pinyin-chart');
  const hint = root.querySelector('#pinyin-audio-hint');
  if (!chart) return () => {};
  const targets = [...chart.querySelectorAll('button[data-slot]')].filter(button => SLOT_IDS.has(button.dataset.slot));
  const bySlot = new Map(targets.map(button => [button.dataset.slot, button]));
  let marked = null;
  const showHint = (text, error = false) => { if (!hint) return; hint.textContent = text; hint.classList.toggle('is-error', error); };
  const player = createChartPlayer({...playerOptions, onChange({state, slot, message}) {
    if (marked) { marked.removeAttribute('data-audio'); marked.removeAttribute('aria-busy'); marked = null; }
    const button = slot ? bySlot.get(slot) : null;
    if (button && (state === 'loading' || state === 'playing')) {
      button.dataset.audio = state; marked = button;
      if (state === 'loading') button.setAttribute('aria-busy', 'true');
    }
    if (state === 'error') { showHint(message, true); announce(message); }
    else if (state === 'loading') { showHint(HINT); announce(`Loading ${SLOT_LABELS[slot]}`); }
    else if (state === 'playing') announce(`Playing ${SLOT_LABELS[slot]}`);
  }});
  const onClick = event => { const button = event.target.closest?.('button[data-slot]'); if (button && bySlot.has(button.dataset.slot)) player.play(button.dataset.slot); };
  const onHide = () => player.stop();
  const onVisibility = () => { if (doc?.visibilityState === 'hidden') player.stop(); };
  chart.addEventListener('click', onClick);
  win?.addEventListener?.('pagehide', onHide);
  doc?.addEventListener?.('visibilitychange', onVisibility);
  player.prepare().then(result => { if (!result.ok && result.reason !== 'unavailable' && !player.state.slot) showHint(MESSAGES.noChart); });
  return () => {
    chart.removeEventListener('click', onClick);
    win?.removeEventListener?.('pagehide', onHide);
    doc?.removeEventListener?.('visibilitychange', onVisibility);
    player.release();
    if (marked) { marked.removeAttribute('data-audio'); marked.removeAttribute('aria-busy'); }
  };
}
