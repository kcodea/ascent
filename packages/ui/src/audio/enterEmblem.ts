/**
 * THE EMBLEM'S SOUND (owner 2026-12-08: 'lets add a subtle "whoosh" and a deep low end boom when the logo appears,
 * nothign too aggressive'; the two clips are the owner's picks, same day). The whoosh is a rise
 * and the boom follows it; when each starts and how loud it is were set by the owner by ear. Both are scheduled once on
 * the audio clock; nothing runs per frame.
 */
import boomUrl from './launcher/enter-boom.mp3';
import whooshUrl from './launcher/enter-whoosh.mp3';

/** Clip levels before the game-sounds volume. Under full: this sits beneath a logo, it does not announce one. */
export const ENTER_EMBLEM_LEVELS = { whoosh: 0.2, boom: 0.6 } as const;
/** The boom starts this long after the whoosh. Set by the owner by ear (2026-12-08): whoosh 125 ms and boom 1750 ms after the click. */
export const ENTER_EMBLEM_BOOM_AT_S = 1.625;
/**
 * The whoosh clip opens with about a third of a second of near silence; half of it is skipped (all of it was "too early"), so the rise is heard from the
 * click (owner 2026-12-08: "woosh needs to start a little earlier"). The boom keeps its time: it belongs to the emblem.
 */
export const ENTER_EMBLEM_WHOOSH_SKIP_S = 0;
/** Both clips have ended this long after the start, in seconds. */
export const ENTER_EMBLEM_TAIL_S = 7.6;
/** Clips that finish decoding later than this after the emblem started are not played: late is worse than silent. */
const MAX_LATE_S = 0.25;

interface Clips { whoosh: AudioBuffer | null; boom: AudioBuffer | null }
let clips: Promise<Clips> | null = null;

const load = (ctx: AudioContext, url: string): Promise<AudioBuffer | null> =>
  fetch(url).then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)).catch(() => null);

/** Fetch and decode both clips, once. Called at Enter, over a second before the emblem needs them. */
export function prepareEnterEmblemSound(ctx: AudioContext): Promise<Clips> {
  clips ??= Promise.all([load(ctx, whooshUrl), load(ctx, boomUrl)]).then(([whoosh, boom]) => ({ whoosh, boom }));
  return clips;
}

/** Play the whoosh now and the boom after it, into `out`. A clip that failed to load is skipped. */
export function playEnterEmblemSound(ctx: AudioContext, out: AudioNode): void {
  const asked = ctx.currentTime;
  void prepareEnterEmblemSound(ctx).then(({ whoosh, boom }) => {
    const late = ctx.currentTime - asked;
    if (late > MAX_LATE_S) return;
    const t0 = ctx.currentTime + 0.02;
    const play = (buffer: AudioBuffer | null, level: number, at: number, skipS = 0): void => {
      if (!buffer) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = level;
      src.connect(gain).connect(out);
      src.onended = () => { try { gain.disconnect(); } catch { /* gone */ } };
      src.start(at, skipS);
    };
    play(whoosh, ENTER_EMBLEM_LEVELS.whoosh, t0, ENTER_EMBLEM_WHOOSH_SKIP_S);
    play(boom, ENTER_EMBLEM_LEVELS.boom, t0 + ENTER_EMBLEM_BOOM_AT_S - late);
  });
}

export function __resetEnterEmblemForTests(): void { clips = null; }
