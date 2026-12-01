/**
 * RL ENV (Phase 0) — THE DISCRETE ACTION SPACE. One fixed index layout covering every decision a player makes in the
 * recruit phase; the environment masks what the current state does not allow.
 *
 * Every index decodes to a real reducer `Action` against the LIVE run (`decodeAction`), and every action a pilot can
 * take that the space represents encodes back (`encodeAction`). The engine stays the only authority: `legalMask`
 * marks an index legal only when `reduce` would ACCEPT its action (exact mode — the same probe the runner and the
 * legacy bots use: a rejected action returns the same state reference), or when it passes the structural rules a
 * cheap pre-filter can check (fast mode, a heuristic; the env then validates the one action it is handed).
 *
 * THE LAYOUT (version `ACTION_SPACE_VERSION`) — slots are POSITIONS in the run's own arrays (board / hand / shop row /
 * held Equipment / the open prompt's options), never uids:
 *
 *   END_TURN                 1   faceOmen (the runner adds `deferFight` in self-play)
 *   ROLL FREEZE UPGRADE      3
 *   BUY_HENCHMAN             1
 *   CANCEL_CHOICE            1   back out of an open Choose One / held aim (returns the card to hand)
 *   CLOSE_SCOUT              1
 *   REROLL_FORGE SKIP_FORGE  2   Runeforge reroll (once per game) / leave
 *   BUY_SHOP[s]              S   buy the minion-row offer at position s (Starform and row spells included)
 *   BUY_SPELL                1   buy the right-hand spell slot
 *   SELL[b]                  B
 *   PLAY[h]                  H   play hand card h with no index / target (an untargeted spell, a Choose One spell
 *                                that opens its prompt, a minion appended at the right edge)
 *   PLAY_AT[h][j]            H×(B+1)  play hand minion h into board index j
 *   CAST_BOARD[h][b]         H×B  play hand card h aimed at board minion b
 *   CAST_SHOP[h][s]          H×S  play hand card h aimed at shop-row offer s (an `any` spell, a Ruby)
 *   MOVE[b][j]               B×B  reposition board minion b to index j (j ≠ b)
 *   HAND_MOVE[h][j]          HM×HM  reorder hand card h to index j (j ≠ h), first HM hand slots only
 *   POWER[p][...]            2×P  hero power slot p: untargeted, @board b, @shop s, commission c, flash first/last
 *   DISCOVER[i]              D
 *   CHOOSE_ONE[i]            C1
 *   AIM_BOARD[b] AIM_SHOP[s] AIM_HAND[h]   answer an open aim (battlecryTarget)
 *   QUEST[i] PICK_POWER[i] RUNE[i] ANCIENT[i]
 *   EQUIP_SELECT[e]          E   select the e-th held Equipment
 *   EQUIP_USE, EQUIP_USE_BOARD[b], EQUIP_USE_SHOP[s]   activate the selected Equipment
 *
 * NOT REPRESENTED (by design, documented in docs/rl-env.md): `reorderShop` (cosmetic, catalog `never`); the Duos-only
 * actions (`passCard`, `receivePass`, …); dev / God Mode tooling; the automatic controller transitions
 * (`settleCombat`, `resolveCombat`, `landCombat`, `resolveShopDeath`, the clock ticks, the combat previews); a two-aim
 * Equipment's second target (no such Equipment exists since 2026-11-30); hand slots ≥ H (only reachable on a Runeforge
 * turn's raised cap of 20 — H is 20, so none) and `HAND_MOVE` beyond the first HM slots.
 */
import { CARD_INDEX } from '@game/content';
import { CONFIG } from '../../config';
import { equipmentState } from '../../equipment';
import { chooseOneNeedsChoice, modalOpen } from '../../recruit';
import { botEquipmentOf, botOfferView, botPowersOf } from '../../productionBots/visibleState';
import { reduce, refreshCostOf, upgradeCostOf } from '../../reducer';
import type { Action, CommissionKind, RunState } from '../../state';

export const ACTION_SPACE_VERSION = 1;

