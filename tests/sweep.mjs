/**
 * Render verification. Unit tests cover the logic; this covers the drawing,
 * which needs a real layout engine.
 *
 *   node tests/sweep.mjs
 *   CHROME="/path/to/chrome" node tests/sweep.mjs
 *
 * Drives every key x zone x preset through the page and asserts that a board
 * renders, no dot escapes the zone, and no chord tag overflows its box.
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
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0, overlap = 0;
  const keys = [...document.querySelectorAll('#keyChips button')];
  for (const k of keys) {
    k.click();
    const zones = [...document.querySelectorAll('#regionChips button')].slice(1);
    for (const z of zones) {
      z.click();
      const presets = [...document.querySelectorAll('#progChips button')].slice(0, 5);
      for (const p of presets) {
        p.click(); runs++;
        const svg = document.querySelector('#boxBoard svg');
        if (!svg) { noBoard++; continue; }
        const box = svg.getBoundingClientRect();
        for (const c of svg.querySelectorAll('g.dots circle')) {
          const r = c.getBoundingClientRect();
          if (r.left < box.left - 1 || r.right > box.right + 1) escaped++;
        }
        const ys = [...svg.querySelectorAll('g.top text')].map(t => +t.getAttribute('y'));
        if (ys.length) maxRows = Math.max(maxRows, Math.round((Math.max(...ys) - 18) / 17) + 1);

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
      }
    }
  }
  document.title = JSON.stringify({ runs, noBoard, escaped, maxRows, overlap, jsError });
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
if (r.jsError)     { console.error(`uncaught JS error during sweep: ${r.jsError}`); bad = true; }
if (r.runs < 300)  { console.error(`only ${r.runs} combinations ran`); bad = true; }
if (r.noBoard)     { console.error(`${r.noBoard} combinations rendered no board`); bad = true; }
if (r.escaped)     { console.error(`${r.escaped} dots fell outside the zone`); bad = true; }
if (r.maxRows > 4) { console.error(`chord tags needed ${r.maxRows} rows`); bad = true; }
if (r.overlap)     { console.error(`${r.overlap} combinations had overlapping chord tags`); bad = true; }
process.exit(bad ? 1 : 0);
