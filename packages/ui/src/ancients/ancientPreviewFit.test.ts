import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The Ancients preview never clips a page (owner 2026-09-27: "the full text should show"). */
describe('Ancients preview sizes to the tallest page', () => {
  const tsx = readFileSync(join(__dirname, 'AncientPreview.tsx'), 'utf8');
  // The shell moved to `PagedPreview` (2026-12-03, shared with Rossler's faces); the Ancients card hands it every page.
  const shell = readFileSync(join(__dirname, 'PagedPreview.tsx'), 'utf8');
  const css = readFileSync(join(__dirname, 'ancients.css'), 'utf8');
  it('renders an invisible sizer of every Ancient page in the stage cell', () => {
    expect(shell).toContain('className="anc-pv-sizer" aria-hidden="true"');
    expect(shell).toContain('pages.map((p) => <div key={p.key} className="anc-pv-page">{p.node}</div>)');
    expect(tsx).toContain('(pickedId ? [pickedId] : ANCIENT_IDS).map((a) => ({');
  });
  it('the stage is a one-cell grid with no fixed height, and pages are not absolutely positioned', () => {
    expect(css).toContain('.anc-pv-stage { position: relative; display: grid; min-height: 420px; overflow: hidden; }');
    expect(css).not.toMatch(/\.anc-pv-stage \{[^}]*(?<![-\w])height: 420px/);
    expect(css).not.toMatch(/\.anc-pv-page \{ position: absolute; inset: 0; \}/);
  });
});
