import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { DESIGN_H, DESIGN_W, DESK_BOX_ASPECT, PHONE_BOX_ASPECT, PHONE_DESIGN_W, PHONE_GESTURE_FRAC, PHONE_BOARD_SPAN, PHONE_FAR_EDGE, hasLeftStrip, cutoutSide, runInsets, PHONE_ZOOM_VARIANTS, PHONE_FOOT_FRAC, PHONE_RAIL_FOOTPRINT, PHONE_RAIL_GAP, PHONE_REFRESH_RIGHT, fitStage, gameBoxOf, phoneBottomStrip, phoneLayoutApplies, phoneZoomApplies, phoneZoomOf } from './stage';
import { classifyPhone } from './deviceClass';
import { PHONE_DIAG_FLAGS, parseDiagQuery } from './phoneDiag';
import { POP_HEIGHT_FRAC, PRESS_CLASS, handCardOf, popGeometry, popSafe } from './touchInput';
import { PHONE_POP_DEFAULTS, PHONE_POP_RANGES, sanitizePhonePop } from './phonePopConfig';

/**
 * THE PHONE LAYOUT (owner 2026-10-23, R-PHONE-LAYOUT-01): a phone in landscape lays the game out in a 2:1 box and
 * phoneLayout.css re-composes the same components in it. Desktop must stay pixel-identical, so the gate and the
 * stylesheet's keying are what this file pins.
 */
