// Batch recording session for Pinyin Management: state and rules, no DOM.
// Default workflow: Record → Stop → Preview → Save & Next. Dependencies are injected so the same session runs in
// the page (browser recorder + IndexedDB store + audio player) and in tests (fakes).
import {filterTasks, progress, adjacentId, nextMissingId} from './recording-tasks.mjs';
import {validateTake, recorderError} from './browser-recorder.mjs';

export const PHASES = Object.freeze(['idle', 'requesting', 'recording', 'stopping', 'saving']);

export function createRecorderSession({tasks, store, recorder, player, onChange = () => {}, validate = validateTake}) {
  const state = {
    filter: 'all', currentId: tasks[0]?.id ?? null, drafts: new Map(), loaded: false,
    phase: 'idle', take: null, message: null, pending: null, playing: false, saveFailed: false, published: null
  };
  const where = store.kind === 'cloud' ? 'to your cloud drafts' : 'locally';
  const emit = () => onChange(view());
  const hasDraft = id => state.drafts.has(id);
  const list = () => filterTasks(tasks, state.filter, hasDraft);
  const current = () => tasks.find(task => task.id === state.currentId) ?? null;
  const say = (kind, text) => { state.message = text ? {kind, text} : null; };

  function view() {
    const visible = list();
    const task = current();
    const draft = task ? state.drafts.get(task.id) ?? null : null;
    const publishedEntry = task && state.published?.recordings ? state.published.recordings[task.id] ?? null : null;
    const busy = state.phase !== 'idle';
    return {
      filter: state.filter, phase: state.phase, loaded: state.loaded, message: state.message, playing: state.playing,
      pending: state.pending, saveFailed: state.saveFailed, storeKind: store.kind,
      published: state.published ? {revision: state.published.revision, entry: publishedEntry, differs: Boolean(draft && publishedEntry && draft.versionId !== publishedEntry.versionId)} : null,
      publishedSlots: new Set(Object.keys(state.published?.recordings || {})),
      publishedManifest: state.published,
      task, draft, take: state.take ? {durationMs: state.take.durationMs, size: state.take.size, mimeType: state.take.mimeType} : null,
      list: visible, listIndex: task ? visible.findIndex(item => item.id === task.id) : -1,
      progress: progress(tasks, hasDraft), drafts: state.drafts,
      can: {
        record: Boolean(task) && !busy,
        stop: state.phase === 'recording',
        preview: Boolean(task) && !busy && Boolean(state.take || draft),
        save: Boolean(state.take) && !busy,
        previous: !busy && adjacentId(visible, state.currentId, -1) !== null,
        next: !busy && adjacentId(visible, state.currentId, 1) !== null,
        skip: !busy && nextMissingId(tasks, state.currentId, hasDraft) !== null,
        deleteDraft: Boolean(draft) && !busy && !state.take
      }
    };
  }

  // Unsaved takes are protected: the first attempt to replace or leave one only warns; repeating the same action
  // within the warning confirms it. No modal dialogs for routine actions.
  function guard(action, target = null) {
    if (!state.take) { state.pending = null; return true; }
    if (state.pending && state.pending.action === action && state.pending.target === target) { state.pending = null; return true; }
    state.pending = {action, target};
    say('warning', action === 'record'
      ? 'This slot has an unsaved recording. Save it, or press Record again to replace it.'
      : 'This slot has an unsaved recording. Save it, or press the same button again to discard it.');
    return false;
  }
  function discardTake() { state.take = null; state.saveFailed = false; }
  function stopPreview() { player.stop(); state.playing = false; }

  function goTo(id, action) {
    if (state.phase !== 'idle' || !id) return false;
    if (!guard(action, id)) { emit(); return false; }
    stopPreview();                                  // never carry playback (or autoplay) into the next slot
    if (state.take) discardTake();
    state.currentId = id; say(null); emit();
    return true;
  }

  return {
    view,
    async load() {
      try {
        const drafts = await store.listDrafts(tasks[0]?.chartId);
        state.drafts = new Map(drafts.map(meta => [meta.slotId, meta]));
        state.published = store.loadPublished ? await store.loadPublished(tasks[0]?.chartId) : null;
        state.loaded = true; say(null);
      } catch (error) {
        state.loaded = true;
        say('error', store.kind === 'cloud' ? 'Your cloud drafts could not be loaded. Check the connection and reload the page.' : 'Local drafts could not be loaded. New recordings can still be made, but saving may fail.');
      }
      emit();
    },

    async record() {
      if (state.phase !== 'idle' || !current()) return;
      if (!guard('record', state.currentId)) { emit(); return; }
      stopPreview();
      state.phase = 'requesting'; say('info', 'Starting the microphone…'); emit();
      try {
        await recorder.start();
        discardTake();                              // the previous unsaved take is replaced only once recording really starts
        state.phase = 'recording'; say('info', 'Recording… press Stop when finished.');
      } catch (error) {
        state.phase = 'idle'; say('error', (error?.code ? error : recorderError('start-failed')).message);
      }
      emit();
    },

    async stop(reason = 'manual') {
      if (state.phase !== 'recording') return;
      state.phase = 'stopping'; emit();
      try {
        const result = await recorder.stop();
        const problem = validate(result);
        if (problem) { say('error', recorderError(problem).message); }
        else {
          state.take = {...result, slotId: state.currentId}; state.saveFailed = false;
          say(reason === 'interrupted' ? 'warning' : 'info',
            reason === 'interrupted' ? 'Recording was interrupted. The part that was recorded is kept: preview it before saving.'
            : reason === 'limit' ? 'Recording stopped at the time limit. Preview it, then Save.'
            : reason === 'hidden' ? 'Recording stopped because the page was hidden. Preview it, then Save.'
            : 'Recorded. Preview it, then Save & Next.');
        }
      } catch (error) {
        recorder.cancel?.();
        say('error', recorderError('stop-failed').message);
      }
      state.phase = 'idle'; emit();
    },

    async preview() {
      const task = current();
      if (!task || state.phase !== 'idle') return;
      stopPreview();
      try {
        const blob = state.take ? state.take.blob : await store.getDraftAudio(task.id);
        if (!blob) { say('error', 'There is no recording to preview.'); emit(); return; }
        state.playing = true; say(null); emit();
        await player.play(blob, {onEnded: () => { state.playing = false; emit(); }});
      } catch (error) {
        state.playing = false; say('error', 'The preview could not play. Check the volume, then press Preview again.'); emit();
      }
    },

    async save({advance = false} = {}) {
      const task = current();
      if (!task || !state.take || state.phase !== 'idle') return;
      stopPreview();
      const nextId = advance ? adjacentId(list(), task.id, 1) : null;
      state.phase = 'saving'; say('info', store.kind === 'cloud' ? 'Saving to your cloud drafts…' : 'Saving locally…'); emit();
      try {
        const onProgress = percent => { if (state.phase === 'saving') { say('info', `Uploading… ${percent}%`); emit(); } };
        const meta = await store.saveDraft(task.id, state.take.blob, {chartId: task.chartId, initial: task.initial, role: task.role, durationMs: state.take.durationMs, mimeType: state.take.mimeType}, {onProgress});
        state.drafts.set(task.id, meta); discardTake(); state.pending = null; state.phase = 'idle';
        if (advance && nextId) { state.currentId = nextId; say('success', `Saved ${task.prompt} ${where}. Next: ${current().prompt}.`); }
        else say('success', advance ? `Saved ${task.prompt} ${where}. That was the last slot in this list.` : `Saved ${task.prompt} ${where}.`);
      } catch (error) {
        state.phase = 'idle'; state.saveFailed = true;  // stay on this slot and keep the recording for a retry
        say('error', store.kind === 'cloud' && error?.message && /still here|not saved|too large/.test(error.message) ? error.message
          : `The recording could not be saved ${where}. It is still here: press Save to try again.`);
      }
      emit();
    },

    // Phase D3: re-read the published chart after a publication or restore (drafts are unchanged by both).
    async refreshPublished() {
      if (!store.loadPublished) return null;
      state.published = await store.loadPublished(tasks[0]?.chartId);
      emit();
      return state.published;
    },
    // From Review & Publish: open a slot in the recording workspace (shows all slots so it is visible).
    openSlot(id) {
      if (!tasks.some(task => task.id === id) || state.phase !== 'idle') return false;
      if (state.filter !== 'all') { this.setFilter('all'); if (state.filter !== 'all') return false; }
      return id === state.currentId ? true : goTo(id, 'select');
    },

    next() { return goTo(adjacentId(list(), state.currentId, 1), 'next'); },
    previous() { return goTo(adjacentId(list(), state.currentId, -1), 'previous'); },
    skip() { return goTo(nextMissingId(tasks, state.currentId, hasDraft), 'skip'); },
    select(id) { return tasks.some(task => task.id === id) && id !== state.currentId ? goTo(id, 'select') : false; },

    setFilter(filterId) {
      if (state.phase !== 'idle' || filterId === state.filter) return;
      if (!guard('filter', filterId)) { emit(); return; }
      if (state.take) discardTake();
      stopPreview();
      state.filter = filterId;
      const visible = list();
      if (!visible.some(task => task.id === state.currentId) && visible[0]) state.currentId = visible[0].id;
      say(null); emit();
    },

    async deleteDraft() {
      const task = current();
      if (!task || !state.drafts.has(task.id) || state.take || state.phase !== 'idle') return;
      if (!(state.pending?.action === 'delete' && state.pending.target === task.id)) {
        state.pending = {action: 'delete', target: task.id};
        say('warning', store.kind === 'cloud' ? 'Press Remove draft again to remove this cloud draft. Published recordings are not affected.' : 'Press Delete local draft again to remove this local recording.'); emit(); return;
      }
      state.pending = null; stopPreview();
      try { await store.deleteDraft(task.id); state.drafts.delete(task.id); say('success', store.kind === 'cloud' ? 'Cloud draft removed. Published recordings are not affected.' : 'Local draft deleted.'); }
      catch { say('error', store.kind === 'cloud' ? 'The cloud draft could not be removed.' : 'The local draft could not be deleted.'); }
      emit();
    },

    hasUnsavedWork() { return Boolean(state.take) || state.phase === 'recording' || state.phase === 'requesting' || state.phase === 'saving'; },

    // Page hidden or closed, or teacher signed out: stop recording, release the microphone, stop playback.
    async suspend(reason = 'hidden') {
      stopPreview();
      if (state.phase === 'recording') await this.stop(reason);
      else if (state.phase === 'requesting') recorder.cancel();
    },
    dispose() { stopPreview(); recorder.cancel(); }
  };
}

