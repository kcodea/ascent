// @vitest-environment jsdom
/**
 * R-SKIP-DIAMOND-01 (owner ask 2026-10-22): Skip lives on the End Turn diamond. While the combat replay can be
 * skipped the diamond glows yellow, its hover pill reads "Skip Combat", and a click runs Skip (not End Turn or End
 * Combat). The old Skip pill is gone, and the light fades in on opacity (never a paint loop).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type Mounted } from './renderedText.mount';
import { EndTurnButton } from './EndTurnButton';
import { GEM_LOOKS } from './gemFeel/gemDraw';
import { sunkLook } from './gemFeel/gemSpring';

// jsdom has no 2D canvas; the diamond's lightning canvas just needs a context that does nothing.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

const btn = (): HTMLButtonElement => ui!.container.querySelector('button.etbwrap')!;

describe('R-SKIP-DIAMOND-01: the diamond is the Skip button during the replay', () => {
  it('glows (the .skip state), reads "Skip Combat" and skips on click', () => {
    const onSkip = vi.fn(), onEndTurn = vi.fn(), onEndCombat = vi.fn();
    ui = mount(<EndTurnButton onEndTurn={onEndTurn} onEndCombat={onEndCombat} onSkip={onSkip} skipReady pressed disabled={false} urgent={false} />);
    expect(btn().classList.contains('skip')).toBe(true);
    expect(btn().disabled).toBe(false);
    expect(btn().getAttribute('aria-label')).toBe('Skip combat');
    expect(btn().querySelector('.etb-tip')!.textContent).toBe('Skip Combat');
    expect(btn().querySelector('.etb-gem')!.getAttribute('data-look')).toBe('fast');
    expect(btn().querySelectorAll('.etb-arrows > img'), 'the two arrows run across it').toHaveLength(2);
    act(() => { btn().click(); });
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onEndTurn).not.toHaveBeenCalled();
    expect(onEndCombat).not.toHaveBeenCalled();
  });

  it('once the replay is done it is End Combat again, with no glow', () => {
    const onSkip = vi.fn(), onEndCombat = vi.fn();
    ui = mount(<EndTurnButton onEndTurn={vi.fn()} onEndCombat={onEndCombat} onSkip={onSkip} combatReady pressed disabled={false} urgent={false} />);
    expect(btn().classList.contains('skip')).toBe(false);
    expect(btn().querySelector('.etb-tip')!.textContent).toBe('End combat and go back to shop');
    act(() => { btn().click(); });
    expect(onEndCombat).toHaveBeenCalledTimes(1);
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('a Skip click fires the owner skip-sparks at the gem on the wall clock, and the def ships', () => {
    const src = readFileSync(join(__dirname, 'EndTurnButton.tsx'), 'utf8');
    expect(src).toContain("playDef('skip-sparks', { source: at, target: at }, { realTime: true });");
    const def = JSON.parse(readFileSync(join(__dirname, 'fx', 'defs', 'skip-sparks.json'), 'utf8')) as { id: string };
    expect(def.id).toBe('skip-sparks');
    // realTime divides the Skip's FX clock rate back out, so the sparks are not raced by the Skip they start.
    expect(readFileSync(join(__dirname, 'fx', 'playDef.ts'), 'utf8')).toContain('opts.realTime ? scaledMs / pixiFx.getTimeScale() : scaledMs');
  });

  it('Recruit drives it from the replay and no longer renders the Skip pill', () => {
    const src = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');
    expect(src).toContain('const skipReady = fighting && !replayDone && !replayTurboing;');
    expect(src).toContain('skipReady={inCombat && skipReady}');
    expect(src).toContain('onSkip={onSkip}');
    expect(src).not.toContain('combathud-skip');
  });

  it('the yellow light fades in on opacity, and what loops in it moves opacity and transform only', () => {
    const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
    expect(css).not.toContain('.combathud-skip');
    expect(css).toMatch(/\.gemlight \{[^}]*opacity: 0; transition: opacity/);
    expect(css).toMatch(/\.etbwrap\.skip \.gemlight\.fast, \.etbwrap\.live \.gemlight\.back, \.etbwrap\.readyon \.gemlight\.ready \{ opacity: 0\.9; \}/);
    for (const name of ['gembreathe', 'gemarrow']) {
      const at = css.indexOf(`@keyframes ${name} {`), body = css.slice(at, css.indexOf('\n@', at + 1) < 0 ? undefined : at + 420);
      expect(at).toBeGreaterThan(0);
      expect(body.slice(0, body.search(/\}\s*\}|\}\n\}/))).not.toMatch(/filter|box-shadow|background|clip-path/);
    }
  });
});

describe('R-GEM-STATES-01: yellow fast forwards, grey does nothing, blue goes back to the Shop', () => {
  const show = (p: Partial<Parameters<typeof EndTurnButton>[0]>): string[] => {
    ui?.unmount();
    ui = mount(<EndTurnButton onEndTurn={vi.fn()} onEndCombat={vi.fn()} onSkip={vi.fn()} pressed disabled={false} urgent={false} {...p} />);
    return ['skip', 'locked', 'live'].filter((c) => btn().classList.contains(c));
  };
  it('shows exactly one look at each point of a fight', () => {
    expect(show({ skipReady: true })).toEqual(['skip']);
    expect(btn().querySelector('.etb-livefx')).toBeNull();
    expect(show({ disabled: true }), 'Skip pressed, or the hero strike playing').toEqual(['locked']);
    expect(btn().querySelector('.etb-livefx')).toBeNull();
    expect(show({ combatReady: true })).toEqual(['live']);
    expect(btn().querySelectorAll('.etb-wisp')).toHaveLength(2);
    expect(btn().querySelectorAll('.etb-aura .ta-mote').length).toBeGreaterThan(0);
    expect(show({ combatReady: true, disabled: true }), 'Versus: End Combat already pressed').toEqual(['locked']);
  });
  it('the Shop gem wears none of them, and a Versus Ready gem stays green', () => {
    expect(show({ pressed: false })).toEqual([]);
    expect(show({ pressed: false, disabled: true }), 'an offer is open over the Shop').toEqual([]);
    expect(show({ readyOn: true, disabled: true })).toEqual([]);
  });
  it('the gem itself is a different picture in each look, and sinks only when a press does nothing', () => {
    const look = (p: Parameters<typeof show>[0]): string | null => { show(p); return btn().querySelector('.etb-gem')!.getAttribute('data-look'); };
    expect(look({ pressed: false })).toBe('shop');
    expect(look({ skipReady: true })).toBe('fast');
    expect(look({ disabled: true })).toBe('wait');
    expect(look({ combatReady: true })).toBe('back');
    expect(look({ combatReady: true, disabled: true })).toBe('wait');
    expect(look({ readyOn: true })).toBe('ready');
    expect((['shop', 'fast', 'wait', 'back', 'ready'] as const).filter(sunkLook)).toEqual(['wait']);
    expect(new Set(Object.values(GEM_LOOKS).map((l) => l.art)).size).toBe(Object.keys(GEM_LOOKS).length);
  });
  it('locked is still; live stops moving for reduced motion', () => {
    const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
    expect(css).toMatch(/\.etbwrap:is\(\.locked, \.skip\) \.etb-sheen \{ opacity: 0; \}/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.etbwrap \.etb-wisp, \.etbwrap \.etb-arrows > img, \.gemlight > i \{ animation: none/);
  });
});
