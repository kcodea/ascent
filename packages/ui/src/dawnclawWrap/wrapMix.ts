/**
 * DAWNCLAW'S WRAPPED IN SOUND, the owner-picked "Rune blast" (R-DAWNCLAW-WRAP-01): when (ms at 1x from the call's start), the
 * clip, gain, rate. Once per call, however many neighbours it reaches: the rush builds for 300 ms into the hit, and the hit and a
 * low whoomp land as the rings tighten (`WRAP.hit`). `dc-runerush` and `dc-runehit` were made for it (approved by ear, shipped
 * unchanged). The concept's levels (gain x .17 / rms x its per-sound level .497) give .164 / .192 / .103, which measured about
 * -28 dB as played (Grim's mix, measured the same way, is about -24); every gain here is 1.2 of that, about -26 dB, level with
 * the game's other special effects (-20 to -27; owner 2026-12-19). The balance between the three is the picked one.
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Dawnclaw is in play (`CARD_FX_CLIPS`).
 */
import { WRAP } from './wrapTiming';

export const WRAP_MIX: ReadonlyArray<readonly [number, string, number, number]> = [
  [WRAP.hit - 300, 'fx/dc-runerush', 0.197, 1],
  [WRAP.hit, 'fx/dc-runehit', 0.23, 1],
  [WRAP.hit, 'fx/sonic-whoomp', 0.124, 0.8],
];