/** Slot capacities. Board = the engine's cap; hand = the Runeforge turn's raised cap (the largest a hand gets). */
export const B = CONFIG.boardMax; // 7
export const H = CONFIG.handMaxRuneTurn; // 20
export const S = 10; // shop-row positions (tier 6 = 6 offers; kept / extra offers and Starform push it past)
export const HM = 10; // hand-reorder slots
export const D = 8; // Discover options
export const C1 = 4; // Choose One options
export const Q = 4; // quest offer
export const PP = 4; // power offer (Mimic / Void)
export const R = 6; // Runeforge offer
export const AN = 6; // Ancients offer
export const E = 8; // held Equipment
export const COMMISSIONS: readonly CommissionKind[] = ['discover', 'gold', 'spell', 'citadel', 'fortress'];
const FLASH = ['first', 'last'] as const;
/** Per hero-power slot: untargeted, @board, @shop, commission, flash. */
const P = 1 + B + S + COMMISSIONS.length + FLASH.length;

export type BlockName =
  | 'END_TURN' | 'ROLL' | 'FREEZE' | 'UPGRADE' | 'BUY_HENCHMAN' | 'CANCEL_CHOICE' | 'CLOSE_SCOUT' | 'REROLL_FORGE' | 'SKIP_FORGE'
  | 'BUY_SHOP' | 'BUY_SPELL' | 'SELL' | 'PLAY' | 'PLAY_AT' | 'CAST_BOARD' | 'CAST_SHOP' | 'MOVE' | 'HAND_MOVE' | 'POWER'
  | 'DISCOVER' | 'CHOOSE_ONE' | 'AIM_BOARD' | 'AIM_SHOP' | 'AIM_HAND' | 'QUEST' | 'PICK_POWER' | 'RUNE' | 'ANCIENT'
  | 'EQUIP_SELECT' | 'EQUIP_USE' | 'EQUIP_USE_BOARD' | 'EQUIP_USE_SHOP';

/** [name, size] in index order — THE layout. Append new blocks at the END (and bump the version). */
const BLOCK_SIZES: readonly (readonly [BlockName, number])[] = [
  ['END_TURN', 1], ['ROLL', 1], ['FREEZE', 1], ['UPGRADE', 1], ['BUY_HENCHMAN', 1], ['CANCEL_CHOICE', 1], ['CLOSE_SCOUT', 1],
  ['REROLL_FORGE', 1], ['SKIP_FORGE', 1],
  ['BUY_SHOP', S], ['BUY_SPELL', 1], ['SELL', B],
  ['PLAY', H], ['PLAY_AT', H * (B + 1)], ['CAST_BOARD', H * B], ['CAST_SHOP', H * S],
  ['MOVE', B * B], ['HAND_MOVE', HM * HM], ['POWER', 2 * P],
  ['DISCOVER', D], ['CHOOSE_ONE', C1], ['AIM_BOARD', B], ['AIM_SHOP', S], ['AIM_HAND', H],
  ['QUEST', Q], ['PICK_POWER', PP], ['RUNE', R], ['ANCIENT', AN],
  ['EQUIP_SELECT', E], ['EQUIP_USE', 1], ['EQUIP_USE_BOARD', B], ['EQUIP_USE_SHOP', S],
];

export interface Block { name: BlockName; start: number; size: number }
export const BLOCKS: Readonly<Record<BlockName, Block>> = (() => {
  const out = {} as Record<BlockName, Block>;
  let at = 0;
  for (const [name, size] of BLOCK_SIZES) { out[name] = { name, start: at, size }; at += size; }
  return out;
})();
export const ACTION_COUNT: number = BLOCK_SIZES.reduce((n, [, s]) => n + s, 0);

const idx = (name: BlockName, offset = 0): number => BLOCKS[name].start + offset;

/** Which block an index falls in, and its offset inside it. */
export function blockOf(index: number): { block: Block; offset: number } {
  for (const [name] of BLOCK_SIZES) {
    const b = BLOCKS[name];
    if (index >= b.start && index < b.start + b.size) return { block: b, offset: index - b.start };
  }
  throw new Error(`rl: action index ${index} is outside the space (0…${ACTION_COUNT - 1})`);
}

