import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// A script's "am I run directly?" check must hold on Windows too. `file://${argv[1]}` (F:\… vs file:///F:/…)
// and `new URL(import.meta.url).pathname` (/F:/…) never match there, so the script exits 0 having done nothing.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DIRS = ['scripts', 'packages/cli/bin', 'packages/mcp/bin', 'packages/dsh/scripts'];
const BROKEN = [/file:\/\/\$\{process\.argv\[1\]\}/, /new URL\(import\.meta\.url\)\.pathname/];

const scripts = () => DIRS.flatMap((d) => {
  let names: string[] = [];
  try { names = readdirSync(join(ROOT, d)); } catch { return []; }
  return names.filter((n) => /\.(mjs|js)$/.test(n)).map((n) => join(d, n));
});

describe('script entry guards', () => {
  it('no script compares argv[1] to its own URL in a way that fails on Windows', () => {
    const files = scripts();
    expect(files.length).toBeGreaterThan(5);
    const bad = files.filter((f) => BROKEN.some((re) => re.test(readFileSync(join(ROOT, f), 'utf8'))));
    expect(bad).toEqual([]);
  });

  it('pathToFileURL matches import.meta.url for a Windows-style path, the bare template does not', () => {
    // Shown with a path of this platform: on Windows the second form is the one that broke.
    const file = fileURLToPath(import.meta.url);
    expect(pathToFileURL(file).href).toBe(import.meta.url);
    if (process.platform === 'win32') expect(`file://${file}`).not.toBe(import.meta.url);
  });
});
