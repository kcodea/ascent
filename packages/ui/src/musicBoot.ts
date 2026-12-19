/**
 * THE MUSIC WIRING (moved out of Game.tsx 2026-12-07 with the menu theme): the machine in `music.ts` is store-driven
 * and React-free; this is only the wiring. `apps/web/src/main.tsx` calls `installMusic()` before the first render. It
 * routes through the SFX module's AudioContext (its own gains, never the SFX mute bus) and reads a handful of booleans
 * per store update: nothing allocates on the hot path.
 *
 * WHEN IT WIRES (R-MENU-MUSIC-01): in the DESKTOP shell at once, where autoplay needs no gesture and the menu theme must
 * start before the loading gate. Everywhere else (a browser, a phone) the whole wire waits for the player's first
 * pointerdown / keydown: a browser could not play before a gesture anyway, and wiring early would build the
 * AudioContext and the SFX graph before the first render (R-TOUCH-AUDIO-01, sfx.ts `warmAudioGraph`) and start
 * streaming menu.mp3 for nothing.
 */
import { isDesktop as realIsDesktop } from './desktop';
import { setMusicAudioContextProvider, syncMusic } from './music';
import { audioContext as sfxAudioContext } from './sfx';
import { useGame } from './store';

/** Seams for the tests; the defaults are the real desktop check and the SFX module's context. */
export interface InstallMusicOptions {
  isDesktop?: () => boolean;
  audioContext?: () => AudioContext | null;
}

/** Start driving the music from the store (now, or at the first gesture off the desktop). Returns the unsubscribe,
 *  which also cancels a wire still waiting on that gesture. */
export function installMusic(opts: InstallMusicOptions = {}): () => void {
  const desktop = opts.isDesktop ?? realIsDesktop;
  const provider = opts.audioContext ?? sfxAudioContext;
  let unsub: (() => void) | null = null;
  const wire = (): void => {
    if (unsub) return;
    setMusicAudioContextProvider(provider);
    syncMusic(useGame.getState());
    unsub = useGame.subscribe((st) => syncMusic(st));
  };
  if (desktop() || typeof window === 'undefined') {
    wire();
    return () => { unsub?.(); unsub = null; };
  }
  const onGesture = (): void => { removeGesture(); wire(); };
  const removeGesture = (): void => {
    window.removeEventListener('pointerdown', onGesture, true);
    window.removeEventListener('keydown', onGesture, true);
  };
  // Capture phase: the wire runs before any game handler reacts to the same gesture.
  window.addEventListener('pointerdown', onGesture, true);
  window.addEventListener('keydown', onGesture, true);
  return () => {
    removeGesture();
    unsub?.();
    unsub = null;
  };
}
