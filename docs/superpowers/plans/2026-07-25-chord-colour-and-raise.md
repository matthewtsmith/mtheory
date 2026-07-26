# Chord Colour, Inversion Borders and Raise-to-Top — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the "The vertical chords within a key" section only, make colour encode *which chord*, make inversion a count of borders around each note dot, split notes owned by several chords into wedges, let any shape be raised out of the stack by hover or click, and add a responsive chord list whose rows raise their chord too.

**Architecture:** All app code stays inline in the single `<script>` in `index.html`. The change is four pure helpers (palette, border radii, wedge geometry, note-owner map), one additive `colorBy:'chord'` branch inside `renderBoard()` that leaves the existing `colorBy:'inv'` path byte-for-byte unchanged, a transient raise state driven by delegated pointer events on the section, and a CSS-only responsive flex layout that puts the chord list beside the board when it fits and below it when it does not.

**Tech Stack:** Vanilla ES2020 in one HTML file. SVG rendering. `node:test` + `node:assert` for the pure logic. Headless Chrome, driven by `node:child_process`, for render and pixel verification. No npm packages, no `package.json`.

**Specs:** `docs/superpowers/specs/2026-07-25-chord-colour-and-raise-design.md` (this work), building on `docs/superpowers/specs/2026-07-25-vertical-chords-design.md` (the section it changes).

## Global Constraints

- **No dependencies.** Zero-dependency static file set. Do not add `package.json`, do not `npm install` anything. Tests use Node built-ins only.
- **No build step.** `index.html` is served as-is by GitHub Pages. All code inline in its single `<script>` block.
- **The master board and "The key across the neck" must render pixel-identically.** Every `renderBoard()` change is additive and defaults to today's behaviour. This is *proved* by `tests/pixels.mjs`, not asserted.
- **Colour means chord in this section only.** The two sections above keep the inversion colours and their legends are untouched. This divergence is deliberate; the section's own legend states it.
- **Do not re-litigate the mockup's rejected options** without new evidence. Specifically: layered outlines around the whole shape (instead of rings around each dot) were tried and rejected; a single neutral colour for shared notes was tried and rejected.
- **Style:** match the surrounding code — 2-space indent, comments explain *why* not *what*, British spelling in user-facing copy ("colour", "centre").
- **Commit messages:** Conventional Commits, every commit ending with the trailer `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.
- **Test commands:** `node --test` (bare form — `node --test tests/` fails on this Node 22, a directory argument resolves as a module) and `node tests/sweep.mjs`. Chrome lives at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`.
- **Branch:** `progression-in-one-position`, whose tip when this plan was written is `8fdab77`. That commit is the pixel baseline.

---

## File Structure

| File | Responsibility |
| ---- | -------------- |
| `index.html` | Modified. Palette and geometry helpers, the `colorBy:'chord'` branch of `renderBoard()`, raise state and delegated events, the chord list, the section's legend, its CSS, and the how-to copy. |
| `tests/pixels.mjs` | Created. Screenshots the two upper sections from a git ref and from the worktree and compares the PNG bytes. Not a `node:test` file. |
| `tests/colour.test.mjs` | Created. Covers `chordColor`, `ringRadii`, `wedgePath`, `noteOwners`. |
| `tests/raise.test.mjs` | Created. Covers `raiseTarget` and `chordListRows`. |
| `tests/sweep.mjs` | Modified. Gains an "All options" pass and the no-invisible-chord assertion. |
| `README.md` | Modified. One paragraph describing the new colour language. |

---

### Task 1: Pixel-identity harness

Nothing else in this plan can be trusted until "renders pixel-identically" is something we can measure. This task builds the measurement and proves it reports *identical* when nothing has changed — a harness that always says "identical" would be worthless, so the same run must be shown to fail when the upper sections really do change.

**Files:**
- Create: `tests/pixels.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces: `node tests/pixels.mjs [ref]` — screenshots `index.html` from git `ref` (default `HEAD`) and from the worktree, at 1280px and 720px window widths, with the progression section and the how-to panel hidden, and compares the PNG bytes. Exits 0 when both widths match, 1 otherwise, printing the PNG paths either way.

- [ ] **Step 1: Write the script**

Create `tests/pixels.mjs`:

```js
/**
 * Pixel proof that the two sections above the progression board are untouched.
 *
 *   node tests/pixels.mjs             # against HEAD
 *   node tests/pixels.mjs 8fdab77     # against the branch tip before this work
 *
 * Screenshots index.html twice — once as of a git ref, once as it stands in the
 * worktree — with the progression section and the how-to panel hidden, so only
 * the master board and "The key across the neck" are in frame. Same machine,
 * same Chrome, same flags, same content means the PNG bytes match exactly, so
 * a plain hash comparison is enough; no image library, no dependency.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME
  || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const REF = process.argv[2] || 'HEAD';

/* nth-of-type rather than an id: the reference revision predates any id this
   work adds, and both sides must be hidden by the same selector. The
   progression section is the fourth <section> inside .wrap — controls, master
   board, key across the neck, progression — and the how-to panel follows it. */
const HIDE = `<style>
  .wrap > section:nth-of-type(4), details.how { display:none !important }
</style>`;

/* 1280 is the desktop layout; 720 is below the 760px breakpoint, so it also
   covers compact(). */
const WIDTHS = [1280, 720];

function shoot(html, tag) {
  const dir = mkdtempSync(join(tmpdir(), 'triad-px-'));
  const page = join(dir, 'index.html');
  writeFileSync(page, html + HIDE);
  return WIDTHS.map(w => {
    const png = join(dir, `${tag}-${w}.png`);
    execFileSync(CHROME, [
      '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--force-device-scale-factor=1', '--virtual-time-budget=8000',
      `--window-size=${w},2400`, `--screenshot=${png}`, `file://${page}`,
    ], { stdio: 'ignore' });
    return { w, png, sum: createHash('sha256').update(readFileSync(png)).digest('hex') };
  });
}

const refHtml = execFileSync('git', ['show', `${REF}:index.html`], { encoding: 'utf8', cwd: ROOT });
const before = shoot(refHtml, 'before');
const after = shoot(readFileSync(join(ROOT, 'index.html'), 'utf8'), 'after');

