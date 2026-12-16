# Pinyin v0.1 — Phase D1: Architecture, Data Model & Security Design

**Status: PROPOSAL** (4 Dec 2026). D1 is design only. **Updated in D2 (local):** draft cache `private, no-store`; teachers may read *not-found* for their own new version or object (needed for retries; non-teachers are still denied); offline timeouts. The rules files in this folder include these changes.
- Nothing here is deployed.
- No Firestore documents were written, no Storage objects uploaded, no rules, Functions, Auth or Hosting headers changed.
- **D2 (cloud drafts) and D3 (publication, history, rollback) need separate owner approval.**

**Companion files (this folder):**

| File | What it is |
|---|---|
| `firestore.pinyin-block.rules` | the Firestore rules to add |
| `storage.pinyin-block.rules` | the Storage rules to add |
| `firestore.production.proposed.rules` | the deployed Production Firestore ruleset `17af1788` plus the Pinyin block |
| `storage.production.proposed.rules` | the deployed Production Storage ruleset `fd474066` plus the Pinyin block |
| `rules-check.emulator.mjs`, `firebase.emulator.json` | local emulator check, **6/6 passing**, demo project only |
| `firebase.hosting-default.A-recorder.proposed.json` | Hosting header change set A |
| `hosting-B-units-pdf.delta.json` | Hosting header change set B |

Format decision: **WebM/Opus** (`docs/PINYIN.md` §1A).

---

## 1. Current repository and deployed-environment inventory (verified 4 Dec 2026, read-only)

| Item | State |
|---|---|
| Website `origin/production` | `e01aae7` (shared standards acceptance, docs only). Pinyin branch `claude/pinyin-phase-c-staging` @ `41e292e`+ (this D1 work), based on `cd1c2ee`; the only difference from `e01aae7` is one docs line |
| Vocabulary Library `origin/main` | `980485b` (shared standards hub; docs only since `e589848`). `firestore.rules` on `main` **equals** deployed Production Firestore `17af1788`. `storage.rules` on `main` is **behind** deployed Production Storage `fd474066` (missing the `units/` worked-examples clause): **never deploy it as-is** |
| Deployed rules | Production Firestore `17af1788` (25 Nov), Production Storage `fd474066` (8 Sep); Staging Firestore `461278e1` (25 Nov; differs: Feedback clauses, no Speaking/Journey config); Staging Storage `c3f4007d` (18 Nov; only the `vocabulary/` clause). Snapshots: workspace `outputs/pinyin-phase-d1/evidence/deployed-rules/` |
| Functions (v2) | Production: 16, incl. `publishPublicUnit`, `unpublishPublicUnit`, `publishJourney`, `saveJourney`, `setActiveAcademicYear`, `generateVocabularyImage`, live-session functions (`australia-southeast1`; `read/saveUnitLibraryOrder` in `us-central1`). Staging: 23 (adds Bingo and Feedback; lacks `generateVocabularyImage` and `setActiveAcademicYear`). **The Functions source is split** (standards §8): Production source is `27ffd1d` + `e399672`; the Staging working source is an uncommitted folder |
| Teacher authorisation | Google sign-in; `authorizedTeachers/{uid}.active == true` with a verified email (`isAuthorisedTeacher()` in both rulesets; `assertAuthorisedTeacher` in the website; `teacher()` in the Functions). Clients cannot write `authorizedTeachers` |
| Teacher Voice (existing) | `vocabularyTeacherVoices/{setId}--{itemId}` (public get) holding a **token download URL**; objects at `vocabulary/{set}/{item}/teacher-voice-{rev}` (public read by rules). Saving deletes the previous object: **not reused** |
| Buckets | both `australia-southeast1`; CORS is **GET only for `https://themandarinroom.github.io`** |
| Firebase Storage delivery | supports HTTP range requests (**206 Partial Content** verified on a Teacher Voice object). The Hosting preview did not (200 only) |
| Open PRs | none (website, Vocabulary Library) |

---

## 2. Firestore data model

### 2.1 Design comparison

