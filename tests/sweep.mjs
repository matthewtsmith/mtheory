/**
 * Render verification. Unit tests cover the logic; this covers the drawing,
 * which needs a real layout engine.
 *
 *   node tests/sweep.mjs
 *   CHROME="/path/to/chrome" node tests/sweep.mjs
 *
 * Drives every key x zone x preset through the page, in both view modes, and
 * asserts that a board renders, no dot escapes the zone, no chord tag
 * overflows its box, and no chord is invisible at rest.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME
  || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const probe = `
<script>
// Record into a variable, not document.title: the loop's final line always
// overwrites the title with the run summary, which previously clobbered an
// error set mid-sweep. Keep only the first error — later ones are usually
// just fallout from the first.
let jsError = null;
window.addEventListener('error', e => { if (!jsError) jsError = e.message; });
setTimeout(() => {
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0, maxRowsAll = 0, overlap = 0, invisible = 0;
  // Checked once, not per-combination: this is wiring, not layout, and it only
  // needs one board with a chord list on it. Reproduces the exact mouse path
  // that used to leave a pinned row showing no pinned state — hover, then
  // click the same shape, which a real mouse always does.
  let pinChecked = false, pinMismatch = 0;
  const keys = [...document.querySelectorAll('#keyChips button')];
  for (const k of keys) {
    k.click();
    const zones = [...document.querySelectorAll('#regionChips button')].slice(1);
    for (const z of zones) {
      z.click();
      // Both view modes: Route draws one string set, All options draws every
      // voicing on all four, which is the crowded case chord colour exists for.
      for (let pi = 0; pi < 5; pi++) {
        for (let mi = 0; mi < 2; mi++) {
          // Re-query: every click re-renders, which rebuilds these chip rows.
          document.querySelectorAll('#progChips button')[pi].click();
          document.querySelectorAll('#showChips button')[mi].click();
          runs++;
          const svg = document.querySelector('#boxBoard svg');
          if (!svg) { noBoard++; continue; }
          const box = svg.getBoundingClientRect();
          for (const c of svg.querySelectorAll('g.dots circle, g.dots path')) {
            const r = c.getBoundingClientRect();
            if (r.left < box.left - 1 || r.right > box.right + 1) escaped++;
          }
          const ys = [...svg.querySelectorAll('g.top text')].map(t => +t.getAttribute('y'));
          if (ys.length) {
            const rows = Math.round((Math.max(...ys) - 18) / 17) + 1;
            if (mi === 0) maxRows = Math.max(maxRows, rows);
            else maxRowsAll = Math.max(maxRowsAll, rows);
          }

          // No chord may be invisible at rest: every shape that draws a blob
          // must also paint at least one dot in its own colour. Before wedges,
          // a chord whose notes were all shared vanished behind the last shape
          // drawn.
          const drawn = new Set([...svg.querySelectorAll('g.blobs g[data-uid]')]
            .map(e => e.getAttribute('data-uid')));
          const painted = new Set([...svg.querySelectorAll('g.dots [data-uid]')]
            .map(e => e.getAttribute('data-uid')));
          for (const uid of drawn) if (!painted.has(uid)) invisible++;

          // Chord tags share a row (same y) whenever packTagRows thinks they
          // clear each other; group by y and flag any pair whose measured
          // horizontal extents actually intersect. Box board only (brackets
          // are off there), so every g.top text is a chord tag, not a CAGED
          // form label.
          const byRow = new Map();
          for (const t of svg.querySelectorAll('g.top text')) {
            const y = t.getAttribute('y');
            if (!byRow.has(y)) byRow.set(y, []);
            byRow.get(y).push(t.getBBox());
          }
          let comboOverlap = false;
          for (const boxes of byRow.values()) {
            for (let i = 0; i < boxes.length && !comboOverlap; i++) {
              for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i], b = boxes[j];
                if (a.x < b.x + b.width && b.x < a.x + a.width) { comboOverlap = true; break; }
              }
            }
          }
          if (comboOverlap) overlap++;

          // Item 5: a pin must be visible where the user can see it, not just
          // correct in state. pointerover then click, in that order, is what a
          // mouse always does — a click is always preceded by a hover of the
          // same element.
          if (!pinChecked) {
            const rows = [...document.querySelectorAll('.crow')];
            if (rows.length) {
              pinChecked = true;
              const uid = rows[0].getAttribute('data-uid');
              // Each dispatch below re-renders the section, which throws away
              // and rebuilds every .crow node — so the row must be re-queried
              // before each dispatch, or the next event is fired at a detached
              // element and never bubbles to the delegated listener at all.
              const liveRow = () => document.querySelector('.crow[data-uid="' + uid + '"]');
              liveRow().dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
              liveRow().dispatchEvent(new MouseEvent('click', { bubbles: true }));
              const pressed = [...document.querySelectorAll('.crow[aria-pressed="true"]')];
              // Re-query the board too: the click's render replaced it, same as the rows.
              const raisedShape = document.querySelector('#boxBoard svg g.blobs > g.shape:last-child');
              if (pressed.length !== 1
                  || pressed[0].getAttribute('data-uid') !== uid
                  || !raisedShape
                  || raisedShape.getAttribute('data-uid') !== uid) {
                pinMismatch++;
              }
              // Unpin so the rest of the sweep sees the state it always has.
              liveRow().dispatchEvent(new MouseEvent('click', { bubbles: true }));
            }
          }
        }
      }
    }
  }
  document.title = JSON.stringify({ runs, noBoard, escaped, maxRows, maxRowsAll, overlap, invisible, pinMismatch, jsError });
}, 500);
</script>`;

const dir = mkdtempSync(join(tmpdir(), 'triad-sweep-'));
const page = join(dir, 'sweep.html');
writeFileSync(page, readFileSync(join(ROOT, 'index.html'), 'utf8') + probe);

const out = execFileSync(CHROME, [
  '--headless', '--disable-gpu', '--no-sandbox',
  '--virtual-time-budget=30000', '--window-size=1280,900',
  '--dump-dom', `file://${page}`,
], { encoding: 'utf8', maxBuffer: 1 << 28 });

const title = (out.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
// If the probe's own script never ran (page broke before it could attach),
// the title stays whatever it originally was, which isn't valid JSON — let
// that throw uncaught rather than swallowing it.
const r = JSON.parse(title);
console.log(r);

let bad = false;
if (r.jsError)        { console.error(`uncaught JS error during sweep: ${r.jsError}`); bad = true; }
if (r.runs < 700)     { console.error(`only ${r.runs} combinations ran`); bad = true; }
if (r.noBoard)        { console.error(`${r.noBoard} combinations rendered no board`); bad = true; }
if (r.escaped)        { console.error(`${r.escaped} dots fell outside the zone`); bad = true; }
if (r.maxRows > 4)    { console.error(`chord tags needed ${r.maxRows} rows in Route`); bad = true; }
if (r.maxRowsAll > 8) { console.error(`chord tags needed ${r.maxRowsAll} rows in All options`); bad = true; }
if (r.overlap)        { console.error(`${r.overlap} combinations had overlapping chord tags`); bad = true; }
if (r.invisible)      { console.error(`${r.invisible} shapes drew no dot of their own`); bad = true; }
if (r.pinMismatch)    { console.error(`${r.pinMismatch} pin renders did not show the pressed state`); bad = true; }
process.exit(bad ? 1 : 0);
