/** SHOP BUFFS in a fight: the word Shop and the two medallions, painted once in the game's number style (R-SHOP-STIR-02). */
import { Container, Sprite, Texture, type Renderer } from 'pixi.js';
import { formatStat } from '../formatStat';
import type { MedalPose, WordPose } from './fightDraw';

const FONT = 'Outfit, sans-serif';
const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (g) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; draw(g); }
  return Texture.from(c, true);
};
interface Word { body: Texture; lit: Texture }
let word: Word | null = null;
/** The word, and the same word as one flat light (its flash as the buff lands). Needs the game's font. */
function paintWord(): Word {
  const text = (g: CanvasRenderingContext2D): void => {
    g.font = `900 104px ${FONT}`; g.lineWidth = 16; g.strokeStyle = '#3b1c66'; g.strokeText('Shop', 210, 80);
    const q = g.createLinearGradient(0, 30, 0, 125);
    q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#e3c8ff');
    g.fillStyle = q; g.fillText('Shop', 210, 80);
  };
  return { body: paint(420, 150, text), lit: paint(420, 150, (g) => { text(g); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#eaccff'; g.fillRect(0, 0, 420, 150); }) };
}

const DISC = 136, COLOURS = { attack: '#f0a32a', health: '#ff5a4f' } as const;
function paintMedal(c: HTMLCanvasElement, colour: string, value: number): void {
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, DISC, DISC);
  g.translate(DISC / 2, DISC / 2);
  for (const [r, fill] of [[65, '#9c6f24'], [60, '#f6e3ad'], [53, colour]] as const) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
  const s = `+${formatStat(value)}`;
  g.font = `900 ${s.length < 3 ? 66 : s.length < 4 ? 50 : s.length < 5 ? 42 : 34}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#2a1508';
  g.strokeText(s, 0, 4); g.fillStyle = '#fff'; g.fillText(s, 0, 4);
}
class Medal {
  readonly sprite = new Sprite();
  private readonly canvas = document.createElement('canvas');
  private readonly tex: Texture;
  private shown = NaN;
  constructor(private readonly colour: string) {
    this.canvas.width = this.canvas.height = DISC;
    this.tex = Texture.from(this.canvas, true);
    this.sprite.texture = this.tex; this.sprite.anchor.set(0.5); this.sprite.visible = false;
  }
  set(value: number): void {
    if (value === this.shown) return;
    this.shown = value;
    paintMedal(this.canvas, this.colour, value);
    this.tex.source.update();
  }
}

/** The word and the medallions of one pop-up. Pooled with it. */
export class PopArt {
  readonly word = new Container();
  readonly medals = new Container();
  private readonly body = new Sprite();
  private readonly lit = new Sprite();
  private readonly attack = new Medal(COLOURS.attack);
  private readonly health = new Medal(COLOURS.health);
  constructor() {
    for (const s of [this.body, this.lit]) { s.anchor.set(0.5); this.word.addChild(s); }
    this.medals.addChild(this.attack.sprite, this.health.sprite);
  }
  upload(renderer: Renderer): void {
    word ??= paintWord();
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    this.attack.set(1); this.health.set(1);
    try { for (const t of [word.body, word.lit, this.attack.sprite.texture, this.health.sprite.texture]) system?.initSource?.(t.source); } catch { /* a lost context: the first draw uploads them */ }
  }
  /** `attack` and `health`: what has been gained so far. A stat it does not raise has no medallion. */
  draw(w: WordPose, m: MedalPose, attack: number, health: number): void {
    word ??= paintWord();
    this.word.visible = w.al > 0.003;
    this.body.texture = word.body; this.lit.texture = word.lit;
    for (const s of [this.body, this.lit]) { s.position.set(0, w.y); s.width = w.h * 2.8; s.height = w.h; }
    this.body.alpha = w.al; this.lit.alpha = w.al * w.flash;
    const both = attack > 0 && health > 0;
    for (const [medal, value, side] of [[this.attack, attack, -1], [this.health, health, 1]] as const) {
      medal.sprite.visible = value > 0 && m.al > 0.003;
      if (!medal.sprite.visible) continue;
      medal.set(value);
      medal.sprite.position.set(both ? side * 36 : 0, m.y);
      medal.sprite.width = medal.sprite.height = m.z;
      medal.sprite.alpha = m.al;
    }
  }
  hide(): void { this.word.visible = false; this.attack.sprite.visible = this.health.sprite.visible = false; }
}
/** The game's font, so the word is never painted in a stand-in. */
export const popFont = (): Promise<unknown> => (typeof document !== 'undefined' && document.fonts ? Promise.all([document.fonts.load(`900 104px ${FONT}`, 'Shop'), document.fonts.load(`900 66px ${FONT}`, '+0123456789')]).catch(() => null) : Promise.resolve(null));
