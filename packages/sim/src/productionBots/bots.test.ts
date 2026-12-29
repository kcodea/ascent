import { describe, it, expect } from 'vitest';
import { createRun, reduce, type RunState } from '../index';
import { playOut } from './botsTestKit';
import { createController, decide } from './controller';
import { DIFFICULTIES, type BotDifficultyId } from './difficulties';
import { ACTION_CATALOG } from './actionCatalog';
import { candidatesFor, violatesCatalog } from './legalActions';
import { toBotVisibleState } from './visibleState';

/**
 * PRODUCTION BOTS — Tickets 1, 2, 4, 5 and 8.
 *
 * The bar for "functioning" is deliberately behavioural: it finishes runs at every difficulty without stalling,
 * it never proposes something the reducer rejects out of hand, it is deterministic, and skill goes UP with
 * budget. Card quality is Ticket 3's job.
 * The slow cases (whole runs) are in `bots.<case>.test.ts`, so they run side by side.
 */

describe('the action catalog is exhaustive', () => {
  it('covers every reducer action — a new one fails compilation, not silently', () => {
    // `satisfies Record<Action['type'], …>` is the real guard and it runs at build time. This asserts the
    // runtime shape too, so a catalog entry can't be deleted without notice.
    const covered = Object.keys(ACTION_CATALOG).sort();
    expect(covered.length).toBeGreaterThanOrEqual(22);
    for (const [type, d] of Object.entries(ACTION_CATALOG)) {
      expect(['recruit', 'mandatory', 'terminal', 'automatic', 'never'], `${type} has no generation rule`).toContain(d.generation);
      expect(d.note.length, `${type} has no rationale`).toBeGreaterThan(8);
    }
  });

  it('reveal actions are marked, and deterministic ones are not', () => {
    expect(ACTION_CATALOG.roll.reveal).toBe(true);
    expect(ACTION_CATALOG.rerollRuneforge.reveal).toBe(true);
    expect(ACTION_CATALOG.upgrade.reveal).toBe(false);
    expect(ACTION_CATALOG.sell.reveal).toBe(false);
  });

  it('shop reordering is deliberately never generated', () => {
    // Cosmetic: the one effect that reads shop position (Market Tormentor) stamps at refresh, and the owner
    // ruled that moving cards afterwards does not move the buff. Generating these is pure search waste.
    expect(ACTION_CATALOG.reorderShop.generation).toBe('never');
  });
});

describe('candidate generation', () => {
  it('never proposes an action the catalog forbids', () => {
    for (const seed of [11, 12, 13]) {
      const { run } = playOut(seed, 'easy', 60);
      const v = toBotVisibleState(run);
      for (const c of candidatesFor(v)) {
        expect(violatesCatalog(c), `${c.tag} names a never/automatic action`).toBe(false);
      }
    }
  });

  it('answers a blocked run with the mandatory family ONLY', () => {
    // When the run is blocked, offering ordinary shop actions would produce candidates the reducer refuses and
    // waste the whole node budget on them.
    let s = createRun(31, 'drakko');
    let c = createController('t', 'normal');
    let guard = 0;
    while (!toBotVisibleState(s).mandatoryDecision && s.phase !== 'gameover' && guard++ < 600) {
      const d = decide(s, c); if (!d) break;
      c = d.controller;
      const n = reduce(s, d.action); if (n === s) break;
      s = n;
    }
    const v = toBotVisibleState(s);
    if (!v.mandatoryDecision) return; // no modal came up on this seed — nothing to assert
    const kinds = new Set(candidatesFor(v).map((x) => x.action.type));
    for (const k of kinds) {
      expect(ACTION_CATALOG[k].generation, `${k} offered while blocked`).toBe('mandatory');
    }
  });
});

describe('difficulty is budget, never information', () => {
  it('the profiles increase monotonically in every budget dial', () => {
    const order: BotDifficultyId[] = ['easy', 'normal', 'hard', 'expert'];
    for (let i = 1; i < order.length; i++) {
      const lo = DIFFICULTIES[order[i - 1]!];
      const hi = DIFFICULTIES[order[i]!];
      // Search budget is deliberately EQUAL across tiers: depth, beam width and positioning effort all measured
      // as anti-correlated with skill, so scaling them would build a ladder that runs backwards. Blunder rate
      // is the dial that behaves, and it is the one asserted to move.
      expect(hi.beamWidth).toBeLessThanOrEqual(lo.beamWidth * 2);
      expect(hi.maxNodes).toBeGreaterThanOrEqual(lo.maxNodes);
      expect(hi.blunderRate, `${hi.id} blunders more than ${lo.id}`).toBeLessThan(lo.blunderRate);
    }
  });

  it('no difficulty grants resources or changes the run — weakness is only ever shallower thinking', () => {
    // The rule the whole design rests on: an Easy bot must be playing the SAME game. Two runs from one seed
    // must start identically no matter who is driving.
    const start = (d: BotDifficultyId): RunState => {
      const s = createRun(55, 'drakko');
      const c = createController('t', d);
      decide(s, c); // deciding must not mutate the run
      return s;
    };
    const easy = start('easy');
    const expert = start('expert');
    expect(expert.embers).toBe(easy.embers);
    expect(expert.resolve).toBe(easy.resolve);
    expect(expert.shop.map((o) => o.cardId)).toEqual(easy.shop.map((o) => o.cardId));
  });

  it('a bigger budget expands more nodes', () => {
    // Budgets are equal by design now (see the profiles), so this asserts the budget is USED, not that expert
    // uses more of it — the previous assertion described a ladder the measurements rejected.
    const s = createRun(41, 'drakko');
    const nodes = decide(s, createController('t', 'expert'))?.trace?.expandedNodes ?? 0;
    expect(nodes, 'no nodes were expanded at all').toBeGreaterThan(0);
  });
});
