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

test('generate() produces shapes that respect MAXSPAN', () => {
  const { SHAPES, MAXSPAN } = load(['SHAPES', 'MAXSPAN'], "rebuildKey('C')");
  assert.ok(SHAPES.length > 0);
  for (const sh of SHAPES) {
    assert.ok(sh.hi - sh.lo <= MAXSPAN, `${sh.uid} spans ${sh.hi - sh.lo}`);
  }
});
