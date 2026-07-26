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
