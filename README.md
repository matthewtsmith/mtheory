# Triads Across the Neck

An interactive map of every diatonic triad, in any of the 12 major keys, across the
guitar fretboard — organised by CAGED zone, three-string set and inversion.

Built from the conventions in *The CAGED System Blueprint* (Pow Music): the same
inversion colour code, the same zone brackets, the same "triads within CAGED shapes"
idea, generalised to all keys and made filterable.

![screenshot](screenshot.png)

## What it does

**Top diagram — one chord at a time.** Pick a chord and see all of its shapes across
the neck. Pick *All 7* and it renders one neck per chord, stacked, so you can compare
where each chord of the key sits in the same hand position.

**Middle diagram — the key across the neck.** One three-string neck per string set,
with the whole key laid out as a single run that always starts on the tonic and climbs:
I · ii · iii · IV · V · vi · vii° · I … Every shape in a run is the same inversion, so
each chord sits one step above the last and the pattern repeats at the 12th fret.

**Bottom diagram — a progression in one CAGED zone.** Pick a zone and a chord
progression (a preset, or build your own) and it finds the cheapest voice-led route
through it on a single string set — the shapes numbered in playing order, other
voicings dimmed behind so they stay visible without competing. *All options* shows
every voicing in the zone instead of just the route, and a *Scale* layer fills in the
remaining tones to improvise over.

In that bottom diagram — and only there — **colour encodes which chord**, not which
inversion, because with four chords inside six frets the useful question is which
dots belong to the chord you are playing. Inversion becomes the number of borders
round each dot: one, two or three. A note two chords share is split into a wedge
each. Hovering or tapping a shape, or a row of the chord list beside the board,
brings that chord to the front and fades the rest; tapping pins it. The two
diagrams above it keep the inversion colour code.

Filters: key, chord, CAGED zone, string set, inversion. Labels switch between intervals
(1 · 3 · 5) and note names, spelled correctly for the key. The *CAGED shape behind*
layer ghosts the tonic grip that anchors each zone.

## How the zones are computed

For a tonic with pitch class `T`, three anchor frets:

| | |
|---|---|
| `n = (T − 9) mod 12` | tonic root on the 5th string → **C form** (grip `n−3 … n`), **A form** (grip `n … n+2`) |
| `m = (T − 4) mod 12` | tonic root on the 6th string → **G form** (grip `m−3 … m`), **E form** (grip `m … m+2`) |
| `k = (T − 2) mod 12` | tonic root on the 4th string → **D form** (grip `k … k+3`) |

A zone window starts at its grip and runs six frets — roughly one hand position. Zones
repeat every octave. A zone is kept only if its grip sits on the neck and at least four
frets of its window are playable; the lowest zone is then stretched to the nut and the
highest to fret 17, so no shape is ever left without a zone. Every key ends up with six
zones covering frets 0–17.

Key of C comes out as C 0–5, A 2–7, G 5–10, E 7–12, D 10–15, C 12–17 — which matches
the blueprint's own brackets.

## Shapes

Close-position triads only: one note per string on three adjacent strings, all three
chord tones present, fret span ≤ 4. That reproduces the blueprint's diagrams exactly
and yields precisely three shapes — root, 1st and 2nd inversion — per string set per
octave. 108–120 shapes per key across frets 0–17, depending on where the key falls.

Inversion is named by the lowest-*sounding* note, not the lowest string.

## Bookmarkable views

Every filter is written to the URL, so any view can be bookmarked or pinned:

```
#key=G&chord=d3&zone=E1&set=234&inv=root,2nd&lab=nn&ghost=0&seq=1st
```

| param | values |
|---|---|
| `key` | `C G D A E B Gb Db Ab Eb Bb F` |
| `chord` | `d0`–`d6` (scale degree) or `ALL` |
| `zone` | CAGED form letter + index up the neck, e.g. `C0`, `E1` |
| `set` | `123` `234` `345` `456` or `ALL` |
| `inv` | comma list of `root` `1st` `2nd` |
| `lab` | `iv` (intervals) or `nn` (note names) |
| `ghost` | `0` to hide the CAGED shape behind |
| `seq` | `auto` `root` `1st` `2nd` — which run the middle diagram draws |
| `prog` | a preset id `p1`–`p5`, or `c:` followed by comma-separated chord ids, e.g. `c:d0,d3,d0` |
| `route` | `0` to show every voicing in the zone instead of just the route |
| `scale` | `0` to hide the scale tones |

Anything left at its default is omitted, so the plain URL is clean.

## Deploying

Everything is static and there is no build step.

1. Push these files to a repo.
2. Settings → Pages → Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Wait a minute for the first build.

No `.nojekyll` is needed — nothing here starts with an underscore.

### Updating

Edit `index.html`, commit, push. If you want installed copies to pick the change up
promptly, bump the cache name in `sw.js`:

```js
const CACHE = 'triads-v2';   // was v1
```

The service worker is network-first for the page, so an online device gets the new
version on the next load anyway; the bump just clears the old cached assets.

The master board and "The key across the neck" must keep rendering pixel-identically
to older revisions — `tests/pixels.mjs` enforces that. Run it against the ref you're
changing against, e.g. `node tests/pixels.mjs 8fdab77`: the argument is the baseline
commit to compare against (defaults to `HEAD`). It screenshots both those sections at
two widths, once from that ref and once from your working copy, and fails if the
pixels differ.

## Installing on a phone or tablet

Open the Pages URL, then *Add to Home Screen* (iOS Safari: share sheet; Android Chrome:
menu → Install app). It launches fullscreen with no browser chrome and works with no
connection — handy on a music stand.

On narrow screens the controls collapse behind a **Filters** bar, and selecting a CAGED
zone crops the diagram to just that stretch of neck so the shapes stay readable without
scrolling.

## Files

| | |
|---|---|
| `index.html` | the whole app — no dependencies, no network calls |
| `sw.js` | service worker for offline use |
| `manifest.webmanifest` | web app manifest |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | home-screen icons |

## Credit

Zone boundaries, inversion colour code and diagram layout follow
*The CAGED System Blueprint* by Pow Music — <https://learn.powmusic.co>.
The triad positions themselves are just music theory.
