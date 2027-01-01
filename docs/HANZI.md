# Hanzi section

**Owner document** for the website's Hanzi section. It is part of the Shared Development Standards v1.0 (hub: Vocabulary Library `docs/PROJECT_STANDARDS.md`).

## 1. Approved information architecture (owner, Dec 2026)

```text
Hanzi                      #/hanzi
├── Dictionary             #/hanzi/dictionary
├── Basics                 #/hanzi/basics
│   ├── Strokes            #/hanzi/basics/strokes
│   └── Radicals           #/hanzi/basics/radicals
├── Sight Characters       #/hanzi/sight-characters
│   ├── Origins            #/hanzi/sight-characters/origins
│   └── 36 Characters      #/hanzi/sight-characters/36-characters
└── Practice               #/hanzi/practice
    ├── Typing Practice    #/hanzi/practice/typing
    ├── Sorting            #/hanzi/practice/sorting
    └── Character Builder  #/hanzi/practice/character-builder
```

Do not add, remove, merge or rename these sections without owner approval. Character origins and evolution are **not** a separate section: they belong in Sight Characters → Origins, at primary-school depth. There is no six-script theory (六书) and no history course.

| Section | Role |
|---|---|
| Dictionary | Character look-up tool |
| Basics | Character fundamentals (strokes, radicals) |
| Sight Characters | Character recognition and teaching units |
| Practice | Interactive character practice |

## 2. Where it lives

- Hanzi page: `learning.hanzi` in `dist/app.mjs` (four cards, whole-card links, no arrows or badges).
- Section and Coming soon pages: `dist/hanzi/hanzi-view.mjs`. They reuse the Pinyin Basics/Practice card components in `dist/pinyin/pinyin.css`.
- Grids: `dist/hanzi/hanzi.css`. Cards have **no fixed width** and share the page width equally at every screen size, as on the Pinyin pages: four on the Hanzi page, two on Basics and Sight Characters, three on Practice. Narrow screens only tighten spacing and type.
- Typing Practice: `dist/typing/`, owner document `docs/TYPING.md`. Radicals: `dist/radicals/`, owner document `docs/RADICALS.md`. They are the built activities; the other five show Coming soon.
- Routes: `HANZI_PAGES` in `dist/routing.mjs`. Any other `#/hanzi/…` path still opens the Hanzi page. The top navigation marks Hanzi on every sub-page.

## 3. Card illustrations

| Hanzi card | Illustration (owner-supplied, 16 Dec 2026) | Colour |
|---|---|---|
| Dictionary | `assets/hanzi/home-dictionary.webp` (magnifier, 字), 446×457 | blue (unchanged, from Character Games) |
| Basics | `assets/hanzi/home-basics.webp` (学 in a 米字格, red strokes, no numbers), 431×436 | site yellow (was peach, Stroke Order) |
| Sight Characters | `assets/hanzi/home-sight-characters.webp` (人), 511×430 | pink (unchanged, from Basic Characters) |
| Practice | `assets/hanzi/home-practice.webp` (game controller), 494×385 | green / mint (unchanged, from Writing Practice) |

Transparent WebP at native size, cut from the owner's 2000×667 set (no upscaling). The former `hanzi.png` crops are no longer used on the cards; the file stays (banner). A second owner image (numbered 学 stroke order) was **not used**: it numbers 7 strokes (学 has 8; the 冖 横钩 is unnumbered) and puts the bottom 横 of 子 before the 竖钩.

Section-card illustrations H01–H07 are the **owner-supplied final set** (16 Dec 2026): `dist/assets/hanzi/h01-strokes.webp` … `h07-character-builder.webp`. Each is transparent WebP, 640 px wide, cut to the artwork from a 1536×1024 original, and under 100 KB. The temporary SVG placeholders used before them were removed.

| ID | Card | Content |
|---|---|---|
| H01 | Strokes | 一 丨 丿 丶 in a 米字格, ink bowl, brush |
| H02 | Radicals | 氵 water drop → 河 海 湖 |
| H03 | Origins | sun, mountains, river → 日 山 水 |
| H04 | 36 Characters | original scene: 鸟 日 山 木 人 马 水 |
| H05 | Typing Practice | laptop: zhōng wén → 中文 |
| H06 | Sorting | 本 林 李 → 木 basket; 太 美 → 大 basket |
| H07 | Character Builder | 日 + 月 → 明 |

## 4. Status

| Date | Milestone | Commit / environment | Result |
|---|---|---|---|
| 16 Dec 2026 | Phase A: Hanzi page, Basics, Sight Characters, Practice, routes | `c9cff6f`, branch `claude/hanzi-redesign-phase-a` (first stacked on the then-unmerged `claude/pinyin-home-basics-practice` `b6980d9`) | Local commit; owner review package delivered |
| 16 Dec 2026 | Phase A: Staging preview (owner approved) | `dist/` of `c9cff6f` on channel **`hanzi-redesign`** (the-mandarin-room-staging), version `2aa7956bcd1605ce`, expires 30 Dec 2026 | 88/88 served files identical; other channels unchanged; Auth: only this channel's domain added. Branch not pushed. Awaiting owner device acceptance |
| 16 Dec 2026 | **Owner device test on the preview (`c9cff6f`)** | MacBook, phone | **PASS** (owner). iPad testing **skipped** by the owner |
| 16 Dec 2026 | Owner-supplied illustrations: 4 Hanzi cards (`1e243bc`), H01–H07 final set | branch `claude/hanzi-redesign-phase-a` | Local commit; not yet on the preview |
| 16 Dec 2026 | **Moved onto Production** after #5/#6 were merged (owner approved) | branch **`claude/hanzi-redesign`** = the four Hanzi commits cherry-picked onto `origin/production` `a67a0e3` (no conflicts) | 248/248 unit; payload 92; production build PASS |
| 16 Dec 2026 | Preview redeployed with the final illustrations (owner approved) | `dist/` of `3112df3` on channel `hanzi-redesign` (same URL), version `ba58c5e26083285a`, expires 30 Dec 2026 21:36 | 92/92 served files identical; other channels and Auth domains unchanged. Branch not pushed |

All seven activities are Coming soon.

**Owner decisions, 16 Dec 2026:**
- **D1:** Character Library and Culture & Meaning are removed from the Hanzi page. Confirmed.
- **D2:** the structure ships first. Typing Practice Level 1, the 36 Characters resources and other content will be added gradually later. Until then each page stays Coming soon.
- **D5:** use the owner-supplied final illustrations.

## Production release

Released 16 Dec 2026 as Hosting `e105315a975ff760` from `production` `019a448` (PR #8, squash). All 92 files were verified byte-identical on themandarinroom.au and the-mandarin-room.web.app. Tag: `production/2026-12-16-e105315a975ff760`. Previous release: `4499ee81a83a9755` (`11cd006`).

The browser check `tests/browser/hanzi-redesign.browser.mjs` waits a fixed 0.9 s after a cache-ignoring reload. On themandarinroom.au that was too short, and 3 refresh-dependent checks failed (378/381). With a 3 s wait, 381/381 passed, and a manual check confirmed the refresh behaviour. On the-mandarin-room.web.app it passed 381/381 unchanged.
