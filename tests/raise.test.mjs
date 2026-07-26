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

const staleRaise = () => load(['staleRaise'], '').staleRaise;

test('staleRaise keeps a uid that is still on the board', () => {
  const all = [{ uid: 's1' }, { uid: 's2' }];
  assert.equal(staleRaise()('s2', all), 's2');
});

test('staleRaise drops a uid that is no longer drawn', () => {
  const all = [{ uid: 's1' }, { uid: 's2' }];
  assert.equal(staleRaise()('s9', all), null);
});

test('staleRaise passes null through unchanged', () => {
  assert.equal(staleRaise()(null, [{ uid: 's1' }]), null);
});

test('a key change drops the raise even when the new key happens to reuse the same uid string', () => {
  // uids are just a per-key counter (see generate()), so 's3' under one key
  // and 's3' under another name unrelated shapes. rebuildKey must not let a
  // pin from the old key silently attach itself to whatever now wears that
  // name in the new one.
  const { state, SHAPES } = load(['state', 'SHAPES'], `
    rebuildKey('C');
    state.raisePin = 's3';
    rebuildKey('G');
  `);
  // Prove this is the real hazard, not a case where 's3' simply does not
  // exist under G — it does, which is exactly why the naive guard missed it.
  assert.ok(SHAPES.some(s => s.uid === 's3'));
  assert.equal(state.raisePin, null);
});

const listApp = () => load(['chordListRows', 'SHAPES', 'CHORDS'], "rebuildKey('C')");
const shape = (uid, chord, inv, lo, set) => ({ uid, chord, inv, lo, set, notes: [] });

test('rows follow the progression, then the neck, then the string set', () => {
  const { chordListRows } = listApp();
  const rows = chordListRows(
    [shape('s3', 'd3', '2nd', 7, '234'),
     shape('s1', 'd0', 'root', 5, '123'),
     shape('s2', 'd4', '1st', 3, '123'),
     shape('s4', 'd0', '1st', 2, '456'),
     // Same chord and same fret as s4 — ties the first two comparators, so
     // only the string-set one can put s5 ahead of it.
     shape('s5', 'd0', '1st', 2, '123')],
    null,
    ['d0', 'd4', 'd3']
  );
  assert.deepEqual(rows.map(r => r.uid), ['s5', 's4', 's1', 's2', 's3']);
  assert.deepEqual(rows.map(r => r.inv), ['1st', '1st', 'Root', '1st', '2nd']);
  assert.deepEqual(rows.map(r => r.name), ['C', 'C', 'C', 'G', 'F']);
  assert.deepEqual(rows.map(r => r.roman), ['I', 'I', 'I', 'V', 'IV']);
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
