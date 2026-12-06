# Pinyin v0.1 — Staging-to-Production audio migration proposal

**Status: OWNER DECIDED (6 Dec 2026): §1 adopted.** The final 46 clips will be recorded directly in Production, after a separately approved Production release. §2 is kept for reference only: not built, not to be built unless separately requested. Nothing has been migrated or executed. The complete backup and restore system remains Phase G.

## 1. Recommendation: record the final 46 clips in Production

**Record the final teaching audio once, directly in Production, after D3 is accepted on Staging and the recorder is released to Production.** That release consists of:
- the rules merge;
- the `pinyin` Functions codebase;
- header set A;
- `PINYIN_RECORDER_AVAILABLE` set to true.

The student gate `INITIALS_CHART_AVAILABLE` **stays false** until Phase E.

**Why:**
- **No migration step and no second recording.** The recordings, version records and publication are created where they are used.
- **Students still cannot hear anything until it is intended.** Drafts are private. The first publication needs all 46. The student chart stays "Coming soon" until Phase E switches its gate.
- **Teacher identity is per Firebase project.** The owner's Google account has a **different uid** in Production. A migration would have to rewrite every `ownerUid`, the draft paths `pinyinDrafts/{uid}`, and the `ownerUid` object metadata. Recording in Production avoids this entirely.
- **Published URLs are per bucket.** Staging manifests point at the Staging bucket and must never be copied to Production.

**What Staging is for:** test material and acceptance only (D3.4/D3.6). The owner's current Staging drafts can stay there as test data.

## 2. If recordings must move after all (fallback design)

Use this if the owner prefers to record final audio on Staging before Production is ready. It is an **owner-run Admin script, dry-run by default**, in the Functions folder like the audit. It is not built yet; it would need its own approval.

| Question | Answer |
|---|---|
| What moves | Only **the owner's current drafts** for the 46 slots (one object + one version record each). Never a publication: Production publishes again through `publishPinyinChart` (Phase A §H: imports recreate versions and drafts, never a publication). |
| IDs and metadata | `slotId`, `versionId`, `chartId`, `contentVersion`, MIME type, container, codec, duration and size are copied **unchanged**. The storage path has no environment prefix (`pinyin/{chart}/{slot}/{versionId}.webm`), so it is identical in both buckets. |
| Environment-specific references | **`ownerUid`** is rewritten from the Staging uid to the Production uid of the same Google account, matched by verified email and confirmed by the owner. This applies to the version records, the draft path and the object's `customMetadata.ownerUid`. **Not copied:** tokens, `cacheControl` (set to `private, no-store`), publication marks, URLs, manifests and history. |
| Integrity | Download from Staging, compute SHA-256 and compare with the object's MD5. Upload to Production. Read back and compare SHA-256 and size. Check the WebM/Opus header bytes. A per-slot report is written. |
| Duplicates and conflicts | **Idempotent by `versionId`.** If an object with the same `versionId` already exists in Production with the same hash, it is skipped. A different hash stops the run with an error. A Production draft for the same slot with a different version is **not overwritten**: it is reported as a conflict, and replacing it needs an explicit `--replace-drafts`. Nothing is deleted on either side. |
| Retry | Each slot is independent, and each step checks before it writes: object, then version (`create`; "already exists" counts as done), then draft pointer. Re-running after an interruption completes the remaining slots without duplicates. |
| Order | Dry run (list, hashes, conflicts) → owner approval → copy → verification report → the owner reviews in Production Review & Publish → publish through the Function. |
| Boundaries | Staging stays read-only. No Production publication by the script. No deletion. The Production student gate stays closed. |

## 3. What the owner needs to decide

1. **Where to record the final 46:** in Production after the recorder release (recommended), or on Staging with the fallback migration script.
2. If Production: the order of the Production approvals (D3.5) relative to Phase E.
