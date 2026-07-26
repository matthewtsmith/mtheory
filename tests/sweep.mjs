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
window.addEventListener('error', e => { document.title = 'JSERROR: ' + e.message; });
setTimeout(() => {
  if (document.title.startsWith('JSERROR')) return;
  let runs = 0, noBoard = 0, escaped = 0, maxRows = 0;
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
      }
    }
  }
  document.title = JSON.stringify({ runs, noBoard, escaped, maxRows });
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
if (title.startsWith('JSERROR')) {
  console.error(title);
  process.exit(1);
}
const r = JSON.parse(title);
console.log(r);

let bad = false;
if (r.runs < 300)  { console.error(`only ${r.runs} combinations ran`); bad = true; }
if (r.noBoard)     { console.error(`${r.noBoard} combinations rendered no board`); bad = true; }
if (r.escaped)     { console.error(`${r.escaped} dots fell outside the zone`); bad = true; }
if (r.maxRows > 4) { console.error(`chord tags needed ${r.maxRows} rows`); bad = true; }
process.exit(bad ? 1 : 0);
