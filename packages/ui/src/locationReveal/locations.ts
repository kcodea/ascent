/**
 * THE LOCATIONS (owner 2026-11-24: "instead of Set 2 it would now be The Outskirts"): a location IS a set, and this is
 * what the reveal and hero select show for it. The player-facing NAME lives with the set (`SetDef.location`, content).
 * The art is the owner's, at `apps/web/public/locations/<id>/`: fetched only when a game at that location starts.
 */
import type { Tribe } from '@game/core';
import { SETS, type SetId } from '@game/content';

/** A place a set is played at. */
export type SetLocationId = 'outskirts' | 'underbelly' | 'scrapyard' | 'runebarriers';
/** Every place the reveal can travel to: a set's, or Terys Gate (where every game's journey ends, `TERYS_GATE`). */
export type LocationId = SetLocationId | 'terys' | 'cascades' | 'sunkenarchive' | 'emberforge';
/** What hangs on a parchment: a tribe, or one a location is promised and no set has yet (owner 2026-11-25: "Add guardians to the rune barriers"). */
export type Poster = Tribe | 'guardian';
export const isTribePoster = (p: Poster): p is Tribe => p !== 'guardian';
/** The colour of one that has no tribe token (CSS: `--t-guardian`, locationReveal.css). */
export const GUARDIAN_COLOR = '#54c4ff';
export type Rgb = readonly [number, number, number];

export interface LocationDef {
  id: LocationId;
  /** The set played here. None: a place no game is played at (Terys Gate). */
  setId?: SetId;
  /** Its name, for a place with no set (a set's location is named on the set). */
  name?: string;
  /** Where the crystal lands, as a fraction of the painting (x right, y down). Everything radiates from it. */
  vp: readonly [number, number];
  /** What a window that crops the 21:9 painting is centred on (x right, y down): 16:9 shows three quarters of its width. */
  focus: readonly [number, number];
  /** The magic's colours: the deep of the travel, its second hue, and (absent = the crystal's own ice blue and gold) the
   *  hue every cool and warm light is turned to. */
  deep: Rgb;
  second: Rgb;
  cool?: Rgb;
  warm?: Rgb;
  /** How many of the drifting motes are warm (0..1). */
  warmth: number;
  /** Every lantern, crystal and fall in the painting: x, y, size, depth, r, g, b. Each wakes as the wave reaches it. */
  lights: readonly (readonly number[])[];
  /** The order the parchments hang in (left to right); a game shows the ones it plays with. */
  posters: readonly Poster[];
  /** Whose parchment files it hangs, when it shares another place's (the Cascades hangs The Outskirts', owner 2026-11-30: "it's the
   *  same tribes as the outskirts, use the same parchments"). Absent = its own (`poster-*`, `sheet-*` in its own folder). */
  parchments?: SetLocationId;
  /** One tribe's parchment from another place still, where `parchments` has none of it (Undead, at Season 1's two new places). */
  parchmentFrom?: Partial<Record<Poster, SetLocationId>>;
  /** RIGID PIECES (the Rune Barriers): the first piece is a plane receding across the picture, its depth linear in x (`depth` at `vp`,
   *  `slope` a painting's width), and the ground behind never bends. Absent = the ground bends by the depth map. */
  row?: { depth: number; slope: number };
  /** A LAKE FROM EDGE TO EDGE (the Sunken Archive): its floor comes toward you as the depth map says (data.webp's red), so what stands in the
   *  water moves with the water at its foot. The value is the middle piece's depth: the water's own, where that piece stands. */
  lake?: number;
  /**
   * A floor that comes toward you (R-LOCATION-17, 2026-12-29): with `row`, the ground still bends by the depth map, so a road reaches the depth of what
   * stands on it. The value is the middle piece's depth. The Emberforge's road and lava; unlike `lake`, it changes nothing about how the water looks.
   */
  floor?: number;
  /** What hovers in its sky: x, y, half width, half height (up to four). */
  floats?: readonly (readonly number[])[];
  /** A barrier of light (data.webp's blue): the heart of each, its pulses run out from (up to four). */
  energy?: readonly (readonly number[])[];
  /** A sky that turns (the Cascades; data.webp's blue is where): its eye, as a fraction of the painting. Never with `energy`. */
  vortex?: readonly [number, number];
  /** Carved runes that light (the Cascades): a wave of it from the landing point as the crystal lands, then a slow band for ever. */
  runes?: boolean;
  /** A forge (the Emberforge): where its anvil stands. Its water is lava, and every fire under data.webp's blue breathes out from here. */
  forge?: readonly [number, number];
  /** Living ink (the Sunken Archive): the ribbons under data.webp's blue weave, and gold runs up them. */
  ink?: boolean;
  /** Not finished: a developer build shows it, a player build never does (`locationOfSet`). */
  provisional?: boolean;
  /** The announcer's line as the name appears. */
  line: string;
  /** A journey's arrival swell (Terys Gate), played as its name rises; the gain is measured (-9.3 LUFS against the name sting's -13.6). */
  arrival?: { clip: string; gain: number };
  /** How loud its own clips sit in the mix. `line` brings every announcer line to the same measured loudness (R-LOCATION-12). */
  mix: { ride: number; ambience: number; line: number };
}