let bad = false;
before.forEach((b, i) => {
  const a = after[i];
  const same = a.sum === b.sum;
  console.log(`${b.w}px  ${same ? 'identical' : 'DIFFERENT'}`);
  console.log(`  ${REF}:    ${b.png}`);
  console.log(`  worktree: ${a.png}`);
  if (!same) bad = true;
});
process.exit(bad ? 1 : 0);
```

- [ ] **Step 2: Prove it reports identical on an unchanged tree**

Run: `node tests/pixels.mjs HEAD`
Expected: `1280px  identical` and `720px  identical`, exit 0.

If either width reports DIFFERENT with a clean tree, the screenshots are not deterministic on this machine. Open both PNGs and look before going further — do not proceed with a harness that cannot tell same from different.

- [ ] **Step 3: Prove it catches a real change**

Temporarily change a colour the master board uses, run the harness, then revert:

```bash
sed -i '' 's/--root:#2E8FE6;/--root:#FF0000;/' index.html
node tests/pixels.mjs HEAD ; echo "exit=$?"
git checkout -- index.html
```

Expected: both widths report `DIFFERENT`, `exit=1`. Then `git status` shows a clean `index.html`.

- [ ] **Step 4: Commit**

```bash
git add tests/pixels.mjs
git commit -m "$(cat <<'EOF'
test: prove the upper boards pixel-identical with a screenshot diff

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Chord palette, inversion borders, wedge geometry, note owners

Four pure helpers, no rendering. They are the whole vocabulary of the new visual language, and each is cheap to get subtly wrong, so each is unit-tested before anything draws with it.

**Files:**
- Modify: `index.html` — insert after the `INV` constant (currently ends at line 460, just before `function ivLabel`)
- Create: `tests/colour.test.mjs`

**Interfaces:**
- Consumes: `CHORDS` chord ids of the form `'d0'`…`'d6'`; shape objects from `generate()` with `{uid, chord, inv, notes:[{string, fret, …}]}`.
- Produces:
  - `DEG_COLOR: string[]` — seven hex colours, indexed by scale degree.
  - `chordColor(chordId: string) => string` — hex for that chord's degree; slate `#6B7280` for anything unrecognised.
  - `BORDERS: {root:1, '1st':2, '2nd':3}` — how many borders an inversion draws, counting the dot itself.
  - `ringRadii(r: number, inv: string) => number[]` — radii of the rings *outside* the dot, innermost first. `root` → `[]`, `1st` → `[r+4]`, `2nd` → `[r+4, r+8]`.
  - `wedgePath(cx, cy, rad, i, k) => string|null` — SVG path `d` for owner `i` of `k`, a sector from twelve o'clock going clockwise. Returns `null` when `k < 2`, where the caller must draw a plain circle instead.
  - `noteOwners(shapes) => Map<string, {n, owners: shape[]}>` — keyed `"string-fret"`, owners in the order the shapes were drawn.

- [ ] **Step 1: Write the failing tests**

Create `tests/colour.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const NAMES = ['chordColor', 'DEG_COLOR', 'ringRadii', 'wedgePath', 'noteOwners', 'BORDERS'];
const app = (setup = "rebuildKey('C')") => load(NAMES, setup);

test('every degree has its own colour, whatever the key', () => {
  const c = app().chordColor;
  const inC = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(c);
  assert.equal(new Set(inC).size, 7, 'two degrees share a colour');
  assert.equal(inC[0], '#2E6FD9');
  assert.equal(inC[6], '#6B7280');
  // The palette is fixed to the degree, not the key: the I chord of G is the
  // same blue as the I chord of C, so the section reads the same in every key.
  const inG = load(NAMES, "rebuildKey('G')").chordColor;
  assert.deepEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(inG), inC);
});

test('an unrecognised chord id falls back to slate rather than undefined', () => {
  assert.equal(app().chordColor('nope'), '#6B7280');
});

test('borders count the dot, so rings are one fewer', () => {
  const { ringRadii, BORDERS } = app();
  assert.deepEqual([BORDERS.root, BORDERS['1st'], BORDERS['2nd']], [1, 2, 3]);
  assert.deepEqual(ringRadii(15, 'root'), []);
  assert.deepEqual(ringRadii(15, '1st'), [19]);
  assert.deepEqual(ringRadii(15, '2nd'), [19, 23]);
});

test('a lone owner gets no wedge — the caller draws a circle', () => {
  assert.equal(app().wedgePath(10, 10, 5, 0, 1), null);
});

test('the first wedge starts at twelve o clock and runs clockwise', () => {
  const d = app().wedgePath(100, 100, 10, 0, 2);
  // M centre, L straight up, A round to the right, Z
  assert.match(d, /^M100\.0,100\.0 L100\.0,90\.0 A10,10 0 0 1 100\.0,110\.0 Z$/);
});

test('three owners each take a third, in order', () => {
  const { wedgePath } = app();
  // Compare the emitted strings, not parsed numbers: the third wedge closes at
  // twelve o'clock, where cos() lands on a negative epsilon and Number('-0.0')
  // is -0, which strict deepEqual will not match against 0.
  const ends = [0, 1, 2].map(i =>
    wedgePath(0, 0, 10, i, 3).match(/A10,10 0 0 1 (\S+) Z/)[1]);
  assert.equal(ends[0], '8.7,5.0');     // 120° clockwise from the top
  assert.equal(ends[1], '-8.7,5.0');    // 240°
  assert.match(ends[2], /^-?0\.0,-10\.0$/);  // back to the top
});

test('noteOwners lists every shape claiming a position, in draw order', () => {
  const { noteOwners } = app();
  const mk = (uid, frets) => ({ uid, notes: frets.map((f, i) => ({ string: i, fret: f })) });
  const a = mk('a', [5, 5, 5]);
  const b = mk('b', [5, 7, 7]);
  const map = noteOwners([a, b]);
  assert.equal(map.size, 5, 'the shared 0-5 collapses to one entry');
  assert.deepEqual(map.get('0-5').owners.map(s => s.uid), ['a', 'b']);
  assert.deepEqual(map.get('1-5').owners.map(s => s.uid), ['a']);
  assert.deepEqual(noteOwners([b, a]).get('0-5').owners.map(s => s.uid), ['b', 'a']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/colour.test.mjs`
Expected: FAIL — `chordColor is not defined`.

- [ ] **Step 3: Add the helpers**

In `index.html`, immediately after the `INV` object (which currently closes on line 460 with `};`) and before `function ivLabel`, insert:

