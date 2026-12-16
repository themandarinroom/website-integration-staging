# Pinyin v0.1 — Phase D3: Publishing, Version History and Rollback

**Status: deployed to Staging, awaiting owner acceptance (6 Dec 2026).** Functions `8585520` (codebase `pinyin`) and preview `pinyin-publish` (website `3858844`). Only synthetic test audio from a dedicated test teacher account has been published on Staging (r1–r7). Production is unchanged. See `docs/PINYIN.md` §6A.1.

**Code**
- Website (this repository): `dist/pinyin-recorder/review-model.mjs`, `review-ui.mjs`, plus changes to the cloud store, session, UI and app.
- Functions (Vocabulary Library worktree `vocabularylibrary-pinyin-fns`, branch `claude/pinyin-functions`): `functions-pinyin/`.

It follows the D1 design (`PHASE-D1-ARCHITECTURE.md` §6), with the refinements below.

## 1. What a publication is

| Document | Who writes it | Who reads it | Content |
|---|---|---|---|
| `pinyinPublished/{chartId}` | `publishPinyinChart` / `restorePinyinPublication` only | everyone (`get`) | the **one** document students load: `revision`, `action`, `publishedAt`, `requestId`, and 46 `recordings` `{versionId, url, mimeType, durationMs, sizeBytes}` |
| `pinyinPublications/{chartId}--r{n}` | the same two Functions (create only) | authorised teachers | the same 46 entries **plus** `storagePath`, `md5Hash`, `ownerUid`, `firstPublishedRevision`; `publishedBy`, `previousRevision`, `sourceRevision` (restore), `changedSlots`. Never edited |

**What the public manifest leaves out:**
- teacher uids;
- storage paths;
- draft references;
- any credential except each recording's own download token, which is part of the intended public URL.

The history is teachers only (rules, verified in the emulator).

## 2. Publish

The callable takes `publishPinyinChart({chartId, expectedRevision, slots: {slotId: versionId}, requestId})`.

**1. Teacher.** The caller must be signed in, with a verified email and `authorizedTeachers/{uid}.active == true`.

**2. Request.** The request must have exactly the expected fields, a known chart, and known slot IDs. Slot IDs are unique by construction, because they are the keys of an object. Version IDs and the request ID must match their patterns.

**3. Revision.**
- `expectedRevision` must equal the live revision, or the server answers `aborted` ("changed since you reviewed").
- The same `requestId` as the live publication returns that result (`repeated: true`) instead of publishing again.

**4. Ownership.** Each selected version must be:
- the caller's **current** draft for that slot (a draft replaced or removed after review gives `aborted`);
- a version record owned by the caller, for the same slot and chart, with the canonical storage path and valid WebM/Opus metadata.

**5. Composition.**
- The current publication, with the selected slots replaced.
- **All 46 registry slots must be present.** The first publication therefore needs 46 drafts. Later ones can change a single slot.
- Selecting what is already live is refused ("Nothing to publish").

**6. Storage integrity.**
- Every carried-over object must still exist with the recorded size and its published token.
- Every new object must:
  - exist;
  - have a WebM content type;
  - have the version's size, at most 1 MiB;
  - carry the caller's `ownerUid` and the `versionId` in its metadata;
  - **start with WebM/Opus bytes** (EBML, DocType `webm`, Opus; the first 4 KB are read on the server).

**7. Token.**
- A new object gets `cacheControl: public, max-age=31536000, immutable`, a **fresh** download token and the marker `pinyinPublished: true`.
- The write uses a metageneration precondition. If two requests race, the loser re-reads and reuses the winner's token: a double click cannot invalidate a URL. This was found and fixed in D3 testing.
- Already-published objects keep their token. **Tokens are never rotated or removed** once published, so every revision in the history keeps working.

**8. Transaction.** One transaction:
- re-reads the manifest (same revision, or the same request ID gives an idempotent success);
- re-reads the selected drafts (unchanged, otherwise `aborted`: "A draft changed during publication");
- **creates** `pinyinPublications/{chartId}--r{n+1}`;
- **sets** `pinyinPublished/{chartId}`.

Students read one document, so they see the old chart or the new one, never a mixture.

**9. Failure.**
- Any failure leaves the live chart unchanged.
- Tokens issued by this call are taken back (best effort, with a precondition), unless the live manifest references that version.
- Leftovers are reported by the audit (type 3).

