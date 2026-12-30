# Typing Practice (Hanzi → Practice)

**Owner document** for the Chinese typing tool. Route: `#/hanzi/practice/typing`. Phase B (Dec 2026): input engine and keyboards. Phase C (from 30 Dec 2026): Levels 1–4 use the Vocabulary Library; Level 5 has four short texts approved by the owner.

**Milestones:** B1 implementation and automated tests · B2 desktop browser acceptance · B3 physical device acceptance (iPad 7, iPad 9, Chromebook; about one month later). Phase C may start before B3. On 30 Dec 2026 the owner decided to release before B3 and to test the devices together with other deferred checks after school starts. **B3 is deferred, not passed.** A simulator or emulated viewport is never a B3 pass.

## 1. Structure

```text
exercises.mjs, lessons.mjs ► session.mjs ◄── native-input.mjs   (device keyboard: IME events)
text, pinyin, units        text, points,  ◄── web-keyboard.mjs (page keyboard: physical + screen keys)
                           bonus, grey             ▲
typing-app.mjs draws the session              candidates.mjs ◄── lexicon-data.mjs
```

| File in `dist/typing/` | Job |
|---|---|
| `session.mjs` | The only judge of correctness, points and bonus. All five levels and both keyboards use it |
| `native-input.mjs` | Turns text-field and composition events into submissions |
| `web-keyboard.mjs` | One state machine for physical and screen keys: pinyin, choices, Shift, punctuation, caret, highlights |
| `candidates.mjs` | Pinyin → Chinese. Takes letters only; it never sees the exercise or the bonus units |
| `lexicon-data.mjs` | Generated word list. Do not edit; see §4 |
| `exercises.mjs` | The owner's exercises for Levels 1–4: which published sets, in which order; Level 4 bonus words; the Level 5 texts |
| `content.mjs` | Published content → lessons, or a reason for leaving it out |
| `lessons.mjs` | Levels, the lesson format, the owner's test sentences (`level=4&set=sample`, only where diagnostics are allowed), `validateLesson` |
| `timer.mjs` | The clock and the shortest times; the only file that may store anything |
| `diagnostics.mjs` | IME Diagnostics for testers (§3) |
| `typing-view.mjs`, `typing-app.mjs`, `typing.css` | HTML, behaviour, styles |

The code loads only when the page opens (`openTyping` in `dist/app.mjs`). The word list loads only for the page keyboard. Nothing is stored or sent. Level, exercise and keyboard are in the address: `?level=2&set=fruit&keyboard=native|interactive`. Published words are read when an exercise opens, so a change in the Vocabulary Library appears here without a release. If they cannot load, the page offers Try again.

## 2. Scoring rules

- Text is matched from the start. Nothing after the first wrong character counts until it is fixed.
- One point per correct Hanzi. Punctuation must be the exact Chinese mark, and earns 0 (`DEFAULT_RULES`).
- One submission that is exactly one approved unit at its position earns 1 bonus. Complete sentences never do.
- Points are computed from the current text and its submissions, never added up. Deleting, retyping and repeated events cannot farm points.
- Line breaks and spaces are layout: optional and never wrong. The page keyboard's Enter only confirms a choice.
- Units are reviewed data with a text position (`{start, text}`). Automatic word segmentation is not used.

### Practice screen (owner decision, 30 Dec 2026)

This replaces two Phase B rules: "finished text turns grey" and "no red marks".

- The whole exercise is on one screen (`joinLessons`): one text, one item per line for the session, so scoring is unchanged. There is no Next button; Finish opens when everything is right.
- **Grey** = not typed yet, **black** = right, **red** = what was typed instead of the right character. Pinyin and Hanzi change together; size and position never change.
- The cursor moves on by itself after each choice, also into the next word or sentence. Clicking a character moves it there (page keyboard).
- The page keyboard types straight into the text and has no text field; unconfirmed pinyin is shown beside the choices. The iPad needs a real text field for its own keyboard, so the field stays there.
- Characters after a mistake turn black if they are right, but points wait until the mistake is fixed.
- Text size is the largest that fits, down to 24 px. Short texts run on without line breaks when that keeps them larger. Below 24 px the text scrolls with the cursor (not needed at any tested size).
- Level cards show level and title only. Exercise cards show English, Chinese and the cover of the first set. Numbers and Family have no saved cover, so they use the site's own picture (`art`).

