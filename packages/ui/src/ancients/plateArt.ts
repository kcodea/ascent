/** THE ANCIENT PLATE's ready-made pictures (`art/ancients/plate/`): `back` (the bronze plate with its shadow), `front`
 *  (its lip, the window cut out), and one `liquid-<id>` + `glow-<id>` per Ancient plus `gold` for the meter itself. Cut
 *  from the board's own frame, so the bronze and the light match it. */
const FILES = import.meta.glob('../art/ancients/plate/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const plateArt = (name: string): string | undefined => FILES[`../art/ancients/plate/${name}.webp`];
