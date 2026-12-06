// Pinyin Management page UI. Builds the DOM once and updates it in place (keeps keyboard focus stable).
// The microphone is reachable only from the Record buttons, which exist only after the gate reports an authorised
// teacher. Nothing here requests the microphone on load.
// Local drafts are per teacher: every sign-in starts a fresh session on that teacher's own store, and signing out
// (or a different account signing in) ends the session completely: microphone, playback and store are released.
import {CHARTS, FILTERS, tasksFor} from './recording-tasks.mjs';
import {createRecorderSession} from './recorder-session.mjs';
import {reviewSkeleton, mountReview} from './review-ui.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const seconds = ms => `${(ms / 1000).toFixed(1)} s`;
const kb = bytes => `${Math.max(1, Math.round(bytes / 1024))} KB`;
// Wording for each kind of draft store. Local drafts (Phase C) stay in this browser; cloud drafts (Phase D2) belong to
// the teacher's account. Neither is ever shown to students: only a published chart is.
export const STORE_TEXT = Object.freeze({
  local: {note: '<strong>Local drafts only.</strong> Recordings are saved in this browser on this computer. They are not uploaded, not published and not available to students.',
    saved: 'saved on this device', status: 'Saved on this device', listLabel: 'Saved on this device', remove: 'Delete local draft'},
  cloud: {note: '<strong>Cloud drafts.</strong> Recordings are saved privately to your teacher account, so you can continue on another computer. Students cannot hear drafts: only a published chart is available to them.',
    saved: 'saved as cloud drafts', status: 'Cloud draft', listLabel: 'Cloud draft', remove: 'Remove draft'}
});
// Slot-list label for a saved draft. Only a cloud draft that IS the active published version is labelled as published;
// a local draft never is.
export function draftListLabel(storeKind, draft, publishedEntry) {
  if (!draft) return '';
  if (storeKind === 'cloud' && publishedEntry?.versionId && publishedEntry.versionId === draft.versionId) return PUBLISHED_LABEL;
  return (STORE_TEXT[storeKind] || STORE_TEXT.local).listLabel;
}
const PUBLISHED_LABEL = 'Published';
const time = iso => { try { return new Date(iso).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); } catch { return ''; } };

function skeleton() {
  return `
  <p class="recorder-auth"><span id="recorder-auth-status" role="status">Checking sign-in…</span>
    <button class="button" type="button" id="recorder-sign-in" hidden>Sign in with Google</button>
    <button class="button secondary" type="button" id="recorder-sign-out" hidden>Sign out</button></p>
  <section id="recorder-workspace" hidden aria-labelledby="recorder-slot-heading">
    <nav class="recorder-tabs" aria-label="Pinyin charts">${CHARTS.map(chart => chart.available
      ? `<span class="recorder-tab is-current" aria-current="page">${chart.title} <span lang="zh-Hans">${chart.chinese}</span></span>`
      : `<span class="recorder-tab is-unavailable">${chart.title} <span lang="zh-Hans">${chart.chinese}</span> <span class="badge">Coming soon</span></span>`).join('')}</nav>
    <p class="recorder-local-note" id="recorder-local-note"><strong>Local drafts only.</strong> Recordings are saved in this browser on this computer. They are not uploaded, not published and not available to students.</p>
    <div class="recorder-modes" id="recorder-modes" role="group" aria-label="Pinyin Management mode" hidden>
      <button type="button" class="recorder-mode is-current" data-mode="record" aria-pressed="true">Record</button>
      <button type="button" class="recorder-mode" data-mode="review" aria-pressed="false">Review &amp; Publish</button>
    </div>
    <div id="recorder-record">
    <div class="recorder-toolbar">
      <label>Show <select id="recorder-filter">${FILTERS.map(filter => `<option value="${filter.id}">${filter.label}</option>`).join('')}</select></label>
      <label class="recorder-jump">Go to <select id="recorder-slot-select"></select></label>
      <div class="recorder-progress"><span id="recorder-progress-text"></span><span class="recorder-progress-bar" aria-hidden="true"><span id="recorder-progress-fill"></span></span></div>
    </div>
    <article class="recorder-card" id="recorder-card">
      <p class="recorder-position"><span id="recorder-position"></span> · <span class="recorder-role" id="recorder-role"></span></p>
      <h2 id="recorder-slot-heading" class="recorder-prompt"><span id="recorder-prompt" lang="zh-Latn-pinyin"></span></h2>
      <p class="recorder-context"><span id="recorder-emoji" aria-hidden="true"></span><span id="recorder-hanzi" lang="zh-Hans"></span><span id="recorder-pinyin" lang="zh-Latn-pinyin"></span></p>
      <p class="recorder-status" id="recorder-status"></p>
    </article>
    <div class="recorder-controls" role="group" aria-label="Recording">
      <button class="button" type="button" data-act="record">● Record</button>
      <button class="button secondary" type="button" data-act="stop">■ Stop</button>
      <button class="button secondary" type="button" data-act="preview">▶ Preview</button>
      <button class="button secondary" type="button" data-act="rerecord">Re-record</button>
      <button class="button secondary" type="button" data-act="save">Save</button>
      <button class="button recorder-primary" type="button" data-act="save-next">Save &amp; Next</button>
    </div>
    <div class="recorder-nav" role="group" aria-label="Move between recordings">
      <button class="button secondary" type="button" data-act="previous">Previous</button>
      <button class="button secondary" type="button" data-act="skip">Skip</button>
      <button class="button secondary" type="button" data-act="next">Next</button>
      <button class="text-button recorder-delete" type="button" data-act="delete">Delete local draft</button>
    </div>
    <p class="recorder-message" id="recorder-message" role="status" aria-live="polite"></p>
    <section class="recorder-overview" aria-label="All recording slots"><h2 class="sr-only">All recording slots</h2><div id="recorder-overview"></div></section>
    </div>
    ${reviewSkeleton()}
  </section>`;
}