## 3. Native keyboard: what counts as one submission

- One `compositionend`, or one text insertion outside a composition (for example a predicted word).
- The browser's reported text must match the field. If it does not, the characters count but there is no bonus.
- Paste, drop and unknown sources are refused, or earn nothing.
- **iPad, one unbroken run of pinyin** (seen in the iPad 9 simulator, iPadOS 27.3, 29 Dec 2026; device check is B3): after `woxihuandalanqiu`, choosing 我喜欢 keeps the composition open (`我喜欢da lan qiu`). Choosing 打篮球 then sends one `compositionend` with the whole text. Result: 6 points, no bonus. Confirming each group before typing the next gives the bonus.
- The step `我喜欢da lan qiu` is visible in `compositionupdate`. Using it as a boundary is possible but is a rule change: **owner decision, not implemented**.
- **Open observation (iPad 9 simulator, 30 Dec 2026):** the first fast run after a cold start of the simulator gave 爸爸/妈妈/你 = 4 + 0 instead of 4 + 2. It was not recorded, and the same keys afterwards gave 4 + 2 (and 6 + 3 for three words). Likely the keyboard was not ready and took the run as one submission; not proven. Check on real devices (checklist A18).
- A predicted word (tapped without pinyin) arrives as its own composition and counts as one submission.

### IME Diagnostics

- Add `&log=1` to the address. It works only on preview channels, `localhost` and `127.0.0.1` (`diagnosticsAllowed`); the public website ignores it.
- **Records:** composition, beforeinput, input and key events; confirmed text; position; point and bonus changes; the reason for every submission; visible-area changes; browser and device facts.
- **Export JSON**, Copy, Clear. The record is in page memory only: never saved in the browser, never sent. No name or account is recorded.
- It observes the session from outside. A browser test compares text, points and messages with and without it.
- Reasons come from the scoring code itself (`submissions` in `snapshot()`), so they cannot disagree with the score.

## 4. Candidate engine decision

| Option | Result |
|---|---|
| `pinyin-ime` (npm, MIT) | Rejected: 4.3 MB dictionary, its own editor element, young package, no filter for students |
| `pinyin-pro` | Rejected: converts Hanzi → pinyin, the wrong direction |
| Phase A sample list | Rejected: a few dozen syllables, and its candidates were built from the answer |
| **Chosen:** own small engine + open dictionary | ~200 lines, no dependency, filtered list, 314 KB (147 KB gzip), about 1 ms per look-up on the development Mac |

- **Source:** Google Pinyin dictionary, Android Open Source Project, Apache-2.0 (`LICENSE-lexicon.txt`). 15,000 most common words and 5,000 character readings.
- `scripts/typing-lexicon/supplement.txt` adds primary-school words, numbers and ages. `denylist.txt` removes words unsuitable for students.
- **Rebuild:** command at the top of `scripts/typing-lexicon/build.mjs`. The source file's SHA-256 is pinned.
- **Coverage (29 Dec 2026, 444 published vocabulary items):** 438 on the first page of choices; all 503 characters can be typed. The other six can all be typed:

| Item | Now | Cause |
|---|---|---|
| 鸡 `ji`, 杏 `xing` | 12th choice (page 2) | ranked by adult web text |
| 梨 `li` | 15th choice (page 2) | same |
| 合上书 | in parts: 合上 (2nd), 书 (1st) | not a dictionary word |
| 忍者赛道 | in parts: 忍者 (1st), 赛道 (5th) | not a dictionary word; 赛道 rare |
| 我可以借一支铅笔吗 | in parts: 我可以, 借, 一支 (4th), 铅笔, 吗 | whole sentence; no bonus is lost |

