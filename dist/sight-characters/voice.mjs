// AI Voice for the Hanzi pages: says one character in Mandarin, inside the tap that asked for it.
// Same rules as the Vocabulary Library's js/audio.js (this site loads no code from another site):
//  - always name a standard Mandarin voice: on the school iPad 7, asking only for "zh-CN" plays silence;
//  - in Chrome on a Mac never cancel speech that has not started: that silences the whole browser until it restarts.
//    There, waiting speech is stopped as soon as it starts. Safari and iPad speak at once, inside the tap.
// There is one speaker, so a new character always replaces the one being said: sounds never overlap.
const NOVELTY = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
export function chooseMandarinVoice(voices) {
  const standard = (Array.isArray(voices) ? voices : []).filter(v => /^(zh|cmn)[-_](cn|hans)/i.test(v?.lang || '') && !NOVELTY.test(v?.name || '') && !/eloquence|novelty/i.test(v?.voiceURI || ''));
  return standard.find(v => /ting-?ting/i.test(v.name || '')) || standard.find(v => v.localService) || standard[0] || null;
}
export const START_LIMIT_MS = 4000; // speech that never starts: stop waiting for it
const SILENT_MS = 150;              // speech that "finishes" sooner than this was not heard
const canSpeak = () => 'speechSynthesis' in globalThis && 'SpeechSynthesisUtterance' in globalThis;
const gated = () => /Macintosh.*Chrome\//.test(globalThis.navigator?.userAgent || '');
const voices = () => { try { return globalThis.speechSynthesis.getVoices() || []; } catch { return []; } };
let live = null, waiting = null;
// Tell a request how it finished, once only.
const finish = (record, result) => { const tell = record?.done; if (record) record.done = null; tell?.(result); };

function release(record, stop) {
  if (live !== record) return;
  clearTimeout(record.timer); live = null;
  if (stop) globalThis.speechSynthesis.cancel();
  const next = waiting; waiting = null; next?.say();
}
/** Stop our own speech. The request being said, and one still waiting for its turn, are told they have ended. */
export function stopSpeaking() {
  const skipped = waiting; waiting = null; finish(skipped, 'stopped');
  const record = live; if (!record) return;
  finish(record, 'stopped');
  if (!gated() || record.started) { live = null; globalThis.speechSynthesis.cancel(); }
  else if (!record.dropped) { record.dropped = true; record.timer = setTimeout(() => release(record, true), START_LIMIT_MS); }
}
/** Say a character. done('ended' | 'stopped' | 'failed') is called exactly once. */
export function sayHanzi(text, done = () => {}) {
  if (!canSpeak()) { done('failed'); return; }
  stopSpeaking();
  const voice = chooseMandarinVoice(voices()), utterance = new globalThis.SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang || 'zh-CN'; if (voice) utterance.voice = voice; utterance.rate = .82;
  const record = {utterance, done, started: 0, dropped: false, timer: null}; // also keeps the utterance alive
  const settle = result => { const tell = record.done; record.done = null; release(record, false); tell?.(result); };
  utterance.onstart = () => { record.started = performance.now(); if (record.dropped) release(record, true); };
  utterance.onend = () => settle(record.started && performance.now() - record.started < SILENT_MS ? 'failed' : 'ended');
  utterance.onerror = () => settle('failed');
  record.say = () => { live = record; globalThis.speechSynthesis.speak(utterance); };
  if (live) waiting = record; else record.say();
}
if (canSpeak()) voices(); // Safari fills the list in about a second; ask early
