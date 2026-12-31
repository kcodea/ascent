/**
 * QUEST, THE MINION KEYWORD (owner design 2026-11-25; rulings confirmed 2026-11-29).
 *
 * NOT the run-level quests (`QUEST_DEFS`, `activeQuests`, hero quests, the `journey` counter). A Quest MINION carries
 * `CardDef.quest`: one goal counted per board instance, one reward per completion. Everything here is named
 * `minionQuest*` so the two systems never get confused. Rules as built: docs/GAME-RULES.md, "Quest (minion keyword)".
 *
 * The run half has three jobs, each one function:
 *  - `syncMinionQuests`   ARMS a Quest minion when it enters the board (progress 0, its rolled type), at the action
 *                         boundary. Until then it does not count, so its own play / Shout / arrival buffs never do.
 *  - `tickMinionQuests`   COUNTS, called from the one place each event already happens (the play chokepoint, the sale
 *                         settle, `spendGold`, the Ruby mint, the Consume sites, the Shout / Shop Rally fire counters,
 *                         Start of Turn). `tickMinionQuestBuffed` is the same for `addBuff`, which has no run in hand.
 *  - `settleMinionQuests` PAYS every Quest whose counter is full: an `evolve` at once, in any phase; every other
 *                         reward only while the Shop is open (a Quest filled at End of Turn or in a fight is paid at
 *                         the start of the next Shop, as its own Start of Turn beat).
 *  - `startOfTurnMinionQuests` RESETS a completed Quest at the next Start of Turn so it can complete again (owner
 *                         2026-12-19). An EVOLVE minion (`isEvolveMinion`: reward `evolve`) shares the counter but is
 *                         not a Quest: it never resets and Questie skips it. Bounty Board names Evolves on its own, so it pays for both.
 * Combat counts its own goals in `simulate.ts` (`tickMinionQuests` there) and reports each body's counter back
 * (`CombatResult.playerMinionQuests`); `carryBackMinionQuests` writes it onto the board card.
 */