describe('R-PHONE-ZOOM-01: phones get the desktop game, slightly zoomed', () => {
  it('the zoom applies to a phone in landscape only', () => {
    expect(phoneZoomApplies(true, 852, 393)).toBe(true);
    expect(phoneZoomApplies(true, 915, 412)).toBe(true);
    expect(phoneZoomApplies(true, 393, 852)).toBe(false); // portrait
    expect(phoneZoomApplies(false, 852, 393)).toBe(false); // a mouse device at a phone-sized window
    expect(phoneZoomApplies(false, 2560, 1080)).toBe(false);
    expect(phoneZoomApplies(true, 852, 393, true)).toBe(false); // the `nophonezoom` switch
  });
  it('the retired phone composition is OFF unless switched on', () => {
    expect(phoneLayoutApplies(true, 852, 393)).toBe(false);
    expect(phoneLayoutApplies(true, 852, 393, true)).toBe(true);
    expect(phoneLayoutApplies(false, 852, 393, true)).toBe(false);
  });
  it('the zoom variants and the default (1.35x)', () => {
    expect(PHONE_ZOOM_VARIANTS).toEqual({ pz125: 1.25, pz135: 1.35, pz145: 1.45 });
    expect(phoneZoomOf({})).toBe(1.35);
    expect(phoneZoomOf({ pz145: 1 })).toBe(1.45);
  });
  it("a desktop window of a phone's aspect never zooms (the plain fit)", () => {
    expect(fitStage(2560, 1080).zoom).toBeUndefined();
    expect(fitStage(852, 393).zoom).toBeUndefined();
  });
  it('a desktop, a laptop with a touchscreen-sized window and a tablet are never phones', () => {
    expect(classifyPhone(false, 1920, 1080)).toBe(false);
    expect(classifyPhone(false, 852, 393)).toBe(false);
    expect(classifyPhone(true, 1180, 820)).toBe(false); // iPad landscape
    expect(classifyPhone(true, 852, 393)).toBe(true);
  });
  it('the `nophonezoom` and `phonelayout` switches exist in Phone diagnostics', () => {
    expect(PHONE_DIAG_FLAGS.some((f) => f.id === 'nophonezoom')).toBe(true);
    expect(parseDiagQuery('phonelayout,nophonezoom')).toEqual({ phonelayout: 1, nophonezoom: 1 });
  });
  it('the zoom CSS is keyed off the touch UI and the stage attribute', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    expect(css).toMatch(/html\[data-touch-ui\]\[data-phone-zoom\] \{\s*--gw: 1920px; --gh: 1080px; --bar-x: var\(--pz-bx\); --bar-y: var\(--pz-by\);/);
  });
  it('the hand rests low with its full plates and a finger pops a card (owner 2026-10-24)', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    // the plates are never stripped on a zoomed phone any more
    expect(css).not.toMatch(/data-phone-zoom\][^{]*\.row\.hand \.card :is\(\.cardplate/);
    // the pop is keyed off the press class, transform only, and not during a drag
    const pop = css.match(/html\[data-touch-ui\]\[data-phone-zoom\] body:not\(\.dragging\) \.row\.hand \.card\.tt-press \{([^}]*)\}/);
    expect(pop?.[1]).toMatch(/transform:/);
    expect(pop?.[1]).not.toMatch(/box-shadow|filter|top:|bottom:|margin/);
  });
  it('R-PHONE-POP-01: the pop fills its share of the safe height, its foot on the resting hand row foot, never past a safe edge', () => {
    const safe = { top: 0, right: 59, bottom: 21, left: 59 };
    // A resting hand card whose whole extent (plates included) runs from y 300 - 4 to 300 + 82 = 382 (11 px above the edge).
    const base = { width: 50, extentTop: -4, extentBottom: 82, k: 0.4, vw: 852, vh: 393, safe };
    for (const left of [60, 400, 780]) {
      const g = popGeometry({ ...base, left, top: 300 });
      const h = g.s * 86; const avail = 393 - 21;
      expect(h / avail).toBeCloseTo(POP_HEIGHT_FRAC, 6);
      // the popped extent's foot: top + k*ty + s*extentBottom, ON the resting foot (it grows up from where it rests)
      const foot = 300 + 0.4 * g.ty + g.s * 82;
      expect(foot).toBeCloseTo(382, 6);
      // horizontally inside the safe area, ends nudged in
      const l = left + 0.4 * g.tx; const r = l + g.s * 50;
      expect(l).toBeGreaterThanOrEqual(59 + 8 - 1e-6);
      expect(r).toBeLessThanOrEqual(852 - 59 - 8 + 1e-6);
    }
  });
  it('R-PHONE-POP-01: less vertical than the 2026-10-24 pop (68%), the foot lift raises it, the foot never leaves the screen', () => {
    expect(POP_HEIGHT_FRAC).toBe(PHONE_POP_DEFAULTS.heightFrac);
    expect(POP_HEIGHT_FRAC).toBeLessThan(0.68);
    expect(POP_HEIGHT_FRAC).toBeGreaterThanOrEqual(0.5);
    expect(PHONE_POP_DEFAULTS.footLift).toBe(0);
    const safe = { top: 0, right: 59, bottom: 21, left: 59 };
    const p = { width: 50, extentTop: -4, extentBottom: 82, k: 0.4, vw: 852, vh: 393, safe, left: 400, top: 300 };
    const lifted = popGeometry({ ...p, footLift: 10 });
    expect(300 + 0.4 * lifted.ty + lifted.s * 82).toBeCloseTo(372, 6);
    // a resting card that runs off the bottom edge: the foot stops at the run's foot line (4 / 393 of the height)
    const low = popGeometry({ ...p, top: 380 });
    expect(380 + 0.4 * low.ty + low.s * 82).toBeCloseTo(393 - 4, 6);
  });
  it('R-PHONE-POP-01: the dev tuner values are clamped into their ranges', () => {
    expect(sanitizePhonePop({ heightFrac: 5, footLift: -500 })).toEqual({ heightFrac: PHONE_POP_RANGES.heightFrac[1], footLift: PHONE_POP_RANGES.footLift[0] });
    expect(sanitizePhonePop({ heightFrac: Number.NaN })).toEqual(PHONE_POP_DEFAULTS);
  });
  it('R-PHONE-MENUS-01: the phone menu rules are touch-phone only and zoom the modal panels', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    const K = 'html[data-touch-ui][data-touch-small]:not([data-phone-layout])';
    for (const sel of ['.bgrpanel { zoom: var(--pm-z)', '.book { scale: var(--pm-book)', '.lvend .vspanel { zoom: var(--pm-z)']) expect(css).toContain(`${K} ${sel}`);
    // the menu page zoom on a phone
    expect(css).toContain(`${K} { --touch-p: 2.1 !important; }`);
    // board badges step in on a zoomed phone only
    expect(css).toMatch(/html\[data-touch-ui\]\[data-phone-zoom\] \.zone:is\(\[data-zone='tavern'\], \[data-zone='warband'\]\) \.card\.compact \.atk \{ left: var\(--pz-badge-in/);
  });
  it('R-PHONE-MENUS-02: the Compendium grows by scale (WebKit double-zooms its card sizes), the sidebar never overlaps, the title column fits', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    const K = 'html[data-touch-ui][data-touch-small]:not([data-phone-layout])';
    expect(css).toContain(`${K} .book { scale: var(--pm-book);`);
    expect(css).not.toMatch(/\.book \{ zoom:/);
    expect(css).toContain(`${K} .msb .msb-nav { flex: 1 0 auto; }`);
    // the title column steps down as it gains plaques; its :has() rules sit in the touch media query (desktop never matches)
    const media = css.split('@media (hover: none) and (pointer: coarse) {').slice(1).join('');
    expect(media).toContain(`${K} .titlemenu:has(.titlenav > :nth-child(5))`);
    expect(media).toContain(`${K} .titlemenu:has(.titlenav > :nth-child(6))`);
  });
  it('a press marks only a hand card', () => {
    // a stand-in for the DOM (this suite runs in node): `closest` answers for the hand-card selector only
    const card = { id: 'hand card' } as unknown as Element;
    const inHand = { closest: (sel: string) => (sel === '.row.hand .card' ? card : null) } as unknown as Element;
    const inShop = { closest: () => null } as unknown as Element;
    expect(handCardOf(inHand)).toBe(card);
    expect(handCardOf(inShop)).toBeNull();
    expect(handCardOf(null)).toBeNull();
    expect(PRESS_CLASS).toBe('tt-press');
  });
});

