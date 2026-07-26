/**
 * Pixel proof that the two sections above the progression board are untouched.
 *
 *   node tests/pixels.mjs             # against HEAD
 *   node tests/pixels.mjs 8fdab77     # against the branch tip before this work
 *
 * Screenshots index.html twice — once as of a git ref, once as it stands in the
 * worktree — with the progression section and the how-to panel hidden, so only
 * the master board and "The key across the neck" are in frame. Same machine,
 * same Chrome, same flags, same content means the PNG bytes match exactly, so
 * a plain hash comparison is enough; no image library, no dependency.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME
  || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const REF = process.argv[2] || 'HEAD';

/* nth-of-type rather than an id: the reference revision predates any id this
   work adds, and both sides must be hidden by the same selector. The
   progression section is the fourth <section> inside .wrap — controls, master
   board, key across the neck, progression — and the how-to panel follows it. */
const HIDE = `<style>
  .wrap > section:nth-of-type(4), details.how { display:none !important }
</style>`;

/* 1280 is the desktop layout; 720 is below the 760px breakpoint, so it also
   covers compact(). */
const WIDTHS = [1280, 720];

function shoot(html, tag) {
  const dir = mkdtempSync(join(tmpdir(), 'triad-px-'));
  const page = join(dir, 'index.html');
  writeFileSync(page, html + HIDE);
  return WIDTHS.map(w => {
    const png = join(dir, `${tag}-${w}.png`);
    execFileSync(CHROME, [
      '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--force-device-scale-factor=1', '--virtual-time-budget=8000',
      `--window-size=${w},2400`, `--screenshot=${png}`, `file://${page}`,
    ], { stdio: 'ignore' });
    return { w, png, sum: createHash('sha256').update(readFileSync(png)).digest('hex') };
  });
}

const refHtml = execFileSync('git', ['show', `${REF}:index.html`], { encoding: 'utf8', cwd: ROOT });
const before = shoot(refHtml, 'before');
const after = shoot(readFileSync(join(ROOT, 'index.html'), 'utf8'), 'after');

let bad = false;
before.forEach((b, i) => {
  const a = after[i];
  const same = a.sum === b.sum;
  console.log(`${b.w}px  ${same ? 'identical' : 'DIFFERENT'}`);
  console.log(`  ${REF}:    ${b.png}`);
  console.log(`  worktree: ${a.png}`);
  if (!same) bad = true;
});
process.exit(bad ? 1 : 0);