const WARM = [1, 0.7, 0.34] as const;
const VIOLET = [0.72, 0.4, 1] as const;
const CYAN = [0.42, 0.88, 1] as const;
const TEAL = [0.5, 1, 0.74] as const;
const AZURE = [0.4, 0.66, 1] as const;
const FORGE = [1, 0.55, 0.18] as const;
const LILAC = [0.8, 0.62, 1] as const;

export const LOCATIONS: Readonly<Record<SetLocationId, LocationDef & { setId: SetId }>> = {
  outskirts: {
    id: 'outskirts',
    setId: 'set2',
    vp: [0.54, 0.34],
    focus: [0.49, 0.45],
    deep: [0.008, 0.04, 0.115],
    second: [0.1, 0.95, 0.85],
    warmth: 0.1,
    posters: ['dragon', 'beast', 'kobold', 'dwarf', 'demon'],
    line: 'Welcome to the Outskirts.',
    mix: { ride: 0.85, ambience: 1.9, line: 1 },
    lights: [
      [0.325, 0.51, 1.7, 0.13, ...WARM], [0.685, 0.475, 1.2, 0.13, ...WARM], [0.636, 0.62, 0.7, 0.13, ...WARM], [0.667, 0.54, 1.2, 0.13, 1, 0.32, 0.52],
      [0.529, 0.19, 0.8, 0, ...VIOLET], [0.634, 0.165, 1.1, 0, ...CYAN], [0.66, 0.035, 1.2, 0, ...CYAN], [0.523, 0.27, 0.5, 0, ...CYAN], [0.668, 0.21, 0.5, 0, ...CYAN],
      [0.606, 0.22, 0.4, 0, ...CYAN], [0.871, 0.31, 0.6, 0, ...CYAN],
    ],
  },
  underbelly: {
    id: 'underbelly',
    setId: 'set3',
    vp: [0.605, 0.3],
    focus: [0.56, 0.45],
    deep: [0.05, 0.018, 0.1],
    second: [0.1, 0.95, 0.62],
    cool: [0.6, 0.38, 1],
    warm: [1, 0.56, 0.22],
    warmth: 0.6,
    posters: ['undead', 'kobold', 'dragon', 'dwarf', 'spirit'],
    line: 'The Underbelly awaits.',
    mix: { ride: 0.72, ambience: 0.75, line: 0.88 },
    lights: [
      [0.48, 0.14, 1.5, 0.13, ...WARM], [0.354, 0.385, 1.6, 0.13, ...WARM], [0.365, 0.5, 1.9, 0.13, ...WARM], [0.065, 0.31, 0.9, 0.054, ...WARM], [0.13, 0.605, 1.1, 0.13, ...WARM],
      [0.197, 0.36, 0.7, 0.13, ...WARM], [0.229, 0.345, 0.7, 0.13, ...WARM], [0.175, 0.64, 0.7, 0.06, ...WARM], [0.481, 0.325, 0.7, 0, ...WARM], [0.526, 0.37, 0.8, 0, ...WARM],
      [0.451, 0.57, 0.8, 0.075, ...WARM], [0.475, 0.585, 0.8, 0.075, ...WARM], [0.54, 0.58, 0.6, 0.039, ...WARM], [0.666, 0.625, 0.6, 0.075, ...WARM],
      [0.69, 0.585, 0.7, 0.075, ...WARM], [0.69, 0.675, 0.8, 0.075, ...WARM], [0.678, 0.785, 0.9, 0.11, ...WARM], [0.648, 0.175, 0.6, 0.027, ...WARM], [0.757, 0.235, 0.6, 0.075, ...WARM],
      [0.735, 0.235, 0.6, 0.075, ...WARM], [0.765, 0.38, 0.7, 0.075, ...WARM], [0.75, 0.375, 0.6, 0.075, ...WARM], [0.81, 0.38, 0.5, 0.075, ...WARM], [0.88, 0.31, 0.8, 0.075, ...WARM],
      [0.945, 0.06, 0.6, 0.075, ...WARM], [0.955, 0.33, 0.8, 0.075, ...WARM], [0.98, 0.325, 0.6, 0.075, ...WARM], [0.95, 0.43, 0.8, 0.075, ...WARM], [0.978, 0.63, 1.1, 0.075, ...WARM],
      [0.835, 0.64, 0.5, 0.075, ...WARM], [0.075, 0.08, 1.2, 0, ...VIOLET], [0.53, 0.065, 1.3, 0, ...VIOLET], [0.475, 0.45, 1, 0.075, ...VIOLET], [0.682, 0.24, 0.9, 0.075, ...VIOLET],
      [0.76, 0.06, 1.1, 0.075, ...VIOLET], [0.24, 0.55, 1.5, 0.13, ...VIOLET], [0.1, 0.36, 0.7, 0.055, ...VIOLET], [0.79, 0.64, 0.7, 0.075, ...VIOLET], [0.03, 0.38, 1.3, 0.05, ...CYAN],
      [0.245, 0.74, 1.1, 0.13, ...CYAN], [0.605, 0.06, 1.5, 0, ...CYAN], [0.6, 0.28, 1.1, 0.013, ...CYAN], [0.86, 0.25, 1.1, 0.075, ...CYAN], [0.865, 0.64, 1.2, 0.075, ...CYAN],
      [0.648, 0.57, 1.3, 0.075, ...TEAL], [0.525, 0.6, 0.9, 0.075, ...TEAL], [0.448, 0.87, 0.9, 0.13, ...TEAL],
    ],
  },
  scrapyard: {
    id: 'scrapyard',
    setId: 'set1',
    vp: [0.5, 0.37],
    focus: [0.5, 0.45],
    deep: [0.075, 0.03, 0.022],
    second: [0.72, 0.36, 1],
    cool: [1, 0.6, 0.26],
    warm: [0.74, 0.44, 1],
    warmth: 0.75,
    posters: ['mech', 'beast', 'dragon', 'demon', 'undead'],
    line: 'Ahh... the Scrapyards.',
    mix: { ride: 0.85, ambience: 1.7, line: 1.4 },
    lights: [
      [0.78, 0.607, 2.6, 0.075, ...FORGE], [0.803, 0.56, 1.6, 0.075, ...FORGE], [0.818, 0.508, 1, 0.075, ...WARM], [0.6126, 0.595, 0.8, 0.075, ...WARM], [0.872, 0.155, 0.9, 0.075, ...FORGE], [0.81, 0.443, 0.6, 0.075, ...FORGE],
      [0.386, 0.49, 1.1, 0.05, ...WARM], [0.33, 0.521, 0.7, 0.1, ...WARM], [0.601, 0.28, 0.7, 0.028, ...WARM], [0.632, 0.277, 0.6, 0.028, ...WARM], [0.609, 0.917, 0.6, 0.175, ...WARM],
      [0.23, 0.775, 1.8, 0.25, ...VIOLET], [0.379, 0.93, 0.9, 0.175, ...VIOLET], [0.38, 0.571, 0.9, 0.068, ...VIOLET], [0.486, 0.649, 0.7, 0.063, ...VIOLET], [0.461, 0.569, 0.5, 0.03, ...VIOLET], [0.559, 0.464, 0.6, 0.03, ...VIOLET],
      [0.701, 0.697, 1, 0.075, ...VIOLET], [0.563, 0.718, 0.5, 0.06, ...VIOLET], [0.646, 0.84, 0.9, 0.135, ...VIOLET], [0.6556, 0.21, 0.8, 0.01, ...CYAN], [0.423, 0.41, 0.6, 0.039, ...CYAN], [0.939, 0.2, 1, 0, ...CYAN],
    ],
  },
  runebarriers: {
    id: 'runebarriers',
    setId: 'set4',
    vp: [0.478, 0.36],
    focus: [0.51, 0.45],
    deep: [0.02, 0.03, 0.13],
    second: [0.62, 0.4, 1],
    cool: [0.45, 0.64, 1],
    warm: [0.78, 0.5, 1],
    warmth: 0.3,
    posters: ['celestial', 'guardian', 'beast'],
    row: { depth: 0.085, slope: -0.2 },
    floats: [[0.205, 0.1, 0.06, 0.16], [0.593, 0.125, 0.07, 0.15], [0.858, 0.16, 0.04, 0.07], [0.897, 0.215, 0.032, 0.07]],
    energy: [[0.4785, 0.433], [0.6445, 0.5], [0.717, 0.56], [0.768, 0.6]],
    line: 'The great Rune Barriers.',
    mix: { ride: 0.5, ambience: 1.4, line: 0.84 },
    lights: [
      [0.479, 0.43, 3.4, 0.085, ...AZURE], [0.48, 0.33, 2, 0.085, ...CYAN], [0.457, 0.55, 1.6, 0.089, ...AZURE], [0.5, 0.57, 1.4, 0.081, ...CYAN], [0.5025, 0.054, 1.5, 0.08, ...VIOLET], [0.392, 0.232, 1.2, 0.102, ...CYAN], [0.417, 0.41, 0.8, 0.097, ...CYAN],
      [0.366, 0.187, 0.4, 0.107, ...VIOLET], [0.375, 0.312, 0.4, 0.106, ...CYAN], [0.645, 0.5, 1.8, 0.052, ...AZURE], [0.6556, 0.271, 0.9, 0.049, ...VIOLET], [0.602, 0.405, 0.8, 0.06, ...CYAN], [0.62, 0.53, 0.6, 0.057, ...CYAN],
      [0.717, 0.56, 1.2, 0.037, ...AZURE], [0.726, 0.417, 0.5, 0.035, ...VIOLET], [0.697, 0.52, 0.5, 0.041, ...CYAN], [0.768, 0.59, 0.8, 0.027, ...AZURE], [0.8, 0.595, 0.6, 0.021, ...AZURE],
      [0.292, 0.345, 1.1, 0.13, ...VIOLET], [0.439, 0.514, 1.1, 0.13, ...VIOLET], [0.101, 0.685, 1.7, 0.13, ...VIOLET], [0.174, 0.863, 1.1, 0.13, ...VIOLET], [0.576, 0.649, 0.9, 0.13, ...VIOLET], [0.5, 0.667, 0.6, 0.13, ...VIOLET],
      [0.77, 0.917, 1.2, 0.25, ...VIOLET], [0.323, 0.857, 0.8, 0.25, ...VIOLET], [0.785, 0.75, 0.5, 0.024, ...CYAN], [0.817, 0.744, 0.45, 0.017, ...CYAN], [0.769, 0.22, 0.7, 0, ...CYAN], [0.768, 0.36, 0.7, 0, ...CYAN], [0.944, 0.42, 1.2, 0, ...CYAN], [0.967, 0.18, 0.7, 0, ...CYAN],
    ],
  },
};

