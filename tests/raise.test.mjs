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
