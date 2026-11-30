import { CARD_INDEX } from '@game/content';
import type { BoardMinion, Keyword } from '@game/core';
import type { BotCardView, BotVisibleState } from './types';
import { fightScore } from './fightScore';
import { boardStrength } from '../boardModel';
import { predictWinsAfter } from '../runModel';
import { activeGrowth, growthTermOf } from './growth';

/**
 * STATE EVALUATION — decomposed, normalized, and explainable.
 *
 * Every component is normalized to roughly [-1, 1.5] BEFORE weighting. Adding raw Attack to raw Gold to a
 * probability produces a number that moves for reasons nobody can name, and tuning it is guesswork; keeping the
 * components on one scale means a weight change means what it says.
 *
 * This is the v1 evaluator. It scores what is directly visible — board strength, economy, tier, survival — and
 * deliberately does NOT model packages or synergy yet; that is Ticket 3, and bolting a half-guessed version in
 * here would make both harder to tune. The gap it leaves is real and known: it will happily sell a Kennelmaster
 * whose value is in what it enables rather than its stats.
 */

export interface EvaluationBreakdown {
  /**
   * How the board actually PERFORMS, measured by fighting with it rather than inferred from its stats.
   * Replaces the three proxies that used to stand in for it (raw power, width, a keyword value table).
   */
  fightStrength: number;
  /** Predicted Elo of the board, from the model fit against real player boards. */
  learnedStrength: number;
  /** Board meanTier against the human curve — the single largest measured gap (bot 1.73 vs human 4.21 @ w10). */
  tierDensity: number;
  /** Largest-tribe share of the board. Humans hold 0.56-0.67 from wave 7; our bots sat at 0.33-0.35. */
  tribeFocus: number;
  /** Non-golden duplicates held across board+hand — each pair is two-thirds of a triple. */
  pairsHeld: number;
  /**
   * AN UNOPENED DISCOVER: a golden minion still in hand (its Triple Reward spell arrives when it is played), a
   * Discover spell in hand (the Triple Reward itself, or any spell that discovers), or a Discover offer the run
   * is blocked on. Each is a card from the tier above that the fight-grounded terms cannot see at all — a triple
   * pulls two bodies OFF the board to make one golden, so `fightStrength` reads the combine as a plain loss.
   * Measured 2026-09-15: without this term the depth-1 pilot bought a filler body over the third copy of a
   * triple at wave 1.
   */
  tripleReady: number;
  /** Learned prediction of wins still to come, from mass self-play vs the real pool (`bot:learn`). */
  futureWins: number;
  boardPower: number;
  economy: number;
  tierProgress: number;
  handValue: number;
  survivalUrgency: number;
  wastedGoldPenalty: number;
  /**
   * B4 (balance roadmap): a STRATEGY PRIOR — the strategist pilot's line affinity (card / rune / tier timing),
   * supplied through `withEvaluationPrior` for the duration of one decision. Zero unless a prior is installed,
   * and weighted ZERO in the shipped config, so the generalist's numbers never move. Engine outcomes (the fight
   * terms) stay the dominant term by construction: a prior is capped at a few utility points.
   */
  prior: number;
  /**
   * B6 (balance roadmap): ENGINE GROWTH — what the board will GENERATE next turn, MEASURED by running the engine
   * forward on a private clone through one scripted turn (`growth.ts`), net of the bodies bought, relative to a
   * healthy board at this wave and credited by the turns left. Zero unless a `withGrowth` scope is installed
   * (the strategist installs one per decision at its `growthWeight`); weighted ZERO in the shipped config.
   */
  growth: number;
  total: number;
}

/** A prior over the visible state, in the evaluator's normalized scale (roughly [-1.5, 1.5]). */
export type EvaluationPrior = (v: BotVisibleState) => number;
let ACTIVE_PRIOR: EvaluationPrior | null = null;
let ACTIVE_PRIOR_WEIGHT = 0;
/**
 * Run `fn` with `prior` installed at `weight`. Scoped (restored on exit, exceptions included) so a pilot's search
 * sees its prior everywhere `evaluate()` is called — `pilotSearch`, sampled futures, positioning — and nothing
 * outside the call does. Synchronous by design: the planning boundary never yields mid-decision.
 */