```js
/* Colour encodes which chord — not which inversion — but only in the
   progression section. With four chords crowded into six frets, inversion
   colour repeated what the tag already said and gave no help tracing one
   chord through the tangle. One fixed hue per degree, independent of key, so
   the board reads the same in every key. See
   docs/superpowers/specs/2026-07-25-chord-colour-and-raise-design.md. */
const DEG_COLOR = [
  '#2E6FD9',   // I    blue
  '#8A4FD0',   // ii   violet
  '#12968E',   // iii  teal
  '#D9822B',   // IV   amber
  '#C93A3A',   // V    red
  '#4C9A2A',   // vi   green
  '#6B7280',   // vii° slate — the unstable chord, deliberately muted
];
function chordColor(chordId){
  return DEG_COLOR[+String(chordId).slice(1)] || '#6B7280';
}

/* Inversion is the number of borders around a note, counting the dot itself,
   so the dot's radius never changes and its interval label stays legible.
   Rings sit outside it, 4px apart, with white between them. */
const BORDERS = {root:1, '1st':2, '2nd':3};
function ringRadii(r, inv){
  const n = (BORDERS[inv] || 1) - 1;
  return Array.from({length:n}, (_, i) => r + (i + 1) * 4);
}

/* One owner's slice of a note claimed by several chords, from twelve o'clock
   clockwise. Returns null for a single owner so the caller draws a plain
   circle: a full-turn arc has identical endpoints and renders as nothing. */
function wedgePath(cx, cy, rad, i, k){
  if(k < 2) return null;
  const at = t => {
    const a = -Math.PI / 2 + (2 * Math.PI * t) / k;
    return (cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1);
  };
  const big = (2 * Math.PI) / k > Math.PI ? 1 : 0;
  return `M${cx.toFixed(1)},${cy.toFixed(1)} L${at(i)} A${rad},${rad} 0 ${big} 1 ${at(i + 1)} Z`;
}

/* Which shapes claim each lit position, in draw order. Letting every shape
   draw its own dots means the last one drawn wins, and a chord whose notes are
   all shared disappears completely — observed with C in the default
   I–V–vi–IV view. Splitting a shared note into one wedge per owner is what
   keeps every chord visible. */
function noteOwners(shapes){
  const pos = new Map();
  for(const sh of shapes) for(const n of sh.notes){
    const k = n.string + '-' + n.fret;
    if(!pos.has(k)) pos.set(k, {n, owners:[]});
    pos.get(k).owners.push(sh);
  }
  return pos;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/colour.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Run the whole suite and the pixel harness**

Run: `node --test`
Expected: PASS — 42 tests (35 existing + 7 new), 0 failures.

Run: `node tests/pixels.mjs 8fdab77`
Expected: both widths `identical`. Nothing has drawn with the new helpers yet, so anything else is a mistake.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/colour.test.mjs
git commit -m "$(cat <<'EOF'
feat: add the chord palette, border radii and wedge geometry

Colour will encode which chord in the progression section, and inversion
becomes a border count, so both need a fixed per-degree palette and the
geometry for splitting a shared note between its owners.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Draw the progression board in chord colour

The rendering change. `renderBoard()` gains a `colorBy` option defaulting to `'inv'`; the existing path must not move a pixel, which is why every change is inside an `if(chordMode)` branch rather than a rewrite of the shared code.

**Files:**
- Modify: `index.html` — `renderBoard()` option defaults (currently lines 683–691), the shape loop (859–909), the dot loop (910–924), and `renderBoxSection()` (1276–1291)
- Modify: `tests/sweep.mjs`

**Interfaces:**
- Consumes: `chordColor`, `ringRadii`, `wedgePath`, `noteOwners` from Task 2; the existing `isDimmed(focus, uid)`.
- Produces:
  - `renderBoard({colorBy:'chord', raised:uid|null, …})` — in chord mode each shape's blob paths go into `<g class="shape" data-uid="…">` inside `g.blobs`, each chord tag and its stem into `<g class="tag" data-uid="…">` inside `g.top`, and every dot element carries the `data-uid` of the shape that owns it. `raised` re-appends that shape's two groups last and drops every other shape, tag and dot to opacity `0.16`.
  - The `data-uid` attributes are the contract Task 4's event delegation and the sweep's invisibility assertion both rely on.

- [ ] **Step 1: Extend the sweep with the assertion this task must satisfy**

In `tests/sweep.mjs`, replace the probe's counter line and preset loop. The counters line currently reads:

```js
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0, overlap = 0;
```

Replace with:

```js
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0, maxRowsAll = 0, overlap = 0, invisible = 0;
```

Then replace the whole preset loop — from `const presets = ...` down to the closing brace before the zone loop's `}` — with:

```js
      // Both view modes: Route draws one string set, All options draws every
      // voicing on all four, which is the crowded case chord colour exists for.
      for (let pi = 0; pi < 5; pi++) {
        for (let mi = 0; mi < 2; mi++) {
          // Re-query: every click re-renders, which rebuilds these chip rows.
          document.querySelectorAll('#progChips button')[pi].click();
          document.querySelectorAll('#showChips button')[mi].click();
          runs++;
          const svg = document.querySelector('#boxBoard svg');
          if (!svg) { noBoard++; continue; }
          const box = svg.getBoundingClientRect();
          for (const c of svg.querySelectorAll('g.dots circle')) {
            const r = c.getBoundingClientRect();
            if (r.left < box.left - 1 || r.right > box.right + 1) escaped++;
          }
          const ys = [...svg.querySelectorAll('g.top text')].map(t => +t.getAttribute('y'));
          if (ys.length) {
            const rows = Math.round((Math.max(...ys) - 18) / 17) + 1;
            if (mi === 0) maxRows = Math.max(maxRows, rows);
            else maxRowsAll = Math.max(maxRowsAll, rows);
          }

          // No chord may be invisible at rest: every shape that draws a blob
          // must also paint at least one dot in its own colour. Before wedges,
          // a chord whose notes were all shared vanished behind the last shape
          // drawn.
          const drawn = new Set([...svg.querySelectorAll('g.blobs g[data-uid]')]
            .map(e => e.getAttribute('data-uid')));
          const painted = new Set([...svg.querySelectorAll('g.dots [data-uid]')]
            .map(e => e.getAttribute('data-uid')));
          for (const uid of drawn) if (!painted.has(uid)) invisible++;

          // Chord tags share a row (same y) whenever packTagRows thinks they
          // clear each other; group by y and flag any pair whose measured
          // horizontal extents actually intersect. Box board only (brackets
          // are off there), so every g.top text is a chord tag, not a CAGED
          // form label.
          const byRow = new Map();
          for (const t of svg.querySelectorAll('g.top text')) {
            const y = t.getAttribute('y');
            if (!byRow.has(y)) byRow.set(y, []);
            byRow.get(y).push(t.getBBox());
          }
          let comboOverlap = false;
          for (const boxes of byRow.values()) {
            for (let i = 0; i < boxes.length && !comboOverlap; i++) {
              for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i], b = boxes[j];
                if (a.x < b.x + b.width && b.x < a.x + a.width) { comboOverlap = true; break; }
              }
            }
          }
          if (comboOverlap) overlap++;
        }
      }
