// @vitest-environment jsdom
/**
 * GROWTH'S AND WAKING RIFT'S CAST EFFECTS, PRESENTATION HALF (owner 2026-09-24): *"i added a growth effect for
 * whenever growth is cast, by any means. player,rune,minion etc and any phase. recruit, combat, end of turn
 * whatever it may be."* and, the same day, *"i added a waking rift effect"*.
 *
 * ONE mechanism, one map entry per spell: the spell's card-level `spellCast` row in bindings.json (`growth` ->
 * `growth-effect`, `sparkplug` (Waking Rift, id kept from Spark Plug) -> `waking-rift-fx`), read by
 * `spellCastFxFor` and played from every phase's path. Each case drives the REAL path with the real signal shape:
 * the player's `spellCast` moment through the shop cue runner, the sim's `castFx` records for rune / minion /
 * End-of-Turn casts, the `spellResolved` consequence presenter, and a REAL `simulate()` log compiled into moments
 * and run through the combat score, with `playDef` mocked at the contract. The engine halves are pinned
 * separately: packages/sim/src/growthCastFx.test.ts (shop records) and
 * packages/core/src/combat/growthCastTag.test.ts (combat `sc` + `spellId` tagging).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type CombatEvent } from '@game/core';
import { canPlayDefs, playDef } from './playDef';
import { castFxTravels, clearWaitingCastFx, playCombatSpellCastFx, playRecordedCastFx, playSpellCastFx, releaseCastFx, waitingCastFx, sideCameraFromRows } from './spellCastFx';
import { castFxReplacesTendril, spellCastFxFor } from '../choreo/bindings';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import { runRecruitMomentCues } from '../choreo/recruitCues';
import { spellCastMoment } from '../choreo/recruitMoments';
import { compileMoments } from '../choreo/compile';
import { runMomentCues } from '../choreo/score';
import { spellCastsIn } from '../choreo/channels/castPreview';
import { presentConsequence } from '../choreographer/consequencePresenters';
// RE-PIN 2026-10-10: Fatecarver's Growth branch was retired (owner balance batch), so this Growth-on-ally-attack
// fixture is Taragosa, the other live `onAllyAttackCastGrowth` caster (+3/+4 Growth instead of +1/+1).

vi.mock('./playDef', () => ({ playDef: vi.fn(() => () => {}), canPlayDefs: vi.fn(() => true) }));
vi.mock('./combatAnchors', () => ({ anchorsForUnits: vi.fn(() => null) }));
const mockPlayDef = vi.mocked(playDef);

const readRecruit = (): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../Recruit.tsx'), 'utf8');
const plays = (def: string): unknown[][] => mockPlayDef.mock.calls.filter((c) => c[0] === def);
const camera = (): { x: number; y: number } => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
/** [spell name, spell id, the owner's def]. */
const SPELLS = [['Growth', 'growth', 'growth-effect'], ['Waking Rift', 'sparkplug', 'waking-rift-fx']] as const;

/** Compile a REAL combat log into moments and run every moment through the combat score (every other channel's
 *  callback a no-op). Returns the number of `sc` + `spellId` casts in the log, for the caller to compare. */
function runScore(events: CombatEvent[], player: readonly { uid: string; cardId: string }[]): number {
  const noop = (): void => {};
  const ctx = new Proxy({ events, fuseGivers: new Set<string>(), combatSpeed: 1, slotRectOf: () => null, attackerUid: null, meleePair: null,
    cardIds: new Map(player.map((m) => [m.uid, m.cardId] as [string, string])) } as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : noop),
  });
  for (const m of compileMoments(events)) { runMomentCues(m, ctx as never); for (const id of ['growth', 'sparkplug']) if (waitingCastFx(id)) releaseCastFx(id); } // …and its buffs land
  vi.runAllTimers();
  return events.filter((e) => e.type === 'sc' && typeof e.spellId === 'string').length;
}

beforeEach(() => { mockPlayDef.mockClear(); vi.mocked(canPlayDefs).mockReturnValue(true); clearWaitingCastFx(); });
afterEach(() => { vi.useRealTimers(); });

