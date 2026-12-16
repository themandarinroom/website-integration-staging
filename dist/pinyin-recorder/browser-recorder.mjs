// Browser microphone recorder for Pinyin Management.
// Adapted from the Vocabulary Library's LocalRecorder (js/recorder.js, itself adapted from Speaking v0.6.2); the original
// file is unchanged. FORMAT (owner decision, 4 Dec 2026): Pinyin recordings are WebM/Opus only. There is no MP4 or
// browser-default fallback: a browser that cannot record WebM/Opus gets a clear "use Chrome" message and is never asked
// for the microphone, and every take's actual bytes are checked (WebM/EBML container + Opus codec) before it is kept.
// Additions: explicit error codes, duration measurement, a maximum length with auto-stop, interruption handling,
// cancel(), and guaranteed release of microphone tracks. The microphone is requested only inside start(),
// which the page calls from an explicit Record press after teacher verification. Nothing here runs on import.

export const MIN_TAKE_MS = 300;
export const MAX_TAKE_MS = 10_000;
export const MAX_TAKE_BYTES = 1024 * 1024;

export const REQUIRED_MIME_TYPE = 'audio/webm;codecs=opus';

// The required type when the browser can record it, otherwise '' (no fallback).
export function chooseMimeType(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return '';
  try { return isTypeSupported(REQUIRED_MIME_TYPE) ? REQUIRED_MIME_TYPE : ''; } catch { return ''; }
}

// Inspect the first bytes of a recording: WebM = EBML magic 1A 45 DF A3 with DocType "webm"; Opus = Matroska CodecID
// "A_OPUS" or the "OpusHead" codec header. Returns {container, codec} ('unknown' when not found).
export function inspectAudioFormat(bytes) {
  const head = bytes instanceof Uint8Array ? bytes.subarray(0, 4096) : new Uint8Array(0);
  const ascii = String.fromCharCode(...head);
  const ebml = head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
  return {
    container: ebml && ascii.slice(0, 64).includes('webm') ? 'webm' : 'unknown',
    codec: ascii.includes('A_OPUS') || ascii.includes('OpusHead') ? 'opus' : 'unknown'
  };
}
export async function inspectBlob(blob) {
  try { return inspectAudioFormat(new Uint8Array(await blob.slice(0, 4096).arrayBuffer())); }
  catch { return {container: 'unknown', codec: 'unknown'}; }
}

// File extension for a future export/backup. The stored object keeps its real content type; never rename WebM to .mp3.
export function audioExtension(mimeType) {
  const base = String(mimeType || '').split(';')[0].trim().toLowerCase();
  return {'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav'}[base] || 'bin';
}

export function recorderError(code, cause) {
  const messages = {
    unsupported: 'Recording is not supported in this browser.',
    'format-unsupported': 'Pinyin recordings must be WebM/Opus, which this browser cannot record. Please record in Google Chrome.',
    'wrong-format': 'This recording is not WebM/Opus audio, so it was not kept. Please record in Google Chrome.',
    'permission-denied': 'Microphone access was not allowed. Allow the microphone for this site, then press Record again.',
    'blocked-by-policy': 'This page is not allowed to use the microphone on this site.',
    'no-microphone': 'No microphone was found. Connect a microphone, then press Record again.',
    'microphone-busy': 'The microphone could not be started. It may be in use by another app.',
    'start-failed': 'Recording could not start. Press Record to try again.',
    'stop-failed': 'Recording could not be finished. Press Record to try again.',
    interrupted: 'Recording was interrupted.',
    empty: 'Nothing was recorded. Press Record to try again.',
    'too-short': 'The recording is too short. Press Record to try again.',
    'too-long': 'The recording is too long.',
    'too-large': 'The recording is too large.'
  };
  return Object.assign(new Error(messages[code] || messages['start-failed']), {code, cause});
}

export function mapGetUserMediaError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return /policy/i.test(error?.message || '') ? 'blocked-by-policy' : 'permission-denied';
  if (name === 'SecurityError') return 'blocked-by-policy';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'no-microphone';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'microphone-busy';
  return 'start-failed';
}

