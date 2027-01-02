/**
 * THE REPLAY'S HAND ON THE FIGHT (R-REPLAY-SCRUB-01). The arena plays a fight on its own clock inside Recruit; the
 * replay player lives outside React. This is the one small seam between them: Recruit reports the beat on screen and
 * lends its seek, the player asks for a beat and reads where the fight is. Plain module state, no store: a scrub must not
 * re-render anything but the arena itself.
 */
export interface FightArena {
  /** Show beat `k` (the arena plays on from it unless the replay is paused). */
  seek: (beat: number) => void;
  /** Put the fight on its last frame. */
  end: () => void;
}

let arena: FightArena | null = null;
let beat = 0;
let beatCount = 0;
let beatAtReal = 0;
let rate = 1;
let wanted: number | null = null;
/** A beat just asked for: the counter still reads the old one until React has drawn it. */
let expect: { beat: number; at: number } | null = null;

function apply(k: number): void {
  if (!arena) return;
  wanted = null;
  beat = k;
  beatAtReal = performance.now();
  expect = { beat: k, at: beatAtReal };
  if (k >= beatCount) arena.end(); else arena.seek(k);
}

/** The fight is playing and can be driven. A jump asked for during its entrance happens now. */
export function attachFightArena(a: FightArena, beats: number): () => void {
  arena = a;
  beatCount = beats;
  beat = 0;
  beatAtReal = performance.now();
  if (wanted !== null) apply(wanted);
  return () => {
    if (arena !== a) return;
    if (expect) wanted = expect.beat; // torn down before it drew the beat asked for: the next one shows it
    expect = null;
    arena = null;
    beat = 0;
  };
}

/** The arena moved on to beat `k`, playing at `speed`. */
export function noteFightBeat(k: number, speed: number): void {
  rate = speed;
  if (expect) { const wait = k !== expect.beat && performance.now() - expect.at < 200; if (wait) return; expect = null; }
  if (k === beat) return;
  beat = k;
  beatAtReal = performance.now();
}

/** Show beat `k` of the fight on screen, or of the one about to start. */
export function wantFightBeat(k: number): void {
  wanted = k;
  if (arena) apply(k);
}

/** A new frame was drawn: forget a jump that was meant for the last one. */
export function dropFightWish(): void { wanted = null; expect = null; }

/** The beat asked for while its fight is still coming up, or null. */
export function fightWish(): number | null { return arena ? null : wanted; }

/** The fight on screen, or null while none is playing. `sinceMs` is fight time since the beat landed. */
export function fightNow(): { beat: number; sinceMs: number } | null {
  return arena ? { beat, sinceMs: Math.max(0, performance.now() - beatAtReal) * rate } : null;
}