describe('the per-spell cast binding', () => {
  it('each bound spell resolves its own card-level cast effect; the kind default and fan-out rows do not leak in', () => {
    expect(spellCastFxFor('growth')?.def).toBe('growth-effect');
    expect(spellCastFxFor('sparkplug')?.def).toBe('waking-rift-fx');
    expect(spellCastFxFor('staffofguel'), 'an unbound spell must NOT fall through to the spell-sparks default').toBeNull();
    expect(spellCastFxFor('sp_dragonflame'), 'a buffedOn row plays per buff on its own path').toBeNull();
    expect(spellCastFxFor('wo_mine'), 'an Ale volley row plays per buff on its own path').toBeNull();
  });

  it('plays once, on the camera (viewport centre): the defs are authored board-wide', () => {
    expect(playSpellCastFx('growth')).toBe(true);
    expect(plays('growth-effect')).toHaveLength(1);
    expect((plays('growth-effect')[0]![1] as { camera: unknown }).camera).toEqual(camera());
    expect(playSpellCastFx('staffofguel')).toBe(false);
  });

  it('the Shop watcher and the legacy End-of-Turn beat both route through `playRecordedCastFx`', () => {
    const src = readRecruit();
    expect(src).toMatch(/playRecordedCastFx\(giftsOf\(run\.castFx \?\? \[\], .*\), 'recruit'\)/);
    expect(src).toContain('playRecordedCastFx(bfx.casts)');
  });
});

describe.each(SPELLS)('%s plays its own effect in every phase, from every source', (_name, id, def) => {
  it('PLAYER, from hand (the shop `spellCast` moment through the recruit cue runner)', () => {
    runRecruitMomentCues(spellCastMoment(id, { x: 120, y: 340 }), { cardIdOf: () => null, measure: () => null });
    expect(plays(def)).toHaveLength(1);
  });

  it('RUNE and MINION, in the Shop (the sim `castFx` records, recruit phase)', () => {
    const played = playRecordedCastFx([
      { spellId: id, phase: 'recruit' }, // Rune of the Gilded Ledger
      { spellId: id, phase: 'recruit' }, // a Mage-Pup's Shout / a shop Rally
      { spellId: id, phase: 'endOfTurn' }, // left to the End-of-Turn beat, never double-played here
    ], 'recruit');
    expect(played).toBe(2);
    expect(plays(def)).toHaveLength(2);
  });

  it('END OF TURN: the legacy per-beat `EotStepFx.casts` and the authoritative `spellResolved` presenter', () => {
    expect(playRecordedCastFx([{ spellId: id, phase: 'endOfTurn' }, { spellId: id, phase: 'endOfTurn' }])).toBe(2);
    // The authoritative path: the presenter hands the cast to the context's `spellCast`...
    const spellCast = vi.fn();
    presentConsequence({
      consequence: { type: 'spellResolved', cardId: id },
      beat: { source: { kind: 'rune', id: 'rune_recurrence' } },
      ctx: { spellCast },
    } as never);
    expect(spellCast).toHaveBeenCalledWith(id, { kind: 'rune', id: 'rune_recurrence' });
    // ...and Recruit.tsx's context plays the spell's own effect there, for ANY source (a hero / quest beat too).
    const src = readRecruit();
    const at = src.indexOf('spellCast: (cardId, source) => {');
    expect(at).toBeGreaterThan(0);
    // (A rune's cast flourishes first and plays the effect through `playRuneSpellCastFx`: runeCastFlourish.test.ts.)
    expect(src.slice(at, at + 700)).toContain("if (source.kind === 'rune') playRuneSpellCastFx(cardId, source.id, {}, 0, gave);");
    expect(src.slice(at, at + 700)).toContain('else playSpellCastFx(cardId);');
    expect(plays(def)).toHaveLength(2);
  });

  it('COMBAT: Sporebat re-casting it plays one effect per cast, through the real score', () => {
    vi.useFakeTimers();
    const r = simulate([{ cardId: 'sporebat', attack: 2, health: 1 }, { cardId: 'pack', attack: 3, health: 200 }],
      [{ cardId: 'omen', attack: 5, health: 200 }], makeRng(3), CARD_INDEX,
      combatSide({ tier: 4, lastSpellCastId: id }), combatSide({ tier: 1 }));
    expect(runScore(r.events as CombatEvent[], r.initial.player)).toBe(1);
    expect(plays(def)).toHaveLength(1);
  });
});

