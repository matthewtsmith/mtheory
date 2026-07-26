import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const NAMES = ['chordColor', 'DEG_COLOR', 'ringRadii', 'wedgePath', 'noteOwners', 'BORDERS'];
const app = (setup = "rebuildKey('C')") => load(NAMES, setup);

test('every degree has its own colour, whatever the key', () => {
  const c = app().chordColor;
  const inC = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(c);
  assert.equal(new Set(inC).size, 7, 'two degrees share a colour');
  assert.equal(inC[0], '#2E6FD9');
  assert.equal(inC[6], '#6B7280');
  // The palette is fixed to the degree, not the key: the I chord of G is the
  // same blue as the I chord of C, so the section reads the same in every key.
  const inG = load(NAMES, "rebuildKey('G')").chordColor;
  assert.deepEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(inG), inC);
});

test('an unrecognised chord id falls back to slate rather than undefined', () => {
  assert.equal(app().chordColor('nope'), '#6B7280');
});

test('borders count the dot, so rings are one fewer', () => {
  const { ringRadii, BORDERS } = app();
  assert.deepEqual([BORDERS.root, BORDERS['1st'], BORDERS['2nd']], [1, 2, 3]);
  assert.deepEqual(ringRadii(15, 'root'), []);
  assert.deepEqual(ringRadii(15, '1st'), [19]);
  assert.deepEqual(ringRadii(15, '2nd'), [19, 23]);
});

test('a lone owner gets no wedge — the caller draws a circle', () => {
  assert.equal(app().wedgePath(10, 10, 5, 0, 1), null);
});

test('the first wedge starts at twelve o clock and runs clockwise', () => {
  const d = app().wedgePath(100, 100, 10, 0, 2);
  // M centre, L straight up, A round to the right, Z
  assert.match(d, /^M100\.0,100\.0 L100\.0,90\.0 A10,10 0 0 1 100\.0,110\.0 Z$/);
});

test('three owners each take a third, in order', () => {
  const { wedgePath } = app();
  // Compare the emitted strings, not parsed numbers: the third wedge closes at
  // twelve o'clock, where cos() lands on a negative epsilon and Number('-0.0')
  // is -0, which strict deepEqual will not match against 0.
  const ends = [0, 1, 2].map(i =>
    wedgePath(0, 0, 10, i, 3).match(/A10,10 0 0 1 (\S+) Z/)[1]);
  assert.equal(ends[0], '8.7,5.0');     // 120° clockwise from the top
  assert.equal(ends[1], '-8.7,5.0');    // 240°
  assert.match(ends[2], /^-?0\.0,-10\.0$/);  // back to the top
});

test('noteOwners lists every shape claiming a position, in draw order', () => {
  const { noteOwners } = app();
  const mk = (uid, frets) => ({ uid, notes: frets.map((f, i) => ({ string: i, fret: f })) });
  const a = mk('a', [5, 5, 5]);
  const b = mk('b', [5, 7, 7]);
  const map = noteOwners([a, b]);
  assert.equal(map.size, 5, 'the shared 0-5 collapses to one entry');
  assert.deepEqual(map.get('0-5').owners.map(s => s.uid), ['a', 'b']);
  assert.deepEqual(map.get('1-5').owners.map(s => s.uid), ['a']);
  assert.deepEqual(noteOwners([b, a]).get('0-5').owners.map(s => s.uid), ['b', 'a']);
});
