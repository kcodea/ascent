/**
 * RL ENV (Phase 0) — THE OBSERVATION: one seat's PLAYER-LEGAL view, flattened into a `Float32Array` with a fixed,
 * versioned layout (`OBS_SCHEMA`).
 *
 * WHAT GOES IN is named, never copied-and-filtered (the `BotVisibleState` doctrine, `productionBots/types.ts`): the
 * per-card views and the prompt / power / Equipment reads are the production bot projection's own helpers
 * (`botCardView`, `botOfferView`, `botMandatoryOf`, `botPowersOf`, `botEquipmentOf`), and the lobby table comes
 * from the seat's `SeatContext` scout (`productionBots/scout.ts` — the rail's next-opponent chip, each living seat's
 * intel recorded at settle, live health, and the seat's OWN combat memory). Never read: `seed`, `rngCursor`, the
 * shared minion pool, `servedBoards`, `lastCombat`, `scoutedNextOpponent`, any other seat's run, `ctx.scoutedOpponent`
 * (the paired seat's raw last combat). `observation.test` pins that changing any of those leaves the vector identical.
 *
 * ENCODING CONVENTIONS (so a trainer can rely on them):
 *  - `row:<vocab>` fields hold a stable vocabulary row (`vocab.ts`) as a float; 0 = PAD (empty), 1 = UNK. Cast to int
 *    for an embedding lookup.
 *  - stat-like magnitudes (Attack, Health, stat deltas, lobby power) are `slog(x) = sign(x)·ln(1+|x|)` — boards grow
 *    to five digits;
 *  - counts, Gold, tier, Resolve, Armor are RAW numbers (small, bounded);
 *  - flags are 0 / 1; a card slot's `present` flag is 1 for a real card.
 * Adding a field APPENDS to the layout and bumps `OBS_VERSION`; never reorder.
 */
import { CARD_INDEX, EQUIPMENT_INDEX } from '@game/content';
import type { BoardMinion } from '@game/core';
import type { RunState } from '../../state';
import { botCardView, botEquipmentOf, botMandatoryOf, botOfferView, botPowersOf } from '../../productionBots/visibleState';
import { refreshCostOf, upgradeCostOf } from '../../reducer';
import { spellAttackBonus, spellHealthBonus } from '../../recruit';
import type { ScoutedSeat } from '../../productionBots/scout';
import type { BotCardView, BotOfferView } from '../../productionBots/types';
import type { SeatContext } from '../types';
import { D, E, H, PP, Q, R, AN, S } from './actions';
import { vocabIndex, VOCAB, type VocabKind } from './vocab';

export const OBS_VERSION = 1;

/** Per-card token width and its field offsets. */
export const TRIBE_SLOTS = 16; // tribe multi-hot width (append-only: the tribe vocabulary's order, up to 16)
export const KEYWORD_SLOTS = 24; // keyword multi-hot width (the keyword vocabulary's order, up to 24)
export const CARD = {
  present: 0, row: 1, attack: 2, health: 3, tier: 4, golden: 5, cost: 6, spell: 7, ruby: 8, kept: 9, starform: 10,
  attackDelta: 11, healthDelta: 12, summonBonus: 13, spellProgress: 14, hpGrantBonus: 15, soldProgress: 16, attachments: 17,
  tribes: 18, keywords: 18 + TRIBE_SLOTS,
} as const;
export const CARD_F = 64; // 18 + 16 + 24 = 58 used, 6 reserved

/** Card-slot groups, in layout order. */
export const SCOUT_SLOTS = 7;
export const CARD_GROUPS = [
  ['board', 7], ['hand', H], ['shop', S], ['spellOffer', 1], ['discover', D], ['scoutBoard', SCOUT_SLOTS],
] as const;
export type CardGroup = (typeof CARD_GROUPS)[number][0];

export const OTHER_SEATS = 7;
const SEAT_F = 18;
const MANDATORY_KINDS = ['none', 'discover', 'chooseOne', 'battlecryTarget', 'quest', 'powerOffer', 'runeforge', 'scout', 'ancient'] as const;
const TARGETING = ['passive', 'untargeted', 'friendly', 'friendlyOrShop', 'commission', 'flashPick'] as const;
const RUNE_SLOTS = 16;
const QUEST_SLOTS = 4;

