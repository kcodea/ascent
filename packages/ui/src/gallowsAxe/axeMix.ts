/**
 * GALLOWS' AXE THROW, its one sound: "Axe throw 1" (owner 2026-12-23), the spin and the thud in one clip. The thud is 390 ms in, so it
 * starts that long before the hit. In this folder, not in sfx.ts, so a phone decodes it ahead only when Gallows is in play.
 * 0.35: its loudest moment is about -20 dB, the top of the range the game's other special effects sit in.
 */
import type { CutCue } from '../cleanCut/cutSound';

export const AXE_SOUND_AT = 160;
export const AXE_THROW: readonly CutCue[] = [[0, 'fx/gallows-axe-throw', 0.35, 1, 0, 1.2, 60]];
