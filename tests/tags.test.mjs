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
