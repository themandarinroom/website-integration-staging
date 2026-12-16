// Draft store for Pinyin recordings. Phase C ships a LOCAL implementation only (IndexedDB in this browser).
// Phase D replaces it with a Firebase implementation that has the same methods (see docs/PINYIN.md §6).
//
// DraftStore interface (all methods async):
//   kind                         'local' | 'firebase'
//   listDrafts(chartId)          -> DraftMeta[]           metadata only, no audio
//   getDraftAudio(slotId)        -> Blob | null           the audio of the current draft
//   saveDraft(slotId, blob, meta)-> DraftMeta            creates or REPLACES the slot's draft (one draft per slot)
//   deleteDraft(slotId)          -> void                 removes the draft reference (local: the stored copy)
// DraftMeta: {slotId, chartId, initial, role, mimeType, sizeBytes, durationMs, revision, recordedAt, storage}
//
// Local drafts are not uploaded, not published and never visible to students.
// Local drafts are kept PER TEACHER ACCOUNT: each Firebase user gets its own IndexedDB database, named from a hash of
// the uid (the uid itself is not stored in the name). The original unkeyed database `tmr-pinyin-local-drafts` (Phase C
// local testing, before 4 Dec 2026) is left untouched and is not shown to anyone.

export const LOCAL_DB_NAME = 'tmr-pinyin-local-drafts';
export const LOCAL_DB_VERSION = 1;
const STORE = 'drafts';
const SLOT_ID = /^[a-z]+--[a-z]{1,2}--(initial|example)$/;

function metaOf(record) {
  const {blob, ...meta} = record;
  return meta;
}

// Database name for one teacher's local drafts: prefix + first 32 hex chars of SHA-256(uid).
export async function localDbNameFor(uid, {prefix = LOCAL_DB_NAME, subtle = globalThis.crypto?.subtle} = {}) {
  if (typeof uid !== 'string' || !uid) throw Object.assign(new Error('A signed-in teacher is required for local drafts.'), {code: 'no-account'});
  const digest = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(uid)));
  return `${prefix}--${[...digest].map(byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 32)}`;
}

// Pure store logic over a small key-value backend {get(key), put(record), delete(key), all(), close?()}.
export function createDraftStore(kv, {kind = 'local', now = () => Date.now()} = {}) {
  return {
    kind,
    async listDrafts(chartId) {
      return (await kv.all()).filter(record => record.chartId === chartId).map(metaOf).sort((a, b) => a.slotId.localeCompare(b.slotId));
    },
    async getDraftAudio(slotId) {
      return (await kv.get(slotId))?.blob ?? null;
    },
    async saveDraft(slotId, blob, meta) {
      if (!SLOT_ID.test(slotId)) throw Object.assign(new Error('Invalid recording slot.'), {code: 'invalid-slot'});
      if (!blob || !blob.size) throw Object.assign(new Error('Empty recording.'), {code: 'empty'});
      const revision = Math.max(now(), ((await kv.get(slotId))?.revision ?? 0) + 1);
      const record = {
        slotId, chartId: meta.chartId, initial: meta.initial, role: meta.role,
        mimeType: blob.type || meta.mimeType || '', sizeBytes: blob.size, durationMs: Math.round(meta.durationMs || 0),
        revision, recordedAt: new Date(revision).toISOString(), storage: kind, blob
      };
      await kv.put(record);          // one atomic write: the previous local draft stays until this succeeds
      return metaOf(record);
    },
    async deleteDraft(slotId) {
      await kv.delete(slotId);
    },
    close() { kv.close?.(); }
  };
}

// In-memory backend (tests and the local review harness's "simulated failure" mode).
export function memoryKv({failPuts = () => false} = {}) {
  const map = new Map();
  return {
    async get(key) { return map.get(key) ?? null; },
    async put(record) { if (failPuts(record)) throw Object.assign(new Error('Simulated save failure.'), {code: 'save-failed'}); map.set(record.slotId, record); },
    async delete(key) { map.delete(key); },
    async all() { return [...map.values()]; }
  };
}

// IndexedDB backend. Data stays in this browser profile, for this exact origin (scheme + host + port).
export function indexedDbKv(indexedDB = globalThis.indexedDB, name = LOCAL_DB_NAME) {
  let dbPromise = null;
  const open = () => dbPromise ??= new Promise((resolve, reject) => {
    if (!indexedDB) { reject(Object.assign(new Error('Local storage is not available in this browser.'), {code: 'storage-unavailable'})); return; }
    const request = indexedDB.open(name, LOCAL_DB_VERSION);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, {keyPath: 'slotId'}); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = null; reject(Object.assign(new Error('Local storage could not be opened.'), {code: 'storage-unavailable', cause: request.error})); };
    request.onblocked = () => { dbPromise = null; reject(Object.assign(new Error('Local storage is busy in another tab.'), {code: 'storage-unavailable'})); };
  });
  const run = async (mode, operation) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      let result;
      request.onsuccess = () => { result = request.result; };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = transaction.onabort = () => reject(Object.assign(new Error('The local draft could not be saved.'), {code: 'save-failed', cause: transaction.error}));
    });
  };
  return {
    get: key => run('readonly', store => store.get(key)).then(value => value ?? null),
    put: record => run('readwrite', store => store.put(record)),
    delete: key => run('readwrite', store => store.delete(key)),
    all: () => run('readonly', store => store.getAll()),
    close() { const pending = dbPromise; dbPromise = null; pending?.then(db => db.close(), () => {}); }
  };
}

// One teacher's local draft store. `options.name` comes from localDbNameFor(uid).
export function createLocalDraftStore(options = {}) {
  if (!options.name) throw Object.assign(new Error('Local drafts need a per-teacher database name.'), {code: 'no-account'});
  return createDraftStore(indexedDbKv(options.indexedDB, options.name), {kind: 'local'});
}
