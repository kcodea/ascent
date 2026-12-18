import { describe, expect, it } from 'vitest';
import {
  COPY_DX, COPY_W, DROP, LAYER, PIC, RX, drawDrop, dropHitAt, dropLength, dropPose, dropStartAt, flashAt, glassColor,
  kickFrames, recastLandMs, ringPixel, type DropLand, type DropPose, type DropSink, type DropSpot,
} from './dropDraw';
import { groupRecasts } from './dropFx';

interface Pic { layer: number; pic: number; x: number; y: number; w: number; h: number; heat: number; alpha: number; add: number }
const land = (x: number, delay = 0): DropLand => ({ x, y: 400, ax: x - 58, ay: 471, hx: x + 58, hy: 471, r: 22, delay });
const one = (over: Partial<DropSpot> = {}): DropSpot => ({ x: 500, y: 400, up: -1, self: false, wave: false, lands: [land(500)], ...over });
function frame(t: number, n: number, spot: DropSpot = one()): Pic[] {
  const out: Pic[] = [];
  const sink: DropSink = { q: (layer, pic, x, y, w, h, _rot, heat, alpha, add) => { if (alpha > 0.003) out.push({ layer, pic, x, y, w, h, heat, alpha, add }); } };
  drawDrop(sink, t, n, spot);
  return out;
}
const T = { x: 500, y: 400 };
const blank = (): DropPose => ({ x: 0, y: 0, s: 0, blur: 0, alpha: 0, rot: 0 });
const arts = (f: Pic[]): Pic[] => f.filter((p) => p.pic === PIC.ART);

describe('Multicast Drop In: the locked timing (R-FX-MULTICAST-DROP-01)', () => {
  it('lands the first extra cast at 440 ms and each further one 300 ms later', () => {
    expect(dropHitAt(0)).toBe(440);
    expect(dropHitAt(1)).toBe(740);
    expect(dropStartAt(0)).toBe(80);
    expect(dropLength(3)).toBeGreaterThan(1040 + DROP.tail - 1);
  });

  it("times a Shop spell's repeats to the landings and leaves a Ruby or Gift on the old stagger", () => {
    expect(recastLandMs(1, true)).toBe(440);
    expect(recastLandMs(2, true)).toBe(740);
    expect(recastLandMs(1, false)).toBe(200);
    expect(recastLandMs(3, false)).toBe(600);
  });
});