/**
 * TERYS GATE (owner 2026-11-27: "use this for the returning art", first called the Portal of Kings, then "Rename it to Terys Gate"): where the journey at
 * the end of every game travels to, and where the post-game screen stands (postGame.tsx). No game is played here, so it has no set,
 * no parchments and no announcer line. One rigid piece for now (no background was painted for a cut parallax): its own idea is the
 * light in the portal and its ring of runes, pulsing out from its heart (`energy`).
 */
export const TERYS_GATE: LocationDef = {
  id: 'terys',
  name: 'Terys Gate',
  arrival: { clip: 'arrive-terys', gain: 0.38 },
  vp: [0.595, 0.365],
  focus: [0.57, 0.45],
  deep: [0.02, 0.035, 0.12],
  second: [1, 0.82, 0.45],
  warmth: 0.45,
  posters: [],
  energy: [[0.595, 0.365]],
  line: '',
  // Measured (loudness.mjs): the ride -10.7 LUFS and the ambience -25.4, brought level with the other places' as heard.
  mix: { ride: 0.78, ambience: 1.5, line: 1 },
  lights: [
    [0.595, 0.36, 3.4, 0.044, ...CYAN], [0.615, 0.35, 1.4, 0.044, 1, 0.95, 0.8], [0.586, 0.175, 1.3, 0.044, ...WARM], [0.498, 0.369, 1.1, 0.044, ...WARM], [0.676, 0.35, 1.1, 0.044, ...WARM],
    [0.567, 0.163, 0.6, 0.044, ...CYAN], [0.615, 0.15, 0.6, 0.044, ...CYAN], [0.663, 0.225, 0.6, 0.044, ...CYAN], [0.676, 0.4, 0.6, 0.044, ...CYAN], [0.663, 0.4875, 0.6, 0.044, ...CYAN],
    [0.512, 0.4375, 0.6, 0.044, ...CYAN], [0.512, 0.3125, 0.6, 0.044, ...CYAN], [0.536, 0.2, 0.6, 0.044, ...CYAN], [0.252, 0.164, 1.2, 0.006, 1, 0.93, 0.78], [0.606, 0.83, 1.3, 0.071, ...WARM],
    [0.068, 0.55, 0.8, 0.067, ...AZURE], [0.127, 0.62, 0.8, 0.066, ...AZURE],
    // the rune ring, glyph by glyph: the landing wave lights it round (owner 2026-11-27: "more exciting")
    [0.5949, 0.1575, 0.55, 0.044, ...CYAN], [0.6250, 0.1700, 0.55, 0.044, ...CYAN], [0.6515, 0.2060, 0.55, 0.044, ...CYAN], [0.6711, 0.2612, 0.55, 0.044, ...CYAN], [0.6816, 0.3290, 0.55, 0.044, ...CYAN], [0.6816, 0.4010, 0.55, 0.044, ...CYAN], [0.6711, 0.4688, 0.55, 0.044, ...CYAN], [0.6515, 0.5240, 0.55, 0.044, ...CYAN], [0.5383, 0.5240, 0.55, 0.044, ...CYAN], [0.5187, 0.4688, 0.55, 0.044, ...CYAN], [0.5082, 0.4010, 0.55, 0.044, ...CYAN], [0.5082, 0.3290, 0.55, 0.044, ...CYAN], [0.5187, 0.2613, 0.55, 0.044, ...CYAN], [0.5383, 0.2060, 0.55, 0.044, ...CYAN], [0.5648, 0.1700, 0.55, 0.044, ...CYAN],
  ],
};

