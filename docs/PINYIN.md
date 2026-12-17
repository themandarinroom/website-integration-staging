# Pinyin Interactive Learning Module (v0.1)

**Owner document** for the website's Pinyin module: the student Initials chart, the teacher recording page (Pinyin Management), their release gates and the planned Firebase integration. It is part of the Shared Development Standards v1.0 (hub: Vocabulary Library `docs/PROJECT_STANDARDS.md`).

## 1. Milestones and acceptance record

| Date | Milestone | Commit / environment | Result |
|---|---|---|---|
| 25 Nov 2026 | Phase A: architecture and preflight | report only | Accepted by the owner |
| 25–26 Nov 2026 | Phase B: student Initials chart and navigation | `e9389ad` (branch `claude/pinyin-initials-on-topics-v1.1`, base `9bb4034`) | Staging preview channel `pinyin-initials` (the-mandarin-room-staging), deployed 26 Nov 2026 |
| **28 Nov 2026** | **Phase B: Staging Accepted** | accepted preview commit **`e9389ad`**, channel **`pinyin-initials`** | **Owner acceptance: PASS** (owner's confirmation; no device measurements are recorded here) |
| 1 Dec 2026 | Phase C: teacher recording, local drafts | branch `claude/pinyin-phase-c` (Phase B replayed onto `4de9778` as `9a5c30a` and `fe9d60a`, then Phase C) | Local only: not pushed, not deployed |
| **4 Dec 2026** | **Phase C: Local Recording Accepted** | `b0c7646`, local review (`dev/serve.mjs`, owner's own browser with a real microphone) | **Owner acceptance: PASS on all 12 checks** (§1.1). Not pushed, not deployed |
| 4 Dec 2026 | Phase C: isolated Staging preview | branch `claude/pinyin-phase-c-staging` (rebased onto `cd1c2ee`; deployed payload = `dist/` of `1da82ce` + temporary `/__audio-test/`), channel **`pinyin-recorder`**, expires 18 Dec 2026 | Deployed; owner verification pending. The preview sends no Permissions-Policy (permissive): recording there does **not** verify the Option A headers |
| 4 Dec 2026 | Phase C: local drafts separated per teacher account | branch `claude/pinyin-phase-c-staging`, `2f6c34c` | Owner-approved fix; **redeployed to `pinyin-recorder`** (version `50417b8e58c2f58d`, expires 18 Dec 2026); owner verification pending |
| **4 Dec 2026** | **Phase C: OWNER ACCEPTED** (final) | recorder build `2f6c34c`; records `4ad6dc0`, `41e292e` | **Accepted**; iPad 7 audio test deferred to Phase E (§1.3). Phase D started with **D1** (architecture and security design only) |
| 4 Dec 2026 | Phase D1: architecture, data model and security design | `docs/proposals/pinyin-phase-d/` | Proposal only; emulator rules check 6/6 (demo project); nothing deployed. **D2 needs owner approval** |
| 4 Dec 2026 | Phase D2 (local): WebM/Opus enforcement + cloud drafts | `dist/pinyin-recorder/cloud-draft-store.mjs`; recorder page uses private cloud drafts | Local only. 190 unit tests; emulator rules 6/6; **end-to-end against local emulators 17/17** (real SDK, proposed rules, demo project); local regression 41/41. Nothing deployed. **Staging (rules, CORS, preview) needs approval** |
| 4 Dec 2026 | Phase D2.5: Pinyin rules + bucket CORS on **Staging** | Firestore `2d2bab3b`, Storage `0de770e6` (appended to the live `461278e1` / `c3f4007d`); CORS GET for the `pinyin-recorder` preview origin | Owner approved. Live sources equal `docs/proposals/pinyin-phase-d/staging-deployed/`. Production rules unchanged. No Pinyin data written. D2.6 preview next (needs approval) |
| 4 Dec 2026 | Phase D2.6: Staging preview with cloud drafts | `dist/` of `641417b` on channel **`pinyin-recorder`** (same URL; expires 18 Dec 2026), header **set A** | Owner approved. 71/71 served files byte-identical; only this channel changed; the Phase C `/__audio-test/` removed |
| 6 Dec 2026 | **Phase D2: OWNER ACCEPTED** | `641417b` | D2.7 physical acceptance: 7 PASS, 0 FAIL, 2 N/A (§1.4) |
| 6 Dec 2026 | **Phase D2.8: OWNER ACCEPTED** (iPad 9 Safari cloud recording) | fix `75d07d0` (D3 branch: `ea86a0d`); preview `pinyin-recorder` | Save FAIL on `641417b`, then Save, iPad playback and MacBook playback PASS on `75d07d0`. iPad 9 Safari verified. Mac Safari unverified. Closed (§1.5) |
| 6 Dec 2026 | Phase D3 (local): Review & Publish, publication history, rollback | website: `review-model.mjs`, `review-ui.mjs`; Functions: Vocabulary Library branch `claude/pinyin-functions` (`functions-pinyin/`, codebase `pinyin`) | Local only: website 201 tests; Functions 21 unit + **32 emulator** checks; **Review & Publish browser 27/27** (emulators); D2 regressions rules 6/6, cloud 17/17, local 41/41. Nothing deployed, nothing published. Design: `docs/proposals/pinyin-phase-d/PHASE-D3-PUBLICATION.md` |
| 6 Dec 2026 | **Phase D3: owner's formal Staging deployment approval** | D3.4a Functions + IAM, D3.4b preview `pinyin-publish` + CORS + Auth, test-data Option A (dedicated test teacher account on the shared Staging chart), requirements S1–S6 | Approved; Production, push/merge, rules changes, owner-recording publication, migration and Phase E excluded |
| **6 Dec 2026** | **Phase D3: STAGING DEPLOYED, AWAITING OWNER ACCEPTANCE** | Functions VL `claude/pinyin-functions` `8585520` (revisions `publishpinyinchart-00001-xik`, `restorepinyinpublication-00001-jat`, `strippinyinuploadtoken-00001-nuc`); website `3858844` on channel **`pinyin-publish`** (expires 20 Dec 2026) | Developer checks A01–A03, A05–A16 PASS on real Staging (synthetic audio; Staging chart now r7). A04, A17 (save) and A18 (iPad 9) PENDING OWNER TEST (§6A) |
| **6 Dec 2026** | **Phase D3: CORE WORKFLOWS OWNER VERIFIED; FINAL CLOSEOUT PENDING** | Owner physical-device acceptance on `pinyin-recorder` (`75d07d0`) and `pinyin-publish` (`3858844`) | **9 PASS, 0 FAIL, 2 N/A** (§6A.2). Missing iPad Review & Publish: the iPad was on the D2.8 URL (owner screenshot); the D3 page on the iPad and iPad publication are still unverified. D3.6 refinement: local only (§6A.3) |
| 6 Dec 2026 | Phase D3.6: `pinyin-publish` redeployed (owner approved) | `dist/` of **`d51dcbf`** (wording only), Hosting version `a053e725182db314`, header set A, same URL; expires 20 Dec 2026 21:17 | 73/73 served files identical. `pinyin-recorder` (D2.8) unchanged 71/71. CLI pruned one stale Auth domain (expired `homepage-redesign` channel), restored. CORS, Functions, IAM, rules and Production unchanged. Live: "Active publication: r8", slot labels Published / Cloud draft |
| 16 Dec 2026 | Phase D3.6: owner clarification; missing-interface investigation **CLOSED** | Read-only check of live Staging | The owner confirms the missing iPad 9 Review & Publish was caused by opening the wrong preview (D2.8 `pinyin-recorder`), **not an application defect**. No layout or device-specific change. B3/B4 stay **N/A**: no publish or restore request since 6 Dec 21:00 AEDT; live chart still **r8**. Both previews expire **20 Dec 2026** |
| 16 Dec 2026 | Phase D3.6: **retrospective owner confirmation** of B3, B4, B5 | Owner statement (no date, revision or evidence supplied) | Consolidated **owner-confirmed** result: **11 PASS, 0 FAIL, 0 N/A** (§6A.2a). The original 9 PASS / 2 N/A record is preserved. **Server evidence does not corroborate B4/B5**: no revision after r8, and no publish request from Safari or an iPad in the retained logs |
| **16 Dec 2026** | **Phase D3: OWNER ACCEPTED; CLOSED** | Owner decision: close on the owner's confirmation | Consolidated **11 PASS, 0 FAIL, 0 N/A** (owner-confirmed). The B4/B5 server-evidence gap is recorded and accepted by the owner (§6A.2a). The owner's visual check of the D3.6 wording was not done; that wording was deployed and verified live by the developer. Phase E not started; it needs its own approval |
| 16 Dec 2026 | Pinyin home restructure: **Basics** and **Practice** | branch `claude/pinyin-home-basics-practice` (base `ca37f86`): `2dbd371` structure, `d26770b` illustrations, `573763b` label-free Basics art, `b6980d9` 1/2 and 1/3 widths; channel **`pinyin-home`** (expires 30 Dec 2026) | 239 unit tests; recorder browser 41/41; 79/79 served files identical; Auth domains unchanged (§6B) |
| **16 Dec 2026** | **Pinyin home: OWNER ACCEPTED on Staging; iPad 7/9 deferred** | preview `pinyin-home` at **`b6980d9`** | **10 PASS, 0 FAIL, 1 N/A, 8 deferred** (§6B.1). The owner chose to skip the iPad tests for now; they are **not** passes. Not pushed; Production needs separate approval |
| 16 Dec 2026 | D3 owner decisions executed (D3 branch `62dd43f`; conflicts later resolved in `ca37f86`) | Staging admin operations; pushes; PRs | Expiries: `pinyin-publish` extended to **3 Jan 2027, 21:17 AEDT** (content unchanged); `pinyin-recorder` expires naturally 20 Dec. The stale `homepage-redesign` Auth domain had already been pruned by another session's CLI deploy, so no Auth write was made. The D3.6b test WebP was deleted (generation precondition, unreferenced). PRs: website#5 and vocabularylibrary#14 (§6A.5); merged by the owner 16 Dec as `2d4abe4` and `c413602` |
| **16 Dec 2026** | **Phase E — LOCAL IMPLEMENTATION COMPLETE, AWAITING PRE-DEPLOYMENT REVIEW** | Branch `claude/pinyin-phase-e-student-audio` (base `62dd43f`; synchronised with `production` `fc961b7` on 17 Dec), local only | Student audio on the Initials chart, from the active published manifest only. Unit and browser tests: §6C. Not pushed, not deployed |

### 1.1 Phase C local recording acceptance (owner, 4 Dec 2026)

All 12 checks reported **PASS** by the owner. This is the owner's own test with a real microphone; the browser, device and page used were not stated, and no measurements are recorded here.

1. Recording interface layout and experience are satisfactory (录音界面布局及操作体验满意).
2. Recording works after microphone permission is allowed.
3. Recorded the initial sound **b**.
4. Recorded the example word **爸爸**.
5. Preview played back clearly.
6. Re-record records again.
7. Save & Next moves to the next slot.
8. Previous returns to a recorded slot.
9. The Missing recordings filter works.
10. Skip moves to the next unrecorded slot.
11. Recordings remain after refreshing the page.
12. Recordings remain after closing and reopening the browser.

### 1.2 Phase C Staging acceptance (owner, 4 Dec 2026, build `2f6c34c`)

- Teacher recording on the `pinyin-recorder` preview: **A1–A7 PASS**. A8 (a second authorised teacher account) **N/A**, not tested.
- Audio playback, recorded **per format** (physical devices; test page `/__audio-test/`, synthetic voice recorded by the Pinyin recorder in Chrome):

| Device / browser | WebM/Opus | MP4/AAC |
|---|---|---|
| Mac Safari | PASS | FAIL |
| iPad 9 Safari | PASS | FAIL |
| Mac Chrome | overall playback PASS; individual format results not separately confirmed | (not separately confirmed) |
| iPad 7 Safari | **Deferred by Owner** (moved to Phase E physical-device acceptance) | **Deferred by Owner** |

- **WebM/Opus is the preferred candidate** for the standard recording format, subject to the iPad 7 test.
- The MP4/AAC failure is **not** treated as evidence that Safari cannot play MP4/AAC. A read-only investigation found:
  - the file is a fragmented MP4 with AAC-LC audio and is intact;
  - the Hosting preview never returns 206 byte ranges, while Firebase Storage does;
  - the cause is unconfirmed (workspace `outputs/pinyin-phase-c-staging/mp4-investigation/REPORT.md`).
- No transcoding, duplicate formats or recorder changes.

### 1.3 Phase C: OWNER ACCEPTED (final)

The owner accepted Phase C and approved proceeding to Phase D, **without** the iPad 7 audio test, which is deferred to Phase E. Evidence kept:

| Item | Value |
|---|---|
| Local recording acceptance | 12/12 PASS (4 Dec 2026; §1.1) |
| Staging teacher recording acceptance | A1–A7 PASS; A8 N/A (§1.2) |
| Automated tests at acceptance | 171/171 PASS |
| Deployment manifest verification | 79/79 byte-identical (`pinyin-recorder` preview) |
| Accepted recorder build | `2f6c34c` |
| Deployment record | `4ad6dc0` |
| Audio investigation record | `41e292e` (MP4/AAC investigation **archived**; no further MP4/AAC work or temporary Storage uploads) |
| iPad 7 Safari audio | **Deferred by Owner**, NOT passed; carried to Phase E physical-device acceptance |

The accepted student chart is the visual and functional baseline. Its files (`dist/pinyin/*`) are pinned by SHA-256 in `tests/pinyin-recorder.test.mjs`. Any change to them needs an explicit owner decision.

Nothing Pinyin-related has been released to Production. The Production build keeps both gates closed (§4).

### 1.4 Phase D2: OWNER ACCEPTED (6 Dec 2026)

**Accepted implementation:** `641417b`. **Environment:** the isolated `pinyin-recorder` Staging preview (header set A; Staging rules Firestore `2d2bab3b`, Storage `0de770e6`).

| D2.7 test | Result |
|---|---|
| 1. Teacher sign-in | PASS |
| 2. Recording and cloud upload | PASS |
| 3. Saved cloud audio playback | PASS |
| 4. Reload recovery | PASS |
| 5. Cross-device synchronisation | PASS |
| 6. Offline failure recovery and retry | PASS |
| 7. Second-teacher account isolation | **N/A** (not tested physically; covered only by the automated emulator check) |
| 8. Remove draft | PASS |
| 9. Optional Safari protection | **N/A** (not tested physically; covered only by unit tests) |

**Summary:** 7 PASS, 0 FAIL, 2 N/A. The two N/A items are **not** passes.

**Evidence kept:**
- automated tests at acceptance: 190/190;
- rules emulator 6/6; cloud end-to-end emulator 17/17; local browser regression 41/41;
- deployment manifest verification: 71/71 byte-identical;
- reports: workspace `outputs/pinyin-phase-d2/REPORT.md`.

The owner's drafts on Staging are real teacher data. They are **not** published or migrated without explicit approval.

### 1.5 Phase D2.8: iPad 9 Safari cloud recording — OWNER ACCEPTED (6 Dec 2026)

**Phase D2.8 is closed.** The iPad 9 Safari cloud recording workflow is accepted on the fixed Staging preview (`75d07d0`). No further iPad 9 compatibility work is planned at this stage.

This is **separate** from the accepted desktop D2.7 results (§1.4), which are unchanged. D2.7 test 9 (Safari protection) stays **N/A**.

**Before the fix:** `pinyin-recorder` preview, build `641417b` (historical evidence).

| iPad 9 Safari | Result |
|---|---|
| Teacher sign-in | PASS |
| Cloud drafts recorded on the MacBook are listed | PASS |
| Playback of existing cloud recordings | PASS |
| Recording with the iPad microphone | PASS |
| Local preview of the iPad take | PASS |
| **Save (upload) of the iPad take** | **FAIL**: refused by the rules (403, `storage/unauthorized`); see below |

**After the fix:** `pinyin-recorder` preview, build `75d07d0` (owner re-tests, 6 Dec 2026).

| Test | Result |
|---|---|
| iPad 9 Safari: Save (upload) of the iPad take | **PASS** |
| iPad 9 Safari: playback of its own uploaded recording, after saving and reloading | **PASS** |
| MacBook Chrome: playback of the recording uploaded from the iPad 9 | **PASS** |

**Device status:**

| Device / browser | Status |
|---|---|
| **iPad 9, Safari** | **Verified** for teacher recording, cloud saving and cross-device audio playback |
| MacBook, Chrome | Verified (D2.7, §1.4) |
| Mac Safari (recording) | **Unverified**. The same WebKit behaviour and the same fix are expected to apply, but this has not been tested |
| iPad 7 | **Deferred to Phase E** (physical-device acceptance) |
| D2.7 test 9 (Safari protection) | **N/A**. Safari 18.4 and later can record WebM/Opus, so the "use Chrome" guard applies only to older browsers |

**Root cause (investigation D2.8):**
- Safari (WebKit, version 18.4 and later) really does record WebM/Opus: `isTypeSupported('audio/webm;codecs=opus')` is true, and the bytes pass the WebM + Opus check.
- WebKit reports the type as **`audio/webm; codecs=opus`**, with a space after the semicolon. Chrome reports `audio/webm;codecs=opus`.
- Before the fix, the recorder uploaded with the browser's own string. The deployed Storage rule (and the Firestore rule) accepts only `audio/webm` or `audio/webm;codecs=opus` exactly, so the upload was refused with 403 (`storage/unauthorized`) before anything was stored.
- The take was kept, and every retry was refused the same way.
- **Evidence:** workspace `outputs/pinyin-phase-d2/ipad9-investigation/`.

**Fix (`75d07d0`, branch `claude/pinyin-d2-safari-mime`, based on `e259ecc`; brought into the D3 branch as `ea86a0d`):**
- `cloud-draft-store.mjs` stores every take with the canonical type `audio/webm;codecs=opus`, both as the Storage `contentType` and as the Firestore `mimeType`. This happens only after the bytes are verified as WebM/Opus.
  - No rules change. No new formats. An MP4 labelled as WebM is still refused before upload.
- Clearer errors:
  - a refused upload or save says **"permission"** instead of "check the connection";
  - every cloud error message ends with the Firebase code in brackets (e.g. `[storage/unauthorized]`).
- Tests:
  - `tests/pinyin-safari-mime.test.mjs` (12; 9 of them fail on the old code);
  - `tests/browser/pinyin-safari-mime.emulator-browser.mjs` (real SDK, local emulators, an exact copy of the live Staging rules, genuine WebKit-recorded bytes): 7/7;
  - regressions at the fix: 202/202 unit, cloud end-to-end 17/17, local browser 41/41.
- **Evidence:** workspace `outputs/pinyin-phase-d2/ipad9-fix/`.

**Staging preview:** `pinyin-recorder` was redeployed from `dist/` of `75d07d0` (owner approved, 6 Dec 2026; expires 20 Dec 2026).
- Only `cloud-draft-store.mjs` changed. All 71/71 served files are byte-identical.
- Headers, rules and other channels are unchanged.

## 1A. Audio format decision (owner, 4 Dec 2026)

**Standard Pinyin recording format for v0.1: WebM container, Opus codec, `.webm` file extension.**
- The MIME metadata must reflect the actual recording (e.g. `audio/webm;codecs=opus`).
- **Chrome is the recommended teacher recording browser.**
- No transcoding, no dual-format storage, no automatic AI Voice fallback.
- The recorder must **validate the actual recorded bytes** (WebM/EBML header plus the Opus codec), not just the filename or the requested MediaRecorder type. If WebM/Opus recording is unavailable, it must show a clear compatibility message instead of saving another format.
  - **Status (D2, local):** implemented. The recorder requires `audio/webm;codecs=opus` before asking for the microphone and shows a "record in Google Chrome" message otherwise. Every take's bytes are checked (EBML `1A45DFA3` + DocType `webm` + `A_OPUS`/`OpusHead`), and the cloud store re-checks them before upload.

## 2. Student chart (Phase B, accepted)

**Routes**
- `#/pinyin` (whole-card Pinyin learning cards)
- `#/pinyin/initials-finals`
- `#/pinyin/initials` (add `?hanzi=1` for Pinyin + Hanzi)

**Content registry:** `dist/pinyin/initials-content.mjs`. It is the only list of the 23 initials, their emoji, Hanzi and Pinyin, and the 46 stable recording-slot IDs `initials--<initial>--<initial|example>`. The recording order is b, 爸爸, p, 苹果, … w, 五.

**Rendering and layout**
- Renderer: `dist/pinyin/pinyin-view.mjs`.
- Styles: `dist/pinyin/pinyin.css`. Single-line labels use container-query sizing. The wide screen layout is the PDF's 9-column grid. Narrower screens use grouped rows.
- Phase B: the two audio regions per card were inert `<div>`s carrying `data-slot`. Phase E renders them as native buttons when student audio is on (§6C). With audio off, the output is byte-identical to Phase B.

Student modules never touch the microphone; a test scans every file outside `dist/pinyin-recorder/`.

## 3. Teacher recording: Pinyin Management (Phase C)

**Entry point:** the authorised **Admin Dashboard** (Teacher Login) shows "Pinyin Management →" (`admin-session.mjs`, gated). It opens the physical page **`/pinyin-recorder.html`** (Option A). It is never a hash route, because HTTP headers cannot target a fragment.

**Files:** `dist/pinyin-recorder/`

| Module | Role |
|---|---|
| `availability.mjs` | release gate `PINYIN_RECORDER_AVAILABLE` (false in the Production build) |
| `recording-tasks.mjs` | builds the 46 recording tasks **from the accepted registry**; chart registry (Initials now; Finals and Tones register later); filters, progress, navigation |
| `browser-recorder.mjs` | `getUserMedia` + `MediaRecorder` adapter, adapted from the Vocabulary Library's `js/recorder.js` (left unchanged). Prefers WebM/Opus, then MP4/AAC, then the browser default. 10 s auto-stop; error codes; take validation (≥ 0.3 s, ≤ 1 MiB); track release |
| `draft-store.mjs` | `DraftStore` interface, local IndexedDB implementation, in-memory backend for tests |
| `recorder-session.mjs` | batch workflow state machine (Record → Stop → Preview → Save & Next); single preview player |
| `recorder-ui.mjs` | page UI (built once, updated in place) |
| `recorder-app.mjs` | entry point: existing Google sign-in + `assertAuthorisedTeacher` (no new auth or role) |
| `recorder.css` | site tokens and the approved Pinyin group pastels |

**Microphone rules**
- The page requests the microphone **only** from Record and Re-record, which exist only after authorised-teacher verification.
- Recording stops and the microphone tracks are released on Stop, failure, sign-out, page hide and page close.
- One recording or preview is active at a time. Moving to another slot never plays audio.

**Unsaved recordings**
- Leaving or replacing an unsaved take warns once; repeating the same action confirms it. There are no modal dialogs for routine actions.
- Leaving the page with unsaved work triggers the browser's "Leave site?" prompt.

### 3.1 Local drafts (Phase C only)

- **Storage:** one IndexedDB database per teacher, `tmr-pinyin-local-drafts--<hash>` (store `drafts`, key `slotId`), holding one record per slot: metadata plus the audio `Blob` in its real MIME type.
- **Persistence:** drafts survive a page reload and a browser restart in the same browser profile. Both were verified in headless Chrome, which is browser simulation, not a physical-device test.
- **Limitations:**
  - **This browser, this profile and this exact origin (scheme + host + port) only.** Drafts made at `http://localhost:8852` are not visible at another port, in another browser or on another computer.
  - Private or incognito windows discard them, and clearing site data deletes them. The browser may also evict them under storage pressure (no persistent-storage request is made).
  - **They are kept per teacher account** (isolation fix approved and implemented 4 Dec 2026):
    - one IndexedDB database per Firebase user, `tmr-pinyin-local-drafts--<first 32 hex of SHA-256(uid)>`;
    - every sign-in starts a fresh session on that teacher's own store;
    - signing out, or another account signing in, ends the session (microphone, playback and store released) and discards an unsaved take. **Sign out** warns first when a take is unsaved.
  - Drafts in the original shared database `tmr-pinyin-local-drafts` (local testing before 4 Dec) are left untouched and are no longer shown to anyone.
  - They are never uploaded, published or shown to students. The UI labels them "Local drafts only … saved locally".
- The review harness (`dev/`) uses a separate database (`…-review`).

## 4. Release gates (Production build)

`scripts/build-production.mjs` rewrites these lines, each with an exact-count check. Phase E adds a third: `pinyin/published-manifest.mjs` `PINYIN_PROJECT` → `the-mandarin-room`.

| Gate | Staging payload | Production build |
|---|---|---|
| `pinyin/availability.mjs` `INITIALS_CHART_AVAILABLE` | `true` | `false`: Initials Coming soon until all 46 recordings are published and tested |
| `pinyin-recorder/availability.mjs` `PINYIN_RECORDER_AVAILABLE` | `true` | `false`: no dashboard link; the page says recording is not available yet |

The gates hide unfinished features. They are **not** security controls: Firestore and Storage rules will protect drafts (Phase D).

## 5. Microphone headers: Option A (approved architecture, NOT deployed)

**Today**
- Live Hosting sends `Permissions-Policy: camera=(), microphone=(), …` on documents and assets.
- So `/pinyin-recorder.html` cannot record on themandarinroom.au. That is intended until the header change is approved.

**Proposal:** `docs/proposals/firebase.hosting-default.pinyin-recorder.proposed.json`, checked by `tests/pinyin-hosting-proposal.test.mjs`. It is not referenced by any deploy command.
- Hosting `regex` is RE2 (no lookahead), and Firebase does not document how two matching rules with the same header key combine. So **every served path must match exactly one rule per header key**.
- `html` is removed from the broad asset glob. HTML documents are listed explicitly. `/pinyin-recorder.html` has its own rule with `microphone=(self)`.
- **Fail-closed guard:** a test requires every HTML file in the payload, plus `/`, `/units` and `/units/`, to match exactly one Permissions-Policy rule.
- **Pre-existing gaps it also covers:** `/units`, `/units/` and the Learning Reference PDF currently receive no security headers (live check, 1 Dec 2026).
- **Safari:** support for the Permissions-Policy header is partial. Student modules contain no microphone code (tested), and physical iPad checks are required.

**Deviation from the shared standards.** `PROJECT_STANDARDS.md` §9 says recording happens in the Vocabulary Library editor, not on themandarinroom.au. Option A (a recording page on the website origin) was **approved by the owner on 25 Nov 2026**. Once the header change is released, that sentence needs an approved update.

## 6. Phase D: Firebase draft store (planned, not implemented)

> **Superseded by the Phase D1 proposal (4 Dec 2026):** `docs/proposals/pinyin-phase-d/PHASE-D1-ARCHITECTURE.md`. It covers private per-teacher drafts, immutable WebM/Opus versions, a Function-only publication, exact rule proposals checked in the emulator, Hosting header sets A and B, and the D2/D3 plans. The table below is the earlier sketch.

The Firebase implementation must provide the same `DraftStore` methods (`draft-store.mjs`), so the session and UI do not change.

| Method | Firebase behaviour (Phase A design) |
|---|---|
| `saveDraft(slotId, blob, meta)` | upload a **new immutable** object `pinyin/{chart}/{initial}/{role}-{revision}` (create-only; long cache), then write `pinyinRecordings/{slotId}` (teacher-only) pointing to it. If the metadata write fails, keep the object (orphan cleanup later) and report failure; the take stays in the browser for retry |
| `listDrafts(chartId)` | read `pinyinRecordings` for the chart (teacher-only) |
| `getDraftAudio(slotId)` | fetch the draft's download URL (teacher-only document). Needs a Storage CORS policy for the website origin, or `<audio src>` playback instead of `fetch` |
| `deleteDraft(slotId)` | delete or clear the **draft reference only**. Objects are never deleted from the browser |
| *(new)* `listPublication(chartId)` / `publish(chartId)` | publish copies the current draft references into an immutable history document and the public manifest `pinyinPublished/{chart}` in one batch (Phase A §H) |

**Invariants**
- Replacing a draft never changes or deletes a published recording. Students read only the published manifest.
- Rollback republishes an earlier history revision.
- Rules changes (based on the live rulesets) and the Hosting header change need separate approval.

## 6A. Phase D3: Review & Publish (OWNER ACCEPTED, closed 16 Dec 2026)

- **Page:** Pinyin Management gets a **Record / Review & Publish** switch (cloud drafts only). The recording workspace and Save & Next are unchanged.
- **Review shows:**
  - required, ready, missing and invalid counts;
  - initial-sound and example-word progress;
  - per slot: New / Replaces published / Published / Missing / Cannot publish, with your draft and the published recording to listen to;
  - the current publication and the history.
- **Readiness:**
  - Publish is disabled while anything is missing or invalid; a button opens the first incomplete slot in the recorder.
  - The first publication needs all 46 recordings.
  - Later publications can change one slot; the other 45 carry over unchanged.
- **Trusted operations:** `publishPinyinChart` and `restorePinyinPublication` (Functions, codebase `pinyin`). The browser never writes the published chart or its history (tests enforce this).
- **Confirmations:** Publish and Restore each need an explicit confirmation. A restore publishes an earlier revision again as a new revision. Nothing is deleted. Drafts are unchanged.
- **Firebase:** no rules change. The Functions deploy, the CSP for this page (`cloudfunctions`, published audio) and a D3 Staging preview need owner approval.
- **Final recordings: OWNER DECIDED (6 Dec 2026).** The final 46 teaching clips will be recorded **directly in Production**, after a later, separately approved Production release.
  - This is not permission to deploy to Production now.
  - Staging drafts are not migrated, no migration script is built, and the owner is not asked to record the final clips on Staging.
  - The fallback design stays in `docs/proposals/pinyin-phase-d/PHASE-D3-MIGRATION-PROPOSAL.md` for reference only.
- **OWNER APPROVED (6 Dec 2026): independent preview channel.** D3 is tested on a new Staging preview channel, `pinyin-publish`. Redeploying `pinyin-recorder` is not an option.
  - The `pinyin-recorder` channel and its accepted D2.8 build `75d07d0` stay untouched.
  - The new origin is added to the Staging bucket CORS and to the Auth authorized domains after the channel is created, before any sign-in or audio test. All existing origins and domains are kept.
  - A channel deploy with the Firebase CLI also removes the Auth domains of channels that no longer exist; any such removal is restored.
  - **Test-data isolation:**
    - drafts are isolated by using a dedicated test teacher account, because the server publishes only the caller's own drafts;
    - the published chart `pinyinPublished/initials` and its history are one per project, so a Staging test publication becomes Staging's permanent Initials history;
    - a Staging test publication is shown to no student page (none reads `pinyinPublished` before Phase E), but it is **publicly readable** by document ID or audio link (the rules allow anyone to `get` it; audio links are public token URLs). On Staging builds `INITIALS_CHART_AVAILABLE` is `true`, so that flag does not hide it there;
    - the options were A (shared Staging chart), B (separate test chart; needs code and rules changes) and C (no Staging publication); the owner chose **A** on 6 Dec 2026.
  - **D2.8 compatibility:** the `75d07d0` build passed its tests on the emulators with the new functions running (17/17 and 7/7). The token stripping it does to D2.8 drafts is harmless, because playback uses `getBlob`; this is confirmed on Staging by D3.4c.
  - Hosting and backend rollback are separate procedures.
  - This decision covers **only the channel choice**. The deployment, the configuration changes, Functions, push and any publication each still need approval.
  - Details: `outputs/pinyin-phase-d3/PREDEPLOY-REVIEW.md`.

### 6A.1 Staging deployment (6 Dec 2026): STAGING DEPLOYED, AWAITING OWNER ACCEPTANCE

**Deployed to Staging only, under the owner's formal approval of 6 Dec 2026:**
- **Functions:** codebase `pinyin` from VL `claude/pinyin-functions` `8585520`. Cloud Run revisions:
  - `publishpinyinchart-00001-xik`;
  - `restorepinyinpublication-00001-jat`;
  - `strippinyinuploadtoken-00001-nuc`.
- **IAM:** 6 standard bindings added by the CLI for the first Eventarc Storage trigger:
  - `eventarc.eventReceiver` and `run.invoker` → the compute service account;
  - `eventarc.serviceAgent`, `pubsub.serviceAgent` and `iam.serviceAccountTokenCreator` → the service agents;
  - `pubsub.publisher` → the Storage agent.
  
  Nothing was broadened. The compute service account's pre-existing Editor role is recorded as future least-privilege work.
- **Preview:** `https://the-mandarin-room-staging--pinyin-publish-m3van7yk.web.app` (website `3858844`, header set A; expires 20 Dec 2026). The bucket CORS and the Auth domains gained this origin only.
- **Unchanged:**
  - rules;
  - the 23 existing Functions;
  - the `pinyin-recorder` (D2.8) channel;
  - all of Production.

**Developer acceptance**
- Run on real Staging with a dedicated test teacher account and synthetic WebM/Opus tones; no owner recording was used.
- PASS: A01–A03, A05–A16.
  - Publication: r1 first publication; r2 single-slot replacement with the other 45 URLs unchanged; r3 restore of r1, with history kept.
  - Requests: a repeated request ID gives no duplicate; stale and concurrent publications are aborted; the losing call's token is revoked.
  - S6 lost response: the commit is confirmed by `requestId` and the retry is idempotent.
  - Real-cloud token checks: draft upload tokens are removed; each published object has exactly 1 token; anonymous and non-owner draft reads are denied.
  - Isolation: the owner's 18 drafts are unchanged.
- The Staging chart is now **r7**, all synthetic test content. The owner's next publication is r8.
- **PENDING OWNER TEST:**
  - A04: Record, Save and Save & Next with a real microphone;
  - A17: saving on the D2.8 preview;
  - A18: the iPad 9 regression (S5).

**Device records**
- MacBook Chrome and iPad 9 Safari: verified up to D2.8; D3 is pending the owner tests.
- Mac Safari recording: unverified.
- iPad 7: Phase E.

Report, owner checklist and incremental rollback: `outputs/pinyin-phase-d3/staging-deployment/D3-STAGING-REPORT.md`.

### 6A.2 Owner physical-device acceptance (6 Dec 2026): 9 PASS, 0 FAIL, 2 N/A

**Status (16 Dec 2026): D3 — OWNER ACCEPTED; CLOSED** on the owner's confirmation (§6A.2a). Phase E has not started.

*Status at the time of the original record (6 Dec): D3 — CORE WORKFLOWS OWNER VERIFIED; FINAL CLOSEOUT PENDING.*

Recorded exactly as the owner submitted them:

| ID | Device and page | Test | Result |
|---|---|---|---|
| A1 | iPad 9 Safari, D2.8 preview `pinyin-recorder` | Record and Save | PASS |
| A2 | iPad 9 Safari, D2.8 preview | Playback after reload | PASS |
| A3 | MacBook Chrome | Cross-device playback of the iPad recording | PASS |
| B1 | iPad 9 Safari, D3 preview `pinyin-publish` | Save & Next | PASS |
| B2 | iPad 9 Safari, D3 preview | Playback after reload | PASS |
| B3 | iPad 9 Safari, D3 preview | Review & Publish | **N/A** |
| B4 | iPad 9 Safari, D3 preview | Publish a new revision | **N/A** |
| B5 | MacBook Chrome, D3 preview | Published audio playback | PASS |
| C1 | MacBook Chrome, D3 preview | Record & Save | PASS |
| C2 | MacBook Chrome, D3 preview | Record & Save & Next | PASS |
| D1 (optional) | D3 preview | Restore a historical revision | PASS |

**Owner observation:** "Review & Publish is not visible on iPad 9."

**What the live Staging data shows** (read-only; nothing modified):
- **B5:** none of the owner's six new drafts (20:33–20:45 AEDT) appears in any revision, and there is no new publish revision. B5 therefore played existing synthetic published audio. It does **not** show that a newly published iPad recording played on the MacBook.
- **D1:** the only revision created during the owner's tests is **r8**, a restore of r6 (20:47:05 AEDT, by the test account), after the last developer revision r7 (17:10 AEDT). The live chart is **r8**.
- **Devices:** the WebM headers identify the recorder engine. Slots b and p (initial and example) were recorded by **WebKit** (the iPad); slots m (initial and example) by **Chrome** (the MacBook).
- **Upload tokens:** all 7 owner-test uploads had their upload token removed by the trigger. The owner's 18 teaching drafts are unchanged (fingerprint `7a19c82c2e854d2e`).

**Device records after D3 owner testing**

| Item | Status |
|---|---|
| MacBook Chrome recording workflow (Record, Save, Save & Next) | **Verified** |
| iPad 9 Safari recording, cloud save, Save & Next, playback after reload | **Verified** |
| D2.8 compatibility after the shared backend deployment | **Verified** |
| Cross-device playback (iPad recording on MacBook) | **Verified** |
| Owner restore of a historical revision | **Verified** (r8 = restore of r6) |
| iPad 9 Review & Publish visibility | **Closed, not a defect** (owner confirmed 16 Dec: the wrong preview was opened, §6A.3). Review & Publish on the D3 page has not yet been exercised on the iPad |
| iPad 9 direct publication | **Unverified** |
| Mac Safari recording | **Unverified** |
| iPad 7 | **Deferred to Phase E** |

### 6A.2a Supplementary: retrospective owner confirmation (16 Dec 2026)

The original record in §6A.2 is preserved unchanged. This section is appended to it.

**Owner statement (16 Dec 2026):** B3, B4 and B5 were completed successfully earlier on the correct D3 `pinyin-publish` preview. The original N/A results came from opening the wrong preview during the initial acceptance session.
- The owner gave no date, revision number or technical evidence for these tests, and none is inferred here.
- The owner is not asked to repeat them.

| ID | Test | Original (6 Dec) | Owner-confirmed (16 Dec) | Independent server evidence (read-only, 16 Dec) |
|---|---|---|---|---|
| B3 | iPad 9 Safari Review & Publish | N/A | **PASS** | **None either way.** Opening Review & Publish reads data in the browser and makes no Functions call, so the server leaves no trace |
| B4 | Publish a new revision from iPad 9 | N/A | **PASS** | **Not corroborated.** The publication history holds only r1–r8, and the live chart is r8 (a restore of r6, 6 Dec 20:47 AEDT). Every publish request in the retained logs (6 Dec 16:00–17:10 AEDT, all developer tests) came from Chrome; none came from Safari or an iPad. The only restore after 17:10 AEDT, r8, also came from Chrome |
| B5 | Newly published iPad recording plays on MacBook Chrome | PASS (existing audio, §6A.2) | **PASS** | **Not corroborated.** Neither iPad recording (slots b and p, WebKit) appears in any revision |

**Consolidated functional acceptance (owner-confirmed): 11 PASS, 0 FAIL, 0 N/A.**

**Independently verified by server data: 8 of 11.** These are A1–A3, B1, B2, C1, C2 and D1. The other three are B3, B4 and B5:
- B3 cannot be checked from the server;
- for B4 and B5, the server data contradicts a publication from the iPad on Staging.

Read-only evidence: `final-refinement/closeout-final/`.

**UI wording visual check (§6A.4 step 4):** still outstanding. The D3.6 wording went live at 21:17 AEDT on 6 Dec, after the owner's 6 Dec session. The owner has not reported seeing it.

**Closeout decision (owner, 16 Dec 2026):** "Close on my confirmation."
- D3 is **Owner Accepted** on the consolidated owner-confirmed result of 11 PASS, 0 FAIL, 0 N/A.
- The owner accepts the recorded B4/B5 server-evidence gap. No further iPad publication is required.
- **Not done:** the owner's visual check of the D3.6 wording. That wording was deployed and verified live by the developer on 6 Dec.

### 6A.3 D3.6 refinement (local; nothing redeployed)

**Review & Publish on iPad 9: ROOT CAUSE CONFIRMED (owner screenshot, 6 Dec 2026, 21:12).** The iPad 9 Safari tab was on **`the-mandarin-room-staging--pinyin-recorder-kwprkuiv.web.app`**, the D2.8 preview (`75d07d0`), which has no Review & Publish. The MacBook Chrome screenshot of `pinyin-publish` shows the switch. **This is not a device restriction or a UI defect, and no code change is needed.**
- **Consequence for the record:** the owner's B1/B2 (Save & Next, playback after reload) ran on the **D2.8 page**. The iPad recording verification stands, because both builds save drafts identically. However, the **D3 preview has not been opened on the iPad 9**: iPad 9 Review & Publish, publication and restore remain **unverified** (§6A.4).
- Evidence: `outputs/pinyin-phase-d3/final-refinement/screenshots/owner-ipad9-safari-pinyin-recorder-d28-url.webp` and `owner-macbook-chrome-pinyin-publish-d3.webp`.

Evidence gathered before the screenshot:
1. **No restriction in the code.**
   - The Record / Review & Publish switch has no device, size, touch or browser condition.
   - It is shown for every signed-in teacher with a cloud store (`recorder-ui.mjs`, `startSession`), in the same step that loads the drafts.
   - It is hidden only while signed out.
   - Since playback after reload (B2) worked, that step ran.
2. **The deployed D3 preview works at iPad 9 sizes** (Chromium emulation; supporting evidence only). Signed in as the test account, at 810×1080 portrait and 1080×810 landscape:
   - the switch is on screen without scrolling and is 44 px tall;
   - Review & Publish opens, with Publish, the history (r1–r8) and seven Restore buttons reachable;
   - nothing overflows sideways.
3. **The two previews look almost the same.**
   - Both are `…/pinyin-recorder.html` and look alike; only the D3 build (`pinyin-publish`) has the switch.
   - The iPad had used the D2.8 page just before the D3 tests.
   - The data cannot show which page the iPad's B1/B2 saves came from: both builds save drafts identically.
4. **Leading hypothesis, now confirmed by the owner's screenshot:** the iPad tab for the B tests was showing the D2.8 page.
   - The alternative is a WebKit-only failure that the code does not explain.
   - No local WebKit engine was available to test.
   - It can be settled by one owner check on the iPad (§6A.4).

**Change made:** no layout change, because no defect was found. A test now guards iPad reachability: the D3 browser test asserts that the switch is on screen and that Publish, history and Restore are reachable at 810×1080 and 1080×810.

**Wording (D3.6c).** Teacher text no longer claims what students hear. Phase E has not started and student audio is off.

| Was | Now |
|---|---|
| "Published rN. Students now hear the new chart." | "Recordings published successfully as rN." |
| "Students currently hear publication rN" | "Active publication: rN" |
| "Not published yet: students cannot hear any Pinyin recordings." | "Nothing has been published yet." |
| "… will change for students" | "… will change in the published chart" |
| Restore confirmation: "Students will hear the recordings published in rK." | "The recordings published in rK become the active publication again" |
| "Publishing… students keep the current chart …" | "Publishing… the active publication stays unchanged …" |
| "Students still see the last confirmed version …" (unconfirmed publication) | "The active publication is the last confirmed one …" |

Slot-list labels:
- a local-only draft is **"Saved on this device"** (was "saved locally");
- a cloud draft is **"Cloud draft"** (was "saved locally");
- a cloud draft that is the active published version is **"Published"**.

No save, sync or publication logic changed. The D2.8 preview is unchanged.

**Security limitations (formal record)**
- **Temporary upload-token exposure.** A newly uploaded draft is readable through its download-token URL for a few seconds, until `stripPinyinUploadToken` removes the token. This was measured on Staging: 200 just after upload, 403 after the trigger.
  - Drafts are therefore **not private from the instant of upload**.
  - The link is known only to the uploading browser.
  - The token is then removed, and the owner's authenticated playback (`getBlob`) keeps working.
  - This is a residual risk for owner review. The upload design is unchanged in D3.6.
- **Least privilege.** Future work: run the Pinyin Functions under a dedicated service account instead of the default Compute service account, which holds project Editor. No IAM change is authorised now.
- **Test-account scope.** The test account's `authorizedTeachers` entry grants **all** Staging teacher pages, not only Pinyin.
  - It is kept for the remaining D3 acceptance tests.
  - Recommendation: deactivate it (`active: false`, not deleted) right after D3 is Owner Accepted, before any Production release work.

**Node.js (corrected):** `node` 26.14.0 and `node@22` 22.23.5 both run, after the owner-approved `brew upgrade node` on 6 Dec 2026. Node 22 stays the Pinyin test and Functions runtime.

**Non-Pinyin trigger regression (D3.6b): PASS, 6 Dec 2026, 11:48 UTC (owner approved).**
- The test teacher uploaded one synthetic WebP to `vocabulary/d36-trigger-test/item-1/image-1.webp` on Staging, through the SDK and rules.
- `stripPinyinUploadToken` received the event (HTTP 200) and removed nothing.
- 80 s later the object was unchanged: generation, metageneration 1, hashes, `contentType`, custom metadata and its single token.
- Anonymous and teacher reads returned identical bytes.
- No Firestore write, rules change or deletion. The object stays; deleting it needs separate approval.

### 6A.4 Remaining owner acceptance (D3 closeout)

**Owner clarification (16 Dec 2026).** The owner confirms that the missing Review & Publish on iPad 9 was caused by opening the wrong preview version (the D2.8 `pinyin-recorder` URL), not by an application defect.
- The investigation is **closed**.
- No responsive-layout or device-specific UI change is required.
- B3 and B4 remain **N/A**. A read-only check on 16 Dec found no publish or restore request since 6 Dec, 21:00 AEDT; the live chart is still **r8** (restore of r6).
- The physical iPad 9 has therefore **not yet** run Review & Publish or a direct publication on the correct D3 preview.


Only the open items. The nine passed checks are not repeated.
1. **iPad 9, identify the page:** open https://the-mandarin-room-staging--pinyin-publish-m3van7yk.web.app/pinyin-recorder.html.
   - The address bar must show **`pinyin-publish`**.
   - Signed in as the test account, check whether the **Record** and **Review & Publish** buttons appear under the yellow "Cloud drafts" note.
2. **If they appear:** open Review & Publish, publish the waiting iPad drafts (the next revision is **r9**), then play one of them under "Published" on the MacBook. This settles B3, B4 and B5.
3. **If they do not appear on that exact URL:** take a screenshot of the whole screen, including the address bar. That would be a WebKit defect to investigate before closeout.
4. **The D3.6 build is deployed (6 Dec, 21:17):** check the new wording ("Recordings published successfully as r…", "Cloud draft" in the slot list).
5. **Deadline:** both previews expire on **20 Dec 2026**: `pinyin-recorder` at 15:00 AEDT and `pinyin-publish` at 21:17 AEDT. Steps 1–4 need `pinyin-publish` before then; otherwise extending its expiry (one CLI command, no content change) needs owner approval.

### 6A.5 D3 owner decisions executed (16 Dec 2026)

These operations run under the owner's "D3 Final Owner Decisions & Phase E Development Authorisation" (16 Dec 2026). The D3 branch stayed at the accepted tip `62dd43f` until the owner-approved conflict resolution `ca37f86` (a merge of `production` 7cb50c5; cache keys only). This record lives on the Phase E branch.

| Decision | Result |
|---|---|
| D2.8 preview `pinyin-recorder` | Natural expiry, **20 Dec 2026, 15:00 AEDT**. Not extended, redeployed or deleted |
| D3 preview `pinyin-publish` | Extended by 14 days with the Hosting API (`channels.patch`, `expireTime` only; no redeploy). New expiry as returned: **2027-01-03T10:17:15Z (3 Jan 2027, 21:17 AEDT)**. Version `a053e725182db314` unchanged; 73/73 served files identical; Auth session and CORS verified |
| Stale `homepage-redesign` Auth domain | **Already absent.** The audit log shows the Firebase CLI pruned it at 03:25 UTC on 16 Dec, during another session's `vocab-year-filter` preview deploy (14 expired-channel domains removed). No Auth write was made by this task |
| Upload-token exposure | **Accepted as a residual risk** for non-sensitive teacher-recorded instructional audio only; not for student voices, personal or sensitive information, confidential material or other workflows. Drafts are not private from the instant of upload. Future work stays recorded: remove the window; dedicated least-privilege service account |
| Test account (`ifz1…aDe2`) | Retained, with unchanged permissions, for Pinyin Staging testing. **Phase E closeout requirement:** set its `authorizedTeachers` entry to `active: false`, verify access is revoked, and keep the account and its data |
| D3.6b test WebP | Identity verified against the D3.6b evidence. 0 references in all 197 Staging Firestore documents. Deleted with `ifGenerationMatch=1796557681018653` (204, then 404). Evidence kept |
| Pushes and PRs | website-integration-staging#5 and vocabularylibrary#14. Pushed by explicit URL; push guards unchanged; no workflow triggered. The 3 cache-busting conflicts in #5 were resolved with the owner's approval (merge commit `ca37f86`, full regression passed). **Merged by the owner on 16 Dec:** #14 as `c413602`, then #5 as `2d4abe4` (squash; tree identical to `ca37f86`) |

**Rules authority gap (follow-up):** the Pinyin rules deployed to Staging are recorded only in this repository (`docs/proposals/pinyin-phase-d/staging-deployed/`). The Vocabulary Library root `firestore.rules`/`storage.rules` (the rules authority) do not contain them, so deploying those root rules to Staging as they are would remove the Pinyin rules.

## 6B. Pinyin home: Basics and Practice (16 Dec 2026)

The owner asked for the Pinyin page to show two sections instead of six cards.

- **Pinyin page** (`#/pinyin`): two whole-card links, Basics first, then Practice. Each takes half the page width at every screen size.
  - **Basics** keeps the former Pinyin Chart illustration and colour (yellow).
  - **Practice** keeps the former Games illustration and colour (blue).
  - Initials & Finals, Tones, the old Practice card and Useful Words no longer appear on the Pinyin page.
- **Basics** (`#/pinyin/basics`):
  - **Initials** links to the chart. The Production gate is unchanged, so Production shows Coming soon.
  - **Finals** is Coming soon.
  - **Tones** opens the existing Four Tones & Neutral Tone dialog.
- **Practice** (`#/pinyin/practice`): Sorting, Syllable Builder and Tongue Twisters, all Coming soon, with no controls.
- **Both pages:**
  - each card takes a third of the page width at every screen size;
  - the illustrations are owner-supplied: six WebP files in `dist/assets/pinyin/`, decorative (`alt=""`), blended into the card colour with `mix-blend-mode: multiply`.
- **Kept:**
  - every earlier route, including `#/pinyin/initials-finals` (no longer linked);
  - the Initials chart, whose breadcrumb is now Pinyin / Basics;
  - the recorder, publication, Firebase data, rules and audio.
- **Deliberate guard changes:**
  - the Pinyin static-only test now allows one exact same-site image template;
  - the payload allowlist grows from 73 to 79 files;
  - the sha pins on `pinyin-view.mjs` and `pinyin.css` are updated;
  - cache key `pinyin-home-4`.
- **Merge order:** this branch is built on PR #5 (`ca37f86`). It conflicts with Phase E (`546d405`) in `app.mjs` and `pinyin-view.mjs`.

### 6B.1 Owner acceptance (16 Dec 2026, preview `b6980d9`)

| Device | Check | Result |
|---|---|---|
| MacBook | Pinyin page shows only Basics and Practice | PASS |
| MacBook | Pinyin page keeps the original colours and illustrations | PASS |
| MacBook | Basics: three new illustrations display correctly | PASS |
| MacBook | Practice: three illustrations display correctly | PASS |
| MacBook | Card proportions, type size and spacing | PASS |
| MacBook | Initials, Tones and breadcrumb navigation | PASS |
| Mobile | Pinyin page two-column layout | PASS |
| Mobile | Sub-pages three-column layout readable | PASS |
| Mobile | Long titles do not overflow or wrap badly | PASS |
| Mobile | No horizontal scrolling | PASS |
| iPad 9 Safari | Initials audio plays | **N/A**: this preview has no Phase E audio; the owner confirmed N/A |
| iPad 9 Safari | Landscape layout; portrait layout; all six illustrations complete; card taps and Back | **Deferred** (owner, 16 Dec) |
| iPad 7 Safari | Pages load; WebP illustrations and backgrounds; card taps and Back; existing Initials features | **Deferred** (owner, 16 Dec) |

The deferred iPad checks and the Initials audio check (after Phase E is merged) remain open. They are not passes.

## 6C. Phase E: student audio playback (LOCAL IMPLEMENTATION COMPLETE, AWAITING PRE-DEPLOYMENT REVIEW)

**Scope:**
- The Initials chart plays the active published teacher recordings: 46 independent targets (23 initials and 23 example words).
- There is no sign-in, and the chart design is unchanged.
- No new audio system, format, fallback (AI Voice or speech synthesis) or voice control.

**Branch:**
- `claude/pinyin-phase-e-student-audio`, base `62dd43f` (the D3 PR tip). On 17 Dec it was synchronised with `production` `fc961b7` by normal merges (no rebase): the resolved D3 tip `ca37f86`, the squash commit `2d4abe4` (recorded with strategy `ours`; its tree is identical to `ca37f86`), then `production`.
- Worktree: `../website-pinyin-e`.
- Local only.
- Its dependencies, website#5 (D3 client and chart) and vocabularylibrary#14 (the Functions that write the manifest), were merged on 16 Dec (`2d4abe4`, `c413602`).
- It includes the Pinyin home restructure (§6B): the chart breadcrumb is Pinyin / Basics, and with audio off every Pinyin page renders byte-identically to the accepted Pinyin home.

**Modules (new):**
- `dist/pinyin/published-manifest.mjs`:
  - **one** anonymous Firestore REST `get` of `pinyinPublished/initials` (`credentials: omit`, `cache: no-store`);
  - nothing else: no Firebase SDK, Auth, drafts, history or Functions.
- **Validation:**
  - chart-level problems make the chart unavailable: wrong `chartId`, `schemaVersion` other than 1, an invalid `revision`, or no `recordings`;
  - each of the 46 registry slots needs `versionId` `v<13 digits>-<8 hex>`, `mimeType` `audio/webm;codecs=opus`, a positive `durationMs` and `sizeBytes`;
  - its `url` must be exactly the object `pinyin/initials/<slot>/<versionId>.webm` in this project's bucket, with `alt=media` and a token;
  - a bad or missing slot disables only that slot and is never substituted.
  - The schema is the live one (checked read-only on 16 Dec: r8, 46/46 valid), not a new one.
- **Refresh strategy:**
  - a newly opened or reloaded page always reads the manifest;
  - returning to the chart within 60 s in the same page session reuses it, and after that it is read again;
  - network failures are not cached;
  - no real-time listener.
- `dist/pinyin/chart-audio.mjs`: one coordinated player.
  - **Taps and gestures:** playback starts only from a tap, a click, or Enter/Space. When the manifest is already loaded, `play()` runs inside the tap, which iPad Safari needs.
  - **One sound at a time:** one `Audio` element with `preload = none`. A new tap stops the previous sound.
  - **Races:** a request counter ignores late answers, so a stale sound never plays.
  - **Timeout:** 15 s for loading.
  - **Leaving:** the sound stops and its source is released on route change, `pagehide` and hidden visibility.
  - **No automatic playback:** none on load, after an error or after network recovery.

**Interface:**
- Targets become native `<button>`s, with accessible names "Initial b" and "Example word 爸爸 ba ba". With audio off, the output is byte-identical to the accepted Pinyin home (§6B), whose chart is unchanged from Phase B.
- The CSS reset keeps every Phase B box. A browser check confirms that every card and target has the same box as Phase B at 5 viewport sizes.
- **Feedback:**
  - an inset ring on the one active target: dashed while loading, solid with a light wash while playing;
  - it clears on end or failure;
  - the focus ring is visible;
  - spoken status goes through the site's existing live region.
- **Hint line:** the preview note becomes "Tap a letter or a word to listen."
- **Errors:** short student messages, without URLs, IDs or raw errors.
  - "Audio isn't available yet."
  - "Audio couldn't load. Check the internet, then tap again."
  - "This sound isn't available yet."
  - "This sound couldn't play. Tap to try again."
  - "This device can't play the recording."
  - "Tap again to listen."

**Gates:**
- Staging: on.
- Production build: `INITIALS_CHART_AVAILABLE = false`, so the chart stays Coming soon, and the manifest project is rewritten to Production, which has no `pinyinPublished`.
- No CSP, CORS, rules, Auth, Functions or IAM change is needed.

**Known limitations:**
- Physical iPad playback (9 and 7) is untested.
- The Staging chart is Chrome-encoded synthetic audio only; no WebKit-encoded recording is published.
- Under test interception, replays were re-requested, so real browser caching of the `immutable` audio is to be confirmed on Staging.
- iPad Safari may refuse a sound tapped before the manifest has loaded; the student is asked to tap again.

**Evidence:** Codex workspace `outputs/pinyin-phase-e/local-development/`. **Proposal:** `STAGING-DEPLOYMENT-PROPOSAL.md` there; not deployed.

## 7. Testing and local review

**Automated tests**
- `npm test`: all suites.
- `tests/pinyin-initials.test.mjs`: Phase B.
- `tests/pinyin-recorder.test.mjs`: Phase C.
- `tests/pinyin-hosting-proposal.test.mjs`: header proposal.

**Browser check** (simulated microphone: Chrome's fake device):
- `node dev/serve.mjs 8852`, then `node tests/browser/pinyin-recorder.browser.mjs <outputDir> http://localhost:8852`.
- Uses headless Google Chrome.

**Local review**
- `http://localhost:8852/dev/pinyin-recorder-review.html`: simulated sign-in; real microphone, recording and local drafts.
- `http://localhost:8852/dist/pinyin-recorder.html`: the real page with Staging Google sign-in.
- Use your own Chrome for both. Agent browser panes block the microphone and Google sign-in pop-ups.
