# The vertical chords within a key — design

**Date:** 2026-07-25
**Status:** approved, ready for planning

## Problem

`index.html` shows the key two ways: a master board for one chord at a time, and
"The key across the neck", which draws one three-string board per string set
spanning the whole 17-fret neck. Both move *along* the neck.

Nothing shows the opposite cut — everything in the key reachable inside one hand
position, across all six strings. A player who wants to stay in one place and
move through the key vertically has no view for it.

## Why six frets

Ran the app's own `generate()` over all 12 keys and every window position on a
17-fret neck, with the existing `MAXSPAN = 4` and shapes required to fit wholly
inside the window:

| Window | All 7 chords present | All 7 on ≥2 string sets | All 7 on all 4 sets |
| ------ | -------------------- | ----------------------- | ------------------- |
| 3      | 58%                  | 0%                      | 0%                  |
| 4      | 100%                 | 25%                     | 0%                  |
| 5      | 100%                 | 83%                     | 0%                  |
| **6**  | **100%**             | **100%**                | 58%                 |
| 7      | 100%                 | 100%                    | 100%                |

Six frets is the smallest window where every diatonic chord is playable on at
least two string sets, at every position, in every key — and it is one hand
position (index at *n*, pinky at *n+5*).

Six is also already the CAGED zone width: `buildRegions()` sets `hi = lo + 5`.
So this feature adds **no new fret control**. It reuses `REGIONS` and the
existing **CAGED region** chips.

## Why one inversion at a time

Density inside a 6-fret × 6-string box (36 cells, ~21 of them diatonic),
averaged over 12 keys × every position:

| Layer          | Shapes | Lit dots | Shapes sharing each dot |
| -------------- | ------ | -------- | ----------------------- |
| all 3          | 29.7   | 19.9     | **4.5**                 |
| root only      | 7.8    | 16.7     | 1.4                     |
| 1st only       | 10.9   | 19.5     | 1.7                     |
| 2nd only       | 10.9   | 18.3     | 1.8                     |

All three inversions light 20 of the ~21 diatonic cells with 4.5 shapes stacked
per dot — the board degenerates into a scale diagram and the chord tags become
unreadable. A single inversion still lights 17–19 cells at ~1.5 shapes per dot.

That is the pedagogical payload: **one inversion layer of the seven chords
already covers nearly the whole position.** The layer filter is therefore
load-bearing, not cosmetic, and its default is one layer.

## Design

### Placement

A new `<section class="panel boardcard">` immediately after "The key across the
neck". Heading: **The vertical chords within a key**. A `.note` line reports the
region label, its fret span, and the shape count.

### Region requirement

The section renders one board for the currently selected CAGED region only. When
the global **CAGED region** chip is `ALL`, the section renders a prompt instead
of a board:

> Pick a CAGED region above to see the key in one hand position.

It never stacks a board per region. Whole-neck overview already lives in the
section above.

### Controls

Two chip rows inside the section, local to it — the same pattern as the
`Sequence` row belonging to "The key across the neck".

- **Layer** — `Root` / `1st` / `2nd`. Single-select. Default `Root`. There is
  deliberately no `All` chip; all three at once is the unreadable case measured
  above.
- **Chords** — `All` / `I` / `ii` / `iii` / `IV` / `V` / `vi` / `vii°`.
  Multi-select. Default `All`. Deselecting the last chord reverts to `All`,
  matching how the existing inversion chips behave.

New state: `state.boxInv` (string) and `state.boxChords` (`Set` of chord ids).

The global **Chord** and **String set** chips do not affect this section. It has
its own chord filter, and it is all six strings by definition.

### Data

```js
function boxShapes(){
  return SHAPES.filter(sh =>
    sh.regions.includes(state.region) &&
    sh.inv === state.boxInv &&
    state.boxChords.has(sh.chord));
}
```

`generate()` already stamps `sh.regions` with every zone that wholly contains the
shape, so no new geometry is needed.

### Rendering

A single `renderBoard()` call:

- `stringSet: [0,1,2,3,4,5]`
- `fromFret: reg.lo`, `toFret: reg.hi` — always cropped, on desktop and mobile
  alike, unlike `fretWindow()` which crops only when `compact()`
- `chordTags: true`, `fretNums: true`
- `faintNotes: scaleMap(reg.lo, reg.hi)` so the scale shows under the chords
- `ghostNotes: ghostNotesFor(reg)` — still honours the global **CAGED shape
  behind** toggle
- no `zoneShade` — the entire board is the zone
- `boardScale()` for sizing; a 6-fret board fits a phone without scrolling

Dots keep their inversion colour. Only one inversion is on screen, so the colour
is uniform — that is intended, it signals which layer is active at a glance and
stays consistent with the rest of the page.

### Empty states

- Region is `ALL` → the prompt above.
- Filters yield no shapes → *"No shapes for that layer and chord selection in
  this zone. Try another layer."* This is a real case: one chord on one layer is
  genuinely absent from some zones.

### URL state

The hash gains two keys, both omitted at their defaults so existing bookmarks are
unchanged:

- `bi=` — layer, one of `root` / `1st` / `2nd` (omitted when `root`)
- `bc=` — comma-separated chord ids (omitted when all seven)

Example: `#zone=A0&bi=1st&bc=d0,d3,d4` is the I–IV–V drill in first inversion in
the second A-shape zone.

### Documentation

- One bullet added to the "How to use" list contrasting the two sections: across
  the neck versus within one position.
- One practice line: pick a zone, set `Layer = Root` and `Chords = I IV V`, play
  the progression without leaving the box, then switch layer and play it again.

## Verification

Single-file static app with no test harness. Verify in a browser:

1. All 12 keys × every zone × all 3 layers render with no console error.
2. No dot is drawn outside `[reg.lo, reg.hi]`.
3. Region `ALL` shows the prompt, not a board or a blank panel.
4. A filter combination that yields nothing shows the empty message.
5. The hash round-trips: set `bi`/`bc`, reload, state is restored.
6. Existing bookmarks without `bi`/`bc` still load at the defaults.

## Out of scope

- Any free start/end fret control. Regions are the only fret windows.
- Stacking a board per region.
- Changes to the master board or to "The key across the neck".