/**
 * THE CASCADES (owner 2026-11-29: "slice this and prepare it for a really good parallax effect like our other locations have"), Set 5.
 * LIVE in every build since 2026-12-15 (owner: "fix the cascades parallax - it isnt working, and i want it to work"; R-LOCATION-16): it was
 * provisional, so the shipped game hid its reveal, its parallax and its parchments. Its layers are cut over the owner's background and
 * proofed; it hangs The Outskirts' parchments (same tribes, same order, the same files: owner 2026-11-30) and the announcer says "The
 * Great Cascades!". It still has no travel or ambience sound of its own (docs/locations.md): those cues stay silent. It stays its own
 * const beside `LOCATIONS` (whose keys are the four older places); `locationOfSet` and `locationById` answer it like any other.
 *
 * Rigid pieces over a ground that never bends (`row`): the far mountain, the citadel and the sky are the ground; the aqueduct bridge with
 * its ruin and the rune bluff it lands on are piece 1, a plane receding from its joint; the near hillside with its rune arch, and the right
 * arch on its ledge, are piece 2; the corner plants and the fallen rune slab are piece 3. The islands hover,
 * the falls run, and it has two ideas of its own: the vortex over the citadel turns about its eye (`vortex`), and the carved runes light in a
 * wave from the landing point down the terraces, then in a slow band for ever (`runes`).
 */
