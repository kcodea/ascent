import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** R-PERF-OWN-VAR-01. A Refresh styled its seven new cards three times: once to place them, then again for each of these two. */
const here = dirname(fileURLToPath(import.meta.url));
const css = readdirSync(here).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(here, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');

/** The selectors of every rule (or the name of every keyframes block) that reads `var(name`. */
function readers(name: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(new RegExp(`var\\(${name}\\b`, 'g'))) {
    const open = css.lastIndexOf('{', m.index);
    const from = Math.max(css.lastIndexOf('}', open), css.lastIndexOf('{', open - 1), css.lastIndexOf(';', open)) + 1;
    out.push(css.slice(from, open).trim());
  }
  return out;
}

describe('a variable a script writes on a card for that card alone restyles one element (R-PERF-OWN-VAR-01)', () => {
  it.each(['--bz', '--deal-dx'])('%s does not inherit, so its write does not reach the card\'s insides', (name) => {
    expect(css).toMatch(new RegExp(`@property ${name} \\{ syntax: '\\*'; inherits: false; \\}`));
  });

  it('--bz is read by the card or unit it is written on, never by something inside it', () => {
    const r = readers('--bz');
    expect(r.length).toBeGreaterThan(0);
    for (const sel of r) expect(sel).toMatch(/(^|[\s>])\.(card|unit)[.[:][^\s>]*$/);
  });

  it('--deal-dx is read only by the deal\'s own first frame', () => {
    const r = readers('--deal-dx');
    expect(r.length).toBeGreaterThan(0);
    for (const sel of r) expect(sel).toBe('0%');
    // and the two keyframes that hold it run on the dealt card itself
    for (const m of css.matchAll(/([^{}]*)\{[^{}]*\bsddrop(?:-glass)?\b[^{}]*\}/g)) {
      if (m[1]!.includes('@keyframes')) continue;
      for (const sel of m[1]!.split(/,(?![^(]*\))/)) expect(sel.trim()).toMatch(/\.card\.deal(?::[^\s>]*(?:\([^)]*\))?)*$/);
    }
  });
});