/** One named field of the layout. */
export interface ObsField { name: string; offset: number; size: number; kind: 'scalar' | 'flag' | 'slog' | `row:${VocabKind}` | 'cards' | 'block' }

/** THE LAYOUT. Built once; `docs/rl-env.md` prints it. */
export const OBS_SCHEMA: { version: number; size: number; fields: ObsField[]; byName: Record<string, ObsField> } = (() => {
  const fields: ObsField[] = [];
  let at = 0;
  const add = (name: string, size: number, kind: ObsField['kind']): void => { fields.push({ name, offset: at, size, kind }); at += size; };
  for (const [g, n] of CARD_GROUPS) add(`cards.${g}`, n * CARD_F, 'cards');
  // economy + self
  for (const n of ['gold', 'maxGold', 'tier', 'upgradeCost', 'refreshCost', 'freeRolls', 'goldSpentThisTurn', 'round', 'resolve', 'armor', 'lossCap', 'boardCount', 'handCount', 'shopCount']) add(`self.${n}`, 1, 'scalar');
  add('self.frozen', 1, 'flag');
  add('self.hero', 1, 'row:heroes');
  for (let p = 0; p < 2; p++) {
    add(`power${p}.present`, 1, 'flag'); add(`power${p}.ready`, 1, 'flag'); add(`power${p}.cost`, 1, 'scalar');
    add(`power${p}.targeting`, TARGETING.length, 'block');
  }
  for (const n of ['spellsCast', 'spellsThisTurn', 'deathrattlesTriggered', 'triplesMade', 'cardsBoughtThisTurn', 'playedThisTurn', 'rubyCasts', 'revelerX']) add(`counters.${n}`, 1, 'scalar');
  add('counters.tavernBuyBonus', 2, 'slog');
  for (const n of ['spellPower', 'impBuff', 'magneticBuy', 'rubyBonus']) add(`auras.${n}`, 2, 'slog');
  for (const n of ['beastBuyAtk', 'undeadBuyAtk']) add(`auras.${n}`, 1, 'slog');
  add('prompt.kind', MANDATORY_KINDS.length, 'block');
  add('prompt.chooseOneCount', 1, 'scalar');
  add('prompt.quests', Q, 'row:quests');
  add('prompt.powers', PP, 'row:heroes');
  add('prompt.runes', R, 'row:runes');
  add('prompt.canReroll', 1, 'flag');
  add('prompt.ancients', AN, 'row:ancients');
  add('runes.owned', RUNE_SLOTS, 'row:runes');
  add('runes.count', 1, 'scalar');
  add('quests.active', QUEST_SLOTS * 3, 'block'); // [row, progress, completed] × 4
  add('equipment', E * 7, 'block'); // [row, cost, charges, selected, none, friendly, shop] × 8
  add('lobby.alive', 1, 'scalar');
  add('lobby.hasNext', 1, 'flag');
  add('lobby.nextIsGhost', 1, 'flag');
  add('lobby.seats', OTHER_SEATS * SEAT_F, 'block');
  return { version: OBS_VERSION, size: at, fields, byName: Object.fromEntries(fields.map((f) => [f.name, f])) };
})();

/** Per-seat block layout inside `lobby.seats` (one block per OTHER living seat, in the rail's field order). */
export const SEAT = {
  present: 0, alive: 1, health: 2, armor: 3, hero: 4, isNext: 5, ghost: 6, intelTier: 7, intelTriples: 8, intelTopTribe: 9,
  intelTopTribeCount: 10, intelAge: 11, intelRunes: 12, intelQuests: 13, foughtPower: 14, foughtCount: 15, foughtTier: 16, foughtAge: 17,
} as const;

export const OBS_SIZE = OBS_SCHEMA.size;

export const slog = (x: number): number => (x >= 0 ? Math.log1p(x) : -Math.log1p(-x));

const TRIBE_POS = new Map((VOCAB.lists.tribes ?? []).map((t, i) => [t, i]));
const KEYWORD_POS = new Map((VOCAB.lists.keywords ?? []).map((k, i) => [k, i]));