| Option | Drafts | Publication | Verdict |
|---|---|---|---|
| A. Shared drafts, one doc per slot (`pinyinRecordings/{slotId}`) | all teachers edit the same 46 drafts | manifest | simple, but **breaks the accepted account isolation** and lets teachers overwrite each other |
| B. One doc per chart per teacher (`pinyinDrafts/{uid}/charts/initials` with 46 entries) | 1 read to load | manifest | rules must validate up to 46 nested entries (the expression limit, already hit for Units); every save rewrites the whole doc |
| **C. Private per-teacher, one doc per slot + immutable version registry + one manifest per chart + immutable history** | `pinyinDrafts/{uid}/slots/{slotId}` | `pinyinPublished/{chartId}` + `pinyinPublications/{chartId}--r{n}` | **Recommended:** isolation by path, simple per-document rules, cheap saves, and one read for students |

### 2.2 Collections (recommended)

```text
pinyinAudioVersions/{versionId}          immutable registry of every uploaded object (owner-readable)
pinyinDrafts/{uid}/slots/{slotId}        private current draft per slot, per teacher
pinyinPublished/{chartId}                live chart manifest (public get)        ← written only by Functions
pinyinPublications/{chartId}--r{n}       immutable publication history (teachers) ← written only by Functions
```

- **IDs come from the accepted registry.** `slotId` is the accepted stable ID (`initials--b--initial` …). `chartId` ∈ {`initials`} now; Finals and Tones are added by extending `validPinyinChart` (and the role list, e.g. `tone`) when their registries exist. There is no second content list.
- **Version IDs:** `versionId` = `v{13-digit ms}-{8 hex random}`, created by the client per take. The random part prevents collisions between two computers.

**Example: `pinyinAudioVersions/v1764830000000-3fa9c2d1`**

```json
{"schemaVersion":1,"versionId":"v1764830000000-3fa9c2d1","chartId":"initials","slotId":"initials--b--initial",
 "storagePath":"pinyin/initials/initials--b--initial/v1764830000000-3fa9c2d1.webm",
 "mimeType":"audio/webm;codecs=opus","container":"webm","codec":"opus","sizeBytes":12011,"durationMs":1532,
 "ownerUid":"<uid>","createdAt":"<request.time>"}
```

**Example: `pinyinDrafts/{uid}/slots/initials--b--initial`**

```json
{"schemaVersion":1,"chartId":"initials","slotId":"initials--b--initial","versionId":"v1764830000000-3fa9c2d1",
 "storagePath":"pinyin/initials/initials--b--initial/v1764830000000-3fa9c2d1.webm",
 "mimeType":"audio/webm;codecs=opus","container":"webm","codec":"opus","sizeBytes":12011,"durationMs":1532,
 "contentVersion":"initials-v1","ownerUid":"<uid>","updatedAt":"<request.time>"}
```

**Example: `pinyinPublished/initials`** (about 46 × 330 B ≈ 15 KB; one document)

```json
{"schemaVersion":1,"chartId":"initials","contentVersion":"initials-v1","revision":3,"slotCount":46,
 "publishedAt":"<server time>","publishedBy":"<uid>","action":"publish",
 "recordings":{"initials--b--initial":{"versionId":"v1764830000000-3fa9c2d1","url":"https://firebasestorage.googleapis.com/v0/b/<bucket>/o/pinyin%2F…webm?alt=media&token=<published token>",
   "mimeType":"audio/webm;codecs=opus","durationMs":1532,"sizeBytes":12011,"ownerUid":"<uid>"}, "…": "45 more"}}
```

**`pinyinPublications/initials--r3`:** the same content as the manifest above, plus `note`, `sourceRevision` (for a restore) and `changedSlots`. Never edited.

**Fields required by the brief, and where they live:**
- stable content ID: `slotId`;
- category: `chartId`;
- symbol and role: inside the `slotId`, with the role also in the registry;
- draft and published references: separate documents;
- MIME type, container, codec, duration and size: on every version, draft and manifest entry;
- creation and update times: `createdAt`, `updatedAt`, `publishedAt`;
- ownership: `ownerUid` (and the uid in the draft path);
- content version: `contentVersion`;
- schema version: `schemaVersion`.

---

## 3. Storage paths and object metadata