```

Update the reporting line to carry the new counters:

```js
  document.title = JSON.stringify({ runs, noBoard, escaped, maxRows, maxRowsAll, overlap, invisible, jsError });
```

And the assertions at the bottom of the file — replace the `runs`/`maxRows` guards and add the invisibility one:

```js
if (r.jsError)        { console.error(`uncaught JS error during sweep: ${r.jsError}`); bad = true; }
if (r.runs < 700)     { console.error(`only ${r.runs} combinations ran`); bad = true; }
if (r.noBoard)        { console.error(`${r.noBoard} combinations rendered no board`); bad = true; }
if (r.escaped)        { console.error(`${r.escaped} dots fell outside the zone`); bad = true; }
if (r.maxRows > 4)    { console.error(`chord tags needed ${r.maxRows} rows in Route`); bad = true; }
if (r.maxRowsAll > 8) { console.error(`chord tags needed ${r.maxRowsAll} rows in All options`); bad = true; }
if (r.overlap)        { console.error(`${r.overlap} combinations had overlapping chord tags`); bad = true; }
if (r.invisible)      { console.error(`${r.invisible} shapes drew no dot of their own`); bad = true; }
```

Also update the file's header comment: it now drives every key × zone × preset **in both view modes** and additionally asserts that no chord is invisible at rest.

- [ ] **Step 2: Run the sweep to verify it fails**

Run: `time node tests/sweep.mjs`
Expected: FAIL. `invisible` is large (the board has no `data-uid` yet, so `drawn` is empty — see below), or the run reports `only N combinations ran`.

Note the honest failure mode here: with no `g.blobs g[data-uid]` in the DOM, `drawn` is empty and `invisible` stays 0, so the assertion cannot fail *yet*. That is expected — the guard becomes live in Step 4, and Step 5 is where it is proved to bite. What Step 2 must show now is `runs` reaching 720 with the doubled loop, and no new JS error. If `runs` is still 360, the mode loop is not wired.

Record the wall-clock time this prints. If the doubled sweep exceeds about four minutes, raise `--virtual-time-budget` only if the run is actually being truncated (`runs < 720`); do not reduce coverage.

- [ ] **Step 3: Commit the sweep extension**

```bash
git add tests/sweep.mjs
git commit -m "$(cat <<'EOF'
test: sweep both view modes and require every chord to be visible

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 4: Add the chord-colour branch to renderBoard**

**4a.** In the `renderBoard()` option defaults (currently ending line 690 with `scaleNotes:[], stepBadges:null, tagPack:false`), add the two new options:

```js
    scaleNotes:[], stepBadges:null, tagPack:false,
    colorBy:'inv', raised:null
```

**4b.** Replace the shape loop's opening — from `const focus = o.dimOthers;` through the end of the `for(const sh of o.shapes){` body — with the version below. Everything outside `if(chordMode)` is unchanged from today, which is what keeps the other two boards identical:

```js
  /* -- shapes: blob outlines, then one dot per position -- */
  const focus = o.dimOthers;
  /* The progression board colours by chord and needs each shape addressable —
     for raising it to the top, and for the sweep's proof that every chord
     paints at least one dot. The two boards above stay on the inversion
     colours and the flat, ungrouped output they have always produced. */
  const chordMode = o.colorBy === 'chord';
  const shapeG = new Map(), tagG = new Map();
  let tagRow = 0;
  const pos = new Map();   // "string-fret" -> {n, invs:Set, lit:bool}
  for(const sh of o.shapes){
    /* Raising already recedes everything else to one flat opacity, so the
       route's own dimming must stand down — two levels of fade at once reads
       as a rendering fault rather than an emphasis. */
    const dim = chordMode && o.raised ? false : isDimmed(focus, sh.uid);
    const col = chordMode ? chordColor(sh.chord) : INV[sh.inv].color;
    let host = lBlob;
    if(chordMode){
      host = svgEl('g',{class:'shape','data-uid':sh.uid});
      if(o.raised && sh.uid !== o.raised) host.setAttribute('opacity', 0.16);
      lBlob.appendChild(host);
      shapeG.set(sh.uid, host);
    }
    const pts = sh.notes.map(n=>[g.fretX(n.fret), rowY(n.string)]);
    const d = 'M'+pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' L');
    const W = (o.r+8)*2;
    const mk = (w,stroke,op)=>svgEl('path',{d,fill:'none',stroke,'stroke-width':w,
      'stroke-linecap':'round','stroke-linejoin':'round','opacity':op});
    host.appendChild(mk(W,      col, dim?0.10:0.85));
    host.appendChild(mk(W-5.5,  '#ffffff', dim?0.55:1));
    host.appendChild(mk(W-5.5,  col, dim?0.04:0.13));

    if(o.chordTags){
      const cxs = sh.notes.map(n=>g.fretX(n.fret));
      const cx  = (Math.min(...cxs)+Math.max(...cxs))/2;
      const c   = CHORDS.find(c=>c.id===sh.chord);
      /* stagger consecutive names so neighbouring shapes' labels never touch */
      const y = 18 + (TAGROW.has(sh.uid) ? TAGROW.get(sh.uid) : (tagRow++ % 2)) * 17;
      /* Route mode is the first caller to combine tags with dimming — match
         the recession already used for a dimmed dot's own label (1 vs .32)
         and a dimmed blob's stroke (.32 vs .10), rather than inventing new
         opacity values just for the tag. */
      let tHost = lTop;
      if(chordMode){
        tHost = svgEl('g',{class:'tag','data-uid':sh.uid});
        if(o.raised && sh.uid !== o.raised) tHost.setAttribute('opacity', 0.16);
        lTop.appendChild(tHost);
        tagG.set(sh.uid, tHost);
      }
      const t = svgEl('text',{x:cx, y, 'text-anchor':'middle',
        'font-size':14.5,'font-weight':'800', fill:col, opacity: dim?0.32:1});
      const a = svgEl('tspan',{}); a.textContent = c.name; t.appendChild(a);
      if(o.stepBadges && o.stepBadges.get(sh.uid)){
        const z = svgEl('tspan',{'font-size':16,'font-weight':'800',fill:col});
        z.textContent = o.stepBadges.get(sh.uid)
          .map(i => CIRCLED[i] || `(${i+1})`).join('') + ' ';
        t.insertBefore(z, a);
      }
      const b = svgEl('tspan',{'font-size':10,'font-weight':'700',fill:'#b0b6c1',dx:3});
      b.textContent = c.roman; t.appendChild(b);
      tHost.appendChild(t);
      const stemY = g.strY(0) - (o.r+3);
      tHost.appendChild(svgEl('line',{x1:cx,y1:y+5,x2:cx,y2:stemY,
        stroke:col, 'stroke-width':1.2, opacity: dim?0.10:.32}));
    }

    if(!chordMode) for(const n of sh.notes){
      const key = n.string+'-'+n.fret;
      let e = pos.get(key);
      if(!e){ e = {n, invs:new Set(), lit:false}; pos.set(key, e); }
      e.invs.add(sh.inv);
      if(!dim){ e.lit = true; e.focusInv = sh.inv; }
    }
  }
  /* Re-append so the raised shape and its label draw over the rest. */
  if(chordMode && o.raised){
    if(shapeG.has(o.raised)) lBlob.appendChild(shapeG.get(o.raised));
    if(tagG.has(o.raised))   lTop.appendChild(tagG.get(o.raised));
  }
```

