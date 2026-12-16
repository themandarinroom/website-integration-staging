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
- Routes: `HANZI_PAGES` in `dist/routing.mjs`. Any other `#/hanzi/…` path still opens the Hanzi page. The top navigation marks Hanzi on every sub-page.

## 3. Card illustrations

| Hanzi card | Illustration (owner-supplied, 16 Dec 2026) | Colour |
|---|---|---|
| Dictionary | `assets/hanzi/home-dictionary.webp` (magnifier, 字), 446×457 | blue (unchanged, from Character Games) |
| Basics | `assets/hanzi/home-basics.webp` (学 in a 米字格, red strokes, no numbers), 431×436 | site yellow (was peach, Stroke Order) |
| Sight Characters | `assets/hanzi/home-sight-characters.webp` (人), 511×430 | pink (unchanged, from Basic Characters) |
| Practice | `assets/hanzi/home-practice.webp` (game controller), 494×385 | green / mint (unchanged, from Writing Practice) |

Transparent WebP at native size, cut from the owner's 2000×667 set (no upscaling). The former `hanzi.png` crops are no longer used on the cards; the file stays (banner). A second owner image (numbered 学 stroke order) was **not used**: it numbers 7 strokes (学 has 8; the 冖 横钩 is unnumbered) and puts the bottom 横 of 子 before the 竖钩.

Section-card illustrations H01–H07 are **temporary placeholders**: `dist/assets/hanzi/h0N-…-placeholder.svg`, each marked "Temporary illustration". They must be replaced by approved final artwork before a Production release.

## 4. Status

| Date | Milestone | Commit / environment | Result |
|---|---|---|---|
| 16 Dec 2026 | Phase A: Hanzi page, Basics, Sight Characters, Practice, routes | `c9cff6f`, branch `claude/hanzi-redesign-phase-a` (stacked on `claude/pinyin-home-basics-practice` `b6980d9`) | Local commit; owner review package delivered |
| 16 Dec 2026 | Phase A: Staging preview (owner approved) | `dist/` of `c9cff6f` on channel **`hanzi-redesign`** (the-mandarin-room-staging), version `2aa7956bcd1605ce`, expires 30 Dec 2026 | 88/88 served files identical; other channels unchanged; Auth: only this channel's domain added. Branch not pushed. Awaiting owner device acceptance |

All seven activities are Coming soon. **Typing Practice Level 1** and the **36 Characters** teaching resources were not found in any repository or workspace folder; the owner is to supply their location. Nothing was invented in their place.