export function withEvaluationPrior<T>(prior: EvaluationPrior, weight: number, fn: () => T): T {
  const prevPrior = ACTIVE_PRIOR;
  const prevWeight = ACTIVE_PRIOR_WEIGHT;
  ACTIVE_PRIOR = prior;
  ACTIVE_PRIOR_WEIGHT = weight;
  try {
    return fn();
  } finally {
    ACTIVE_PRIOR = prevPrior;
    ACTIVE_PRIOR_WEIGHT = prevWeight;
  }
}

export interface EvaluationConfig {
  version: 1;
  weights: Omit<EvaluationBreakdown, 'total'>;
  /** Below this fraction of starting health, survival starts dominating. */
  dangerHealthFraction: number;
  /** Threat archetypes fought per evaluation. The cost/accuracy dial: 5 costs ~0.19ms, 2 costs ~0.06ms. */
  fightPanelSize: number;
}

export const EVALUATION_CONFIG_V1: EvaluationConfig = {
  version: 1,
  weights: {
    // Fighting carries most of the board's value now. `boardPower` survives at a small weight purely as a
    // tiebreaker between boards the panel cannot separate — at low waves everything loses to everything, and
    // without it the search has no reason to prefer a bigger wipe-out to a smaller one.
    // Split between the two board signals. `fightStrength` fights the PROCEDURAL curve, which is exactly the
    // distribution our bots were over-fitting: raw stats explain a synthetic board's strength almost perfectly
    // (r 0.88-0.94 at every wave) and a human board's badly once it gets going (0.37 at waves 10-12).
    // `learnedStrength` is fit against real player boards rated by fighting each other, so it is the only term
    // that has ever seen what a good human board looks like.
    fightStrength: 26,
    learnedStrength: 12,
    // The shape terms are DELIBERATELY ZERO. They were added because bot boards measurably lack the human
    // signature (meanTier 1.73 vs 4.21, concentration 0.35 vs 0.65 at wave 10) — and then `npm run bot:tune`
    // measured every weighting of them as HARMFUL: 3.15 wins with the hand-picked weights against 4.50 with
    // zeros, tier-only 4.15, focus-only 2.20. Optimizing the visible signature of good boards is not the same
    // as optimizing the boards; the gain came from the replacement macros in search.ts instead. The terms stay
    // computed (weight 0 costs nothing) so the tuner and future personas can reach them.
    tierDensity: 0,
    tribeFocus: 0,
    pairsHeld: 0,
    // A golden in hand is a fielded double body plus a tier-up Discover — see the breakdown's note. Weighted
    // beside `tierProgress`: taking the triple must beat holding two 1/1s on the board through one fight.
    tripleReady: 10,
    // ZERO, MEASURED. The learned run-state value was fit on 61,020 end-of-turn states from 6,000 self-play
    // runs and reaches only held-out r=0.288 — and at weight 18 it cost the bot 4.63 -> 3.40 wins against real
    // player boards. A weak predictor used as a search target is worse than no predictor, because search
    // maximizes it. The quest table from the SAME rollouts is kept and does help; the value model needs a
    // better fit (more rollouts, card identity in the features) before it earns weight. Left computed so
    // `bot:tune` can re-test it the moment a new fit lands.
    futureWins: 0,
    boardPower: 8,
    economy: 12,
    tierProgress: 9,
    handValue: 5,
    survivalUrgency: 16,
    wastedGoldPenalty: -10,
    // ZERO: the shipped evaluator carries no strategy prior. The strategist installs one per decision through
    // `withEvaluationPrior`, whose own weight applies while it is installed.
    prior: 0,
    // ZERO: the shipped evaluator runs no growth probe. The strategist installs one per decision through
    // `withGrowth`, whose own weight applies while it is installed.
    growth: 0,
  },
  dangerHealthFraction: 0.35,
  // Two archetypes mid-search. Five is more accurate but triples the cost of every node, and the node budget
  // buys more by looking at more LINES than at more opponents.
  fightPanelSize: 5,
};

