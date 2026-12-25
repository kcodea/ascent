import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toAscii } from './asciiBundlePlugin';

/** R-PERF-ASCII-BUNDLE-01 */
describe('asciiBundlePlugin', () => {
  it('escapes what the minifier leaves in patterns, and the pattern still matches the same text', () => {
    const out = toAscii('return /^this minion[\'’]s — (\\d)×$/.exec("this minion\\u2019s \\u2014 2\\u00d7")[1]');
    expect(/[^\x00-\x7f]/.test(out)).toBe(false);
    expect(new Function(out)()).toBe('2');
  });

  it('no raw template in the shipped source holds a special character (an escape there would change its text)', () => {
    const bad: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
        if (!/\.tsx?$/.test(e.name) || /\.test\.tsx?$/.test(e.name)) continue;
        if (/String\.raw`[^`]*[^\x00-\x7f][^`]*`/.test(readFileSync(p, 'utf8'))) bad.push(p);
      }
    };
    for (const pkg of ['core', 'content', 'sim', 'ui', 'progression', 'guides']) walk(join(__dirname, '../../packages', pkg, 'src'));
    walk(join(__dirname, 'src'));
    expect(bad).toEqual([]);
  });
});