// One preview at a time; temporary object URLs are revoked when playback ends, fails or is replaced.
export function createPreviewPlayer({AudioImpl = globalThis.Audio, createUrl = blob => URL.createObjectURL(blob), revokeUrl = url => URL.revokeObjectURL(url)} = {}) {
  let audio = null, url = null;
  const cleanup = () => {
    if (audio) { audio.onended = audio.onerror = null; try { audio.pause(); } catch { /* ignore */ } audio = null; }
    if (url) { revokeUrl(url); url = null; }
  };
  return {
    async play(blob, {onEnded = () => {}} = {}) {
      cleanup();
      url = createUrl(blob);
      audio = new AudioImpl(url);
      const mine = audio;
      audio.onended = () => { if (audio === mine) { cleanup(); onEnded(); } };
      audio.onerror = () => { if (audio === mine) { cleanup(); onEnded(); } };
      try { await audio.play(); } catch (error) { if (audio === mine) cleanup(); throw error; }
    },
    // A published recording (version-specific URL, served by Firebase Storage). Same one-at-a-time rule.
    async playUrl(src, {onEnded = () => {}} = {}) {
      cleanup();
      audio = new AudioImpl(src);
      const mine = audio;
      audio.onended = () => { if (audio === mine) { cleanup(); onEnded(); } };
      audio.onerror = () => { if (audio === mine) { cleanup(); onEnded(); } };
      try { await audio.play(); } catch (error) { if (audio === mine) cleanup(); throw error; }
    },
    stop: cleanup,
    get activeUrl() { return url; }
  };
}
