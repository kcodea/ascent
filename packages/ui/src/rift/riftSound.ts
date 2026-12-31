import { playFxSound, sfx, type FxSoundHandle } from '../sfx';
import { clamp, FIRST_X, T_RIPS, T_SEALED, T_ZERO, woundX } from './riftTimeline';

/**
 * THE RIFT'S SOUNDS: the owner's locked mix (2026-12-30, 11:53 PM ET). They are fired by the picture's own clock as it
 * passes each moment, so a held clock holds them too, and a skipped stretch (a background tab) never plays a pile of them.
 * The long build, the five clock ticks and the 0:00 burst are the game's own and are still played by the turn clock.
 * Clips are named without their folder, so the phone's decode-ahead scan (audio/codeClips.ts) leaves them out: a phone
 * keeps the crystal fuse and never plays these.
 */
const FX = 'fx/';
interface Voice { clip: string; gain: number; pan?: number; rate?: number; from?: number }
const say = (v: Voice, loop = false): FxSoundHandle | null => playFxSound(v.clip, { gain: v.gain, rate: v.rate, bus: 'ui', loop, startOffsetMs: v.from, fadeInMs: loop ? 60 : 0, filterParams: v.pan ? { panOn: true, pan_pan: clamp(v.pan, -0.7, 0.7) } : undefined });
const panOf = (x: number): number => (x - 960) / 900;

/** [moment on the picture's clock, what plays]. `appear` is the game's own glint. */
const CUES: readonly [number, readonly Voice[] | 'appear'][] = [
  [-0.96, [{ clip: `${FX}rift-tear`, gain: 0.563, pan: -0.1 }]],
  [-0.55, 'appear'],
  [-0.5, [{ clip: `${FX}rift-charge`, gain: 0.027 }]],
  [0, [{ clip: `${FX}rift-beam-hit`, gain: 0.429, pan: -0.5, from: 20 }]],
  [T_SEALED, [{ clip: `${FX}rift-sealed`, gain: 0.545, pan: 0.5 }]],
  ...[0, 1, 2, 3, 4].map((n): [number, Voice[]] => [T_RIPS + n, [
    { clip: `${FX}rift-rip`, gain: 0.15 * (0.7 + 0.1125 * n), pan: panOf(woundX(n)) },
    ...(n === 0 ? [{ clip: `${FX}waking-rift`, gain: 0.255 }, { clip: `${FX}rift-low`, gain: 0.272 }] : [{ clip: 'pulse', gain: 0.4 + 0.2 * n, rate: 1 + 0.05 * n }]),
  ]]),
  [T_ZERO, [{ clip: `${FX}evolve-whoosh`, gain: 1.92, from: 150 }]],
  [T_ZERO + 0.15, [{ clip: `${FX}big-pull-boom`, gain: 0.391 }]],
];
const HUM: Voice = { clip: 'gatehum', gain: 0.873 };

/** Decode every clip ahead (a silent play starts the decode). */
export function warmRiftSound(): void {
  const names = new Set([HUM.clip, ...CUES.flatMap(([, v]) => (v === 'appear' ? [] : v.map((x) => x.clip)))]);
  for (const clip of names) playFxSound(clip, { gain: 0, bus: 'ui' })?.stop(0);
}

/** A cue further back than this when the clock gets to it is stale, and stays silent. */
const LATE_S = 0.4;

export class RiftSound {
  private hum: FxSoundHandle | null = null;
  private live: FxSoundHandle[] = [];
  /** The clock went from `a` to `b` (moving). Plays whatever lies between. */
  pass(a: number, b: number): void {
    if (b - a > LATE_S || b <= a) return;
    for (const [at, v] of CUES) if (at > a && at <= b) { if (v === 'appear') sfx.fuseAppear(); else for (const x of v) this.play(x); }
  }
  /** The low hum of the beam, for as long as it burns. */
  beam(on: boolean): void {
    if (on === !!this.hum) return;
    if (on) this.hum = say(HUM, true); else { this.hum?.stop(180); this.hum = null; }
  }
  /** The turn ended early: the crack tears open at once... */
  rushTear(): void { this.play({ clip: `${FX}rift-tear`, gain: 0.45, pan: panOf(FIRST_X) }); }
  /** ...and is thrown open a moment later. */
  rushOpen(): void { this.play({ clip: `${FX}big-pull-boom`, gain: 0.391 }); sfx.turnExplode(); }
  private play(v: Voice): void { const h = say(v); if (h) { this.live = this.live.filter((x) => !x.ended()); this.live.push(h); } }
  /** The clock was paused, or the rift is leaving. */
  hush(ms = 160): void { this.beam(false); for (const h of this.live) h.stop(ms); this.live = []; }
}