- **Path:** `pinyin/{chartId}/{slotId}/{versionId}.webm`. Staging and Production are separate buckets (`the-mandarin-room-staging…`, `the-mandarin-room…`), so there is no environment prefix and no cross-environment references.
- **Metadata set at upload:**
  - `contentType`: the **recorder's actual type**, validated as `audio/webm` or `audio/webm;codecs=opus`;
  - `cacheControl: private, no-store`. **D2 change:** the emulator check showed that a long-lived `private` cache let a second teacher on the same browser get the first teacher's draft from the HTTP cache without reaching the rules;
  - `customMetadata {ownerUid, slotId, versionId, durationMs, container:'webm', codec:'opus', recorder:'pinyin-recorder/1'}`.
- **At publication** (Function, Admin SDK): `cacheControl` becomes `public, max-age=31536000, immutable`, and the download token is replaced with a fresh one (§7.3).
- **Immutable:**
  - rules allow `create` only when the object does not exist (`resource == null`);
  - no client update or delete;
  - a new take is always a new object, so **replacing a draft never touches a published object**.
- **Byte ranges and Content-Type:** Firebase Storage serves 206 range responses (verified) and the stored `contentType`, so `.webm` plays as `audio/webm`.
- **Validation:**
  - rules check the size (1 B – 1 MiB), content type, file name pattern and owner;
  - the client (D2.1) checks the bytes: the EBML magic `1A45DFA3`, DocType `webm`, codec `A_OPUS` and `OpusHead`;
  - the Function re-checks the metadata at publication.

---

## 4. Draft ownership and authorisation

| Action | Who | Enforced by |
|---|---|---|
| Create and replace own drafts; upload own audio versions | any **authorised teacher**, for **their own** uid | Firestore rules (`request.auth.uid == uid`, the `getAfter` owner and slot match); Storage rules (`metadata.ownerUid == auth.uid`, create-only) |
| Read own drafts and own audio | the owner only | rules (`resource.metadata.ownerUid` / path uid) |
| Read **another teacher's** drafts | **nobody** in v0.1 (owner decision 1 to change) | rules |
| Delete a draft (the pointer only) | the owner | rules; objects and versions are never deleted by clients |
| **Publish** the chart | any authorised teacher (the approved model), from **their own** drafts plus the current publication | callable **`publishPinyinChart`** (Admin SDK) checks `authorizedTeachers`; rules deny client writes |
| **Restore** an earlier publication | any authorised teacher | callable **`restorePinyinPublication`** |
| Read the published chart | everyone (students): one `get`; audio through published token URLs | rules (`get` only, no `list`) |

**Private drafts and the shared chart.**
- Drafts are private workspaces. The **published chart is shared**: one manifest per chart.
- A publication takes the current manifest and replaces the slots the publisher selects with **their own** drafts. So two teachers can contribute different slots over time, and nobody can publish someone else's unpublished draft.
- The manifest records `ownerUid` per slot, for audit.

---

## 5. Recording upload and replacement sequence (D2)

```mermaid
sequenceDiagram
  participant T as Teacher (recorder page)
  participant S as Firebase Storage
  participant F as Firestore
  T->>T: Record → Stop → validate bytes (WebM/Opus, 0.3–10 s, ≤1 MiB)
  T->>T: versionId = v{ms}-{rand}; keep take in memory
  T->>S: create pinyin/initials/{slot}/{versionId}.webm (resumable; metadata.ownerUid=uid)
  alt upload fails / interrupted
    S-->>T: error → stay on slot, keep take, "Retry"
  end
  T->>F: batch { create pinyinAudioVersions/{versionId}; set pinyinDrafts/{uid}/slots/{slot} → versionId }
  alt metadata write fails
    F-->>T: error → stay, keep take; Retry re-runs ONLY the batch (object exists: getMetadata ok)
  end
  T->>T: only now: Save & Next advances (no autoplay)
```

**Retry and resume rules:**
1. A retry reuses the same `versionId`. If `getMetadata` shows the object already exists (an earlier attempt succeeded), the upload is skipped.
2. If the version doc already exists, only the draft pointer is set.
3. A failed save always keeps the take on the current slot.
4. Signing in on another computer loads `pinyinDrafts/{uid}/slots` (46 reads), so progress resumes.
5. **Status labels in the UI:**
   - *Unsaved (this page)*: a take in memory;
   - *Cloud draft*: saved to the teacher's draft;
   - *Published r{n}*: from the manifest;
   - *Draft differs from published*.
6. **Local drafts:** the IndexedDB local drafts from Phase C are not migrated. They are not shown in the cloud workflow (owner decision 4).

---

