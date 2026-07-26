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
