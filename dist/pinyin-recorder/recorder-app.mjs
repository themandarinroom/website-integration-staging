// Entry point of /pinyin-recorder.html (Pinyin Management).
// Teacher sign-in reuses the website's existing Google sign-in and authorised-teacher check (admin-session.mjs);
// there is no new authentication system or role. Phase D2: recordings are saved as private CLOUD drafts of the signed-in
// teacher (cloud-draft-store.mjs). Phase C local drafts in this browser are left untouched and are not migrated.
import {PINYIN_RECORDER_AVAILABLE} from './availability.mjs';

const root = document.querySelector('#pinyin-recorder');

function teacherGate() {
  let services = null, listener = () => {};
  const gate = {get services() { return services; }};
  return Object.assign(gate, {
    async start(onState) {
      listener = onState;
      onState({phase: 'checking'});
      try {
        const [{getFirebaseServices}, {assertAuthorisedTeacher}] = await Promise.all([import('../unit-viewer/firebase.js'), import('../admin-session.mjs')]);
        services = await getFirebaseServices();
        await services.authSdk.setPersistence(services.auth, services.authSdk.browserLocalPersistence);
        let generation = 0;
        services.authSdk.onAuthStateChanged(services.auth, async user => {
          const request = ++generation;
          if (!user) { onState({phase: 'signed-out'}); return; }
          onState({phase: 'checking'});
          try {
            await assertAuthorisedTeacher(services);
            if (request === generation) onState({phase: 'authorised', name: user.email || user.displayName, uid: user.uid});
          } catch (error) { if (request === generation) onState({phase: 'denied', message: error.message}); }
        }, error => onState({phase: 'error', message: error.message}));
      } catch (error) { onState({phase: 'error', message: `Sign-in unavailable: ${error.message}`}); }
    },
    async signIn() {
      try { await services.authSdk.signInWithPopup(services.auth, new services.authSdk.GoogleAuthProvider()); }
      catch (error) { listener({phase: 'error', message: error.message}); }
    },
    async signOut() { try { await services?.authSdk.signOut(services.auth); } catch { /* the state listener reports */ } }
  });
}

if (!PINYIN_RECORDER_AVAILABLE) {
  root.insertAdjacentHTML('beforeend', '<p class="empty-state">Pinyin recording is not available on this site yet.</p>');
} else {
  const [{mountRecorder}, {createBrowserRecorder}, {createCloudDraftStore}, {createPreviewPlayer}] = await Promise.all([
    import('./recorder-ui.mjs'), import('./browser-recorder.mjs'), import('./cloud-draft-store.mjs'), import('./recorder-session.mjs')]);
  const gate = teacherGate();
  mountRecorder(root, {
    gate,
    recorderFactory: callbacks => createBrowserRecorder(callbacks),
    storeFor: async uid => {
      // Fail an offline save within seconds instead of the SDK defaults (minutes); the take stays for a retry.
      gate.services.storage.maxUploadRetryTime = 30_000;
      gate.services.storage.maxOperationRetryTime = 20_000;
      return createCloudDraftStore({services: gate.services, uid});
    },
    player: createPreviewPlayer()
  });
}
