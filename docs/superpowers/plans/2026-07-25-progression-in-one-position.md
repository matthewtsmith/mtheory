# Playing a Progression in One Position — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a section to `index.html` that shows a chord progression played inside one CAGED zone, with a computed voice-led route, the CAGED grip behind it, and the scale to improvise over.

**Architecture:** All app code lives inline in a single `index.html`. This adds a pure-logic layer (progression model, route solver) that is unit-tested from Node, four additive options on the existing `renderBoard()`, and one new render function wired into the existing `render()` cycle. No build step, no runtime dependencies, no changes to the deployed asset list.

**Tech Stack:** Vanilla ES2020 in one HTML file. SVG rendering. `node:test` + `node:assert` (both built into Node 22) for logic tests — no npm packages, no `package.json`.

## Global Constraints

- **No dependencies.** The app must stay a zero-dependency static file set. Do not add `package.json`, do not `npm install` anything. Tests use only Node built-ins.
- **No build step.** `index.html` is served as-is by GitHub Pages. All code stays inline in its single `<script>` block.
- **Existing behaviour is untouched.** The master board and "The key across the neck" must render identically before and after. Every `renderBoard()` change is additive with a default equal to today's behaviour.
- **Fret window constant:** zones are 6 frets, `hi = lo + 5`, set by the existing `buildRegions()`. Do not add a fret control.
- **All three inversions are always mixed.** There is no inversion filter in this section.
- **Style:** match the surrounding code — 2-space indent, no semicolon-free lines, comments explain *why* not *what*, British spelling in user-facing copy ("colour", "centre") to match existing text.
- **Commit messages:** Conventional Commits, and every commit ends with the trailer `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.

---

## File Structure

| File | Responsibility |
| ---- | -------------- |
| `index.html` | Modified. All feature code, inline. |
| `tests/harness.mjs` | Created. Loads `index.html`'s script into Node and returns named globals. |
| `tests/harness.test.mjs` | Created. Proves the harness loads and the existing engine still works. |
| `tests/progression.test.mjs` | Created. Covers the progression model. |
| `tests/route.test.mjs` | Created. Covers the route solver and its invariants across all keys and zones. |
| `tests/tags.test.mjs` | Created. Covers the chord-tag row packer. |
| `tests/sweep.mjs` | Created. Headless-browser sweep for render verification. Not a `node:test` file. |

Tests live in `tests/` and are served harmlessly by Pages alongside the app.

---

### Task 1: Test harness

Nothing else can be tested until `index.html`'s script can be evaluated outside a browser. Today it cannot: the last block calls `document.getElementById` at top level.

**Files:**
- Modify: `index.html:1059-1080` (the boot block at the end of the `<script>`)
- Create: `tests/harness.mjs`
- Test: `tests/harness.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces: `load(names: string[]) => object` from `tests/harness.mjs`. Given a list of top-level identifier names declared in `index.html`'s script, returns an object with those bindings. Example: `const { rebuildKey, REGIONS } = load(['rebuildKey','REGIONS'])`. Note that `REGIONS` is `let`-declared and reassigned by `rebuildKey`, so capture it *after* calling `rebuildKey`, or request a getter-style accessor by loading `state` and calling `rebuildKey` first.

- [ ] **Step 1: Write the failing test**

Create `tests/harness.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

test('harness loads the app script outside a browser', () => {
  const app = load(['rebuildKey', 'buildRegions', 'KEYS']);
  assert.equal(typeof app.rebuildKey, 'function');
  assert.equal(app.KEYS.length, 12);
});

test('C major has six CAGED zones, each six frets wide', () => {
  const app = load(['buildRegions', 'KEYS']);
  const C = app.KEYS.find(k => k.id === 'C');
  const regions = app.buildRegions(C);

  assert.equal(regions.length, 6);
  assert.deepEqual(regions.map(r => r.form), ['C', 'A', 'G', 'E', 'D', 'C']);

  // every zone but the two clamped end zones spans exactly six frets
  for (const r of regions.slice(1, -1)) {
    assert.equal(r.hi - r.lo, 5, `${r.label} should span six frets`);
  }
});

```

Two tests for now. The third arrives in Step 3, once the harness's `setup`
argument exists to build `SHAPES` before they are captured.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test`
Expected: FAIL — `Cannot find module './harness.mjs'`.

- [ ] **Step 3: Create the harness and guard the boot block**

Create `tests/harness.mjs`:

```js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function scriptSource() {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const open = html.indexOf('<script>');
  const close = html.lastIndexOf('</script>');
  if (open < 0 || close < 0) throw new Error('no <script> block in index.html');
  return html.slice(open + '<script>'.length, close);
}

/**
 * Evaluate index.html's script in a DOM-free context and hand back the
 * named top-level bindings. `setup` runs inside that same scope before the
 * bindings are captured, so `load(['SHAPES'], "rebuildKey('G')")` returns
 * SHAPES as rebuilt for G rather than its pre-rebuild value.
 */
export function load(names, setup = '') {
  const body = `${scriptSource()}\n${setup}\n;return {${names.join(',')}};`;
  return new Function(body)();
}
```

Then guard the boot block in `index.html`. Replace the block that currently starts at `const ctlEl = document.getElementById('controls');` and runs to the end of the resize listener with the same code wrapped in a browser check. The full replacement:

```js
/* Everything below touches the DOM, so it only runs in a browser. Guarding it
   lets the test harness evaluate this script under Node. */
if (typeof document !== 'undefined') {
  const ctlEl = document.getElementById('controls');
  document.getElementById('ctlToggle').addEventListener('click', ()=>{
    const open = ctlEl.classList.toggle('collapsed') === false;
    document.getElementById('ctlToggle').setAttribute('aria-expanded', String(open));
  });

  rebuildKey(state.key);
  readHash();
  render();
  addEventListener('hashchange', ()=>{ readHash(); render(); });

  /* offline shell — file:// has no service workers, so guard it */
  if('serviceWorker' in navigator && location.protocol.startsWith('http')){
    addEventListener('load', ()=> navigator.serviceWorker.register('sw.js').catch(()=>{}));
  }

  let wasCompact = compact(), rt;
  addEventListener('resize', ()=>{
    clearTimeout(rt);
    rt = setTimeout(()=>{ if(compact() !== wasCompact){ wasCompact = compact(); render(); } }, 150);
  });
}
```

Now append the third test to `tests/harness.test.mjs`:

```js
test('generate() produces shapes that respect MAXSPAN', () => {
  const { SHAPES, MAXSPAN } = load(['SHAPES', 'MAXSPAN'], "rebuildKey('C')");
  assert.ok(SHAPES.length > 0);
  for (const sh of SHAPES) {
    assert.ok(sh.hi - sh.lo <= MAXSPAN, `${sh.uid} spans ${sh.hi - sh.lo}`);
  }
});
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 3 tests.

- [ ] **Step 5: Verify the app still boots in a browser**

Open `index.html` in a browser. The page must render exactly as before, with no console errors. The boot guard is the only change to runtime behaviour and it must be a no-op in a browser.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/harness.mjs tests/harness.test.mjs
git commit -m "$(cat <<'EOF'
test: add a DOM-free harness for the app script

