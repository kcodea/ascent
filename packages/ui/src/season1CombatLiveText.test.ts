import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatResult } from '@game/core';
import { liveCardText, type LiveTextParams } from './instView';
import { computeFrame, withDeathTally } from './useCombatReplay';

/**
 * R-TEXT-DEATH-TALLY-COMBAT-01 (owner report 2026-12-21, Season 1 Grim: "Improves for every Grim killed this game.
 * 5 killed so far" never moved while Grims died in the fight). The kill tally is a run-wide `cardBuffs` key the sim's
 * `noteCardDeath` feeds at every death, but the gain only reached the run at settle, so the combat text read the
 * frozen pre-fight value. The replay now folds each death's step (`UnitFrame.cardBuffsLive`), and `Unit.tsx` adds it
 * to the side's frozen value (`withDeathTally`). Both sides, the same rule.
 */
const TALLY = 's6_grim:killed';
const base: LiveTextParams = {
  tier: 6, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};
const bm = (cardId: string, uid: string, attack: number, health: number): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [] });
// A wall that kills one small body a swing and never dies.
const wall: BoardMinion[] = [{ cardId: 'sandbag', attack: 1000, health: 400000 }];

type Stat = { attack: number; health: number };
function fight(team: BoardMinion[], side: 'player' | 'enemy', cardBuffs: Record<string, Stat>): CombatResult {
  const mine = combatSide({ tier: 6, tribes: ['beast'], cardBuffs });
  return side === 'player'
    ? simulate(team, wall, makeRng(5), CARD_INDEX, mine, combatSide({ tier: 1 }))
    : simulate(wall, team, makeRng(5), CARD_INDEX, combatSide({ tier: 1 }), mine);
}

/** The combat text of every standing `cardId` body on `side`, at each event index, the way `Unit.tsx` builds it. */
function textsOverFight(r: CombatResult, side: 'player' | 'enemy', cardId: string, frozen: Record<string, Stat>) {
  const names = new Map<string, string>();
  const out: { i: number; uid: string; text: string }[] = [];
  for (let i = 0; i <= r.events.length; i++) {
    for (const u of computeFrame(r.initial, r.events, i, i, names)[side]) {
      if (u.cardId !== cardId || u.ghost) continue;
      const t = liveCardText(cardId, { ...base, cardBuffs: withDeathTally(frozen, u.cardBuffsLive) }).text;
      out.push({ i, uid: u.uid, text: t });
    }
  }
  return out;
}

const killedSoFar = (t: string): number | null => {
  const m = /\{\{(\d+) killed so far\}\}/.exec(t);
  return m ? Number(m[1]) : null;
};

describe('R-TEXT-DEATH-TALLY-COMBAT-01: Season 1 Grim counts kills live in combat', () => {
  const frozen = { [TALLY]: { attack: 15, health: 15 } }; // 5 Grims killed before this fight: +18/+18
  const team = [bm('s6_grim', 'G1', 1, 1), bm('s6_grim', 'G2', 1, 1), bm('s6_grim', 'G3', 1, 1), bm('s6_grim', 'G4', 1, 1)];

  for (const side of ['player', 'enemy'] as const) {
    it(`${side}: a standing Grim's grant and count rise on each Grim death`, () => {
      const r = fight(team, side, frozen);
      const deaths = r.events.filter((e) => e.type === 'death' && e.side === side).length;
      expect(deaths, 'Grims die in this fight').toBeGreaterThanOrEqual(2);
      const texts = textsOverFight(r, side, 's6_grim', frozen);
      expect(texts[0]!.text).toContain('{{+18/+18}}');
      expect(killedSoFar(texts[0]!.text)).toBe(5);
      // Each later frame: the count = 5 + the Grims that have died before it, and the grant follows.
      const grimUids = new Set(r.initial[side].map((m) => m.uid));
      let seen = 0;
      const counts = new Set<number>();
      for (const { i, text } of texts) {
        seen = r.events.slice(0, i).filter((e) => e.type === 'death' && e.side === side && grimUids.has(e.target)).length;
        expect(killedSoFar(text), `frame ${i}`).toBe(5 + seen);
        expect(text).toContain(`{{+${3 + 3 * (5 + seen)}/+${3 + 3 * (5 + seen)}}}`);
        counts.add(5 + seen);
      }
      expect(counts.size, 'the printed count moved mid-fight').toBeGreaterThan(1);
    });
  }

  it('the replay ends on the tally settle carries home (no jump at settle)', () => {
    const r = fight(team, 'player', frozen);
    const names = new Map<string, string>();
    const end = computeFrame(r.initial, r.events, r.events.length, r.events.length, names);
    // Every Grim may be dead by the end: read the fold off any body that reads the tally, or off the death count.
    const carried = r.playerCardBuffs?.find((b) => b.cardId === TALLY);
    const grimDeaths = r.events.filter((e) => e.type === 'death' && e.side === 'player').length;
    expect(carried).toEqual({ cardId: TALLY, attack: 3 * grimDeaths, health: 3 * grimDeaths });
    const standing = end.player.find((u) => u.cardId === 's6_grim');
    if (standing) expect(standing.cardBuffsLive?.[TALLY]).toEqual({ attack: carried!.attack, health: carried!.health });
  });

  it('a body that does not read a death tally carries no live tally (no memo churn)', () => {
    const r = fight([...team, bm('sandbag', 'S', 0, 400000)], 'player', frozen);
    const names = new Map<string, string>();
    const end = computeFrame(r.initial, r.events, r.events.length, r.events.length, names);
    const bag = end.player.find((u) => u.cardId === 'sandbag');
    expect(bag).toBeDefined();
    expect(bag!.cardBuffsLive).toBeUndefined();
  });
});