describe('combat Growth from its dedicated casters (the arena castRepeat path)', () => {
  it.each([
    ['Fatecarver (on any ally attack)', { cardId: 'taragosa', attack: 4, health: 900 }],
    ['Hoardbreaker Drake (Rally)', { cardId: 'hoardbreaker', attack: 4, health: 900 }],
  ])('%s: one growth-effect per Growth cast, through the real score', (_n, caster) => {
    vi.useFakeTimers();
    const r = simulate([caster, { cardId: 'sandbag', attack: 1, health: 900 }], [{ cardId: 'sandbag', attack: 0, health: 90000 }],
      makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    const casts = runScore(r.events as CombatEvent[], r.initial.player);
    expect(casts).toBeGreaterThan(0);
    expect(plays('growth-effect')).toHaveLength(casts);
  });

  it('the channel plays per cast, not once per fight (unlike the cast preview)', () => {
    const casts = spellCastsIn({ start: 0, end: 3 }, [
      { type: 'sc', source: 'FC', text: 'Taragosa casts Growth', spellId: 'growth' },
      { type: 'sc', source: 'FC', text: 'Taragosa casts Growth', spellId: 'growth' },
      { type: 'sc', source: 'X', text: 'narration' },
    ] as CombatEvent[]);
    expect(playCombatSpellCastFx(casts)).toBe(2);
  });

  it('a cast effect that travels (Growth\'s seeds) waits for its buffs, then every waiting cast starts at once (R-GROWTH-SEEDS-01)', () => {
    expect(castFxTravels('growth')).toBe(true);
    expect(castFxTravels('sparkplug')).toBe(true);
    expect(castFxTravels('staffofguel')).toBe(false);
    const two = [{ source: 'FC', spellId: 'growth' }, { source: 'FC', spellId: 'growth' }];
    playCombatSpellCastFx(two);
    expect(plays('growth-effect'), 'announced at the start of the wind-up: nothing yet').toHaveLength(0);
    expect(releaseCastFx('growth')).toBe(2);
    expect(plays('growth-effect')).toHaveLength(2);
    expect(releaseCastFx('growth'), 'each cast starts once').toBe(0);
    // The log has the buffs first (an Avenge's cast): they start it from the caster, and the announcement that follows is
    // already shown.
    clearWaitingCastFx();
    expect(releaseCastFx('growth', 'FC')).toBe(1);
    expect(releaseCastFx('growth', 'FC'), 'another buff of the same cast').toBe(0);
    expect(plays('growth-effect')).toHaveLength(3);
    playCombatSpellCastFx(two.slice(0, 1));
    expect(waitingCastFx('growth')).toBe(0);
    expect(plays('growth-effect')).toHaveLength(3);
    // A seek or the end of the fight forgets a cast still waiting.
    clearWaitingCastFx();
    playCombatSpellCastFx(two);
    expect(waitingCastFx('growth')).toBe(2);
    clearWaitingCastFx();
    expect(waitingCastFx('growth')).toBe(0);
  });
});

/**
 * THE CAST EFFECT REPLACES THE CASTER'S TENDRIL (owner ruling 2026-09-24, verbatim): *"the growth and waking rift
 * effects should replace the tendril for a card that carried those effects, like fatecarver as an example."*
 * Every phase's buff path asks ONE predicate (`castFxReplacesTendril`) of the spell tag the sim put on the buff.
 */
describe('a bound spell cast by a card replaces the tendril; an unbound one keeps it', () => {
  it('the predicate: bound spells replace, unbound / untagged do not', () => {
    expect(castFxReplacesTendril('growth')).toBe(true);
    expect(castFxReplacesTendril('sparkplug')).toBe(true);
    expect(castFxReplacesTendril('spiritfire')).toBe(false);
    expect(castFxReplacesTendril('sp_dragonflame'), 'Dragonflame has its own buffedOn def path').toBe(false);
    expect(castFxReplacesTendril(undefined)).toBe(false);
  });

  it('COMBAT, Fatecarver: growth-effect plays per cast AND every buff it cast is claimed (no tendril)', () => {
    vi.useFakeTimers();
    const r = simulate([{ cardId: 'taragosa', attack: 4, health: 900 }, { cardId: 'sandbag', attack: 1, health: 900 }],
      [{ cardId: 'sandbag', attack: 0, health: 90000 }], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    const events = r.events as CombatEvent[];
    const fc = r.initial.player.find((m) => m.cardId === 'taragosa')!.uid;
    // The buff casts `fireBuffCasts` receives (both from the buff-wave cue and the attack wind-up).
    const casts = groupBuffCasts({ start: 0, end: events.length } as never, events).filter((c) => c.source === fc);
    expect(casts.length, 'Fatecarver buffed its allies').toBeGreaterThan(0);
    expect(casts.every((c) => castFxReplacesTendril(c.spellId)), 'every Fatecarver Growth buff drops its tendril').toBe(true);
    const played = runScore(events, r.initial.player);
    expect(plays('growth-effect')).toHaveLength(played);
  });

  it('COMBAT, an UNBOUND spell cast by a card (Sporebat re-casting Spirit Fire) keeps its tendril', () => {
    const r = simulate([{ cardId: 'sporebat', attack: 2, health: 1 }, { cardId: 'pack', attack: 3, health: 200 }],
      [{ cardId: 'omen', attack: 5, health: 200 }], makeRng(3), CARD_INDEX,
      combatSide({ tier: 4, lastSpellCastId: 'spiritfire' }), combatSide({ tier: 1 }));
    const events = r.events as CombatEvent[];
    const casts = groupBuffCasts({ start: 0, end: events.length } as never, events).filter((c) => c.spellId === 'spiritfire');
    expect(casts.length, 'Sporebat cast Spirit Fire on a friendly Beast').toBeGreaterThan(0);
    expect(casts.some((c) => castFxReplacesTendril(c.spellId))).toBe(false);
  });

  it('combat and the shop both ask the predicate before drawing the tendril', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const replay = readFileSync(join(here, '../useCombatReplay.ts'), 'utf8');
    const fire = replay.slice(replay.indexOf('const fireBuffCasts = useCallback('));
    expect(fire.indexOf('castFxReplacesTendril(c.spellId)')).toBeGreaterThan(0);
    expect(fire.indexOf('castFxReplacesTendril(c.spellId)')).toBeLessThan(fire.indexOf('fireBuffFx('));
    const recruit = readRecruit();
    const replayFx = recruit.slice(recruit.indexOf('const replayBuffFxEvents = useCallback('));
    expect(replayFx.indexOf('castFxReplacesTendril(ev.spellId)')).toBeGreaterThan(0);
    expect(replayFx.indexOf('castFxReplacesTendril(ev.spellId)')).toBeLessThan(replayFx.indexOf('fireBuffFx('));
    expect(recruit).toContain('spellHasCastFx: castFxReplacesTendril');
  });

  it('END OF TURN (authoritative beats): a bound spell\'s tagged stat gain draws no tendril; an unbound one does', () => {
    const statGain = vi.fn();
    const ctx = { statGain, spellHasCastFx: castFxReplacesTendril, selfBuff: vi.fn(), heroPowerGain: vi.fn(), questTendril: vi.fn() };
    const beat = { source: { kind: 'minion', id: 'b2_magepup', uid: 'p' } };
    const gain = (spellId?: string) => ({ type: 'statsChanged', target: { zone: 'board', uid: 'a', cardId: 'stray', side: 'player' },
      attack: 1, health: 1, permanent: true, channel: 'ordinary', ...(spellId ? { spellId } : {}) });
    presentConsequence({ consequence: gain('growth'), beat, ctx } as never);
    presentConsequence({ consequence: gain('sparkplug'), beat, ctx } as never);
    expect(statGain).not.toHaveBeenCalled();
    presentConsequence({ consequence: gain('spiritfire'), beat, ctx } as never);
    presentConsequence({ consequence: gain(), beat, ctx } as never);
    expect(statGain).toHaveBeenCalledTimes(2);
  });
});

/**
 * AN ENEMY'S GROWTH PLAYS ON THE ENEMY'S BOARD (owner bug 2026-09-27): *"fatecarver's growth animation plays on the
 * player's board when the fatecarver is an opponent."* `growth-effect` is authored on the `camera` anchor (viewport
 * centre, layers offset down onto the player's row), so an enemy cast must move the camera by the player-row ->
 * enemy-row distance. Oracle: R-PRESENT-23.
 */
describe('an ENEMY caster\'s board-wide cast effect plays on the enemy\'s board', () => {
  const PLAYER_ROW = { left: 100, top: 600, width: 800, height: 200 }; // centre y 700
  const ENEMY_ROW = { left: 100, top: 150, width: 800, height: 200 };  // centre y 250
  let rows: HTMLElement[] = [];
  const mountRows = (): void => {
    for (const [zone, rect] of [['warband', PLAYER_ROW], ['tavern', ENEMY_ROW]] as const) {
      const z = document.createElement('div');
      z.setAttribute('data-zone', zone);
      const row = document.createElement('div');
      row.className = 'row';
      row.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect;
      z.appendChild(row);
      document.body.appendChild(z);
      rows.push(z);
    }
  };
  beforeEach(() => { mountRows(); });
  afterEach(() => { for (const r of rows) r.remove(); rows = []; });

  function scoreWithSides(events: CombatEvent[], sides: Map<string, 'player' | 'enemy'>): void {
    const noop = (): void => {};
    const ctx = new Proxy({ events, fuseGivers: new Set<string>(), combatSpeed: 1, slotRectOf: () => null, attackerUid: null, meleePair: null,
      cardIds: new Map<string, string>(), sideOf: (uid: string) => sides.get(uid) ?? null } as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : noop),
    });
    for (const m of compileMoments(events)) { runMomentCues(m, ctx as never); for (const id of ['growth', 'sparkplug']) if (waitingCastFx(id)) releaseCastFx(id); }
    vi.runAllTimers();
  }
  const fight = (fatecarverSide: 'player' | 'enemy') => {
    const carver = [{ cardId: 'taragosa', attack: 4, health: 900 }, { cardId: 'sandbag', attack: 1, health: 900 }];
    const wall = [{ cardId: 'sandbag', attack: 0, health: 90000 }];
    const r = fatecarverSide === 'player'
      ? simulate(carver, wall, makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }))
      : simulate(wall, carver, makeRng(3), CARD_INDEX, combatSide({ tier: 1 }), combatSide({ tier: 6 }));
    const sides = new Map<string, 'player' | 'enemy'>();
    for (const u of r.initial.player) sides.set(u.uid, 'player');
    for (const u of r.initial.enemy) sides.set(u.uid, 'enemy');
    return { events: r.events as CombatEvent[], sides, fc: [...r.initial.player, ...r.initial.enemy].find((m) => m.cardId === 'taragosa')!.uid };
  };

  it('the pure rule: the enemy camera is the centre moved by the row distance; the player camera is untouched', () => {
    const c = { x: 500, y: 400 };
    expect(sideCameraFromRows(c, 'enemy', PLAYER_ROW, ENEMY_ROW)).toEqual({ x: 500, y: -50 });
    expect(sideCameraFromRows(c, 'player', PLAYER_ROW, ENEMY_ROW)).toEqual(c);
    expect(sideCameraFromRows(c, 'enemy', null, ENEMY_ROW), 'a missing row keeps the camera').toEqual(c);
  });

  it('an ENEMY Fatecarver\'s Growth: every growth-effect play targets the ENEMY board', () => {
    vi.useFakeTimers();
    const { events, sides, fc } = fight('enemy');
    expect(sides.get(fc)).toBe('enemy');
    scoreWithSides(events, sides);
    const growth = plays('growth-effect');
    expect(growth.length, 'the enemy Fatecarver cast Growth in combat').toBeGreaterThan(0);
    const enemyCamera = { x: camera().x, y: camera().y + (250 - 700) };
    for (const call of growth) expect((call[1] as { camera: unknown }).camera).toEqual(enemyCamera);
  });

  it('a PLAYER Fatecarver\'s Growth keeps the authored camera (viewport centre)', () => {
    vi.useFakeTimers();
    const { events, sides } = fight('player');
    scoreWithSides(events, sides);
    const growth = plays('growth-effect');
    expect(growth.length).toBeGreaterThan(0);
    for (const call of growth) expect((call[1] as { camera: unknown }).camera).toEqual(camera());
  });

  it('with no uid -> side lookup, the caster\'s row decides (an enemy body in the tavern zone)', () => {
    const body = document.createElement('div');
    body.setAttribute('data-uid', 'e-fc');
    rows[1]!.firstElementChild!.appendChild(body);
    expect(playCombatSpellCastFx([{ source: 'e-fc', spellId: 'growth' }])).toBe(1);
    releaseCastFx('growth');
    expect((plays('growth-effect')[0]![1] as { camera: unknown }).camera).toEqual({ x: camera().x, y: camera().y - 450 });
  });
});