function writeTribesKeywords(out: Float32Array, base: number, tribes: readonly (string | undefined)[], keywords: readonly string[]): void {
  for (const t of tribes) { if (!t) continue; const p = TRIBE_POS.get(t); if (p !== undefined && p < TRIBE_SLOTS) out[base + CARD.tribes + p] = 1; }
  for (const k of keywords) { const p = KEYWORD_POS.get(k); if (p !== undefined && p < KEYWORD_SLOTS) out[base + CARD.keywords + p] = 1; }
}

function writeCardView(out: Float32Array, base: number, c: BotCardView): void {
  const def = CARD_INDEX[c.cardId];
  out[base + CARD.present] = 1;
  out[base + CARD.row] = vocabIndex('cards', c.cardId);
  out[base + CARD.attack] = slog(c.attack);
  out[base + CARD.health] = slog(c.health);
  out[base + CARD.tier] = def?.tier ?? 0;
  out[base + CARD.golden] = c.golden ? 1 : 0;
  out[base + CARD.spell] = def?.spell ? 1 : 0;
  out[base + CARD.ruby] = def?.ruby ? 1 : 0;
  out[base + CARD.attackDelta] = slog(c.attack - (def?.attack ?? 0) * (c.golden ? 2 : 1));
  out[base + CARD.healthDelta] = slog(c.health - (def?.health ?? 0) * (c.golden ? 2 : 1));
  out[base + CARD.summonBonus] = c.summonBonus ?? 0;
  out[base + CARD.spellProgress] = c.spellProgress ?? 0;
  out[base + CARD.hpGrantBonus] = c.hpGrantBonus ?? 0;
  out[base + CARD.soldProgress] = c.soldProgress ?? 0;
  out[base + CARD.attachments] = c.attachments ?? 0;
  writeTribesKeywords(out, base, [c.tribe, c.tribe2], c.keywords);
}

function writeOffer(out: Float32Array, base: number, o: BotOfferView, starform: boolean): void {
  const def = CARD_INDEX[o.cardId];
  out[base + CARD.present] = 1;
  out[base + CARD.row] = vocabIndex('cards', o.cardId);
  out[base + CARD.attack] = slog(o.attack);
  out[base + CARD.health] = slog(o.health);
  out[base + CARD.tier] = o.tier;
  out[base + CARD.golden] = o.golden ? 1 : 0;
  out[base + CARD.cost] = o.cost;
  out[base + CARD.spell] = o.spell ? 1 : 0;
  out[base + CARD.ruby] = o.ruby ? 1 : 0;
  out[base + CARD.kept] = o.kept ? 1 : 0;
  out[base + CARD.starform] = starform ? 1 : 0;
  out[base + CARD.attackDelta] = slog(o.attack - (def?.attack ?? 0) * (o.golden ? 2 : 1));
  out[base + CARD.healthDelta] = slog(o.health - (def?.health ?? 0) * (o.golden ? 2 : 1));
  writeTribesKeywords(out, base, [o.tribe, o.tribe2], o.keywords);
}

/** A card named only by id (a Discover option): its printed body. */
function writePrinted(out: Float32Array, base: number, cardId: string): void {
  const def = CARD_INDEX[cardId];
  out[base + CARD.present] = 1;
  out[base + CARD.row] = vocabIndex('cards', cardId);
  if (!def) return;
  out[base + CARD.attack] = slog(def.attack);
  out[base + CARD.health] = slog(def.health);
  out[base + CARD.tier] = def.tier;
  out[base + CARD.cost] = def.cost ?? 0;
  out[base + CARD.spell] = def.spell ? 1 : 0;
  out[base + CARD.ruby] = def.ruby ? 1 : 0;
  writeTribesKeywords(out, base, [def.tribe, def.tribe2], def.keywords);
}

/** A body the seat fought (its own combat memory of a foe). */
function writeMinion(out: Float32Array, base: number, m: BoardMinion): void {
  const def = CARD_INDEX[m.cardId];
  out[base + CARD.present] = 1;
  out[base + CARD.row] = vocabIndex('cards', m.cardId);
  out[base + CARD.attack] = slog(m.attack);
  out[base + CARD.health] = slog(m.health);
  out[base + CARD.tier] = def?.tier ?? 0;
  out[base + CARD.golden] = m.golden ? 1 : 0;
  writeTribesKeywords(out, base, [def?.tribe, def?.tribe2], m.keywords ?? []);
}

const groupBase = (g: CardGroup, i: number): number => OBS_SCHEMA.byName[`cards.${g}`]!.offset + i * CARD_F;
const F = (name: string): number => OBS_SCHEMA.byName[name]!.offset;

