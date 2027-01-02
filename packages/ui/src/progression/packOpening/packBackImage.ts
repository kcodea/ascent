/**
 * THE CARD BACK AS A PICTURE, for the DOM row of a stack that plays itself (StackOpener.tsx): the scene's own painter
 * (packTextures.ts `paintPlainBack`, `paintRibbon`), run once its art has loaded, so a back in the row is the back the
 * scene showed a moment before. Each picture is made once and kept for the session.
 */
import type { CrateRarity, PackLook } from '@game/progression';
import { CARD_BACK_LOGO_SRC, CARD_BACK_PLATE_SRC, CARD_WINDOW_MASK_SRC, rarityIconSrc } from './packRarity';
import { paintPlainBack, paintRibbon } from './packTextures';

const load = (src: string): Promise<HTMLImageElement | undefined> => new Promise((done) => {
  const img = new Image();
  img.onload = () => { void (img.decode?.() ?? Promise.resolve()).catch(() => undefined).then(() => done(img)); };
  img.onerror = () => done(undefined); // (the painter has its own stand-in for each piece)
  img.src = src;
});
const picture = (c: HTMLCanvasElement): Promise<string> => new Promise((done) => {
  c.toBlob((b) => done(b ? URL.createObjectURL(b) : ''), 'image/webp', 0.92);
});

let back: Promise<string> | null = null;
/** The neutral back every card wears ('' if it could not be painted). */
export function cardBackImage(look: PackLook): Promise<string> {
  return (back ??= Promise.all([load(CARD_BACK_PLATE_SRC), load(CARD_BACK_LOGO_SRC), load(CARD_WINDOW_MASK_SRC)])
    .then(([plate, icon, window]) => picture(paintPlainBack(look, { plate, icon, window }))).catch(() => ''));
}

const seals = new Map<CrateRarity, Promise<string>>();
/** The guaranteed card's seal. */
export function sealImage(floor: CrateRarity): Promise<string> {
  let s = seals.get(floor);
  if (!s) { s = load(rarityIconSrc(floor)).then((medal) => picture(paintRibbon(floor, medal))).catch(() => ''); seals.set(floor, s); }
  return s;
}