/** Human-readable name of an index ("CAST_BOARD[3][1]"), for traces and docs. */
export function describeIndex(index: number): string {
  const { block, offset } = blockOf(index);
  switch (block.name) {
    case 'PLAY_AT': return `PLAY_AT[${Math.floor(offset / (B + 1))}][${offset % (B + 1)}]`;
    case 'CAST_BOARD': return `CAST_BOARD[${Math.floor(offset / B)}][${offset % B}]`;
    case 'CAST_SHOP': return `CAST_SHOP[${Math.floor(offset / S)}][${offset % S}]`;
    case 'MOVE': return `MOVE[${Math.floor(offset / B)}][${offset % B}]`;
    case 'HAND_MOVE': return `HAND_MOVE[${Math.floor(offset / HM)}][${offset % HM}]`;
    case 'POWER': return `POWER[${Math.floor(offset / P)}][${offset % P}]`;
    default: return block.size === 1 ? block.name : `${block.name}[${offset}]`;
  }
}

/** The held Equipment list in the order `EQUIP_SELECT[e]` names it (the engine's own `available` order). */
function heldEquipment(run: RunState): string[] {
  return equipmentState(run).available.map((g) => g.equipmentId);
}

/** Number of options in the open Choose One (card branches or an Equipment's branches). */
function chooseOneCount(run: RunState): number {
  if (!run.chooseOne) return 0;
  if (run.chooseOne.equipmentId) return C1; // the reducer validates the index against the Equipment's branches
  return CARD_INDEX[run.chooseOne.cardId]?.chooseOne?.length ?? 0;
}

/**
 * Decode `index` into the reducer action it names in `run`, or `null` when the slot it points at is empty (no hand
 * card h, no shop offer s, …). A non-null action is NOT necessarily legal — that is `legalMask`'s job.
 */
