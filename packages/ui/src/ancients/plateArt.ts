/** THE ANCIENT PLATE's ready-made pictures (`art/ancients/plate/`): `back` (the bronze plate with its shadow), `front`
 *  (its lip, the window cut out), and the gold (`liquid-gold`, `glow-gold`). Cut from the board's own frame, so the bronze and the light match it.
 *  Also `rim` / `rim-flash` (the light round the socket) and `line-<ancient>` (under each name), baked by
 *  `scripts/ancient-light-art.py`: as CSS gradients their first draw held a frame for 160 ms (R-ANCIENT-FIRST-DRAW-01). */
const FILES = import.meta.glob('../art/ancients/plate/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const plateArt = (name: string): string | undefined => FILES[`../art/ancients/plate/${name}.webp`];
const paint = (name: string): { backgroundImage: string } | undefined => { const u = plateArt(name); return u ? { backgroundImage: `url("${u}")` } : undefined; };
export const RIM = paint('rim'), RIM_FLASH = paint('rim-flash');
/** The pick's two flashes (`ancientPickSlam.ts`): the core the chosen one gathers into, and the bloom on the hero power. */
export const coreArt = (id: string): { backgroundImage: string } | undefined => paint(`core-${id}`);
export const PICK_FLASH = paint('pick-flash');
/** The line under an Ancient's name, in its colour. */
export const lineArt = (id: string): { backgroundImage: string } | undefined => paint(`line-${id}`);
