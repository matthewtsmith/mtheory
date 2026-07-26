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