**4c.** Replace the dot loop (`for(const [,e] of pos){ … }`, currently lines 910–924) with a branch. The `else` half is today's code, untouched:

```js
  if(chordMode){
    for(const [,e] of noteOwners(o.shapes)){
      const cx = g.fretX(e.n.fret), cy = rowY(e.n.string);
      /* A raised chord claims its shared notes outright — the wedges give way
         to a full disc — so its voicing reads as one shape rather than three
         slivers. */
      const claimed = o.raised && e.owners.some(s => s.uid === o.raised);
      const own = claimed ? e.owners.filter(s => s.uid === o.raised) : e.owners;
      const alpha = o.raised
        ? (claimed ? 1 : 0.16)
        : (e.owners.some(s => !isDimmed(focus, s.uid)) ? 1 : 0.17);
      const k = own.length;
      const disc = (rad, i, s, extra) => {
        const at = Object.assign({opacity:alpha, 'data-uid':s.uid}, extra);
        const d = wedgePath(cx, cy, rad, i, k);
        return d ? svgEl('path', Object.assign({d}, at))
                 : svgEl('circle', Object.assign({cx, cy, r:rad}, at));
      };
      /* Outermost ring first, across all owners: each ring is white-filled, so
         drawing a big one after a small one would paint over it. */
      const deepest = Math.max(...own.map(s => ringRadii(o.r, s.inv).length));
      for(let j = deepest; j >= 1; j--) own.forEach((s, i) => {
        const rads = ringRadii(o.r, s.inv);
        if(rads.length < j) return;
        lDots.appendChild(disc(rads[j-1], i, s,
          {fill:'#fff', stroke:chordColor(s.chord), 'stroke-width':2.2}));
      });
      own.forEach((s, i) => lDots.appendChild(disc(o.r, i, s, {fill:chordColor(s.chord)})));
      /* Intervals are relative to a chord, so a shared note can only show one
         of them. Show the raised chord's own reading when there is one. */
      const ln = claimed
        ? own[0].notes.find(x => x.string === e.n.string && x.fret === e.n.fret)
        : e.n;
      const t = svgEl('text',{x:cx, y:cy+3.8, 'text-anchor':'middle',
        'font-size':o.mini?9:10.5, 'font-weight':'800', fill:'#fff', opacity:alpha});
      t.textContent = state.labels==='iv' ? ln.iv : ln.nn;
      lDots.appendChild(t);
    }
  } else {
    for(const [,e] of pos){
      const n = e.n;
      const cx=g.fretX(n.fret), cy=rowY(n.string);
      /* a note claimed by two different inversions gets a neutral dot —
         the coloured ring around it tells you which shape you are in */
      const col = focus && e.focusInv ? INV[e.focusInv].color
                : e.invs.size===1     ? INV[[...e.invs][0]].color
                : '#23272f';
      const op  = e.lit ? 1 : 0.17;
      lDots.appendChild(svgEl('circle',{cx,cy,r:o.r,fill:col,opacity:op}));
      const t=svgEl('text',{x:cx,y:cy+3.8,'text-anchor':'middle','font-size':o.mini?9:10.5,
        'font-weight':'800',fill:'#fff',opacity:e.lit?1:0.32});
      t.textContent = state.labels==='iv' ? n.iv : n.nn;
      lDots.appendChild(t);
    }
  }
```

**4d.** In `renderBoxSection()`, add `colorBy` to the `renderBoard` call (currently lines 1276–1291), immediately after `stringSet`:

```js
    stringSet:[0,1,2,3,4,5],
    colorBy:'chord',
```

- [ ] **Step 5: Prove the invisibility guard bites, then that the fix holds**

First confirm the guard is real, by temporarily defeating the wedge split. In the chord-mode dot branch, change `const own = claimed ? … : e.owners;` to `const own = claimed ? e.owners.filter(s => s.uid === o.raised) : e.owners.slice(-1);` — the "last shape drawn wins" behaviour the spec records as a failure.

Run: `node tests/sweep.mjs`
Expected: FAIL with `N shapes drew no dot of their own`, N > 0.

Then restore the line to `const own = claimed ? e.owners.filter(s => s.uid === o.raised) : e.owners;`.

Run: `node tests/sweep.mjs`
Expected: PASS. `invisible: 0`, `noBoard: 0`, `escaped: 0`, `overlap: 0`, `runs: 720`, `jsError: null`.

If `overlap` is non-zero in this run, it is a genuine finding in All options mode — fix the width estimate in the `tagPack` block of `renderBoard()`, not the assertion.

- [ ] **Step 6: Run the unit tests and the pixel harness**

Run: `node --test`
Expected: PASS — 42 tests, 0 failures.

Run: `node tests/pixels.mjs 8fdab77`
Expected: both widths `identical`. This is the check that the `chordMode` branching left the inversion path alone; if it reports DIFFERENT, open both PNGs and find what moved before continuing.

- [ ] **Step 7: Commit**

```bash
git add index.html
git commit -m "$(cat <<'EOF'
feat: colour the progression board by chord, inversion by borders

Colour now says which chord, and inversion is one, two or three borders
around the dot. A note owned by several chords splits into a wedge per
owner: letting the last shape drawn win made a chord whose notes were all
shared vanish. Both changes are behind colorBy, so the boards above keep
the inversion colours.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Raise a shape out of the stack

Hover raises, click pins, clicking the background releases. Only the progression section re-renders, which keeps it cheap and keeps the two boards above literally untouched.

**Files:**
- Modify: `index.html` — `state` (currently lines 600–613), a new block before `renderBoxSection()`, `renderBoxSection()` itself, the section markup (line 255), the section CSS, and the boot block (1435–1457)
- Create: `tests/raise.test.mjs`

**Interfaces:**
- Consumes: `renderBoard`'s `raised` option and the `data-uid` attributes from Task 3.
- Produces:
  - `state.raisePin: string|null` — the pinned shape uid. Transient: deliberately **not** in `hashParts()`, so bookmarks are unchanged.
  - `raiseTarget(pin, hover) => string|null` — pure. The pin wins; hover applies only when nothing is pinned.
  - `effectiveRaise() => string|null` — `raiseTarget(state.raisePin, boxHover)`.
  - `setRaise(pin, hover)` — `undefined` leaves that half alone; re-renders the section only when the effective raise actually changes.

- [ ] **Step 1: Write the failing test**

Create `tests/raise.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const raiseTarget = () => load(['raiseTarget'], '').raiseTarget;

