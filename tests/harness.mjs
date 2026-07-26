import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function scriptSource() {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const open = html.indexOf('<script>');
  const close = html.lastIndexOf('</script>');
  if (open < 0 || close < 0) throw new Error('no <script> block in index.html');
  return html.slice(open + '<script>'.length, close);
}

/**
 * Evaluate index.html's script in a DOM-free context and hand back the
 * named top-level bindings. `setup` runs inside that same scope before the
 * bindings are captured, so `load(['SHAPES'], "rebuildKey('G')")` returns
 * SHAPES as rebuilt for G rather than its pre-rebuild value.
 */
export function load(names, setup = '') {
  const body = `${scriptSource()}\n${setup}\n;return {${names.join(',')}};`;
  return new Function(body)();
}