export const CASCADES: LocationDef & { setId: SetId } = {
  id: 'cascades',
  setId: 'set5',
  vp: [0.56, 0.15],
  focus: [0.5, 0.45],
  deep: [0.045, 0.02, 0.11],
  second: [0.45, 0.9, 1],
  cool: [0.5, 0.86, 1],
  warm: [0.8, 0.6, 1],
  warmth: 0.35,
  posters: ['dragon', 'beast', 'kobold', 'dwarf', 'demon'],
  parchments: 'outskirts',
  // Piece 1 (the bridge and its bluff) is a plane receding from where the bridge leaves the mountain (x = 0.615, depth 0 there and left of it).
  row: { depth: -0.011, slope: 0.2 },
  floats: [[0.873, 0.225, 0.09, 0.28], [0.751, 0.24, 0.065, 0.135], [0.662, 0.177, 0.052, 0.115], [0.098, 0.065, 0.028, 0.075]],
  vortex: [0.552, 0.075],
  runes: true,
  line: 'The Great Cascades!',
  // `line` measured (loudness.mjs, -14.9 LUFS) and trimmed to the others'. No ride or ambience clip yet: those cues fetch nothing and
  // stay silent (`loadRevealSound`), so its travel and hero select are heard by the shared clips alone.
  mix: { ride: 0.8, ambience: 1.2, line: 0.93 },
  lights: [
    // the citadel: its halo, its spire, the ends of the ring
    [0.561, 0.148, 3.2, 0, ...LILAC], [0.561, 0.085, 1.6, 0, ...LILAC], [0.559, 0.188, 1.4, 0, ...LILAC], [0.514, 0.159, 0.7, 0, ...LILAC], [0.604, 0.14, 0.7, 0, ...LILAC], [0.584, 0.124, 0.8, 0, ...LILAC],
    [0.538, 0.175, 0.6, 0, ...VIOLET],
    // the runes carved in the far mountain, terrace by terrace
    [0.558, 0.266, 0.8, 0, ...CYAN], [0.617, 0.429, 0.7, 0, ...CYAN], [0.357, 0.356, 1.2, 0, ...CYAN], [0.331, 0.334, 0.5, 0, ...CYAN], [0.39, 0.37, 0.8, 0, ...CYAN], [0.449, 0.414, 1.1, 0, ...CYAN],
    [0.469, 0.396, 0.5, 0, ...CYAN], [0.378, 0.56, 0.5, 0, ...CYAN],
    // the bridge and the bluff (piece 1, each at its plane's depth there)
    [0.6667, 0.508, 0.6, 0.01, ...CYAN], [0.666, 0.5806, 0.5, 0.01, ...CYAN], [0.7213, 0.508, 0.6, 0.021, ...CYAN], [0.6947, 0.479, 0.4, 0.016, ...CYAN], [0.7552, 0.6538, 0.7, 0.028, ...CYAN], [0.7968, 0.668, 0.7, 0.036, ...CYAN],
    // the far aqueduct
    [0.902, 0.5018, 0.5, 0, ...CYAN], [0.956, 0.5018, 0.5, 0, ...CYAN],
    // the falls
    [0.525, 0.25, 1, 0, ...CYAN], [0.52, 0.36, 1.3, 0, ...CYAN], [0.585, 0.53, 1.4, 0, ...CYAN], [0.52, 0.6, 1.1, 0, ...CYAN], [0.424, 0.39, 0.7, 0, ...CYAN], [0.376, 0.36, 0.6, 0, ...CYAN],
    [0.865, 0.3, 0.9, 0, ...CYAN], [0.758, 0.3, 0.6, 0, ...CYAN],
    // the near hillside (piece 2): the pillar at the frame's edge, the pillar and the arch, the stones by the stair
    [0.0212, 0.094, 2.2, 0.13, ...CYAN], [0.0208, 0.16, 1.4, 0.13, ...CYAN], [0.1744, 0.2036, 1.8, 0.13, ...CYAN], [0.2308, 0.332, 2.4, 0.13, ...CYAN], [0.238, 0.2545, 1, 0.13, ...CYAN], [0.295, 0.406, 0.8, 0.13, ...CYAN],
    [0.0816, 0.543, 0.7, 0.13, ...CYAN], [0.0216, 0.56, 1, 0.13, ...CYAN], [0.253, 0.1287, 0.6, 0.13, ...VIOLET],
    // the right arch on its ledge (piece 2), and the falls under it
    [0.992, 0.455, 2, 0.13, ...CYAN], [0.9225, 0.5435, 1.2, 0.13, ...CYAN], [0.885, 0.8, 1.2, 0.13, ...CYAN],
    // the fallen slab (piece 3)
    [0.564, 0.8406, 2.4, 0.13, ...CYAN],
  ],
};