export function decodeAction(run: RunState, index: number): Action | null {
  const { block, offset } = blockOf(index);
  const board = run.board, hand = run.hand, shop = run.shop;
  switch (block.name) {
    case 'END_TURN': return { type: 'faceOmen' };
    case 'ROLL': return { type: 'roll' };
    case 'FREEZE': return { type: 'freeze' };
    case 'UPGRADE': return { type: 'upgrade' };
    case 'BUY_HENCHMAN': return { type: 'buyHenchman' };
    case 'CANCEL_CHOICE': return { type: 'cancelChoice' };
    case 'CLOSE_SCOUT': return { type: 'closeScout' };
    case 'REROLL_FORGE': return { type: 'rerollRuneforge' };
    case 'SKIP_FORGE': return { type: 'skipRuneforge' };
    case 'BUY_SHOP': return shop[offset] ? { type: 'buy', uid: shop[offset]!.uid } : null;
    case 'BUY_SPELL': return run.spell ? { type: 'buy', uid: run.spell.uid } : null;
    case 'SELL': return board[offset] ? { type: 'sell', uid: board[offset]!.uid } : null;
    case 'PLAY': return hand[offset] ? { type: 'play', uid: hand[offset]!.uid } : null;
    case 'PLAY_AT': {
      const h = hand[Math.floor(offset / (B + 1))]; const j = offset % (B + 1);
      return h ? { type: 'play', uid: h.uid, toIndex: j } : null;
    }
    case 'CAST_BOARD': {
      const h = hand[Math.floor(offset / B)]; const t = board[offset % B];
      return h && t ? { type: 'play', uid: h.uid, targetUid: t.uid } : null;
    }
    case 'CAST_SHOP': {
      const h = hand[Math.floor(offset / S)]; const t = shop[offset % S];
      return h && t ? { type: 'play', uid: h.uid, targetUid: t.uid } : null;
    }
    case 'MOVE': {
      const c = board[Math.floor(offset / B)]; const j = offset % B;
      return c ? { type: 'reposition', uid: c.uid, toIndex: j } : null;
    }
    case 'HAND_MOVE': {
      const c = hand[Math.floor(offset / HM)]; const j = offset % HM;
      return c ? { type: 'reorderHand', uid: c.uid, toIndex: j } : null;
    }
    case 'POWER': {
      const slot = Math.floor(offset / P); let o = offset % P;
      const s = slot === 1 ? { slot: 1 } : {};
      if (o === 0) return { type: 'heroPower', ...s };
      o -= 1;
      if (o < B) return board[o] ? { type: 'heroPower', uid: board[o]!.uid, ...s } : null;
      o -= B;
      if (o < S) return shop[o] ? { type: 'heroPower', uid: shop[o]!.uid, ...s } : null;
      o -= S;
      if (o < COMMISSIONS.length) return { type: 'heroPower', commission: COMMISSIONS[o]!, ...s };
      o -= COMMISSIONS.length;
      return { type: 'heroPower', flashPick: FLASH[o]!, ...s };
    }
    case 'DISCOVER': return { type: 'discover', index: offset };
    case 'CHOOSE_ONE': return { type: 'chooseOne', index: offset };
    case 'AIM_BOARD': return board[offset] ? { type: 'battlecryTarget', targetUid: board[offset]!.uid } : null;
    case 'AIM_SHOP': return shop[offset] ? { type: 'battlecryTarget', targetUid: shop[offset]!.uid } : null;
    case 'AIM_HAND': return hand[offset] ? { type: 'battlecryTarget', targetUid: hand[offset]!.uid } : null;
    case 'QUEST': return { type: 'buyQuest', index: offset };
    case 'PICK_POWER': return { type: 'pickPower', index: offset };
    case 'RUNE': return { type: 'buyRune', index: offset };
    case 'ANCIENT': {
      const id = run.ancients?.offer?.[offset];
      return id ? { type: 'pickAncient', id } : null;
    }
    case 'EQUIP_SELECT': {
      const id = heldEquipment(run)[offset];
      return id ? { type: 'selectEquipment', equipmentId: id } : null;
    }
    case 'EQUIP_USE': return { type: 'activateEquipment' };
    case 'EQUIP_USE_BOARD': return board[offset] ? { type: 'activateEquipment', targetUid: board[offset]!.uid } : null;
    case 'EQUIP_USE_SHOP': return shop[offset] ? { type: 'activateEquipment', targetUid: shop[offset]!.uid } : null;
  }
}

/**
 * The index that names `action` in `run`, or -1 when the space cannot represent it (an action type outside the space,
 * a slot past a capacity, a two-aim Equipment use). Used by the parity driver (a `SeatPilot` played THROUGH the space)
 * and the coverage test. Where an action has two spellings (a minion `play` with and without `toIndex`), the encoding
 * keeps the one the action used.
 */
