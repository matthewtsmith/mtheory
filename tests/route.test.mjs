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