function writeSeat(out: Float32Array, base: number, s: ScoutedSeat, isNext: boolean, round: number): void {
  out[base + SEAT.present] = 1;
  out[base + SEAT.alive] = s.alive ? 1 : 0;
  out[base + SEAT.health] = s.health;
  out[base + SEAT.armor] = s.armor;
  out[base + SEAT.hero] = vocabIndex('heroes', s.heroId);
  out[base + SEAT.isNext] = isNext ? 1 : 0;
  out[base + SEAT.ghost] = s.ghost ? 1 : 0;
  if (s.intel) {
    out[base + SEAT.intelTier] = s.intel.tier;
    out[base + SEAT.intelTriples] = s.intel.triples;
    out[base + SEAT.intelTopTribe] = vocabIndex('tribes', s.intel.topTribe);
    out[base + SEAT.intelTopTribeCount] = s.intel.topTribeCount ?? 0;
    out[base + SEAT.intelAge] = Math.max(0, round - s.intel.round);
    out[base + SEAT.intelRunes] = s.intel.runes?.length ?? 0;
    out[base + SEAT.intelQuests] = s.intel.quests?.length ?? 0;
  }
  if (s.lastFought) {
    out[base + SEAT.foughtPower] = slog(s.lastFought.minions.reduce((n, m) => n + m.attack + m.health, 0));
    out[base + SEAT.foughtCount] = s.lastFought.minions.length;
    out[base + SEAT.foughtTier] = s.lastFought.tier;
    out[base + SEAT.foughtAge] = Math.max(0, round - s.lastFought.round);
  }
}

/**
 * Encode the seat's view. `out` may be passed to reuse a buffer (it is zeroed first). Pure: reads `run` and `ctx`,
 * writes only `out`.
 */