describe('R-TEXT-DEATH-TALLY-COMBAT-01: Spear Warden (same channel) counts its deaths live in combat', () => {
  for (const side of ['player', 'enemy'] as const) {
    it(`${side}: the "N so far" count moves on each Spear Warden death`, () => {
      const frozen = { knit: { attack: 4, health: 2 } }; // one died before this fight
      const r = fight([bm('knit', 'K1', 1, 1), bm('knit', 'K2', 1, 1), bm('knit', 'K3', 1, 1)], side, frozen);
      const uids = new Set(r.initial[side].map((m) => m.uid));
      const counts = new Set<number>();
      for (const { i, text } of textsOverFight(r, side, 'knit', frozen)) {
        const died = 1 + r.events.slice(0, i).filter((e) => e.type === 'death' && e.side === side && uids.has(e.target)).length;
        expect(text, `frame ${i}`).toContain(`{{${died}}} so far`);
        expect(text).toContain(`{{+${4 * died}/+${2 * died}}}`);
        counts.add(died);
      }
      expect(counts.size, 'the printed count moved mid-fight').toBeGreaterThan(1);
    });
  }
});

describe('R-TEXT-S1-FORK-RUNE-01: the Season 1 Kennelmaster prints Good Boy like the shipped one', () => {
  // The engine pays the fork +N/+N under Rune of the Good Boy (`buffOnSummon`, both phases), but the text rewrite was
  // keyed to the base id, so the fork printed "+N Attack" on every surface (Shop and combat read the same chain).
  it('the grant reads +N/+N with the rune, at its live value', () => {
    const flags = { runeFlags: { goodBoy: true } } as Partial<LiveTextParams>;
    expect(liveCardText('s6_kennel', { ...base, ...flags }).text).toContain('{{+2/+2}}');
    expect(liveCardText('s6_kennel', { ...base, ...flags, summonBonus: 2 }).text).toContain('{{+6/+6}}');
    expect(liveCardText('s6_kennel', { ...base, ...flags, golden: true, summonBonus: 1 }).goldenText).toContain('{{+8/+8}}');
  });
  it('no rune: the grant stays Attack only', () => {
    expect(liveCardText('s6_kennel', { ...base, summonBonus: 1 }).text).toContain('{{+4 Attack}}');
  });
});

describe('withDeathTally', () => {
  it('adds the live gains to the frozen value, per key', () => {
    expect(withDeathTally({ a: { attack: 1, health: 2 }, b: { attack: 5, health: 5 } }, { a: { attack: 3, health: 3 }, c: { attack: 1, health: 0 } }))
      .toEqual({ a: { attack: 4, health: 5 }, b: { attack: 5, health: 5 }, c: { attack: 1, health: 0 } });
  });
  it('returns the frozen value itself when nothing was gained', () => {
    const frozen = { a: { attack: 1, health: 2 } };
    expect(withDeathTally(frozen, undefined)).toBe(frozen);
  });
});

describe('R-S6-MORT-01: Mort prints the Skeletons his Echo summons right now', () => {
  it('the Shop, the hand and a Discover print the count and the deaths to go (Gilded: doubled)', () => {
    const cardBuffs = { 's6_u_mort:died': { attack: 7, health: 0 } };
    const t = liveCardText('s6_u_mort', { ...base, cardBuffs }).text;
    expect(t).toContain('{{5 Skeletons}}');
    expect(t).toContain('{{1 to go}}');
    const g = liveCardText('s6_u_mort', { ...base, golden: true, cardBuffs });
    expect(g.goldenText ?? g.text).toContain('{{10 Skeletons}}');
  });
  for (const side of ['player', 'enemy'] as const) {
    it(`${side}: 2 until the second Mort death, then 3`, () => {
      const team: BoardMinion[] = [{ cardId: 's6_u_mort', attack: 0, health: 1, keywords: ['T', 'R'] }, { cardId: 's6_u_mort', attack: 0, health: 900000, keywords: [] }];
      const r = fight(team, side, {});
      const first = r.initial[side][0]!.uid, bench = r.initial[side][1]!.uid;
      const second = r.events.map((e, i) => (e.type === 'death' && e.target === first ? i : -1)).filter((i) => i >= 0)[1]!;
      expect(second).toBeGreaterThan(0);
      const texts = textsOverFight(r, side, 's6_u_mort', {}).filter((t) => t.uid === bench);
      const at = (i: number): string => texts.find((t) => t.i === i)!.text;
      expect(at(second)).toContain('**2 Skeletons**');
      expect(at(second)).toContain('{{1 to go}}');
      expect(at(second + 1)).toContain('{{3 Skeletons}}');
    });
  }
});