**Single-recording replacement.**
1. The teacher records a new take: a private draft, a new immutable object, a new version. The published audio is untouched.
2. The teacher reviews (1 slot "Replaces published", 45 "Published") and publishes.
3. r{n+1} carries the 45 entries **byte for byte** (same URLs), with the new one replacing a single slot.
4. r{n} stays in the history, and its object keeps its token, so it can be restored.

**Ownership model (unchanged from D1).**
- Drafts stay private per teacher.
- Any authorised teacher may publish **their own** drafts on top of the current publication.
- Nobody can publish another teacher's unpublished draft.
- The history records the owner of every slot and the publisher of every revision.

## 3. Restore (rollback)

The callable takes `restorePinyinPublication({chartId, fromRevision, expectedRevision, requestId})`.
- **Checks:** teacher check; `fromRevision` < live revision; the history entry exists and has the same content version.
- **For every one of the 46 entries:** the object exists, its size and MD5 match the history, and its published token is still present. Any problem means `failed-precondition` and nothing changes.
- **Transaction:** the same revision and request checks; creates r{n+1} (`action: 'restore'`, `sourceRevision: k`, `previousRevision: n`, `changedSlots`) and sets the manifest.
- Newer revisions are kept. Drafts are not touched. Nothing is deleted.
- The UI asks for an explicit confirmation that states this.

## 4. Upload-token hardening (D1 decision 2)

`stripPinyinUploadToken` (Storage `onObjectFinalized`):
- re-reads the live metadata and skips published objects;
- removes the token with a metageneration precondition, so it can never race with a publication.

**Emulator limitation:** the Storage emulator only appends tokens, so the removal is verified only in the unit tests and must be checked on Staging (D3.4 checklist item 9).

## 5. Concurrency and failure handling (tested)

| Case | Behaviour | Test |
|---|---|---|
| Double click / repeated Publish | the UI disables the button and reuses one request ID per review; the server is idempotent by request ID; tokens race safely | unit, emulator, browser |
| Two teachers publish at once | one wins; the other gets `aborted` "Another publication finished first" and its new tokens are taken back | unit, emulator |
| Stale review (another tab or teacher published) | `aborted`; the page reloads and offers the next revision | unit, emulator, browser |
| Draft changed during publication | `aborted` (transaction re-check) | unit |
| Missing / changed / non-WebM object | `failed-precondition`, with the slots named; the live chart unchanged | unit, emulator |
| Interrupted commit / network failure | the live chart unchanged; the UI says "could not be confirmed", keeps the request ID and checks the live manifest's `requestId` after reloading; retrying publishes exactly once | unit, browser |
| Refresh during publication | the next page load reads the live manifest: either the new revision or the old one, never partial | follows from the single-document switch |
| Rollback target with lost audio | `failed-precondition`; the live revision unchanged | unit, emulator |
| Unauthorised / non-teacher / unverified email | `unauthenticated` / `permission-denied` | unit, emulator |

## 6. Orphans (read-only audit)

`functions-pinyin/audit-orphans.js --project <id>` lists:
- **Type 1:** an object without a version record (an abandoned save).
- **Type 2:** a version referenced by no draft, manifest or history entry (superseded takes).
- **Type 3:** a public-marked object that no manifest or history entry references (a failed publication whose token could not be taken back).
- **Type 4:** an entry whose object is missing (data loss).

It has **no delete option**. Cleanup stays a separate, owner-approved step (Phase G).

## 7. Firebase configuration changes (proposed; none applied)

| Item | Change | Approval |
|---|---|---|
| Firestore / Storage rules | **None.** The D1/D2 Pinyin blocks (already live on Staging since D2.5) cover D3: anonymous `get` of the manifest, teacher-only history, no client writes to either | — |
| Functions | deploy codebase `pinyin` (3 functions, `australia-southeast1`, `maxInstances` 2/2/5, 256 MiB) from the Vocabulary Library branch `claude/pinyin-functions`, using `firebase.pinyin-functions.json`. The default codebase is untouched | ⚑ owner (Staging first) |
| Recorder page CSP | `media-src` adds `https://firebasestorage.googleapis.com` (published previews); `connect-src` adds `https://*.cloudfunctions.net https://*.run.app` (same as the other admin pages) | part of the D3 preview |
| Hosting headers | none beyond set A | — |
| Bucket CORS | none: published audio plays through `<audio>` (no CORS needed); drafts already use the D2.5 entry | — |
| Production | nothing yet (rules merge, Functions, CORS and set A are separate approvals, D3.5) | ⚑ |
