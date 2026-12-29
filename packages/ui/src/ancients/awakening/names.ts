import type { AncientId } from '@game/sim';
import death from './names-art/death.webp?url';
import fortune from './names-art/fortune.webp?url';
import war from './names-art/war.webp?url';
import genesis from './names-art/genesis.webp?url';
import time from './names-art/time.webp?url';
import bonds from './names-art/bonds.webp?url';

/** SIX VOICES (owner 2026-12-29: "i like six voices"): each Ancient's name in lettering cut to its character, as a finished
 *  picture (red = the letter, green = a wide glow, blue = a soft edge for the bevel), lit in the shader. They are pictures,
 *  not live text, because the first blurred glow a browser ever draws can hold a frame, and this is built during the Shop.
 *  The descriptions keep the game's own lettering ("i want the lettering on the ancient descriptions to be the original"). */
export interface NameWord { t: WebGLTexture; w: number; h: number }
export const NAME_ART: Readonly<Record<AncientId, string>> = { death, fortune, war, genesis, time, bonds };
/** Half the picture's size in the world. */
export const NAME_HALF = { w: 209, h: 126 } as const;