import { minionQuestTribe, minionQuestDefOf, makeRng, isQuestMinion } from '@game/core';
import type { CardDef, MinionQuestDef, MinionQuestGoal, MinionQuestReward, Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { procRuneId, type BoardCard, type RunState } from './state';
import { CONFIG, hasTier7Access } from './config';
import { addBuff, applyRunShopBuff, conjureToHand, gainGold, grantMinionToHandOrBoard, hasBattlecry, hasDeathrattle, isTribe, queueDiscover, summonTokenShop } from './recruit';
import { legalRandomMinionPool } from './cardPool';
import { currentCollector } from './activeCollector';
import { storyQuest } from './story';

/** The Quest this board / hand card is on: the one it rolled (Fable), else its def's. */
export function minionQuestOf(card: Pick<BoardCard, 'cardId' | 'minionQuestRolled'>): MinionQuestDef | undefined {
  return minionQuestDefOf(CARD_INDEX[card.cardId], card);
}

/** Is this copy counting right now? Armed for THIS instance (a copy carries another uid) and not yet paid. */
export function minionQuestArmed(card: BoardCard): boolean {
  return card.minionQuestOwner === card.uid && !card.minionQuestDone && !!minionQuestOf(card);
}

/** Does this card's Quest count "minions of its type" (an `ownType` goal: Triple Seeker)? */
const hasOwnTypeQuest = (cardId: string): boolean => {
  const goal = CARD_INDEX[cardId]?.quest?.goal;
  return goal?.kind === 'play' && !!goal.ownType;
};

/** The types an `ownType` Quest rolls from: the run's types, never neutral. The ONE pool (show-up roll and reset re-roll). */
const ownTypePool = (state: RunState): Tribe[] => state.tribes.filter((t) => t !== 'neutral');

/**
 * "HAS A RANDOM TYPE EVERY TIME IT SHOWS UP" (Triple Seeker, owner 2026-11-29): an `ownType` Quest's type is rolled
 * the moment the card SHOWS UP, not when it enters the board, so the Shop card already prints which type it wants
 * and the player sees it before buying. Every Shop offer, hand card and board card of such a card that has no type yet
 * rolls one from the run's types on the run cursor (Shop row first, then hand, then board, each left to right). The
 * buy carries the offer's type onto the minion (`minionQuestTribe`), and it stays through hand and board. A card that
 * arrives another way (a Discover, a grant) rolls here at the same action boundary. A card that already has a type is
 * not re-rolled here (only a Quest reset re-rolls it, `resetMinionQuests`); a fresh Shop offer of the same card is another showing and rolls its own. O(shop + hand + board).
 */
export function syncMinionQuestTypes(state: RunState): void {
  // FABLE: a copy that is on no Quest yet starts the adventure picked.
  if (state.story?.picked !== undefined) for (const c of [...state.hand, ...state.board]) if (c.cardId === 'pip' && c.minionQuestRolled?.reward.kind !== 'evolve') c.minionQuestRolled = storyQuest(state.story.offers[state.story.picked]!);
  const pool = ownTypePool(state);
  if (pool.length === 0) return;
  let rng: ReturnType<typeof makeRng> | undefined;
  const roll = (c: { cardId: string; minionQuestTribe?: Tribe }): void => {
    if (c.minionQuestTribe || !hasOwnTypeQuest(c.cardId)) return;
    rng ??= makeRng(state.rngCursor);
    c.minionQuestTribe = pool[rng.int(pool.length)]!;
  };
  for (const o of state.shop) roll(o);
  for (const c of state.hand) roll(c);
  for (const c of state.board) roll(c);
  if (rng) state.rngCursor = rng.state();
}

/** Arm every Quest minion that entered the board since the last boundary: progress 0 and the paid mark cleared. An
 *  `ownType` goal keeps the type the card rolled when it showed up (`syncMinionQuestTypes`, which also runs here so a
 *  card that reached the board with no type gets one). A card already armed (or a Gilded one a triple stamped) is left
 *  alone, so progress persists across turns and fights. O(board). */
export function syncMinionQuests(state: RunState): void {
  syncMinionQuestTypes(state);
  for (const card of state.board) {
    const q = minionQuestOf(card);
    if (!q || card.minionQuestOwner === card.uid) continue;
    card.minionQuestOwner = card.uid;
    card.minionQuestProgress = 0;
    card.minionQuestTypes = undefined;
    card.minionQuestDone = undefined;
    if (!hasOwnTypeQuest(card.cardId)) card.minionQuestTribe = undefined;
  }
  readStateGoals(state);
}

/**
 * THE TALLY TICKS ON ITS BEAT (owner 2026-12-03: "I'm pretty sure some of our cascades evolve minions also aren't
 * tracking data in real time and we definitely need them to. That is our standard is real time updating.",
 * R-MINIONQUEST-TALLY-02). Every count also logs a `counterChanged` consequence named `minionQuest:<uid>` into the
 * resolution's presentation batch, attributed to whatever trigger counted it. The End of Turn presentation renders the
 * board as it was BEFORE End of Turn and layers each delivered consequence on at its beat, so without this a Quest
 * tally sat on its old number through every End of Turn beat and jumped at the commit. A no-op when no collector is
 * active (bots, sims, a plain `reduce`). The prefix is the one name the screen reads (`questTallyDeltasOf`).
 *
 * ONLY INSIDE A TRIGGER SCOPE (R-MINIONQUEST-TALLY-03). A count made by the player's own action (a sale, a play, Gold
 * spent) or by the settle after a fight runs under no trigger, so it has no beat to ride: the screen shows the new
 * number from the committed state at once. Logged there it was an orphan consequence, which beat conservation refuses
 * (found the day Cascades became the default set of the sweep, 2026-12-14).
 */
export const MINION_QUEST_COUNTER = 'minionQuest:';
function logMinionQuestTick(card: BoardCard, n: number): void {
  const collector = currentCollector();
  if (!collector.enabled || !collector.inScope()) return;
  collector.emit({ type: 'counterChanged', counter: `${MINION_QUEST_COUNTER}${card.uid}`, amount: n, valueAfter: card.minionQuestProgress ?? 0 });
}

/**
 * Goal kinds whose count the FIGHT already made (R-MINIONQUEST-RUBIES-01). A Ruby won in combat counts on its
 * `onGetRuby` signal mid-fight (simulate.ts), and the counter comes home through `carryBackMinionQuests`; the
 * settle's real mint of that same Ruby must not count it a second time. Held only around those settle mints.
 */
const heldKinds = new Set<MinionQuestGoal['kind']>();
export function withMinionQuestKindHeld<T>(kind: MinionQuestGoal['kind'], fn: () => T): T {
  const was = heldKinds.has(kind);
  heldKinds.add(kind);
  try { return fn(); } finally { if (!was) heldKinds.delete(kind); }
}

/**
 * Count `n` of `kind` for every armed Quest minion on the board. `isType` answers "is the counted minion (the one
 * played / sold) this type?" for a goal that names one; `exceptUid` is the body the event is about (a minion never
 * counts its own play). Counting only: nothing is paid here (see `settleMinionQuests`). O(board).
 */
export function tickMinionQuests(
  state: RunState,
  kind: MinionQuestGoal['kind'],
  n = 1,
  isType?: (tribe: Tribe) => boolean,
  exceptUid?: string,
  tier = 0,
): void {
  if (n <= 0 || heldKinds.has(kind)) return;
  for (const card of state.board) {
    if (card.uid === exceptUid || !minionQuestArmed(card)) continue;
    const q = minionQuestOf(card)!;
    if (q.goal.kind !== kind || (kind === 'turns' && card.minionQuestDied)) continue;
    if (q.goal.kind === 'playEither' && isType && !q.goal.tribes.some(isType)) continue;
    if (q.goal.kind === 'playTier' && tier < q.goal.minTier) continue;
    const want = minionQuestTribe(q.goal, card.minionQuestTribe);
    if (want === false || (want !== undefined && isType && !isType(want))) continue;
    card.minionQuestProgress = (card.minionQuestProgress ?? 0) + n;
    logMinionQuestTick(card, n);
  }
}

/** A minion was PLAYED: every goal that counts one (any, by type, by Tier, Gilded). */
export function tickMinionQuestPlay(state: RunState, played: BoardCard): void {
  tickMinionQuests(state, 'play', 1, minionQuestTypeOf(played), played.uid);
  tickMinionQuests(state, 'playEither', 1, minionQuestTypeOf(played), played.uid);
  tickMinionQuests(state, 'playTier', 1, undefined, played.uid, CARD_INDEX[played.cardId]?.tier ?? 0);
  for (const card of state.board) { // "play minions of N different types": an every-type minion adds one still missing
    if (card.uid === played.uid || !minionQuestArmed(card) || minionQuestOf(card)!.goal.kind !== 'playTypes') continue;
    const seen = card.minionQuestTypes ?? [];
    const missing = state.tribes.filter((t) => t !== 'neutral' && !seen.includes(t) && isTribe(played, t));
    const add = CARD_INDEX[played.cardId]?.universalTribe || played.allTribes ? missing.slice(0, 1) : missing;
    if (add.length === 0) continue;
    card.minionQuestTypes = [...seen, ...add];
    card.minionQuestProgress = card.minionQuestTypes.length;
    logMinionQuestTick(card, add.length);
  }
  const def = CARD_INDEX[played.cardId];
  if (def && hasBattlecry(def)) tickMinionQuests(state, 'playShout', 1, undefined, played.uid);
  if (def && hasDeathrattle(def)) tickMinionQuests(state, 'playEcho', 1, undefined, played.uid);
  if (played.golden) tickMinionQuests(state, 'playGilded', 1, undefined, played.uid);
}

/** The goals that are a STATE, not a count: "reach Shop Tier N" (the Tier you have), "have a minion with N Attack" (the
 *  most any of your minions has had), "buy N cards in one turn" (this turn's buys, so it starts over each turn), "N
 *  total Attack", "a minion with N Health", "N minions of the same type" (the most your board has had at once). */
function readStateGoals(state: RunState): void {
  for (const c of state.board) {
    if (!minionQuestArmed(c)) continue;
    const kind = minionQuestOf(c)!.goal.kind;
    if (kind === 'shopTier') c.minionQuestProgress = Math.max(c.minionQuestProgress ?? 0, state.tier);
    else if (kind === 'haveAttack') c.minionQuestProgress = Math.max(c.minionQuestProgress ?? 0, ...state.board.map((b) => b.attack));
    else if (kind === 'haveHealth') c.minionQuestProgress = Math.max(c.minionQuestProgress ?? 0, ...state.board.map((b) => b.health));
    else if (kind === 'teamAttack') c.minionQuestProgress = Math.max(c.minionQuestProgress ?? 0, state.board.reduce((n, b) => n + b.attack, 0));
    else if (kind === 'sameType') c.minionQuestProgress = Math.max(c.minionQuestProgress ?? 0, ...state.tribes.filter((t) => t !== 'neutral').map((t) => state.board.filter((b) => isTribe(b, t)).length));
    else if (kind === 'buyInTurn' && state.phase === 'recruit') c.minionQuestProgress = state.cardsBoughtThisTurn ?? 0;
  }
}

/** `addBuff`'s half: a stat gain landed on `card`. Counts one toward its own "buff this minion N times" Quest. */
export function tickMinionQuestBuffed(card: BoardCard): void {
  if (!minionQuestArmed(card) || minionQuestOf(card)!.goal.kind !== 'buffed') return;
  card.minionQuestProgress = (card.minionQuestProgress ?? 0) + 1;
  logMinionQuestTick(card, 1);
}

/** `fireOnRubyPlayed`'s half: `rubies` Rubies were just CAST on `card` (any source; never a bounce hop). Counts them
 *  toward its own "cast N Rubies on this" Quest (Little Batty). */
export function tickMinionQuestRubyOnSelf(card: BoardCard, rubies: number): void {
  if (rubies <= 0 || !minionQuestArmed(card) || minionQuestOf(card)!.goal.kind !== 'rubyOnSelf') return;
  card.minionQuestProgress = (card.minionQuestProgress ?? 0) + rubies;
  logMinionQuestTick(card, rubies);
}

/**
 * EVOLVE a board card into `into`, keeping everything it has earned: stats, buffs, Gilded, keywords. Only the identity
 * changes, and the new form's printed keywords are added (the same rule combat's `ascendMinion` applies). The ONE
 * run-side evolve: Tara's ascend at settle and a Quest's `evolve` reward both call it. Its Quest state is cleared, so a
 * form with a Quest of its own starts that one from 0 at the next boundary.
 */
export function evolveBoardCard(card: BoardCard, into: string): boolean {
  const def: CardDef | undefined = CARD_INDEX[into];
  if (!def || card.cardId === into) return false;
  card.cardId = into;
  card.tribe = def.tribe;
  for (const k of def.keywords) if (!card.keywords.includes(k)) card.keywords = [...card.keywords, k];
  card.minionQuestProgress = undefined;
  card.minionQuestTypes = undefined;
  card.minionQuestDone = undefined;
  card.minionQuestTribe = undefined;
  card.minionQuestRolled = undefined;
  card.minionQuestOwner = undefined;
  return true;
}

/** BOUNTY BOARD's Gold per completed Quest or Evolve, per copy of the rune held. */
export const BOUNTY_BOARD_GOLD = 3;

/**
 * BOUNTY BOARD (Cascades Basic rune): "When you complete a Quest or a minion Evolves, gain 3 Gold." Paid at the one
 * place both settle (`settleMinionQuests`), once per completion or Evolve (a Gilded minion still pays once), times the
 * copies of the rune held. An Evolve pays because the rune NAMES it (owner 2026-12-27, R-BOUNTY-EVOLVE-01); an Evolve
 * minion is still not a Quest (R-EVOLVE-NOT-QUEST-01). A Quest that resets and completes again pays again. With the
 * Shop open the Gold arrives now. At End of Turn or after a fight (only an `evolve` settles then) it is banked for the
 * start of the next Shop (`bonusEmbersNextTurn`, the next-turn Gold channel).
 */
export function payBountyBoard(state: RunState, shopOpen: boolean): void {
  if (!state.questFlags?.runeBountyBoard) return;
  const gold = BOUNTY_BOARD_GOLD * Math.max(1, state.flagCopies?.runeBountyBoard ?? 1);
  procRuneId(state, 'rune_bounty_board');
  if (shopOpen) gainGold(state, gold);
  else state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + gold;
}

export interface MinionQuestSettleOpts {
  /** Is the Shop open? Only then are the non-evolve rewards paid; otherwise they stay due. */
  shop: boolean;
  /** Grant one Triple Reward (the reducer's one Triple Reward path, passed in so this module never forks it). */
  tripleReward: (state: RunState) => void;
  /** Run one completion as its own beat (Start of Turn wraps it in `recordSotBeat`). Default: run it inline. */
  wrap?: (card: BoardCard, pay: () => void) => void;
  /** The fight already showed these (its settle): pay them, but do not stamp `minionQuestFx`. Leaving a fight before its
   *  settle commits the settle and the next Shop together, so a stamp here put the OLD card back on screen (R-EVOLVE-ART-01). */
  shown?: boolean;
}

/** Each reward kind is one small named resolver. `g` = 2 for a Gilded Quest minion, else 1. */
const REWARDS: { [K in MinionQuestReward['kind']]: (state: RunState, card: BoardCard, reward: Extract<MinionQuestReward, { kind: K }>, g: number, opts: MinionQuestSettleOpts) => void } = {
  /** Get the named card. A Gilded Quest minion gives GILDED copies, one per plain copy, never double the count
   *  (owner 2026-11-29). A spell has no Gilded form, so a Gilded source doubles its count instead. Never lost to a
   *  full hand (the earned-reward rule). */
  card: (state, _card, reward, g) => {
    const def = CARD_INDEX[reward.cardId];
    if (!def) return;
    const gildable = !def.spell && !def.ruby;
    const copies = (reward.count ?? 1) * (gildable ? 1 : g);
    for (let i = 0; i < copies; i++) grantMinionToHandOrBoard(state, def, gildable && g > 1, true);
  },
  /** Discover a minion: an exact tier (or the Shop tier), or a tier range `minTier`..`tier` whatever the Shop tier
   *  (Pack Mother), optionally one tribe. Gilded: twice as many Discovers. */
  discover: (state, _card, reward, g) => {
    const range = reward.tier !== undefined && reward.minTier !== undefined;
    // "The tier above you" (Time Capsule): read when it PAYS, capped at the run's top tier (6, or 7 with Tier 7 access).
    const above = reward.aboveShopTier !== undefined ? Math.min(state.tier + reward.aboveShopTier, hasTier7Access(state) ? 7 : CONFIG.maxTier) : undefined;
    for (let i = 0; i < (reward.count ?? 1) * g; i++) {
      // White Belt Walter (owner 2026-12-15): "Discover a Spell and Minion". The spell first, then the minion.
      if (reward.withSpell) queueDiscover(state, { kind: 'spell' });
      queueDiscover(state, {
        kind: 'minion',
        tier: above ?? reward.tier ?? state.tier,
        ...(above !== undefined ? { exactTier: above } : range ? { minTier: reward.minTier, maxTier: reward.tier } : reward.tier !== undefined ? { exactTier: reward.tier } : {}),
        ...(reward.tribe ? { tribe: reward.tribe } : {}),
      });
    }
  },
  /** Become the named form (stats, buffs and keywords kept). Paid in any phase. */
  evolve: (_state, card, reward) => { evolveBoardCard(card, reward.into); },
  /** "Give minions in the Shop +A/+H": the permanent Shop channel (this row and every later offer). Gilded doubles. */
  shopBuff: (state, card, reward, g) => {
    applyRunShopBuff(state, reward.attack * g, reward.health * g, CARD_INDEX[card.cardId]?.name ?? card.cardId, card.cardId);
  },
  /** +max Gold, above the cap (`maxGoldBonus`, the Coffers / Gold Font channel). Gilded doubles. */
  maxGold: (state, _card, reward, g) => { state.maxGoldBonus = (state.maxGoldBonus ?? 0) + reward.amount * g; },
  /** Gold now (a Quest reward is only paid with the Shop open). Gilded doubles. */
  gold: (state, _card, reward, g) => { gainGold(state, reward.amount * g); },
  /** Discover a Shop spell. Gilded: two Discovers. */
  discoverSpell: (state, _card, _reward, g) => { for (let i = 0; i < g; i++) queueDiscover(state, { kind: 'spell' }); },
  /** Gilligan: your board minions get the CURRENT grant (`boardBuffImproveGrant`), then the run's tally for this card
   *  goes up, so the next payout of this card (another copy, or this one reset by Again!) gives `improve` more. Gilded
   *  doubles the grant and counts as two improvements. */
  boardBuffImprove: (state, card, reward, g) => {
    const { attack, health } = boardBuffImproveGrant(reward, state.questBuffImprove?.[card.cardId] ?? 0, g);
    const source = CARD_INDEX[card.cardId]?.name ?? card.cardId;
    for (const c of state.board) addBuff(c, source, attack, health);
    (state.questBuffImprove ??= {})[card.cardId] = (state.questBuffImprove[card.cardId] ?? 0) + g;
  },
  /** "Get a random Shout minion" (Eugie, Season 1): `count` random minions of the class from the run's legal random
   *  pool, at or below your Shop tier, on the run cursor (`conjureToHand`). Never lost to a full hand (the
   *  earned-reward rule). Gilded doubles the count. */
  randomMinion: (state, _card, reward, g) => {
    const pool = legalRandomMinionPool(state, { maxTier: state.tier }).filter((c) => reward.filter === 'shout' && hasBattlecry(c));
    conjureToHand(state, pool, (reward.count ?? 1) * g, true);
  },
  /** "Summon 3 Skeletons" (Chelsea Grin, Season 1): `count` copies of the token beside the Quest minion, through the shop's
   *  one summon path (a full board Overflows each one that has no room). A Gilded Quest minion summons twice as many
   *  plain copies, never Gilded ones (owner 2026-12-23, R-MINIONQUEST-SUMMON-01). */
  summon: (state, card, reward, g) => {
    for (let i = 0; i < (reward.count ?? 1) * g; i++) summonTokenShop(state, reward.cardId, card.uid);
  },
  /** What the game gives for a triple: the reducer's one Triple Reward grant. Gilded doubles. */
  tripleReward: (state, _card, reward, g, opts) => { for (let i = 0; i < (reward.count ?? 1) * g; i++) opts.tripleReward(state); },
};

/** A `boardBuffImprove` Reward's grant after `steps` earlier payouts: (base + improve x steps) x Gilded. The ONE formula,
 *  read by the payout and by the card text. */
export function boardBuffImproveGrant(reward: Extract<MinionQuestReward, { kind: 'boardBuffImprove' }>, steps: number, g: number): { attack: number; health: number } {
  return { attack: (reward.attack + reward.improve * steps) * g, health: (reward.health + reward.improve * steps) * g };
}

/**
 * Pay every board Quest whose counter is full. One time each: an `evolve` swaps the card (and clears its Quest state),
 * every other reward stamps `minionQuestDone`. With the Shop closed only the evolves resolve; the rest stay due and
 * are paid by the next call that has the Shop open. Stamps `minionQuestFx` for the screen. O(board).
 */
export function settleMinionQuests(state: RunState, opts: MinionQuestSettleOpts): void {
  readStateGoals(state);
  const done: NonNullable<RunState['minionQuestFx']> = [];
  for (const card of [...state.board]) {
    if (!minionQuestArmed(card)) continue;
    const q = minionQuestOf(card)!;
    if ((card.minionQuestProgress ?? 0) < q.goal.count) continue;
    const reward = q.reward;
    if (reward.kind !== 'evolve' && !opts.shop) continue;
    const pay = (): void => {
      if (reward.kind !== 'evolve') card.minionQuestDone = true; // marked first: a reward can never pay itself again
      (REWARDS[reward.kind] as (s: RunState, c: BoardCard, r: MinionQuestReward, g: number, o: MinionQuestSettleOpts) => void)(state, card, reward, card.golden ? 2 : 1, opts);
    };
    // Bounty Board pays for a completed Quest and for an Evolve alike (owner 2026-12-27, R-BOUNTY-EVOLVE-01).
    const complete = (): void => { pay(); payBountyBoard(state, opts.shop); };
    const from = card.cardId;
    if (opts.wrap) opts.wrap(card, complete); else complete();
    done.push({ uid: card.uid, cardId: card.cardId, reward: reward.kind, ...(reward.kind === 'evolve' ? { from } : {}) });
  }
  if (done.length > 0 && !opts.shown) {
    state.minionQuestFx = done;
    state.minionQuestFxSeq = (state.minionQuestFxSeq ?? 0) + 1;
  }
}

/** A fight's counters land on the board cards that fought (`CombatResult.playerMinionQuests`). The counter only ever
 *  moves forward, and a card that left the board, was copied over, or already paid is skipped. */
export function carryBackMinionQuests(state: RunState, carried: readonly { sourceUid: string; progress: number; died?: true }[] | undefined): void {
  for (const { sourceUid, progress, died } of carried ?? []) {
    const card = state.board.find((c) => c.uid === sourceUid);
    if (!card || !minionQuestArmed(card)) continue;
    card.minionQuestProgress = Math.max(card.minionQuestProgress ?? 0, progress);
    if (died) card.minionQuestDied = true;
  }
}

/** Start of Turn: every armed Quest minion on the board that did not die in the last combat has survived one more turn
 *  (`turns` goals; owner 2026-12-15, R-MINIONQUEST-SURVIVE-01). One that died keeps its count and tries again next turn. */
export function tickMinionQuestTurns(state: RunState): void {
  tickMinionQuests(state, 'turns', 1);
  for (const card of state.board) if (card.minionQuestDied) card.minionQuestDied = undefined;
}

/**
 * A QUEST RESETS (owner 2026-12-19, R-MINIONQUEST-RESET-01): "after completing, the Quest resets at the start of the next
 * turn". Each listed board card whose Quest has PAID counts from 0 again and can complete again. Only a QUEST minion: an
 * Evolve minion never resets (it is its new form by then). Nothing it did between completing and this reset carries
 * over (R-MINIONQUEST-OVERFLOW-01): a paid Quest is not armed, so it counted nothing in the meantime, and an overshoot
 * past the goal is dropped here. An `ownType` Quest (Triple Seeker) RE-ROLLS its type from the same pool, on the run
 * cursor; the same type can come up twice in a row (R-MINIONQUEST-REROLL-01). O(cards).
 */
export function resetMinionQuests(state: RunState, cards: readonly BoardCard[]): void {
  let rng: ReturnType<typeof makeRng> | undefined;
  for (const card of cards) {
    if (card.minionQuestOwner !== card.uid || !card.minionQuestDone) continue;
    if (!isQuestMinion(CARD_INDEX[card.cardId])) continue;
    card.minionQuestProgress = 0;
    card.minionQuestTypes = undefined;
    card.minionQuestDone = undefined;
    if (hasOwnTypeQuest(card.cardId)) {
      const pool = ownTypePool(state);
      if (pool.length === 0) continue;
      rng ??= makeRng(state.rngCursor);
      card.minionQuestTribe = pool[rng.int(pool.length)]!;
    }
  }
  if (rng) state.rngCursor = rng.state();
}

/**
 * THE START OF TURN QUEST PASS, in one order (the reducer calls only this):
 *  1. RESET every Quest that completed and paid before this turn (in the last Shop), so it counts this Start of Turn.
 *  2. Note every Quest a fight or End of Turn FILLED that is still unpaid: it completed before this turn too.
 *  3. Count "survive N turns" (`tickMinionQuestTurns`).
 *  4. PAY every full Quest as its own Start of Turn beat (`settleMinionQuests`), Bounty Board included.
 *  5. RESET the Quests from step 2, now paid, so they count from 0 this turn. A Quest that step 3 filled completed THIS
 *     turn and stays complete until the next Start of Turn.
 */
export function startOfTurnMinionQuests(state: RunState, opts: MinionQuestSettleOpts): void {
  resetMinionQuests(state, [...state.board, ...state.hand]); // a paid Gilded copy a triple made may wait in hand
  const filledBefore = state.board.filter((c) => {
    if (!minionQuestArmed(c)) return false;
    const def = CARD_INDEX[c.cardId];
    return isQuestMinion(def) && (c.minionQuestProgress ?? 0) >= minionQuestOf(c)!.goal.count;
  });
  tickMinionQuestTurns(state);
  settleMinionQuests(state, opts);
  resetMinionQuests(state, filledBefore);
}

/**
 * A triple of Quest minions: the Gilded card starts at the progress of the furthest copy that is still UNFINISHED (and
 * that copy's rolled type). A copy that already paid is skipped (owner 2026-12-25: a complete one and one that is 1 away
 * make a Gilded one that is 1 away), and a copy that never stood on the board is an unfinished one at 0. Only when EVERY
 * copy had paid is the Gilded one complete; like any paid Quest it then resets at the next Start of Turn
 * (`startOfTurnMinionQuests`, owner 2026-12-19). Stamped for the new card's own uid, so it
 * keeps the progress while it waits in hand and counts again once it is on the board.
 */
export function minionQuestGildCarry(def: CardDef, combined: readonly BoardCard[], goldenUid: string): Partial<BoardCard> {
  if (!def.quest) return {};
  // a copy that never stood on the board has no progress of its own (0), and has not paid
  const progressOf = (c: BoardCard): number => (c.minionQuestOwner === c.uid ? c.minionQuestProgress ?? 0 : 0);
  const paidCopy = (c: BoardCard): boolean => c.minionQuestOwner === c.uid && !!c.minionQuestDone;
  const paid = combined.length > 0 && combined.every(paidCopy);
  let best: BoardCard | undefined;
  for (const c of combined) {
    if (!paid && paidCopy(c)) continue;
    if (!best || progressOf(c) > progressOf(best)) best = c;
  }
  return {
    minionQuestOwner: goldenUid,
    minionQuestProgress: best ? progressOf(best) : 0,
    ...(paid ? { minionQuestDone: true } : {}),
    ...(best?.minionQuestTribe ? { minionQuestTribe: best.minionQuestTribe } : {}),
    ...(best?.minionQuestRolled ? { minionQuestRolled: best.minionQuestRolled } : {}),
  };
}

/** What a combat `BoardMinion` / a board snapshot carries for this card: the counter, the paid mark and the rolled
 *  type, only for an instance that owns its progress (`minionQuestOwner`; a copy that never armed carries nothing, so
 *  it does not track in a fight). `{}` for a card with no Quest. Combat decides from these who counts. */
export function minionQuestCombatFields(card: BoardCard): { minionQuestProgress?: number; minionQuestDone?: boolean; minionQuestTribe?: Tribe; minionQuestRolled?: MinionQuestDef } {
  if (card.minionQuestOwner !== card.uid) return {};
  return {
    minionQuestProgress: card.minionQuestProgress ?? 0,
    ...(card.minionQuestDone ? { minionQuestDone: true } : {}),
    ...(card.minionQuestTribe ? { minionQuestTribe: card.minionQuestTribe } : {}),
    ...(card.minionQuestRolled ? { minionQuestRolled: card.minionQuestRolled } : {}),
  };
}

/** The `isType` predicate for a counted board / hand card (All-types bodies, added tribes and Rune of Unity count). */
export const minionQuestTypeOf = (card: BoardCard) => (tribe: Tribe): boolean => isTribe(card, tribe);