export function encodeAction(run: RunState, action: Action): number {
  const at = (arr: readonly { uid: string }[], uid: string | undefined): number => (uid === undefined ? -1 : arr.findIndex((c) => c.uid === uid));
  const board = run.board, hand = run.hand, shop = run.shop;
  switch (action.type) {
    case 'faceOmen': return idx('END_TURN');
    case 'roll': return idx('ROLL');
    case 'freeze': return idx('FREEZE');
    case 'upgrade': return idx('UPGRADE');
    case 'buyHenchman': return idx('BUY_HENCHMAN');
    case 'cancelChoice': return idx('CANCEL_CHOICE');
    case 'closeScout': return idx('CLOSE_SCOUT');
    case 'rerollRuneforge': return idx('REROLL_FORGE');
    case 'skipRuneforge': return idx('SKIP_FORGE');
    case 'buy': {
      if (run.spell && run.spell.uid === action.uid) return idx('BUY_SPELL');
      const s = at(shop, action.uid);
      return s >= 0 && s < S ? idx('BUY_SHOP', s) : -1;
    }
    case 'sell': { const b = at(board, action.uid); return b >= 0 && b < B ? idx('SELL', b) : -1; }
    case 'play': {
      const h = at(hand, action.uid);
      if (h < 0 || h >= H) return -1;
      if (action.targetUid !== undefined) {
        const b = at(board, action.targetUid);
        if (b >= 0 && b < B) return idx('CAST_BOARD', h * B + b);
        const s = at(shop, action.targetUid);
        if (s >= 0 && s < S) return idx('CAST_SHOP', h * S + s);
        return -1;
      }
      const def = CARD_INDEX[hand[h]!.cardId];
      if (action.toIndex !== undefined && !(def?.spell || def?.ruby)) {
        // (A spell / Ruby has no seat: its `toIndex` is ignored, so it encodes as the bare PLAY.)
        // The reducer clamps a seat into [0, board.length]; encode the seat the play actually takes.
        const j = Math.max(0, Math.min(board.length, action.toIndex));
        return j <= B ? idx('PLAY_AT', h * (B + 1) + j) : -1;
      }
      return idx('PLAY', h);
    }
    case 'reposition': {
      const b = at(board, action.uid);
      // The reducer clamps the destination into the board; encode the CLAMPED index (the move it actually makes).
      const to = Math.max(0, Math.min(board.length - 1, action.toIndex));
      return b >= 0 && b < B && to < B ? idx('MOVE', b * B + to) : -1;
    }
    case 'reorderHand': {
      const h = at(hand, action.uid);
      const to = Math.max(0, Math.min(hand.length - 1, action.toIndex));
      return h >= 0 && h < HM && to < HM ? idx('HAND_MOVE', h * HM + to) : -1;
    }
    case 'heroPower': {
      const slot = action.slot === 1 ? 1 : 0;
      const base = slot * P;
      if (action.commission !== undefined) { const c = COMMISSIONS.indexOf(action.commission); return c >= 0 ? idx('POWER', base + 1 + B + S + c) : -1; }
      if (action.flashPick !== undefined) return idx('POWER', base + 1 + B + S + COMMISSIONS.length + FLASH.indexOf(action.flashPick));
      if (action.uid === undefined) return idx('POWER', base);
      const b = at(board, action.uid);
      if (b >= 0 && b < B) return idx('POWER', base + 1 + b);
      const s = at(shop, action.uid);
      return s >= 0 && s < S ? idx('POWER', base + 1 + B + s) : -1;
    }
    case 'discover': return action.index >= 0 && action.index < D ? idx('DISCOVER', action.index) : -1;
    case 'chooseOne': return action.index >= 0 && action.index < C1 ? idx('CHOOSE_ONE', action.index) : -1;
    case 'battlecryTarget': {
      const b = at(board, action.targetUid); if (b >= 0 && b < B) return idx('AIM_BOARD', b);
      const s = at(shop, action.targetUid); if (s >= 0 && s < S) return idx('AIM_SHOP', s);
      const h = at(hand, action.targetUid); if (h >= 0 && h < H) return idx('AIM_HAND', h);
      return -1;
    }
    case 'buyQuest': return action.index >= 0 && action.index < Q ? idx('QUEST', action.index) : -1;
    case 'pickPower': return action.index >= 0 && action.index < PP ? idx('PICK_POWER', action.index) : -1;
    case 'buyRune': return action.index >= 0 && action.index < R ? idx('RUNE', action.index) : -1;
    case 'pickAncient': { const i = run.ancients?.offer?.indexOf(action.id) ?? -1; return i >= 0 && i < AN ? idx('ANCIENT', i) : -1; }
    case 'selectEquipment': { const e = heldEquipment(run).indexOf(action.equipmentId); return e >= 0 && e < E ? idx('EQUIP_SELECT', e) : -1; }
    case 'activateEquipment': {
      if (action.targetUid2 !== undefined) return -1; // two-aim Equipment: none exists (2026-11-30)
      if (action.targetUid === undefined) return idx('EQUIP_USE');
      const b = at(board, action.targetUid); if (b >= 0 && b < B) return idx('EQUIP_USE_BOARD', b);
      const s = at(shop, action.targetUid); return s >= 0 && s < S ? idx('EQUIP_USE_SHOP', s) : -1;
    }
    default: return -1;
  }
}

