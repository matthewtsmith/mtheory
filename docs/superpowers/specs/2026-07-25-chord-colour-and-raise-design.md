# Chord colour, inversion borders, and raise-to-top — design

**Date:** 2026-07-25
**Status:** approved from an interactive mockup, ready for planning
**Applies to:** the "The vertical chords within a key" section only
**Builds on:** `2026-07-25-vertical-chords-design.md`

## What changes

Today colour encodes **inversion** across the whole app — blue root, orange 1st,
green 2nd — and every section's legend says so. In this section only, colour
starts encoding **which chord** instead, and inversion moves to the number of
borders drawn around each note.

This is a deliberate divergence. The master board and "The key across the neck"
keep the inversion colours untouched. Only this section speaks the new language,
and its legend states it.

## Why

With a four-chord progression drawn in one six-fret box, the shapes overlap
heavily. Inversion colour told you what you already knew from the tag, and gave
no help tracing which dot belonged to which chord. Chord colour does the work
that matters: following one chord through the tangle. Verified in the mockup's
worst case — `All options` with the 12-bar blues, twelve shapes across all four
string sets — where blue, red and amber stay traceable across the whole board.

## Palette

One hue per scale degree, fixed, independent of key:

| Degree | Hex | Note |
| ------ | --- | ---- |
| I | `#2E6FD9` | blue |
| ii | `#8A4FD0` | violet |
| iii | `#12968E` | teal |
| IV | `#D9822B` | amber |
| V | `#C93A3A` | red |
| vi | `#4C9A2A` | green |
| vii° | `#6B7280` | slate — deliberately muted; it is the unstable chord and should not shout |

Hues are spread so that neighbours in the key are far apart on the wheel.

## Inversion as borders

Concentric rings **outside** the note dot, drawn in the chord's colour with white
between them, so the dot's radius stays constant and its interval label stays
legible:

- **Root position** — 1 border (the dot itself)
- **1st inversion** — 2 borders
- **2nd inversion** — 3 borders

In the mockup, with dot radius `r`, ring *i* (counting from 1) is a circle of
radius `r + i*4`, `fill:#fff`, `stroke:` the chord colour, `stroke-width:2.2`,
drawn before the dot so the dot sits on top.

**Rejected alternative: layered outlines around the whole shape** (1/2/3 parallel
outlines around the connector blob). Tried in the mockup and clearly worse — it
fattens every shape, and a near-vertical shape's outlines collapse into an
unreadable band. Do not revisit without new evidence.

## Notes shared by several chords

A note frequently belongs to two or three of the chords on screen. Two earlier
attempts both failed:

- letting each shape draw its own dots means the last one drawn wins, and a chord
  whose notes are all shared **disappears completely** (observed: C invisible in
  the default I–V–vi–IV view);
- drawing a shared note in a single neutral colour hides which chords claim it.

**The rule:** a note owned by *k* drawn shapes is split into *k* pie wedges, one
per owner, in each owner's colour, starting at twelve o'clock and going
clockwise in the order the shapes appear. A note with one owner is a plain disc.
When a chord is raised (below), it claims its shared notes entirely — the wedges
hide and the full-colour disc shows — so its voicing reads as one shape.

## Raise to top

Any shape, and its label, responds to both hover and click:

- **hover** raises the chord while the pointer is over it;
- **click** pins it raised; clicking it again, or clicking the board background,
  releases it. Pinning is what makes this usable on touch, where hover does not
  exist.

Raised means three things at once: the chord's group is re-appended so it draws
on top; every other shape and label drops to `opacity: 0.16`; and the raised
chord claims its shared notes as described above. Only one chord is raised at a
time. A pin outlives hovering elsewhere.

## The chord list

The section gains a list of the chords currently drawn, in progression order.
Each row carries the colour swatch, the step number(s) from the route, the chord
name, its roman numeral, and its inversion.

**Placement is responsive: to the right of the fretboard when there is room for
it, below the fretboard when there is not.** Prefer a CSS-only solution — a flex
row that wraps, with the board at its natural width and the list given a
flex-basis wide enough to be readable — over measuring widths in JavaScript.
When beside the board the list reads as a column; when it wraps below it may
flow as rows.

Each row is also a control: hovering or clicking it raises that chord exactly as
hovering or clicking the shape does. This makes the raise behaviour discoverable
and gives touch users a comfortably sized target.

The list replaces the current inversion swatches in this section's legend. What
remains alongside it: the scale-tone key, the CAGED-grip key, and a line
explaining that border count means inversion.

## Out of scope

- Any change to the master board or "The key across the neck" — they keep
  inversion colours, and their legends are untouched.
- Changing what the route solver picks. This is presentation only.
- Colour-blind-safe palette verification. Worth doing later; the seven hues were
  chosen for separation on a white ground, not tested against simulated
  deficiencies.

## Verification

- All 12 keys × every zone × every preset render with no console error, in both
  `Route` and `All options`.
- No chord is ever invisible at rest: for every drawn shape, at least one of its
  notes shows its colour, whether as a full disc or a wedge.
- Border counts match inversion for every drawn shape.
- Raising works by hover, by click, and from the chord list; only one chord is
  raised at a time; clicking the background releases a pin.
- The chord list sits beside the board at a wide viewport and below it at a
  narrow one, and the page never scrolls sideways.
- The two other sections render pixel-identically to before the change.
