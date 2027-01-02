// @vitest-environment jsdom
/**
 * R-PERF-LOOP-STATIC-PAINT-01: an endless opacity / transform loop runs on a PLAIN element; the filter and the mask sit on a
 * still child. On the animated element itself the compositor draws them again every frame for as long as the loop runs
 * (docs/performance.md 3f).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { afterEach, describe, expect, it } from 'vitest';
import { mount, type Mounted } from './renderedText.mount';
import { TavernUpButton } from './TavernUpButton';

const root = postcss.parse(readFileSync(join(__dirname, 'styles.css'), 'utf8'));
/** Every property set on `sel` outside an at-rule, by any rule that lists exactly that selector. */
function props(sel: string): Map<string, string> {
  const out = new Map<string, string>();
  root.walkRules((r) => {
    if (r.parent?.type !== 'root' || !r.selectors.includes(sel)) return;
    r.walkDecls((d) => { out.set(d.prop, d.value); });
  });
  return out;
}
/** [what loops, its still child]. */
const LOOPS: [string, string][] = [
  ['.tvbwrap .tvb-pipglow', '.tvbwrap .tvb-pipglow-art'],
  ['.triparrows .ta', '.triparrows .ta::before'],
  ['.etbwrap .etb-readyglow', '.etbwrap .etb-readyglow-art'],
];

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

describe('R-PERF-LOOP-STATIC-PAINT-01: a loop never carries its own filter or mask', () => {
  it.each(LOOPS)('%s moves, %s holds the paint', (loop, still) => {
    const l = props(loop), s = props(still);
    // (the Ready gem's loop is on its lit state)
    expect([...l.keys(), ...props(loop.replace('.etbwrap ', '.etbwrap.readyon ')).keys()].some((p) => p.startsWith('animation'))).toBe(true);
    for (const p of l.keys()) expect(p).not.toMatch(/filter|mask|blend-mode|clip-path/);
    expect(s.get('filter')).toContain('drop-shadow(');
    for (const p of s.keys()) expect(p).not.toMatch(/^(animation|transition|opacity|transform)/);
  });

  it('the teal arrows of a teammate\'s triple recolour the still triangle, not the moving arrow', () => {
    expect(props('.triparrows.mate .ta').size).toBe(0);
    expect(props('.triparrows.mate .ta::before').get('border-bottom-color')).toBe('#60e2f4');
  });

  it('each lit pip is a wrapper on its own clock with one still picture in it', () => {
    ui = mount(<TavernUpButton tier={3} maxTier={6} cost={5} disabled={false} onUpgrade={() => undefined} />);
    const glows = [...ui.container.querySelectorAll<HTMLElement>('.tvb-pipglow')];
    expect(glows).toHaveLength(3);
    for (const g of glows) {
      expect(g.tagName).toBe('SPAN');
      expect(g.style.animationDuration).not.toBe('');
      expect(g.querySelectorAll('img.tvb-pipglow-art')).toHaveLength(1);
    }
    expect(new Set(glows.map((g) => g.style.animationDuration)).size).toBe(3);
  });

  it('the End Combat gem\'s wisps turn on a plain wrapper; the gradient and its mask sit still inside', () => {
    const l = props('.etbwrap .etb-wisp'), still = props('.etbwrap .etb-wisp > i');
    expect(l.get('animation')).toContain('infinite');
    for (const p of l.keys()) expect(p).not.toMatch(/filter|mask|background|blend-mode|clip-path/);
    expect(still.get('mask-image')).toContain('radial-gradient(');
    for (const p of still.keys()) expect(p).not.toMatch(/^(animation|transition)/);
  });
});