describe('Multicast Drop In: the copy', () => {
  it('starts at 1.4 times the minion, a little blurred, mostly solid, 12 px toward its caster side', () => {
    const p = dropPose(1, T, -1, blank())!;
    expect(p.s).toBeCloseTo(1.4, 2);
    expect(p.blur).toBeCloseTo(0.35, 2);
    expect(p.alpha).toBeCloseTo(0.8, 2);
    expect(p.y).toBeCloseTo(400 - 12, 1);
    expect(dropPose(1, T, 1, blank())!.y).toBeCloseTo(400 + 12, 1);
  });

  it('is minion sized and sharp as it touches, then shrinks a fifth and fades by half in the last 30 ms', () => {
    const touch = dropPose(DROP.fall - 30, T, -1, blank())!;
    expect(touch.s).toBeCloseTo(1, 3);
    expect(touch.blur).toBeCloseTo(0, 3);
    expect(touch.y).toBeCloseTo(400, 3);
    const end = dropPose(DROP.fall - 0.01, T, -1, blank())!;
    expect(end.s).toBeCloseTo(0.8, 2);
    expect(end.alpha).toBeCloseTo(0.4, 2);
  });

  it('only gets smaller on the way down, and is gone at the hit', () => {
    let last = Infinity;
    for (let a = 1; a < DROP.fall; a += 7) {
      const s = dropPose(a, T, -1, blank())!.s;
      expect(s).toBeLessThanOrEqual(last + 1e-9);
      last = s;
    }
    expect(dropPose(DROP.fall, T, -1, blank())).toBeNull();
    expect(dropPose(0, T, -1, blank())).toBeNull();
  });

  it('draws seven faint, paler copies round the sharp one only while it is still blurred', () => {
    const far = arts(frame(dropStartAt(0) + 20, 1));
    expect(far).toHaveLength(8);
    expect(far.filter((p) => p.alpha < 0.2)).toHaveLength(7);
    expect(far.slice(0, 7).every((p) => p.heat === 0.5)).toBe(true);
    expect(far[7]!.heat).toBeGreaterThan(0.08);
    const near = arts(frame(dropStartAt(0) + DROP.fall - 30.5, 1));
    expect(near).toHaveLength(1);
    expect(near[0]!.w).toBeCloseTo(COPY_W / 2, 0);
    expect(near[0]!.x).toBe(500 + COPY_DX);
    expect(near[0]!.heat).toBeCloseTo(0.08, 2);
  });

  it('has no copy before the drop starts or after it lands', () => {
    expect(arts(frame(40, 1))).toHaveLength(0);
    expect(arts(frame(dropHitAt(0) + 1, 1))).toHaveLength(0);
  });

  it('casts a shadow that tightens as the copy comes down', () => {
    const a = frame(dropStartAt(0) + 10, 1).find((p) => p.pic === PIC.DARK)!;
    const b = frame(dropStartAt(0) + DROP.fall - 40, 1).find((p) => p.pic === PIC.DARK)!;
    expect(a.layer).toBe(LAYER.UNDER);
    expect(a.add).toBe(0);
    expect(b.w).toBeLessThan(a.w);
    expect(b.alpha).toBeGreaterThan(a.alpha);
  });

  it('rings the minion that gives the spell back as the copy starts down, and only that one', () => {
    const t = dropStartAt(0) + 60;
    expect(frame(t, 1, one({ self: true })).filter((p) => p.pic === PIC.RING_THIN)).toHaveLength(1);
    expect(frame(t, 1).filter((p) => p.pic === PIC.RING_THIN)).toHaveLength(0);
  });
});