test('hover raises when nothing is pinned', () => {
  assert.equal(raiseTarget()(null, 's7'), 's7');
});

test('a pin outlives hovering elsewhere', () => {
  // Pinning is what makes this usable on touch, where hover does not exist —
  // so a stray hover must never quietly take the pin's place.
  assert.equal(raiseTarget()('s3', 's7'), 's3');
  assert.equal(raiseTarget()('s3', null), 's3');
});

test('nothing raised is nothing raised', () => {
  assert.equal(raiseTarget()(null, null), null);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/raise.test.mjs`
Expected: FAIL — `raiseTarget is not defined`.

- [ ] **Step 3: Add the state, the helpers and the events**

**3a.** In `state`, after `boxScale:true,`:

```js
  raisePin:null,    // uid of the shape pinned to the top of the stack, if any
```

**3b.** Immediately before the `A PROGRESSION IN ONE POSITION` comment banner (currently line 1200), insert:

```js
/* Raising a shape to the top. Hover is the quick read; a click pins it, which
   is the only version of this that works on touch. One at a time, and the pin
   wins — a stray hover must not steal it. */
let boxHover = null;
function raiseTarget(pin, hover){ return pin || hover || null; }
function effectiveRaise(){ return raiseTarget(state.raisePin, boxHover); }
function setRaise(pin, hover){
  const before = effectiveRaise();
  if(pin !== undefined)   state.raisePin = pin;
  if(hover !== undefined) boxHover = hover;
  /* Re-render this section alone: a six-fret board is a few dozen elements, so
     redrawing beats hand-patching opacities, and the boards above — and the
     hash — are never touched. */
  if(effectiveRaise() !== before) renderBoxSection();
}
```

**3c.** In `renderBoxSection()`, immediately after the `if(!all.length){ … }` guard, drop a raise that no longer matches anything on the board:

```js
  /* Shape uids are regenerated whenever the key changes, and the drawn set
     changes with the zone and the progression, so a raise can outlive its
     shape. Clear it rather than rendering with a target that is not there. */
  if(state.raisePin && !all.some(s => s.uid === state.raisePin)) state.raisePin = null;
  if(boxHover && !all.some(s => s.uid === boxHover)) boxHover = null;
  const raised = effectiveRaise();
```

and pass it to `renderBoard`, next to `colorBy:'chord'`:

```js
    colorBy:'chord',
    raised,
```

**3d.** Give the section an id so events can be delegated to it. In the markup, change line 255 from `<section class="panel boardcard">` (the one headed "The vertical chords within a key") to:

```html
  <section class="panel boardcard" id="boxSection">
```

**3e.** In the CSS, after the `.legend .sc` rule, add:

```css
  /* ---------- progression: raise a shape out of the stack ---------- */
  #boxSection [data-uid]{cursor:pointer}
```

**3f.** In the boot block, after the `ctlToggle` listener and before `rebuildKey(state.key)`, add:

```js
  /* Delegated, because the section redraws itself on every raise: listeners
     bound to individual shapes would be thrown away with them. */
  const boxSec = document.getElementById('boxSection');
  const uidAt = t => {
    const e = t && t.closest ? t.closest('[data-uid]') : null;
    return e ? e.getAttribute('data-uid') : null;
  };
  boxSec.addEventListener('pointerover', e => setRaise(undefined, uidAt(e.target)));
  boxSec.addEventListener('pointerleave', () => setRaise(undefined, null));
  boxSec.addEventListener('click', e => {
    const uid = uidAt(e.target);
    /* Clear the hover half too: a tap leaves the pointer sitting over the shape
       with no pointerleave to follow, so an un-pin would otherwise be undone
       instantly by its own stale hover. */
    setRaise(uid && state.raisePin !== uid ? uid : null, null);
  });
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/raise.test.mjs`
Expected: PASS, 3 tests.

Run: `node --test`
Expected: PASS — 45 tests, 0 failures.

- [ ] **Step 5: Verify the behaviour in a browser**

Open `index.html`, pick any CAGED region so the board draws.

1. Hover a shape's blob → it comes to the front, everything else fades. Move off → it returns.
2. Hover a note dot, and a chord tag → same result from both.
3. Hover a note shared by two chords: each half raises its own chord.
4. Click a shape → it stays raised with the pointer elsewhere. Hovering another shape does not steal it.
5. Click the same shape again → released. Click the board background → a pin is released.
6. Raise a chord whose notes are shared → those notes become full discs in its colour.
7. Switch to *All options* and repeat 1 and 4.

- [ ] **Step 6: Run the sweep and the pixel harness**

Run: `node tests/sweep.mjs`
Expected: PASS, `invisible: 0`, `jsError: null`. Nothing is raised at rest, so the counts should match Task 3's run exactly.

Run: `node tests/pixels.mjs 8fdab77`
Expected: both widths `identical`.

- [ ] **Step 7: Commit**

```bash
git add index.html tests/raise.test.mjs
git commit -m "$(cat <<'EOF'
feat: raise a chord out of the stack on hover or click

Hover reads quickly; a click pins, which is the only form of this that
works on touch. A raised chord draws on top, claims its shared notes as
full discs, and drops the rest of the board to 0.16.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: The chord list

A list of the drawn voicings, beside the board when there is room and below it when there is not, whose rows raise their chord exactly as the shapes do. Rows are voicings rather than chords, because in *All options* one chord has several and each carries its own inversion.

**Files:**
- Modify: `index.html` — a helper next to `chordListRows`, the section markup, the CSS, `renderBoxSection()`
- Modify: `tests/raise.test.mjs`

**Interfaces:**
- Consumes: `chordColor` (Task 2), `effectiveRaise`/`state.raisePin` (Task 4), `CHORDS`, `INV`, `CIRCLED`.
- Produces:
  - `chordListRows(shapes, routePath, ids) => row[]` — pure. `routePath` is the route's array of shapes or `null`; `ids` is the progression's ordered chord ids. Each row is `{uid, color, steps:number[], name, roman, inv}`, sorted by first appearance in the progression, then by lowest fret, then by string set.
  - `renderChordList(rows)` — fills `#boxList` with one `<button class="crow" data-uid>` per row.

- [ ] **Step 1: Write the failing test**

Append to `tests/raise.test.mjs`:

```js
const listApp = () => load(['chordListRows', 'SHAPES', 'CHORDS'], "rebuildKey('C')");
const shape = (uid, chord, inv, lo, set) => ({ uid, chord, inv, lo, set, notes: [] });

test('rows follow the progression, then the neck, then the string set', () => {
  const { chordListRows } = listApp();
  const rows = chordListRows(
    [shape('s3', 'd3', '2nd', 7, '234'),
     shape('s1', 'd0', 'root', 5, '123'),
     shape('s2', 'd4', '1st', 3, '123'),
     shape('s4', 'd0', '1st', 2, '456')],
    null,
    ['d0', 'd4', 'd3']
  );
  assert.deepEqual(rows.map(r => r.uid), ['s4', 's1', 's2', 's3']);
  assert.deepEqual(rows.map(r => r.inv), ['1st', 'Root', '1st', '2nd']);
  assert.deepEqual(rows.map(r => r.name), ['C', 'C', 'G', 'F']);
  assert.deepEqual(rows.map(r => r.roman), ['I', 'I', 'V', 'IV']);
  assert.equal(rows[0].color, '#2E6FD9');
});

test('a shape used twice in the route carries both step numbers', () => {
  const { chordListRows } = listApp();
  const a = shape('s1', 'd0', 'root', 5, '123');
  const b = shape('s2', 'd3', 'root', 5, '123');
  // 12-bar blues revisits I: one shape, two steps.
  const rows = chordListRows([a, b], [a, b, a], ['d0', 'd3', 'd0']);
  assert.deepEqual(rows.find(r => r.uid === 's1').steps, [0, 2]);
  assert.deepEqual(rows.find(r => r.uid === 's2').steps, [1]);
});

test('a voicing outside the progression still gets a row, at the end', () => {
  const { chordListRows } = listApp();
  const rows = chordListRows(
    [shape('s9', 'd6', 'root', 1, '123'), shape('s1', 'd0', 'root', 5, '123')],
    null, ['d0']
  );
  assert.deepEqual(rows.map(r => r.uid), ['s1', 's9']);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/raise.test.mjs`
Expected: FAIL — `chordListRows is not defined`.

- [ ] **Step 3: Add the list**

**3a.** Immediately after `function effectiveRaise()`/`setRaise` (Task 4's block), add:

```js
/* One row per drawn voicing, in the order you play them. Rows are voicings and
   not chords because in All options a chord has several, each separately
   raisable — which is also why each row names its own inversion. */
function chordListRows(shapes, routePath, ids){
  const steps = new Map();
  (routePath || []).forEach((sh, i) => {
    if(!steps.has(sh.uid)) steps.set(sh.uid, []);
    steps.get(sh.uid).push(i);
  });
  /* First appearance wins: the 12-bar blues names I three times, and the row
     for a I voicing belongs at the front, not at its last mention. */
  const order = new Map();
  ids.forEach((id, i) => { if(!order.has(id)) order.set(id, i); });
  const rank = id => order.has(id) ? order.get(id) : ids.length;
  return [...shapes]
    .sort((a, b) => rank(a.chord) - rank(b.chord) || a.lo - b.lo || a.set.localeCompare(b.set))
    .map(sh => {
      const c = CHORDS.find(c => c.id === sh.chord);
      return {
        uid: sh.uid, color: chordColor(sh.chord), steps: steps.get(sh.uid) || [],
        name: c.name, roman: c.roman, inv: INV[sh.inv].short,
      };
    });
}

function renderChordList(rows){
  const host = document.getElementById('boxList');
  host.innerHTML = '';
  const raised = effectiveRaise();
  for(const r of rows){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'crow';
    b.setAttribute('data-uid', r.uid);
    b.setAttribute('aria-pressed', String(state.raisePin === r.uid));
    b.innerHTML =
      `<i style="background:${r.color}"></i>` +
      `<span class="st">${r.steps.map(i => CIRCLED[i] || `(${i+1})`).join('')}</span>` +
      `<span class="nm">${r.name}</span><span class="rm">${r.roman}</span>` +
      `<span class="iv">${r.inv}</span>`;
    if(raised === r.uid) b.style.borderColor = r.color;
    host.appendChild(b);
  }
}
```

**3b.** In the markup, replace `<div id="boxBoard"></div>` (line 272) with:

```html
    <div class="boxlayout">
      <div id="boxBoard"></div>
      <div id="boxList"></div>
    </div>
```

**3c.** In the CSS, extend the block added in Task 4:

```css
  /* ---------- progression: raise a shape out of the stack ---------- */
  #boxSection [data-uid]{cursor:pointer}
  /* The board keeps its natural width and the list is given a readable basis,
     so the flex line wraps by itself when the two no longer fit — beside the
     board at a wide viewport, below it at a narrow one, with no measuring in
     JavaScript. */
  .boxlayout{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:flex-start}
  .boxlayout #boxBoard{flex:0 0 auto}
  #boxList{flex:1 1 236px;display:flex;flex-wrap:wrap;align-content:flex-start;
    gap:6px;margin-top:6px}
  .crow{
    font:inherit;font-size:13px;flex:1 1 196px;
    display:flex;align-items:center;gap:8px;text-align:left;
    padding:6px 10px;border:1px solid var(--line);border-radius:8px;
    background:#fff;color:var(--ink-2);cursor:pointer;
  }
  .crow:hover{border-color:#b9bec9}
  .crow[aria-pressed="true"]{box-shadow:inset 0 0 0 1px currentColor}
  .crow i{width:12px;height:12px;border-radius:50%;flex:none}
  .crow .st{font-size:14px;font-weight:800;color:var(--ink-3)}
  .crow .nm{font-weight:800;color:var(--ink)}
  .crow .rm{font-size:11.5px;font-weight:700;color:var(--ink-3)}
  .crow .iv{margin-left:auto;font-size:11.5px;color:var(--ink-3)}
```

**3d.** In `renderBoxSection()`, clear the list on every path and fill it on the drawing path. At the top, alongside `host.innerHTML = '';`:

```js
  const list = document.getElementById('boxList');
  host.innerHTML = '';
  list.innerHTML = '';
```

and after the `host.appendChild(renderBoard(…))` call at the end of the function:

```js
  renderChordList(chordListRows(all, usingRoute ? route.path : null, ids));
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/raise.test.mjs`
Expected: PASS, 6 tests.

Run: `node --test`
Expected: PASS — 48 tests, 0 failures.

- [ ] **Step 5: Verify the behaviour in a browser**

1. At a wide window the list sits to the right of the fretboard, reading as a column.
2. Narrow the window until the board no longer leaves room → the list drops below the board and its rows flow across. The page never scrolls sideways (the board card scrolls inside itself, as it already did).
3. Hover a row → its chord raises on the board. Move away → it drops back.
4. Click a row → pinned; the row shows its pinned state, and clicking it again releases.
5. Tab to a row and press Enter → same as clicking it.
6. Switch to *All options* → one row per voicing, still ordered by the progression.
7. Switch to *12-bar blues* → the I row carries two or three step badges.

- [ ] **Step 6: Run the sweep and the pixel harness**

Run: `node tests/sweep.mjs`
Expected: PASS, `jsError: null`.

Run: `node tests/pixels.mjs 8fdab77`
Expected: both widths `identical`. The new CSS selectors are all scoped to `#boxSection`, `.boxlayout`, `#boxList` and `.crow`, so anything else is a leak into the boards above.

- [ ] **Step 7: Commit**

```bash
git add index.html tests/raise.test.mjs
git commit -m "$(cat <<'EOF'
feat: list the drawn chords beside the progression board

Each row carries the colour swatch, its step numbers, the chord and its
inversion, and raises that voicing on hover or click — which makes the
raise behaviour discoverable and gives touch a target worth hitting. The
list wraps below the board when the viewport cannot hold both.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Legend and documentation

The section's legend still advertises inversion colours it no longer uses. The list has replaced those swatches; what remains is the scale-tone key, the CAGED-grip key, and a line saying that border count means inversion.

**Files:**
- Modify: `index.html` — the progression section's legend (currently lines 273–280) and the how-to bullet at line 295
- Modify: `README.md:23-28`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing other tasks use.

- [ ] **Step 1: Replace the section's legend**

In the progression section only — the master board's legend at lines 231–238 must not be touched — replace the `<div class="legend">…</div>` block with:

```html
    <div class="legend">
      <span>Colour is the chord — see the list</span>
      <span>1 · 2 · 3 borders round a dot = root · 1st · 2nd inversion</span>
      <span><i class="sc"></i>Scale tone — improvise here</span>
      <span><i class="gh"></i>CAGED shape behind</span>
      <span>①②③ route order · hover or tap a shape to bring it to the front</span>
    </div>
```

- [ ] **Step 2: Update the how-to bullet**

In the "The two diagrams" list, the third bullet currently ends "… The outlined dots are the rest of the scale in that box: the notes to improvise with between the chords." Append to that same bullet:

```html
 In this diagram alone, <b>colour tells you which chord</b> a note belongs to rather than which inversion — with four chords in six frets, following one chord through the tangle is the job that matters. Inversion moves to the border count: one, two or three rings round the dot. A note that two chords share is split into a wedge each, so no chord ever disappears behind another. Hover or tap any shape — or any row of the chord list — to bring it to the front; tapping pins it there.
```

- [ ] **Step 3: Update the README**

In `README.md`, after the "Bottom diagram" paragraph (line 23–28), insert:

```markdown
In that bottom diagram — and only there — **colour encodes which chord**, not which
inversion, because with four chords inside six frets the useful question is which
dots belong to the chord you are playing. Inversion becomes the number of borders
round each dot: one, two or three. A note two chords share is split into a wedge
each. Hovering or tapping a shape, or a row of the chord list beside the board,
brings that chord to the front and fades the rest; tapping pins it. The two
diagrams above it keep the inversion colour code.
```

- [ ] **Step 4: Check the copy renders and reads correctly**

Open `index.html` and confirm: the section's legend shows five items with no inversion swatches; the master board's legend still shows its three; the how-to bullet reads as one paragraph. British spelling throughout ("colour").

- [ ] **Step 5: Run everything**

Run: `node --test`
Expected: PASS — 48 tests.

Run: `node tests/sweep.mjs`
Expected: PASS.

Run: `node tests/pixels.mjs 8fdab77`
Expected: both widths `identical`.

- [ ] **Step 6: Commit**

```bash
git add index.html README.md
git commit -m "$(cat <<'EOF'
docs: say that colour means the chord in this section

The legend advertised inversion swatches the section no longer draws. It
now states the divergence outright, since the two boards above still use
the inversion colours.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Whole-spec verification

Everything above verified its own slice. This walks the spec's verification list end to end, on the finished thing, and is the only place allowed to claim the work is done.

**Files:**
- Modify: none expected. Any fix found here gets its own commit.

- [ ] **Step 1: Automated checks**

```bash
node --test
node tests/sweep.mjs
node tests/pixels.mjs 8fdab77
```

Expected: 48 tests pass; the sweep reports `runs: 720, noBoard: 0, escaped: 0, overlap: 0, invisible: 0, jsError: null`; both pixel widths `identical`.

- [ ] **Step 2: Border counts match inversion**

In the browser, pick key C and the A-shape zone, *All options*. For three shapes whose rows say Root, 1st and 2nd, count the rings round their dots: 0, 1 and 2 rings outside the dot — one, two and three borders. Raise each from its list row to isolate it while counting.

- [ ] **Step 3: The raise rules**

- Hover a shape, a dot, a tag and a list row — all four raise.
- Only ever one chord raised at a time.
- A pin survives hovering elsewhere.
- Clicking the pinned shape, or the board background, releases it.
- On a touch device or Chrome's device emulation: tap pins, tap again releases.

- [ ] **Step 4: Responsive placement**

At 1280px the list is beside the board; drag the window narrower and it wraps below. At every width the page itself never scrolls sideways — only the board card scrolls internally, as it already did.

- [ ] **Step 5: The two other sections**

Beyond the pixel diff, click through the master board and "The key across the neck" in two keys: inversion colours, legends and layout all as before.

- [ ] **Step 6: Report**

State the actual command output for each of Step 1's three commands. Do not summarise a run you did not make.

---

## Notes for the implementer

- **`state.raisePin` must stay out of `hashParts()`.** Raising is a transient read, not a view worth bookmarking, and `tests/url.test.mjs` asserts the hash's exact shape.
- **The rings are 4px apart and the box board's dot radius is 15, so a 2nd-inversion dot reaches 23px** against a 44px string spacing. Rings on vertically adjacent strings will graze each other. That is the mockup's approved geometry — leave it.
- **If the sweep gets slow**, it is doing twice the work it used to. Time it, report the time, and only raise `--virtual-time-budget` if `runs` comes back short of 720. Do not cut coverage to make it quick.
- **Colour meaning now differs between sections** — chord below, inversion above. That is a recorded, deliberate divergence, explained by the section's own legend. Moving the whole app to chord colour would be a bigger change and needs its own spec.
