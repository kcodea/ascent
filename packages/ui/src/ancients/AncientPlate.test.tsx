// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { ANCIENT_IDS, createRun, enableAncients, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { useGame } from '../store';
import { sameAncientRun } from './AncientMeter';
import { AncientPlate, liquidX, plateRule } from './AncientPlate';
import { PICK_FLASH, coreArt, lineArt, plateArt } from './plateArt';

/** THE ANCIENT PLATE (R-ANCIENT-PLATE-01, owner 2026-12-22: "I like the ancient plate the most. Build that"). */
let m: Mounted | null = null;
beforeEach(() => { useGame.setState({ wipeIdle: true, combatStaged: false } as never); });
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); document.body.querySelectorAll('.anc-pv').forEach((n) => n.remove()); });

const run = (over: Partial<NonNullable<RunState['ancients']>> = {}): RunState => {
  const r = enableAncients({ ...createRun(3, 'indy'), phase: 'recruit' } as RunState);
  return { ...r, ancients: { ...r.ancients!, points: 4, ...over } };
};
const q = (sel: string): HTMLElement | null => m!.container.querySelector<HTMLElement>(sel);
const state = (): string | undefined => q('.anc-plate')?.dataset.state;
// React's onPointerEnter derives from `pointerover` (jsdom has no PointerEvent class, so a MouseEvent carries it).
const fire = (el: Element, type: string, extra: object = {}): void => { act(() => { el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true }), extra)); }); };

describe('the count', () => {
  it('reads the run: the points over ITS cost, never a fixed 16', () => {
    m = mount(<AncientPlate run={run()} />);
    expect(q('.anc-plate-count')?.textContent).toBe('4/16');
    m.unmount();
    m = mount(<AncientPlate run={run({ points: 5, cost: 9 })} />);
    expect(q('.anc-plate-count')?.textContent).toBe('5/9');
  });
  it('is gone when the run has no Ancients', () => {
    m = mount(<AncientPlate run={{ ...run(), ancientsEnabled: false }} />);
    expect(q('.anc-plate')).toBeNull();
  });
  it('empty, partly full, one short, full', () => {
    for (const [points, want] of [[0, 'empty'], [4, 'some'], [15, 'near'], [16, 'full']] as const) {
      m = mount(<AncientPlate run={run({ points })} />);
      expect(state()).toBe(want);
      m.unmount();
    }
    m = null;
  });
  it('a gain waits for the curtain, then pours', () => {
    m = mount(<AncientPlate run={run()} />);
    act(() => { useGame.setState({ wipeIdle: false } as never); });
    m.render(<AncientPlate run={run({ points: 6 })} />);
    expect(q('.anc-plate-count')?.textContent).toBe('4/16');
    act(() => { useGame.setState({ wipeIdle: true } as never); });
    expect(q('.anc-plate-count')?.textContent).toBe('6/16');
    expect(q('.anc-lite')).not.toBeNull();
  });
  it('a teammate’s run shows their value at once, with no pour', () => {
    m = mount(<AncientPlate run={run()} />);
    m.render(<AncientPlate run={run({ points: 11 })} borrowed />);
    expect(q('.anc-plate-count')?.textContent).toBe('11/16');
    expect(q('.anc-lite')).toBeNull();
  });
});

describe('the pick (owner 2026-12-22: "it should just be gone, freeing up that ui space")', () => {
  it('a restored run with an Ancient has no plate at all', () => {
    m = mount(<AncientPlate run={run({ picked: 'war', pickSeq: 1 })} />);
    expect(q('.anc-plate')).toBeNull();
  });
  it('a live pick slides it away, full, then it is gone and stays gone', () => {
    vi.useFakeTimers();
    m = mount(<AncientPlate run={run({ points: 16 })} />);
    const after = run({ points: 16, picked: 'time', pickSeq: 1 });
    m.render(<AncientPlate run={after} />);
    act(() => { vi.advanceTimersByTime(20); });
    expect(q('.anc-plate')?.hasAttribute('data-leave')).toBe(true);
    expect(q('.anc-plate-count')?.textContent).toBe('16/16');
    act(() => { vi.advanceTimersByTime(400); });
    expect(q('.anc-plate')).toBeNull();
    m.render(<AncientPlate run={{ ...after, phase: 'combat' }} />);
    expect(q('.anc-plate')).toBeNull();
  });
  it('comes back with a new run', () => {
    m = mount(<AncientPlate run={run({ picked: 'war', pickSeq: 1 })} />);
    m.render(<AncientPlate run={run({ points: 0 })} />);
    expect(q('.anc-plate-count')?.textContent).toBe('0/16');
  });
  it('a teammate who has picked shows none; my own is still there afterwards', () => {
    m = mount(<AncientPlate run={run()} />);
    m.render(<AncientPlate run={run({ picked: 'war', pickSeq: 1 })} borrowed />);
    expect(q('.anc-plate')).toBeNull();
    m.render(<AncientPlate run={run()} />);
    expect(q('.anc-plate-count')?.textContent).toBe('4/16');
  });
});

