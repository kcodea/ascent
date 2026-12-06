/**
 * THE FOLD'S PIXI SCENE: panes of light that fold in 3D, the dark starry space they leave, fine glowing creases, the
 * crumple's facets and starburst, and the origami sheet with its crease grid. Built on the shared pooled scene
 * (`FxPool`): the motes, sparks, rings and flashes are its fire-and-forget sprites.
 *
 * Everything that lasts (creases, panes, the dark, the stars, the facets, the burst, the grid) is made ONCE when the
 * blow is set up (during the damage formation) and then only moved, tinted and faded by `render(t)`, which is a pure
 * function of the attack clock: a pane's corners are projected in perspective (`paneProject`) and written into its
 * small mesh's vertex array in place. Nothing is built on a hot beat; no Graphics, no filters.
 *
 * Layers, bottom to top: the dark (normal blend), the stars, the panes, the facets, the lines (all additive), then the
 * pool's own four layers (its particles over everything).
 */
import { Container, MeshSimple, Sprite, type Texture } from 'pixi.js';
import { FxPool } from '../heroAttack/fxPool';
import { clamp01, easeOutCubic, mixColor, whiten, type Pt } from '../heroAttack/easing';
import { KO_CYAN, KO_LILAC, KO_MAGENTA } from '../heroAttack/knockout';
import { paneProject, type FoldGeo, type FoldPlan, type PaneGeo, type Rect } from './heroFoldConfig';
import { FACET_PX, GLOW_PX, LINE_H, LINE_W, PANE_PX, RING_PX, STAR_PX, VOID_PX, WASH_PX } from './heroFoldTextures';

export interface HeroFoldTextures {
  glow: Texture; line: Texture; taper: Texture; pane: Texture; back: Texture; void: Texture; facet: Texture; ring: Texture; star: Texture; wash: Texture;
}

export interface FoldColors { crease: number; core: number; edge: number; back: number; void: number; star: number; side: number }

export interface FoldLook {
  paneAlpha: number; sheetAlpha: number; voidAlpha: number; perspective: number; lineWidth: number; impactSize: number;
  foldOver: number; crushTo: number; gridMs: number; springMs: number;
}

/** Hard cap on the pool's fire-and-forget sprites (the persistent pieces are counted apart and bounded by the geometry caps). */
export const MAX_FOLD_SPRITES = 360;
/** A pane mesh's grid: columns along the crease, rows off it (rows keep the perspective smooth). */
const NS = 4;
const ND = 6;

