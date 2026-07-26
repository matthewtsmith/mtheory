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
