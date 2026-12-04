// LOCAL REVIEW HARNESS for /pinyin-recorder.html (not in dist/, never deployed).
// Uses the real UI, browser recorder, IndexedDB draft store and preview player. Only the teacher sign-in is
// simulated (two review teachers, A and B), because Google sign-in is not available in automated or agent browsers.
// Each simulated teacher gets its own review database (…-review--<hash>), exactly as real accounts do on the page.
import {mountRecorder} from '../dist/pinyin-recorder/recorder-ui.mjs';
import {createBrowserRecorder} from '../dist/pinyin-recorder/browser-recorder.mjs';
import {createDraftStore, indexedDbKv, localDbNameFor, LOCAL_DB_NAME} from '../dist/pinyin-recorder/draft-store.mjs';
import {createPreviewPlayer} from '../dist/pinyin-recorder/recorder-session.mjs';

const failToggle = document.querySelector('#review-fail-save');
const TEACHERS = {a: {uid: 'review-teacher-a', name: 'review teacher A (simulated)'}, b: {uid: 'review-teacher-b', name: 'review teacher B (simulated)'}};
let emit = () => {}, current = TEACHERS.a;
const signInAs = teacher => { current = teacher; emit({phase: 'checking'}); setTimeout(() => emit({phase: 'authorised', name: teacher.name, uid: teacher.uid}), 100); };
const gate = {
  start(onState) { emit = onState; signInAs(TEACHERS.a); },
  signIn() { signInAs(current); },
  signOut() { emit({phase: 'signed-out'}); }
};
document.querySelector('#review-sign-out').addEventListener('click', () => gate.signOut());
document.querySelector('#review-teacher-a').addEventListener('click', () => signInAs(TEACHERS.a));
document.querySelector('#review-teacher-b').addEventListener('click', () => signInAs(TEACHERS.b));

async function storeFor(uid) {
  const kv = indexedDbKv(globalThis.indexedDB, await localDbNameFor(uid, {prefix: `${LOCAL_DB_NAME}-review`}));
  const failing = {...kv, put: record => failToggle.checked ? Promise.reject(Object.assign(new Error('Simulated save failure.'), {code: 'save-failed'})) : kv.put(record)};
  return createDraftStore(failing, {kind: 'local'});
}

const app = mountRecorder(document.querySelector('#pinyin-recorder'), {
  gate, storeFor,
  recorderFactory: callbacks => createBrowserRecorder(callbacks),
  player: createPreviewPlayer()
});
globalThis.__pinyinReview = app;   // for automated browser checks only