const ei3 = (u: number): number => { const x = clamp01(u); return x * x * x; };
const eio3 = (u: number): number => { const x = clamp01(u); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const seg = (t: number, a: number, b: number): number => clamp01((t - a) / Math.max(1e-6, b - a));
const elastic = (u: number): number => {
  const x = clamp01(u);
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

/** A fine line of light: a wide soft glow and a thin bright core, both one stretched sprite. */
class GlowLine {
  readonly glow: Sprite;
  readonly core: Sprite;
  constructor(parent: Container, t: Texture) {
    this.glow = new Sprite(t); this.core = new Sprite(t);
    for (const s of [this.glow, this.core]) { s.anchor.set(0, 0.5); s.blendMode = 'add'; s.visible = false; parent.addChild(s); }
  }
  set(x0: number, y0: number, x1: number, y1: number, a: number, w: number, glowTint: number, coreTint: number, glowW = 6): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (!(a > 0.004) || len < 0.5) { this.hide(); return; }
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const sx = len / LINE_W;
    this.glow.visible = true; this.core.visible = true;
    this.glow.position.set(x0, y0); this.core.position.set(x0, y0);
    this.glow.rotation = ang; this.core.rotation = ang;
    this.glow.scale.set(sx, (w * glowW) / LINE_H); this.core.scale.set(sx, (w * 1.6) / LINE_H);
    this.glow.tint = glowTint; this.core.tint = coreTint;
    this.glow.alpha = Math.min(1, a * 0.42); this.core.alpha = Math.min(1, a);
  }
  hide(): void { this.glow.visible = false; this.core.visible = false; }
}

/** A pane of light on a small mesh: written in place from its projected grid every frame it shows. */
class PaneMesh {
  readonly mesh: MeshSimple;
  private readonly v: Float32Array;
  constructor(parent: Container, t: Texture) {
    const n = (NS + 1) * (ND + 1);
    this.v = new Float32Array(n * 2);
    const uv = new Float32Array(n * 2);
    const idx = new Uint32Array(NS * ND * 6);
    let q = 0;
    for (let j = 0; j <= ND; j++) for (let i = 0; i <= NS; i++) { const k = j * (NS + 1) + i; uv[k * 2] = i / NS; uv[k * 2 + 1] = j / ND; }
    for (let j = 0; j < ND; j++) for (let i = 0; i < NS; i++) {
      const a = j * (NS + 1) + i, b = a + 1, c = a + NS + 1, d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = c;
    }
    this.mesh = new MeshSimple({ texture: t, vertices: this.v, uvs: uv, indices: idx });
    this.mesh.blendMode = 'add';
    this.mesh.visible = false;
    parent.addChild(this.mesh);
  }
  /** Project the pane turned `phi` about its crease. */
  place(g: PaneGeo, phi: number, eye: number): void {
    for (let j = 0; j <= ND; j++) {
      const dd = (j / ND) * g.depth;
      for (let i = 0; i <= NS; i++) {
        const s = (i / NS - 0.5) * 2 * g.span;
        const p = paneProject(g, s, dd, phi, eye);
        const k = (j * (NS + 1) + i) * 2;
        this.v[k] = p.x; this.v[k + 1] = p.y;
      }
    }
    try { this.mesh.vertices = this.v; } catch { /* headless */ }
  }
  /** A flat axis-aligned rect (the origami packet). */
  rect(r: Rect): void {
    for (let j = 0; j <= ND; j++) for (let i = 0; i <= NS; i++) {
      const k = (j * (NS + 1) + i) * 2;
      this.v[k] = r[0] + ((r[2] - r[0]) * i) / NS; this.v[k + 1] = r[1] + ((r[3] - r[1]) * j) / ND;
    }
    try { this.mesh.vertices = this.v; } catch { /* headless */ }
  }
  hide(): void { this.mesh.visible = false; }
}

/** The pane / flap of a Tier 4 fold, as the pane geometry `paneProject` takes. */
function stepPane(r: Rect, mv: Rect, axis: 'x' | 'y', c: number): PaneGeo {
  if (axis === 'x') {
    const side = (mv[0] + mv[2]) / 2 > c ? 1 : -1;
    return { p: { x: c, y: (r[1] + r[3]) / 2 }, u: { x: 0, y: 1 }, n: { x: side, y: 0 }, span: (r[3] - r[1]) / 2, depth: mv[2] - mv[0] };
  }
  const side = (mv[1] + mv[3]) / 2 > c ? 1 : -1;
  return { p: { x: (r[0] + r[2]) / 2, y: c }, u: { x: 1, y: 0 }, n: { x: 0, y: side }, span: (r[2] - r[0]) / 2, depth: mv[3] - mv[1] };
}

const inRect = (x: number, y: number, r: Rect): boolean => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

export class HeroFoldScene extends FxPool {
  private readonly own: Container;
  private readonly darkL = new Container();
  private readonly starL = new Container();
  private readonly paneL = new Container();
  private readonly facetL = new Container();
  private readonly lineL = new Container();
  private readonly creases: GlowLine[] = [];
  private readonly heads: Sprite[] = [];
  private readonly panes: PaneMesh[] = [];
  private readonly paneEdges: GlowLine[] = [];
  private readonly voids: Sprite[] = [];
  private readonly stars: Sprite[] = [];
  private readonly pinch: GlowLine[] = [];
  private pinchGlow: Sprite | null = null;
  private readonly facets: Sprite[] = [];
  private hole: Sprite | null = null;
  private hole2: Sprite | null = null;
  private rim: Sprite | null = null;
  private readonly burstL: GlowLine[] = [];
  private readonly beads: Sprite[] = [];
  private burstRing: Sprite | null = null;
  // Tier 4
  private packet: PaneMesh | null = null;
  private flap: PaneMesh | null = null;
  private readonly bands: Sprite[] = [];
  private mvDark: Sprite | null = null;
  private underDim: Sprite | null = null;
  private readonly outline: GlowLine[] = [];
  private hinge: GlowLine | null = null;
  private crushGlow: Sprite[] = [];
  private readonly grid: GlowLine[] = [];
  private readonly nodes: Sprite[] = [];
  private sheetFlash: Sprite | null = null;
  /** Live dark (for the stars): a function of the point, set each frame. */
  private darkness: (x: number, y: number) => number = () => 0;
  private gridTint: number[] = [];

  constructor(
    private readonly tex: HeroFoldTextures,
    private readonly colors: FoldColors,
    private readonly look: FoldLook,
    private readonly plan: FoldPlan,
    private readonly geo: FoldGeo,
    private readonly target: Pt,
    private readonly radius: number,
    scale = 1,
    seed = 1,
  ) {
    super('heroFold', [tex.glow, tex.line, tex.taper, tex.pane, tex.back, tex.void, tex.facet, tex.ring, tex.star, tex.wash], scale, seed, MAX_FOLD_SPRITES);
    this.own = new Container();
    this.own.label = 'heroFold-own';
    this.own.addChild(this.darkL, this.starL, this.paneL, this.facetL, this.lineL);
    this.root.addChildAt(this.own, 0);
    this.build();
  }

  // ── built once, during the damage formation ─────────────────────────────────────────────────────────────────

  private sprite(parent: Container, t: Texture, blend: 'add' | 'normal', anchor = 0.5): Sprite {
    const s = new Sprite(t);
    s.anchor.set(anchor); s.blendMode = blend; s.visible = false;
    parent.addChild(s);
    return s;
  }

  private build(): void {
    const { tex, geo, plan } = this;
    if (plan.reduced) return;
    for (let i = 0; i < 2; i++) this.pinch.push(new GlowLine(this.lineL, tex.line));
    this.pinchGlow = this.sprite(this.lineL, tex.glow, 'add');
    for (let i = 0; i < geo.creases.length; i++) {
      this.creases.push(new GlowLine(this.lineL, tex.line));
      this.heads.push(this.sprite(this.lineL, tex.glow, 'add'));
    }
    for (let i = 0; i < geo.panes.length; i++) {
      this.voids.push(this.sprite(this.darkL, tex.void, 'normal'));
      this.panes.push(new PaneMesh(this.paneL, tex.pane));
      for (let e = 0; e < 3; e++) this.paneEdges.push(new GlowLine(this.lineL, tex.line));
    }
    for (let i = 0; i < geo.stars.length; i++) {
      const s = this.sprite(this.starL, tex.star, 'add');
      s.tint = i % 3 === 0 ? this.colors.edge : this.colors.star;
      this.stars.push(s);
    }
    if (plan.kind === 'crumple') {
      this.hole = this.sprite(this.darkL, tex.glow, 'normal');
      this.hole.tint = this.colors.void;
      this.hole2 = this.sprite(this.darkL, tex.glow, 'normal');
      this.hole2.tint = this.colors.void;
      for (const f of geo.facets) {
        const s = this.sprite(this.facetL, tex.facet, 'add');
        s.tint = f.lit > 0.5 ? whiten(this.colors.crease, 0.25) : mixColor(this.colors.edge, this.colors.back, f.lit * 1.6);
        this.facets.push(s);
      }
      this.rim = this.sprite(this.lineL, tex.ring, 'add');
      this.burstRing = this.sprite(this.lineL, tex.ring, 'add');
      for (let i = 0; i < geo.burst.length; i++) {
        const l = new GlowLine(this.lineL, tex.taper);
        this.burstL.push(l);
        this.beads.push(this.sprite(this.lineL, tex.glow, 'add'));
      }
    }
    if (plan.kind === 'origami' && geo.sheet) {
      this.underDim = this.sprite(this.darkL, tex.wash, 'normal', 0);
      for (let i = 0; i < 4; i++) this.bands.push(this.sprite(this.darkL, tex.wash, 'normal', 0));
      this.mvDark = this.sprite(this.darkL, tex.wash, 'normal', 0);
      for (const s of [this.underDim, this.mvDark, ...this.bands]) s.tint = this.colors.void;
      this.packet = new PaneMesh(this.paneL, tex.pane);
      this.flap = new PaneMesh(this.paneL, tex.pane);
      for (let i = 0; i < 4; i++) this.outline.push(new GlowLine(this.lineL, tex.line));
      for (let i = 0; i < 2; i++) this.paneEdges.push(new GlowLine(this.lineL, tex.line));
      this.hinge = new GlowLine(this.lineL, tex.line);
      this.crushGlow = [this.sprite(this.lineL, tex.glow, 'add'), this.sprite(this.lineL, tex.glow, 'add')];
      this.crushGlow[0]!.tint = this.colors.edge; this.crushGlow[1]!.tint = this.colors.back;
      for (let i = 0; i < geo.grid.length; i++) this.grid.push(new GlowLine(this.lineL, tex.line));
      for (let i = 0; i < 9; i++) this.nodes.push(this.sprite(this.lineL, tex.glow, 'add'));
      this.sheetFlash = this.sprite(this.lineL, tex.wash, 'add', 0);
      this.gridTint = geo.grid.map((g) => (plan.ko ? [KO_CYAN, KO_LILAC, KO_MAGENTA][Math.round(g.at) % 3]! : g.warm ? this.colors.crease : this.colors.edge));
    }
  }

  get paneCount(): number { return this.panes.length + (this.packet ? 2 : 0); }
  get starCount(): number { return this.stars.length; }
  get facetCount(): number { return this.facets.length; }
  /** Persistent pieces showing right now (for the tests: all of them are hidden by the end). */
  get shown(): number {
    let n = 0;
    const walk = (c: Container): void => { for (const ch of c.children) { if (ch instanceof Container && ch.children.length) walk(ch); else if (ch.visible) n++; } };
    walk(this.own);
    return n;
  }

  // ── the frame (a pure function of the attack clock) ─────────────────────────────────────────────────────────

  /** Draw every persistent piece for attack time `t`. */
  render(t: number): void {
    if (this.destroyed || this.plan.reduced) return;
    const p = this.plan;
    this.darkness = () => 0;
    this.renderPinch(t);
    this.renderCreases(t);
    if (p.kind === 'snap' || p.kind === 'cross') this.renderPanes(t);
    else if (p.kind === 'crumple') this.renderCrumple(t);
    else this.renderOrigami(t);
    this.renderStars(t);
  }

  private renderPinch(t: number): void {
    const p = this.plan, S = this.scale, g = this.geo;
    const u = seg(t, p.chargeAt, p.fireAt + 60);
    if (u <= 0 || u >= 1) { for (const l of this.pinch) l.hide(); if (this.pinchGlow) this.pinchGlow.visible = false; return; }
    const dir = { x: this.target.x - g.pinch.x, y: this.target.y - g.pinch.y };
    const L = Math.hypot(dir.x, dir.y) || 1; dir.x /= L; dir.y /= L;
    const nrm = { x: -dir.y, y: dir.x };
    const close = eio3(seg(t, p.chargeAt, p.fireAt));
    const off = this.radius * (0.75 - 0.62 * close);
    const a = Math.sin(u * Math.PI);
    const half = this.radius * 0.38;
    this.pinch.forEach((l, i) => {
      const sgn = i === 0 ? 1 : -1;
      const cx = g.pinch.x + nrm.x * off * sgn, cy = g.pinch.y + nrm.y * off * sgn;
      // Slanted toward each other a little, like two fingertips.
      const tx = dir.x + nrm.x * -0.25 * sgn, ty = dir.y + nrm.y * -0.25 * sgn;
      l.set(cx - tx * half, cy - ty * half, cx + tx * half, cy + ty * half, a, 1.3 * S * this.look.lineWidth, this.colors.crease, this.colors.core);
    });
    if (this.pinchGlow) {
      const s = this.pinchGlow;
      s.visible = true; s.tint = this.colors.edge; s.position.set(g.pinch.x, g.pinch.y);
      s.scale.set((this.radius * (0.3 + 0.9 * close)) / GLOW_PX * 2); s.alpha = 0.55 * a;
    }
  }

  private renderCreases(t: number): void {
    const p = this.plan, S = this.scale, W = this.look.lineWidth;
    this.geo.creases.forEach((g, i) => {
      const b = p.creases[i];
      const line = this.creases[i]!, head = this.heads[i]!;
      if (!b || t < b.at) { line.hide(); head.visible = false; return; }
      const prog = easeOutCubic(seg(t, b.at, b.end));
      // How long each crease lives: to the blow and a fade after (Tier 3's goes as the crumple takes it; Tier 4's
      // becomes the first fold's hinge).
      let a = 1, w = 2.4;
      if (p.kind === 'crumple') a = 1 - seg(t, p.crumpleAt + 60, p.crumpleEnd);
      else if (p.kind === 'origami') a = 1 - seg(t, p.folds[0]?.at ?? p.impactAt, (p.folds[0]?.at ?? p.impactAt) + 120);
      else {
        // Flares when its pane snaps (the blow, or the tick), then fades.
        const snap = p.panes[i]?.end ?? p.impactAt;
        if (t >= snap) { const k = Math.exp(-(t - snap) / 90); a = (1 + 1.4 * k) * (1 - seg(t, p.impactAt + 260, p.impactAt + 860)); w = 2.4 + 2.2 * k; }
      }
      const x0 = g.p.x - g.u.x * g.len / 2, y0 = g.p.y - g.u.y * g.len / 2;
      const x1 = x0 + g.u.x * g.len * prog, y1 = y0 + g.u.y * g.len * prog;
      line.set(x0, y0, x1, y1, a, w * 0.62 * S * W, this.colors.crease, this.colors.core, 7);
      if (prog < 1 && a > 0.01) {
        head.visible = true; head.tint = this.colors.edge; head.position.set(x1, y1);
        head.scale.set((44 * S) / GLOW_PX); head.alpha = Math.min(1, a);
      } else head.visible = false;
    });
  }

  /** Tiers 1 and 2: each pane lifts off its crease, folds over the target, hangs, and snaps back. */
  private renderPanes(t: number): void {
    const p = this.plan, S = this.scale, L = this.look;
    const eyeOf = (g: PaneGeo): number => g.depth * L.perspective;
    const opens: number[] = [];
    this.geo.panes.forEach((g, i) => {
      const b = p.panes[i]!;
      const mesh = this.panes[i]!, vd = this.voids[i]!;
      const edges = this.paneEdges.slice(i * 3, i * 3 + 3);
      const max = Math.PI * L.foldOver;
      let phi = 0;
      if (t >= b.at && t < b.over) phi = max * eio3(seg(t, b.at, b.over));
      else if (t >= b.over && t < b.snapAt) phi = max * (1 + 0.03 * Math.sin(seg(t, b.over, b.snapAt) * Math.PI));
      else if (t >= b.snapAt && t < b.end) phi = max * (1 - ei3(seg(t, b.snapAt, b.end)));
      // It lights up on the page just before it lifts, flashes as it slams flat, and is gone a moment later.
      let a = L.paneAlpha * seg(t, b.at - 90, b.at + 40);
      if (t >= b.end) { const k = t - b.end; a = k < 260 ? L.paneAlpha * (1 + 1.6 * Math.exp(-k / 55)) * (1 - k / 260) : 0; }
      if (a <= 0.004) { mesh.hide(); vd.visible = false; for (const e of edges) e.hide(); opens.push(0); return; }
      const cs = Math.cos(phi), sn = Math.sin(phi);
      // A glint as it turns through the light.
      const spec = Math.pow(Math.max(0, Math.cos(phi - 1.15)), 14) * 0.9;
      mesh.place(g, phi, eyeOf(g));
      mesh.mesh.visible = true;
      mesh.mesh.texture = cs >= 0 ? this.tex.pane : this.tex.back;
      mesh.mesh.tint = cs >= 0 ? whiten(this.colors.crease, 0.3 + 0.5 * spec) : whiten(0xffffff, 0);
      mesh.mesh.alpha = Math.min(1, a * (cs >= 0 ? 1 : 0.85) * (1 + spec));
      // The space it leaves goes dark.
      const open = t < b.end ? (1 - cs) / 2 : 0;
      opens.push(open);
      vd.visible = open > 0.01;
      if (vd.visible) {
        vd.tint = this.colors.void;
        vd.position.set(g.p.x + g.n.x * g.depth / 2, g.p.y + g.n.y * g.depth / 2);
        vd.rotation = Math.atan2(g.u.y, g.u.x);
        vd.scale.set((g.span * 2.08) / VOID_PX, (g.depth * 1.08) / VOID_PX);
        vd.alpha = L.voidAlpha * open;
      }
      // Lit edges: the free edge sweeps through the air in cyan; the sides catch a little gold.
      const far0 = paneProject(g, -g.span, g.depth, phi, eyeOf(g)), far1 = paneProject(g, g.span, g.depth, phi, eyeOf(g));
      const near0 = paneProject(g, -g.span, 0, phi, eyeOf(g)), near1 = paneProject(g, g.span, 0, phi, eyeOf(g));
      const ea = a / L.paneAlpha;
      edges[0]!.set(far0.x, far0.y, far1.x, far1.y, ea * (0.35 + 0.65 * sn + spec), 1.6 * S, this.colors.edge, this.colors.core, 7);
      edges[1]!.set(near0.x, near0.y, far0.x, far0.y, ea * (0.3 + 0.3 * sn), 1.1 * S, this.colors.crease, this.colors.core, 5);
      edges[2]!.set(near1.x, near1.y, far1.x, far1.y, ea * (0.3 + 0.3 * sn), 1.1 * S, this.colors.crease, this.colors.core, 5);
    });
    const panes = this.geo.panes;
    this.darkness = (x, y) => {
      let best = 0;
      panes.forEach((g, i) => {
        const o = opens[i] ?? 0;
        if (o <= 0) return;
        const dx = x - g.p.x, dy = y - g.p.y;
        const s = dx * g.u.x + dy * g.u.y, d = dx * g.n.x + dy * g.n.y;
        if (d > 0 && d < g.depth && Math.abs(s) < g.span) best = Math.max(best, o);
      });
      return best;
    };
  }

  /** Tier 3: the space round the target crumples in over a dark hole, holds, and springs back into the starburst. */
  private renderCrumple(t: number): void {
    const p = this.plan, S = this.scale, L = this.look, g = this.geo, T = this.target;
    const ti = p.impactAt;
    let c = 0;
    if (t >= p.crumpleAt && t < p.crumpleEnd) c = easeOutCubic(seg(t, p.crumpleAt, p.crumpleEnd));
    else if (t >= p.crumpleEnd && t < ti) c = 1 + 0.025 * Math.sin((t - p.crumpleEnd) * 0.09);
    else if (t >= ti) c = 1 - elastic(seg(t, ti, ti + L.springMs));
    const fadeOut = t >= ti ? 1 - seg(t, ti + 60, ti + L.springMs * 0.75) : 1;
    const open = Math.max(0, Math.min(1, c * 2.5)) * fadeOut;
    const Rc = g.crumpleR;
    // The hole: two soft darks stacked (a wide falloff and a deep core), so the facets read as light over the void.
    [this.hole, this.hole2].forEach((h, j) => {
      if (!h) return;
      h.visible = open > 0.01;
      if (h.visible) { h.position.set(T.x, T.y); h.scale.set((Rc * (j === 0 ? 3.6 : 2.2) * Math.min(1, 0.35 + c)) / GLOW_PX); h.alpha = Math.min(1, L.voidAlpha * open * (j === 0 ? 1 : 1.2)); }
    });
    const show = Math.max(0, c) * fadeOut;
    g.facets.forEach((f, i) => {
      const s = this.facets[i]!;
      const k = c * Math.pow(f.f, 0.7);
      if (show < 0.01 || t < p.crumpleAt) { s.visible = false; return; }
      s.visible = true;
      s.position.set(T.x + (f.x - T.x) * (1 - 0.45 * k), T.y + (f.y - T.y) * (1 - 0.45 * k));
      s.rotation = f.rot * 1.1 * k + (f.x - T.x) * 0.0004;
      const fs = f.size / FACET_PX;
      s.scale.set(fs * Math.max(0.12, Math.abs(Math.cos(f.tilt * k))) * (1 + 0.08 * k), fs * (1 + 0.1 * k));
      s.alpha = Math.min(1, (0.15 + 0.75 * Math.max(0, k)) * (f.lit > 0.5 ? 1 : 0.6) * Math.min(1, show * 1.4) * (0.6 + 0.4 * f.f));
    });
    if (this.rim) {
      const a = (t < ti ? seg(t, p.crumpleAt, p.crumpleEnd) : 1 - seg(t, ti, ti + 200)) * 0.7;
      this.rim.visible = a > 0.01;
      this.rim.tint = this.colors.crease; this.rim.position.set(T.x, T.y);
      this.rim.scale.set((this.radius * 2.35 * (1 + 0.04 * Math.sin(t * 0.05))) / (RING_PX * 0.9)); this.rim.alpha = a;
    }
    // The starburst: each line drawn on its own taper (its own alpha), a bead of light running out along it.
    const ms = t - ti;
    const on = ms >= 0 && ms < 1300;
    const fade = 1 - seg(ms, 550, 1300);
    const r0 = this.radius * 1.12;
    g.burst.forEach((b, i) => {
      const line = this.burstL[i]!, bead = this.beads[i]!;
      if (!on) { line.hide(); bead.visible = false; return; }
      const grow = easeOutCubic(seg(ms, b.lag, 180 + b.lag));
      const dx = Math.cos(b.ang), dy = Math.sin(b.ang);
      const x1 = T.x + dx * r0, y1 = T.y + dy * r0, len = b.len * grow;
      const col = b.warm ? this.colors.crease : this.colors.edge;
      line.set(x1, y1, x1 + dx * len, y1 + dy * len, Math.min(1.4, 1.4 * fade), 2 * S * b.w * L.lineWidth, col, this.colors.core, 7);
      const q = seg(ms, 90, 620);
      bead.visible = q > 0 && q < 1 && fade > 0;
      if (bead.visible) { bead.tint = col; bead.position.set(x1 + dx * b.len * easeOutCubic(q), y1 + dy * b.len * easeOutCubic(q)); bead.scale.set((22 * S) / GLOW_PX); bead.alpha = (1 - q) * 0.95 * fade; }
    });
    if (this.burstRing) {
      this.burstRing.visible = on;
      if (on) { this.burstRing.tint = this.colors.crease; this.burstRing.position.set(T.x, T.y); this.burstRing.scale.set((r0 * 2) / (RING_PX * 0.9)); this.burstRing.alpha = 0.55 * fade; }
    }
    // Stars in the hole, drawn in with the crumple.
    const pull = 1 - 0.3 * Math.max(0, c);
    g.stars.forEach((st, i) => { const s = this.stars[i]!; s.position.set(T.x + (st.x - T.x) * pull, T.y + (st.y - T.y) * pull); });
    this.darkness = (x, y) => (Math.hypot(x - T.x, y - T.y) < Rc ? open : 0);
  }

  private setBand(s: Sprite, r: Rect, a: number): void {
    const w = r[2] - r[0], h = r[3] - r[1];
    if (!(a > 0.004) || w <= 0.5 || h <= 0.5) { s.visible = false; return; }
    s.visible = true; s.position.set(r[0], r[1]); s.scale.set(w / WASH_PX, h / WASH_PX); s.alpha = Math.min(1, a);
  }

  /** The dark everywhere on the sheet outside `inner` (four bands). */
  private darkOutside(outer: Rect, inner: Rect | null, a: number): void {
    const b = this.bands;
    if (!inner) { this.setBand(b[0]!, outer, a); b[1]!.visible = false; b[2]!.visible = false; b[3]!.visible = false; return; }
    this.setBand(b[0]!, [outer[0], outer[1], outer[2], inner[1]], a);
    this.setBand(b[1]!, [outer[0], inner[3], outer[2], outer[3]], a);
    this.setBand(b[2]!, [outer[0], inner[1], inner[0], inner[3]], a);
    this.setBand(b[3]!, [inner[2], inner[1], outer[2], inner[3]], a);
  }

  private setOutline(r: Rect | null, a: number): void {
    const S = this.scale;
    if (!r || a <= 0.004) { for (const l of this.outline) l.hide(); return; }
    const [x0, y0, x1, y1] = r;
    const w = 1.2 * S * this.look.lineWidth;
    this.outline[0]!.set(x0, y0, x1, y0, a, w, this.colors.crease, this.colors.core, 6);
    this.outline[1]!.set(x1, y0, x1, y1, a, w, this.colors.crease, this.colors.core, 6);
    this.outline[2]!.set(x1, y1, x0, y1, a, w, this.colors.crease, this.colors.core, 6);
    this.outline[3]!.set(x0, y1, x0, y0, a, w, this.colors.crease, this.colors.core, 6);
  }

  /** Tier 4: the origami. */
  private renderOrigami(t: number): void {
    const p = this.plan, S = this.scale, L = this.look, g = this.geo, T = this.target;
    const sheet = g.sheet;
    if (!sheet || !this.packet || !this.flap || !this.hinge || !this.underDim || !this.mvDark) return;
    const ti = p.impactAt;
    const appear = easeOutCubic(seg(t, p.sheetAt, p.sheetAt + 240));
    // Brightness of a packet `k` folds deep (each fold stacks the light).
    const lvl = (k: number): number => Math.min(0.9, L.sheetAlpha * (1 + 0.62 * k) + (k >= 3 ? 0.06 * (k - 2) : 0));
    let packet: Rect | null = sheet, packK = 0, scale = 1;
    let flap: { r: Rect; mv: Rect; axis: 'x' | 'y'; c: number; phi: number; k: number } | null = null;
    let outer: Rect | null = null; // the sheet minus this is fully dark
    let mvOpen = 0;
    const steps = g.steps;
    const fi = p.folds.findIndex((f) => t >= f.at && t < f.end);
    const ui = p.unfolds.findIndex((f) => t >= f.at && t < f.end);
    if (t < (p.folds[0]?.at ?? ti)) {
      packet = sheet; packK = 0; outer = null;
    } else if (fi >= 0) {
      const st = steps[fi]!, f = p.folds[fi]!;
      const phi = Math.PI * eio3(seg(t, f.at, f.end));
      packet = st.keep; packK = fi; outer = st.r;
      flap = { r: st.r, mv: st.mv, axis: st.axis, c: st.c, phi, k: fi };
      mvOpen = (1 - Math.cos(phi)) / 2;
    } else if (ui >= 0) {
      const k = 3 - ui, st = steps[k]!, f = p.unfolds[ui]!;
      const phi = Math.PI * (1 - easeOutCubic(seg(t, f.at, f.end)));
      packet = st.keep; packK = k; outer = st.r;
      flap = { r: st.r, mv: st.mv, axis: st.axis, c: st.c, phi, k };
      mvOpen = (1 - Math.cos(phi)) / 2;
      if (ui === 0) scale = L.crushTo + (1 - L.crushTo) * easeOutCubic(seg(t, f.at, f.end));
    } else if (t < ti) {
      // Between folds, the hold and the crush.
      let done = 0;
      for (const f of p.folds) if (t >= f.end) done++;
      const st = steps[Math.max(0, done - 1)]!;
      packet = st.keep; packK = done; outer = st.keep;
      if (p.crushAt >= 0 && t >= p.crushAt) scale = 1 - (1 - L.crushTo) * ei3(seg(t, p.crushAt, p.crushEnd));
      if (p.unfolds[0] && t >= p.crushEnd) scale = L.crushTo;
    } else {
      packet = sheet; packK = 0; outer = null;
    }
    // After the snap open: the flat sheet flashes and fades; the dark goes; the crease grid lights in a wave and fades.
    const after = t >= ti ? t - ti : -1;
    const closeDark = after >= 0 ? 1 - seg(after, 0, 200) : 1;
    const darkA = L.voidAlpha * closeDark * (t >= (p.folds[0]?.at ?? ti) ? 1 : 0);
    const dimA = 0.28 * appear * (after >= 0 ? 1 - seg(after, 40, 420) : 1);
    // The packet (scaled about the target while it crushes).
    const sc = (r: Rect): Rect => [T.x + (r[0] - T.x) * scale, T.y + (r[1] - T.y) * scale, T.x + (r[2] - T.x) * scale, T.y + (r[3] - T.y) * scale];
    const pr = packet ? sc(packet) : null;
    let pa = lvl(packK) * appear;
    if (after >= 0) pa = 0.22 * Math.exp(-after / 110) * (1 - seg(after, 40, 360));
    if (pr && pa > 0.004) {
      this.packet.rect(pr);
      this.packet.mesh.visible = true; this.packet.mesh.texture = this.tex.pane;
      const cz = p.crushAt >= 0 && t >= p.crushAt && t < ti ? seg(t, p.crushAt, p.crushEnd) : 0;
      this.packet.mesh.tint = mixColor(whiten(this.colors.crease, 0.35), this.colors.edge, cz * 0.6);
      this.packet.mesh.alpha = Math.min(1, pa * (1 + 0.8 * cz));
    } else this.packet.hide();
    this.setOutline(pr && after < 0 && t >= (p.folds[0]?.at ?? ti) ? pr : null, 0.55 * appear + (packK >= 3 ? 0.2 : 0));
    // The dark: everything on the sheet outside the rect being folded (or outside the shrinking packet), the flap's half
    // as it lifts, and a dim under the light.
    const inner: Rect | null = outer ? (scale < 1 ? pr : outer) : null;
    this.darkOutside(sheet, inner, outer && darkA > 0.004 ? darkA : 0);
    this.setBand(this.mvDark, flap ? sc(flap.mv) : sheet, flap ? darkA * mvOpen : 0);
    this.setBand(this.underDim, pr ?? sheet, dimA);
    // The flap turning over the crease.
    if (flap) {
      const fc = flap.axis === 'x' ? T.x + (flap.c - T.x) * scale : T.y + (flap.c - T.y) * scale;
      const pg = stepPane(sc(flap.r), sc(flap.mv), flap.axis, fc);
      const eye = pg.depth * L.perspective;
      const cs = Math.cos(flap.phi), sn = Math.sin(flap.phi);
      const spec = Math.pow(Math.max(0, Math.cos(flap.phi - 1.15)), 14) * 0.8;
      this.flap.place(pg, flap.phi, eye);
      this.flap.mesh.visible = true;
      this.flap.mesh.texture = cs >= 0 ? this.tex.pane : this.tex.back;
      this.flap.mesh.tint = cs < 0 ? 0xffffff : ui >= 0 ? whiten(this.colors.edge, 0.2 + 0.5 * spec) : whiten(this.colors.crease, 0.35 + 0.5 * spec);
      this.flap.mesh.alpha = Math.min(1, lvl(flap.k) * (cs >= 0 ? 1 : 1.25) * (1 + spec) + 0.08 * sn);
      const f0 = paneProject(pg, -pg.span, pg.depth, flap.phi, eye), f1 = paneProject(pg, pg.span, pg.depth, flap.phi, eye);
      this.paneEdges[0]!.set(f0.x, f0.y, f1.x, f1.y, 0.35 + 0.75 * sn + spec, 1.8 * S, this.colors.edge, this.colors.core, 8);
      const h0 = paneProject(pg, -pg.span, 0, 0, eye), h1 = paneProject(pg, pg.span, 0, 0, eye);
      this.hinge.set(h0.x, h0.y, h1.x, h1.y, 0.5 + 0.7 * sn, 2.2 * S * L.lineWidth, this.colors.crease, this.colors.core, 7);
      this.paneEdges[1]!.hide();
    } else { this.flap.hide(); this.paneEdges[0]!.hide(); this.paneEdges[1]!.hide(); this.hinge.hide(); }
    // The crush glow.
    const cz = p.crushAt >= 0 && t >= p.crushAt && t < ti ? ei3(seg(t, p.crushAt, p.crushEnd)) : 0;
    const crushA = p.crushAt >= 0 && t >= p.crushAt && t < ti ? (t < p.crushEnd ? 1 : 1 - seg(t, p.crushEnd, p.unfolds[1]?.at ?? ti)) : 0;
    this.crushGlow.forEach((s, i) => {
      s.visible = crushA > 0.01;
      if (!s.visible) return;
      s.position.set(T.x, T.y);
      s.scale.set(((i === 0 ? 0.6 + 1.1 * cz : 0.3 + 0.7 * cz) * this.radius * 2) / GLOW_PX);
      s.alpha = crushA * (i === 0 ? 0.25 + 0.4 * cz : 0.5 * cz);
    });
    // The crease grid.
    const ga = after >= 0 ? seg(after, -20, 80) * (1 - seg(after, L.gridMs * 0.4, L.gridMs)) : 0;
    const vx = Math.max(1, (sheet[2] - sheet[0]) * 2.2); // px per second the wave of light crosses
    g.grid.forEach((gl, i) => {
      const line = this.grid[i]!;
      if (ga <= 0.004) { line.hide(); return; }
      const dpx = gl.v ? Math.abs(gl.at - T.x) : Math.abs(gl.at - T.y);
      const lit = seg(after, (dpx / vx) * 1000, (dpx / vx) * 1000 + 90);
      const a = ga * lit * (1.1 + 0.9 * Math.exp(-Math.max(0, after - (dpx / vx) * 1000) / 160));
      if (gl.v) line.set(gl.at, sheet[1], gl.at, sheet[3], a, 2 * S * L.lineWidth, this.gridTint[i]!, this.colors.core, 8);
      else line.set(sheet[0], gl.at, sheet[2], gl.at, a, 2 * S * L.lineWidth, this.gridTint[i]!, this.colors.core, 8);
    });
    const xs = g.grid.filter((q) => q.v).map((q) => q.at), ys = g.grid.filter((q) => !q.v).map((q) => q.at);
    this.nodes.forEach((s, i) => {
      const x = xs[i % 3], y = ys[Math.floor(i / 3)];
      if (x === undefined || y === undefined || ga <= 0.004) { s.visible = false; return; }
      const dpx = Math.hypot(x - T.x, y - T.y);
      const lit = seg(after, (dpx / vx) * 1000, (dpx / vx) * 1000 + 90);
      s.visible = lit > 0; s.tint = 0xffffff; s.position.set(x, y); s.scale.set((40 * S) / GLOW_PX); s.alpha = Math.min(1, ga * lit);
    });
    if (this.sheetFlash) {
      const a = after >= 0 && after < 180 ? 0.07 * (1 - after / 180) : 0;
      this.setBand(this.sheetFlash, sheet, a);
      this.sheetFlash.tint = whiten(this.colors.crease, 0.5);
    }
    // Where it is dark, for the stars.
    const flapMv = flap ? sc(flap.mv) : null;
    this.darkness = (x, y) => {
      if (!outer || darkA <= 0) return 0;
      if (flapMv && inRect(x, y, flapMv)) return darkA * mvOpen;
      if (inner && inRect(x, y, inner)) return 0;
      return darkA;
    };
  }

  private renderStars(t: number): void {
    const p = this.plan, g = this.geo, va = Math.max(0.01, this.look.voidAlpha);
    g.stars.forEach((st, i) => {
      const s = this.stars[i]!;
      let x = st.x, y = st.y;
      if (st.pane >= 0) {
        const pg = g.panes[st.pane];
        if (!pg) { s.visible = false; return; }
        x = pg.p.x + pg.u.x * st.s + pg.n.x * st.d; y = pg.p.y + pg.u.y * st.s + pg.n.y * st.d;
        s.position.set(x, y);
      } else if (p.kind !== 'crumple') s.position.set(x, y);
      else { x = s.position.x; y = s.position.y; }
      const dk = this.darkness(x, y) / va;
      const tw = 0.55 + 0.45 * Math.sin(t * 0.006 + st.phase);
      const a = Math.min(1, dk) * tw;
      s.visible = a > 0.02;
      if (s.visible) { s.alpha = a; s.scale.set((st.size * 15 * (0.85 + 0.3 * tw)) / STAR_PX); }
    });
  }

  // ── the beats' particles (fire-and-forget, pooled) ──────────────────────────────────────────────────────────

  /** The pinch closes: a small pop of light where the fingers meet. */
  pinchPop(): void {
    const g = this.geo.pinch;
    this.spawn('core', this.tex.glow, this.colors.core, g.x, g.y, { dur: 260, from: this.k(this.radius * 0.3, GLOW_PX), to: this.k(this.radius * 1.4, GLOW_PX), a0: 0.85, mode: 'punch', peakAt: 0.15 });
    this.burst('core', this.tex.glow, [this.colors.edge, this.colors.crease], g.x, g.y, 6, { speed: 160, life: 320, size: 0.16, drag: 0.15 });
  }

  /** A pane slams flat on its crease: light thrown along the crease both ways, sparks, a ring. `k`: how hard (the blow is 1). */
  snap(i: number, k: number): void {
    const g = this.geo.panes[i] ?? this.geo.panes[0];
    if (!g) return;
    const T = this.target, sz = this.look.impactSize;
    for (const sgn of [1, -1]) {
      for (let j = 0; j < 3; j++) {
        const sp = (900 + 500 * j) * k;
        this.spawn('core', this.tex.glow, j === 0 ? this.colors.core : this.colors.crease, T.x, T.y, {
          dur: 260 + 60 * j, from: 0.35, to: 0.12, a0: 0.9, vx: g.u.x * sgn * sp, vy: g.u.y * sgn * sp, drag: 0.02, align: true,
        });
      }
    }
    this.burst('core', this.tex.glow, [this.colors.crease, this.colors.edge, this.colors.core], T.x, T.y, Math.round(8 + 10 * k), { speed: 420 * k, life: 420, size: 0.14, drag: 0.08 });
    // Motes of the pane, left hanging where it slammed.
    for (let j = 0; j < Math.round(10 + 10 * k); j++) {
      const s = (this.rnd() * 2 - 1) * g.span, d = this.rnd() * g.depth;
      const x = g.p.x + g.u.x * s + g.n.x * d, y = g.p.y + g.u.y * s + g.n.y * d;
      this.spawn('glow', this.tex.glow, this.rnd() > 0.5 ? this.colors.crease : this.colors.edge, x, y, {
        dur: 420 + this.rnd() * 380, from: 0.12 + this.rnd() * 0.1, to: 0.02, a0: 0.8, mode: 'punch', peakAt: 0.1, vx: g.n.x * 30, vy: g.n.y * 30 - 20, drag: 0.4,
      });
    }
    this.ringAt(T, this.radius * (1.3 + 0.9 * k) * sz, 0.75 * k, this.colors.crease, 420);
    this.spawn('core', this.tex.glow, this.colors.core, T.x, T.y, { dur: 220, from: this.k(this.radius * 1.8, GLOW_PX), to: this.k(this.radius * 2.8 * sz, GLOW_PX), a0: 0.55 * k, ease: 'cubic' });
  }

  /** Tier 2: the two creases flare where they meet. */
  crossFlare(): void {
    const T = this.target, sz = this.look.impactSize;
    this.spawn('core', this.tex.star, this.colors.core, T.x, T.y, { dur: 520, from: this.k(this.radius * 2.9 * sz, STAR_PX), to: this.k(this.radius * 7 * sz, STAR_PX), a0: 1, mode: 'punch', peakAt: 0.12, rot: 0.785, spin: 0.0012 });
    this.spawn('core', this.tex.star, this.colors.edge, T.x, T.y, { dur: 640, from: this.k(this.radius * 2.1 * sz, STAR_PX), to: this.k(this.radius * 9 * sz, STAR_PX), a0: 0.6, mode: 'punch', peakAt: 0.15, spin: -0.0009 });
  }

  /** Tier 3: streaks of light sucked in toward the target while the space crumples. */
  pull(ms: number): void {
    const T = this.target, Rc = this.geo.crumpleR;
    const n = Math.min(26, Math.round(ms / 18));
    for (let j = 0; j < n; j++) {
      const a = this.rnd() * Math.PI * 2, r = Rc * (1.05 + this.rnd() * 0.45);
      const life = 260 + this.rnd() * 160;
      const travel = (r - this.radius * 1.1) / (life / 1000);
      this.spawn('core', this.tex.glow, this.rnd() > 0.5 ? this.colors.edge : this.colors.crease, T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, {
        dur: life, from: 0.16, to: 0.05, a0: 0.85, mode: 'punch', peakAt: 0.4, vx: (-Math.cos(a) * travel) / this.scale, vy: (-Math.sin(a) * travel) / this.scale,
        align: true, delay: (j / n) * ms * 0.8,
      });
    }
  }

  /** Tier 3: the burst. */
  burstFx(): void {
    const T = this.target, sz = this.look.impactSize;
    this.spawn('core', this.tex.glow, this.colors.core, T.x, T.y, { dur: 300, from: this.k(this.radius * 2.4, GLOW_PX), to: this.k(this.radius * 5.2 * sz, GLOW_PX), a0: 0.75, ease: 'cubic' });
    this.ringAt(T, this.radius * 3.4 * sz, 0.8, this.colors.crease, 560);
    this.ringAt(T, this.radius * 2.2 * sz, 0.6, this.colors.edge, 420);
    this.burst('core', this.tex.glow, [this.colors.crease, this.colors.edge, this.colors.core], T.x, T.y, 26, { speed: 560, life: 560, size: 0.15, drag: 0.06 });
  }

  /** Tier 4: one fold lands (a thin line of light down the new edge). */
  stepFx(i: number): void {
    const st = this.geo.steps[i];
    if (!st) return;
    const [x0, y0, x1, y1] = st.keep;
    const mid = st.axis === 'x' ? { x: st.c, y: (y0 + y1) / 2 } : { x: (x0 + x1) / 2, y: st.c };
    this.burst('core', this.tex.glow, [this.colors.crease, this.colors.edge], mid.x, mid.y, 6, { speed: 200, life: 380, size: 0.12, drag: 0.1 });
  }

  /** Tier 4: the packet crushes to a point: a flash. */
  crushFlash(): void {
    const T = this.target;
    this.spawn('core', this.tex.glow, 0xffffff, T.x, T.y, { dur: 160, from: this.k(this.radius * 2.4, GLOW_PX), to: this.k(this.radius * 0.9, GLOW_PX), a0: 0.85, ease: 'linear' });
    this.spawn('glow', this.tex.ring, this.colors.edge, T.x, T.y, { dur: 200, from: this.k(this.radius * 6, RING_PX * 0.9), to: this.k(this.radius * 1.2, RING_PX * 0.9), a0: 0.8, ease: 'cubic' });
  }

  /** Tier 4: the snap open. */
  openFx(ko: boolean): void {
    const T = this.target, sz = this.look.impactSize, g = this.geo;
    const far = g.sheet ? Math.hypot(g.sheet[2] - g.sheet[0], g.sheet[3] - g.sheet[1]) * 0.6 : this.radius * 8;
    this.spawn('core', this.tex.glow, 0xffffff, T.x, T.y, { dur: 320, from: this.k(this.radius * 4, GLOW_PX), to: this.k(this.radius * 8 * sz, GLOW_PX), a0: 0.9, ease: 'cubic' });
    this.ringAt(T, far * 0.55, 0.7, this.colors.crease, 760);
    this.ringAt(T, far * 0.32, 0.55, this.colors.edge, 600);
    this.burst('core', this.tex.glow, [this.colors.crease, this.colors.edge, this.colors.core, this.colors.back], T.x, T.y, 40, { speed: 820, life: 700, size: 0.16, drag: 0.05 });
    if (ko) [KO_CYAN, KO_LILAC, KO_MAGENTA].forEach((tint, i) => this.ringAt(T, far * (0.35 + 0.2 * i), 0.8, tint, 700 + 120 * i, 40 + 70 * i));
  }

  /** A pool size for a sprite `px` wide on a `texPx` texture (the pool multiplies by the stage scale itself). */
  private k(px: number, texPx: number): number { return px / texPx / Math.max(1e-3, this.scale); }

  /** A ring of light growing to radius `r` px. */
  private ringAt(at: Pt, r: number, a: number, tint: number, dur: number, delay = 0): void {
    this.spawn('glow', this.tex.ring, tint, at.x, at.y, { dur, from: this.k(this.radius * 2.2, RING_PX * 0.9), to: this.k(r * 2, RING_PX * 0.9), a0: a, ease: 'cubic', delay });
  }

  /** Hide every persistent piece (the sequence is over; only the pool's particles may drain). */
  lightsOut(): void {
    if (this.destroyed) return;
    const walk = (c: Container): void => { for (const ch of c.children) { if (ch instanceof Container && !(ch instanceof Sprite) && !(ch instanceof MeshSimple) && ch.children.length) walk(ch); else ch.visible = false; } };
    walk(this.own);
  }

  override destroy(): void {
    if (this.destroyed) return;
    this.own.destroy({ children: true });
    super.destroy();
  }
}

export { PANE_PX };