describe('Multicast Drop In: the landing', () => {
  it('rings both numbers where they are and breathes a halo off the minion, with nothing before the hit', () => {
    expect(frame(dropHitAt(0) - 1, 1).filter((p) => p.pic === PIC.RING_STAT || p.pic === PIC.RING_AURA)).toHaveLength(0);
    const f = frame(dropHitAt(0) + 60, 1);
    const stat = f.filter((p) => p.pic === PIC.RING_STAT);
    expect(stat.every((p) => p.layer === LAYER.TOP)).toBe(true);
    expect(stat.map((p) => p.x).sort((x, y) => x - y)).toEqual([500 - 58, 500 + 58]);
    expect(stat.every((p) => p.y === 471)).toBe(true);
    expect(f.filter((p) => p.pic === PIC.RING_AURA || p.pic === PIC.RING_PULSE)).toHaveLength(2);
    expect(f.filter((p) => p.layer === LAYER.UNDER && p.pic === PIC.GLOW).length).toBeGreaterThanOrEqual(2);
  });

  it('flashes the minion half way to white at the hit and lets it go in about 100 ms', () => {
    expect(flashAt(0)).toBeCloseTo(0.5, 5);
    expect(flashAt(100)).toBeLessThan(0.06);
    const f = frame(dropHitAt(0) + 5, 1).filter((p) => p.pic === PIC.FLASH);
    expect(f).toHaveLength(1);
    expect(f[0]!.add).toBe(0);
  });

  it('keeps the halo modest: the wide ring never passes 30% and reaches twice the minion', () => {
    let peak = 0, far = 0;
    for (let b = 330; b < 620; b += 10) for (const p of frame(dropHitAt(0) + b, 1)) if (p.pic === PIC.RING_AURA) { peak = Math.max(peak, p.alpha); far = Math.max(far, p.w / RX); }
    expect(peak).toBeLessThanOrEqual(0.3);
    expect(far).toBeLessThanOrEqual(2.001);
  });

  it('is over, with nothing left on screen, when the play ends', () => {
    expect(frame(dropLength(1) + 1, 1)).toHaveLength(0);
    expect(frame(dropLength(3) + 1, 3)).toHaveLength(0);
  });

  it('shows one copy per extra cast: three casts are three drops and three landings', () => {
    for (let k = 0; k < 3; k++) {
      expect(arts(frame(dropStartAt(k) + 150, 3)).filter((p) => p.alpha > 0.3)).toHaveLength(1);
      expect(frame(dropHitAt(k) + 20, 3).filter((p) => p.pic === PIC.RING_STAT).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('a spell with no target rolls a wide ring out over the row and lands on each minion, the far ones later', () => {
    const spot = one({ wave: true, lands: [land(300, 20), land(500, 0), land(700, 20)] });
    const at = frame(dropHitAt(0) + 10, 1, spot);
    expect(at.filter((p) => p.pic === PIC.RING_THIN)).toHaveLength(1);
    expect(at.filter((p) => p.pic === PIC.RING_STAT).map((p) => p.x).sort((x, y) => x - y)).toEqual([442, 558]);
    expect(frame(dropHitAt(0) + 30, 1, spot).filter((p) => p.pic === PIC.RING_STAT)).toHaveLength(6);
  });

  it('is the same picture on the enemy side, mirrored top to bottom', () => {
    const mine = arts(frame(dropStartAt(0) + 30, 1, one({ up: -1 }))), theirs = arts(frame(dropStartAt(0) + 30, 1, one({ up: 1 })));
    expect(theirs).toHaveLength(mine.length);
    mine.forEach((p, i) => {
      expect(theirs[i]!.w).toBeCloseTo(p.w, 6);
      expect(theirs[i]!.alpha).toBeCloseTo(p.alpha, 6);
    });
    expect(theirs.at(-1)!.y - 400).toBeCloseTo(-(mine.at(-1)!.y - 400), 6);
  });

  it('is a pure function of time: the same frame twice is the same picture', () => {
    expect(frame(620, 2)).toEqual(frame(620, 2));
  });
});

describe('Multicast Drop In: small parts', () => {
  it('flinches the minion and leaves it at its own size', () => {
    const k = kickFrames();
    expect(Number(k[0]!.scale)).toBeCloseTo(0.88, 2);
    expect(k.at(-1)!.scale).toBe('1');
  });

  it('colours its light Mirror blue, dark to white', () => {
    expect(glassColor(0)).toBe(0x060d1f);
    expect(glassColor(0.5)).toBe(0x6fa8ff);
    expect(glassColor(1)).toBe(0xffffff);
  });

  it('paints each ring as a band at 0.82 of its radius, hottest in the middle', () => {
    for (const kind of [PIC.RING_AURA, PIC.RING_PULSE, PIC.RING_STAT, PIC.RING_THIN]) {
      expect(ringPixel(kind, 0.3, 1).a).toBeLessThan(0.01);
      expect(ringPixel(kind, 0.82, 1).a).toBeGreaterThan(0.3);
      expect(ringPixel(kind, 0.82, 1).heat).toBeGreaterThan(ringPixel(kind, 0.9, 1).heat);
    }
  });

  it('groups an action by where the spell landed, counting each extra cast once', () => {
    const r = (targetUid?: string, self?: boolean) => ({ spellId: 'sp_flutter', ...(targetUid ? { targetUid } : {}), ...(self ? { self: true as const } : {}), phase: 'recruit' as const });
    expect(groupRecasts([r('a'), r('a', true), r('b'), r('a')])).toEqual([
      { spellId: 'sp_flutter', targetUid: 'a', casts: 3, self: true },
      { spellId: 'sp_flutter', targetUid: 'b', casts: 1, self: false },
    ]);
    expect(groupRecasts([r(), r()])).toEqual([{ spellId: 'sp_flutter', targetUid: null, casts: 2, self: false }]);
  });
});
