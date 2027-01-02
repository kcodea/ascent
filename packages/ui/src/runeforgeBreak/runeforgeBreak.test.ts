/** @vitest-environment jsdom */
/** R-RUNEFORGE-BREAK-01: the breaking Runeforge's clocks, its table and what stays on screen when. (The drawing itself needs WebGL 2.) */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cutTable, mend, fall, type Pose } from './pieces';
import { nothingToDraw, outOfFocus, rowsAway, takenPose, turnBy, wordsAlpha, type SceneState } from './scene';
import { FC } from './shaders';
import { breakSupported, forgeStage } from './stage';
import { BOARD_BACK_MS, MINIONS_BACK_MS, OPEN_END, PEEK_MS, PICK_END, READY_MS, RETURN_MS, realOf, warp } from './timing';

const state = (o: Partial<SceneState>): SceneState => ({ epic: false, T: 0, o: 1e6, r: 1e9, p: -1, k: 0, kb: false, ka: 1e9, sel: 0, h: [], m: [0, 0], now: [], old: [], px: [], py: 0, slot: [0, 0], slotR: 27, cam: [0, 0, 1], ...o });
const pose = (): Pose => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, b: 0, v: 0, since: 0, p: table[0]! });
const table = cutTable();

describe('the breaking Runeforge (R-RUNEFORGE-BREAK-01)', () => {
  it('its clock never runs backwards and undoes itself', () => {
    for (const ph of ['open', 'pick', 'hide', 'show', 'reroll'] as const) {
      let last = -1;
      for (let t = 0; t < 4500; t += 7) { const v = warp(ph, t); expect(v).toBeGreaterThanOrEqual(last); last = v; }
    }
    for (const at of [300, 1400, OPEN_END]) expect(warp('open', realOf('open', at))).toBeCloseTo(at, 3);
  });
  it('the runes can be taken within three seconds, and the board is playable again within three of the pick', () => {
    expect(READY_MS).toBeLessThan(3000);
    expect(BOARD_BACK_MS).toBeLessThan(3000);
    expect(rowsAway(state({ p: warp('pick', MINIONS_BACK_MS) }))).toBeCloseTo(0, 5); // what waits for the minions waits until they stand
  });
  it('is cut the same way every time, and every stone ends exactly where it began', () => {
    const again = cutTable();
    expect(again.length).toBe(table.length);
    for (const [i, p] of table.entries()) {
      expect(again[i]!.x).toBe(p.x);
      if (p.crumb) continue;
      const q = pose();
      mend(p, 1, q);
      expect([q.x, q.y, q.z, q.rx, q.ry, q.rz]).toEqual([p.x, p.y, 0, 0, 0, 0]);
    }
  });
  it('a stone never jumps on its way home', () => {
    for (const p of table.filter((x) => !x.crumb)) {
      const a = pose(), b = pose();
      let seen = false;
      for (let u = 0; u < 1.02; u += 0.002) {
        mend(p, u, b);
        if (seen && b.z > -1400 && a.z > -1400) expect(Math.abs(b.z - a.z)).toBeLessThan(40);
        seen = b.z > -9000; Object.assign(a, b);
      }
    }
  });
  it('holds until it breaks', () => { for (const p of table) expect(fall(p, 0, pose())).toBe(false); });
  it('the minions are gone while the board is open and back at the end of a peek and a pick', () => {
    expect(rowsAway(state({ o: 0 }))).toBe(0);
    expect(rowsAway(state({ o: 700 }))).toBe(1);
    expect(rowsAway(state({ k: 0.5 }))).toBe(1);
    expect(rowsAway(state({ k: 1 }))).toBe(0);
    expect(rowsAway(state({ p: 1000 }))).toBe(1);
    expect(rowsAway(state({ p: PICK_END }))).toBe(0);
  });
  it('a settled peek is the bare board, and the words are only there with the runes', () => {
    expect(nothingToDraw(state({ k: 1, ka: 900 }))).toBe(true);
    expect(nothingToDraw(state({ k: 1, ka: 100 }))).toBe(false);
    expect(nothingToDraw(state({}))).toBe(false);
    expect(nothingToDraw(state({ p: PICK_END }))).toBe(true);
    expect([wordsAlpha(state({})), wordsAlpha(state({ k: 1 })), wordsAlpha(state({ p: 200 }))]).toEqual([1, 0, 0]);
  });
  it('the minions stand over the scene for as long as any of it shows, so its painted table can never blink them out', () => {
    const src = readFileSync(join(__dirname, 'stage.ts'), 'utf8'), css = readFileSync(join(__dirname, 'runeforgeBreak.css'), 'utf8');
    expect(src).toContain('this.lift(!none);');
    expect(Number(/\.zone\.rfb-row \{ z-index: (\d+)/.exec(css)![1])).toBeGreaterThan(Number(/\.rfb-canvas \{[^}]*z-index: (\d+)/.exec(css)![1]));
    // they already stand still while the last of the scene fades: it must not be over them then
    const s = state({ p: PICK_END - 200 });
    expect([rowsAway(s), nothingToDraw(s)]).toEqual([0, false]);
  });
  it('the rune you take leaves from exactly where it stood, and no frame of its way is a leap', () => {
    const at = (p: number, sel: number): ReturnType<typeof takenPose> => takenPose(state({ p, sel, h: [1, 1, 1, 1], px: [300, 640, 980, 1320], py: 380, m: [350, 420] }));
    for (const sel of [0, 1, 2, 3]) {
      const a = at(0, sel), x0 = [300, 640, 980, 1320][sel]!;
      expect(a.x).toBe(x0); expect(a.k).toBeCloseTo(1.058, 5); expect(Math.abs(a.y - 376)).toBeLessThan(3.3);
      let last = a;
      for (let ms = 1000 / 60; ms < 700; ms += 1000 / 60) { const b = at(warp('pick', ms), sel); expect(Math.abs(b.x - last.x)).toBeLessThan(Math.abs(805 - x0) * 0.062); expect(Math.abs(b.k - last.k)).toBeLessThan(0.05); last = b; }
      expect(last.x).toBe(805);
    }
  });
  it('a re-rolled rune shows its new face only past the middle of its turn', () => {
    for (let i = 0; i < 5; i++) { const at = turnBy(i) - 55 * i; expect(at).toBeGreaterThan(180); expect(at).toBeLessThan(220); }
  });
  it('Inspect the board and Back to the runes are quick', () => {
    expect(PEEK_MS).toBeLessThanOrEqual(500);
    expect(RETURN_MS).toBeLessThanOrEqual(600);
  });
  it('the scenery and the hand blur behind the runes, once, and never the board', () => {
    expect([outOfFocus(state({ o: 0 }), false), outOfFocus(state({ o: 900 }), false), outOfFocus(state({}), false)]).toEqual([false, true, true]);
    expect([outOfFocus(state({ k: 0.1 }), true), outOfFocus(state({ k: 1 }), false), outOfFocus(state({ k: 0.9, kb: true }), false)]).toEqual([false, false, true]);
    expect([outOfFocus(state({ p: 100 }), false), outOfFocus(state({ p: 1200 }), false)]).toEqual([true, false]);
    const css = readFileSync(join(__dirname, 'runeforgeBreak.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const blurs = css.split('}').filter((r) => /filter: blur/.test(r)).map((r) => r.split('{')[0]!.trim());
    expect(blurs).toEqual(['.rfb-soft > .boardbg-tex', 'body.rfb-blur .row.hand']);
    expect(css).not.toContain('backdrop-filter');
  });
  it('the card light stops at the price coin, and the runes are drawn at the pixels of the screen itself', () => {
    expect(FC).toContain('coin.z*size.x');
    const src = readFileSync(join(__dirname, 'stage.ts'), 'utf8');
    expect(src).toMatch(/MAX_OUT = 2160/);
    expect(src).toMatch(/this\.G!\.size\(.*PHONE_SCENE \? 0 : 4, .*ch\);/);
  });
  /** Lay the pills out on a scene drawn 1:1 with the page (its corner at 0, 0). */
  const pills = (o: { spent?: boolean; away?: boolean; up?: boolean; dir?: number; lone?: boolean; tall?: number }): { reroll: number[]; look: number[] } => {
    const at = (e: HTMLElement, n: string): number[] => ['x', 'y'].map((a) => Number.parseFloat(e.style.getPropertyValue(`--rfb-${n}-${a}`)));
    const root = document.createElement('div'), toggle = document.createElement('button'), reroll = document.createElement('button');
    toggle.className = 'rfb-toggle'; reroll.className = `forge-reroll${o.spent ? ' forge-reroll-spent' : ''}`;
    Object.defineProperty(toggle, 'offsetWidth', { value: 200 }); Object.defineProperty(reroll, 'offsetWidth', { value: 160 });
    root.append(reroll); document.body.append(root, toggle);
    const st = Object.create(forgeStage) as Record<string, unknown> & { placePills(): void };
    Object.assign(st, { root, map: { x: 0, y: 0, k: 1 }, up: o.up ?? false, dir: o.dir ?? 0, lone: o.lone ?? false, real: { o: 0, r: -1, p: -1, k: o.away ? 1 : 0 } });
    const was = window.innerHeight; window.innerHeight = o.tall ?? 900;
    st.placePills();
    window.innerHeight = was;
    root.remove(); toggle.remove();
    return { reroll: at(root, 'reroll'), look: at(toggle, 'look') };
  };
  it('the pills sit under the title as a centred pair, and a lone Inspect takes the middle', () => {
    const two = pills({});
    expect((two.reroll[0]! + two.look[0]! + 200) / 2).toBeCloseTo(806, 1);
    expect(two.look[0]! - (two.reroll[0]! + 160)).toBeGreaterThan(18); // their gold studs do not touch
    expect(two.reroll[1]).toBe(two.look[1]);
    expect(two.look[1]).toBeGreaterThan(741 + 22); // below "Choose one rune to keep"
    expect(pills({ spent: true }).look[0]! + 100).toBeCloseTo(806, 1);
  });
  it('the Gold counter dims with the rest of the table; only the clock stays lit', () => {
    const css = readFileSync(join(__dirname, 'runeforgeBreak.css'), 'utf8');
    expect(css).not.toContain('.goldpill');
    expect(css).toContain('body.rfbreak .statcell.time { position: relative; z-index: 160; }');
  });
  it('a phone, whose screen ends under the title, keeps both pills beside the clock', () => {
    const p = pills({ tall: 760 });
    expect(p).toEqual({ reroll: [627 - 20 - 160, 68], look: [993, 68] });
  });
  it('Back to the runes stands by the clock, off the hand, and Inspect never moves while it can be seen', () => {
    expect(pills({ away: true }).look).toEqual([993, 68]);
    expect(pills({ dir: 1 }).look[0]).toBeNaN(); // on its way: left where it is
    expect(pills({ spent: true, up: true }).look[0]).toBeCloseTo(pills({}).look[0]!, 1); // Re-roll was just pressed
    const src = readFileSync(join(__dirname, 'stage.ts'), 'utf8'), css = readFileSync(join(__dirname, 'runeforgeBreak.css'), 'utf8');
    expect(src).toContain('this.dir === 0 && (real.r < 0 || real.r >= REROLL_READY_MS));');
    expect(css).toMatch(/\.forge-actions \{[^}]*translate\(0, -50%\)/);
    expect(css).toMatch(/\.forge-reroll, \.disc-toggle\.rfb-toggle \{[^}]*width: calc\(240px/); // the same size
    expect(css).toMatch(/\.rfb-toggle \{ left[^}]*translate\(0, -50%\)/);
    expect(css).toContain('body.rfb-open .tvbwrap .tvb-cost { opacity: 0 !important; }');
  });
  it('the notch in the rim sits under the Freeze gem', async () => {
    const { default: sharp } = await import('sharp');
    const { data, info } = await sharp(join(__dirname, '../../../../apps/web/public/runeforge/edge.webp')).raw().toBuffer({ resolveWithObject: true });
    // edge.webp covers 1184 scene units from x 216, y 104; the gem's middle is at scene x 808.7 at every window size
    const k = info.width / 1184, y = Math.round((195 - 104) * k), dark: number[] = [];
    for (let x = Math.round((740 - 216) * k); x < (880 - 216) * k; x++) if (data[(y * info.width + x) * info.channels]! < 128) dark.push(x / k + 216);
    expect(Math.abs((dark[0]! + dark[dark.length - 1]!) / 2 - 808.5)).toBeLessThan(1);
  });
  it('without WebGL 2 the plain forge stays, and nothing is held', async () => {
    expect(breakSupported()).toBe(false);
    expect(await forgeStage.prepare()).toBe(false);
    expect(forgeStage.pick(0, { target: () => null, onSlam: () => {} })).toBe(false);
    expect(forgeStage.busy).toBe(false);
  });
  it('ships its three pictures small, and nothing on the page loops', () => {
    const dir = join(__dirname, '../../../../apps/web/public/runeforge');
    for (const f of ['edge', 'shaft-basic', 'shaft-epic']) { expect(existsSync(join(dir, `${f}.webp`)), f).toBe(true); expect(statSync(join(dir, `${f}.webp`)).size).toBeLessThan(80_000); }
    expect(readFileSync(join(__dirname, 'runeforgeBreak.css'), 'utf8')).not.toContain('infinite');
  });
});
