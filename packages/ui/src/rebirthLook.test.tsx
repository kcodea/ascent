// @vitest-environment jsdom
/**
 * REBIRTH (R-REBIRTH-FX-01).
 *  · IDLE: every card with Rebirth (`RB`) carries `.rebirthcard` and the ember at its foot (`.rebirthlive`, or the
 *    moving picture `.kwfx-rebirth`, pinned in kwfx/kwfx.test.ts); nothing else does.
 *  · Its death and return are `rebirthReturn/` (R-REBIRTH-FX-01), tested there; here, the beat they play on.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { Card, type CardView } from './Card';
import { mount } from './renderedText.mount';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { animFor, deathConsequenceLead, rebirthSettleLead, REBIRTH_FORM_MS } from './useCombatReplay';
import { holdMs } from './choreo/clock';
import { compileMoments, type Moment } from './choreo/compile';
import { replayBeats, replayOrder } from './choreo/replayOrder';

afterEach(() => { document.body.innerHTML = ''; });

const view = (keywords: CardView['keywords']): CardView => ({
  name: 'Exgalloper', cardId: 'dw_exgalloper', tribe: 'beast', attack: 6, health: 6, keywords, text: '**Rebirth.**', tier: 5,
});

describe('Rebirth idle look (Held ember)', () => {
  it.each([[['RB'], false], [['RB', 'T'], true]] as const)('a card with %s holds the ember, on the shield when it has Taunt', (kw, shield) => {
    const m = mount(<Card card={view([...kw])} uid="u1" />);
    const card = m.container.querySelector('.card')!;
    expect(card.classList.contains('rebirthcard')).toBe(true); // its death and return look for this
    const ember = card.querySelector('.archbox > .rebirthlive');
    expect(ember, 'in the archbox, not inside the clipped art').not.toBeNull();
    expect(ember!.classList.contains('shield')).toBe(shield);
    expect(ember!.childElementCount, 'one picture, nothing animating in it').toBe(0);
    m.unmount();
  });

  it('no Rebirth, no ember: Rise keeps its own look', () => {
    const m = mount(<Card card={view(['R'])} uid="u2" />);
    expect(m.container.querySelector('.rebirthlive, .kwfx-rebirth')).toBeNull();
    expect(m.container.querySelector('.card')!.classList.contains('rebirthcard')).toBe(false);
    expect(m.container.querySelector('.archbox > .riselive')).not.toBeNull();
    m.unmount();
  });

  it('the glow fades out before the name on a card with its text showing, and only there (R-REBIRTH-FX-01)', () => {
    const rules = readFileSync(join(__dirname, 'styles.css'), 'utf8').split('\n').filter((l) => /rebirthlive|kwfx-rebirth/.test(l) && /mask/.test(l));
    expect(rules).toHaveLength(1);
    const [, solid, clear] = /^\.card\.compact\.showtext :is\(\.rebirthlive, \.kwfx-rebirth\).* mask-image: linear-gradient\(#000 ([\d.]+)%, transparent ([\d.]+)%\)/.exec(rules[0]!)!.map(Number);
    // The picture is 2.4493 card widths tall round 0.4747; the name's letters start 1.305 card widths down.
    expect((clear! / 100 - 0.5) * 2.4493 + 0.4747).toBeLessThanOrEqual(1.305);
    expect(clear! - solid!, 'a soft fade, never a line').toBeGreaterThanOrEqual(8);
  });

  it('the old blue fire is gone: no crown, no veil, no blue glow on the frame', () => {
    const css = readFileSync(join(__dirname, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/rebirth-crown|rebirth-veil|--rb-|\.rebirthcard/);
  });
});

describe('Rebirth trigger', () => {
  it('a rebirth tags the unit `rebirthing` on top of the shared re-entry; a Rise does not', () => {
    const rb = { type: 'reborn', target: 'a', hp: 5, attack: 5, keywords: [], rebirth: true } as CombatEvent;
    const rise = { type: 'reborn', target: 'b', hp: 1, attack: 1, keywords: [] } as CombatEvent;
    expect(animFor(rb)).toEqual({ a: 'reborn rebirthing' });
    expect(animFor(rise)).toEqual({ b: 'reborn' });
  });

  it('a stripped keyword keeps the flinch; a hit is the plain `struck` (its tumble is the clatter, R-HIT-CLATTER-01)', () => {
    expect(animFor({ type: 'keywordLost', target: 'a', keyword: 'T' } as CombatEvent)).toEqual({ a: 'struck stripped' });
    expect(animFor({ type: 'dmg', target: 'a', amount: 3, remainingHp: 1 } as CombatEvent)).toEqual({ a: 'struck' });
  });
});

describe('Rebirth combat beat (Rise beat style: the body is back before the next beat)', () => {
  // A real Rise-style fight fragment: attack → the Rebirth body dies (rise-flagged) → it returns → the next swing.
  const events = [
    { type: 'attack', attacker: 'e1', defender: 'p1', step: 1 },
    { type: 'dmg', target: 'p1', amount: 9, hp: 0, step: 1 },
    { type: 'death', target: 'p1', side: 'player', rise: true, step: 2 },
    { type: 'reborn', target: 'p1', hp: 5, attack: 5, keywords: [], rebirth: true, step: 3 },
    { type: 'attack', attacker: 'p1', defender: 'e1', step: 4 },
  ] as unknown as CombatEvent[];
  const moments = compileMoments(events);
  const rebornIdx = moments.findIndex((m) => m.primary.type === 'reborn');
  const reborn = moments[rebornIdx]!;
  const next = moments[rebornIdx + 1]!;

  it('the rebirth is its own beat, and the next beat is a separate one after it', () => {
    expect(reborn.kind).toBe('reborn');
    expect(next.primary.type).toBe('attack');
    expect(moments.indexOf(reborn)).toBeGreaterThan(moments.findIndex((m) => events.slice(m.start, m.end).some((e) => e.type === 'death')));
  });

  it.each([1, 2])('at %sx speed the rebirth beat holds past the full re-form before the next beat starts', (spd) => {
    const hold = holdMs(next, reborn, spd) + rebirthSettleLead(reborn, events) / spd;
    expect(hold).toBeGreaterThan(REBIRTH_FORM_MS / spd);
  });

  it('a Rise return adds no Rebirth hold (Rise keeps its own pacing)', () => {
    const rise = events.map((e) => (e.type === 'reborn' ? { ...e, rebirth: undefined } : e)) as CombatEvent[];
    const m = compileMoments(rise).find((x) => x.primary.type === 'reborn') as Moment;
    expect(rebirthSettleLead(m, rise)).toBe(0);
  });
});

describe('Rebirth 1v1 regression (owner 2026-09-26: "the attack truncated and happened instantly")', () => {
  // The REAL shape of the reported fight: the killer is a Target Dummy, so its onDamaged `buff` beat sits BETWEEN the
  // Rebirth body's death and its return. The return used to look only at the beat right before it, found no death,
  // skipped its read-lead, and the body popped back and swung almost at once.
  const build = (extra: number): CombatEvent[] => ([
    { type: 'attack', attacker: 'e1', defender: 'p1', step: 1 },
    { type: 'dmg', target: 'p1', amount: 5, hp: 0, step: 1 },
    { type: 'dmg', target: 'e1', amount: 2, hp: 58, step: 1 },
    { type: 'buff', target: 'e1', attack: 1, health: 0, step: 1 },
    { type: 'death', target: 'p1', side: 'player', rise: true, step: 2 },
    { type: 'reborn', target: 'p1', hp: 3, attack: 2, keywords: [], rebirth: true, step: 4 },
    { type: 'attack', attacker: 'p1', defender: extra ? 'e2' : 'e1', step: 6 },
  ] as unknown as CombatEvent[]);

  it.each([[0, '1v1'], [3, 'a larger board']])('%s extra units (%s): the return waits its full read-lead, then the attack gets its normal hold', (extra) => {
    // The replay's REAL pipeline (`replayBeats` = compileMoments(replayOrder(...))), not a bare compile.
    const events = replayOrder(build(extra));
    const beats = replayBeats(build(extra));
    const ri = beats.findIndex((m) => m.primary.type === 'reborn');
    const reborn = beats[ri]!;
    const shown = beats[ri - 1]!;
    expect(shown.kind, 'a beat sits between the death and the return').not.toBe('riseDeath');
    const recent = beats.slice(Math.max(0, ri - 3), ri - 1);
    const lead = deathConsequenceLead(shown, reborn, events, new Map(), null, recent);
    expect(lead, 'the return still holds for the death to read').toBeGreaterThanOrEqual(800);
    // Without the look-back (the old behaviour) there was no lead at all.
    expect(deathConsequenceLead(shown, reborn, events, new Map(), null, [])).toBe(0);
    // The next ATTACK: the rebirth beat holds past the full re-form, and never shorter than an ordinary pre-attack hold.
    const attack = beats[ri + 1]!;
    expect(attack.kind).toBe('attackExchange');
    const hold = holdMs(attack, reborn, 1) + rebirthSettleLead(reborn, events);
    expect(hold).toBeGreaterThan(REBIRTH_FORM_MS);
    expect(hold).toBeGreaterThanOrEqual(holdMs(attack, shown, 1));
  });
});
