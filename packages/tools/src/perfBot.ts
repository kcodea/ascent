/**
 * THE GREEDY BOT BEHIND THE SPEED CHECKS (`npm run perf`, `npm run perf:late`). It only has to play a whole run,
 * deterministically, so the checks time real play from the first round to the last.
 *
 * IT MUST NEVER STAND STILL (R-PERF-CHECK-ALIVE-01). A choice screen the bot could not answer (the Runeforge, then the
 * Ancient awakening) used to refuse every End Turn: the check spent the rest of its 20,000 steps timing refused actions
 * and still printed "within budget". `assertMoved` now ends the check with the hero, the seed and the round instead.
 */
import { CARD_INDEX } from '@game/content';
import { ancientOfferOpen, createRun, pendingAimAnswer, reduce, CONFIG, type Action, type RunState, type ShopCard } from '@game/sim';

const stat = (c: { attack: number; health: number }): number => c.attack + c.health;
const offerValue = (o: ShopCard): number => {
  const d = CARD_INDEX[o.cardId];
  return (d ? d.attack + d.health + d.tier * 2 : 0) + (o.atk ?? 0) + (o.hp ?? 0);
};
const bestOffer = (s: RunState): ShopCard | undefined => [...s.shop].sort((a, b) => offerValue(b) - offerValue(a))[0];

/** What `tried` remembers an action as. A refused rune buy stands for all of them: the bot then skips the forge. */
export const triedKey = (a: Action): string => (a.type === 'settleCombat' || a.type === 'buyRune' ? a.type : JSON.stringify(a));

/** The next action the bot would take (never applied here; the caller dispatches it, so it can be timed). `tried` holds
 *  the actions refused since the state last moved, plus `settleCombat` once this fight has settled. */
export function nextAction(s: RunState, tried: ReadonlySet<string>): Action {
  if (s.questOffer) return { type: 'buyQuest', index: 0 };
  if (s.powerOffer) return { type: 'pickPower', index: 0 };
  if (s.discover) return { type: 'discover', index: 0 };
  if (s.chooseOne) return { type: 'chooseOne', index: 0 };
  if (s.pendingTarget) return pendingAimAnswer(s)!;
  if (s.runeforgeOffer) return tried.has('buyRune') ? { type: 'skipRuneforge' } : { type: 'buyRune', index: 0 };
  if (ancientOfferOpen(s)) return { type: 'pickAncient', id: s.ancients!.offer![0]! };
  if (s.phase === 'combat') return tried.has('settleCombat') ? { type: 'resolveCombat' } : { type: 'settleCombat' };
  const cands: Action[] = [];
  if (s.board.length < CONFIG.boardMax && s.hand.length > 0) {
    cands.push({ type: 'play', uid: [...s.hand].sort((a, b) => stat(b) - stat(a))[0]!.uid });
  }
  if (s.tier < CONFIG.maxTier && s.embers >= s.upgradeCost && (s.upgradeCost <= 3 || s.board.length >= 4)) cands.push({ type: 'upgrade' });
  if (s.embers >= CONFIG.minionCost && s.board.length + s.hand.length < CONFIG.boardMax) {
    const o = bestOffer(s);
    if (o) cands.push({ type: 'buy', uid: o.uid });
  }
  if (s.heroReady && s.board.length > 0) cands.push({ type: 'heroPower', uid: [...s.board].sort((a, b) => stat(b) - stat(a))[0]!.uid });
  for (const a of cands) if (!tried.has(triedKey(a))) return a;
  return { type: 'faceOmen' };
}

/** Throw when the bot has nothing left that moves the run: End Turn refused, or the same refused action offered twice. */
export function assertMoved(before: RunState, next: RunState, action: Action, tried: ReadonlySet<string>): void {
  if (next !== before || (action.type !== 'faceOmen' && !tried.has(triedKey(action)))) return;
  throw new Error(`speed check: the bot is stuck (hero ${before.heroId}, seed ${before.seed}, round ${before.wave}, last action ${action.type}). `
    + 'Teach nextAction in perfBot.ts to answer the open choice.');
}

/** Play one run from start to finish. `create` is the kind of run (default: a plain one). */
export function playRun(seed: number, heroId: string, create: (seed: number, heroId: string) => RunState = (s, h) => createRun(s, h)): { waves: number; dispatches: number } {
  let s = create(seed, heroId);
  let tried = new Set<string>();
  let steps = 0;
  let dispatches = 0;
  while (s.phase !== 'gameover' && s.phase !== 'victory' && steps++ < 20000) {
    const action = nextAction(s, tried);
    const next = reduce(s, action);
    dispatches++;
    assertMoved(s, next, action, tried);
    if (next === s) { tried.add(triedKey(action)); continue; }
    tried = action.type === 'settleCombat' ? new Set(['settleCombat']) : new Set();
    s = next;
  }
  return { waves: s.wave, dispatches };
}