/**
 * SEASON 1's OTHER TWO PLACES (owner 2026-12-22: "make sunken + emberforge the 2nd and 3rd locations for season 1"; "parallax them"). Cut the
 * Cascades' way: rigid pieces on three depths, a ground that never bends, the owner's own background behind them. Season 1
 * plays each as its own set (`SEASON_PLACES`: set8 and set9), and both are live with it. Their sounds and lines are in and
 * approved (owner 2026-12-22); the Undead parchment is The Underbelly's.
 *
 * THE SUNKEN ARCHIVE (no Dwarves). Its own idea is the living ink (`ink`): the ribbons that rise from the books weave, and gold runs up them.
 */
const GOLD = [1, 0.8, 0.44] as const;
const SEAGLASS = [0.46, 0.92, 0.86] as const;
const INKBLUE = [0.42, 0.56, 1] as const;
export const SUNKEN_ARCHIVE: LocationDef = {
  id: 'sunkenarchive',
  name: 'The Sunken Archive',
  vp: [0.5541, 0.115],
  focus: [0.5, 0.45],
  deep: [0.012, 0.05, 0.085],
  second: [0.3, 0.9, 0.85],
  cool: [0.45, 0.88, 0.92],
  warm: [1, 0.76, 0.4],
  warmth: 0.7,
  posters: ['beast', 'demon', 'dragon', 'kobold', 'undead'],
  parchments: 'outskirts',
  parchmentFrom: { undead: 'underbelly' },
  row: { depth: 0.05, slope: 0 },
  lake: 0.165,
  ink: true,
  line: 'The Sunken Archive.',
  mix: { ride: 0.8, ambience: 1.8, line: 0.82 }, // measured (loudness.mjs): ride -11.1, ambience -31.7 (its drips peak at 0.53, so no more), line -13.8 LUFS
  lights: [
    [0.5541, 0.1062, 3, 0, ...GOLD], [0.5355, 0.075, 1.4, 0, ...GOLD], [0.5673, 0.175, 1.2, 0.05, ...GOLD], [0.7794, 0.15, 2.4, 0, ...GOLD], [0.7635, 0.2375, 1.4, 0.006, ...GOLD], [0.8218, 0.1625, 1.2, 0.002, ...GOLD], [0.7211, 0.0875, 0.9, 0, ...GOLD],
    [0.5567, 0.3375, 0.6, 0.05, ...GOLD], [0.5318, 0.3725, 0.7, 0.05, ...GOLD], [0.5546, 0.4125, 0.8, 0.05, ...GOLD], [0.5101, 0.4725, 1, 0.05, ...GOLD], [0.606, 0.465, 0.6, 0.05, ...GOLD], [0.5912, 0.4975, 0.6, 0.05, ...GOLD], [0.4496, 0.4575, 0.5, 0.05, ...GOLD], [0.438, 0.4875, 0.5, 0.05, ...GOLD],
    [0.5408, 0.395, 0.6, 0.05, ...INKBLUE], [0.5461, 0.4275, 0.6, 0.05, ...INKBLUE],
    [0.3457, 0.405, 0.5, 0.05, ...GOLD], [0.3722, 0.4125, 0.5, 0.049, ...GOLD], [0.3287, 0.4525, 0.6, 0.05, ...GOLD], [0.3436, 0.5, 0.6, 0.05, ...GOLD],
    [0.2131, 0.4475, 0.7, 0.25, ...GOLD], [0.1792, 0.5, 0.9, 0.25, ...GOLD], [0.1315, 0.5575, 1, 0.25, ...GOLD], [0.1357, 0.59, 1.3, 0.25, ...GOLD], [0.1591, 0.515, 0.7, 0.25, ...INKBLUE],
    [0.6283, 0.89, 0.7, 0.193, ...SEAGLASS], [0.5514, 0.8187, 1, 0.158, ...SEAGLASS], [0.5912, 0.84, 0.8, 0.169, ...SEAGLASS], [0.6522, 0.8625, 0.8, 0.18, ...SEAGLASS], [0.6946, 0.8812, 0.7, 0.19, ...SEAGLASS], [0.7211, 0.925, 0.6, 0.212, ...SEAGLASS], [0.3287, 0.9062, 0.9, 0.202, ...SEAGLASS], [0.3712, 0.9125, 0.7, 0.206, ...SEAGLASS], [0.456, 0.9625, 0.7, 0.23, ...SEAGLASS], [0.4136, 0.9812, 0.8, 0.24, ...SEAGLASS], [0.3261, 0.7725, 0.5, 0.135, ...SEAGLASS], [0.3659, 0.675, 0.6, 0.086, ...GOLD], [0.4109, 0.6875, 0.6, 0.092, ...GOLD], [0.684, 0.6625, 0.6, 0.079, ...GOLD],
  ],
};