Guards the boot block behind a document check so index.html's script can
be evaluated under Node, then loads named globals out of it. No runtime
behaviour changes in a browser.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Progression model

**Files:**
- Modify: `index.html` — add `PROGS` after the `SETS` array; add four fields to `state`; add two functions after `buildChords`.
- Test: `tests/progression.test.mjs`

**Interfaces:**
- Consumes: `CHORDS` (array of 7 chord objects, each `{id:'d0'..'d6', deg, roman, name, ...}`), `state`.
- Produces:
  - `PROGS: Array<{id:string, label:string, deg:number[]}>` — five presets, ids `p1`..`p5`.
  - `progDegrees(): number[]` — scale degrees 0–6 for the active progression.
  - `progChordIds(): string[]` — the same as chord ids `d0`..`d6`.
  - `state.progPreset: string` (`'p1'`..`'p5'` or `'custom'`), `state.prog: string[]` (ordered chord ids, custom mode only), `state.routeOnly: boolean`, `state.boxScale: boolean`.

- [ ] **Step 1: Write the failing test**

Create `tests/progression.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const NAMES = ['PROGS', 'progDegrees', 'progChordIds', 'state', 'CHORDS'];

test('the five presets are well formed', () => {
  const { PROGS } = load(NAMES, "rebuildKey('C')");
  assert.equal(PROGS.length, 5);
  assert.deepEqual(PROGS.map(p => p.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
  for (const p of PROGS) {
    assert.ok(p.deg.length >= 2, `${p.id} needs at least two chords`);
    for (const d of p.deg) assert.ok(d >= 0 && d <= 6, `${p.id} degree out of range`);
  }
});

test('the default progression is I-V-vi-IV', () => {
  const { progDegrees, state } = load(NAMES, "rebuildKey('C')");
  assert.equal(state.progPreset, 'p1');
  assert.deepEqual(progDegrees(), [0, 4, 5, 3]);
});

test('degrees map to chord ids', () => {
  const { progChordIds } = load(NAMES, "rebuildKey('C')");
  assert.deepEqual(progChordIds(), ['d0', 'd4', 'd5', 'd3']);
});

test('custom mode reads the ordered list and allows repeats', () => {
  const { progDegrees, progChordIds } = load(
    NAMES,
    "rebuildKey('C'); state.progPreset='custom'; state.prog=['d0','d3','d0','d4'];"
  );
  assert.deepEqual(progChordIds(), ['d0', 'd3', 'd0', 'd4']);
  assert.deepEqual(progDegrees(), [0, 3, 0, 4]);
});

test('an unknown preset id falls back to the first preset', () => {
  const { progDegrees } = load(NAMES, "rebuildKey('C'); state.progPreset='nope';");
  assert.deepEqual(progDegrees(), [0, 4, 5, 3]);
});

test('the twelve-bar preset repeats the tonic', () => {
  const { PROGS } = load(NAMES, "rebuildKey('C')");
  const blues = PROGS.find(p => p.id === 'p5');
  assert.ok(blues.deg.filter(d => d === 0).length >= 2, 'blues should return to I');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/progression.test.mjs`
Expected: FAIL — `PROGS is not defined`.

- [ ] **Step 3: Add the model to `index.html`**

Immediately after the `SETS` array declaration (the block ending `];` after the `'456'` entry), insert:

```js
/* Common progressions, as scale degrees. Order matters: the route is solved
   as a loop in this order, and Phase 2 steps through it at tempo. */
const PROGS = [
  {id:'p1', label:'I–V–vi–IV',    deg:[0,4,5,3]},
  {id:'p2', label:'I–IV–V',       deg:[0,3,4]},
  {id:'p3', label:'ii–V–I',       deg:[1,4,0]},
  {id:'p4', label:'I–vi–IV–V',    deg:[0,5,3,4]},
  {id:'p5', label:'12-bar blues', deg:[0,3,0,4,3,0]},
];
```

In the `state` object, after the `ladder:'auto',` line, add:

```js
  progPreset:'p1',  // a PROGS id, or 'custom'
  prog:[],          // ordered chord ids, used only when progPreset === 'custom'
  routeOnly:true,   // true = just the route's string set, false = every voicing
  boxScale:true,    // show the scale tones to improvise over
```

After the `buildChords` function, add:

```js
function progDegrees(){
  if(state.progPreset === 'custom') return state.prog.map(id => CHORDS.findIndex(c => c.id === id));
  return (PROGS.find(p => p.id === state.progPreset) || PROGS[0]).deg.slice();
}
function progChordIds(){
  if(state.progPreset === 'custom') return state.prog.slice();
  return progDegrees().map(d => CHORDS[d].id);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add index.html tests/progression.test.mjs
git commit -m "$(cat <<'EOF'
feat: add the progression model

Five presets plus a custom ordered list. Order is preserved because the
route is solved as a loop and Phase 2 steps through it at tempo.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Route solver

The heart of the feature. Three pure functions, tested hard.

**Files:**
- Modify: `index.html` — add a section after `generate()`.
- Test: `tests/route.test.mjs`

**Interfaces:**
- Consumes: `SHAPES` (from `generate()`; each shape has `{uid, chord, set, inv, lo, hi, notes}` where `notes` is 3 entries **sorted by string ascending**, each `{string, fret, pc, iv, nn}`), `REGIONS`, `state`.
- Produces:
  - `boxCandidates(reg, setId, chordId): Shape[]` — shapes for that chord, on that string set, fitting wholly inside `[reg.lo, reg.hi]`.
  - `moveCost(a, b): number` — sum of per-string absolute fret difference. Only meaningful for two shapes on the same string set.
  - `bestCycle(cands): {cost:number, path:Shape[]} | null` — exact minimum-cost closed loop, one shape drawn from each `cands[i]` in order. `null` if any layer is empty.

- [ ] **Step 1: Write the failing test**

Create `tests/route.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const NAMES = ['boxCandidates', 'moveCost', 'bestCycle', 'SHAPES', 'REGIONS', 'SETS', 'state', 'CHORDS', 'KEYS'];
const app = (setup) => load(NAMES, setup);

test('moveCost is zero for a shape against itself', () => {
  const { moveCost, SHAPES } = app("rebuildKey('C')");
  const sh = SHAPES[0];
  assert.equal(moveCost(sh, sh), 0);
});

test('moveCost is symmetric and counts every string', () => {
  const { moveCost } = app("rebuildKey('C')");
  const mk = frets => ({ notes: frets.map((f, i) => ({ string: i, fret: f })) });
  const a = mk([5, 5, 5]);
  const b = mk([7, 5, 3]);
  assert.equal(moveCost(a, b), 4);       // 2 + 0 + 2
  assert.equal(moveCost(b, a), 4);
});