export function validateTake({size, durationMs, container, codec}, {minMs = MIN_TAKE_MS, maxMs = MAX_TAKE_MS, maxBytes = MAX_TAKE_BYTES} = {}) {
  if (!size) return 'empty';
  if (container !== 'webm' || codec !== 'opus') return 'wrong-format';
  if (durationMs < minMs) return 'too-short';
  if (durationMs > maxMs + 1500) return 'too-long';
  if (size > maxBytes) return 'too-large';
  return null;
}

export function createBrowserRecorder({
  mediaDevices = globalThis.navigator?.mediaDevices,
  MediaRecorderImpl = globalThis.MediaRecorder,
  now = () => globalThis.performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id),
  maxMs = MAX_TAKE_MS,
  onAutoStop = () => {}, onInterrupted = () => {}
} = {}) {
  let stream = null, recorder = null, chunks = [], startedAt = 0, timer = null, stopping = null, state = 'inactive';

  const supported = () => Boolean(mediaDevices?.getUserMedia && MediaRecorderImpl);
  function release() {
    if (timer !== null) { clearTimer(timer); timer = null; }
    stream?.getTracks().forEach(track => { try { track.stop(); } catch { /* already stopped */ } });
    stream = null;
  }

  async function start() {
    if (state !== 'inactive') throw recorderError('start-failed');
    if (!supported()) throw recorderError('unsupported');
    const mimeType = chooseMimeType(MediaRecorderImpl.isTypeSupported?.bind(MediaRecorderImpl));
    if (!mimeType) throw recorderError('format-unsupported');   // before any microphone request
    state = 'starting';
    try {
      stream = await mediaDevices.getUserMedia({audio: true});
    } catch (error) {
      state = 'inactive'; release();
      throw recorderError(mapGetUserMediaError(error), error);
    }
    try {
      recorder = new MediaRecorderImpl(stream, {mimeType});
      chunks = [];
      recorder.addEventListener('dataavailable', event => { if (event.data?.size) chunks.push(event.data); });
      // A track that ends by itself (microphone unplugged, permission revoked, OS interruption) ends the take.
      stream.getTracks().forEach(track => track.addEventListener('ended', () => { if (state === 'recording') onInterrupted(); }));
      recorder.start();
      startedAt = now();
      state = 'recording';
      timer = setTimer(() => { if (state === 'recording') onAutoStop(); }, maxMs);
    } catch (error) {
      state = 'inactive'; recorder = null; release();
      throw recorderError('start-failed', error);
    }
  }

  // Resolves {blob, mimeType, durationMs, size, container, codec}. Microphone tracks are released whether it succeeds or fails.
  function stop() {
    if (stopping) return stopping;
    if (state !== 'recording' || !recorder) return Promise.reject(recorderError('stop-failed'));
    state = 'stopping';
    const durationMs = Math.max(0, Math.round(now() - startedAt));
    stopping = new Promise((resolve, reject) => {
      const finish = () => {
        const mimeType = recorder.mimeType || chunks[0]?.type || '';
        const blob = new Blob(chunks, mimeType ? {type: mimeType} : {});
        recorder = null; chunks = []; state = 'inactive'; stopping = null; release();
        inspectBlob(blob).then(format => resolve({blob, mimeType: blob.type || mimeType, durationMs, size: blob.size, ...format}));
      };
      recorder.addEventListener('stop', finish, {once: true});
      recorder.addEventListener('error', event => { recorder = null; chunks = []; state = 'inactive'; stopping = null; release(); reject(recorderError('stop-failed', event?.error)); }, {once: true});
      try { recorder.stop(); } catch (error) { recorder = null; chunks = []; state = 'inactive'; stopping = null; release(); reject(recorderError('stop-failed', error)); }
    });
    return stopping;
  }

  // Abandon a take (page hidden or closed, sign-out). Always releases the microphone.
  function cancel() {
    try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch { /* ignore */ }
    recorder = null; chunks = []; stopping = null; state = 'inactive'; release();
  }

  return {
    start, stop, cancel, supported,
    get state() { return state; },
    get hasLiveTracks() { return Boolean(stream?.getTracks().some(track => track.readyState === 'live')); }
  };
}
