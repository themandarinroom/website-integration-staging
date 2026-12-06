// Review & Publish (Phase D3): pure review logic, no DOM, no Firebase.
// A publication is always COMPLETE: every registry slot needs a recording. A slot's recording comes from this
// teacher's own valid cloud draft when it differs from the published one, otherwise from the current publication.
// Only the teacher's own drafts can be selected (the trusted publish Function checks this again on the server).

export const WEBM_MIME = /^audio\/webm(;codecs=opus)?$/;
export const LIMITS = Object.freeze({maxBytes: 1024 * 1024, minDurationMs: 300, maxDurationMs: 11500});

export function draftProblem(draft) {
  if (!draft) return null;
  if (!WEBM_MIME.test(draft.mimeType || '')) return 'not WebM/Opus';
  if (!(draft.sizeBytes > 0) || draft.sizeBytes > LIMITS.maxBytes) return 'file size';
  if (!(draft.durationMs >= LIMITS.minDurationMs) || draft.durationMs > LIMITS.maxDurationMs) return 'length';
  if (!/^v\d{13}-[0-9a-f]{8}$/.test(draft.versionId || '')) return 'not a cloud draft';
  return null;
}

// Row status: what students would hear for this slot after publishing.
//   new        own draft, slot not published yet          replaced   own draft replaces the published recording
//   unchanged  own draft IS the published recording       published  published recording, no own draft (carried over)
//   missing    nothing to publish                         invalid    own draft cannot be published
export function reviewChart({tasks, drafts = new Map(), published = null}) {
  const recordings = published?.recordings || {};
  const rows = tasks.map(task => {
    const draft = drafts.get(task.id) || null;
    const entry = recordings[task.id] || null;
    const problem = draftProblem(draft);
    const status = problem ? 'invalid'
      : draft && entry && draft.versionId === entry.versionId ? 'unchanged'
      : draft && entry ? 'replaced'
      : draft ? 'new'
      : entry ? 'published'
      : 'missing';
    return {task, draft, entry, status, problem};
  });
  const count = status => rows.filter(row => row.status === status).length;
  const counts = {
    total: rows.length,
    complete: rows.filter(row => ['new', 'replaced', 'unchanged', 'published'].includes(row.status)).length,
    missing: count('missing'), invalid: count('invalid'),
    new: count('new'), replaced: count('replaced'), unchanged: count('unchanged'), published: count('published'),
    changed: count('new') + count('replaced')
  };
  const byRole = role => {
    const list = rows.filter(row => row.task.role === role);
    return {done: list.filter(row => !['missing', 'invalid'].includes(row.status)).length, total: list.length};
  };
  const blockers = [];
  if (counts.missing) blockers.push(`${counts.missing} recording${counts.missing === 1 ? '' : 's'} missing`);
  if (counts.invalid) blockers.push(`${counts.invalid} recording${counts.invalid === 1 ? '' : 's'} cannot be published`);
  if (!counts.missing && !counts.invalid && !counts.changed) blockers.push(published ? 'Nothing new to publish: your drafts match the published chart' : 'No recordings yet');
  const selection = Object.fromEntries(rows.filter(row => row.status === 'new' || row.status === 'replaced').map(row => [row.task.id, row.draft.versionId]));
  return {
    rows, counts, roles: {initial: byRole('initial'), example: byRole('example')},
    revision: published?.revision || 0, nextRevision: (published?.revision || 0) + 1,
    ready: blockers.length === 0, blockers, selection,
    firstIncomplete: rows.find(row => row.status === 'missing' || row.status === 'invalid')?.task.id || null
  };
}

// A stable key for "the same review": a repeated Publish press for an unchanged review reuses the request ID, so the
// server can never publish the same review twice.
export const reviewKey = (chartId, expectedRevision, selection) => `${chartId}|${expectedRevision}|${Object.entries(selection).sort(([a], [b]) => (a < b ? -1 : 1)).map(([slot, version]) => `${slot}=${version}`).join(',')}`;

export function newRequestId(random = () => globalThis.crypto.getRandomValues(new Uint8Array(12))) {
  return `pub-${[...random()].map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function describeHistoryEntry(entry, {uid, activeRevision}) {
  const who = entry.publishedBy === uid ? 'you' : 'another teacher';
  const what = entry.action === 'restore' ? `Restored r${entry.sourceRevision}` : entry.previousRevision ? `Published ${entry.changedSlots?.length || 0} change${entry.changedSlots?.length === 1 ? '' : 's'}` : 'First publication';
  return {revision: entry.revision, label: `r${entry.revision}`, what, who, active: entry.revision === activeRevision, canRestore: entry.revision < activeRevision};
}