test('boxCandidates keeps only shapes inside the zone and on the set', () => {
  const { boxCandidates, REGIONS } = app("rebuildKey('C')");
  const reg = REGIONS[1];
  const found = boxCandidates(reg, '123', 'd0');
  assert.ok(found.length > 0, 'C should be playable on the top set in this zone');
  for (const sh of found) {
    assert.equal(sh.set, '123');
    assert.equal(sh.chord, 'd0');
    assert.ok(sh.lo >= reg.lo && sh.hi <= reg.hi, `${sh.uid} escapes the zone`);
  }
});

test('bestCycle returns null when any chord has no candidate', () => {
  const { bestCycle, boxCandidates, REGIONS } = app("rebuildKey('C')");
  const reg = REGIONS[1];
  assert.equal(bestCycle([boxCandidates(reg, '123', 'd0'), []]), null);
});

test('bestCycle finds the cheapest loop, not merely a greedy one', () => {
  const { bestCycle } = app("rebuildKey('C')");
  const mk = (uid, frets) => ({ uid, notes: frets.map((f, i) => ({ string: i, fret: f })) });
  // B1 is the nearest first move from A — one fret away — but it sits off the
  // straight line to C1 and costs 13 to leave. B2 is three away and only nine
  // to leave. Greedy takes B1 for a 26 loop; the optimum is B2 at 24.
  // The candidates must be off-line like this: with collinear shapes every
  // choice ties at the same total, and the test would prove nothing.
  const A = [mk('A', [5, 5, 5])];
  const B = [mk('B1', [5, 5, 4]), mk('B2', [6, 6, 6])];
  const C = [mk('C1', [9, 9, 9])];
  const r = bestCycle([A, B, C]);
  assert.deepEqual(r.path.map(s => s.uid), ['A', 'B2', 'C1']);
  assert.equal(r.cost, 24);
});

