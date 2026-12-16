// Student Pinyin audio (Phase E): reads ONLY the active published chart manifest.
// One anonymous Firestore REST `get` of pinyinPublished/<chart>: no sign-in, no Firebase SDK, no teacher drafts,
// no teacher identities, no publication history and no publication or restore Functions.
// The manifest is public by the deployed rules (`allow get` on pinyinPublished/{chartId}).
import {CHART_ID, RECORDING_SLOTS} from './initials-content.mjs';

// The production build rewrites this single line to the Production project (scripts/build-production.mjs).
const PINYIN_PROJECT = 'the-mandarin-room-staging';
const BUCKET = `${PINYIN_PROJECT}.firebasestorage.app`;
export const MANIFEST_URL = `https://firestore.googleapis.com/v1/projects/${PINYIN_PROJECT}/databases/(default)/documents/pinyinPublished/${CHART_ID}`;
const AUDIO_ORIGIN_PATH = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/`;
const VERSION_ID = /^v\d{13}-[0-9a-f]{8}$/;
const WEBM_OPUS = /^audio\/webm(;\s*codecs="?opus"?)?$/i;

// Refresh strategy: a newly opened or reloaded page always reads the manifest. Within one page session the last
// result is reused for MANIFEST_REUSE_MS (returning to the chart quickly costs no read); after that it is read again,
// so a new or restored publication is found the next time the chart is opened. No real-time listener.
export const MANIFEST_REUSE_MS = 60_000;
export const MANIFEST_TIMEOUT_MS = 10_000;

function decode(value) {
  if (!value || typeof value !== 'object') return undefined;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k, v]) => [k, decode(v)]));
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  return undefined;
}

// The audio URL must be the published object of THIS slot and version in this project's bucket.
export function audioUrlMatches(url, slotId, versionId) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  const expected = AUDIO_ORIGIN_PATH + encodeURIComponent(`pinyin/${CHART_ID}/${slotId}/${versionId}.webm`);
  return `${parsed.origin}${parsed.pathname}` === expected && parsed.searchParams.get('alt') === 'media' && Boolean(parsed.searchParams.get('token'));
}

function validEntry(slotId, entry) {
  if (!entry || typeof entry !== 'object') return null;
  const {versionId, url, mimeType, durationMs, sizeBytes} = entry;
  if (typeof versionId !== 'string' || !VERSION_ID.test(versionId)) return null;
  if (typeof mimeType !== 'string' || !WEBM_OPUS.test(mimeType)) return null;
  if (!Number.isInteger(durationMs) || durationMs <= 0 || !Number.isInteger(sizeBytes) || sizeBytes <= 0) return null;
  if (typeof url !== 'string' || !audioUrlMatches(url, slotId, versionId)) return null;
  return Object.freeze({versionId, url, mimeType, durationMs, sizeBytes});
}

// Validates a Firestore REST document. Chart-level problems make the whole chart unavailable; a single bad or
// missing slot makes only that slot unavailable (it never falls back to another recording).
export function parseManifest(document) {
  const doc = document && document.fields ? Object.fromEntries(Object.entries(document.fields).map(([k, v]) => [k, decode(v)])) : null;
  if (!doc) return {ok: false, reason: 'invalid'};
  if (doc.chartId !== CHART_ID || doc.schemaVersion !== 1 || !Number.isInteger(doc.revision) || doc.revision < 1) return {ok: false, reason: 'invalid'};
  const recordings = doc.recordings && typeof doc.recordings === 'object' ? doc.recordings : null;
  if (!recordings) return {ok: false, reason: 'invalid'};
  const slots = new Map(), invalidSlots = [];
  for (const {id} of RECORDING_SLOTS) {
    const entry = validEntry(id, recordings[id]);
    if (entry) slots.set(id, entry); else invalidSlots.push(id);
  }
  if (!slots.size) return {ok: false, reason: 'invalid'};
  const known = new Set(RECORDING_SLOTS.map(slot => slot.id));
  return Object.freeze({ok: true, revision: doc.revision, slots, invalidSlots: Object.freeze(invalidSlots),
    unexpectedSlots: Object.freeze(Object.keys(recordings).filter(id => !known.has(id)))});
}

let cache = null; // {at, result} or {promise}

export function resetManifestCache() { cache = null; }

// Returns {ok:true, revision, slots…} or {ok:false, reason:'none'|'invalid'|'unavailable'}. Network failures are
// not cached, so the next tap retries; a missing or invalid chart is cached like a good one.
export function loadPublishedManifest({fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = MANIFEST_TIMEOUT_MS} = {}) {
  if (cache?.promise) return cache.promise;
  if (cache?.result && now() - cache.at < MANIFEST_REUSE_MS) return Promise.resolve(cache.result);
  const promise = (async () => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetchImpl(MANIFEST_URL, {credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller?.signal});
      if (response.status === 404) return {ok: false, reason: 'none'};
      if (!response.ok) return {ok: false, reason: 'unavailable', transient: true};
      return parseManifest(await response.json());
    } catch {
      return {ok: false, reason: 'unavailable', transient: true};
    } finally { if (timer) clearTimeout(timer); }
  })();
  cache = {promise};
  return promise.then(result => {
    cache = result.transient ? null : {at: now(), result};
    return result;
  });
}