## 6. Publication and rollback sequence (D3)

```mermaid
sequenceDiagram
  participant T as Teacher
  participant P as publishPinyinChart (Function, Admin SDK)
  participant F as Firestore
  participant S as Storage
  T->>T: review screen: diff (new / replaced / unchanged), blockers, confirm
  T->>P: {chartId, expectedRevision, slots:[slotIds to take from MY drafts]}
  P->>F: authorizedTeachers/{uid}.active? email verified?
  P->>F: read my drafts + their pinyinAudioVersions (owner == uid, same slot)
  P->>F: read current pinyinPublished/{chartId} (revision == expectedRevision?)
  P->>P: compose = current ∪ selected drafts; completeness = all 46 registry slots (first publication)
  P->>S: getMetadata for every NEW version (exists, contentType webm/opus, size, ownerUid)
  P->>S: new versions: set public cacheControl + fresh download token
  P->>F: transaction { re-check revision; create pinyinPublications/{chartId}--r{n+1}; set pinyinPublished/{chartId} }
  alt transaction fails
    P->>S: best-effort: remove the new tokens (audit catches leftovers)
  end
  P-->>T: {revision n+1}
```

- **Atomic switch:** students read one document, written in one transaction, so a partially published chart can't be observed.
- **Retention:** the previous manifest stays in history, and its objects and tokens are never removed.
- **Rollback:** `restorePinyinPublication({chartId, fromRevision k, expectedRevision n})` checks that every object in r{k} still exists, then writes r{n+1} as a copy of r{k} (`action:'restore'`).
- **Replacing a single recording:** publish with `slots:[thatSlot]`. The other 45 entries are carried over unchanged, so students hear the old recording until the switch and the new one after it.

**Is a trusted Function required? Yes.**
- Firestore rules cannot read Storage, so they cannot prove that objects exist.
- Rules allow at most 10–20 document reads per request, so they cannot check 46 references.
- The client cannot be trusted for completeness.
- Client writes to the manifest and history are therefore denied (`write: if false`). Publication follows the existing `publishPublicUnit` pattern: callable, `australia-southeast1`, `maxInstances 2`, an expected-revision transaction.

---

## 7. Security rules

### 7.1 Exact proposals
`firestore.pinyin-block.rules` and `storage.pinyin-block.rules`, merged into the **live** Production rulesets as `*.production.proposed.rules`.
- The merge is **additive only**: 54 and 18 lines added, no existing line changed. Vocabulary, Teacher Voice, Units, Journey, Speaking and live-game permissions are unchanged.
- **Staging:** the same blocks are appended to the **live Staging** rulesets (`461278e1`, `c3f4007d`), fetched fresh at deploy time. The Staging Storage ruleset already defines `isAuthorisedTeacher()`.

### 7.2 Emulator check (local, demo project) — 6/6 pass
`rules-check.emulator.mjs`:
- anonymous users may only `get` the manifest;
- the atomic version + draft save;
- immutability;
- owner-only access; a teacher cannot write into, or point at, another teacher's version;
- non-teacher and anonymous writes denied;
- MP4, wrong path, oversize and a missing version refused;
- manifest and history are not client-writable;
- Storage: create-only (**the emulator showed a create-only rule alone allowed a second upload to the same path, so `resource == null` was added**), owner reads only, no delete, MP4, oversize and bad names refused;
- regression spot checks (Teacher Voice, Units, worked examples).

The full matrix for D2 and D3 is in §11.

### 7.3 Download-token URLs: assessment
- **Firebase download-token URLs bypass Storage rules.** Anyone with the URL can fetch the object, permanently, until the token is revoked.
- Objects uploaded through the Firebase Web SDK **receive a token at upload** (confirmed in the D2 emulator probe: the upload response contains `downloadTokens`). The token is returned to the uploading client and stored in object metadata (readable only by the owner, under these rules).
- **Proposed protections:**
  1. drafts never store or expose a URL (draft docs hold only `storagePath`);
  2. teachers preview drafts with the rules-enforced SDK (`getBlob`), not `getDownloadURL`;
  3. **at publication the Function replaces the token with a fresh one**, so a token seen at upload never works for published audio;
  4. **optional hardening ⚑:** a Storage `onObjectFinalized` Function (`stripPinyinUploadToken`) removes the upload token from every new `pinyin/**` object. Draft audio then has **no** working token URL at all until it is published.
