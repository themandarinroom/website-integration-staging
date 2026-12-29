# Typing Practice (Hanzi → Practice)

**Owner document** for the Chinese typing tool. Route: `#/hanzi/practice/typing`. Phase B (Dec 2026): input engine and keyboards, with sample content only.

## 1. Structure

```text
lessons.mjs ─────────────► session.mjs ◄── native-input.mjs   (device keyboard: IME events)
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
| `lessons.mjs` | Levels, sample lessons, `validateLesson` |
| `typing-view.mjs`, `typing-app.mjs`, `typing.css` | HTML, behaviour, styles |

The code loads only when the page opens (`openTyping` in `dist/app.mjs`). The word list loads only for the page keyboard. Nothing is stored or sent. Level and keyboard are in the address: `?level=4&keyboard=native|interactive`.

## 2. Scoring rules

- Text is matched from the start. Nothing after the first wrong character counts until it is fixed.
- One point per correct Hanzi. Punctuation must be the exact Chinese mark, and earns 0 (`DEFAULT_RULES`).
- One submission that is exactly one approved unit at its position earns 1 bonus. Complete sentences never do.
- Points are computed from the current text and its submissions, never added up. Deleting, retyping and repeated events cannot farm points.
- Line breaks and spaces are layout: optional and never wrong. (Phase A required Enter; changed because a missing or extra space is invisible to a student.)
- Units are reviewed data with a text position (`{start, text}`). Automatic word segmentation is not used.

## 3. Native keyboard: what counts as one submission

- One `compositionend`, or one text insertion outside a composition (for example a predicted word).
- The browser's reported text must match the field. If it does not, the characters count but there is no bonus.
- Paste, drop and unknown sources are refused, or earn nothing.
- **Limit:** if a student picks 我喜欢 and then 打篮球 from one unbroken run of pinyin, the system keyboard may report one submission (the whole sentence), so no bonus. Confirming each word separately avoids this.
- **Input log:** add `&log=1` to the address for a button that shows every event. Use it to record real iPad behaviour.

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
- **Coverage (29 Dec 2026, 444 published vocabulary items):** 438 on the first page of choices; all 503 characters can be typed.

## 5. Tests

- `tests/typing-engine.test.mjs`: engine, IME events, keyboard, candidates, lessons, wiring.
- `tests/browser/typing.browser.mjs`: headless Chrome with real key and composition events, all levels, Chromebook and iPad sizes. Parts can run at the same time. Emulation is not a device test.

## 6. Status

| Date | Milestone | Result |
|---|---|---|
| 29 Dec 2026 | Phase B on branch `claude/chinese-typing` | Local tests and emulated browser checks pass. Owner device acceptance pending. Not in Production |
| 29 Dec 2026 | Staging preview, channel `chinese-typing`, `dist/` of `5aa50e1`, expires 12 Jan 2027 | 107/107 files identical; 120/120 emulated browser checks on the preview. Auth domains unchanged |