test('every preset resolves in every zone of every key, on one string set', () => {
  const { KEYS } = app('');
  for (const key of KEYS) {
    const { PROGS, REGIONS, boxCandidates, bestCycle, SETS } =
      load([...NAMES, 'PROGS'], `rebuildKey('${key.id}')`);
    for (const reg of REGIONS) {
      for (const preset of PROGS) {
        const ids = preset.deg.map(d => `d${d}`);
        const solved = SETS.some(set => {
          const cands = ids.map(id => boxCandidates(reg, set.id, id));
          if (cands.some(c => c.length === 0)) return false;
          return bestCycle(cands) !== null;
        });
        assert.ok(solved, `${key.id} / ${reg.label} / ${preset.label} has no route`);
      }
    }
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/route.test.mjs`
Expected: FAIL — `boxCandidates is not defined`.

- [ ] **Step 3: Add the solver to `index.html`**

Immediately after the `generate()` function's closing brace and before `function rebuildKey`, insert:

```js
/* ============================================================
   ROUTE THROUGH A PROGRESSION, INSIDE ONE ZONE
   ============================================================ */

/* Shapes for one chord that fit wholly inside the zone, on one string set. */
function boxCandidates(reg, setId, chordId){
  return SHAPES.filter(sh =>
    sh.set === setId && sh.chord === chordId &&
    sh.lo >= reg.lo && sh.hi <= reg.hi);
}

/* How far the hand travels between two shapes. Notes are sorted by string,
   so on a shared string set the entries line up one to one. */
function moveCost(a, b){
  let c = 0;
  for(let i = 0; i < 3; i++) c += Math.abs(a.notes[i].fret - b.notes[i].fret);
  return c;
}

/* Exact cheapest closed loop through the progression: every starting
   candidate is tried, and each is completed by a dynamic program over the
   remaining chords. Candidate counts are tiny — about one voicing per chord
   per set inside a six-fret zone — so exhaustive is both cheap and correct.
   A greedy walk is not sufficient: the locally nearest first move can strand
   the loop into an expensive return leg. */
function bestCycle(cands){
  if(!cands.length || cands.some(c => !c.length)) return null;
  let best = null;
  for(const start of cands[0]){
    let layer = new Map([[start, {c:0, p:[start]}]]);
    for(let i = 1; i < cands.length; i++){
      const next = new Map();
      for(const cand of cands[i]){
        let bc = Infinity, bp = null;
        for(const [prev, st] of layer){
          const c = st.c + moveCost(prev, cand);
          if(c < bc){ bc = c; bp = st.p; }
        }
        if(bp) next.set(cand, {c:bc, p:[...bp, cand]});
      }
      layer = next;
      if(!layer.size) return null;
    }
    for(const [last, st] of layer){
      const total = st.c + moveCost(last, start);
      if(!best || total < best.cost) best = {cost:total, path:st.p};
    }
  }
  return best;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 15 tests. The last test exercises 12 keys × 6 zones × 5 presets.

- [ ] **Step 5: Commit**

```bash
git add index.html tests/route.test.mjs
git commit -m "$(cat <<'EOF'
feat: solve the cheapest voice-led loop through a progression

Exact dynamic program over each starting candidate rather than a greedy
walk, since the locally nearest first move can strand the loop into an
expensive return leg. Candidate counts are tiny, so exhaustive is cheap.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: String-set selection

**Files:**
- Modify: `index.html` — add `routeFor` after `bestCycle`.
- Test: `tests/route.test.mjs` (append)

**Interfaces:**
- Consumes: `boxCandidates`, `bestCycle`, `SETS`, `progChordIds`.
- Produces: `routeFor(reg)` returning either `{cost:number, path:Shape[], set:SetObj}` or `{error:string}`. `set` is the entry from `SETS` (`{id, label, strings, blurb}`).

- [ ] **Step 1: Write the failing test**

Append to `tests/route.test.mjs`:

```js
const RNAMES = ['routeFor', 'REGIONS', 'SETS', 'KEYS', 'PROGS', 'state', 'CHORDS'];

test('a route stays on one string set and inside the zone', () => {
  const { routeFor, REGIONS } = load(RNAMES, "rebuildKey('C')");
  const reg = REGIONS[1];
  const r = routeFor(reg);
  assert.ok(!r.error, r.error);
  assert.equal(r.path.length, 4);
  for (const sh of r.path) {
    assert.equal(sh.set, r.set.id, 'route left its string set');
    assert.ok(sh.lo >= reg.lo && sh.hi <= reg.hi, 'route left the zone');
  }
});

test('the chosen set is the cheapest available one', () => {
  const { routeFor, REGIONS, SETS, boxCandidates, bestCycle, progChordIds } =
    load([...RNAMES, 'boxCandidates', 'bestCycle', 'progChordIds'], "rebuildKey('C')");
  const reg = REGIONS[1];
  const r = routeFor(reg);
  const ids = progChordIds();
  for (const set of SETS) {
    const cands = ids.map(id => boxCandidates(reg, set.id, id));
    if (cands.some(c => c.length === 0)) continue;
    const alt = bestCycle(cands);
    assert.ok(alt.cost >= r.cost, `${set.id} is cheaper than the chosen ${r.set.id}`);
  }
});

test('a progression shorter than two chords is refused', () => {
  const { routeFor, REGIONS } = load(
    RNAMES, "rebuildKey('C'); state.progPreset='custom'; state.prog=['d0'];"
  );
  const r = routeFor(REGIONS[1]);
  assert.match(r.error, /at least two chords/);
});

test('every preset resolves in every zone of every key', () => {
  for (const keyId of ['C', 'G', 'D', 'A', 'E', 'B', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F']) {
    const { routeFor, REGIONS, PROGS, state } = load(RNAMES, `rebuildKey('${keyId}')`);
    for (const reg of REGIONS) {
      for (const preset of PROGS) {
        state.progPreset = preset.id;
        const r = routeFor(reg);
        assert.ok(!r.error, `${keyId} / ${reg.label} / ${preset.label}: ${r.error}`);
      }
    }
  }
});

test('the fallback fires, naming the missing chord, in a five-fret zone', () => {
  // buildRegions clamps the zones at each end of the neck, so the 72 zones are
  // not uniformly six frets: seven are five, fifty-eight are six, seven are
  // seven. In a five-fret zone no single string set carries all seven degrees,
  // so the guard is live code for long custom progressions — not dead.
  const { routeFor, REGIONS, state } = load(RNAMES, "rebuildKey('B')");
  const narrow = REGIONS.find(r => r.hi - r.lo + 1 === 5);
  assert.ok(narrow, 'B should have a five-fret zone');

  state.progPreset = 'custom';
  state.prog = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'];
  const r = routeFor(narrow);
  assert.match(r.error, /No single string set carries this progression/);
  assert.match(r.error, /is missing/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/route.test.mjs`
Expected: FAIL — `routeFor is not defined`.

- [ ] **Step 3: Add `routeFor` to `index.html`**

Immediately after `bestCycle`, insert:

```js
/* The route picks its own string set. A path free to roam all six strings
   would hop from 4-5-6 to 1-2-3 between chords — minimal by distance, and
   unplayable. SETS runs high to low, so a plain scan keeps the higher,
   comping-range set when two tie. */
function routeFor(reg){
  const ids = progChordIds();
  if(ids.length < 2) return {error:'Add at least two chords to see a route.'};
  let best = null, missing = null;
  for(const set of SETS){
    const cands = ids.map(id => boxCandidates(reg, set.id, id));
    const gap = cands.findIndex(c => !c.length);
    if(gap >= 0){
      if(!missing) missing = CHORDS.find(c => c.id === ids[gap]).name;
      continue;
    }
    const r = bestCycle(cands);
    if(r && (!best || r.cost < best.cost)) best = {cost:r.cost, path:r.path, set};
  }
  /* Reached when no single set carries the whole progression. Presets never
     get here, but the neck-end zones are clamped to five frets, and in those
     a long custom progression can genuinely run out of shapes. */
  if(!best){
    return {error:`No single string set carries this progression in this zone${missing ? ` — ${missing} is missing` : ''}. Showing all options.`};
  }
  return best;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 19 tests.

- [ ] **Step 5: Commit**

```bash
git add index.html tests/route.test.mjs
git commit -m "$(cat <<'EOF'
feat: let the route choose its own string set

Picks the set with the cheapest loop, preferring the higher set on a tie.
A route spanning all six strings would hop sets between chords: minimal
by distance, unplayable in the hand.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: `renderBoard` extensions

Four additive changes. Each defaults to today's behaviour, so the two existing sections must render unchanged.

**Files:**
- Modify: `index.html` — `PALE` constant line, `renderBoard` defaults, and four sites inside `renderBoard`.
- Test: `tests/tags.test.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `packTagRows(items): {row:Map<string,number>, rows:number}` where each item is `{uid, cx, w}`. Pure and separately testable.
  - New `renderBoard` options: `scaleNotes: Note[]` (default `[]`), `stepBadges: Map<uid, number[]> | null` (default `null`), `tagPack: boolean` (default `false`); and `dimOthers` now also accepts a `Set` of uids.

- [ ] **Step 1: Write the failing test**

Create `tests/tags.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const pack = () => load(['packTagRows'], '').packTagRows;

test('labels that do not overlap all share one row', () => {
  const { row, rows } = pack()([
    { uid: 'a', cx: 10, w: 15 },
    { uid: 'b', cx: 40, w: 15 },
    { uid: 'c', cx: 70, w: 15 },
  ]);
  assert.equal(rows, 1);
  assert.deepEqual([...row.values()], [0, 0, 0]);
});

test('overlapping labels are pushed onto separate rows', () => {
  const { row, rows } = pack()([
    { uid: 'a', cx: 10, w: 40 },
    { uid: 'b', cx: 15, w: 40 },
    { uid: 'c', cx: 20, w: 40 },
  ]);
  assert.equal(rows, 3);
  assert.equal(row.get('a'), 0);
  assert.equal(row.get('b'), 1);
  assert.equal(row.get('c'), 2);
});

test('a label reuses the first row that has cleared', () => {
  const { row, rows } = pack()([
    { uid: 'a', cx: 10, w: 40 },   // occupies row 0 out to x=30
    { uid: 'b', cx: 15, w: 40 },   // overlaps a, goes to row 1
    { uid: 'd', cx: 60, w: 20 },   // clears both, back to row 0
  ]);
  assert.equal(rows, 2);
  assert.equal(row.get('d'), 0);
});

test('input order does not matter', () => {
  const items = [
    { uid: 'c', cx: 70, w: 15 },
    { uid: 'a', cx: 10, w: 15 },
    { uid: 'b', cx: 40, w: 15 },
  ];
  const a = pack()(items);
  const b = pack()([...items].reverse());
  assert.deepEqual([...a.row.entries()].sort(), [...b.row.entries()].sort());
});

test('an empty list needs no rows', () => {
  assert.equal(pack()([]).rows, 0);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/tags.test.mjs`
Expected: FAIL — `packTagRows is not defined`.

- [ ] **Step 3: Make the five edits in `index.html`**

**3a.** Replace the line `const PALE = '#e9ebef', PALE_TXT = '#a7adb8';` with:

```js
const PALE = '#e9ebef', PALE_TXT = '#a7adb8';
const CIRCLED = ['①','②','③','④','⑤','⑥',
                 '⑦','⑧','⑨','⑩','⑪','⑫'];

/* Drop each label into the lowest row whose previous label has cleared.
   Two-row alternation is fine across seventeen frets but collides badly
   when eight labels crowd six. */
function packTagRows(items){
  const sorted = [...items].sort((a,b) => a.cx - b.cx);
  const rowEnd = [];
  const row = new Map();
  for(const it of sorted){
    const L = it.cx - it.w/2, R = it.cx + it.w/2;
    let r = 0;
    while(r < rowEnd.length && rowEnd[r] > L) r++;
    rowEnd[r] = R;
    row.set(it.uid, r);
  }
  return {row, rows:rowEnd.length};
}
```

**3b.** In the `renderBoard` defaults object, replace the line
`    stringSet:null, chordTags:false, numOffset:null, bracketsBelow:false`
with:

```js
    stringSet:null, chordTags:false, numOffset:null, bracketsBelow:false,
    scaleNotes:[], stepBadges:null, tagPack:false
```

`tagPack` defaults to `false` so the master board and the four ladder boards
keep today's two-row alternation and render identically. Only the new
six-fret board opts in — it is the only one where labels collide.

**3c.** Change `  const g = boardGeom(o);` to `  let g = boardGeom(o);`, then insert the packing pass directly after the line `  const rowY = s => g.strY(ROWS.indexOf(s));`:

```js

  /* Pack the chord tags before the SVG box is sized, so padT can grow to fit
     however many rows they need. fretX depends only on horizontal geometry,
     so it is already correct here. */
  const TAGROW = new Map();
  if(o.tagPack && o.chordTags && o.shapes.length){
    const items = o.shapes.map(sh => {
      const cxs = sh.notes.map(n => g.fretX(n.fret));
      const c   = CHORDS.find(c => c.id === sh.chord);
      const w   = (c.name.length + c.roman.length) * 8.2 + 26;
      return {uid:sh.uid, cx:(Math.min(...cxs) + Math.max(...cxs)) / 2, w};
    });
    const packed = packTagRows(items);
    for(const [uid, r] of packed.row) TAGROW.set(uid, r);
    const need = 26 + packed.rows * 17;
    if(need > o.padT){ o.padT = need; g = boardGeom(o); }
  }
```

**3d.** Replace `    const dim = focus && focus !== sh.uid;` with:

```js
    const dim = focus ? (focus instanceof Set ? !focus.has(sh.uid) : focus !== sh.uid) : false;
```

Replace `      const y = 18 + (tagRow++ % 2) * 17;` with:

```js
      const y = 18 + (TAGROW.has(sh.uid) ? TAGROW.get(sh.uid) : (tagRow++ % 2)) * 17;
```

Replace `      const a = svgEl('tspan',{}); a.textContent = c.name; t.appendChild(a);` with:

```js
      const a = svgEl('tspan',{}); a.textContent = c.name; t.appendChild(a);
      if(o.stepBadges && o.stepBadges.get(sh.uid)){
        const z = svgEl('tspan',{'font-size':16,'font-weight':'800',fill:col});
        z.textContent = o.stepBadges.get(sh.uid)
          .map(i => CIRCLED[i] || `(${i+1})`).join('') + ' ';
        t.insertBefore(z, a);
      }
```

**3e.** Insert the scale layer immediately before the line `  /* -- ghost CAGED grip -- */`:

```js
  /* Scale tones in the window that no drawn triad claims. With the coloured
     triad dots these complete the scale shape — they are what you improvise
     over between chords, so they are outlined rather than near-invisible. */
  for(const n of o.scaleNotes){
    if(n.fret < g.f0 || n.fret > g.f1) continue;
    const cx = g.fretX(n.fret), cy = rowY(n.string);
    lDots.appendChild(svgEl('circle',{cx, cy, r:o.r-1.5, fill:'#fbfcfd',
      stroke:'#8e96a3', 'stroke-width':1.6}));
    const t = svgEl('text',{x:cx, y:cy+3.6, 'text-anchor':'middle',
      'font-size':o.mini?8.5:10, 'font-weight':'700', fill:'#69707d'});
    t.textContent = state.labels==='iv' ? n.iv : n.nn;
    lDots.appendChild(t);
  }

  /* -- ghost CAGED grip -- */
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 24 tests.

- [ ] **Step 5: Verify the existing sections are unchanged**

Because `tagPack` defaults to `false`, neither existing board takes the new
code path. Prove it rather than eyeballing it:

```bash
git stash && node tests/render-snapshot.mjs > /tmp/before.txt && git stash pop
node tests/render-snapshot.mjs > /tmp/after.txt
diff /tmp/before.txt /tmp/after.txt && echo "existing boards byte-identical"
```

If `tests/render-snapshot.mjs` does not exist yet, skip the diff and instead
open `index.html` in a browser and confirm the master board and "The key
across the neck" look exactly as before, with no console errors.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/tags.test.mjs
git commit -m "$(cat <<'EOF'
feat: extend renderBoard for routes, badges and a scale layer

Adds a Set-valued dimOthers so a whole route can be emphasised, greedy
chord-tag row packing to replace two-row alternation, step badges, and an
outlined scale layer. All four default to the previous behaviour.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Section markup and controls

**Files:**
- Modify: `index.html` — insert the section after the keyboard section; add `buildBoxControls()` after `buildControls()`.
- Test: browser check (no unit test — this is DOM construction using the existing `chip()` helper, which is already exercised by the other control rows).

**Interfaces:**
- Consumes: `chip(label, sub, pressed, onClick, cls)`, `PROGS`, `CHORDS`, `state`, `render()`.
- Produces: DOM ids `boxNote`, `progChips`, `customRow`, `customChips`, `showChips`, `boxBoard`; and the function `buildBoxControls()`.

- [ ] **Step 1: Insert the section markup**

Find the block ending the key-across-the-neck section:

```html
    <div id="keyboard"></div>
  </section>
```

Insert immediately after it:

```html
  <!-- A PROGRESSION IN ONE POSITION -->
  <section class="panel boardcard">
    <div class="boardhead">
      <h2>The vertical chords within a key</h2>
      <div class="note" id="boxNote"></div>
    </div>
    <div class="ctlrow">
      <div class="ctllabel">Progression</div>
      <div class="chips" id="progChips"></div>
    </div>
    <div class="ctlrow" id="customRow" style="display:none">
      <div class="ctllabel">Build it</div>
      <div class="chips" id="customChips"></div>
    </div>
    <div class="ctlrow">
      <div class="ctllabel">Show</div>
      <div class="chips" id="showChips"></div>
    </div>
    <div id="boxBoard"></div>
    <div class="legend">
      <span><i style="background:var(--root)"></i>Root position</span>
      <span><i style="background:var(--inv1)"></i>1st inversion</span>
      <span><i style="background:var(--inv2)"></i>2nd inversion</span>
      <span><i class="sc"></i>Scale tone — improvise here</span>
      <span><i class="gh"></i>CAGED shape behind</span>
      <span>①②③ route order · faded shapes are the other voicings</span>
    </div>
  </section>
```

Add one CSS rule beside the existing `.legend .gh` rule:

```css
  .legend .sc{border:1.6px solid #8e96a3;background:#fbfcfd;border-radius:50%}
```

- [ ] **Step 2: Add `buildBoxControls()`**

Immediately after the `buildControls()` function, insert:

```js
function buildBoxControls(){
  const pc = document.getElementById('progChips'); pc.innerHTML='';
  PROGS.forEach(p=>{
    pc.appendChild(chip(p.label, p.deg.map(d=>CHORDS[d].name).join(' '),
      state.progPreset===p.id, ()=>{ state.progPreset=p.id; render(); }));
  });
  pc.appendChild(chip('Custom','build your own', state.progPreset==='custom',
    ()=>{ state.progPreset='custom'; render(); }));

  const row = document.getElementById('customRow');
  row.style.display = state.progPreset==='custom' ? 'flex' : 'none';
  if(state.progPreset==='custom'){
    const cc = document.getElementById('customChips'); cc.innerHTML='';
    const seq = document.createElement('span');
    seq.className = 'count';
    seq.style.minWidth = '120px';
    seq.innerHTML = state.prog.length
      ? '<b>' + state.prog.map(id=>CHORDS.find(c=>c.id===id).roman).join(' → ') + '</b>'
      : 'empty';
    cc.appendChild(seq);
    CHORDS.forEach(c=>{
      cc.appendChild(chip(c.roman, c.name, false, ()=>{ state.prog.push(c.id); render(); }));
    });
    cc.appendChild(chip('Undo','', false, ()=>{ state.prog.pop(); render(); }));
    cc.appendChild(chip('Clear','', false, ()=>{ state.prog=[]; render(); }));
  }

  const sc = document.getElementById('showChips'); sc.innerHTML='';
  sc.appendChild(chip('Route','smoothest path', state.routeOnly,
    ()=>{ state.routeOnly=true; render(); }));
  sc.appendChild(chip('All options','every voicing', !state.routeOnly,
    ()=>{ state.routeOnly=false; render(); }));
  sc.appendChild(chip('Scale','improvise here', state.boxScale,
    ()=>{ state.boxScale=!state.boxScale; render(); }));
}
```

- [ ] **Step 3: Wire it into `render()`**

In `render()`, after the line `  renderKeySection();`, add:

```js
  buildBoxControls();
```

- [ ] **Step 4: Verify in a browser**

Open `index.html`. The new section appears after "The key across the neck" with three control rows. `Custom` reveals the builder row; the other presets hide it. The board area is empty — that is Task 7. No console errors.

- [ ] **Step 5: Run the tests**

Run: `node --test`
Expected: PASS, 24 tests (unchanged — this task adds no logic).

- [ ] **Step 6: Commit**

```bash
git add index.html
git commit -m "$(cat <<'EOF'
feat: add the progression section markup and controls

Preset row, an ordered custom builder shown only in custom mode, and the
route/scale toggles. The board itself lands in the next commit.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Render the board

**Files:**
- Modify: `index.html` — add `renderBoxSection()` after `renderKeySection()`; call it from `render()`.
- Test: browser check plus the Task 9 sweep.

**Interfaces:**
- Consumes: `routeFor`, `boxCandidates`, `progChordIds`, `ghostNotesFor`, `scaleMap`, `boardScale`, `compact`, `renderBoard`, `REGIONS`, `SETS`, `state`.
- Produces: `renderBoxSection()`.

- [ ] **Step 1: Add `renderBoxSection()`**

Immediately after the `renderKeySection()` function, insert:

```js
/* ============================================================
   A PROGRESSION IN ONE POSITION
   one six-string board, cropped to the zone, with the cheapest
   voice-led route through the progression drawn on top
   ============================================================ */
function renderBoxSection(){
  const host = document.getElementById('boxBoard');
  const note = document.getElementById('boxNote');
  host.innerHTML = '';

  const say = msg => {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = msg;
    host.appendChild(p);
  };

  const reg = state.region==='ALL' ? null : REGIONS.find(r=>r.id===state.region);
  if(!reg){
    note.textContent = 'no zone selected';
    say('Pick a CAGED region above to see the key in one hand position.');
    return;
  }

  const ids   = progChordIds();
  const route = routeFor(reg);

  if(ids.length < 2){
    note.innerHTML = `${reg.label} · frets ${reg.lo}–${reg.hi}`;
    say(route.error || 'Add at least two chords to see a route.');
    return;
  }

  /* Alternatives are only useful on the set you are actually playing;
     voicings on the other three bury the board and leave the scale layer
     nowhere to render. "All options" is the deliberate survey mode. */
  const usingRoute = state.routeOnly && !route.error;
  const shown = usingRoute ? [route.set] : SETS;
  const all = [];
  for(const set of shown) for(const id of ids){
    for(const sh of boxCandidates(reg, set.id, id)) if(!all.includes(sh)) all.push(sh);
  }

  if(!all.length){
    note.innerHTML = `${reg.label} · frets ${reg.lo}–${reg.hi}`;
    say('Nothing to show for that progression in this zone.');
    return;
  }

  const badges = new Map();
  if(usingRoute) route.path.forEach((sh,i)=>{
    if(!badges.has(sh.uid)) badges.set(sh.uid, []);
    badges.get(sh.uid).push(i);
  });

  note.innerHTML =
    `${reg.label} · frets ${reg.lo}–${reg.hi} · ` +
    (route.error
      ? `<b>${route.error}</b>`
      : `route on strings <b>${route.set.label}</b> · <b>${(route.cost/ids.length).toFixed(1)}</b> frets of movement per change`) +
    ` · ${all.length} shape${all.length===1?'':'s'} in the box`;

  const ghost = ghostNotesFor(reg);
  const taken = new Set();
  for(const sh of all) for(const n of sh.notes) taken.add(n.string+'-'+n.fret);
  for(const n of ghost) taken.add(n.string+'-'+n.fret);
  const scale = state.boxScale
    ? scaleMap(reg.lo, reg.hi).filter(n => !taken.has(n.string+'-'+n.fret))
    : [];

  /* Six frets wide, so it can carry a bigger grid than the whole-neck
     boards. numOffset and padB follow the dot radius, or the fret numbers
     end up underneath the dots. */
  const sc = boardScale();
  if(!compact()){ sc.fw = 88; sc.ss = 44; sc.r = 15; sc.openW = 44; }

  host.appendChild(renderBoard(Object.assign(sc, {
    stringSet:[0,1,2,3,4,5],
    shapes: all,
    dimOthers: usingRoute ? new Set(route.path.map(s=>s.uid)) : null,
    stepBadges: usingRoute ? badges : null,
    ghostNotes: ghost,
    faintNotes: [],
    scaleNotes: scale,
    chordTags:true,
    tagPack:true,
    fretNums:true,
    brackets:false,
    zoneShade:null,
    padT:62, padB:sc.r+30, numOffset:sc.r+17,
    fromFret:reg.lo, toFret:reg.hi
  })));
}
```

- [ ] **Step 2: Call it from `render()`**

In `render()`, replace the line you added in Task 6 (`  buildBoxControls();`) with:

```js
  buildBoxControls();
  renderBoxSection();
```

- [ ] **Step 3: Verify in a browser**

Open `index.html` and check, in order:

1. With **CAGED region** on `All`, the section shows the prompt, not a board.
2. Pick `A shape`. A six-string board appears, cropped to frets 2–7, with four numbered shapes and a note line reading `route on strings 1·2·3 · 3.0 frets of movement per change · 4 shapes in the box`.
3. The route mixes inversions — the dots are not all one colour.
4. Toggle `All options`: shape count rises and voicings appear on the lower strings.
5. Toggle `Scale` off and on: outlined dots disappear and return.
6. Switch to `Custom`, tap `I`, and confirm the "add at least two chords" message; tap `IV` and a route appears.
7. No console errors at any point.

- [ ] **Step 4: Run the tests**

Run: `node --test`
Expected: PASS, 24 tests.

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "$(cat <<'EOF'
feat: draw the progression route inside one CAGED zone

Six-string board cropped to the zone, the cheapest route numbered in
progression order, other voicings on that set dimmed, and the remaining
scale tones outlined as improv targets.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: URL state

**Files:**
- Modify: `index.html` — `writeHash()` and `readHash()`.
- Test: `tests/url.test.mjs`

**Interfaces:**
- Consumes: `state`, `PROGS`, `CHORDS`.
- Produces: three new hash keys — `prog` (a preset id, or `c:` followed by comma-separated chord ids), `route=0`, `scale=0`. All omitted at their defaults, so existing bookmarks are unaffected.

- [ ] **Step 1: Write the failing test**

Create `tests/url.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const NAMES = ['hashParts', 'applyHash', 'state', 'PROGS', 'CHORDS'];

test('defaults contribute nothing to the hash', () => {
  const { hashParts } = load(NAMES, "rebuildKey('C')");
  const parts = hashParts();
  assert.ok(!parts.some(p => p.startsWith('prog=')), 'default preset should be omitted');
  assert.ok(!parts.some(p => p.startsWith('route=')));
  assert.ok(!parts.some(p => p.startsWith('scale=')));
});

test('a non-default preset is written', () => {
  const { hashParts } = load(NAMES, "rebuildKey('C'); state.progPreset='p3';");
  assert.ok(hashParts().includes('prog=p3'));
});

test('a custom progression round-trips', () => {
  const { hashParts } = load(
    NAMES, "rebuildKey('C'); state.progPreset='custom'; state.prog=['d0','d3','d0'];"
  );
  assert.ok(hashParts().includes('prog=c:d0,d3,d0'));

  const back = load(NAMES, "rebuildKey('C'); applyHash({prog:'c:d0,d3,d0'});");
  assert.equal(back.state.progPreset, 'custom');
  assert.deepEqual(back.state.prog, ['d0', 'd3', 'd0']);
});

test('the toggles round-trip', () => {
  const { hashParts } = load(
    NAMES, "rebuildKey('C'); state.routeOnly=false; state.boxScale=false;"
  );
  const parts = hashParts();
  assert.ok(parts.includes('route=0'));
  assert.ok(parts.includes('scale=0'));

  const back = load(NAMES, "rebuildKey('C'); applyHash({route:'0', scale:'0'});");
  assert.equal(back.state.routeOnly, false);
  assert.equal(back.state.boxScale, false);
});

test('a junk progression id is ignored rather than applied', () => {
  const back = load(NAMES, "rebuildKey('C'); applyHash({prog:'nonsense'});");
  assert.equal(back.state.progPreset, 'p1');
});

test('junk chord ids in a custom progression are dropped', () => {
  const back = load(NAMES, "rebuildKey('C'); applyHash({prog:'c:d0,zz,d4'});");
  assert.deepEqual(back.state.prog, ['d0', 'd4']);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/url.test.mjs`
Expected: FAIL — `hashParts is not defined`.

- [ ] **Step 3: Extract the hash logic and extend it**

`writeHash()` and `readHash()` currently touch `location` and `history` directly, which cannot run under Node. Split the pure part out of each.

Replace the body of `writeHash()` — everything from `const reg = ...` down to and including the `const h = parts.join('&');` line — so that the part list comes from a new function. The result:

```js
/* The pure half of writeHash: which key/value pairs describe the current
   state. Split out so it can be tested without a location or a history. */
function hashParts(){
  const reg = state.region==='ALL' ? 'ALL'
            : (r=>r?zoneKey(r):'ALL')(REGIONS.find(r=>r.id===state.region));
  const invs = ['root','1st','2nd'].filter(k=>state.invs.has(k));
  const parts = [];
  if(state.key   !== 'C')    parts.push('key='+state.key);
  if(state.chord !== 'd0')   parts.push('chord='+state.chord);
  if(reg         !== 'ALL')  parts.push('zone='+reg);
  if(state.set   !== '123')  parts.push('set='+state.set);
  if(invs.length !== 3)      parts.push('inv='+invs.join(','));
  if(state.labels!== 'iv')   parts.push('lab='+state.labels);
  if(state.ghost !== true)   parts.push('ghost=0');
  if(state.ladder!== 'auto') parts.push('seq='+state.ladder);
  if(state.progPreset !== 'p1'){
    parts.push('prog=' + (state.progPreset==='custom'
      ? 'c:'+state.prog.join(',')
      : state.progPreset));
  }
  if(!state.routeOnly) parts.push('route=0');
  if(!state.boxScale)  parts.push('scale=0');
  return parts;
}

function writeHash(){
  if(applyingHash) return;
  const h = hashParts().join('&');
  const url = location.pathname + location.search + (h ? '#'+h : '');
  history.replaceState(null, '', url);   // replace, so Back leaves the page
}
```

Now split `readHash()` the same way. Replace everything in `readHash()` from `if(q.key && ...)` down to the line before `applyingHash = false;` with a call to a new `applyHash(q)`, and define that function above it:

```js
/* The pure half of readHash: apply an already-parsed query object to the
   state. Testable without a location. */
function applyHash(q){
  if(q.key && KEYS.some(k=>k.id===q.key)) state.key = q.key;
  rebuildKey(state.key);
  if(q.chord && (q.chord==='ALL' || CHORDS.some(c=>c.id===q.chord))) state.chord = q.chord;
  state.region = zoneFromKey(q.zone);
  if(q.set && (q.set==='ALL' || SETS.some(x=>x.id===q.set))) state.set = q.set;
  if(q.inv){
    const picked = q.inv.split(',').filter(k=>INV[k]);
    if(picked.length) state.invs = new Set(picked);
  }
  if(q.lab==='nn' || q.lab==='iv') state.labels = q.lab;
  if(q.ghost==='0') state.ghost = false;
  if(q.seq && (q.seq==='auto' || INV[q.seq])) state.ladder = q.seq;
  if(q.prog){
    if(q.prog.startsWith('c:')){
      const ids = q.prog.slice(2).split(',').filter(id => CHORDS.some(c=>c.id===id));
      if(ids.length){ state.progPreset = 'custom'; state.prog = ids; }
    } else if(PROGS.some(p=>p.id===q.prog)){
      state.progPreset = q.prog;
    }
  }
  if(q.route==='0') state.routeOnly = false;
  if(q.scale==='0') state.boxScale  = false;
}

function readHash(){
  const raw = location.hash.replace(/^#/,'');
  if(!raw) return;
  applyingHash = true;
  const q = {};
  for(const kv of raw.split('&')){
    const i = kv.indexOf('=');
    if(i>0) q[decodeURIComponent(kv.slice(0,i))] = decodeURIComponent(kv.slice(i+1));
  }
  applyHash(q);
  applyingHash = false;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test`
Expected: PASS, 30 tests.

- [ ] **Step 5: Verify round-tripping in a browser**

Open `index.html`, pick a zone, choose `ii–V–I`, turn `Scale` off. The address bar should read something like `#zone=A0&prog=p3&scale=0`. Reload — the same state must come back. Then open the bare URL with no hash and confirm the defaults load.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/url.test.mjs
git commit -m "$(cat <<'EOF'
feat: put the progression and its toggles in the URL

Splits the pure halves out of writeHash and readHash so they can be
tested without a location, then adds prog, route and scale. All are
omitted at their defaults, so existing bookmarks are unaffected.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 9: Documentation and the render sweep

**Files:**
- Modify: `index.html` — the "How to use" list and the practice list.
- Create: `tests/sweep.mjs`

**Interfaces:**
- Consumes: the finished feature.
- Produces: `tests/sweep.mjs`, run manually against a local Chrome.

- [ ] **Step 1: Add the documentation copy**

In the "How to use" list, immediately after the existing `<li><b>Bottom — the key across the neck.</b> …</li>` item, add:

```html
        <li><b>Below that — a progression in one position.</b> Pick a CAGED region and a progression, and the diagram shows the triads for it inside that one stretch of neck, numbered in the order you play them. The route always stays on a single string set and takes whichever inversion is nearest, so your hand barely moves — about a fret per finger between chords. The outlined dots are the rest of the scale in that box: the notes to improvise with between the chords.</li>
```

In the practice list, after the existing `<li>Now select a zone. Play <b>I – IV – V</b> …</li>` item, add:

```html
        <li>Then work the loop this page was built for: stay in that zone, play the numbered route for <b>I – V – vi – IV</b>, and fill the gaps between chords with the outlined scale tones before landing on the next triad. Keep <b>CAGED shape behind</b> on so you always know which grip you are sitting in.</li>
```

- [ ] **Step 2: Write the sweep script**

Create `tests/sweep.mjs`:

```js
/**
 * Render verification. Unit tests cover the logic; this covers the drawing,
 * which needs a real layout engine.
 *
 *   node tests/sweep.mjs
 *   CHROME="/path/to/chrome" node tests/sweep.mjs
 *
 * Drives every key x zone x preset through the page and asserts that a board
 * renders, no dot escapes the zone, and no chord tag overflows its box.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME
  || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const probe = `
<script>
// Record into a variable, not document.title: the loop's final line always
// overwrites the title with the run summary, which previously clobbered an
// error set mid-sweep. Keep only the first error — later ones are usually
// just fallout from the first.
let jsError = null;
window.addEventListener('error', e => { if (!jsError) jsError = e.message; });
setTimeout(() => {
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0;
  const keys = [...document.querySelectorAll('#keyChips button')];
  for (const k of keys) {
    k.click();
    const zones = [...document.querySelectorAll('#regionChips button')].slice(1);
    for (const z of zones) {
      z.click();
      const presets = [...document.querySelectorAll('#progChips button')].slice(0, 5);
      for (const p of presets) {
        p.click(); runs++;
        const svg = document.querySelector('#boxBoard svg');
        if (!svg) { noBoard++; continue; }
        const box = svg.getBoundingClientRect();
        for (const c of svg.querySelectorAll('g.dots circle')) {
          const r = c.getBoundingClientRect();
          if (r.left < box.left - 1 || r.right > box.right + 1) escaped++;
        }
        const ys = [...svg.querySelectorAll('g.top text')].map(t => +t.getAttribute('y'));
        if (ys.length) maxRows = Math.max(maxRows, Math.round((Math.max(...ys) - 18) / 17) + 1);
      }
    }
  }
  document.title = JSON.stringify({ runs, noBoard, escaped, maxRows, jsError });
}, 500);
</script>`;

const dir = mkdtempSync(join(tmpdir(), 'triad-sweep-'));
const page = join(dir, 'sweep.html');
writeFileSync(page, readFileSync(join(ROOT, 'index.html'), 'utf8') + probe);

const out = execFileSync(CHROME, [
  '--headless', '--disable-gpu', '--no-sandbox',
  '--virtual-time-budget=30000', '--window-size=1280,900',
  '--dump-dom', `file://${page}`,
], { encoding: 'utf8', maxBuffer: 1 << 28 });

const title = (out.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
// If the probe's own script never ran (page broke before it could attach),
// the title stays whatever it originally was, which isn't valid JSON — let
// that throw uncaught rather than swallowing it.
const r = JSON.parse(title);
console.log(r);

let bad = false;
if (r.jsError)     { console.error(`uncaught JS error during sweep: ${r.jsError}`); bad = true; }
if (r.runs < 300)  { console.error(`only ${r.runs} combinations ran`); bad = true; }
if (r.noBoard)     { console.error(`${r.noBoard} combinations rendered no board`); bad = true; }
if (r.escaped)     { console.error(`${r.escaped} dots fell outside the zone`); bad = true; }
if (r.maxRows > 4) { console.error(`chord tags needed ${r.maxRows} rows`); bad = true; }
process.exit(bad ? 1 : 0);
```

- [ ] **Step 3: Run the sweep**

Run: `node tests/sweep.mjs`
Expected: prints something like `{ runs: 360, noBoard: 0, escaped: 0, maxRows: 3 }` and exits 0.

If Chrome is somewhere else, pass `CHROME=/path/to/chrome node tests/sweep.mjs`.

- [ ] **Step 4: Run the unit tests once more**

Run: `node --test`
Expected: PASS, 30 tests.

- [ ] **Step 5: Final browser pass**

Open `index.html` and confirm:

1. The two documentation additions read correctly and describe what the page does.
2. On a narrow window (under 760px) the board still fits without the page scrolling sideways.
3. The 12-bar blues preset shows a shape carrying two badges, since it returns to I.

- [ ] **Step 6: Commit**

```bash
git add index.html tests/sweep.mjs
git commit -m "$(cat <<'EOF'
docs: describe the progression section, and add a render sweep

Explains the third diagram and the practice loop it exists for. The sweep
drives every key, zone and preset through a headless browser and checks
that a board renders, no dot escapes the zone, and tags stay packed.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

## Self-Review

**Spec coverage.** Six frets and zone reuse → Tasks 3–4 use `REGIONS` with no new fret control. Progression presets and custom builder → Tasks 2 and 6. Mixed inversions with no filter → Task 3's `boxCandidates` takes no inversion argument. Route with its own string set → Task 4. Route/All-options split → Task 7. Scale layer → Tasks 5 and 7. Region-required prompt → Task 7. `renderBoard`'s four changes → Task 5. URL state → Task 8. Documentation → Task 9. Verification items 1–7 → Tasks 7, 8 and 9.

**Naming consistency.** `boxCandidates`, `moveCost`, `bestCycle`, `routeFor`, `progDegrees`, `progChordIds`, `packTagRows`, `buildBoxControls`, `renderBoxSection`, `hashParts`, `applyHash` are each defined once and used under the same name everywhere. State fields are `progPreset`, `prog`, `routeOnly`, `boxScale` throughout. DOM ids `boxNote`, `progChips`, `customRow`, `customChips`, `showChips`, `boxBoard` are created in Task 6 and read in Tasks 6 and 7.

**Known deviation from the skill's default.** Tasks 6, 7 and 9 have browser verification steps instead of unit tests, because they build and draw DOM. The logic they rest on is unit-tested in Tasks 2–5, and Task 9's sweep covers the drawing across 360 combinations. There is no way to unit-test SVG layout without adding a DOM dependency, which the no-dependency constraint forbids.