- Residual risk without (4): a draft's upload token exists in metadata and is known only to the uploading browser. It is not guessable and never stored.

### 7.4 Reading drafts in the browser
- `getBlob` from themandarinroom.au needs **bucket CORS** for that origin; today only github.io is allowed.
- **Options ⚑:**
  - (a) the owner adds GET CORS for `https://themandarinroom.au`, `https://the-mandarin-room.web.app` and, on Staging, the preview or localhost origins;
  - (b) a callable `getPinyinDraftAudio` returns the bytes after an owner check (no CORS, one more Function).
- **Recommended: (a)**, Staging first.
- Uploads from the website origin are expected to work without bucket CORS (Firebase upload endpoint), **to be verified on Staging in D2**.

---

## 8. Proposed Firebase Functions (D3; optional one in D2)

| Function | Type | Purpose |
|---|---|---|
| `publishPinyinChart` | callable, `australia-southeast1` | §6 publish; completeness, metadata and object checks; token and cache; atomic write |
| `restorePinyinPublication` | callable | rollback to an earlier revision |
| `stripPinyinUploadToken` ⚑ | Storage trigger (`pinyin/**`) | optional draft token hardening (§7.3) |
| `getPinyinDraftAudio` ⚑ | callable | only if CORS option (a) is rejected |

- **Slot list for the Function:** a JSON copy of the 46 slot IDs, generated from `dist/pinyin/initials-content.mjs` and **checked by a test** against the registry (like the topics taxonomy copy). The content registry stays the only edited source.
- **Source and deploy:**
  - Functions live in the Vocabulary Library Functions source, which is currently split (standards §8). **Deploy only these functions by name** (`--only functions:publishPinyinChart,...`) from the canonical Production source, so no other function is replaced from a different source ⚑.
  - Staging first.

---

## 9. Hosting headers (Option A, final proposal)

**Set A: recorder** (`firebase.hosting-default.A-recorder.proposed.json`)
- Changes:
  - `html` is removed from the broad asset rule;
  - one explicit regex rule covers the 5 existing HTML documents (`index`, `unit-management`, `journey-admin`, `unit-publication`, `units/index`) with exactly today's headers;
  - `/pinyin-recorder.html` gets its own rule with `microphone=(self)`, plus nosniff, Referrer-Policy, `frame-ancestors 'none'` and `X-Frame-Options: DENY`;
  - the recorder joins the `noindex` rule.
- Tests prove every served path gets **at most one rule per header key**, and that only the recorder may use the microphone.
- **Set A does not touch the `/units/` directory URL or the PDF**: they stay exactly as today.

**Set B: pre-existing gaps, a separate decision** (`hosting-B-units-pdf.delta.json`)
- Adds the security headers to `/units` and `/units/`, and adds `pdf` to the asset rule.
- **PDF effect:** the PDF opens as a top-level page (`target=_blank`), so framing headers don't affect viewing or printing. Only embedding it in a frame would be blocked, which no page does today.

**Recorder page CSP (in the HTML, D2):**
- keep `media-src 'self' blob:`; add `https://firebasestorage.googleapis.com` to preview published audio;
- `connect-src` already allows `https://*.googleapis.com` (Firestore and Storage);
- Function calls are covered by the existing `*.cloudfunctions.net` / `*.run.app` pattern on other admin pages: add them.

**Verification after a future approved deploy:**
1. `curl -I` on every HTML document, an asset and the recorder;
2. record in Chrome on the Staging preview **with a Production-like header config** (the current preview config sends no Permissions-Policy);
3. confirm student pages send `microphone=()`.

---

## 10. Classroom performance (Phase E playback; design now)

**Chart load:**
- **one** anonymous Firestore REST `get` of `pinyinPublished/initials` per chart load (≈15 KB);
- no listeners, no list queries;
- a new publication appears on the next load or refresh.

**Audio:**
- **on demand**: the first tap creates `new Audio(url)`; nothing is preloaded;
- one active audio at a time (generation guard, as in the existing listening-core player);
- rapid taps restart the same element instead of overlapping;
- URLs are version-specific and `public, max-age=31536000, immutable`, so repeat taps hit the browser cache and a replacement automatically gets a new URL (no cache-busting needed).

