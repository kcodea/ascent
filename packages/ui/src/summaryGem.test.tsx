// @vitest-environment jsdom
/**
 * THE SUMMARY GEM (R-SUMMARY-GEM-01, owner 2026-12-02: "i want it to glow yellow just like the skip glow and become the
 * button for the Summary. then we remove the summary button and make it a tooltip just like the end combat ... and it
 * only glows yellow after the combat ends"):
 *  - during the replay the gem is inert board art: disabled, no glow, no label;
 *  - once the fight is over it glows (the Skip diamond's yellow recipe), shows the "Summary" label and a press opens it;
 *  - the old Summary pill is gone from the combat HUD.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mount, type Mounted } from './renderedText.mount';
import { SummaryGem } from './SummaryGem';
import { sfx } from './sfx';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
const rule = (sel: string): string => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  if (!m) throw new Error(`no rule for ${sel}`);
  return m[1]!;
};

describe('the Summary gem', () => {
  it('is inert while the fight plays', () => {
    const onSummary = vi.fn();
    ui = mount(<SummaryGem ready={false} onSummary={onSummary} />);
    const btn = ui.container.querySelector<HTMLButtonElement>('button.sumgem')!;
    expect(btn.disabled).toBe(true);
    expect(btn.classList.contains('ready')).toBe(false);
    expect(btn.querySelector('.sumgem-aura')).toBeNull(); // no aura (and no running loops) during the fight
    act(() => { btn.click(); });
    expect(onSummary).not.toHaveBeenCalled();
  });

  it('once the fight is over it is ready, labelled Summary, and a press opens it', () => {
    const onSummary = vi.fn();
    const pulse = vi.spyOn(sfx, 'pulse').mockImplementation(() => undefined);
    ui = mount(<SummaryGem ready onSummary={onSummary} />);
    const btn = ui.container.querySelector<HTMLButtonElement>('button.sumgem.ready')!;
    expect(btn.disabled).toBe(false);
    expect(btn.querySelector('.sumgem-tip')?.textContent).toBe('Summary');
    expect(btn.getAttribute('aria-label')).toBe('Combat summary');
    // the Tier 6 medallion aura in yellow: the glow, its additive boost and the rising motes (owner: "yellow motes floating out")
    const aura = btn.querySelector('.sumgem-aura.tieraura')!;
    expect(aura.querySelector('.ta-glow')).not.toBeNull();
    expect(aura.querySelectorAll('.ta-mote').length).toBeGreaterThan(10);
    expect(btn.hasAttribute('title')).toBe(false);
    act(() => { btn.click(); });
    expect(onSummary).toHaveBeenCalledTimes(1);
    expect(pulse).toHaveBeenCalledTimes(1); // the End Combat gem's sound
    pulse.mockRestore();
  });

  it('glows with the Skip recipe only when ready, on opacity alone', () => {
    const skip = rule('.etbwrap .etb-skipglow');
    const glow = rule('.sumgem .sumgem-glow');
    const filterOf = (body: string): string => /filter:\s*([^;]+);/.exec(body)![1]!.replace(/\s+/g, ' ');
    expect(filterOf(glow)).toBe(filterOf(skip));
    expect(glow).toMatch(/opacity:\s*0;/);
    expect(rule('.sumgem.ready .sumgem-glow')).toMatch(/opacity:\s*1;/);
    expect(glow).not.toMatch(/animation/); // no loop: a static filter, the opacity fades once
    expect(rule('.sumgem.ready .sumgem-tip')).toMatch(/opacity:\s*1;/);
    expect(rule('.sumgem .sumgem-tip')).toMatch(/opacity:\s*0;/);
    expect(rule('.sumgem .sumgem-tip')).toMatch(/bottom:\s*calc\(100%/); // the label stands ABOVE the gem
    expect(rule('.sumgem .sumgem-aura')).toMatch(/--ta-body:\s*rgb\(255 196 40\)/); // yellow
  });

  // The card medallions' glow went static (R-TIER-AURA-01, 2026-12-16); the gem keeps the moving one.
  it('its motes stream with no gap, out to both sides and up from the top, and stop for reduced motion', () => {
    ui = mount(<SummaryGem ready onSummary={() => undefined} />);
    const motes = [...ui.container.querySelectorAll<HTMLElement>('.ta-mote')];
    const v = (el: HTMLElement, p: string): number => parseFloat(el.style.getPropertyValue(p));
    const phases = motes.map((el) => {
      expect(v(el, '--d')).toBeLessThanOrEqual(0);
      return ((-v(el, '--d') / v(el, '--t')) % 1 + 1) % 1;
    }).sort((a, b) => a - b);
    expect(Math.max(...phases.map((p, i) => (i + 1 < phases.length ? phases[i + 1]! : phases[0]! + 1) - p))).toBeLessThan(0.25);
    const sides = motes.filter((el) => !el.classList.contains('up')).map((el) => v(el, '--s'));
    expect(sides.filter((s) => s < 0)).toHaveLength(6);
    expect(sides.filter((s) => s > 0)).toHaveLength(6);
    expect(motes.filter((el) => el.classList.contains('up'))).toHaveLength(6);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.sumgem-aura [^}]*animation:\s*none/);
    for (const [, name, body] of css.matchAll(/@keyframes (tieraura-[\w-]+) \{([\s\S]*?\})\s*\}/g)) {
      for (const p of body!.matchAll(/([\w-]+)\s*:/g)) expect(['transform', 'opacity'], name).toContain(p[1]);
    }
  });

  it('the Summary pill is gone, and Recruit mounts the gem with the combat board', () => {
    expect(css).not.toMatch(/\.combatsummary\b/);
    const recruit = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');
    expect(recruit).not.toContain('combatsummary');
    expect(recruit).toContain('{inCombat && combatBgShown && <SummaryGem ready={combatGateOpen} onSummary={onSummary} />}');
  });
});