/** Positive unbounded → [0, 1.5]. `reference` is "a normal amount for this wave", so the curve stays useful
 *  from wave 1 to wave 20 instead of saturating after turn 4. */
const norm = (value: number, reference: number): number =>
  Math.max(0, Math.min(1.5, Math.log1p(Math.max(0, value)) / Math.log1p(Math.max(1, reference))));

/** Roughly what a healthy board is worth at this wave — the enemy curve, so "good" means "good for now". */
const powerReference = (wave: number): number => 8 + wave * 7;

/** Keywords that change how a body trades, weighted by how much. Not a synergy model — just "a Ward 3/3 beats
 *  a vanilla 3/3", which the raw stat sum cannot see. */
const KEYWORD_VALUE: Record<string, number> = {
  DS: 3,   // Ward — absorbs a hit outright
  T: 2,    // Taunt — controls what gets hit
  W: 3,    // Flurry — a second swing
  R: 2.5,  // Rise — a second body
  V: 2,    // Venom
  C: 2,    // Cleave
  RC: 2,   // Ricochet (half its damage to 2 random other enemies)
  RL: 1.5, // Rally
  SC: 1.5, // Critical
  M: 0.5,  // Magnetic
  EG: 1,   // Engrave
};

const bodyPower = (c: BotCardView): number => c.attack + c.health;

const keywordScore = (c: BotCardView): number =>
  c.keywords.reduce((n, k) => n + (KEYWORD_VALUE[k] ?? 0), 0) * (c.golden ? 1.5 : 1);

/**
 * The config evaluate() uses when none is passed. Overridable ONLY so the headless tuner can search the weight
 * space against the real ladder objective — production code never calls the setter, and the default is always
 * the shipped V1 config. Hand-tuning these weights failed repeatedly (shopOpportunity 3.47->1.75 wins,
 * tier-against-curve moved tier up and wins down); searching them against measured wins is the honest method.
 */
let ACTIVE_CONFIG: EvaluationConfig = EVALUATION_CONFIG_V1;
export function setEvaluationWeights(partial: Partial<EvaluationConfig['weights']>): void {
  ACTIVE_CONFIG = { ...EVALUATION_CONFIG_V1, weights: { ...EVALUATION_CONFIG_V1.weights, ...partial } };
}
export function resetEvaluationWeights(): void { ACTIVE_CONFIG = EVALUATION_CONFIG_V1; }

