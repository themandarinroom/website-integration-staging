// LOCAL REVIEW HARNESS for /pinyin-recorder.html (not in dist/, never deployed).
// Uses the real UI, browser recorder, IndexedDB draft store and preview player. Only the teacher sign-in is
// simulated, because Google sign-in is not available in automated or agent browsers. Local drafts made here use a
// separate IndexedDB database (…-review), so they never mix with drafts made on the real page.
import {mountRecorder} from '../dist/pinyin-recorder/recorder-ui.mjs';
import {createBrowserRecorder} from '../dist/pinyin-recorder/browser-recorder.mjs';
import {createDraftStore, indexedDbKv, LOCAL_DB_NAME} from '../dist/pinyin-recorder/draft-store.mjs';
import {createPreviewPlayer} from '../dist/pinyin-recorder/recorder-session.mjs';

const failToggle = document.querySelector('#review-fail-save');
const kv = indexedDbKv(globalThis.indexedDB, `${LOCAL_DB_NAME}-review`);
const failingKv = {...kv, put: record => failToggle.checked ? Promise.reject(Object.assign(new Error('Simulated save failure.'), {code: 'save-failed'})) : kv.put(record)};

let emit = () => {};
const gate = {
  start(onState) { emit = onState; onState({phase: 'checking'}); setTimeout(() => onState({phase: 'authorised', name: 'review teacher (simulated)'}), 150); },
  signIn() { emit({phase: 'authorised', name: 'review teacher (simulated)'}); },
  signOut() { emit({phase: 'signed-out'}); }
};
document.querySelector('#review-sign-out').addEventListener('click', () => gate.signOut());

const app = mountRecorder(document.querySelector('#pinyin-recorder'), {
  gate,
  recorderFactory: callbacks => createBrowserRecorder(callbacks),
  store: createDraftStore(failingKv, {kind: 'local'}),
  player: createPreviewPlayer()
});
globalThis.__pinyinReview = app;   // for automated browser checks only
