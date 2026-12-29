/**
 * THE LOCATION REVEAL (owner 2026-11-24; rules R-LOCATION-01..03): which place a game shows, its parchments, the clock the
 * picture, the words and the sound all read, and the fit on a wide window.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { SETS } from '@game/content';
import { DEFAULT_PRACTICE_CONFIG, liveSetFor, runTribesForSeed, VERSUS_HERO_SELECT_SECONDS, VERSUS_REVEAL_SECONDS, type PracticeConfig } from '@game/sim';
import { versusHeroSelectMs } from '@game/sim/versus/server';
import { CASCADES, isTribePoster, LOCATIONS, locationById, locationName, locationOfSet, POSTER_NAME, posterArt, postersFor, showsProvisional, TERYS_GATE, TERYS_GATE_BY_RESULT, EMBERFORGE, SUNKEN_ARCHIVE } from './locations';
import { postGameLocation } from './postGame';
import { pendingLocation, pendingReveal, pendingSetId, practiceLocation } from './pendingLocation';
import { LEAN, leanAt, mountAtmosphere } from './atmosphereGl';
import { openAt, OPEN_FREE, OPEN_S, primeRipple, readyRipple, rippleFar, rippleR, rippleReach, RIPPLE_S, STILL_S } from './heroRipple';
import { sparkPath } from '../hero-select/launchCharge';
import { goAfterLine, LEAD_MS, LEAST_MS, MOST_MS, NO_LINE_MS } from '../hero-select/heroLine';
import { RIPPLE_TIMING } from '../hero-select/heroRippleTiming';
import { ceremonyAdvanceSchedule, HERO_CEREMONY_TIMING } from '../hero-select/heroCeremonyTiming';
import { versusHeroClock, versusLocation, versusReveal } from './versusReveal';
import { showOf, slideFor, stageHeight } from './revealGl';
import * as SH from './revealShaders';
import { lightCues, revealCues } from './revealSound';
import { A, fitOf, HOLD, L, NAME, outroAt, POST, posterName, posterPose, posterRest, postDone, realOf, revealSeconds, simEnd, simOf, START, T0, washAt, washR, washReach } from './revealTimeline';

const PUBLIC = join(__dirname, '../../../../apps/web/public/locations');
const cfg = (over: Partial<PracticeConfig> = {}): PracticeConfig => ({ ...DEFAULT_PRACTICE_CONFIG, ...over });

describe('the locations', () => {
  it('every announcer line is as loud as the others (R-LOCATION-12): each clip at its measured loudness, brought to the same', () => {
    // Integrated loudness of the clips (BS.1770, 2026-11-25). A new line is measured and added here.
    const lufs: Record<string, number> = { outskirts: -15.5, underbelly: -14.4, scrapyard: -18.4, runebarriers: -14, cascades: -14.9 };
    for (const l of [...Object.values(LOCATIONS), CASCADES]) expect(Math.abs(lufs[l.id]! + 20 * Math.log10(l.mix.line) - -15.5), l.id).toBeLessThan(0.3);
  });

  it('Set 1 is the Scrapyard, 2 the Outskirts, 3 the Underbelly, 4 the Rune Barriers (R-LOCATION-11)', () => {
    expect(locationName(LOCATIONS.outskirts)).toBe('The Outskirts');
    expect(locationName(LOCATIONS.underbelly)).toBe('The Underbelly');
    expect(locationOfSet('set2')?.id).toBe('outskirts');
    expect(locationOfSet('set3')?.id).toBe('underbelly');
    expect(locationOfSet('set1')?.id).toBe('scrapyard');
    expect(locationOfSet('set4')?.id).toBe('runebarriers');
    expect(locationName(LOCATIONS.scrapyard)).toBe('Scrapyard');
    expect(locationName(LOCATIONS.runebarriers)).toBe('Rune Barriers');
    expect(LOCATIONS.scrapyard.line).toBe('Ahh... the Scrapyards.');
    expect(LOCATIONS.runebarriers.line).toBe('The great Rune Barriers.');
    // Guardians hang there though no set has the tribe yet (owner 2026-11-25), whatever the game's tribes are.
    expect(postersFor(LOCATIONS.runebarriers, ['beast'])).toEqual(['guardian', 'beast']);
  });

  it('each hangs exactly its own tribes, and ships every picture and sound it names', () => {
    for (const l of Object.values(LOCATIONS)) {
      expect(l.posters.filter(isTribePoster).sort()).toEqual([...SETS[l.setId].tribes].sort());
      for (const f of ['flat', 'blur', 'data', 'water', 'layer0', 'layer1', 'layer2', 'layer3', ...l.posters.flatMap((t) => [`poster-${t}`, `sheet-${t}`])]) {
        expect(existsSync(join(PUBLIC, f.startsWith('poster-') || f.startsWith('sheet-') ? l.parchments ?? l.id : l.id, `${f}.webp`)), `${l.id}/${f}`).toBe(true);
      }
      for (const t of l.posters) expect(POSTER_NAME[t]).toBeTruthy();
      for (const c of revealCues(l.id, 5)) expect(existsSync(join(PUBLIC, 'sfx', `${c.clip}.mp3`)), c.clip).toBe(true);
    }
  });

  it('TERYS GATE (owner 2026-11-27): every game ends its journey there; it is no set place, hangs nothing, writes no name (owner: "remove the terys gate text entirely"), and ships its files', () => {
    expect(locationName(TERYS_GATE)).toBe('Terys Gate');
    expect(locationById('terys')).toBe(TERYS_GATE);
    for (const s of ['set1', 'set2', 'set3', 'set4'] as const) expect(locationOfSet(s)?.id).not.toBe('terys');
    // In the result's colours (owner 2026-11-27: "Red/green/gold variations"): gold for 1st, green for 2nd to 4th, red for the rest.
    const at = (placement: number) => postGameLocation({ lobby: { seats: [{ placement, alive: false }] } } as unknown as Parameters<typeof postGameLocation>[0]);
    expect(at(1)).toBe(TERYS_GATE_BY_RESULT.won);
    expect([2, 3, 4].map(at)).toEqual([TERYS_GATE_BY_RESULT.top4, TERYS_GATE_BY_RESULT.top4, TERYS_GATE_BY_RESULT.top4]);
    expect([5, 8].map(at)).toEqual([TERYS_GATE_BY_RESULT.lost, TERYS_GATE_BY_RESULT.lost]);
    for (const v of Object.values(TERYS_GATE_BY_RESULT)) expect(v.id).toBe('terys');
    expect(TERYS_GATE_BY_RESULT.won.second[0]).toBeGreaterThan(TERYS_GATE_BY_RESULT.won.second[2]); // gold
    expect(TERYS_GATE_BY_RESULT.top4.second[1]).toBeGreaterThan(TERYS_GATE_BY_RESULT.top4.second[0]); // green
    expect(TERYS_GATE_BY_RESULT.lost.second[0]).toBeGreaterThan(TERYS_GATE_BY_RESULT.lost.second[1]); // red
    expect(TERYS_GATE.posters).toEqual([]);
    for (const f of ['flat', 'blur', 'data', 'water', 'layer0', 'layer1', 'layer2', 'layer3', 'full']) expect(existsSync(join(PUBLIC, 'terys', `${f}.webp`)), f).toBe(true);
    // A journey (no parchments): its name's sting and the leaving wave's shimmer, and no announcer line (owner 2026-11-27: "have the
    // text say "terys gate" at the top of it like our other location text does").
    const clips = revealCues('terys', 0).map((c) => c.clip);
    expect(clips.filter((c) => c === 'title')).toHaveLength(1); // only the leaving wave's shimmer: no name, no name sting
    expect(revealCues('outskirts', 5).filter((c) => c.clip === 'title')).toHaveLength(2);
    expect(clips.some((c) => c.startsWith('vo-'))).toBe(false);
    for (const c of clips) expect(existsSync(join(PUBLIC, 'sfx', `${c}.mp3`)), c).toBe(true);
    expect(lightCues('terys', 0, { name: 1, posters: 2, step: 0.3, leave: 3 }).map((c) => c.clip)).toEqual(['arrive-terys', 'wave']); // its arrival swell (owner: "more exciting")
  });

  it('a journey is the travel alone: the wash comes a short rest after the landing', () => {
    expect(outroAt(0)).toBeLessThan(outroAt(1));
    expect(outroAt(0)).toBeGreaterThan(NAME + 1.5); // long enough to read its name (owner: "Let the gate art parallax play longer")
  });

  // The live location is Cascades since its release (owner 2026-12-14), and its place shows in every build (2026-12-15).
  it('Ranked is always the live location (Cascades), Practice is its own pick, God Mode the live one, every other mode none', () => {
    const at = (mode: string, d: Partial<PracticeConfig> = {}) => pendingLocation({ pendingMode: mode, pendingSeed: 1, practiceDraft: cfg(d) })?.id ?? null;
    expect(at('lobby', { setId: 'set3' })).toBe('cascades');
    expect(at('practice')).toBe('cascades');
    expect(at('practice', { setId: 'set2' })).toBe('outskirts');
    expect(at('practice', { setId: 'set3' })).toBe('underbelly');
    expect(at('practice', { setId: 'set4' })).toBe('runebarriers');
    expect(at('practice', { setId: 'set1' })).toBe('scrapyard');
    expect(practiceLocation(cfg({ setId: 'set3', godMode: true }))?.id).toBe('cascades');
    for (const m of ['gauntlet', 'versus', 'rift', 'tutorial']) expect(at(m)).toBeNull();
  });

  it('CASCADES (Set 5) is LIVE in every build (R-LOCATION-16): a player build shows its own place, with The Outskirts\' parchments', () => {
    expect(SETS.set5.location).toBe('Cascades');
    expect(Object.values(LOCATIONS).some((l) => l.setId === 'set5'), 'not among the finished places').toBe(false);
    // A player build (provisional places hidden) shows it: the reveal, the parallax and the parchments.
    expect(locationOfSet('set5', false)).toBe(CASCADES);
    for (const s of ['set1', 'set2', 'set3', 'set4'] as const) expect(locationOfSet(s, false)).toBe(locationOfSet(s, true));
    // A developer build (this one): its own place, never another's.
    expect(showsProvisional()).toBe(true);
    expect(locationOfSet('set5', true)).toBe(CASCADES);
    expect(locationById('cascades')).toBe(CASCADES);
    expect(CASCADES.provisional, 'not provisional: the shipped game shows it').toBeFalsy();
    expect(locationName(CASCADES)).toBe('Cascades');
    const s = { pendingMode: 'practice', pendingSeed: 7, practiceDraft: cfg({ setId: 'set5' }) };
    expect(pendingLocation(s)).toBe(CASCADES);
    // The Outskirts' tribes and parchments (owner 2026-11-30: "it's the same tribes as the outskirts, use the same parchments"), so its
    // reveal writes its name and the announcer says "The Great Cascades!".
    expect(pendingReveal(s)?.tribes).toEqual(postersFor(CASCADES, runTribesForSeed(7, 'set5')));
    expect(pendingReveal(s)!.tribes.length).toBeGreaterThan(0);
    expect(CASCADES.line).toBe('The Great Cascades!');
    expect(revealCues('cascades', 5).some((c) => c.clip === 'vo-cascades')).toBe(true);
    // What reads the pending game's cards (the quick Compendium) gets the pending game's set: Cascades here. Ranked
    // gets the place its seed rolls (R-SEASON-02) and God Mode the first live one, whatever the Practice draft holds.
    expect(pendingSetId(s)).toBe('set5');
    const other = { ...s, practiceDraft: cfg({ setId: 'set3' }) };
    expect(pendingSetId(other)).toBe('set3');
    expect(pendingSetId({ ...other, pendingMode: 'lobby' }), 'Ranked is the rolled place whatever the Practice draft holds').toBe(liveSetFor(7));
    expect(pendingSetId({ ...other, practiceDraft: cfg({ setId: 'set3', godMode: true }) }), 'God Mode plays the first live set').toBe('set7');
    // A Cascades game still knows its tribes (hero select gates the heroes by them).
    expect(runTribesForSeed(7, 'set5').every((t) => SETS.set5.tribes.includes(t))).toBe(true);
  });

  // The camera slid the fallen slab (piece 3) up to 150 px across the hillside (piece 2), so what the slab hid of the hillside was on
  // screen for the whole rest. It was a pale patch the slab's shape, standing a slab's height over the real skyline (owner 2026-12-11:
  // "the cascades parallax effect is a 6/10, please review it and clean it up"; R-LOCATION-15).
  it("the Cascades' fallen slab and its hillside are one piece, with no cloud in it and nothing over the hill line", async () => {
    const { data, info } = await sharp(join(PUBLIC, 'cascades', 'layer2.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const box = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => {
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let y = Math.floor(y0 * info.height); y < y1 * info.height; y += 3) for (let x = Math.floor(x0 * info.width); x < x1 * info.width; x += 3) {
        for (let c = 0; c < 4; c++) sum[c]! += data[(y * info.width + x) * 4 + c]! / 255;
        n++;
      }
      return [sum[0]! / n, sum[1]! / n, sum[2]! / n, sum[3]! / n];
    };
    // Since 2026-12-29 the slab lies IN the hillside's piece (R-LOCATION-17), so nothing slides across the slope and nothing behind it can show.
    const [r, g, bl, a] = box(0.53, 0.86, 0.6, 0.93); // well inside the slab's outline
    expect(a, 'whole').toBeGreaterThan(0.97);
    expect(Math.max(r, g, bl), 'the shaded stone and dune, not pale cloud (it was 0.56)').toBeLessThan(0.56);
    expect(box(0.585, 0.735, 0.605, 0.745)[3], 'over the slab there is no hillside').toBeLessThan(0.05);
  });

  it('Season 1: The Sunken Archive and The Emberforge ship their layers, their own sounds and a parchment for each of their five tribes', () => {
    for (const [loc, tribes, depth] of [[SUNKEN_ARCHIVE, ['beast', 'demon', 'dragon', 'kobold', 'undead'], 0.05], [EMBERFORGE, ['demon', 'dragon', 'dwarf', 'kobold', 'undead'], 0.05]] as const) {
      for (const f of ['flat', 'blur', 'data', 'water', 'layer0', 'layer1', 'layer2', 'layer3']) expect(existsSync(join(PUBLIC, loc.id, `${f}.webp`)), `${loc.id} ${f}`).toBe(true);
      for (const f of ['ride', 'ambience', 'vo']) expect(existsSync(join(PUBLIC, 'sfx', `${f}-${loc.id}.mp3`)), `${f}-${loc.id}`).toBe(true);
      expect(loc.posters).toEqual(tribes);
      for (const t of loc.posters) for (const f of ['poster', 'sheet']) expect(existsSync(join(PUBLIC, posterArt(loc, `${f}-${t}`).split('locations/')[1]!)), `${loc.id} ${f}-${t}`).toBe(true);
      expect(posterArt(loc, 'sheet-undead')).toBe(posterArt(LOCATIONS.underbelly, 'sheet-undead'));
      expect(loc.row, 'rigid pieces, at the depth layers.py cut them for').toEqual({ depth, slope: 0 });
      expect(loc.provisional, 'live with Season 1: the shipped game shows it').toBeFalsy();
    }
  });

  // R-LOCATION-17 (owner 2026-12-29: "we need to fix the sunken archive parallax effect. it looks TERRIBLE"): the lake was one flat backdrop at depth
  // 0, so the rotunda, the boat, the reeds and the altar all slid across it, and the mooring rock was half erased.
  it('what stands in the Sunken Archive lake has the depth of the water at its foot, and the lake comes toward you', async () => {
    const { data, info } = await sharp(join(PUBLIC, 'sunkenarchive', 'data.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const depth = (x: number, y: number): number => (data[(Math.round(y * info.height) * info.width + Math.round(x * info.width)) * 3]! / 255) * 0.25;
    const { row, lake, lights } = SUNKEN_ARCHIVE;
    for (const [x, y] of [[0.4, 0.605], [0.55, 0.605], [0.7, 0.605]] as const) expect(depth(x, y), `the rotunda's steps at ${x}`).toBeCloseTo(row!.depth, 2);
    expect(depth(0.34, 0.5), 'the gallery the rotunda is built onto moves with it').toBeCloseTo(row!.depth, 2);
    expect(Math.abs(depth(0.82, 0.86) - lake!), 'the boat').toBeLessThan(0.02);
    expect(Math.abs(depth(0.29, 0.81) - lake!), 'the reeds').toBeLessThan(0.03);
    const down = [0.62, 0.7, 0.78, 0.86, 0.94].map((y) => depth(0.6, y));
    for (let i = 1; i < down.length; i++) expect(down[i]!, 'nearer the frame, nearer you').toBeGreaterThan(down[i - 1]! + 0.02);
    for (const [x, y, , d] of lights) if (d! < 0.2 && y! > 0.62) expect(Math.abs(depth(x!, y!) - d!), `the glint at ${x}, ${y} rides on the water`).toBeLessThan(0.01);
  });

  // R-LOCATION-17 (owner 2026-12-29: "Can you do the same review and fix on the other zones").
  it('in the other locations too, what stands on the ground has its depth, and nothing upright bends', async () => {
    const mapOf = async (id: string): Promise<(x: number, y: number) => number> => {
      const { data, info } = await sharp(join(PUBLIC, id, 'data.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      return (x, y) => (data[(Math.round(y * info.height) * info.width + Math.round(x * info.width)) * 3]! / 255) * 0.25;
    };
    const forge = await mapOf('emberforge');
    expect(EMBERFORGE.floor, 'the road bends by the depth map').toBeGreaterThan(EMBERFORGE.row!.depth);
    const road = [0.7, 0.78, 0.86, 0.94].map((y) => forge(0.52, y));
    for (let i = 1; i < road.length; i++) expect(road[i]!, 'the road comes toward you').toBeGreaterThan(road[i - 1]! + 0.02);
    const gate = await mapOf('terys');
    for (const [x, y] of [[0.44, 0.3], [0.59, 0.1], [0.72, 0.3], [0.59, 0.6]] as const) expect(gate(x, y), 'the gate and its stairs are one thing').toBeCloseTo(0.045, 2);
    expect(gate(0.6, 0.94), 'the court comes toward you').toBeGreaterThan(0.09);
    for (const y of [0.52, 0.65, 0.8]) expect(Math.abs(gate(0.835, y) - gate(0.835, 0.7)), 'the near pillar stands straight').toBeLessThan(0.006);
    // each light rides on what it is painted on
    for (const [d, loc] of [[gate, TERYS_GATE]] as const) for (const [x, y, , z] of loc.lights) expect(Math.abs(d(x!, y!) - z!), `${loc.id}'s light at ${x}, ${y}`).toBeLessThan(0.012);
    const slab = async (n: number): Promise<number> => {
      const im = sharp(join(PUBLIC, 'cascades', `layer${n}.webp`));
      const { width, height } = await im.metadata();
      const px = await im.extract({ left: Math.round(0.564 * width!), top: Math.round(0.84 * height!), width: 4, height: 4 }).extractChannel('alpha').raw().toBuffer();
      return px[0]! / 255;
    };
    expect(await slab(3), 'the fallen slab is not a near piece').toBeLessThan(0.05);
    expect(await slab(2), 'it lies in the hillside').toBeGreaterThan(0.95);
  });

  it('the Sunken Archive keeps the whole rock its boat is moored to', async () => {
    const at = async (f: string): Promise<number[]> => {
      const im = sharp(join(PUBLIC, 'sunkenarchive', `${f}.webp`)).removeAlpha();
      const { width, height } = await im.metadata();
      const s = await sharp(await im.extract({ left: Math.round(0.87 * width!), top: Math.round(0.92 * height!), width: Math.round(0.06 * width!), height: Math.round(0.06 * height!) }).png().toBuffer()).stats();
      return s.channels.map((c) => c.mean);
    };
    const [ground, painting] = [await at('layer0'), await at('flat')];
    ground.forEach((v, i) => expect(Math.abs(v - painting[i]!), 'stone, as painted (it was water)').toBeLessThan(12));
  });

  // R-LOCATION-18 (owner 2026-12-29: "there are also some water effects that are showing throught he blur while on the hero select screen").
  it("hero select's blurred water is never drawn with the reveal's perspective ripples", () => {
    const soft = SH.water.slice(SH.water.indexOf('float swell'));
    expect(soft).toContain('vec3 wetSoft');
    expect(soft.replace(/\/\*[\s\S]*?\*\//g, ''), 'surf squeezes to hairlines at the sides').not.toMatch(/surf\(/);
    const place = readFileSync(join(__dirname, 'placeGl.ts'), 'utf8');
    expect(place).toContain('rippleSoft(');
    expect(place).not.toMatch(/ripple\(q/);
  });

  it('the Cascades ships the layers it was cut into, lands on its citadel, and every light is on the painting at a depth a piece has', () => {
    for (const f of ['flat', 'blur', 'data', 'water', 'layer0', 'layer1', 'layer2', 'layer3']) expect(existsSync(join(PUBLIC, 'cascades', `${f}.webp`)), f).toBe(true);
    // The Outskirts' parchments, the same files in the same order (no copy): every reader goes through `posterArt`.
    expect(CASCADES.posters).toEqual(LOCATIONS.outskirts.posters);
    expect(CASCADES.posters.filter(isTribePoster).sort()).toEqual([...SETS.set5.tribes].sort());
    expect(CASCADES.parchments).toBe('outskirts');
    expect(posterArt(CASCADES, 'sheet-dragon')).toBe(posterArt(LOCATIONS.outskirts, 'sheet-dragon'));
    for (const t of CASCADES.posters) for (const f of [`poster-${t}`, `sheet-${t}`]) expect(existsSync(join(PUBLIC, CASCADES.parchments!, `${f}.webp`)), f).toBe(true);
    // Its line ships; its ride and ambience do not yet (those cues play nothing).
    expect(existsSync(join(PUBLIC, 'sfx', 'vo-cascades.mp3'))).toBe(true);
    expect(CASCADES.row, 'rigid pieces: its ground never bends').toBeTruthy();
    expect(CASCADES.energy, 'the blue of its data is its sky, not a barrier').toBeUndefined();
    expect(CASCADES.vortex).toBeTruthy();
    expect(CASCADES.runes).toBe(true);
    expect(CASCADES.floats!.length).toBeLessThanOrEqual(4);
    expect(CASCADES.lights.length).toBeGreaterThanOrEqual(36);
    for (const l of CASCADES.lights) {
      expect(l).toHaveLength(7);
      expect(l[0]! > 0 && l[0]! < 1 && l[1]! > 0 && l[1]! < 1).toBe(true);
      // the ground, piece 2, piece 3, or piece 1's plane where the light stands on it
      expect([0, 0.13, 0.25, Math.round(Math.max(0, 0.2 * (l[0]! - 0.615)) * 1000) / 1000]).toContain(l[3]);
    }
    for (const [w, h] of [[3440, 1440], [1600, 900], [1280, 1024]] as const) {
      const [x, y] = slideFor(CASCADES, w, h);
      const [sx, sy] = showOf(w, h);
      expect(Math.abs(x)).toBeLessThanOrEqual((1 - sx) / 2 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual((1 - sy) / 2 + 1e-9);
    }
  });

  it('the parchments are the tribes in that game, in the location\'s order', () => {
    expect(postersFor(LOCATIONS.outskirts, ['demon', 'beast'])).toEqual(['beast', 'demon']);
    const r = pendingReveal({ pendingMode: 'practice', pendingSeed: 7, practiceDraft: cfg({ setId: 'set3', tribes: ['spirit', 'undead'] }) });
    expect(r?.location.id).toBe('underbelly');
    expect(r?.tribes).toEqual(['undead', 'spirit']);
    expect(pendingReveal({ pendingMode: 'practice', pendingSeed: undefined, practiceDraft: cfg() })).toBeNull();
  });
});

describe('hero select living ground (owner 2026-11-24, R-LOCATION-04)', () => {
  it('it only ever leans a little, and never jumps', () => {
    let was = leanAt(0);
    for (let t = 0; t < 600; t += 0.05) {
      const p = leanAt(t);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(LEAN.x);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(LEAN.y);
      expect(p.push).toBeGreaterThanOrEqual(0);
      expect(p.push).toBeLessThanOrEqual(LEAN.push);
      expect(Math.hypot(p.x - was.x, p.y - was.y)).toBeLessThan(0.001);
      was = p;
    }
    // The nearest things are at depth 0.25: under a hundredth of the screen's height.
    expect(LEAN.x * 0.25).toBeLessThan(0.01);
  });

  it('a machine that cannot draw it keeps the still picture', () => {
    const host = { appendChild: () => { throw new Error('nothing is added'); } } as unknown as HTMLElement;
    expect(() => mountAtmosphere(host, LOCATIONS.outskirts)()).not.toThrow();
  });
});

describe('the light version (phones)', () => {
  it('decodes only the short clips it plays: no long beds, none of the break', () => {
    for (const id of ['outskirts', 'underbelly'] as const) {
      const clips = new Set(lightCues(id, 5, { name: 1, posters: 2, step: 0.2, leave: 6 }).map((c) => c.clip));
      expect([...clips].sort()).toEqual(['poster', 'title', `vo-${id}`, 'wave']);
      for (const c of clips) expect(existsSync(join(PUBLIC, 'sfx', `${c}.mp3`)), c).toBe(true);
    }
  });
});

describe('the ripple through hero select (owner + Mike 2026-11-24, R-LOCATION-05)', () => {
  it('spreads from the button past every corner, and never back', () => {
    for (const [w, h] of [[1920, 1080], [2560, 1080], [1280, 960]] as const) {
      const far = rippleFar(w / 2, h * 0.88, w, h);
      expect(rippleR(0, far)).toBe(-1);
      let was = -1;
      for (let t = 0.01; t <= RIPPLE_S; t += 0.01) { const r = rippleR(t, far); expect(r).toBeGreaterThanOrEqual(was); was = r; }
      expect(rippleR(RIPPLE_S, far)).toBeGreaterThan(far + 0.2);
      for (const r of [0.1, 0.5, far]) expect(rippleR(rippleReach(r, far), far)).toBeCloseTo(r, 2);
    }
  });

  it('keeps the ceremony’s phases in order, and is quicker to Start Game than the journey it replaces', () => {
    const s = ceremonyAdvanceSchedule({ ...HERO_CEREMONY_TIMING, ...RIPPLE_TIMING });
    expect([s.dismissAt, s.focusAt, s.voicePhaseAt, s.materializeAt, s.readyAt]).toEqual([...[s.dismissAt, s.focusAt, s.voicePhaseAt, s.materializeAt, s.readyAt]].sort((a, b) => a - b));
    expect(s.materializeAt).toBeLessThan(60);
    expect(s.readyAt).toBeLessThan(ceremonyAdvanceSchedule(HERO_CEREMONY_TIMING).readyAt);
    expect(STILL_S).toBeLessThan(0.2);
  });

  it('Start Game: the hero fades first, then the ring only ever opens, past every corner, and quickly', () => {
    const K = 5;
    expect(openAt(0, K)).toEqual({ k: 1, hero: 1 });
    expect(openAt(1, K).k).toBeCloseTo(K, 5);
    expect(openAt(0.5, K).hero).toBe(0);
    expect(openAt(0.4, K).k).toBeLessThan(1.6);
    let was = 0;
    for (let x = 0.22; x <= 1; x += 0.01) { const { k } = openAt(x, K); expect(k).toBeGreaterThanOrEqual(was); was = k; }
    expect(OPEN_S).toBeLessThan(0.9);
    expect(OPEN_FREE).toBeLessThan(1);
  });

  it('no Start button: the game goes as the hero finishes their line', () => {
    expect(goAfterLine(2.4)).toBe(2400 - LEAD_MS);
    expect(goAfterLine(0.4)).toBe(LEAST_MS);
    expect(goAfterLine(null)).toBe(NO_LINE_MS);
    expect(goAfterLine(0)).toBe(NO_LINE_MS);
    expect(goAfterLine(60)).toBe(MOST_MS);
    const src = readFileSync(join(__dirname, '../hero-select/HeroSelectCeremony.tsx'), 'utf8');
    expect(src).not.toMatch(/<button/);
  });

  it('the charge: every spark starts where it was struck and ends on the frame', () => {
    for (let i = 0; i < 60; i++) {
      const p = sparkPath({ x: 960, y: 850 }, { x: 960, y: 470 }, 290, i);
      expect(p[0]!.x).toBeCloseTo(960, 4);
      expect(p[0]!.y).toBeCloseTo(850, 4);
      const e = p[p.length - 1]!;
      expect(Math.hypot(e.x - 960, e.y - 470)).toBeCloseTo(290, 4);
    }
  });

  it('with nothing ready (no WebGL, a phone) there is no ripple: the ceremony and the curtain play as before', () => {
    expect(() => primeRipple(['a.webp', 'b.png'])).not.toThrow();
    expect(readyRipple('a.webp', 'b.png')).toBeNull();
    expect(readyRipple(undefined, 'b.png')).toBeNull();
  });
});

describe('the live modes (owner 2026-11-24, R-LOCATION-03)', () => {
  const full = versusHeroSelectMs('set2');
  const at = (over: Partial<Parameters<typeof versusReveal>[0]> = {}) => versusReveal({ setId: 'set2', runSeed: 5, phase: 'hero_select', paused: false, remainingMs: full, ...over });

  it('the match is played at the location of its set, with the tribes of that player', () => {
    expect(versusLocation('set2')?.id).toBe('outskirts');
    expect(versusLocation('set3')?.id).toBe('underbelly');
    for (const s of ['nonsense', null, undefined]) expect(versusLocation(s)).toBeNull();
    expect(at()?.location.id).toBe('outskirts');
    expect(at()?.tribes).toEqual(postersFor(LOCATIONS.outskirts, runTribesForSeed(5, 'set2')));
  });

  it('the server\'s own seconds for it cover the longest reveal and what it may wait for, so the pick keeps its 20', () => {
    for (const l of Object.values(LOCATIONS)) {
      expect(revealSeconds(l.posters.length) + 0.9).toBeLessThanOrEqual(VERSUS_REVEAL_SECONDS);
      expect(versusHeroSelectMs(l.setId)).toBe((VERSUS_HERO_SELECT_SECONDS + VERSUS_REVEAL_SECONDS) * 1000);
    }
    expect(versusHeroSelectMs('nonsense')).toBe(VERSUS_HERO_SELECT_SECONDS * 1000);
  });

  it('it never eats the pick clock: a server without the extra seconds, a late arrival, a pause or a later phase skip it', () => {
    expect(at({ remainingMs: VERSUS_HERO_SELECT_SECONDS * 1000 })).toBeNull();
    expect(at({ remainingMs: full - 6000 })).toBeNull();
    expect(at({ remainingMs: full - 1500 })).not.toBeNull();
    for (const o of [{ remainingMs: null }, { paused: true }, { phase: 'shop' }, { setId: 'nonsense' }]) expect(at(o)).toBeNull();
  });

  it('the clock face waits at 20 through it', () => {
    expect(versusHeroClock(full)).toEqual({ shownMs: 20_000, holdMs: full - 20_000 });
    expect(versusHeroClock(20_000)).toEqual({ shownMs: 20_000, holdMs: 0 });
    expect(versusHeroClock(7000)).toEqual({ shownMs: 7000, holdMs: 0 });
  });
});

describe('the clock', () => {
  it('runs the break, the landing, the art alone, the name, the parchments, the hold, the exit, in that order', () => {
    for (const n of [1, 3, 5]) {
      const order = [START, T0, L, NAME, POST, postDone(n), outroAt(n), washAt(n), simEnd(n)];
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(outroAt(n) - postDone(n), 'every parchment stays open to be read').toBeCloseTo(HOLD);
    }
    expect(NAME - L, 'the painting has the stage to itself first').toBeGreaterThan(1);
    expect(revealSeconds(5)).toBeLessThan(12);
  });

  it('never stops: wall time and reveal time map one to one, and it never runs slower than half speed', () => {
    for (let s = 0; s < 12; s += 0.037) expect(simOf(realOf(s))).toBeCloseTo(s, 2);
    for (let s = 0.02; s < 12; s += 0.02) expect((realOf(s) - realOf(s - 0.02)) / 0.02).toBeLessThan(2);
  });

  it('the parchments drop left to right, open fully, sway, then roll back up; their NAMES never move (owner 2026-11-24)', () => {
    const n = 5;
    const at = [0, 1, 2, 3, 4].map((i) => posterRest(i, n).at);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (let i = 0; i < n; i++) {
      expect(posterPose(i, n, at[i]! - 0.3).enter).toBe(0);
      expect(posterPose(i, n, outroAt(n)).open).toBeCloseTo(1);
      expect(posterPose(i, n, washAt(n) + 0.3).open).toBeCloseTo(0);
      expect(posterPose(i, n, simEnd(n)).out).toBeCloseTo(1);
      expect(posterName(i, n, outroAt(n) - 0.1)).toBeCloseTo(1);
      expect(posterName(i, n, washAt(n) + 0.2)).toBeCloseTo(0);
    }
    const sways = [0, 0.5, 1, 1.5].map((d) => posterPose(0, n, at[0]! + 1 + d).sway);
    expect(new Set(sways).size).toBeGreaterThan(1);
    // The names are placed once, from where a parchment RESTS, and the writer only ever sets their opacity.
    const src = readFileSync(join(__dirname, 'revealPlayer.ts'), 'utf8');
    expect(src).toMatch(/names\.forEach\(\(e, i\) => \{ e\.style\.opacity = posterName\(i, n, s\)/);
    expect(src.slice(src.indexOf('function makeWordsWriter'), src.indexOf('function watchSize'))).not.toMatch(/names[^;]*transform/);
  });

  it('never follows the mouse (owner 2026-11-24)', () => {
    for (const f of ['revealPlayer.ts', 'revealGl.ts']) expect(readFileSync(join(__dirname, f), 'utf8')).not.toMatch(/pointermove|mousemove|clientX/);
  });

  it('the leaving wave spreads without ever going back and is past every corner when it is over', () => {
    const far = 1.1;
    let prev = -1;
    for (let s = washAt(5) + 0.001; s < simEnd(5); s += 0.01) { const r = washR(s, 5, far); expect(r).toBeGreaterThanOrEqual(prev); prev = r; }
    expect(prev).toBeGreaterThan(far);
    expect(washReach(0.2, 5, far)).toBeLessThan(washReach(0.8, 5, far));
  });
});

describe('the sound', () => {
  it('lands the hit on the landing, the line on the name, and keeps every cue inside the reveal', () => {
    for (const id of ['outskirts', 'underbelly'] as const) {
      const cues = revealCues(id, 5);
      const of = (clip: string) => cues.find((c) => c.clip === clip)!;
      const t = (s: number) => realOf(s) - realOf(START);
      expect(of('impact').at).toBeCloseTo(t(L), 1);
      expect(of(`vo-${id}`).at).toBeGreaterThan(t(NAME));
      expect(of(`vo-${id}`).voice, 'the announcer\'s own channel').toBe(true);
      expect(cues.filter((c) => c.voice)).toHaveLength(1);
      for (const c of cues) expect(c.at).toBeLessThan(revealSeconds(5));
    }
  });
});

describe('the fit (owner 2026-11-24: "make sure we build this so it fits 21:9 too")', () => {
  it('a 21:9 window shows the whole painting, a 16:9 one its full height around its focus, never past its edges', () => {
    expect((stageHeight(3440, 1440) * A) / 3440).toBeLessThan(1.02);
    expect(stageHeight(3440, 1440) / 1440).toBeLessThan(1.02);
    expect(stageHeight(1600, 900)).toBe(900);
    for (const l of Object.values(LOCATIONS)) {
      for (const [w, h] of [[3440, 1440], [1600, 900], [1280, 1024], [3840, 1080]] as const) {
        const [x, y] = slideFor(l, w, h);
        const [sx, sy] = showOf(w, h);
        expect(Math.abs(x)).toBeLessThanOrEqual((1 - sx) / 2 + 1e-9);
        expect(Math.abs(y)).toBeLessThanOrEqual((1 - sy) / 2 + 1e-9);
      }
    }
  });

  it('every parchment and name fits a wide window and a narrow one', () => {
    for (const [w, h] of [[1600, 900], [3440, 1440], [2560, 1080], [1280, 1024], [1024, 768]] as const) {
      const H = stageHeight(w, h);
      const f = fitOf(w / H, h / H);
      const p = posterRest(0, 5);
      expect((Math.abs(p.x) + 0.164) * f * H, `${w}x${h} sides`).toBeLessThanOrEqual(w / 2 + 8);
      expect((p.y + 0.2225 + 0.06) * f * H, `${w}x${h} foot`).toBeLessThan(h / 2);
    }
  });
});
