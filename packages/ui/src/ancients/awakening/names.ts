import { ANCIENTS, type AncientId } from '@game/sim';
import type { Engine } from './engine';
import pirata from './fonts/pirata-one-400.woff2?url';
import limelight from './fonts/limelight-400.woff2?url';
import caesar from './fonts/caesar-dressing-400.woff2?url';
import macondo from './fonts/macondo-swash-caps-400.woff2?url';
import poiret from './fonts/poiret-one-400.woff2?url';
import uncial from './fonts/uncial-antiqua-400.woff2?url';

/** SIX VOICES (owner 2026-12-29: "i like six voices"): each Ancient's name in lettering cut to its character. A word is
 *  drawn once on a canvas (red = the letter, green = a wide glow, blue = a soft edge for the bevel) and lit in the
 *  shader. The descriptions keep the game's own lettering ("i want the lettering on the ancient descriptions to be the
 *  original"). */
export interface NameWord { t: WebGLTexture; w: number; h: number }
const VOICES: Readonly<Record<AncientId, { family: string; url: string; caps: boolean; fat: number }>> = {
  death: { family: 'Pirata One', url: pirata, caps: false, fat: 0 },
  fortune: { family: 'Limelight', url: limelight, caps: true, fat: 0 },
  war: { family: 'Caesar Dressing', url: caesar, caps: true, fat: 2 },
  genesis: { family: 'Macondo Swash Caps', url: macondo, caps: true, fat: 0 },
  time: { family: 'Poiret One', url: poiret, caps: true, fat: 3.4 },
  bonds: { family: 'Uncial Antiqua', url: uncial, caps: false, fat: 0 },
};
const W = 250, H = 84, PAD = 84, PX = 2;

export async function loadVoices(): Promise<void> {
  await Promise.all(Object.values(VOICES).map(async (v) => { document.fonts.add(await new FontFace(v.family, `url(${v.url})`).load()); }));
}

export function nameWord(e: Engine, id: AncientId): NameWord {
  const v = VOICES[id], short = ANCIENTS[id].name.replace(/^Ancient of /, ''), text = v.caps ? short.toUpperCase() : short;
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = (W + PAD * 2) * PX; c.height = (H + PAD * 2) * PX;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  const paint = (): void => {
    g.font = `200px "${v.family}"`;
    const m = g.measureText(text), left = m.actualBoundingBoxLeft, bw = m.actualBoundingBoxRight + left, bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, k = Math.min(W / bw, H / bh);
    g.translate(W / 2, H / 2); g.scale(k, k); g.translate(left - bw / 2, m.actualBoundingBoxAscent - bh / 2);
    g.fillText(text, 0, 0);
    if (v.fat) { g.lineWidth = v.fat / k; g.strokeText(text, 0, 0); }
  };
  // A glow is the shadow of a word drawn far off the canvas.
  const pass = (col: string, blur: number, times: number): void => {
    for (let i = 0; i < times; i++) {
      g.save();
      if (blur) { g.shadowColor = col; g.shadowBlur = blur * PX; g.shadowOffsetX = 9000; g.translate(-9000, 0); }
      g.scale(PX, PX); g.translate(PAD, PAD);
      g.fillStyle = g.strokeStyle = blur ? '#fff' : col;
      paint();
      g.restore();
    }
  };
  pass('#f00', 0, 1); pass('#0f0', 34, 2); pass('#00f', 4, 1);
  return { t: e.tex(c, false), w: W / 2 + PAD, h: H / 2 + PAD };
}