/** THE EMBERFORGE (no Beasts). Lava for water, and its own idea is the forge's breath (`forge`): every fire swells, and the swell runs out from the anvil. */
export const EMBERFORGE: LocationDef = {
  id: 'emberforge',
  name: 'The Emberforge',
  vp: [0.53, 0.24],
  focus: [0.51, 0.45],
  deep: [0.085, 0.022, 0.012],
  second: [1, 0.5, 0.14],
  cool: [1, 0.62, 0.3],
  warm: [1, 0.52, 0.16],
  warmth: 1,
  posters: ['demon', 'dragon', 'dwarf', 'kobold', 'undead'],
  parchments: 'outskirts',
  parchmentFrom: { undead: 'underbelly' },
  row: { depth: 0.05, slope: 0 },
  floor: 0.19,
  forge: [0.5223, 0.45],
  line: 'The Emberforge.',
  mix: { ride: 1.2, ambience: 0.65, line: 0.65 }, // measured: ride -14.6, ambience -15.6, line -11.8 LUFS
  lights: [
    [0.2413, 0.4375, 3.2, 0, ...FORGE], [0.2227, 0.4813, 1.6, 0, ...FORGE], [0.2651, 0.4813, 1.6, 0, ...FORGE], [0.3134, 0.4625, 1.2, 0, ...FORGE], [0.7975, 0.4188, 1.7, 0, ...FORGE], [0.7762, 0.4625, 0.9, 0, ...FORGE],
    [0.2948, 0.2375, 1.6, 0, ...FORGE], [0.3606, 0.4313, 2, 0, ...FORGE], [0.929, 0.0625, 1.3, 0, ...FORGE], [0.8918, 0.2, 0.9, 0, ...FORGE], [0.7354, 0.2437, 0.7, 0, ...FORGE], [0.7084, 0.375, 0.8, 0, ...FORGE], [0.6999, 0.3625, 0.5, 0, ...FORGE], [0.7487, 0.5687, 1.4, 0.024, ...FORGE], [0.2842, 0.6188, 1.2, 0.045, ...FORGE],
    [0.5223, 0.4938, 2.6, 0.05, ...FORGE], [0.5223, 0.425, 1, 0.05, ...FORGE], [0.4666, 0.5, 1, 0.05, ...FORGE], [0.5673, 0.4938, 1.1, 0.05, ...FORGE], [0.6098, 0.3275, 0.8, 0.05, ...FORGE], [0.4401, 0.3325, 0.7, 0.05, ...FORGE], [0.4173, 0.525, 0.7, 0.05, ...WARM], [0.6294, 0.4963, 0.7, 0.05, ...WARM],
    [0.3934, 0.37, 0.7, 0, ...WARM], [0.3563, 0.19, 0.7, 0, ...WARM], [0.3659, 0.1725, 0.7, 0, ...WARM], [0.3818, 0.21, 0.6, 0, ...WARM], [0.4274, 0.165, 0.6, 0, ...WARM], [0.4549, 0.19, 0.6, 0, ...WARM], [0.3987, 0.0725, 0.9, 0, ...FORGE], [0.3245, 0.0938, 0.8, 0, ...FORGE], [0.3091, 0.1325, 0.5, 0, ...WARM], [0.2757, 0.3225, 0.6, 0, ...WARM], [0.3102, 0.35, 0.6, 0, ...WARM], [0.1919, 0.065, 0.5, 0, ...WARM],
    [0.7285, 0.165, 0.7, 0, ...WARM], [0.798, 0.1125, 0.6, 0, ...WARM], [0.8176, 0.18, 0.7, 0, ...WARM], [0.7641, 0.29, 0.7, 0, ...WARM], [0.7762, 0.29, 0.9, 0, ...WARM], [0.79, 0.2875, 0.7, 0, ...WARM], [0.8818, 0.1275, 0.8, 0, ...WARM], [0.9099, 0.09, 0.9, 0, ...WARM], [0.9597, 0.1225, 1.1, 0, ...WARM], [0.9745, 0.1175, 0.8, 0, ...WARM], [0.6564, 0.385, 0.6, 0.014, ...WARM], [0.6575, 0.4313, 0.6, 0.029, ...WARM],
    [0.9014, 0.3275, 2.2, 0.25, ...FORGE], [0.859, 0.3438, 1.1, 0.25, ...FORGE], [0.8696, 0.55, 1, 0.25, ...FORGE],
    [0.2439, 0.7125, 1.2, 0.126, ...FORGE], [0.3181, 0.6438, 1.1, 0.108, ...FORGE], [0.7688, 0.6438, 1.3, 0.052, ...FORGE], [0.7052, 0.675, 1, 0.086, ...FORGE], [0.2386, 0.8938, 1.4, 0.173, ...FORGE], [0.3606, 0.785, 1, 0.12, ...FORGE], [0.7158, 0.8187, 1, 0.135, ...FORGE], [0.6416, 0.7375, 0.7, 0.094, ...FORGE], [0.4242, 0.65, 0.5, 0.079, ...WARM], [0.4735, 0.6362, 0.5, 0.05, ...WARM], [0.6108, 0.64, 0.5, 0.07, ...WARM],
  ],
};

/** How a game ended, for its colours: 1st, 2nd to 4th, 5th to 8th. */
export type ResultBand = 'won' | 'top4' | 'lost';
export const resultBand = (placement: number): ResultBand => (placement <= 1 ? 'won' : placement <= 4 ? 'top4' : 'lost');