// ───────────────────────────────────────────── the mask ─────────────────────────────────────────────

/** A Choose One card that would still open its prompt — aiming it in the `play` itself is the legacy replay shape the
 *  current flow never sends (see `legalMask`). The coverage test excludes exactly this shape. */
export function legacyChooseOneShape(run: RunState, card: { cardId: string; golden?: boolean; borrowed?: boolean }): boolean {
  const def = CARD_INDEX[card.cardId];
  return !!def?.chooseOne?.length && !card.borrowed && chooseOneNeedsChoice(run, card, def);
}

/** Would the reducer accept `action` from `run`? On a SHALLOW copy: `reduce` writes only top-level per-action scratch
 *  to its input (FX buffers, the served-board pin — see reducer.ts `reduce`), which the copy absorbs, and
 *  `reduceCore` deep-clones before changing anything. The live run is never touched. */
export function accepts(run: RunState, action: Action): boolean {
  const copy = { ...run };
  return reduce(copy, action) !== copy;
}

/**
 * Categories whose legality is a pure structural rule the env checks without the reducer (they are also the
 * expensive-to-probe ones: up to 42 moves and 90 hand reorders a decision). The rule is the reducer's own
 * (`reposition` / `reorderHand`: any card, any index — clamped), minus the no-op move onto itself, and gated on an
 * open prompt / the recruit phase exactly as the brute-force coverage test asserts (`rl.test.ts`).
 */
const NO_OP_EXCLUDED = 'a move onto its own index is accepted by the reducer but changes nothing; the space masks it';

export type MaskMode = 'exact' | 'fast';

export interface MaskResult {
  mask: Uint8Array;
  /** Indices the structural pre-filter proposed (fast mode's mask). */
  proposed: number;
  /** Reducer probes made (exact mode). */
  probes: number;
}

/**
 * The legal-action mask for the seat whose run is `run`. `exact` (default): an index is legal iff its action is
 * accepted by the reducer (probed), except END_TURN / MOVE / HAND_MOVE / PLAY_AT-beyond-the-first-seat, which follow
 * the structural rules above. `fast`: the structural pre-filter only, NO probes — mostly a superset of the exact mask
 * (the env makes it safe by probing the ONE action the policy picks and clearing a rejected bit), but its cast /
 * Equipment / aimed-power-at-shop heuristics can hide a rare legal index (an untargeted spell that still accepts a
 * shop target, a `friendly` power the reducer also lets land on an offer). Use `exact` for evaluation and whenever
 * completeness matters; `fast` is the throughput mode.
 */