- **30 Dec 2026:** all readings of a syllable are now offered (before: the first 40), because 愉 `yu` could not be typed by itself. The first two pages are unchanged for all 13,709 readings.
- **Proposal (tried, not applied):** (1) a reviewed list of everyday nouns by category (animals, fruit, body, nature…) ranked higher for all exercises; (2) general additions 合上书, 赛道, 一支. Trial result: 442 of 444. 鸡 moved to 10th and needs a slightly higher rank. Both lists are general, never read from the current exercise.

## 5. Tests

- `tests/typing-engine.test.mjs`: engine, IME events, keyboard, candidates, lessons, wiring.
- `scripts/typing-content/audit.mjs`: read-only count of published content for Phase C.
- `tests/browser/typing.browser.mjs`: headless Chrome with real key and composition events, all levels, Chromebook and iPad sizes, diagnostics. One part per screen size plus keyboard, native and exercises; `list` prints them, 7 at a time take about a minute. Emulation is not a device test.

## 6. Status

| Date | Milestone | Result |
|---|---|---|
| 29 Dec 2026 | Phase B on branch `claude/chinese-typing` | Local tests and emulated browser checks pass. Owner device acceptance pending. Not in Production |
| 29 Dec 2026 | Staging preview, channel `chinese-typing`, `dist/` of `5aa50e1`, expires 12 Jan 2027 | 107/107 files identical; 120/120 emulated browser checks on the preview. Auth domains unchanged |
| 29 Dec 2026 | B1: diagnostics, Phase C content adapter | Unit 296/296; Chrome 132/132; WebKit view 18/18; iPad 9 **simulator** with the system Pinyin keyboard: 7 checks as expected |
| 29 Dec 2026 | Preview updated: `dist/` of `a589920`, expires 28 Jan 2027 | 109/109 files identical; Chrome 132/132 and WebKit view 18/18 on the preview. B2 (owner, Mac Safari and Chrome) and B3 pending |
| 30 Dec 2026 | Phase C, Levels 1–3: 11 exercises. Preview = `dist/` of `5f2aa86`, expires 29 Jan 2027 | Unit 299/299; Chrome 184/184 locally and on the preview; 110/110 files identical. B2 and B3 pending |
| 30 Dec 2026 | Owner's five changes: one-screen exercises, grey/black/red, running cursor, simpler cards, covers. Preview = `dist/` of `6548158`, expires 29 Jan 2027 | Unit 301/301; Chrome 259/259 locally and on the preview; WebKit view 18/18; 110/110 files identical. B2 and B3 pending |
| 30 Dec 2026 | Level 4 (four exercises) and Show English. Preview = `dist/` of `ce47035` (`c84dba6` + one capital letter in the Level 5 English), expires 29 Jan 2027 | Unit 303/303; Chrome 554/554 on the preview; WebKit view 18/18 on `c84dba6`; every file identical. B2 and B3 pending |
| 30 Dec 2026 | Clock and shortest times. Preview = `dist/` of `f16ecf6`, expires 29 Jan 2027 | Unit 305/305; Chrome 567/567 on the preview; WebKit view 18/18 (typing only, not the clock); every file identical. B2 and B3 pending |
| 30 Dec 2026 | **B2, reported by the owner on build `f16ecf6`:** Mac Safari and Mac Chrome with the macOS Pinyin keyboard, C1–C9 pass; Mac Chrome with the page keyboard, B1–B15 pass | C7 (whole sentence typed, chosen in two steps) = 6 + 0 in both browsers. B16–B20 passed later the same day, with preview `442a01c` live. **B2 complete.** Not a Chromebook or iPad result |
| 30 Dec 2026 | Choices follow the cursor. Preview = `dist/` of `442a01c`, expires 29 Jan 2027 | Unit 305/305; Chrome 707/707 on the preview; WebKit view 18/18 (native typing only); every file identical. Owner check B20 passed; B3 pending |
| 30 Dec 2026 | Level 5: four approved short texts, samples removed. Preview = `dist/` of `b7accc4`, expires 29 Jan 2027 | Unit 306/306; Chrome 885/885 on the preview; WebKit view 18/18 (native typing only); every file identical. B3 pending |
| 30 Dec 2026 | Level 5 set as Chinese paragraphs (`4b6b91c`), then two more Level 3 exercises. Preview = `dist/` of `2aa9855`, expires 29 Jan 2027 | Unit 307/307; Chrome 1043/1043 on the preview (two earlier runs hit slow downloads: the test now waits 15 s instead of 6 s for words and pictures); WebKit view 18/18 (native typing only); every file identical. B3 pending |
| 30 Dec 2026 | **Owner, on the Mac, with preview `2aa9855` live:** B21 (Level 5 paragraphs) and B22 (new Level 3 exercises) pass | All Mac checks to date pass. Not a Chromebook or iPad result; B3 pending |
| 30 Dec 2026 | **Owner decision:** open the PR, merge and deploy to Production now; iPad 7, iPad 9 and Chromebook checks (B3) deferred until school starts | Not tested on these devices. Watch: one unbroken run of pinyin on the iPad (§3), and the first fast run after a cold start |
| 30 Dec 2026 | Credit line below the keyboard (owner request), same wording as the other tools: App created by Wei Wang · The Mandarin Room © 2026 · Typing v0.1 · Dec 2026. `VERSION` in `typing-view.mjs`; change it with each release | Unit 307/307; Chrome 1223/1223 on the Production build. Left out when the visible height is 520 px or less, so the text keeps its room |
| 30 Dec 2026 | **Released to Production:** Hosting `b5dd315f0d0034b8` from `02160dc` (#16) | 112/112 files identical on both domains. B3 deferred until school starts |
| 30 Dec 2026 | Mac, native keyboard: the system's choices follow the cursor (owner request). Preview = `dist/` of `a260440`, expires 29 Jan 2027. **Not in Production** | Unit 307/307; Chrome 1272/1272 on the preview; WebKit view 18/18, and the position it reports to the system is within 10 px of the box at every character of four exercises. Real macOS Pinyin choices not seen by any test: owner checks C1–C9 and C10–C14 pending |
| 30 Dec 2026 | **Owner, on the Mac, with preview `a260440` live:** C1–C14 pass (native keyboard, choices at the cursor) | Not a Chromebook or iPad result. Production release awaits the owner's approval |
| 30 Dec 2026 | **Released to Production:** Hosting `179f2f6918a6db51` from `a1ac452` (#19) | 112/112 files identical on both domains. B3 still deferred |

## 7. Phase C content

**Level 5, approved by the owner on 30 Dec 2026:** About Me (30 characters), My Family (39), My Favourite Food (48), Chinese New Year (39). Text, pinyin, English and bonus words are written line by line in `exercises.mjs` (`lines`), not read from the Vocabulary Library; only the card pictures come from it. A whole line in one submission earns no bonus.

**Level 5 layout (owner request, 30 Dec 2026):** each text is one Chinese paragraph: sentences run on, the first line starts two characters in, the other lines start at the left edge, no line starts with a closing mark. Because the sentences share lines, Show English gives one English paragraph below the Chinese one, same colour and size as elsewhere.

**Level 4, approved by the owner on 30 Dec 2026:** How Are You? 5 sentences, Age 5, Asking Permission 6, Classroom Communication 6. Bonus words are written by sentence in `exercises.mjs`. A whole sentence in one submission earns no bonus. Classroom Communication is published without final marks, so typing adds 。; the database is unchanged. Known limit: the page keyboard does not offer 借一支铅笔 as one choice (借 + 一支铅笔 works and earns 1).

**Show English:** a button in every exercise shows the published English under each word or sentence, in light blue (#3b92d1) at the pinyin size; the same button hides it. Off at the start, never affects typing or points. English for 男, 女 and the test sentences was written for this tool and approved by the owner on 30 Dec 2026.

**Clock and shortest times (owner request, 30 Dec 2026):** the clock stands at the top right of every exercise. It starts with the first key (unconfirmed pinyin included), stops at Finish and goes back to 00:00 with Restart or Play again. Finish shows Your time, Best today and Best ever, this run included; New record! needs an earlier time to beat. Times are kept in this browser's local storage (`tmr-typing-times-v1`) without names, separately for each exercise, keyboard and number of characters, so a changed word list starts new records. Diagnostics runs have their own records. Limits: records are per device and browser, shared by everyone who uses it, and gone when site data is cleared; Safari may also remove them after about 7 days without a visit.

**Choices at the cursor (owner request, 30 Dec 2026):** on the page keyboard the pinyin and its choices float just below the character to type, or above it when there is no room, only while pinyin is waiting. They never cover that character or the keys. The place depends on the cursor only; the choices and their order are unchanged. With a native keyboard the system decides where its choices stand.

**Native keyboard on a Mac (`fieldAtCursor`, 30 Dec 2026):** the system draws its own choices beside the text field, and a page cannot move them. So on a Mac (no touch) the field itself stands at the cursor. It still holds the whole text, moved out of sight, and is seen only while pinyin is unconfirmed. Layout only: `session.mjs` and `native-input.mjs` are unchanged. The cursor in the text follows the arrow keys and clicks, because the field is no longer seen. On an iPad the choices belong to its own keyboard and cannot move; Windows and ChromeOS are untested. Both keep the field below the text.

**macOS Pinyin, one composition chosen in steps (owner's records, 30 Dec 2026):** while composing, Safari and Chrome show 我喜欢da lan qiu, but both report one submission, 我喜欢打篮球, at the end. It scores 6 + 0, the same as the iPad 9 simulator. The rule stays: only a reported submission can earn a bonus.

**Levels 1–3, chosen by the owner on 30 Dec 2026** (`exercises.mjs`):

| Level | Exercises (items) | Rule |
|---|---|---|
| 1 | Numbers 11 · Nature 14 · Pets & Chinese Zodiac 14 · Pronouns & Gender 8 | Only the single characters of the sets. Pronouns & Gender is a fixed list, because the set has 男生/女生, not 男/女 |
| 2 | Family 7 · Colours 15 · Fruit 20 · Food 17 · Countries 26 · Australian States and Territories 8 | Every item of the sets. The item is the bonus unit; single characters (我, 吃, 茶…) earn no bonus |
| 3 | Chinese New Year & Christmas 6 · Classroom Routines 11 · Greetings & Manners 9 | Chinese New Year III + Christmas III. The phrase earns 1 bonus; ！ must be typed and earns 0. 新年快乐！ is in both sets and used once. Classroom Routines and Greetings & Manners join sets I–III and keep only the phrases the owner approved (`only`): 14 words and 4 short sentences are left out. 合上 also earns the bonus, because the page keyboard offers 合上 + 书 |

The same text is used once per exercise.

**Sources counted on 29 Dec 2026, before this choice:**

| Level | Source | Found on 29 Dec 2026 (published, read-only) |
|---|---|---|
| 1 | Hanzi: Sight Characters, 36 Characters | **None yet:** both pages are still being prepared. The Vocabulary Library has 49 single characters |
| 2 | Vocabulary Library | 366 words and phrases; the item itself is the bonus unit |
| 3 | Reviewed sample phrases | The 3 Phase B samples. More need the owner's review |
| 4 | Speaking Practice, Vocabulary sentences | 31: 22 vocabulary + 9 speaking lines |
| 5 | Speaking Practice short texts, dialogues | **None yet:** each practice has only two separate lines |

- `content.mjs` returns a normal lesson or a reason. It never repairs text, adds punctuation or guesses pinyin.
- Speaking word boxes are **not** bonus units. Units in sentences come only from reviewed positions (`withReviewedUnits`).
- Speaking Practice cannot be listed without a teacher account. Only each year's current practice (Years 2–6) is public.
- One line is left out: 我叫Charlie (Latin letters cannot be typed on the page keyboard).

## 8. Staging preview until B3

- Firebase preview channels last at most 30 days. Redeploying to the same channel before it expires keeps the address and restarts the 30 days.
- If it does expire, the channel is deleted and a new deploy gets a **new address**. The checklist must then be updated.
- Deploy: `firebase hosting:channel:deploy chinese-typing --expires 30d --no-authorized-domains --config firebase.card-navigation-staging.json --project the-mandarin-room-staging`