describe('the panel', () => {
  const panel = (): HTMLElement | null => document.body.querySelector('.anc-pv');
  it('hover, focus and tap open it, with the exact count and the run’s own rule', () => {
    m = mount(<AncientPlate run={run()} />);
    const b = q('.anc-plate-btn')!;
    fire(b, 'pointerover');
    expect(panel()?.querySelector('.anc-pv-meter')?.textContent).toBe('4/16A Refresh gives 1. A fight gives 2.');
    m.unmount();
    m = mount(<AncientPlate run={run()} />);
    act(() => { q('.anc-plate-btn')!.focus(); });
    expect(panel()).not.toBeNull();
    m.unmount();
    m = mount(<AncientPlate run={run()} />);
    fire(q('.anc-plate-btn')!, 'pointerdown', { pointerType: 'touch' });
    fire(q('.anc-plate-btn')!, 'click');
    expect(panel()).not.toBeNull();
    fire(document.body, 'pointerdown', { pointerType: 'touch' });
    expect(panel()).toBeNull();
  });
  it('carries no native tooltip', () => {
    m = mount(<AncientPlate run={run()} />);
    expect(m.container.querySelector('[title]')).toBeNull();
    expect(q('.anc-plate-btn')?.getAttribute('aria-label')).toBe('Ancients: 4 of 16. A Refresh gives 1. A fight gives 2.');
  });
});

it('the rule line follows the run’s numbers', () => {
  expect(plateRule(1, 2)).toBe('A Refresh gives 1. A fight gives 2.');
  expect(plateRule(3, 0)).toBe('A Refresh gives 3.');
});

it('the liquid is out of sight when empty and covers the window when full', () => {
  const at = (f: number): number => 170.5 * (1 + parseFloat(liquidX(f)) / 100); // its front edge, in plate units
  expect(at(0)).toBeLessThan(3);
  expect(at(0.5)).toBeCloseTo(156.5 / 2 + 2.5, 1);
  expect(at(1)).toBeGreaterThan(156.5);
});

describe('it is cast into the board, and cheap', () => {
  const css = readFileSync(resolve(__dirname, 'ancientPlate.css'), 'utf8');
  it('the rim and the line under each name are pictures, never gradients (R-ANCIENT-FIRST-DRAW-01)', () => {
    m = mount(<AncientPlate run={run({ points: 15 })} />);
    expect(state()).toBe('near');
    expect(q('.anc-rim')?.style.backgroundImage).toContain(plateArt('rim'));
    for (const id of ANCIENT_IDS) expect(lineArt(id)?.backgroundImage, id).toContain(plateArt(`line-${id}`));
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain('gradient(');
    const offer = readFileSync(resolve(__dirname, 'ancients.css'), 'utf8');
    for (const [rule] of offer.matchAll(/\.thrones [^{]*\{[^}]*\}/g)) expect(rule).not.toContain('gradient(');
    for (const id of ANCIENT_IDS) expect(coreArt(id)?.backgroundImage, id).toContain(plateArt(`core-${id}`));
    expect(PICK_FLASH?.backgroundImage).toContain(plateArt('pick-flash'));
    for (const [rule] of offer.matchAll(/\.anc-(?:impact-flash|collapse-core) \{[^}]*\}/g)) expect(rule).not.toContain('gradient(');
    for (const [rule] of offer.matchAll(/\.anc-cardx-rulebar \{[^}]*\}/g)) expect(rule).not.toContain('gradient(');
  });
  it('reads the board art’s own geometry, formula for formula', () => {
    const board = readFileSync(resolve(__dirname, '../styles.css'), 'utf8');
    for (const v of ['--_board-w', '--_board-l', '--_board-hh', '--_board-tt']) {
      const line = css.match(new RegExp(`\\n\\s*${v}: ([^;]+);`))?.[1];
      expect(line, v).toBeTruthy();
      expect(board, v).toContain(`${v}: ${line};`);
    }
  });
  it('moves by transform and opacity only', () => {
    for (const k of css.matchAll(/@keyframes [^{]+\{((?:[^{}]*\{[^}]*\})+)/g)) {
      for (const d of k[1]!.matchAll(/([a-z-]+):/g)) expect(['opacity', 'transform']).toContain(d[1]);
    }
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/infinite|filter:|mask|cursor:/);
  });
  it('every picture it can ask for exists', () => {
    for (const n of ['back', 'front', 'liquid-gold', 'glow-gold']) expect(plateArt(n)).toBeTruthy();
  });
});

// R-PERF-LOBBY-STABLE-01: the reducer clones the run on every dispatch, so a memo on `{ run }` never held. The
// comparator keys on what the Ancient components read.
describe('sameAncientRun (the memo that holds across shop actions)', () => {
  it('a deep clone of the run is the same Ancient picture', () => {
    const a = run();
    expect(sameAncientRun({ run: a }, { run: structuredClone(a) })).toBe(true);
  });
  it('a point, an offer, a pick, the phase and the hero each re-render', () => {
    const a = run();
    const edits: Array<(r: RunState) => void> = [
      (r) => { r.ancients!.points += 1; },
      (r) => { r.ancients!.picked = 'x' as never; },
      (r) => { (r.ancients as unknown as { offerSeq: number }).offerSeq = 99; },
      (r) => { r.phase = 'combat'; },
      (r) => { r.heroId = 'fi'; },
      (r) => { r.ancientsEnabled = false as never; },
    ];
    for (const edit of edits) {
      const b = structuredClone(a);
      edit(b);
      expect(sameAncientRun({ run: a }, { run: b })).toBe(false);
    }
  });

  it('the hand\'s empty strip never covers the plate: only its cards take the pointer, and a drag keeps the strip live', () => {
    const css = readFileSync(resolve(__dirname, '../styles.css'), 'utf8');
    expect(css).toMatch(/^body:not\(\.dragging\) \.app \.zone\[data-zone='hand'\] \{ pointer-events: none; \}/m);
    expect(css).toMatch(/^:where\(\.row\.hand\) > \* \{ pointer-events: auto; \}/m);
  });
});
