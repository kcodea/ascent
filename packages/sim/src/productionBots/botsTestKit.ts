/** What the bot tests share: play one run to its end. The slow cases sit in their own `bots.<case>.test.ts` so vitest runs them
 *  side by side (R-CI-SPEED-01). */
import { createRun, reduce, type Action, type RunState } from '../index';
import { createController, decide, type BotControllerState } from './controller';
import type { BotDifficultyId } from './difficulties';

export function playOut(seed: number, difficulty: BotDifficultyId, maxSteps = 5000): { run: RunState; steps: number; stuck: Action | null } {
  let s: RunState = createRun(seed, 'drakko');
  let c: BotControllerState = createController('t', difficulty);
  let steps = 0;
  while (s.phase !== 'gameover' && s.phase !== 'victory' && steps < maxSteps) {
    const d = decide(s, c);
    if (!d) break;
    c = d.controller;
    const next = reduce(s, d.action);
    if (next === s) return { run: s, steps, stuck: d.action }; // proposed an action the reducer refused
    s = next;
    steps++;
  }
  return { run: s, steps, stuck: null };
}

export const winsOf = (r: RunState): number => r.history.filter((x) => x === 'win').length;