**20 iPads per lesson (estimate):**

| Item | Estimate |
|---|---|
| Manifest reads | 20 per chart load |
| Audio, worst case (every device plays all 46) | 46 × ~15 KB ≈ 0.7 MB per device, **≈ 14 MB per class**; typically far less |
| Storage downloads | ≤ 920 GETs |
| Cost | negligible (cents per month at Blaze rates: egress about $0.12/GB, about $0.004 per 10k GETs) |

**Teacher recording all 46:**
- 46 uploads (≈ 0.7 MB);
- about 92 Firestore writes;
- about 140 rule-evaluation reads;
- 46 reads to resume on another computer.

**Publication:** about 100 reads, 2 writes and up to 46 Storage metadata updates.

**Storage size:** about 0.7 MB per complete chart; with retakes and history, well under 20 MB a year for Initials.

**Free and daily quotas:** far above these numbers. Firestore alone allows 50,000 reads and 20,000 writes a day before charges.

---

## 11. Emulator security test matrix (D2/D3 must pass all; ✓ allow, ✗ deny)

| Operation | Anonymous | Signed-in non-teacher | Teacher (owner) | Other teacher | Function (Admin) |
|---|---|---|---|---|---|
| get `pinyinPublished/initials` | ✓ | ✓ | ✓ | ✓ | ✓ |
| list `pinyinPublished` | ✗ | ✗ | ✗ | ✗ | ✓ |
| write `pinyinPublished` / `pinyinPublications` | ✗ | ✗ | ✗ | ✗ | ✓ |
| read `pinyinPublications` | ✗ | ✗ | ✓ | ✓ | ✓ |
| create own version + draft (valid WebM/Opus) | ✗ | ✗ | ✓ | — | ✓ |
| version: update / delete | ✗ | ✗ | ✗ | ✗ | ✓ (audit script only) |
| read own drafts and versions | ✗ | ✗ | ✓ | ✗ | ✓ |
| draft → another teacher's version | — | — | ✗ | ✗ | — |
| draft: MP4, wrong path, oversize, missing version | ✗ | ✗ | ✗ | ✗ | — |
| delete own draft pointer | ✗ | ✗ | ✓ | ✗ | ✓ |
| Storage create (new path, own uid, webm ≤ 1 MiB) | ✗ | ✗ | ✓ | — | ✓ |
| Storage overwrite existing / delete | ✗ | ✗ | ✗ | ✗ | ✓ (audit script only) |
| Storage read without token | ✗ | ✗ | ✓ own | ✗ | ✓ |
| Published token URL (after publish) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `publishPinyinChart` (callable) | ✗ unauthenticated | ✗ permission-denied | ✓ valid / ✗ incomplete, stale revision, missing object, foreign draft | ✓ for own drafts | — |
| `restorePinyinPublication` | ✗ | ✗ | ✓ (objects present) / ✗ (missing object, stale revision) | ✓ | — |
| Regression: Vocabulary, Teacher Voice, Units, Journey, Speaking, live games | unchanged (re-run the existing emulator suites against the merged rules) | | | | |

---

## 12. Failure recovery and orphan handling

| Failure | Behaviour |
|---|---|
| Upload interrupted | resumable upload; on error stay on the slot, keep the take, Retry |
| Offline (no response) | **D2:** Storage SDK retry windows are shortened (upload 30 s, other operations 20 s); the existence check and commit have explicit 20 s timeouts, so the teacher gets a clear error instead of an endless "Saving…" |
| Upload OK, Firestore batch fails | the object exists; Retry runs only the batch (same `versionId`). If abandoned, it becomes an orphan (type 1) |
| Version created, draft pointer not set | impossible: one batch |
| Publication transaction fails | no change for students; the Function removes new tokens (best effort); the audit flags leftovers (type 3) |
| Concurrent publish | the `expectedRevision` check makes one fail with "Publication changed. Reload" |
| Object deleted outside the app | publish and restore refuse ("missing object"); the audit flags it |

**Orphan detection (owner-run Node script, Phase D3 or G; dry-run by default):**
- **Type 1:** a Storage object with no version doc.
- **Type 2:** a version not referenced by any draft, the manifest or any history revision (superseded takes).
- **Type 3:** an object with a public token that no manifest or history entry references.