export function evaluate(v: BotVisibleState, cfg: EvaluationConfig = ACTIVE_CONFIG): EvaluationBreakdown {
  const w = cfg.weights;
  const ref = powerReference(v.wave);

  const power = v.board.reduce((n, c) => n + bodyPower(c), 0);
  const boardPower = norm(power, ref);

  // THE BOARD, FOUGHT. Three signals blended because no one of them has gradient everywhere:
  //   - win rate is what actually matters, but SATURATES — measured at wave 7, a full board and a crippled
  //     2-card board both scored 0.00 because every archetype beat both;
  //   - margin (surviving power, signed) separates a narrow loss from a rout, but also bottoms out at -1 when
  //     the board is wiped outright;
  //   - damage taken kept separating boards when both of the above were flat (0.36 vs 0.44 on that same pair).
  // Blended, something still moves in every position, which is the whole requirement for a search signal.
  const fight = fightScore(v, cfg.fightPanelSize);
  const fightStrength =
    fight.winRate * 0.55 +
    ((fight.margin + 1) / 2) * 0.30 +
    (1 - fight.averageDamage) * 0.15;

  // Economy is gold you can still USE plus the ceiling you have built. Gold left over at end of turn is waste
  // (below), but gold in hand mid-turn is options.
  const economy = norm(v.economy.gold + v.economy.maxGold, 20);

  const tierProgress = norm(v.economy.tier, 6);

  // A card in hand is worth something, but less than the same card on board — and a full hand blocks buying.
  const handValue = norm(v.hand.reduce((n, c) => n + bodyPower(c) * 0.5, 0), ref);

  // Health as a signed advantage: comfortable is ~0, nearly dead is strongly negative. This is what makes a
  // low-health bot prefer immediate strength over compounding.
  const effectiveHp = v.hero.resolve + v.hero.armor;
  const healthFraction = Math.max(0, Math.min(1, effectiveHp / 45));
  const survivalUrgency = healthFraction < cfg.dangerHealthFraction
    ? -(1 - healthFraction / cfg.dangerHealthFraction)
    : 0;

  // DEAD gold — gold that cannot buy anything at all. The first version had this backwards: it counted the
  // surplus above the cheapest offer as waste, which punished HAVING spending power and made gaining gold look
  // like a loss. Measured: casting Ember Pouch scored below doing nothing, so the bot bought spells and never
  // cast them. Gold you can spend is options; only gold you cannot spend is wasted.
  const cheapest = Math.min(...v.shop.map((o) => o.cost), v.spellOffer?.cost ?? Infinity, v.economy.upgradeCost);
  const wasted = Number.isFinite(cheapest) && v.economy.gold < cheapest ? v.economy.gold : 0;
  const wastedGoldPenalty = norm(wasted, 10);

  // THE LEARNED TERM. ~52 multiply-adds, no simulation — cheap enough to sit inside the search loop, unlike
  // `fightScore`, which pays for real combats. Falls back to the fight signal when no band model applies, so an
  // unfitted wave degrades to the old behaviour instead of scoring every board the same.
  const learned = boardStrength(v.board.map((c) => ({
    cardId: c.cardId, attack: c.attack, health: c.health, keywords: [...c.keywords] as Keyword[], golden: c.golden,
  })) as BoardMinion[], v.wave);
  const learnedStrength = learned > 0 ? learned : fightStrength;

  // BOARD SHAPE — the human-curve targets. The tier target is the measured human meanTier by wave (2.6 @ 7,
  // 4.2 @ 10, 4.85 @ 13, linear between); score is the fraction of it achieved, so early waves aren't punished
  // for correctly holding cheap boards.
  const defs = v.board.map((c) => CARD_INDEX[c.cardId]).filter((d): d is NonNullable<typeof d> => !!d);
  const tierTarget = Math.max(1, Math.min(5.0, 0.375 * v.wave + 0.05));
  const meanTier = defs.length ? defs.reduce((n, d) => n + d.tier, 0) / defs.length : 0;
  const tierDensity = Math.min(1, meanTier / tierTarget);

  const tribeCounts = new Map<string, number>();
  for (const d of defs) {
    for (const t of [d.tribe, d.tribe2]) {
      if (t && t !== 'neutral') tribeCounts.set(t, (tribeCounts.get(t) ?? 0) + 1);
    }
  }
  const tribeFocus = defs.length ? Math.max(0, ...tribeCounts.values()) / defs.length : 0;

  // Pairs: duplicate non-golden cardIds across board AND hand. Held pairs are how triples happen, and triples
  // are how high-tier cards arrive early — humans averaged 0.9 goldens at wave 10 against our 0.4.
  // Minions only — a spell or a Ruby never triples (B6, 2026-09-15).
  const copies = new Map<string, number>();
  for (const c of [...v.board, ...v.hand]) {
    const def = CARD_INDEX[c.cardId];
    if (c.golden || !def || def.spell || def.ruby) continue;
    copies.set(c.cardId, (copies.get(c.cardId) ?? 0) + 1);
  }
  let pairCount = 0;
  for (const n of copies.values()) pairCount += Math.floor(n / 2);
  const pairsHeld = norm(pairCount, 2);
  // A golden in hand, or a Discover the run is blocked on (the golden's reward, mid-resolution in a sampled
  // future): both are an unopened tier-up card the fight terms cannot see.
  const unopened = v.hand.filter((c) => {
    const def = CARD_INDEX[c.cardId];
    if (!def) return false;
    if (c.golden && !def.spell) return true; // a golden minion: its Triple Reward arrives when it is played
    if (def.discoverOnPlay) return true; // the Triple Reward token itself (a Discover on play)
    return !!def.spell && def.effects.some((e) => /discover/i.test(e.do)); // any Discover spell
  }).length;
  const tripleReady = norm(unopened + (v.mandatoryDecision?.kind === 'discover' ? 1 : 0), 1);

  // LEARNED FUTURE VALUE — predicted wins still to come, squashed to [0, 1.5] (winsAfter tops out ~12). Null
  // (no model band / stub data / schema drift) reads 0, so the term is inert until `bot:learn` has run.
  const boardBodies = v.board.map((c) => ({
    cardId: c.cardId, attack: c.attack, health: c.health, keywords: [...c.keywords] as Keyword[], golden: c.golden,
  })) as BoardMinion[];
  const predicted = predictWinsAfter({
    board: boardBodies, wave: v.wave, gold: v.economy.gold, maxGold: v.economy.maxGold,
    tier: v.economy.tier, effectiveHp: v.hero.resolve + v.hero.armor, handSize: v.hand.length,
  });
  const futureWins = predicted === null ? 0 : Math.max(0, Math.min(1.5, predicted / 8));

  // THE STRATEGY PRIOR (B4). Only non-zero inside `withEvaluationPrior`; its weight is the installer's.
  const prior = ACTIVE_PRIOR ? ACTIVE_PRIOR(v) : 0;
  const priorWeight = ACTIVE_PRIOR ? ACTIVE_PRIOR_WEIGHT : w.prior;

  // ENGINE GROWTH (B6). Only non-zero inside `withGrowth`; its weight is the installer's.
  const growthScope = activeGrowth();
  const growth = growthScope ? growthTermOf(v, growthScope.panelSeed, fight.carryBack) : 0;
  const growthWeight = growthScope ? growthScope.weight : w.growth;

  const parts = { fightStrength, learnedStrength, tierDensity, tribeFocus, pairsHeld, tripleReady, futureWins, boardPower, economy, tierProgress, handValue, survivalUrgency, wastedGoldPenalty, prior, growth };
  const total =
    parts.fightStrength * w.fightStrength +
    parts.learnedStrength * w.learnedStrength +
    parts.tierDensity * w.tierDensity +
    parts.tribeFocus * w.tribeFocus +
    parts.pairsHeld * w.pairsHeld +
    parts.tripleReady * w.tripleReady +
    parts.futureWins * w.futureWins +
    parts.boardPower * w.boardPower +
    parts.economy * w.economy +
    parts.tierProgress * w.tierProgress +
    parts.handValue * w.handValue +
    parts.survivalUrgency * w.survivalUrgency +
    parts.wastedGoldPenalty * w.wastedGoldPenalty +
    parts.prior * priorWeight +
    parts.growth * growthWeight;

  return { ...parts, total };
}