/**
 * TERYS GATE IN THE RESULT'S COLOURS (owner 2026-11-27: "The portal effect should be different colors for a bottom 4, top 4 and a
 * victory. (Red/green/gold variations)"): the journey's magic (its deep, its second hue, and every cool and warm light turned to them)
 * in gold for a win, green for the top four, red for the rest. Same painting, same files; one def each, so they are told apart by
 * identity (the warm reveal and the atmosphere compare the def, not its id).
 */
export const TERYS_GATE_BY_RESULT: Readonly<Record<ResultBand, LocationDef>> = {
  won: { ...TERYS_GATE, deep: [0.1, 0.065, 0.012], second: [1, 0.82, 0.32], cool: [1, 0.84, 0.42], warm: [1, 0.7, 0.28], warmth: 0.85 },
  top4: { ...TERYS_GATE, deep: [0.012, 0.075, 0.04], second: [0.45, 1, 0.55], cool: [0.42, 1, 0.62], warm: [0.82, 1, 0.5], warmth: 0.35 },
  lost: { ...TERYS_GATE, deep: [0.1, 0.012, 0.018], second: [1, 0.32, 0.26], cool: [1, 0.36, 0.32], warm: [1, 0.55, 0.3], warmth: 0.6 },
};

/** Any place by its id. */
export const locationById = (id: LocationId): LocationDef => (id === 'terys' ? TERYS_GATE : id === 'cascades' ? CASCADES : id === 'sunkenarchive' ? SUNKEN_ARCHIVE : id === 'emberforge' ? EMBERFORGE : LOCATIONS[id]);

/** Whether this build shows places that are not finished: developer builds, and a bench build (`VITE_PERF_BENCH`, never a player's) so its frames can be measured on a production bundle. */
export const showsProvisional = (): boolean => import.meta.env.DEV === true || import.meta.env.VITE_PERF_BENCH === '1';

/** SEASON 1's PLACES (R-SEASON-01): each is its own set, played at a place drawn once. Cascades is the same place in both seasons. */
const SEASON_PLACES: Partial<Record<SetId, string>> = { set7: 'cascades', set8: 'sunkenarchive', set9: 'emberforge' };
const seasonDefs = new Map<SetId, LocationDef>();

/**
 * The location a set is played at, or null for a set that has none here yet.
 *
 * A SET WITH A NAME AND NO FINISHED PLACE FAILS SOFT (a def marked `provisional`; none today, Cascades was one until 2026-12-15).
 * In a player build every reader takes the null: the gate opens straight onto hero select with no reveal and no
 * announcer line, hero select stands on its plain backdrop with no parchments, and the quick Compendium opens without a parchment
 * row. It never borrows another location's art. A developer build shows the provisional place so it can be judged.
 */
export function locationOfSet(setId: SetId, provisional: boolean = showsProvisional()): LocationDef | null {
  const place = SEASON_PLACES[setId];
  if (place) {
    const def = locationById(place as LocationId) as LocationDef | undefined; // undefined until the place's art is in
    if (!def || (def.provisional && !provisional)) return null;
    let own = seasonDefs.get(setId);
    if (!own) seasonDefs.set(setId, own = { ...def, setId });
    return own;
  }
  return Object.values(LOCATIONS).find((l) => l.setId === setId) ?? (CASCADES.setId === setId && (provisional || !CASCADES.provisional) ? CASCADES : null);
}

/** Up to four points or boxes as the shaders take them: four vec4s. */
export function fourOf(v: readonly (readonly number[])[] | undefined): Float32Array {
  const o = new Float32Array(16);
  v?.slice(0, 4).forEach((q, i) => o.set(q.slice(0, 4), i * 4));
  // Fewer than four hearts: the last again, so none is ever nearest from the corner.
  for (let i = v?.length ?? 4; i < 4 && v?.[0]?.length === 2; i++) o.set(v[v.length - 1]!, i * 4);
  return o;
}

/** Its name, as players read it. */
export const locationName = (l: LocationDef): string => l.name ?? (l.setId ? SETS[l.setId].location ?? SETS[l.setId].name : '');

/** A file of the location's own art (BASE_URL-relative: itch serves the game from a sub-path). */
export const locationArt = (id: LocationId, file: string): string => `${import.meta.env.BASE_URL}locations/${id}/${file}.webp`;
/** A file of the parchments a location hangs: its own, or the place it shares them with (`parchments`). */
export const posterArt = (l: LocationDef, file: string): string => locationArt(l.parchmentFrom?.[file.slice(file.indexOf('-') + 1) as Poster] ?? l.parchments ?? l.id, file);
export const locationSound = (file: string): string => `${import.meta.env.BASE_URL}locations/sfx/${file}.mp3`;

/** What the parchments are called. */
export const POSTER_NAME: Readonly<Partial<Record<Poster, string>>> = {
  dragon: 'Dragons', beast: 'Beasts', kobold: 'Kobolds', dwarf: 'Dwarves', demon: 'Demons', undead: 'Undead', spirit: 'Spirits', mech: 'Mechs', celestial: 'Celestials', guardian: 'Guardians',
};

/** The parchments a game shows: the location's, in its order, for the tribes this game plays with (and any no set has yet). */
export function postersFor(l: LocationDef, tribes: readonly Tribe[]): Poster[] {
  return l.posters.filter((t) => !isTribePoster(t) || tribes.includes(t));
}