export function legalMask(run: RunState, mode: MaskMode = 'exact'): MaskResult {
  const mask = new Uint8Array(ACTION_COUNT);
  let proposed = 0, probes = 0;
  if (run.phase !== 'recruit') return { mask, proposed, probes };
  /** `pre`: the cheap structural pre-filter — `false` skips the index in BOTH modes (it must therefore be SOUND: never
   *  false for an action the reducer accepts; the brute-force coverage test is what proves it); `'fast'` = a heuristic
   *  applied in fast mode only (exact mode probes regardless). */
  const propose = (index: number, probe: boolean, pre: boolean | 'fast' = true): boolean => {
    if (pre === false || (pre === 'fast' && mode === 'fast')) return false;
    proposed += 1;
    if (mode === 'fast' || !probe) { mask[index] = 1; return true; }
    const a = decodeAction(run, index);
    probes += 1;
    if (a && accepts(run, a)) { mask[index] = 1; return true; }
    return false;
  };
  const board = run.board, hand = run.hand, shop = run.shop;

  // ── prompts: while one is open the engine accepts nothing else (the brute-force test pins this) ──
  if (run.discover?.length) {
    for (let i = 0; i < Math.min(D, run.discover.length); i++) propose(idx('DISCOVER', i), true);
    return { mask, proposed, probes };
  }
  if (run.chooseOne) {
    for (let i = 0; i < Math.min(C1, chooseOneCount(run)); i++) propose(idx('CHOOSE_ONE', i), true);
    propose(idx('CANCEL_CHOICE'), true);
    return { mask, proposed, probes };
  }
  if (run.pendingTarget) {
    for (let b = 0; b < Math.min(B, board.length); b++) propose(idx('AIM_BOARD', b), true);
    for (let s = 0; s < Math.min(S, shop.length); s++) propose(idx('AIM_SHOP', s), true);
    for (let h = 0; h < Math.min(H, hand.length); h++) propose(idx('AIM_HAND', h), true);
    propose(idx('CANCEL_CHOICE'), true);
    return { mask, proposed, probes };
  }
  if (run.powerOffer) {
    for (let i = 0; i < Math.min(PP, run.powerOffer.heroIds.length); i++) propose(idx('PICK_POWER', i), true);
    return { mask, proposed, probes };
  }
  if (run.questOffer?.length) {
    for (let i = 0; i < Math.min(Q, run.questOffer.length); i++) propose(idx('QUEST', i), true);
    return { mask, proposed, probes };
  }
  if (run.runeforgeOffer?.length) {
    for (let i = 0; i < Math.min(R, run.runeforgeOffer.length); i++) propose(idx('RUNE', i), true);
    propose(idx('REROLL_FORGE'), true);
    propose(idx('SKIP_FORGE'), true);
    return { mask, proposed, probes };
  }
  if (run.scoutedNextOpponent?.length) {
    propose(idx('CLOSE_SCOUT'), true);
    return { mask, proposed, probes };
  }
  const ancientOffer = run.ancientsEnabled ? run.ancients?.offer ?? [] : [];
  if (ancientOffer.length) {
    // The awakening offer blocks End Turn but not the shop (R-ANCIENTS-RELEASE-02): offer the picks AND fall through.
    for (let i = 0; i < Math.min(AN, ancientOffer.length); i++) propose(idx('ANCIENT', i), true);
  }

  // ── the open shop ──
  if (!modalOpen(run) && !ancientOffer.length) propose(idx('END_TURN'), false);
  const gold = run.embers;
  propose(idx('ROLL'), true, gold >= refreshCostOf(run) || (run.freeRolls ?? 0) > 0);
  propose(idx('FREEZE'), true);
  propose(idx('UPGRADE'), true, gold >= upgradeCostOf(run));
  propose(idx('BUY_HENCHMAN'), true);
  for (let s = 0; s < Math.min(S, shop.length); s++) propose(idx('BUY_SHOP', s), true, botOfferView(run, shop[s]!).cost <= gold);
  if (run.spell) propose(idx('BUY_SPELL'), true, botOfferView(run, run.spell).cost <= gold);
  for (let b = 0; b < Math.min(B, board.length); b++) propose(idx('SELL', b), true);
  for (let h = 0; h < Math.min(H, hand.length); h++) {
    const def = CARD_INDEX[hand[h]!.cardId];
    const spellLike = !!(def?.spell || def?.ruby);
    // A bare play: untargeted spells, Choose One spells, minions (right edge). Probed.
    const bare = propose(idx('PLAY', h), true);
    if (!spellLike) {
      // A MAGNETIC minion played at an occupied index attaches to that minion instead of taking a seat (reducer
      // `play`: `toIndex < board.length`) — a different action per index, legal even on a full board: probe each.
      const magnetic = hand[h]!.keywords.includes('M');
      const seats = Math.min(B, board.length);
      // Ordinary seats: the reducer accepts a play at any index once it accepts the play itself (the index is
      // clamped; the brute-force test pins this) — so the seats follow the bare probe without probing each.
      for (let j = 0; j <= seats; j++) {
        if (magnetic && j < board.length) propose(idx('PLAY_AT', h * (B + 1) + j), true);
        else if (bare || (mode === 'fast' && board.length < B)) propose(idx('PLAY_AT', h * (B + 1) + j), false);
      }
    }
    // Aimed plays: spells / Rubies, and a minion whose Shout aims (`def.target`) — the reducer resolves a minion's
    // `play { targetUid }` in ONE action (the bare play is the two-step: open the aim, then AIM_*). Probed.
    // NOT for a Choose One card that still prompts: its `play { targetUid }` is the LEGACY replay shape (reducer
    // `play`: "nothing in the new flow ever sends a targetUid on a Choose One play") — PLAY opens the prompt, and the
    // pick / aim follow as CHOOSE_ONE / AIM_*.
    if ((spellLike || def?.target) && !legacyChooseOneShape(run, hand[h]!)) {
      // Fast-mode heuristic: a shop offer is a target only for an `any` card / a Ruby, and never a spell offer.
      const shopAim = def?.target === 'any' || !!def?.ruby;
      for (let b = 0; b < Math.min(B, board.length); b++) propose(idx('CAST_BOARD', h * B + b), true);
      for (let s = 0; s < Math.min(S, shop.length); s++) propose(idx('CAST_SHOP', h * S + s), true, shopAim && !CARD_INDEX[shop[s]!.cardId]?.spell ? true : 'fast');
    }
  }
  if (!modalOpen(run)) {
    for (let b = 0; b < Math.min(B, board.length); b++) for (let j = 0; j < Math.min(B, board.length); j++) if (j !== b) propose(idx('MOVE', b * B + j), false);
    for (let h = 0; h < Math.min(HM, hand.length); h++) for (let j = 0; j < Math.min(HM, hand.length); j++) if (j !== h) propose(idx('HAND_MOVE', h * HM + j), false);
  }
  // Hero powers: only a wielded, READY power, in the shapes its targeting takes (the production projection's own read,
  // `botPowersOf` — the reducer's availability gates mirrored). Sound by the coverage test.
  for (const p of botPowersOf(run)) {
    if (!p.ready || p.targeting === 'passive') continue;
    const base = p.slot * P;
    const t = p.targeting;
    const aimed = t === 'friendly' || t === 'friendlyOrShop';
    propose(idx('POWER', base), true, t === 'untargeted');
    // An UNTARGETED power ignores a uid (the same outcome as POWER[slot][0] — masked as a duplicate). An aimed power
    // may land on board minions AND shop offers: the projection files some shop-capable powers (Albus' Empowerment)
    // as `friendly`, so the shop is probed for every aimed power in exact mode (fast mode trusts the projection).
    for (let b = 0; b < Math.min(B, board.length); b++) propose(idx('POWER', base + 1 + b), true, aimed);
    for (let s = 0; s < Math.min(S, shop.length); s++) propose(idx('POWER', base + 1 + B + s), true, t === 'friendlyOrShop' ? true : t === 'friendly' ? 'fast' : false);
    for (let c = 0; c < COMMISSIONS.length; c++) propose(idx('POWER', base + 1 + B + S + c), true, t === 'commission');
    for (let f = 0; f < FLASH.length; f++) propose(idx('POWER', base + 1 + B + S + COMMISSIONS.length + f), true, t === 'flashPick');
  }
  const held = heldEquipment(run);
  if (held.length) {
    for (let e = 0; e < Math.min(E, held.length); e++) propose(idx('EQUIP_SELECT', e), true);
    // Using: only the SELECTED Equipment with a charge and the Gold, aimed where the one aim rule allows
    // (`equipmentAimTargets`, carried on the projection as `aimUids`).
    const sel = botEquipmentOf(run).find((e) => e.selected && e.charges > 0 && e.cost <= gold);
    if (sel) {
      propose(idx('EQUIP_USE'), true, sel.targetMode === 'none' ? true : 'fast');
      for (let b = 0; b < Math.min(B, board.length); b++) propose(idx('EQUIP_USE_BOARD', b), true, sel.targetMode === 'friendly' && sel.aimUids.includes(board[b]!.uid) ? true : 'fast');
      for (let s = 0; s < Math.min(S, shop.length); s++) propose(idx('EQUIP_USE_SHOP', s), true, sel.targetMode === 'shop' && sel.aimUids.includes(shop[s]!.uid) ? true : 'fast');
    }
  }
  return { mask, proposed, probes };
}

export const MASK_NOTES = { NO_OP_EXCLUDED };