/** A tier-aware value for a single offer, used to break ties among purchases without running the full search. */
export function offerAppeal(cardId: string, attack: number, health: number, keywords: string[]): number {
  const def = CARD_INDEX[cardId];
  const tierBonus = (def?.tier ?? 1) * 1.5;
  const kw = keywords.reduce((n, k) => n + (KEYWORD_VALUE[k] ?? 0), 0);
  return attack + health + tierBonus + kw;
}

/**
 * What a REFRESH is worth, WITHOUT looking at what it produced.
 *
 * Search must never evaluate the real post-refresh shop: the engine is seeded, so reading it is reading the
 * future of the very decision being made. Search did exactly that until this existed — `evaluate(t.visible)` on
 * a reveal child scored the actual new shop, which is the precise cheat the reveal boundary was built to
 * prevent.
 *
 * The honest score is the same state with the gold spent. This evaluator has no shop term, so there is nothing
 * further to project — and that is also why the bot rarely refreshes: a refresh reads as pure loss because the
 * thing it buys (a better shop) is invisible here. That is a real gap, recorded rather than papered over.
 */
export function expectedAfterRefresh(v: BotVisibleState, cfg: EvaluationConfig = ACTIVE_CONFIG): EvaluationBreakdown {
  const cost = v.economy.freeRolls > 0 ? 0 : v.economy.refreshCost;
  return evaluate({
    ...v,
    economy: { ...v.economy, gold: Math.max(0, v.economy.gold - cost), freeRolls: Math.max(0, v.economy.freeRolls - 1) },
  }, cfg);
}