**Controlled cleanup:**
- only by an explicit `--delete` flag;
- only for types 1 and 2 older than 30 days;
- **never** anything referenced by history;
- writes a deletion log;
- run Staging first.

**No browser ever deletes objects or versions.**

---

## 13. Backup readiness (Phase G)

The model is exportable without change:
- objects, plus `pinyinAudioVersions` (slot ID, owner, MIME/codec, duration, size), current drafts, `pinyinPublished` and every `pinyinPublications` revision;
- a future `pinyin-audio-backup.zip`: `manifest.json` plus `audio/{chartId}/{slotId}/{versionId}.webm`, with SHA-256 per file;
- import recreates versions and drafts only, **never a publication** (Phase A §H).

---

## 14. D2 and D3 implementation plans (each step needs approval where marked ⚑)

**D2: Cloud drafts**

| Step | Content | Gate |
|---|---|---|
| D2.1 | **Format enforcement in the recorder:** require WebM/Opus (`MediaRecorder.isTypeSupported('audio/webm;codecs=opus')`); otherwise show "Use Chrome to record Pinyin" and do not record. Validate the bytes (EBML/DocType `webm`/`A_OPUS`) before saving. Tests | local |
| D2.2 | `createFirebaseDraftStore(uid)` implementing `DraftStore` (+ `listVersions`, `publishedStatus`): resumable upload with metadata, the batch, retry and resume, `getBlob` preview. Unit tests with fakes | local |
| D2.3 | UI: Unsaved / Cloud draft / Published labels; resume across computers; the local IndexedDB store leaves the main flow (not migrated); the CSP update | local |
| D2.4 | Emulator suite in the Vocabulary Library repo (the full §11 draft rows + regressions) | local |
| D2.5 ⚑ | **Staging rules deploy** (append to live Staging rulesets); **Staging bucket CORS** (owner, gcloud) | owner approval |
| D2.6 ⚑ | Staging Hosting preview with **set A headers** (a Production-like config); verify headers; record, save, resume on a second computer; failure tests | owner approval |
| D2.7 | Owner acceptance on Staging | owner |

**D3: Publication, history, rollback**

| Step | Content | Gate |
|---|---|---|
| D3.1 | Functions `publishPinyinChart` and `restorePinyinPublication` (+ optional `stripPinyinUploadToken`), the slot JSON copy with its consistency test, Functions emulator tests | local |
| D3.2 | Publication UI: review diff, blockers (all 46 for r1), confirm; history list; restore | local |
| D3.3 | Orphan audit script (dry-run) | local |
| D3.4 ⚑ | Deploy the Functions **by name** to Staging; end-to-end publish and rollback on Staging | owner approval |
| D3.5 ⚑ | Production: rules (merge into live), CORS, Functions by name, Hosting (set A; set B separately) | separate approvals |
| → Phase E | student playback from the manifest; physical iPad 7 and 9 acceptance (incl. the deferred iPad 7 audio); then switch `INITIALS_CHART_AVAILABLE` on | approvals |

---

## 15. Risks, unresolved decisions and approval boundaries

**Risks**
1. The Functions source is split across locations: deploying by name from the wrong source could replace other functions. Mitigation: deploy only the named Pinyin functions, after verifying the source.
2. The repository `storage.rules` is stale: always merge into the **live** ruleset (done here for the proposal).
3. Without the optional token hardening, draft objects carry an unused upload token (§7.3).
4. The iPad 7 WebM/Opus playback is still unverified (deferred to Phase E).
5. Cross-origin upload from themandarinroom.au without bucket CORS is unverified until D2 on Staging.
6. The Staging preview headers are permissive; set A must be verified with a Production-like config.

**Owner decisions**
1. Private drafts per teacher (recommended) vs. read access for other teachers.
2. Optional `stripPinyinUploadToken` hardening (recommended: yes).
3. Draft preview: bucket CORS (recommended) vs. a callable.
4. What to do with Phase C local drafts: leave them unused (recommended) or offer a manual upload.
5. Hosting set A, and separately set B.
6. The Functions deploy source and procedure.

**Not done in D1 (boundary)**
- no rules, Functions, CORS, Auth or Hosting changes;
- no Firestore writes;
- no Storage uploads;
- no deployments;
- no push;
- the Production gates remain closed.

The only executions were read-only GETs against Firebase and local emulator runs with a `demo-` project.
