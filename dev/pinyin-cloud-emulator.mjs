// LOCAL EMULATOR REVIEW of Phase D2 cloud drafts and Phase D3 Review & Publish (not in dist/, never deployed).
// D3: also connects the local Functions emulator (publishPinyinChart, restorePinyinPublication), when it is running
// (config docs/proposals/pinyin-phase-d/firebase.d3-emulator.json).
// Real Firebase Web SDK 12.16.0 + the real recorder UI + cloud-draft-store.mjs, against the local Auth/Firestore/Storage
// emulators of the demo-pinyin project, which run the PROPOSED rules (docs/proposals/pinyin-phase-d/).
// Start: firebase emulators:exec / emulators:start --only auth,firestore,storage --project demo-pinyin \
//          --config docs/proposals/pinyin-phase-d/firebase.emulator.json   (plus `node dev/serve.mjs 8852`)
import {mountRecorder} from '../dist/pinyin-recorder/recorder-ui.mjs';
import {createBrowserRecorder} from '../dist/pinyin-recorder/browser-recorder.mjs';
import {createCloudDraftStore} from '../dist/pinyin-recorder/cloud-draft-store.mjs';
import {createPreviewPlayer} from '../dist/pinyin-recorder/recorder-session.mjs';

const V = '12.16.0';
const [appSdk, authSdk, firestoreSdk, storageSdk, functionsSdk] = await Promise.all(['app', 'auth', 'firestore', 'storage', 'functions'].map(m => import(`https://www.gstatic.com/firebasejs/${V}/firebase-${m}.js`)));
const app = appSdk.initializeApp({apiKey: 'demo-key', authDomain: 'demo-pinyin.firebaseapp.com', projectId: 'demo-pinyin', storageBucket: 'demo-pinyin.appspot.com'});
const auth = authSdk.getAuth(app), db = firestoreSdk.getFirestore(app), storage = storageSdk.getStorage(app);
authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
firestoreSdk.connectFirestoreEmulator(db, '127.0.0.1', 8095);
storageSdk.connectStorageEmulator(storage, '127.0.0.1', 9195);
const functions = functionsSdk.getFunctions(app, 'australia-southeast1');
functionsSdk.connectFunctionsEmulator(functions, '127.0.0.1', 5001);
storage.maxUploadRetryTime = 4000;   // fail fast in tests (default is minutes)
const services = {app, auth, db, storage, authSdk, firestoreSdk, storageSdk, functions, functionsSdk};

const TEACHERS = {a: {sub: 'teacher-a', email: 'teacher-a@example.test'}, b: {sub: 'teacher-b', email: 'teacher-b@example.test'}};
const signInAs = t => authSdk.signInWithCredential(auth, authSdk.GoogleAuthProvider.credential(JSON.stringify({...t, email_verified: true})));
let emit = () => {};
const gate = {
  start(onState) {
    emit = onState; onState({phase: 'checking'});
    authSdk.onAuthStateChanged(auth, async user => {
      if (!user) { onState({phase: 'signed-out'}); return; }
      onState({phase: 'checking'});
      try {
        const snap = await firestoreSdk.getDoc(firestoreSdk.doc(db, 'authorizedTeachers', user.uid));
        if (snap.exists() && snap.data().active === true) onState({phase: 'authorised', name: user.email, uid: user.uid});
        else onState({phase: 'denied', message: 'This account is not authorised.'});
      } catch (error) { onState({phase: 'denied', message: error.message}); }
    });
  },
  signIn: () => signInAs(TEACHERS.a),
  signOut: () => authSdk.signOut(auth)
};
document.querySelector('#emu-teacher-a').addEventListener('click', () => signInAs(TEACHERS.a));
document.querySelector('#emu-teacher-b').addEventListener('click', () => signInAs(TEACHERS.b));
document.querySelector('#emu-sign-out').addEventListener('click', () => authSdk.signOut(auth));

const ui = mountRecorder(document.querySelector('#pinyin-recorder'), {
  gate,
  recorderFactory: callbacks => createBrowserRecorder(callbacks),
  storeFor: async uid => createCloudDraftStore({services, uid}),
  player: createPreviewPlayer()
});
globalThis.__pinyinCloud = {ui, services, signInAs, TEACHERS};   // for automated checks only
