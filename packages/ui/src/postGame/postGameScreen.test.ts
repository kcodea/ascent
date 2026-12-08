/**
 * THE POST-GAME SCREEN (owner 2026-11-27, R-POSTGAME-01): the result's word by band, and how each seat's game ended on the scoreboard.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BAND_WORD, seatOutcome } from './PostGameScreen';
import { resultBand } from '../locationReveal/locations';

describe('the post-game screen', () => {
  it('names the result in its band: Victory for 1st, Top Four for 2nd to 4th, Eliminated for the rest', () => {
    expect([1, 2, 4, 5, 8].map((p) => BAND_WORD[resultBand(p)])).toEqual(['Victory', 'Top Four', 'Top Four', 'Eliminated', 'Eliminated']);
    for (const w of Object.values(BAND_WORD)) expect(w).not.toMatch(/—/); // no em dash in player text
  });
  it('the scoreboard says how each seat ended: the crown, the round it went out, or its health while still standing', () => {
    const lost = { eliminated: true, endRound: 9, placement: 5 };
    expect(seatOutcome({ self: true, health: 0, armor: 0 }, lost)).toEqual({ kind: 'out', round: 9 });
    expect(seatOutcome({ self: true, eliminatedRound: 8, health: 0, armor: 0 }, lost)).toEqual({ kind: 'out', round: 8 });
    expect(seatOutcome({ self: true, health: 12, armor: 0 }, { eliminated: false, endRound: 14, placement: 1 })).toEqual({ kind: 'won' });
    expect(seatOutcome({ placement: 1, health: 7, armor: 0 }, lost)).toEqual({ kind: 'won' });
    expect(seatOutcome({ placement: 6, eliminatedRound: 6, health: 0, armor: 0 }, lost)).toEqual({ kind: 'out', round: 6 });
    expect(seatOutcome({ health: 22, armor: 4 }, lost)).toEqual({ kind: 'in', health: 22, armor: 4 });
  });
  // Owner 2026-12-07: "make the aether gain its own beat in the placement reveal. lets shift to three columns" (R-POSTGAME-02).
  it('the result is three columns when the game can pay Aether: rank, Account XP, Aether, the Aether after the XP', () => {
    const read = (name: string): string => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8');
    const css = read('./postGame.css');
    expect(css).toContain(".pg2 .rankend-panel:has(> .pg2-aeslot) { grid-template-columns: var(--slot-w) var(--slot-w) var(--slot-w); grid-template-areas: 'place place place' 'word word word' 'rank xp ae' 'act act act'; }");
    expect(css).toContain('.pg2 .rankend-panel > .pg2-aeslot { grid-area: ae;');
    const tsx = read('./PostGameScreen.tsx');
    // The slot is there from the first frame (not only once the Aether lands), the XP plate hands its Aether over, and the
    // Aether plate waits for the XP to finish.
    expect(tsx).toContain("aether={aetherSlot ? 'separate' : 'inline'} onDone={onXpDone}");
    expect(tsx).toContain('{aetherSlot && <div className="pg2-aeslot"><AetherPostgame localKey={localKey} active={settled && xpDone} /></div>}');
    expect(tsx).toContain('const aetherSlot = aetherOn && !p.practice && !unpaid;');
  });
});
