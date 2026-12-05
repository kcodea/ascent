import { createContext, useContext } from 'react';

/**
 * WHOSE HOLOGRAPHIC VERSIONS SHOW (owner 2026-12-04: the holographic version of a minion skin is a rare pack drop that
 * "unlocks as a toggle in the collection"; R-PROG-PACK-35). A minion skin's finish (SkinFinish.tsx) paints only
 * inside a scope that says this skin's holographic version is ON: your own surfaces provide the versions you have found
 * and switched on (`OwnSkins`, skins.tsx); everything else (an opponent's board, a replay of someone else) provides
 * nothing, so it paints the plain skin. The Finish Studio provides `ALL_HOLOS` so every skin previews its finish.
 */
export interface HoloScope { has(skinId: string): boolean }

export const NO_HOLOS: HoloScope = Object.freeze({ has: () => false });
export const ALL_HOLOS: HoloScope = Object.freeze({ has: () => true });

export const HoloContext = createContext<HoloScope>(NO_HOLOS);
export const useHoloScope = (): HoloScope => useContext(HoloContext);
