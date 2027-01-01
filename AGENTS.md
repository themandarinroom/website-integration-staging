# The Mandarin Room: Website Integration agent protocol

This file is the single shared protocol for every coding agent (Codex, Claude Code) and human working in this repository. `CLAUDE.md` imports this file, so the two cannot drift apart. Change the protocol here.

## 0. Shared standards (read first)

The Mandarin Room's shared standards live in the Vocabulary Library repository, which is the hub. They apply here too. Read [`docs/PROJECT_STANDARDS.md`](https://github.com/themandarinroom/vocabularylibrary/blob/main/docs/PROJECT_STANDARDS.md) before any task. It covers:
- principles and collaboration rules;
- environments and Staging/Production parity;
- the **risk-based approval policy**;
- reporting and evidence, the workspace map and operational knowledge;
- the index of owner documents.

**Shared Development Standards v1.0 was Owner Accepted on 2 Dec 2026.** It was merged as vocabularylibrary `34b5aaa` (#10), then this repository's `cd1c2ee` (#1). The hub links above resolve on `main`.

Vocabulary data, IDs, pinyin, English, assets and audio are owned there (`docs/VOCABULARY_SET_CREATION.md`, `docs/ASSETS.md`, `docs/TOPICS.md`). This repository owns the website's architecture (`docs/ARCHITECTURE.md`), build and deployment (this file, §1–§7) and the **UI and design standard** (`docs/design-references/README.md`).

## 1. What this repository deploys

| Environment | Where | Deployed from | How |
|---|---|---|---|
| **Production** | themandarinroom.au (+ the-mandarin-room.web.app). Firebase Hosting site `the-mandarin-room`, project `the-mandarin-room` | a **merged, released** commit on `production` (§6) | `firebase deploy --only hosting --config firebase.hosting-default.json --project the-mandarin-room`, after explicit owner approval |
| Shared staging (GitHub Pages) | themandarinroom.github.io/website-integration-staging | `codex/unified-website-v1` | **automatically on any push to that branch** (`.github/workflows/staging.yml`) |
| Isolated staging previews | `the-mandarin-room-staging--<channel>.web.app` | any feature branch | `firebase hosting:channel:deploy <name> --expires 14d --project the-mandarin-room-staging` |

- **Payload:** `dist/` is the reviewed payload and is pinned to staging. `scripts/build-production.mjs` turns it into `build/production/`, rewriting staging references with exact match counts. **Never hand-edit `build/production/`.**
- **Public vocabulary data:** read anonymously and read-only from the **Production** Firestore by design, even in staging.
- **Latest source vs last deployed revision:**
  - The tip of `origin/production` is the latest *reviewed source*. It can be ahead of what is live: for example, documentation-only merges, or a merged PR awaiting its deploy approval.
  - The *last deployed revision* is the commit named in the newest §7 row and its `production/<date>-<hosting-release>` tag. Live Hosting must equal a build of **that** revision.
  - Documentation-only commits that do not change the `dist/` payload need no Hosting deploy.

## 2. Production protection (non-negotiable)

1. **No Production change without explicit approval** from the owner. This covers Hosting deploys, Firestore/Storage data, rules, Functions, Auth settings, IAM and DNS. Approval for one action does not carry over to the next.
   - Website code and UI always need a separate approval after Staging verification.
   - Only narrowly scoped vocabulary content operations may be approved in advance (shared standards §5).
2. **`production` is the definitive Production source and GitHub's default branch.** It is protected: no force-push, no deletion, linear history, admins included. Never try to bypass or remove this protection.
3. **Keep the local push guard.** `remote.origin.pushurl` stays `PUSH-DISABLED-<date>`. After approval, push only by explicit URL: `git push https://github.com/themandarinroom/website-integration-staging.git <sha>:refs/heads/<branch>`. Never run `git config` to re-enable pushing.
4. **Never force-push, reset, rebase or delete** a shared branch, and never push to `codex/unified-website-v1` (that redeploys shared staging) without approval.
5. **Never weaken a safety check to make it pass.** That includes the `build-production.mjs` staging-reference guard, the `verify-payload.mjs` allowlist, the deploy guards and the tests. A failing guard is a finding to report, not an obstacle.
6. **Deploy Production only from the exact merged `production` SHA** recorded in §6 step 5. Never deploy from a feature branch, a dirty tree, an unpushed or local-only commit, or before the PR is merged.

## 3. Branching

- **Start all work from `origin/production`:** `git fetch origin && git switch -c <agent>/<topic> origin/production`. Use the prefix `claude/` for Claude Code and `codex/` for Codex.
- **One topic per branch.** Do not merge an old development branch wholesale. Bring in only specific reviewed commits (cherry-pick), then resolve each conflict individually.
- **Before starting,** check whether another agent's branch already contains related work: `git branch -r` and `git log origin/production..origin/<branch>`.
- **Before a release,** identify the last deployed revision (newest §7 row and its tag) and confirm that live Production equals a build of it. Do not compare live with the current `origin/production` tip, which may legitimately be ahead (§1). If live matches neither, stop and report.

## 4. Testing (required before any deploy, staging or Production)

```bash
npm test                                   # all tests/*.test.mjs; every failure must be explained
npm run check                              # syntax of every shipped module
node scripts/verify-payload.mjs            # dist/ allowlist; no backend, credentials or rules
node scripts/build-production.mjs <tmpdir> # must succeed before any Production release
```

- **New files:** add every new `dist/` file to both the `verify-payload.mjs` allowlist (and its file count) and the `npm run check` list when it is a module.
- **Regression tests:** add tests for new behaviour and for each conflict resolution.
- **Browser checks:** verify in a browser (desktop and phone width), and confirm there are no console errors.
- **Stay read-only on Production data:** never write to Production Firestore or Storage while testing. Staging test data must be clearly labelled (e.g. a `ZZ` prefix) and removed afterwards.
- **Cache-busting:** bump the `?v=` query on `app.mjs` / `styles.css` in `dist/index.html` when those files change.
- **External test dependencies (siblings of this checkout):**
  - `tests/topics-restructure.test.mjs` needs a `vocabularylibrary` checkout. Set `VOCABULARY_LIBRARY_DIR`, or it uses `../vocabularylibrary-topics`, then `../vocabularylibrary`. `build-production.mjs` reads `../vocabularylibrary/js/firebase-config.js`.
  - `tests/unit-library-integration.test.mjs` reads `../units-repository/library-order.mjs`, a checkout of `themandarinroom/units`. The path is hard-coded with no override. The file is tracked on `units` `main` (commit `58874fc`).
  - **Results with and without the siblings** (1 Dec 2026):
    - A clean archive of this repository with only the vocabularylibrary sibling passes **120/121**.
    - Adding a clean `units` `origin/main` archive as `../units-repository` gives **121/121**.
  - Use clean checkouts of `origin/main` for both siblings. The historical workspace copy at `Documents/ChatGPT/The Mandarin Room/units-repository` holds an *untracked* copy of the same file, so don't rely on it.
  - Making these dependencies explicit and reproducible (an override variable or a pinned fixture) is a separate future task.

## 5. Approval gates

Stop and ask the owner before:
- any Production deploy, or any change to Production data, rules, Functions, Auth or IAM
- any push to GitHub, or any change to repository settings or branch protection
- any change to shared staging infrastructure: staging Functions/CORS, staging rules, Auth authorised domains, or a push to `codex/unified-website-v1`
- adding Firebase permissions, billing or new services
- deleting data, objects or branches

Isolated staging preview channels and local testing need no extra approval when the task asks for staging verification.

## 6. Production release procedure

Releases are **PR-first**: the merged `production` commit is what gets deployed. This replaces the earlier deploy-then-fast-forward sequence (see "Historical practice" below).

1. **Baseline:** identify the previous released Production SHA and tag (newest §7 row, `production/<date>-<hosting-release>`). Build it and verify live Hosting is byte-identical on both domains. If it is not, stop and report.
2. **Feature branch:** branch from `origin/production` (§3) and complete §4 testing. Verify on an isolated Staging preview channel where applicable.
3. **Approval:** with approval to publish the branch, push it by explicit URL and open a PR into `production`. Obtain the owner's explicit approval of the reviewed PR.
4. **Merge:** merge the PR into `production` with a linear-history-compatible method (squash merge, or rebase if commits must stay separate). Never merge locally and push.
5. **Record the SHA:** record the exact merged `production` SHA. Everything below uses this SHA, never the feature-branch commit.
6. **Build:** check out that SHA in a clean worktree and run `node scripts/build-production.mjs`. Use the canonical dependencies: a sibling `vocabularylibrary` checkout of `origin/main` for the public Firebase config.
7. **Compare:** compare the new `build/production/` with the step 1 baseline. Only the intended payload files may differ. If anything else differs, stop.
8. **Deploy:** Hosting only, and only when the owner explicitly authorises the deploy. Use the command in §1, with a release message naming the merged SHA. The predeploy guard rebuilds and verifies. If the payload did not change (documentation-only), there is nothing to deploy.
9. **Verify:** every live file must be byte-identical to `build/production/` on themandarinroom.au **and** the-mandarin-room.web.app. Then smoke-test Home, Vocabulary, Topics, Activities (both game pages), About, Units Management, Journey and Unit publication.
10. **Record the release:**
    - With approval, push an annotated tag `production/<YYYY-MM-DD>-<hosting-release-hash>` on the deployed merged SHA (explicit-URL push).
    - Add the §7 row (Hosting release, deployed SHA, change, previous release) through a documentation-only PR. That PR needs no Hosting deploy.

**Rollback:**
- **Hosting:** with explicit approval, Firebase console → Hosting → `the-mandarin-room` → Release history → roll back to the previous release, or rebuild and deploy the previous `production/*` tag.
- **Source:** reconcile it afterwards through an approved revert PR into `production`.
- No force-push or deletion, ever.

**Historical practice (not current procedure):** up to the 28 Nov 2026 release, the reviewed feature branch was built and deployed first, and `production` was then fast-forwarded by an explicit-URL push and tagged. That is why some §7 source commits sit behind later documentation-only commits on `production`. Do not follow that sequence for new releases.

## 7. Release history

The **Source commit** column is the deployed revision. Later documentation-only commits on `production` were not deployed and do not need to be.

| Date | Hosting release | Source commit | Change |
|---|---|---|---|
| 2027-01-01 | `00d1eee1fe5e495b` | `14479d5` (#23) | **Radicals v0.8.3**: 亻 忄 扌 犭 牜 讠 饣 钅 刂 ⻊ are written stroke by stroke with their own replay arrows; 食: 餐 replaces 饼, 饭 is cooked rice, order 饭 餐 饿 饱; 虾 is prawn; larger elephant, smaller ant. Hosting only; outside Radicals only cache keys change. Baseline `e5b8434` matched live on both domains; 333/333 unit tests; Radicals 1913/1913 and site regression 425/425 on the Production build and live; Typing Practice 1272/1272 on the Production build; 314/314 files matched on each domain after release. No Staging preview for this update. Owner accepted locally on a Mac. iPad 7, iPad 9, Chromebook and phone deferred by the owner (not a pass). Rollback and previous release: `be0a2c5fcae2456c` (`e5b8434`) |
| 2027-01-01 | `be0a2c5fcae2456c` | `e5b8434` (#21) | **Radicals v0.8.0** (Hanzi → Basics → Radicals): six groups, 36 radicals, 144 example characters, 180 pictures, stroke animation, AI Voice, Listening Break. Owner document `docs/RADICALS.md`. Hosting only; no other unreleased section is included. Site-wide: leaving a page cancels only that page's own speech. Baseline `a1ac452` matched live on both domains; 332/332 unit tests; Radicals 1667/1667 on the Production build, on Staging and on the live site; site regression 425/425 (Staging and live); Typing Practice 1272/1272 (Staging); 314/314 files matched on each domain after release. Owner accepted the pages on a Mac. iPad 7, iPad 9, Chromebook and phone deferred by the owner (not a pass). Rollback and previous release: `179f2f6918a6db51` (`a1ac452`) |
| 2026-12-30 | `179f2f6918a6db51` (release `1798624550380000`) | `a1ac452` (#19) | **Typing Practice on a Mac**: the native keyboard's choices follow the cursor in the text. Layout only, scoring unchanged; iPad, Windows and ChromeOS as before. Hosting only, five files. Baseline `02160dc` matched live 112/112 on both domains; 307/307 unit tests; 1272/1272 browser checks on the Production build; 112/112 files matched on each domain after release. On the live site 1186 browser checks passed; the other 86 use the tester sample, which is closed there. Owner: C1–C14 pass on a Mac in Safari and Chrome. iPad 7, iPad 9 and Chromebook deferred (not a pass). Previous release: `b5dd315f0d0034b8` (`02160dc`) |
| 2026-12-30 | `b5dd315f0d0034b8` (release `1798618462121000`) | `02160dc` (#16) | **Typing Practice** (Hanzi → Practice → Typing): five levels, device keyboard or page Pinyin keyboard, credit line Typing v0.1. Hosting only; Vocabulary read-only. Baseline `e01d8d8` matched live 98/98 on both domains; 307/307 unit tests; 1223/1223 browser checks on the Production build; 112/112 files matched on each domain after release. On the live site the main pages opened without errors and 1146/1146 browser checks passed; the two test parts that use the tester sample cannot run there. Owner checked on a Mac before the credit line was added; iPad 7, iPad 9 and Chromebook deferred by the Owner until school starts (not a pass). Previous release: `…73beff` (`e01d8d8`) |
| 2026-12-19 | `…73beff` (last six characters, as the Firebase console shows them) | `e01d8d8` (#15) | **Dictation card** in Listening Masters, opening Dictation v0.1 in the Vocabulary Library (`548486e`, vocabularylibrary #23). Hosting only. Baseline `66f715a` matched live 95/95 on both domains; 253/253 tests; 97/97 files matched on each domain after release; page smoke test passed in headless Chrome. Released on Owner approval; Safari not checked, iPad 7/9 deferred by the Owner. Previous release: `b08089a19e6e6cc2` (`66f715a`) |
| 2026-12-19 | `b08089a19e6e6cc2` (release `1797657450530000`) | `66f715a` (#14) | **Vocabulary covers**: owner-supplied pictures for the three sets without a saved cover, Numbers 0-10, Family and Age (`dist/assets/vocabulary-covers/`). A cover saved in the editor still wins. Hosting only, no data change. 250/250 tests; 95/95 files matched on each domain. Previous release: `2a842207fdf5f6c7` (`9d60aad`) |
| 2026-12-17 | `2a842207fdf5f6c7` (release `1797498595806000`) | `9d60aad` (#11) | Listening Masters rename and approved subtitle; legacy URL, cards/covers and activity links preserved. Owner accepted all eight physical-device checks on 17 Dec; 249/249 tests, 92/92 files matched on each domain. Companion Vocabulary Library #16 / `513e6ac`. **Production Accepted — 17 December 2026 (AEDT), final Owner smoke 8/8 PASS; CLOSED — PRODUCTION ACCEPTED**. Previous Hosting `e105315a975ff760`; tag `production/2026-12-17-2a842207fdf5f6c7`. Details: `docs/LISTENING_MASTERS_RELEASE.md`. |
| 2026-12-16 | `e105315a975ff760` | `019a448` | **Hanzi Redesign Phase A** (#8, squash): the Hanzi page gets four sections, **Dictionary**, **Basics** (Strokes, Radicals), **Sight Characters** (Origins, 36 Characters) and **Practice** (Typing Practice, Sorting, Character Builder). Whole-card links, owner-supplied illustrations (H01–H07 and four home cards), and cards that share the page width equally. The section pages and `#/hanzi/...` routes are added; unbuilt pages show Coming soon. Character Library and Culture & Meaning are removed (owner decision D1). Hosting only. Owner accepted on Staging preview `hanzi-redesign` (MacBook and phone PASS; iPad 7/9 skipped). Baseline `11cd006` matched live 79/79 on both domains; all 92 files verified on both production domains after release; tag `production/2026-12-16-e105315a975ff760`. |
| 2026-12-16 | `4499ee81a83a9755` | `11cd006` | **Pinyin**: Phases B–D3 (#5, squash `2d4abe4`; Initials chart, teacher recorder and Review & Publish shipped with their **release gates off**: Initials shows Coming soon, the recorder is hidden and Pinyin Management is not linked) and the **Pinyin page restructure** (#6): two sections, **Basics** (Initials, Finals, Tones) and **Practice** (Sorting, Syllable Builder, Tongue Twisters), owner-supplied illustrations, cards 1/2 and 1/3 of the page width. Hosting only; Production Functions, rules and data unchanged (vocabularylibrary #14 merged as `c413602`, **not** deployed). Owner accepted on Staging (10 PASS, 1 N/A, 8 iPad 7/9 checks deferred). Baseline `5a8c1f7` matched live 57/57 on both domains; all 79 files verified on both production domains after release. |
| 2026-12-16 | `8cc0086e93cb5f65` | `5a8c1f7` | Vocabulary: multi-select **year-level filter** replaces "Show all" (All year levels, Prep–Year 6; OR on each set's `yearLevel`; selection kept in the URL hash), PR #3, squash merge. Hosting only. Owner accepted on Staging (Samsung phone PASS; iPad 7/9 Safari deferred). All 58 files verified on both production domains; tag `production/2026-12-16-8cc0086e93cb5f65`. |
| 2026-11-28 | `58afa37fe2931016` | `66903c5` | Activities: fourth card **Vocabulary Games** (whole-card link, no arrow) and its page with **Tarsia Puzzle** (opens `themandarinroom.github.io/vocabularylibrary/tools/tarsia-puzzle/`, Vocabulary Library `e589848` / #9). Hosting only. All 57 files verified on both production domains. |
| 2026-11-27 | `626fde920169049c` | `f4f2d81` | Activities and Listening Games card arrows removed, Topics index heading simplified. Hosting only. All 55 files verified on both production domains. |
| 2026-11-26 | `4d312a0c5ff6a8e0` | `fa016d2` | Learning References: Numbers chart, anonymous enlarged/full-window viewing and printable PDF; reused original SVG/PNG/PDF assets; Hosting only |
| 2026-11-25 | `5b2c84` | `2d69017` | Topics v1.1: 13 topics (Social Interactions, 餐饮, Nature, Community) and multi-topic sets (with Vocabulary Library `56db84f`, Firestore rules `17af1788`, Production `publishPublicUnit` from `e399672`, data: How are you? → social-interactions, topicIds backfill, Age → Numbers + People) |
| 2026-11-25 | `4aa80c` | `69d0a58` | Topics restructure: 11 topics, membership from Vocabulary Library `topicId` (with Vocabulary Library `6fc48a2`, Firestore rules `3c3d85b4`, topic migration of 22 sets) |
| 2026-11-23 | `060baebe6e68aadd` | `d1b1e05` | Removed navigation arrows; full-card Home, Vocabulary and Topics links |
| 2026-11-22 | `909bc1` | `c90c040` | Activities: three cards; Listening Games page (Bingo, Build The Great Wall) |
| before 2026-11-22 | not recorded | `db8f33d` | Units Management card fixes (`a6c9941`, `db8f33d`); live was byte-identical to this build on 22 Nov. Hash: see Hosting release history |
| 2026-11-21 | `c64ec0` | `9aaa4a5` | Homepage redesign: watercolour hero, year-level cards, Teacher Login |
| 2026-11-18 | `cd0d03` | `6d2d8ca` | Vocabulary Set covers on website cards |
| 2026-11-18 | `738afa` | `71d7432` | Units Management responsive layout |
| 2026-11-15 | `238dad` | `8bbbf0c` | Bingo Games in Activities |
| 2026-11-08 | `ac2abb` | `c2e8edc` | Gate 4C-2A |

## 8. Related repositories (same rules apply)

- `themandarinroom/vocabularylibrary`: GitHub Pages from `main`. Production = live Pages build. Same push guard. Every repository change goes through an approved, squash-merged Pull Request, with no direct pushes; merging into `main` publishes it. See its `AGENTS.md` §6–§7 (release history).
- `themandarinroom/units`, `themandarinroom/speaking`: GitHub Pages apps linked from this site. Do not change their base paths.
- Firebase Rules are owned by the Vocabulary Library repository root (shared standards §6; its `storage.rules` is known to be behind Production). For where the Functions source lives, see the shared standards' workspace map, §8. The staging project is `the-mandarin-room-staging`, the Production project is `the-mandarin-room`. Staging deploys must go through the staging guard (`guard-staging-deploy.cjs`), which refuses the Production project.

## 9. Agent-specific notes

Machine facts both agents need are in the shared standards §9: OpenJDK PATH, git identity, push URL and Firebase CLI.

- **Claude Code:** the browser pane cannot complete Google sign-in. Teacher-page tests that need sign-in go to the owner's Chrome.
- **Both agents:** `dist/` is pinned to Staging. Verify the built `build/production/` or the live files, never `dist/`, when making a claim about Production.
