// Review & Publish panel (Phase D3). Shows what students would hear after publishing, blocks incomplete charts,
// and publishes or restores through the trusted callables (via the cloud store). Builds its DOM once.
// No Firebase calls here: everything goes through the injected store.
import {reviewChart, reviewKey, newRequestId, describeHistoryEntry} from './review-model.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const seconds = ms => `${(ms / 1000).toFixed(1)} s`;
const when = iso => { try { return iso ? new Date(iso).toLocaleString(undefined, {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : ''; } catch { return ''; } };
const STATUS = Object.freeze({
  new: {label: 'New', note: 'your draft · not published yet'},
  replaced: {label: 'Replaces published', note: 'your draft replaces the published recording'},
  unchanged: {label: 'Published', note: 'your draft is the published recording'},
  published: {label: 'Published', note: 'published recording · stays as it is'},
  missing: {label: 'Missing', note: 'record this slot'},
  invalid: {label: 'Cannot publish', note: ''}
});

export function reviewSkeleton() {
  return `
  <section class="review" id="recorder-review" hidden aria-labelledby="review-heading">
    <h2 id="review-heading" class="review-heading">Review &amp; Publish</h2>
    <p class="review-published" id="review-published"></p>
    <ul class="review-counts" id="review-counts" aria-label="Recording totals"></ul>
    <div class="review-readiness" id="review-readiness"></div>
    <div class="review-actions">
      <button class="button recorder-primary" type="button" id="review-publish" disabled>Publish</button>
      <button class="button secondary" type="button" id="review-open-missing" hidden>Record the first missing slot</button>
    </div>
    <div class="review-confirm" id="review-confirm" hidden role="alertdialog" aria-labelledby="review-confirm-text">
      <p id="review-confirm-text"></p>
      <div class="review-confirm-buttons">
        <button class="button" type="button" id="review-confirm-yes">Confirm</button>
        <button class="button secondary" type="button" id="review-confirm-no">Cancel</button>
      </div>
    </div>
    <p class="recorder-message" id="review-message" role="status" aria-live="polite"></p>
    <div class="review-table-wrap"><table class="review-table">
      <caption class="sr-only">All recording slots and what students will hear</caption>
      <thead><tr><th scope="col">Slot</th><th scope="col">Recording</th><th scope="col">Status</th><th scope="col">Listen</th></tr></thead>
      <tbody id="review-rows"></tbody>
    </table></div>
    <section class="review-history" aria-labelledby="review-history-heading">
      <h3 id="review-history-heading">Publication history</h3>
      <p class="review-history-note">Every publication is kept. Restoring an earlier one publishes it again as a new revision; nothing is deleted.</p>
      <ol class="review-history-list" id="review-history"></ol>
    </section>
  </section>`;
}

export function mountReview(root, {tasks, getStore, player, getUid, getView, onOpenSlot, onRefresh}) {
  const q = selector => root.querySelector(selector);
  const requestIds = new Map();      // review key → request ID: a repeated press of the same review is idempotent
  let review = null, history = [], confirm = null, busy = false, message = null, visible = false, historyError = false;

  q('#review-rows').innerHTML = tasks.map(task => `
    <tr data-row="${esc(task.id)}" class="${esc(task.colour)}">
      <th scope="row"><span class="review-slot-prompt" lang="${task.role === 'initial' ? 'zh-Latn-pinyin' : 'zh-Hans'}">${task.role === 'initial' ? esc(task.prompt) : `<span aria-hidden="true">${task.emoji}</span> ${esc(task.hanzi)}`}</span> <span class="review-slot-role">${esc(task.roleLabel)}</span></th>
      <td class="review-cell-recording"></td>
      <td class="review-cell-status"></td>
      <td class="review-cell-listen">
        <button type="button" class="text-button" data-listen="draft" data-slot="${esc(task.id)}">Your draft</button>
        <button type="button" class="text-button" data-listen="published" data-slot="${esc(task.id)}">Published</button>
        <button type="button" class="text-button" data-open="${esc(task.id)}">Open</button>
      </td>
    </tr>`).join('');

  const say = (kind, text) => { message = text ? {kind, text} : null; };
  const slotName = id => { const task = tasks.find(item => item.id === id); return task ? `${task.role === 'initial' ? task.prompt : task.hanzi} (${task.roleLabel.toLowerCase()})` : id; };

  function render() {
    if (!visible) return;
    const view = getView();
    if (!view) return;
    review = reviewChart({tasks, drafts: view.drafts, published: view.publishedManifest});
    const {counts, roles} = review;
    const pub = view.publishedManifest;
    q('#review-published').textContent = pub
      ? `Students currently hear publication r${pub.revision}${pub.action === 'restore' && pub.sourceRevision ? ` (restored from r${pub.sourceRevision})` : ''}.`
      : 'Not published yet: students cannot hear any Pinyin recordings.';
    q('#review-counts').innerHTML = [
      ['Required', counts.total], ['Ready', counts.complete], ['Missing', counts.missing], ['Cannot publish', counts.invalid],
      ['Initial sounds', `${roles.initial.done}/${roles.initial.total}`], ['Example words', `${roles.example.done}/${roles.example.total}`]
    ].map(([label, value]) => `<li class="${(label === 'Missing' || label === 'Cannot publish') && Number(value) > 0 ? 'is-alert' : ''}"><span>${label}</span> <strong>${value}</strong></li>`).join('');
    q('#review-readiness').className = `review-readiness ${review.ready ? 'is-ready' : 'is-blocked'}`;
    q('#review-readiness').innerHTML = review.ready
      ? `<strong>Ready to publish r${review.nextRevision}.</strong> ${counts.changed} recording${counts.changed === 1 ? '' : 's'} will change for students (${counts.new} new, ${counts.replaced} replaced); ${counts.unchanged + counts.published} stay as they are.`
      : `<strong>Not ready to publish.</strong> ${review.blockers.map(esc).join('. ')}.${pub ? '' : ' The first publication needs all 46 recordings.'}`;
    const publishButton = q('#review-publish');
    publishButton.textContent = busy && confirm?.kind !== 'restore' ? 'Publishing…' : `Publish r${review.nextRevision}`;
    publishButton.disabled = !review.ready || busy || Boolean(confirm);
    const openMissing = q('#review-open-missing');
    openMissing.hidden = !review.firstIncomplete;
    openMissing.disabled = busy;
    openMissing.textContent = review.firstIncomplete ? `Record ${slotName(review.firstIncomplete)}` : '';
    for (const row of review.rows) {
      const tr = q(`[data-row="${CSS.escape(row.task.id)}"]`);
      tr.classList.toggle('is-alert', row.status === 'missing' || row.status === 'invalid');
      const recording = row.status === 'published' ? row.entry : row.draft;
      tr.querySelector('.review-cell-recording').textContent = recording ? `${seconds(recording.durationMs)} · ${Math.max(1, Math.round(recording.sizeBytes / 1024))} KB` : '—';
      const info = STATUS[row.status];
      tr.querySelector('.review-cell-status').innerHTML = `<span class="review-badge is-${row.status}">${info.label}</span> <span class="review-status-note">${esc(row.status === 'invalid' ? `draft problem: ${row.problem}` : info.note)}</span>`;
      tr.querySelector('[data-listen="draft"]').disabled = !row.draft || busy;
      tr.querySelector('[data-listen="published"]').disabled = !row.entry || busy;
      tr.querySelector('[data-open]').disabled = busy;
    }
    const uid = getUid();
    q('#review-history').innerHTML = historyError ? '<li class="review-history-empty">The history could not be loaded. Reload the page to try again.</li>'
      : history.length ? history.map(entry => {
        const item = describeHistoryEntry(entry, {uid, activeRevision: pub?.revision || 0});
        return `<li class="${item.active ? 'is-active' : ''}"><span class="review-history-rev">${item.label}</span>
          <span class="review-history-what">${esc(item.what)} · by ${esc(item.who)} · ${esc(when(entry.publishedAt))}</span>
          ${item.active ? '<span class="review-badge is-unchanged">Active</span>' : ''}
          ${item.canRestore ? `<button type="button" class="button secondary review-restore" data-restore="${item.revision}"${busy || confirm ? ' disabled' : ''}>Restore r${item.revision}</button>` : ''}</li>`;
      }).join('') : '<li class="review-history-empty">No publications yet.</li>';
    const confirmBox = q('#review-confirm');
    confirmBox.hidden = !confirm;
    if (confirm) {
      q('#review-confirm-text').textContent = confirm.text;
      q('#review-confirm-yes').textContent = busy ? 'Working…' : confirm.yes;
      q('#review-confirm-yes').disabled = busy;
      q('#review-confirm-no').disabled = busy;
    }
    const messageEl = q('#review-message');
    messageEl.textContent = message?.text || '';
    messageEl.className = `recorder-message ${message ? `is-${message.kind}` : ''}`;
  }

  async function loadHistory() {
    try { history = await getStore().listPublications(); historyError = false; }
    catch { historyError = true; }
  }

  async function refreshAll() {
    try { await onRefresh(); } catch { say('error', 'The published chart could not be reloaded. Reload the page.'); }
    await loadHistory();
    render();
  }

  function explainFailure(error) {
    const details = error?.details || {};
    const slots = [...(details.missing || []), ...(details.problems || []).map(problem => problem.slotId)];
    const list = slots.length ? ` ${slots.slice(0, 6).map(slotName).join(', ')}${slots.length > 6 ? `, and ${slots.length - 6} more` : ''}.` : '';
    return `${error?.message || 'Publication failed.'}${list}`;
  }

  async function run(kind, action, {key, expectedRevision}) {
    busy = true; say('info', kind === 'publish' ? 'Publishing… students keep the current chart until this finishes.' : 'Restoring…'); render();
    const requestId = requestIds.get(key) || newRequestId();
    requestIds.set(key, requestId);
    try {
      const out = await action(requestId);
      requestIds.delete(key);
      confirm = null;
      say('success', kind === 'publish'
        ? `Published r${out.revision}${out.repeated ? ' (already done: the repeated request was not published twice)' : ''}. Students now hear the new chart.`
        : `Restored r${out.sourceRevision ?? ''} as r${out.revision}. The newer publications are kept in the history.`);
    } catch (error) {
      confirm = null;
      if (error?.code === 'unconfirmed') {
        // Unknown outcome: check whether it went through. The same request ID is kept, so pressing again is safe.
        await refreshAll();
        const live = getView()?.publishedManifest;
        if (live?.requestId === requestId) { requestIds.delete(key); say('success', `Published r${live.revision}. (The connection dropped, but the publication had finished.)`); }
        else say('error', error.message);
      } else {
        if (error?.code === 'aborted') requestIds.delete(key);
        say('error', explainFailure(error));
      }
    }
    busy = false;
    await refreshAll();
  }

  root.addEventListener('click', async event => {
    if (!visible) return;
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    if (target.id === 'review-publish' && review?.ready && !busy) {
      const {counts} = review;
      confirm = {kind: 'publish', yes: `Confirm: publish r${review.nextRevision}`,
        text: `Publish r${review.nextRevision}? ${counts.changed} recording${counts.changed === 1 ? '' : 's'} will change for students (${counts.new} new, ${counts.replaced} replaced). ${review.revision ? `r${review.revision} stays in the history and can be restored.` : 'This is the first publication: students will be able to hear all 46 recordings.'}`,
        key: reviewKey('initials', review.revision, review.selection), expectedRevision: review.revision, selection: review.selection};
      say(null); render();
    } else if (target.id === 'review-confirm-no' && !busy) { confirm = null; say(null); render(); }
    else if (target.id === 'review-confirm-yes' && confirm && !busy) {
      const current = confirm;
      if (current.kind === 'publish') await run('publish', requestId => getStore().publish({expectedRevision: current.expectedRevision, slots: current.selection, requestId}), current);
      else await run('restore', requestId => getStore().restore({fromRevision: current.fromRevision, expectedRevision: current.expectedRevision, requestId}), current);
    } else if (target.dataset.restore && !busy) {
      const fromRevision = Number(target.dataset.restore);
      const active = getView()?.publishedManifest?.revision || 0;
      confirm = {kind: 'restore', fromRevision, expectedRevision: active, key: `restore|${fromRevision}|${active}`, yes: `Confirm: restore r${fromRevision}`,
        text: `Restore r${fromRevision}? Students will hear the recordings published in r${fromRevision}. It is published again as r${active + 1}; r${active} and every other publication stay in the history. Teacher drafts are not changed.`};
      say(null); render();
    } else if (target.dataset.listen) {
      const row = review?.rows.find(item => item.task.id === target.dataset.slot);
      if (!row) return;
      try {
        if (target.dataset.listen === 'draft') { const blob = await getStore().getDraftAudio(row.task.id); if (blob) await player.play(blob); }
        else await player.playUrl(row.entry.url);
        say(null);
      } catch { say('error', 'That recording could not play.'); }
      render();
    } else if (target.dataset.open || target.id === 'review-open-missing') {
      onOpenSlot(target.dataset.open || review?.firstIncomplete);
    }
  });

  return {
    async show() { visible = true; say(null); confirm = null; render(); await loadHistory(); render(); },
    hide() { visible = false; confirm = null; player.stop(); },
    render,
    get busy() { return busy; },
    get visible() { return visible; }
  };
}
