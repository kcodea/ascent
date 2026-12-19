/**
 * The Ping Pong attack's textures, painted ONCE per session on 2D canvases and kept (on top of the shared Blast / Arcana
 * set it reuses for glows, rings, stars, sparks and streaks). A meme, so these are drawn props on purpose, but crisp:
 * painted at twice their drawn size, clean gradients, one dark outline weight throughout.
 *  - BALL: a lit cream ping pong ball with a warm rim.
 *  - SHADOW: a soft dark disc (the ball's and the portrait's shadow on the board).
 *  - PADDLE (two: the hero's red rubber, the target's black): a round head on a wooden handle, the head's centre at
 *    the texture's anchor; and the target's paddle cut in two HALVES (its Tier 4 snap).
 *  - NET: a mesh panel between two posts with a white tape along the top (the base is the texture's bottom edge).
 *  - WORDS: the comic sound words, heavy rounded letters in white with a dark outline (tinted per use), each its own
 *    width. The GAME! stamp is a red rubber stamp (box and letters). The SCOREBOARD plate and its two numbers.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroPongTextures, PongWord } from './heroPongScene';

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

export const BALL_PX = 96;
/** The paddle: the head's diameter in texture px, and the whole texture (head + handle). */
export const PADDLE_HEAD = 128;
export const PADDLE_W = 148;
export const PADDLE_H = 236;
/** Where the head's centre sits in the paddle texture (its anchor). */
export const PADDLE_ANCHOR_Y = (10 + PADDLE_HEAD / 2) / PADDLE_H;
export const NET_W = 512;
export const NET_H = 96;
export const WORD_H = 128;
export const SCORE_W = 320;
export const SCORE_H = 112;
export const DIGIT_W = 112;

const FONT = '"Outfit", "Arial Black", "Helvetica Neue", sans-serif';
const INK = 'rgba(22,12,40,0.96)';