/**
 * ONE PHONE, ONE GAME (owner 2026-10-24, R-PHONE-PARITY-01: "Pixel and iPhone should be 1:1 experience"). The same game at
 * the same share of the screen on every phone, whatever bottom inset its browser reports (iOS 21 pt for the home
 * indicator, Chrome on a Pixel 0 for the same gesture strip).
 */
describe('R-PHONE-PARITY-01: Pixel and iPhone are one experience', () => {
  const PHONES = [
    { name: 'iPhone 15 Pro', w: 852, h: 393, ins: { top: 0, right: 59, bottom: 21, left: 59 } },
    { name: 'Pixel 8', w: 915, h: 412, ins: { top: 0, right: 0, bottom: 0, left: 24 } },
    { name: 'iPhone 15 Pro Max', w: 932, h: 430, ins: { top: 0, right: 59, bottom: 21, left: 59 } },
    { name: 'iPhone 13 mini', w: 812, h: 375, ins: { top: 0, right: 50, bottom: 21, left: 50 } },
    { name: 'Galaxy S23', w: 780, h: 360, ins: { top: 0, right: 0, bottom: 0, left: 30 } },
  ] as const;
  it('R-PHONE-ZOOM-03 (owner 2026-12-16: "i want the board to take up more of the screen"): the painted board and the rail fill the safe width, or the height when that binds first', () => {
    const e = PHONE_BOARD_SPAN;
    for (const p of PHONES) {
      const f = fitStage(p.w, p.h, p.ins, DESIGN_W, 1.35, true);
      const box = gameBoxOf(f);
      expect(box.left + e.left * f.s).toBeGreaterThanOrEqual(p.ins.left - 1e-6); // the Tier and hero power sockets clear the notch
      expect(box.top + e.top * f.s).toBeCloseTo(p.ins.top, 6); // top-pinned, one framing for the shop and combat
      expect(box.top + e.bottom * f.s).toBeLessThanOrEqual(p.h + 1e-6);
      // the lobby rail (outside the box, at the right safe edge) stays clear of Refresh
      const railLeft = p.w - p.ins.right - PHONE_RAIL_FOOTPRINT * f.s;
      expect(railLeft - (box.left + PHONE_REFRESH_RIGHT * f.s)).toBeGreaterThanOrEqual(PHONE_RAIL_GAP - 1e-6);
      // full one way or the other
      const wide = (PHONE_REFRESH_RIGHT - e.left + PHONE_RAIL_FOOTPRINT) * f.s + PHONE_RAIL_GAP, tall = (e.bottom - e.top) * f.s;
      expect(Math.min(p.w - p.ins.left - p.ins.right - wide, p.h - p.ins.top - tall)).toBeLessThan(1e-6);
    }
  });
  it('the rail stands at the right edge, the board against it, and the cut-out keeps its room only at its own end (owner 2026-12-16: "the lobby rail should nearly be at the right edge with just a slight bit of padding")', () => {
    const both = { top: 0, right: 59, bottom: 21, left: 59 };
    expect(runInsets(both, cutoutSide(90))).toEqual({ ...both, right: PHONE_FAR_EDGE });
    expect(runInsets(both, cutoutSide(-90))).toEqual({ ...both, left: PHONE_FAR_EDGE });
    expect(cutoutSide(270)).toBe('right');
    const pixel = { top: 0, right: 0, bottom: 0, left: 24 };
    expect(runInsets(pixel, 'left')).toBe(pixel); // a phone that reports each end truthfully
    for (const p of PHONES) {
      const f = fitStage(p.w, p.h, p.ins, DESIGN_W, 1.35, true);
      const railLeft = p.w - p.ins.right - PHONE_RAIL_FOOTPRINT * f.s;
      expect(railLeft - (gameBoxOf(f).left + PHONE_REFRESH_RIGHT * f.s)).toBeCloseTo(PHONE_RAIL_GAP, 6); // spare width goes left
    }
  });
  it('R-PHONE-EQUIP-01: a long iPhone has room left of the runes for the Equipment with the cut-out at either end; an older 16:9 phone has not', () => {
    const strip = (w: number, h: number, ins: { top: number; right: number; bottom: number; left: number }): boolean => hasLeftStrip(fitStage(w, h, ins, DESIGN_W, 1.35, true));
    const both = { top: 0, right: 59, bottom: 21, left: 59 };
    expect(strip(874, 402, runInsets(both, 'left'))).toBe(true);
    expect(strip(874, 402, runInsets(both, 'right'))).toBe(true);
    expect(strip(667, 375, { top: 0, right: 0, bottom: 0, left: 0 })).toBe(false);
  });
  it('the run is over 10% larger than the framing it replaced (R-PHONE-ZOOM-02)', () => {
    expect(fitStage(852, 393, { top: 0, right: 59, bottom: 21, left: 59 }, DESIGN_W, 1.35, true).s / 0.3854).toBeGreaterThan(1.1);
    expect(fitStage(915, 412, { top: 0, right: 0, bottom: 0, left: 24 }, DESIGN_W, 1.35, true).s / 0.404).toBeGreaterThan(1.1);
  });
  it('the menus and hero select (the plain fit) are the same share of the screen on every phone (was 12% apart)', () => {
    const shares = PHONES.map((p) => fitStage(p.w, p.h, p.ins, DESIGN_W, 1, true).s / p.h);
    for (const v of shares) expect(v).toBeCloseTo(shares[0], 9);
  });
  it('the bottom gesture strip is the same share of the screen on every phone, or the reported inset when larger', () => {
    for (const p of PHONES) expect(phoneBottomStrip(p.h, p.ins.bottom)).toBeCloseTo(Math.max(p.ins.bottom, PHONE_GESTURE_FRAC * p.h), 9);
    // the reference phones and every larger one: exactly the shared share (a smaller iPhone keeps its full 21 pt indicator)
    for (const p of PHONES.filter((q) => q.h >= 393)) expect(phoneBottomStrip(p.h, p.ins.bottom) / p.h).toBeCloseTo(PHONE_GESTURE_FRAC, 9);
    expect(phoneBottomStrip(393, 21)).toBeCloseTo(21, 9); // the iPhone keeps exactly its home indicator
    expect(phoneBottomStrip(400, 60)).toBe(60);
  });
  it('the hand pop is one proportion on every phone: the same share of the height, its foot on the resting hand foot', () => {
    const fracs = PHONES.filter((q) => q.h >= 393 || q.ins.bottom === 0).map((p) => {
      // the resting hand runs to the same share of the screen on every phone (it rides the shared strip)
      const top = p.h * 0.75, extentBottom = p.h * 0.22;
      const g = popGeometry({ width: 50, extentTop: -10, extentBottom, k: 0.4, left: p.w / 2, top, vw: p.w, vh: p.h, safe: popSafe(p.h, p.ins) });
      const foot = top + 0.4 * g.ty + g.s * extentBottom;
      expect(foot).toBeCloseTo(top + extentBottom, 6);
      return (g.s * (extentBottom + 10)) / p.h;
    });
    for (const v of fracs) expect(v).toBeCloseTo(fracs[0], 9);
  });
  it('R-PHONE-CORNER-WALL-01 (owner 2026-11-10: "buttons in the corner should go further to the wall"): the corner squares stand off the screen\'s right SAFE edge, not the play box\'s', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    const guides = readFileSync(join(__dirname, 'guides/lobbyGuides.css'), 'utf8');
    // Settings 8 px off the safe edge; Compendium one 74 px square and its 8 px gap further in, Guides one more.
    expect(css).toContain('html[data-touch-ui][data-phone-zoom] .gearbtn { right: calc(var(--edge-r) + 8px); }');
    expect(css).toContain('html[data-touch-ui][data-phone-zoom] .bookbtn { right: calc(var(--edge-r) + 8px + 74px + 8px); }');
    // `--edge-r` IS the right safe inset in the zoomed game (a notch or rounded corner is cleared).
    expect(css).toMatch(/\[data-phone-zoom\] \{[^}]*--edge-r: var\(--safe-r\);/);
    // Neither square is anchored to the box edge any more.
    expect(css).not.toMatch(/\[data-phone-zoom\] \.(gearbtn|bookbtn) \{[^}]*--pz-bxr/);
    expect(guides).toContain('html[data-touch-ui][data-phone-zoom] .guidesbtn { --gb-r: calc(var(--edge-r) + 8px + 2 * (74px + 8px)); }');
  });
  it('R-PHONE-HERO-PLATES-01 (owner 2026-11-10: "name + life plates overlap and dont look good"): the name plate rides up clear of the raised Health plate', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    const lift = (sel: string): number => Number(new RegExp(`\\[data-phone-zoom\\] \\.statusbar \\.hero \\.${sel} \\{ translate: \\S+ -([\\d.]+)px;`).exec(css)?.[1] ?? NaN);
    const grow = Number(/\.hpbox \{ translate: [^;]+; scale: ([\d.]+); \}/.exec(css)?.[1] ?? NaN);
    // Health stands centred under the portrait since 2026-12-16 (owner: "lift the player health and armor a little off the bottom
    // edge and increase the size"), 1.43x. MEASURED at 874 x 402: Health's top edge is at 362, and a name lifted 15.5 ends at 362.
    expect(grow).toBe(1.43);
    expect(lift('hpbox')).toBe(23);
    expect(lift('heroname')).toBeGreaterThan(15.5); // a change to either number above needs a fresh measurement
    expect(lift('heroname')).toBeLessThan(22); // ...and no further: it stays on the lower part of the portrait
    // Static offsets only.
    expect(css).not.toMatch(/\[data-phone-zoom\] \.statusbar \.hero \.heroname \{[^}]*(animation|transition)/);
  });
  it('the bottom-edge pieces ride the shared strip in layout px, never the raw inset or screen px', () => {
    const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
    expect(css).toMatch(/\[data-phone-zoom\] \.zone\[data-zone='hand'\] \{ --bar-y: calc\(var\(--pz-safe-b, var\(--safe-b\)\) - 115px \+ 49px - 92px\);/);
    expect(css).toMatch(/\[data-phone-zoom\] :is\(\.gearbtn, \.bookbtn\) \{[^}]*bottom: calc\(var\(--pz-safe-b, var\(--safe-b\)\) \+ 2px\);/);
    expect(css).toContain('--edge-b: var(--pz-safe-b, var(--safe-b));');
    // the lobby rail: the same distance from the right safe edge on every phone (no clamp to the box edge)
    expect(css).toContain("html[data-touch-ui][data-phone-zoom] :is(.lobbyrail, .lobbyrailhead) { --lr-right: calc(8px + var(--edge-r) - var(--bar-x));");
    expect(css).not.toMatch(/data-phone-zoom\][^{]*lobbyrail[^{]*\{[^}]*max\(-110px/);
    const zoomRules = css.split('\n').filter((l) => l.includes('[data-phone-zoom]'));
    for (const l of zoomRules) expect(l).not.toMatch(/var\(--safe-b\)\s*[+-]/);
  });
  it('a desktop never takes the phone path: the same fit with or without the flag when there are no insets', () => {
    for (const [w, h] of [[1920, 1080], [2560, 1080], [1366, 768]]) expect(fitStage(w, h, undefined, DESIGN_W, 1, false)).toEqual(fitStage(w, h));
    const src = readFileSync(join(__dirname, 'stage.ts'), 'utf8');
    expect(src).toMatch(/if \(isPhone\(\) && w > h && !phoneLayout\) de\.setProperty\('--pz-safe-b'/);
  });
});

describe('the phone box', () => {
  it('is 2:1 at the desktop design height, so --scale keeps its meaning', () => {
    expect(PHONE_DESIGN_W).toBe(2160);
    expect(PHONE_BOX_ASPECT).toBe(2);
    expect(DESIGN_H).toBe(1080);
  });
  it('the desktop fit is unchanged: no aspect, the 16:9 box', () => {
    for (const [w, h] of [[1920, 1080], [2560, 1440], [1366, 768], [844, 390]]) {
      const f = fitStage(w, h);
      expect(f.aspect).toBeUndefined();
      expect(f.s).toBeCloseTo(Math.min(1, w / DESIGN_W, h / DESIGN_H), 10);
    }
    const box = gameBoxOf({ s: 1, lw: 1920, lh: 1080, safe: { top: 0, right: 0, bottom: 0, left: 0 } });
    expect(box.w / box.h).toBeCloseTo(DESK_BOX_ASPECT, 6);
  });
  it('an iPhone 15 Pro in landscape (insets 59 / 59 / 21) fits the 2:1 box inside its safe area', () => {
    const f = fitStage(852, 393, { top: 0, right: 59, bottom: 21, left: 59 }, PHONE_DESIGN_W);
    expect(f.aspect).toBe(2);
    const box = gameBoxOf(f);
    expect(box.w / box.h).toBeCloseTo(2, 6);
    expect(box.left).toBeGreaterThanOrEqual(59 - 1e-6);
    expect(box.left + box.w).toBeLessThanOrEqual(852 - 59 + 1e-6);
    expect(box.top + box.h).toBeLessThanOrEqual(393 - 21 + 1e-6);
  });
  it('a Pixel 8 in landscape fits it too, and a 16:9 phone letterboxes it (same composition, smaller)', () => {
    for (const [w, h] of [[915, 412], [699, 393]]) {
      const box = gameBoxOf(fitStage(w, h, { top: 0, right: 0, bottom: 0, left: 24 }, PHONE_DESIGN_W));
      expect(box.w / box.h).toBeCloseTo(2, 6);
      expect(box.left).toBeGreaterThanOrEqual(24 - 1e-6);
      expect(box.left + box.w).toBeLessThanOrEqual(w - 24 + 1e-6);
    }
  });
});

describe('phoneLayout.css can never reach a mouse device', () => {
  const css = readFileSync(join(__dirname, 'phoneLayout.css'), 'utf8');
  it('every rule sits inside the touch media query a mouse never matches', () => {
    const outside: string[] = [];
    postcss.parse(css).walkRules((r) => {
      const media = r.parent && r.parent.type === 'atrule' ? (r.parent as unknown as { name: string; params: string }) : null;
      if (!media || media.name !== 'media' || !/\(hover:\s*none\)\s*and\s*\(pointer:\s*coarse\)/.test(media.params)) outside.push(r.selector);
    });
    expect(outside).toEqual([]);
  });
  it('every selector is keyed off html[data-phone-layout]', () => {
    const bad: string[] = [];
    postcss.parse(css).walkRules((r) => { for (const sel of r.selectors) if (!sel.trim().startsWith('html[data-phone-layout]')) bad.push(sel); });
    expect(bad).toEqual([]);
  });
  it('has no looping animation and no :has()', () => {
    expect(css).not.toMatch(/infinite/);
    expect(css).not.toMatch(/:has\(/);
  });
  it('never puts a bare keyword cursor on a control (the gauntlet cursor rule)', () => {
    expect(css).not.toMatch(/cursor:\s*(pointer|default)\s*;/);
  });
  it('is imported by the app shell after the touch UI', () => {
    const game = readFileSync(join(__dirname, 'Game.tsx'), 'utf8');
    expect(game.indexOf("import './phoneLayout.css'")).toBeGreaterThan(game.indexOf("import './touchUi.css'"));
  });
});

describe('the phone layout is written by stage.ts, never by a desktop', () => {
  const src = readFileSync(join(__dirname, 'stage.ts'), 'utf8');
  it('the attribute and the 2:1 design width come from the same gate', () => {
    expect(src).toMatch(/const phoneLayout = phoneLayoutApplies\(isPhone\(\), w, h, !!PHONE_DIAG\.phonelayout\)/);
    expect(src).toMatch(/toggleAttribute\('data-phone-layout', phoneLayout\)/);
    expect(src).toMatch(/const phoneZoom = !phoneLayout && phoneZoomApplies\(isPhone\(\), w, h, !!PHONE_DIAG\.nophonezoom, inRun\)/);
    expect(src).toMatch(/fitStage\(w, h, insets, phoneLayout \? PHONE_DESIGN_W : DESIGN_W, phoneZoom \? phoneZoomOf\(PHONE_DIAG\) : 1, isPhone\(\) && !phoneLayout\)/);
  });
  it('Discover shows full cards on a phone only', () => {
    expect(readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8')).toMatch(/full=\{phoneLayoutOn\(\)\}/);
  });
  it('the desktop design width is still 1920', () => {
    expect(DESIGN_W).toBe(1920);
  });
});
