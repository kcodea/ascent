/**
 * THE END SCREEN'S FINAL WARBAND WEARS ITS QUEST TALLIES (owner 2026-12-03: "That is our standard is real time
 * updating", R-MINIONQUEST-TALLY-02).
 *
 * Before: the end screen drew each final-board card through `liveBoardView`, which never said the card was on the
 * board, so every step counter (a Quest tally included) was dropped there: a Vault Guard at 31 of 40 Gold showed
 * nothing. Now the board rows pass `onBoard`, and the card wears the same tally it wore on the Shop board.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { liveBoardView } from './instView';

const here = dirname(fileURLToPath(import.meta.url));
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};

describe('the end screen shows a Quest minion\'s tally (R-MINIONQUEST-TALLY-02)', () => {
  const run = createRun(7, 'warden', 'ascent', undefined, 'set5') as RunState;

  it('Vault Guard ("spend 40 Gold") reads its current count on the final board', () => {
    const vg = body('vg', 'dw_vaultguard', { minionQuestOwner: 'vg', minionQuestProgress: 31 });
    expect(liveBoardView(vg, run, true).stepProgress).toEqual({ current: 31, total: 40, quest: true });
    // A hand card (the default) still wears none: a Quest counts only on the board (R-MINIONQUEST-TALLY-01).
    expect(liveBoardView(vg, run).stepProgress).toBeUndefined();
  });

  it('every end screen board row asks for the board view', () => {
    for (const file of ['EndScreen.tsx', join('gauntlet', 'GauntletEndScreen.tsx')]) {
      const src = readFileSync(join(here, file), 'utf8');
      const rows = src.match(/run\.board\.map\(\(m\) => <Card key=\{m\.uid\} card=\{\w+\(m, run(, true)?\)\}/g) ?? [];
      expect(rows.length, file).toBeGreaterThan(0);
      for (const r of rows) expect(r, file).toContain('(m, run, true)');
    }
  });
});