function paintBall(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  const r = D / 2 - 3, cx = D / 2, cy = D / 2;
  const gr = g.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.05, cx, cy, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#fff3df'); gr.addColorStop(0.86, '#ffd49a'); gr.addColorStop(1, '#e89a45');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  // The seam: a faint line round the ball (it shows the spin when the sprite turns).
  g.strokeStyle = 'rgba(200,120,50,0.35)'; g.lineWidth = D * 0.02;
  g.beginPath(); g.ellipse(cx, cy, r * 0.96, r * 0.32, 0.5, 0, Math.PI * 2); g.stroke();
  // A small specular glint.
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(cx - r * 0.38, cy - r * 0.44, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(110,55,15,0.7)'; g.lineWidth = D * 0.03;
  g.beginPath(); g.arc(cx, cy, r - D * 0.012, 0, Math.PI * 2); g.stroke();
  return k.c;
}

function paintShadow(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  const gr = g.createRadialGradient(D / 2, D / 2, 0, D / 2, D / 2, D / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, D, D);
  return k.c;
}

/** A paddle: the head's centre at (W/2, 10 + HEAD/2); `half` -1 / 1 paints only the left / right half (the snap). */
function paintPaddle(rubber: string, rubberDark: string, half: 0 | -1 | 1): HTMLCanvasElement | null {
  const k = canvas(PADDLE_W, PADDLE_H); if (!k) return null;
  const g = k.g;
  const cx = PADDLE_W / 2, cy = 10 + PADDLE_HEAD / 2, R = PADDLE_HEAD / 2;
  if (half) {
    // A jagged break down the middle.
    g.beginPath();
    const jag = [0, 7, -5, 8, -6, 5, -4, 6, 0];
    const top = 4, bot = PADDLE_H - 4;
    g.moveTo(half < 0 ? 0 : PADDLE_W, 0);
    for (let i = 0; i < jag.length; i++) g.lineTo(cx + jag[i]!, top + ((bot - top) * i) / (jag.length - 1));
    g.lineTo(half < 0 ? 0 : PADDLE_W, PADDLE_H);
    g.closePath();
    g.clip();
  }
  g.lineJoin = 'round';
  // The handle: a rounded wooden grip with two dark rivets and grain.
  const hw = 30, hy0 = cy + R - 10, hy1 = PADDLE_H - 6;
  const hg = g.createLinearGradient(cx - hw / 2, 0, cx + hw / 2, 0);
  hg.addColorStop(0, '#a8682f'); hg.addColorStop(0.45, '#e2a565'); hg.addColorStop(1, '#94592a');
  g.fillStyle = hg; g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.roundRect(cx - hw / 2, hy0, hw, hy1 - hy0, 11); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(110,60,20,0.45)'; g.lineWidth = 2;
  for (const dx of [-6, 2, 8]) { g.beginPath(); g.moveTo(cx + dx, hy0 + 18); g.lineTo(cx + dx + 1, hy1 - 12); g.stroke(); }
  // The head: a wooden rim, then the rubber face with a soft sheen and a fine pimpled texture.
  const rim = g.createLinearGradient(0, cy - R, 0, cy + R);
  rim.addColorStop(0, '#f3c98f'); rim.addColorStop(1, '#c4844a');
  g.fillStyle = rim; g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.arc(cx, cy, R - 3, 0, Math.PI * 2); g.fill(); g.stroke();
  const rr = R - 11;
  const rub = g.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
  rub.addColorStop(0, rubber); rub.addColorStop(1, rubberDark);
  g.fillStyle = rub; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.clip();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = cy - rr; y < cy + rr; y += 7) for (let x = cx - rr + ((y / 7) % 2) * 3.5; x < cx + rr; x += 7) { g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(cx - rr * 0.32, cy - rr * 0.42, rr * 0.42, rr * 0.22, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
  // The handle's cap over the head's rim (the throat).
  g.fillStyle = hg; g.strokeStyle = INK; g.lineWidth = 4;
  g.beginPath(); g.roundRect(cx - hw / 2 - 2, cy + R - 22, hw + 4, 26, 8); g.fill(); g.stroke();
  return k.c;
}

function paintNet(W: number, H: number): HTMLCanvasElement | null {
  const k = canvas(W, H); if (!k) return null;
  const g = k.g;
  const post = 10, top = 14, bot = H - 2;
  // The mesh (translucent), clipped between the posts.
  g.fillStyle = 'rgba(235,240,255,0.16)'; g.fillRect(post, top, W - post * 2, bot - top);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5;
  for (let x = post + 10; x < W - post; x += 12) { g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke(); }
  for (let y = top + 10; y < bot; y += 12) { g.beginPath(); g.moveTo(post, y); g.lineTo(W - post, y); g.stroke(); }
  // The white tape along the top, outlined.
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 3;
  g.beginPath(); g.roundRect(post - 2, top - 7, W - post * 2 + 4, 12, 4); g.fill(); g.stroke();
  // The posts.
  for (const x of [post / 2 + 1, W - post / 2 - 1]) {
    g.fillStyle = '#3a3a46'; g.strokeStyle = INK; g.lineWidth = 3;
    g.beginPath(); g.roundRect(x - 5, 2, 10, H - 4, 3); g.fill(); g.stroke();
  }
  return k.c;
}

/** A comic word: heavy rounded letters, white with a dark outline (tinted per use), sized to its own width. */
function paintWord(text: string, H: number, italic: boolean): HTMLCanvasElement | null {
  const probe = canvas(4, 4); if (!probe) return null;
  const size = Math.round(H * 0.62);
  const font = `${italic ? 'italic ' : ''}900 ${size}px ${FONT}`;
  probe.g.font = font;
  const w = Math.ceil(probe.g.measureText(text).width + size * 0.5);
  const k = canvas(Math.max(32, w), H); if (!k) return null;
  const g = k.g;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const x = k.c.width / 2, y = H / 2 + 3;
  g.strokeStyle = INK; g.lineWidth = size * 0.24; g.strokeText(text, x, y);
  g.fillStyle = '#ffffff'; g.fillText(text, x, y);
  return k.c;
}

/** The GAME! stamp: a red rubber stamp (a rounded box and the word), slightly worn. */
function paintStamp(text: string): HTMLCanvasElement | null {
  const W = 420, H = 160;
  const k = canvas(W, H); if (!k) return null;
  const g = k.g;
  g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.lineJoin = 'round';
  g.beginPath(); g.roundRect(16, 16, W - 32, H - 32, 16); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.roundRect(32, 32, W - 64, H - 64, 10); g.stroke();
  g.font = `900 ${Math.round(H * 0.5)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.fillText(text, W / 2, H / 2 + 4);
  // Worn ink: a few specks knocked out.
  g.globalCompositeOperation = 'destination-out';
  let s = 7;
  for (let i = 0; i < 70; i++) {
    s = (s * 16807) % 2147483647;
    const x = (s % W), y = ((s >> 8) % H);
    g.fillStyle = `rgba(0,0,0,${0.35 + ((s >> 4) % 50) / 100})`;
    g.beginPath(); g.arc(x, y, 1 + ((s >> 3) % 3), 0, Math.PI * 2); g.fill();
  }
  return k.c;
}

/** The scoreboard plate: a dark board with a light rim, the colon, and the TARGET's 10 on the right (the striker's number is its own sprite). */
function paintScore(): HTMLCanvasElement | null {
  const k = canvas(SCORE_W, SCORE_H); if (!k) return null;
  const g = k.g;
  const bg = g.createLinearGradient(0, 0, 0, SCORE_H);
  bg.addColorStop(0, '#2a2340'); bg.addColorStop(1, '#120e1e');
  g.fillStyle = bg; g.strokeStyle = '#f4f0ff'; g.lineWidth = 6; g.lineJoin = 'round';
  g.beginPath(); g.roundRect(6, 6, SCORE_W - 12, SCORE_H - 12, 16); g.fill(); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 3;
  g.beginPath(); g.roundRect(2, 2, SCORE_W - 4, SCORE_H - 4, 18); g.stroke();
  // Two dark digit windows.
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.roundRect(22, 18, DIGIT_W, SCORE_H - 36, 10); g.fill();
  g.beginPath(); g.roundRect(SCORE_W - 22 - DIGIT_W, 18, DIGIT_W, SCORE_H - 36, 10); g.fill();
  g.font = `900 ${Math.round(SCORE_H * 0.56)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.fillText(':', SCORE_W / 2, SCORE_H / 2 - 2);
  g.fillStyle = '#8ab4ff'; g.fillText('10', SCORE_W - 22 - DIGIT_W / 2, SCORE_H / 2 + 2);
  return k.c;
}

/** The striker's number on the scoreboard (red). */
function paintDigit(text: string): HTMLCanvasElement | null {
  const k = canvas(DIGIT_W, SCORE_H); if (!k) return null;
  const g = k.g;
  g.font = `900 ${Math.round(SCORE_H * 0.56)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ff5a4f'; g.fillText(text, DIGIT_W / 2, SCORE_H / 2 + 2);
  return k.c;
}

/** Every word the attack says, and whether it leans (italic). */
export const PONG_WORD_TEXT: Record<PongWord, [string, boolean]> = {
  pok: ['POK!', true], pik: ['PIK!', true], tok: ['TOK!', true], tik: ['tik', false], bonk: ['BONK!', true], tap: ['tap', false],
  drop: ['drop shot...', true], plink: ['plink', false], plk: ['plk', false], boop: ['boop.', false], smash: ['SMASH!', true], mega: ['MEGA SMASH!', true],
};

let cached: HeroPongTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the style then skips Pixi). */
export function heroPongTextures(): HeroPongTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const ball = paintBall(BALL_PX), shadow = paintShadow(64), net = paintNet(NET_W, NET_H);
  const heroPaddle = paintPaddle('#ff4a4a', '#b81d24', 0), foePaddle = paintPaddle('#3d3d48', '#16161c', 0);
  const halfL = paintPaddle('#3d3d48', '#16161c', -1), halfR = paintPaddle('#3d3d48', '#16161c', 1);
  const stamp = paintStamp('GAME!'), score = paintScore(), ten = paintDigit('10'), eleven = paintDigit('11');
  const words = Object.fromEntries(Object.entries(PONG_WORD_TEXT).map(([k, [t, it]]) => [k, paintWord(t, WORD_H, it)])) as Record<PongWord, HTMLCanvasElement | null>;
  if (!base || !ball || !shadow || !net || !heroPaddle || !foePaddle || !halfL || !halfR || !stamp || !score || !ten || !eleven || Object.values(words).some((w) => !w)) return null;
  cached = {
    ...base, ball: tex(ball), shadow: tex(shadow), net: tex(net), heroPaddle: tex(heroPaddle), foePaddle: tex(foePaddle), halfL: tex(halfL), halfR: tex(halfR),
    stamp: tex(stamp), score: tex(score), ten: tex(ten), eleven: tex(eleven),
    words: Object.fromEntries(Object.entries(words).map(([k, c]) => [k, tex(c!)])) as Record<PongWord, Texture>,
  };
  return cached;
}
