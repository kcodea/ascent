/**
 * R-HS-NAME-ONE-ROW-01 (owner 2026-11-17): the picked hero's name is one row in the ceremony, however long it is.
 * "Keshi the Protector" used to break onto a second line inside the name plate.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Every rule body whose selector targets the ceremony's name, across the sheets that style it. */
const nameRules = ['./heroCeremony.css', './heroSelectPh.css', '../touchUi.css', '../phoneLayout.css']
  .flatMap((f) => [...read(f).matchAll(/([^{}]*\.hsc-name\b[^{}]*)\{([^}]*)\}/g)].map((m) => ({ file: f, body: m[2]! })));

describe('R-HS-NAME-ONE-ROW-01: the ceremony name never wraps', () => {
  it('the name is set to one centred row', () => {
    const base = nameRules.find((r) => r.file === './heroCeremony.css')!;
    expect(base.body).toMatch(/white-space:\s*nowrap/);
    expect(base.body).toMatch(/text-align:\s*center/);
  });
  it('no other sheet lets it wrap again', () => {
    for (const r of nameRules) expect(r.body, r.file).not.toMatch(/white-space:(?!\s*nowrap)|text-wrap/);
  });
});
