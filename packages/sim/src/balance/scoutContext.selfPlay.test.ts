import { describe, expect, it } from 'vitest';
import { capturing, identity, selfPlayManifest } from './scoutContextTestKit';
import { runSelfPlayLobby } from './selfPlayLobby';
import { NOOP_RECORDER } from './types';

describe('the self-play lobby scouts strictly past information', () => {
  it('next opponent + field carry last-round intel, own health, and only boards the seat itself fought', () => {
    const pilots = Array.from({ length: 8 }, () => capturing());
    const rec = runSelfPlayLobby(selfPlayManifest, 3, (i) => pilots[i]!, NOOP_RECORDER, identity);
    expect(rec.failure).toBeUndefined();
    let contexts = 0; let remembered = 0;
    for (const p of pilots) {
      for (const ctx of p.seen) {
        contexts++;
        expect(ctx.myHealth).toBeGreaterThan(0);
        // Every seat's intel (the next opponent included) is from a settled round: strictly before this one.
        for (const s of [...ctx.field!, ...(ctx.nextOpponent ? [ctx.nextOpponent] : [])]) {
          if (s.intel) expect(s.intel.round).toBeLessThan(ctx.round);
          if (ctx.round === 1) expect(s.intel).toBeNull();
          if (s.lastFought) {
            remembered++;
            expect(s.lastFought.round).toBeLessThan(ctx.round);
            const met = rec.rounds.find((r) => r.round === s.lastFought!.round && r.seatId === ctx.seatId);
            expect(met?.opponentSeatId).toBe(s.seatId);
          }
        }
        // The pairing is the one the table then fought.
        const mine = rec.rounds.find((r) => r.round === ctx.round && r.seatId === ctx.seatId);
        if (mine && ctx.nextOpponent) expect(ctx.nextOpponent.seatId).toBe(mine.opponentSeatId);
      }
    }
    expect(contexts).toBeGreaterThan(8);
    expect(remembered).toBeGreaterThan(0);
  });
});
