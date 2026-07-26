# Playing a progression in one position — design

**Date:** 2026-07-25
**Status:** approved, ready for planning
**Scope:** Phase 1 (visualise). Phase 2 (tempo practice) is a separate spec.

## The workflow this serves

> Pick a song. Play the triads for it inside one section of the neck. Know which
> CAGED shape is behind what you are playing and which position you are in.
> Improvise short runs in that scale, then land back on the triad.

Everything below exists to make that loop visible on one board. Phase 2 —
choosing a progression and a tempo and being cycled through it — builds on the
same state and is specced separately.

## Problem

`index.html` cuts the key two ways, both of which move *along* the neck: the
master board shows one chord at a time across 17 frets, and "The key across the
neck" shows one three-string board per string set, also across 17 frets.

Nothing shows the opposite cut — everything reachable without moving your hand.
A player following a song in one position has no view for it.

## Measurements

All figures produced by running the app's own `generate()` over all 12 keys and
every window position on a 17-fret neck, with the existing `MAXSPAN = 4` and
shapes required to fit wholly inside the window.

### Why six frets

| Window | All 7 chords present | All 7 on ≥2 string sets | All 7 on all 4 sets |
| ------ | -------------------- | ----------------------- | ------------------- |
| 3      | 58%                  | 0%                      | 0%                  |
| 4      | 100%                 | 25%                     | 0%                  |
| 5      | 100%                 | 83%                     | 0%                  |
| **6**  | **100%**             | **100%**                | 58%                 |
| 7      | 100%                 | 100%                    | 100%                |

Six frets is the smallest window where every diatonic chord is playable on at
least two string sets, at every position, in every key — and it is one hand
position. It is also already the CAGED zone width (`buildRegions()` sets
`hi = lo + 5`), so this feature adds **no new fret control**. It reuses
`REGIONS` and the existing **CAGED region** chips.

### Why mixed inversions, filtered by progression

An earlier draft of this spec restricted the board to one inversion at a time,
on the grounds that all three at once was unreadable. That measurement was
correct but taken on the wrong view — it assumed all seven chords were on screen.

| Chords shown | Strings | Shapes | Lit dots | Shapes per dot |
| ------------ | ------- | ------ | -------- | -------------- |
| all 7        | all 6   | 29.7   | 19.9     | 4.5            |
| I–V–vi–IV    | all 6   | 17.3   | 18.8     | 2.8            |
| I–V–vi–IV    | one set | 4.7    | 8.9      | 1.6            |
| I–IV–V       | one set | 3.5    | 8.7      | 1.2            |

Filtered to a progression, all three inversions is the readable case and the
musically correct one: following a song in one position means taking whichever
inversion is nearest, not forcing every chord into root position. **The
progression is the primary filter; inversions are mixed by default.**

In every row above, the count of boxes missing one of the progression's chords is
**0%**. Any three- or four-chord progression is playable in any six-fret box, in
any key. The workflow never hits a dead end.

### Why the route picks its own string set

Route cost is the sum of per-string fret movement between consecutive shapes,
with the loop closed back to the first chord. Solved exactly per string set.

| String set | Boxes with no route |
| ---------- | ------------------- |
| 1·2·3      | 0%                  |
| 2·3·4      | 0%                  |
| 3·4·5      | 25%                 |
| 4·5·6      | 25%                 |

**0 of 156 (key, box) pairs have no usable string set**, so auto-selection always
succeeds. On the best set, I–V–vi–IV costs 3.0 frets of total finger movement per
chord change — roughly one fret per finger.

A nearest-neighbour route computed across all six strings at once would be free
to jump from strings 4·5·6 to 1·2·3 between chords: minimal by distance, useless
to play. Confining the route to one string set and choosing that set by total
cost avoids this, and removes the need for a string-set control.

### Why there is no inversion filter

An intermediate draft carried a multi-select inversion filter. Measured across
every key and zone, narrowing it breaks the route:

| Inversions allowed | Zones with no route |
| ------------------ | ------------------- |
| any single one     | 100%                |
| Root + 1st         | 43%                 |
| Root + 2nd         | 43%                 |
| 1st + 2nd          | 7%                  |
| **all three**      | **0%**              |

On one string set a given chord recurs in a fixed inversion only every 12 frets,
so four of them rarely coexist inside six. The only reliably working setting is
all three, which is also the musically correct one. The control is cut: the
board always mixes inversions.

### Why alternatives are shown per string set

On a single string set inside one zone there is roughly one voicing per chord
(4.7 shapes for a four-chord progression), so in route mode there is almost
nothing to dim. Drawing candidates from all four sets instead buries the board —
17 shapes covering nearly every cell, leaving the scale layer nowhere to render.

So the two view modes divide cleanly: **Route** draws only the chosen set's
shapes, and **All options** draws every voicing on all four sets for when you
want to survey the zone.

## Design

### Placement

A new `<section class="panel boardcard">` immediately after "The key across the
neck", headed **The vertical chords within a key**. A `.note` line reports the
region, its fret span, the chosen string set and the route's total movement.

### Region requirement

One board, for the selected CAGED region only. When the global **CAGED region**
chip is `ALL`, the section renders a prompt instead of a board:

> Pick a CAGED region above to see the key in one hand position.

It never stacks a board per region — the whole-neck overview is the section above.

### Controls

Three chip rows, local to the section.

- **Progression** — presets `I–V–vi–IV`, `I–IV–V`, `ii–V–I`, `I–vi–IV–V`,
  `12-bar blues`, plus `Custom`. Default `I–V–vi–IV`.
