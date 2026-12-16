# Pinyin rules as deployed to STAGING (Phase D2.5, 4 Dec 2026)

These files are exact copies of what was deployed to `the-mandarin-room-staging`. Each one is the live Staging ruleset that was in place before, with the Pinyin block added. No lines were removed.

| Service | Before | After |
|---|---|---|
| Firestore | `461278e1` | `2d2bab3b` |
| Storage (`the-mandarin-room-staging.firebasestorage.app`) | `c3f4007d` | `0de770e6` |

Checks:
- After the deploy, the live sources were read back and match these files byte for byte.
- In the local emulator the merged rules passed the rules check (6/6) and the end-to-end check (17/17).

**Staging bucket CORS:** one GET entry was added for `https://the-mandarin-room-staging--pinyin-recorder-kwprkuiv.web.app`. The existing github.io entry is unchanged.

**Production is unchanged:** Firestore `17af1788`, Storage `fd474066`.

Do **not** deploy these files to Production. The Production merge is `../firestore.production.proposed.rules` and `../storage.production.proposed.rules`, and it needs separate approval.