export function encodeObservation(run: RunState, ctx: SeatContext, out: Float32Array = new Float32Array(OBS_SIZE)): Float32Array {
  out.fill(0);
  const board = run.board.slice(0, 7).map(botCardView);
  board.forEach((c, i) => writeCardView(out, groupBase('board', i), c));
  run.hand.slice(0, H).forEach((c, i) => writeCardView(out, groupBase('hand', i), botCardView(c)));
  run.shop.slice(0, S).forEach((o, i) => writeOffer(out, groupBase('shop', i), botOfferView(run, o), !!o.starform));
  if (run.spell) writeOffer(out, groupBase('spellOffer', 0), botOfferView(run, run.spell), false);
  (run.discover ?? []).slice(0, D).forEach((id, i) => writePrinted(out, groupBase('discover', i), id));
  const next = ctx.nextOpponent ?? null;
  (next?.lastFought?.minions ?? []).slice(0, SCOUT_SLOTS).forEach((m, i) => writeMinion(out, groupBase('scoutBoard', i), m));

  const round = ctx.round;
  const self: Record<string, number> = {
    gold: run.embers, maxGold: run.maxEmbers, tier: run.tier, upgradeCost: upgradeCostOf(run), refreshCost: refreshCostOf(run),
    freeRolls: run.freeRolls ?? 0, goldSpentThisTurn: run.goldSpentThisTurn ?? 0, round, resolve: run.resolve, armor: run.armor,
    lossCap: ctx.lossCap ?? 0, boardCount: run.board.length, handCount: run.hand.length, shopCount: run.shop.length,
  };
  for (const [k, v] of Object.entries(self)) out[F(`self.${k}`)] = v;
  out[F('self.frozen')] = run.frozen ? 1 : 0;
  out[F('self.hero')] = vocabIndex('heroes', run.heroId);
  botPowersOf(run).forEach((p) => {
    const i = p.slot;
    out[F(`power${i}.present`)] = 1;
    out[F(`power${i}.ready`)] = p.ready ? 1 : 0;
    out[F(`power${i}.cost`)] = p.cost;
    out[F(`power${i}.targeting`) + TARGETING.indexOf(p.targeting)] = 1;
  });
  const counters: Record<string, number> = {
    spellsCast: run.spellsCast ?? 0, spellsThisTurn: run.spellsThisTurn ?? 0, deathrattlesTriggered: run.deathrattlesTriggered ?? 0,
    triplesMade: run.triplesMade ?? 0, cardsBoughtThisTurn: run.cardsBoughtThisTurn ?? 0, playedThisTurn: run.playedThisTurn?.length ?? 0,
    rubyCasts: run.rubyCasts ?? 0, revelerX: run.revelerX ?? 0,
  };
  for (const [k, v] of Object.entries(counters)) out[F(`counters.${k}`)] = v;
  out[F('counters.tavernBuyBonus')] = slog(run.tavernBuyBonus?.atk ?? 0);
  out[F('counters.tavernBuyBonus') + 1] = slog(run.tavernBuyBonus?.hp ?? 0);
  // Auras: the same reads `toBotVisibleState` makes (spell power is folded into the live card text the player sees).
  const pair = (name: string, a: number, h: number): void => { out[F(`auras.${name}`)] = slog(a); out[F(`auras.${name}`) + 1] = slog(h); };
  pair('impBuff', run.impBuff?.attack ?? 0, run.impBuff?.health ?? 0);
  pair('magneticBuy', run.magneticBuyAtk ?? 0, run.magneticBuyHp ?? 0);
  pair('rubyBonus', run.rubyBonus?.attack ?? 0, run.rubyBonus?.health ?? 0);
  out[F('auras.beastBuyAtk')] = slog(run.beastBuyAtk ?? 0);
  out[F('auras.undeadBuyAtk')] = slog(run.undeadBuyAtk ?? 0);
  pair('spellPower', spellAttackBonus(run), spellHealthBonus(run));

  const m = botMandatoryOf(run);
  out[F('prompt.kind') + MANDATORY_KINDS.indexOf(m?.kind ?? 'none')] = 1;
  if (m?.kind === 'chooseOne') out[F('prompt.chooseOneCount')] = m.options.length;
  if (m?.kind === 'quest') m.options.slice(0, Q).forEach((id, i) => { out[F('prompt.quests') + i] = vocabIndex('quests', id); });
  if (m?.kind === 'powerOffer') m.options.slice(0, PP).forEach((id, i) => { out[F('prompt.powers') + i] = vocabIndex('heroes', id); });
  if (m?.kind === 'runeforge') {
    m.options.slice(0, R).forEach((id, i) => { out[F('prompt.runes') + i] = vocabIndex('runes', id); });
    out[F('prompt.canReroll')] = m.canReroll ? 1 : 0;
  }
  const ancients = run.ancientsEnabled ? run.ancients?.offer ?? [] : [];
  ancients.slice(0, AN).forEach((id, i) => { out[F('prompt.ancients') + i] = vocabIndex('ancients', id); });

  const runes = run.ownedRunes ?? [];
  runes.slice(0, RUNE_SLOTS).forEach((id, i) => { out[F('runes.owned') + i] = vocabIndex('runes', id); });
  out[F('runes.count')] = runes.length;
  (run.activeQuests ?? []).slice(0, QUEST_SLOTS).forEach((q, i) => {
    const b = F('quests.active') + i * 3;
    out[b] = vocabIndex('quests', q.questId); out[b + 1] = q.progress; out[b + 2] = q.completed ? 1 : 0;
  });
  botEquipmentOf(run).slice(0, E).forEach((e, i) => {
    const b = F('equipment') + i * 7;
    out[b] = vocabIndex('equipment', EQUIPMENT_INDEX[e.equipmentId] ? e.equipmentId : undefined);
    out[b + 1] = e.cost; out[b + 2] = e.charges; out[b + 3] = e.selected ? 1 : 0;
    out[b + 4 + (e.targetMode === 'none' ? 0 : e.targetMode === 'friendly' ? 1 : 2)] = 1;
  });

  const field = ctx.field ?? [];
  out[F('lobby.alive')] = field.filter((s) => s.alive).length + 1;
  out[F('lobby.hasNext')] = next ? 1 : 0;
  out[F('lobby.nextIsGhost')] = next?.ghost ? 1 : 0;
  // The rail's field, in its own order; the next opponent is flagged (a ghost is not in the field — its row is the
  // scout board above and the `nextIsGhost` flag).
  field.slice(0, OTHER_SEATS).forEach((s, i) => writeSeat(out, F('lobby.seats') + i * SEAT_F, s, !!next && s.seatId === next.seatId, round));
  return out;
}