export function mountRecorder(root, {gate, recorderFactory, storeFor, player, chartId = 'initials', win = globalThis.window}) {
  root.insertAdjacentHTML('beforeend', skeleton());
  const q = selector => root.querySelector(selector);
  const tasks = tasksFor(chartId);
  let session = null, sessionUid = null, sessionStore = null, generation = 0, authorised = false, gateState = {phase: 'checking'}, signOutArmed = false, mode = 'record';

  // Phase D3: Review & Publish (cloud drafts only). The recording workspace and Save & Next are unchanged.
  const review = mountReview(root, {
    tasks, player, getStore: () => sessionStore, getUid: () => sessionUid, getView: () => session?.view(),
    onOpenSlot: id => { setMode('record'); session?.openSlot(id); },
    onRefresh: () => session?.refreshPublished()
  });
  function setMode(next) {
    if (next === mode) return;
    if (next === 'review' && (!session || session.view().phase !== 'idle' || typeof sessionStore?.publish !== 'function')) return;
    if (next === 'record' && review.busy) return;
    mode = next;
    player.stop();
    q('#recorder-record').hidden = mode !== 'record';
    q('#recorder-review').hidden = mode !== 'review';
    root.querySelectorAll('[data-mode]').forEach(button => { const on = button.dataset.mode === mode; button.classList.toggle('is-current', on); button.setAttribute('aria-pressed', String(on)); });
    if (mode === 'review') review.show(); else { review.hide(); if (session) update(session.view()); }
  }

  // Slot list (direct selection) and overview chips are built once.
  q('#recorder-overview').innerHTML = tasks.filter(task => task.role === 'initial').map(task => {
    const example = tasks.find(item => item.initial === task.initial && item.role === 'example');
    return `<div class="recorder-overview-row ${esc(task.colour)}"><button type="button" class="recorder-chip" data-slot="${esc(task.id)}" aria-label="${esc(task.prompt)}, initial sound"><span lang="zh-Latn-pinyin">${esc(task.prompt)}</span></button><button type="button" class="recorder-chip" data-slot="${esc(example.id)}" aria-label="${esc(example.hanzi)} ${esc(example.pinyin)}, example word"><span aria-hidden="true">${example.emoji}</span> <span lang="zh-Hans">${esc(example.hanzi)}</span></button></div>`;
  }).join('');

  function update(view) {
    const {task, draft, take, phase, progress: p} = view;
    q('#recorder-filter').value = view.filter;
    q('#recorder-slot-select').innerHTML = view.list.map(item => `<option value="${esc(item.id)}"${item.id === task?.id ? ' selected' : ''}>${item.position}/${item.total} · ${esc(item.prompt)} · ${esc(item.roleLabel)}${view.drafts.has(item.id) ? ` · ${esc(draftListLabel(view.storeKind, view.drafts.get(item.id), view.publishedManifest?.recordings?.[item.id]))}` : ''}</option>`).join('');
    const text = STORE_TEXT[view.storeKind] || STORE_TEXT.local;
    q('#recorder-progress-text').textContent = `${p.saved} of ${p.total} ${text.saved} · ${p.remaining} remaining`;
    q('[data-act="delete"]').textContent = text.remove;
    q('#recorder-progress-fill').style.width = `${p.percent}%`;
    if (task) {
      q('#recorder-card').className = `recorder-card ${task.colour} role-${task.role}`;
      q('#recorder-position').textContent = `Recording ${task.position} of ${task.total}${view.filter !== 'all' && view.listIndex >= 0 ? ` (${view.listIndex + 1} of ${view.list.length} shown)` : ''}`;
      q('#recorder-role').textContent = task.roleLabel;
      q('#recorder-prompt').textContent = task.prompt;
      q('#recorder-emoji').textContent = task.emoji;
      q('#recorder-hanzi').textContent = task.hanzi;
      q('#recorder-pinyin').textContent = task.role === 'initial' ? task.pinyin : `initial ${task.initial}`;
    }
    const status = phase === 'requesting' ? 'Waiting for the microphone…'
      : phase === 'recording' ? 'Recording…'
      : phase === 'stopping' ? 'Finishing the recording…'
      : phase === 'saving' ? 'Saving locally…'
      : take ? `Unsaved recording · ${seconds(take.durationMs)} · ${kb(take.size)} · ${take.mimeType || 'browser default format'}`
      : draft ? `${text.status} · ${seconds(draft.durationMs)} · ${kb(draft.sizeBytes)} · ${draft.mimeType} · ${time(draft.recordedAt)}${view.published?.entry ? (view.published.differs ? ` · differs from published r${view.published.revision}` : ` · published r${view.published.revision}`) : ''}`
      : 'Not recorded yet';
    const statusEl = q('#recorder-status');
    statusEl.textContent = status;
    statusEl.className = `recorder-status ${phase === 'recording' ? 'is-recording' : take ? 'is-unsaved' : draft ? 'is-saved' : 'is-missing'}`;
    const can = view.can;
    const set = (act, enabled) => { q(`[data-act="${act}"]`).disabled = !enabled; };
    set('record', can.record && !take && !draft);
    set('rerecord', can.record && Boolean(take || draft));
    set('stop', can.stop); set('preview', can.preview); set('save', can.save); set('save-next', can.save);
    set('previous', can.previous); set('next', can.next); set('skip', can.skip); set('delete', can.deleteDraft);
    q('[data-act="preview"]').textContent = view.playing ? '▶ Playing…' : '▶ Preview';
    const message = q('#recorder-message');
    message.textContent = view.message?.text || '';
    message.className = `recorder-message ${view.message ? `is-${view.message.kind}` : ''}`;
    root.querySelectorAll('.recorder-chip').forEach(chip => {
      const id = chip.dataset.slot;
      chip.classList.toggle('is-saved', view.drafts.has(id));
      chip.classList.toggle('is-published', view.publishedSlots.has(id));
      chip.classList.toggle('is-current', id === task?.id);
      chip.toggleAttribute('aria-current', id === task?.id);
      chip.disabled = phase !== 'idle';
    });
    root.querySelectorAll('[data-mode]').forEach(button => { button.disabled = phase !== 'idle' || review.busy; });
    review.render();
  }

  // End the current teacher's session: stop recording and playback, release the microphone, close that store and
  // clear anything on screen that came from it.
  function endSession() {
    if (!review.busy) setMode('record');
    q('#recorder-modes').hidden = true;
    generation++;
    session?.dispose();
    sessionStore?.close?.();
    session = null; sessionUid = null; sessionStore = null; signOutArmed = false;
    q('#recorder-message').textContent = '';
    q('#recorder-slot-select').innerHTML = '';
    root.querySelectorAll('.recorder-chip').forEach(chip => chip.classList.remove('is-saved', 'is-current', 'is-published'));
  }

  async function startSession(uid) {
    if (session && sessionUid === uid) return;
    endSession();
    const mine = generation;
    let store;
    try { store = await storeFor(uid); }
    catch (error) { q('#recorder-workspace').hidden = true; q('#recorder-auth-status').textContent = 'Local drafts could not be opened for this account.'; return; }
    if (mine !== generation) { store.close?.(); return; }   // signed out or switched account while opening
    const recorder = recorderFactory({
      onAutoStop: () => owned?.stop('limit'),
      onInterrupted: () => owned?.stop('interrupted')
    });
    const owned = createRecorderSession({tasks, store, recorder, player, onChange: view => { if (owned === session) update(view); }});
    session = owned; sessionUid = uid; sessionStore = store;
    q('#recorder-local-note').innerHTML = (STORE_TEXT[store.kind] || STORE_TEXT.local).note;
    q('#recorder-modes').hidden = typeof store.publish !== 'function';
    update(owned.view());
    owned.load();
  }

  root.addEventListener('click', event => {
    const modeButton = event.target.closest('[data-mode]');
    if (modeButton && !modeButton.disabled) { setMode(modeButton.dataset.mode); return; }
    const chip = event.target.closest('.recorder-chip');
    if (chip && session) { session.select(chip.dataset.slot); return; }
    const button = event.target.closest('[data-act]');
    if (!button || button.disabled || !session || !authorised) return;
    const act = button.dataset.act;
    if (act === 'record' || act === 'rerecord') session.record();
    else if (act === 'stop') session.stop();
    else if (act === 'preview') session.preview();
    else if (act === 'save') session.save();
    else if (act === 'save-next') session.save({advance: true});
    else if (act === 'previous') session.previous();
    else if (act === 'next') session.next();
    else if (act === 'skip') session.skip();
    else if (act === 'delete') session.deleteDraft();
  });
  q('#recorder-filter').addEventListener('change', event => { session?.setFilter(event.target.value); if (session) update(session.view()); });
  q('#recorder-slot-select').addEventListener('change', event => { session?.select(event.target.value); if (session) update(session.view()); });
  q('#recorder-sign-in').addEventListener('click', () => gate.signIn());
  // Signing out discards this teacher's unsaved take, so the first press warns when there is one.
  q('#recorder-sign-out').addEventListener('click', async () => {
    if (session?.hasUnsavedWork() && !signOutArmed) {
      signOutArmed = true;
      const message = q('#recorder-message');
      message.textContent = 'You have an unsaved recording. Save it, or press Sign out again to discard it.';
      message.className = 'recorder-message is-warning';
      return;
    }
    await session?.suspend('signed-out');
    endSession();
    gate.signOut();
  });

  // Leaving or hiding the page: stop recording, release the microphone, stop playback. Warn before losing a take.
  win.addEventListener('beforeunload', event => { if (session?.hasUnsavedWork()) { event.preventDefault(); event.returnValue = ''; } });
  win.addEventListener('pagehide', () => session?.dispose());
  win.document.addEventListener('visibilitychange', () => { if (win.document.visibilityState === 'hidden') session?.suspend('hidden'); });

  gate.start(next => {
    gateState = next;
    authorised = next.phase === 'authorised';
    q('#recorder-auth-status').textContent = next.phase === 'authorised' ? `Signed in as ${next.name || 'an authorised teacher'}.`
      : next.phase === 'checking' ? 'Checking teacher access…'
      : next.phase === 'denied' ? (next.message || 'This account is not authorised to manage Pinyin recordings.')
      : next.phase === 'error' ? (next.message || 'Sign-in is unavailable.')
      : 'Sign in with an authorised teacher account to record Pinyin.';
    q('#recorder-sign-in').hidden = !(next.phase === 'signed-out' || next.phase === 'error');
    q('#recorder-sign-out').hidden = !(next.phase === 'authorised' || next.phase === 'denied');
    if (authorised && !next.uid) { authorised = false; q('#recorder-auth-status').textContent = 'Teacher account could not be identified.'; }
    q('#recorder-workspace').hidden = !authorised;
    if (authorised) startSession(next.uid);
    else endSession();
  });
  return {get session() { return session; }, get sessionUid() { return sessionUid; }, get gateState() { return gateState; }, get mode() { return mode; }, setMode, review};
}
