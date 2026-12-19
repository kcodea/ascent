// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { createRun, getHero, heroPowerText, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { HeroPowerLine } from '../hero-select/HeroPowerLine';
import { StatusBar } from '../StatusBar';
import { useGame } from '../store';
import { RosslerPowerPreview, RosslerRuleText, rosslerTermsHtml } from './RosslerFaces';

vi.mock('../fx/playDef', () => ({ playDef: vi.fn(), canPlayDefs: () => true }));

/**
 * ROSSLER's FACES ON SCREEN (owner 2026-12-03): the three face words are underlined hover terms on every surface that
 * prints his power text (Hero Select included), each opening its face in a pop-up; in game his power's hover is the
 * Ancients-style paged card, three faces with three dots before the pick, and the standard hero tip after it (owner 2026-12-15).
 */
let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; document.querySelectorAll('#stage').forEach((n) => { n.innerHTML = ''; }); });

const over = (el: Element): void => { act(() => { el.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })); }); };
const pops = (): Element[] => [...document.querySelectorAll('.rs-facepop')];

describe('the face words are hover terms', () => {
  it('only the three bolded face words are marked', () => {
    const html = rosslerTermsHtml('<b>Handsome</b>, <b>Intelligent</b> or <b>Charming</b>. Charming. <b>Ward</b>');
    expect(html.match(/class="rs-term"/g)).toHaveLength(3);
    expect(html).toContain('data-rs-face="charming"');
    expect(html).toContain('. Charming. <b>Ward</b>');
  });

  it('on Hero Select (the power line), each term opens its own face with the right text', () => {
    m = mount(<HeroPowerLine power={getHero('rossler').power} stacked />);
    const terms = [...m.container.querySelectorAll('.rs-term')];
    expect(terms.map((t) => t.getAttribute('data-rs-face'))).toEqual(['handsome', 'intelligent', 'charming']);
    expect(terms.every((t) => t.getAttribute('title') === null && t.getAttribute('tabindex') === '0')).toBe(true);
    const want = { handsome: 'Avenge (3)', intelligent: 'first Shop spell', charming: 'Ward' } as const;
    for (const t of terms) {
      over(t);
      const face = t.getAttribute('data-rs-face') as keyof typeof want;
      const p = pops();
      expect(p).toHaveLength(1);
      expect(p[0]!.getAttribute('data-rs-pop')).toBe(face);
      expect(p[0]!.textContent).toContain(want[face]);
    }
  });

  it('in game the live text folds in (Intelligent names the spell it would copy)', () => {
    const run = { ...createRun(3, 'rossler'), wave: 2, firstShopSpellThisTurnId: undefined } as RunState;
    m = mount(<RosslerRuleText text={heroPowerText(run)} run={run} />);
    over(m.container.querySelector('[data-rs-face="intelligent"]')!);
    expect(pops()[0]!.textContent).toContain('None cast yet this turn.');
  });

  it('any other hero renders untouched', () => {
    m = mount(<HeroPowerLine power={getHero('warden').power} stacked />);
    expect(m.container.querySelectorAll('.rs-term')).toHaveLength(0);
  });
});

describe('the in-game paged card on his power', () => {
  function open(run: RunState): { dots: number; names: string[]; wheel: () => void; root: Element } {
    const ref = createRef<HTMLButtonElement>();
    m = mount(<><button ref={ref} type="button" className="heropowerbtn">power</button><RosslerPowerPreview run={run} summary={heroPowerText(run)} targetRef={ref} /></>);
    act(() => { ref.current!.dispatchEvent(new MouseEvent('pointerenter')); });
    const root = document.querySelector('.anc-pv.rs-pv')!;
    return {
      root,
      dots: root.querySelectorAll('.anc-pv-dot').length,
      names: [...root.querySelectorAll('.anc-pv-page:not(.ghost) .anc-cardx-name')].map((n) => n.textContent ?? ''),
      wheel: () => { act(() => { ref.current!.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })); }); },
    };
  }

  it('before the pick: one face at a time, three dots, the wheel pages through all three', () => {
    const run = { ...createRun(3, 'rossler'), phase: 'recruit', wave: 2 } as RunState;
    const o = open(run);
    expect(o.dots).toBe(3);
    const seen: string[] = [];
    const current = (): string => o.root.querySelector('.anc-pv-page[aria-live] .anc-cardx-name')!.textContent ?? '';
    seen.push(current());
    o.wheel(); seen.push(current());
    // the wheel has a short cool-down: step past it
    const now = performance.now;
    let t = now.call(performance) + 1000;
    performance.now = () => (t += 1000);
    o.wheel(); seen.push(current());
    o.wheel(); seen.push(current());
    performance.now = now;
    expect(seen.slice(0, 3)).toEqual(['Handsome', 'Intelligent', 'Charming']);
    expect(seen[3]).toBe('Handsome');
    expect(o.root.querySelector('.rs-pv-summary .rs-term')).not.toBeNull(); // the Choose One summary carries the terms too
  });

  it('after the pick: the standard hero tip, titled with the face, the rule printed once and no paged card (owner 2026-12-15)', () => {
    const run = { ...createRun(3, 'rossler'), phase: 'recruit', wave: 5, rosslerFace: 'intelligent', powerOffer: undefined } as RunState;
    const show = (r: RunState): HTMLElement => { act(() => { useGame.setState({ run: r }); }); m!.render(<StatusBar />); return m!.container.querySelector<HTMLElement>('.heropanel')!; };
    m = mount(<div />);
    const panel = show(run);
    expect(panel.querySelector('.herotip-head > b')!.textContent).toBe('Intelligent');
    const rule = panel.querySelector('.herotip-rule')!.textContent!;
    expect(rule).toMatch(/^End of Turn:/);
    act(() => { panel.querySelector('.heropowerbtn')!.dispatchEvent(new MouseEvent('pointerenter')); });
    expect(document.querySelector('.rs-pv'), 'no second card').toBeNull();
    // With an Ancient picked, the two-section tip drops the face name too.
    const withAncient = show({ ...run, ancientsEnabled: true, ancients: { ...run.ancients, picked: 'death' } } as RunState);
    expect(withAncient.querySelector('.hptip-anc-sec'), 'the Ancient section is really there').not.toBeNull();
    expect(withAncient.querySelector('.herotip-rule')!.textContent).not.toMatch(/^Intelligent/);
    // Before the pick: the paged card, and no plain tip beside it.
    const before = show({ ...run, wave: 2, rosslerFace: undefined } as RunState);
    expect(before.querySelector('.hphead > .herotip')).toBeNull();
  });
});
