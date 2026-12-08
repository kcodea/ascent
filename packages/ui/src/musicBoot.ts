/**
 * THE MUSIC WIRING (moved out of Game.tsx 2026-12-07 with the menu theme): the machine in `music.ts` is store-driven
 * and React-free; this is only the wiring. `apps/web/src/main.tsx` calls `installMusic()` before the first render, so
 * the menu theme starts before the loading gate. It routes through the SFX module's AudioContext (its own gains, never
 * the SFX mute bus) and reads a handful of booleans per store update: nothing allocates on the hot path.
 */
import { setMusicAudioContextProvider, syncMusic } from './music';
import { audioContext } from './sfx';
import { useGame } from './store';

/** Start driving the music from the store. Returns the unsubscribe. */
export function installMusic(): () => void {
  setMusicAudioContextProvider(audioContext);
  syncMusic(useGame.getState());
  return useGame.subscribe((st) => syncMusic(st));
}