- **Custom builder** — shown only when `Custom` is active. Tapping a degree chip
  appends it to an ordered list; repeats allowed; `Undo` and `Clear` alongside.
  The list is ordered because the route depends on order, and Phase 2 steps
  through it.
- **Show** — `Route` / `All options`, default `Route`; and `Scale` / `No scale`,
  default `Scale`. `Route` draws the chosen string set only; `All options` draws
  every voicing on all four sets.

There is no inversion control — all three are always mixed, for the reason
measured above.

New state: `state.prog` (ordered array of chord ids), `state.progPreset`,
`state.routeOnly` (bool), `state.boxScale` (bool).

The global **Chord** and **String set** chips do not affect this section. It has
its own progression control, and the route chooses its own string set.

### Route selection

```
for each string set si:
    candidates[i] = shapes in region, on si, chord = prog[i], any inversion
    if any candidates[i] is empty: skip this set
    cost(a,b) = Σ over the three strings |fret_a − fret_b|
    solve exactly for the minimum-cost cycle prog[0] → … → prog[n-1] → prog[0]
choose the set with the lowest total cost
tie-break toward the higher-pitched set (comping range)
```

Candidate counts are small (~4 per chord), so exhaustive dynamic programming over
each starting candidate is trivial and exact — no heuristic needed.

The fallback is reachable, though never by a preset. `buildRegions` clamps the
zones at each end of the neck, so the 72 zones are not uniformly six frets:
seven are five frets, fifty-eight are six, seven are seven. In a five-fret zone
no single string set carries all seven degrees.

Measured over every key and zone: **all 360 preset routes resolve**, and an
all-seven-degree custom progression fails in 2 of 72 zones — B's top A-shape
zone and G♭'s E-shape zone, both five frets wide. So the guard is live code for
long custom progressions, and the `All options` fallback is a state the UI must
render properly.

### Rendering

A single `renderBoard()` call:

- `stringSet: [0,1,2,3,4,5]` — always all six strings
- `fromFret: reg.lo`, `toFret: reg.hi` — always cropped, on desktop and mobile
  alike, unlike `fretWindow()` which crops only when `compact()`
- route shapes at full strength, each tagged with its chord name and a step badge
  numbering it in progression order
- in `All options`, every voicing on all four sets is drawn with the route still
  emphasised and the rest dimmed
- `ghostNotes: ghostNotesFor(reg)` — the CAGED grip behind, honouring the global
  **CAGED shape behind** toggle. With the zone label this answers "which shape am
  I in, and where".
- scale tones in the box that are not in any drawn triad render as visible
  outlined dots, not the current near-invisible pale fill. These are the improv
  targets between triads and must be legible.
- a six-fret board can afford a larger grid than the whole-neck boards:
  `fw: 88, ss: 44, r: 15` when not `compact()`, with `numOffset` and `padB`
  derived from `r` so the fret numbers clear the dots.

### Changes required to `renderBoard()`

This is no longer a zero-touch integration. Four additions:

1. `dimOthers` currently holds a single shape uid. It must accept a `Set` of
   uids so a whole route can be emphasised rather than one shape.
2. Chord tags stagger over two rows (`tagRow++ % 2`). That is enough across 17
   frets but collides badly when eight labels crowd six frets. Replace with
   greedy row packing: sort tags by centre x, drop each into the lowest row whose
   previous label has cleared, then grow `padT` to fit the rows used.
3. A `stepBadges` option mapping uid → step number, drawn with the chord tag.
4. A `scaleNotes` option rendered as outlined dots, distinct from the existing
   `faintNotes` pale fill.

All four are additive and default to today's behaviour, so the master board and
"The key across the neck" are unaffected.

### Empty states

- Region is `ALL` → the prompt above.
- Custom progression has fewer than two chords → *"Add at least two chords to
  see a route."*
- A long custom progression in one of the seven five-fret zones → no string set
  carries it, so the board names the missing chord and falls back to
  `All options`. Presets never reach this.
- Custom progression is empty → *"Add at least two chords to see a route."*

### URL state

The hash gains four keys, all omitted at their defaults, so existing bookmarks
are unchanged:

- `prog=` — ordered comma-separated chord ids, e.g. `d0,d4,d5,d3`
- `route=0` — when showing all options
- `scale=0` — when the scale layer is hidden

### Documentation

- One bullet in the "How to use" list contrasting the three sections: one chord
  everywhere, the key along the neck, and a progression inside one position.
- One practice line describing the loop this is built for — play the route, then
  improvise in the scale between the triads, then land back on the next one.

## Verification

Single-file static app with no test harness. Verify in a browser:

1. All 12 keys × every zone × all five presets render with no console error.
2. No dot is drawn outside `[reg.lo, reg.hi]`.
3. Every route stays on one string set, and the reported cost matches the drawn
   shapes.
4. Region `ALL` shows the prompt, not a board or a blank panel.
5. Chord tags never overlap, at any zone, in any key.
6. A custom progression of one chord shows the "add at least two" message; a
   seven-degree custom progression in B's top A-shape zone names the missing
   chord and falls back to `All options`.
7. The hash round-trips, and bookmarks without the new keys load at the defaults.

## Phase 2 — separate spec

Choosing a progression and a tempo and being cycled through it: bar counting,
auto-advance, the scale for the current chord, and count-in. It reuses
`state.prog` and the route from this phase, which is why the progression is
stored ordered rather than as a set.

## Out of scope for Phase 1

- Any free start/end fret control. Regions are the only fret windows.
- Stacking a board per region.
- Audio, tempo, or playback of any kind.
- Changes to the master board or to "The key across the neck".
