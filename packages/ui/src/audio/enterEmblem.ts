/**
 * THE EMBLEM'S SOUND (owner 2026-12-08: 'lets add a subtle "whoosh" and a deep low end boom when the logo appears,
 * nothign too aggressive'). Generated, so it needs no asset: a soft band of noise that sweeps up and away as the
 * emblem fades in (the whoosh), and a low sine that drops in pitch and rings out under it (the boom). Everything is
 * scheduled once on the audio clock; nothing runs per frame.
 */

/** Levels before the game-sounds volume. Quiet on purpose: this sits under a logo, it does not announce one. */
export const ENTER_EMBLEM_LEVELS = { whoosh: 0.09, boom: 0.5, boomBody: 0.1 } as const;
/** Everything has ended this long after the start, in seconds. */
export const ENTER_EMBLEM_TAIL_S = 3.2;

/**
 * Play the whoosh and boom into `out`, timed to an emblem that takes `fadeInS` seconds to appear. Returns a function
 * that releases the nodes (also called on its own once the sound has ended).
 */
export function playEnterEmblemSound(ctx: AudioContext, out: AudioNode, fadeInS: number): () => void {
  const t0 = ctx.currentTime + 0.02;
  const inS = Math.min(2, Math.max(0.2, fadeInS));
  const bus = ctx.createGain();
  bus.connect(out);

  // The whoosh: 2 s of noise through a wide band-pass that sweeps up with the fade-in and falls away after it.
  const len = Math.max(1, Math.floor(ctx.sampleRate * 2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // A fixed LCG, not Math.random: the same sound every time.
  let seed = 0x51a7;
  for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; data[i] = (seed / 0x3fffffff) - 1; }
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(240, t0);
  band.frequency.exponentialRampToValueAtTime(1400, t0 + inS * 0.6);
  band.frequency.exponentialRampToValueAtTime(380, t0 + inS * 0.6 + 0.9);
  const air = ctx.createGain();
  air.gain.setValueAtTime(0, t0);
  air.gain.linearRampToValueAtTime(ENTER_EMBLEM_LEVELS.whoosh, t0 + inS * 0.55);
  air.gain.linearRampToValueAtTime(0, t0 + inS * 0.6 + 0.9);
  noise.connect(band).connect(air).connect(bus);

  // The boom: lands a third of the way into the fade-in. A soft 40 ms attack (no click), a long ring.
  const hit = t0 + inS * 0.35;
  const tone = (from: number, to: number, level: number, ringS: number): OscillatorNode => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, hit);
    osc.frequency.exponentialRampToValueAtTime(to, hit + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, hit);
    g.gain.linearRampToValueAtTime(level, hit + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, hit + ringS);
    osc.connect(g).connect(bus);
    osc.start(hit);
    osc.stop(hit + ringS + 0.05);
    return osc;
  };
  const sub = tone(62, 34, ENTER_EMBLEM_LEVELS.boom, 2.4);
  // An octave up and short: what a laptop speaker can actually reproduce of the hit.
  const body = tone(118, 64, ENTER_EMBLEM_LEVELS.boomBody, 0.7);

  noise.start(t0);
  noise.stop(t0 + 2);

  let released = false;
  const release = (): void => {
    if (released) return;
    released = true;
    clearTimeout(timer);
    for (const src of [noise, sub, body]) { try { src.stop(); } catch { /* already stopped */ } }
    try { bus.disconnect(); } catch { /* gone */ }
  };
  const timer = setTimeout(release, ENTER_EMBLEM_TAIL_S * 1000);
  return release;
}
