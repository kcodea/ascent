import { describe, it, expect } from 'vitest';
import { readdirSync, existsSync } from 'node:fs';
import { CARD_INDEX } from '@game/content';
import { HEROES } from '@game/sim';
import { ART_ALIAS } from './artAlias';

/**
 * "ALL TYPES" cards must never print their data tribe (owner report 2026-08-20: Lab Experiment, Paragon and
 * Standard Bearer read "Neutral"). They carry `tribe: 'neutral'` in DATA but count as every tribe, so showing
 * NEUTRAL says the opposite of what the card does — it reads as taking no tribal buffs at all.
 *
 * The pill logic in `Card.tsx` was always right; SIX CardView builders simply dropped the flag on the way in
 * (the Compendium, Career, Leaderboard, quest- and rune-reward previews, the sandbox editor). The fix derives
 * it from the CARD DEF inside `Card`, so a projection that forgets still renders ALL — which is what this
 * test guards: the DEFS are the source of truth, so any surface reading them is correct by construction.
 */
describe('the "All types" cards are flagged in DATA', () => {
  const universal = Object.values(CARD_INDEX).filter((c) => (c as { universalTribe?: boolean }).universalTribe);

  it('the known All-type cards all carry `universalTribe`', () => {
    const ids = new Set(universal.map((c) => c.id));
    for (const id of ['labexperiment', 'n2_paragon', 'n2_standardbearer']) {
      expect(ids.has(id), `${id} must be flagged universalTribe or its pill prints its data tribe`).toBe(true);
    }
  });

  it('and none of them RESTATE it in their text — the pill already says it', () => {
    // Owner ruling 2026-08-20: the "Counts as all tribes." clause is redundant beside an ALL pill, and it was
    // eating a line of rules text on every one of these cards. The ANOMALY REACTOR spell is deliberately
    // exempt (it GRANTS the state to a target, and a spell has no tribe pill to say it for them).
    for (const c of universal) {
      expect(c.text ?? '', `${c.id} restates its own pill`).not.toMatch(/counts as all tribes/i);
      expect(c.goldenText ?? '', `${c.id} (golden) restates its own pill`).not.toMatch(/counts as all tribes/i);
    }
  });

  it('every All-type card would be misread without the flag — they are all `neutral` in data', () => {
    // This is WHY the pill matters: without it these read as Neutral, the one label that implies the opposite.
    for (const c of universal) expect(c.tribe, `${c.id}`).toBe('neutral');
  });
});

/**
 * The RUNE-ONLY minion batch (owner add 2026-08-20) — authored ahead of its art, exactly like the Set 3
 * scaffold below. Listed by id rather than matched by a prefix because these are spread across five tribe
 * files and share no naming convention; an explicit list is also the thing that shrinks as art lands, so the
 * exclusion can't quietly outlive the reason for it. Delete an entry the moment its art is wired.
 */
// Every live card is arted as of 2026-08-20 — this stays as the seam for the NEXT batch: add an id here
// when its card ships ahead of its artwork, and delete it the moment the art lands.
const ART_PENDING = new Set<string>([
  // DUOS-ONLY CARDS: NONE LEFT. Every Duos master was wired 2026-10-30 (owner: "Wire all of the duos art"; Monstrocity
  // and the Pass Whisper landed the same day).
  // GIFTS: NONE LEFT — Grand Larceny's master landed 2026-09-18 (the Gifts folder is a `wire-art` job now).
  // SET 3 SPELLS (2026-09-10): no masters yet for the new rows of the spell sheet (Accretion + Grave Robbery
  // landed 2026-09-13; `SharedSpirit - Copy.png` is a duplicate export and stays unmatched on purpose).
  'aspectsblessing', 'rushorder', 'sharedspirit', 'starcrash', 'handsoap', 'crescendo', 'stellarchorus', 'splitdecision',
  // SET 3 SPIRITS (2026-09-09): eleven tranche-1 masters have landed (the second batch brought Dreamcurrent Mystic,
  // Spirit Artificer, Gathering Guide, Aspect); the rest are authored ahead of their art.
  'sp3_grovereveler', 'sp3_treasurer', 'sp3_revelator', 'sp3_luminary', 'sp3_grandprocession',
  // …tranche 2 (the hand-summon cards): Hearth Whisperer, Seedling Spirit + Tide Caller have masters; the rest are pending.
  'sp3_slumbering', 'sp3_flamebanner', 'sp3_handboundtitan', 'sp3_dreamingdeep',
  // RAYSE × ANCIENT OF DEATH (2026-10-09): the Sprout token is authored ahead of its art (art is wired only on the owner's ask).
  'raysesprout',
  // SET 3 SELL DWARVES: NONE LEFT. Valyou + Leeds masters wired 2026-10-21, Sailsey + Mariet the same day (owner asks).
  // SET 3 NEUTRALS: NONE LEFT — the Clue master landed 2026-09-09 (Yazzus is one card for every set since
  // 2026-09-16 and wears the original Yazzus portrait).
  // SET 3 DWARVES: NONE LEFT — Tankerchief's master landed 2026-09-09.
  // SET 3 UNDEAD: Bicycle Bob (owner handoff 2026-09-18) is authored ahead of its art — the tribe sprite until a master lands.
  // SET 3 KOBOLDS: NONE LEFT. The whole roster is arted as of 2026-08-31 — the last master (Gemsmith, both
  // Choose One branches) landed with the rename that gave the card its name.
  // Owner Kobold batch 2026-10-22: Boy Scout, Gramps, Zapdash, Frack Attack + Rosey masters wired the same day (owner ask). NONE LEFT.
  // SET 3 CELESTIALS (the reworked roster, 2026-09-11): all eight are arted as of 2026-09-13 (Neptus and Cometius
  // through aliases — their masters carry the pre-rename names).
  // SET 3 CELESTIALS — the Starform roster (2026-09-12): the 2026-09-13 Celestials batch landed Star Seed, Dawn
  // Sentinel, Accretion Warden, Eclipse Warden, Orbit Keeper, Corona Devotee, Lens Grinder, Nova Herald, the
  // Starform token and the Accretion spell; the rest are still authored ahead of their art.
  'ce3_peddler', 'ce3_wishingstar', 'ce3_shootingstar', 'ce3_starcharter', 'ce3_lodestar', 'ce3_twinstar', 'ce3_zenith', 'ce3_constellationprime',
  // SET 3 SPIRITS — the Handy Flame rune token (Set 3 batch 2, 2026-09-16): authored ahead of its art (owner: wire none yet).
  // Set 3 batch 2 (2026-09-16): the Skeleton token Rune of the Endless March summons — art owed.
  'u3_skeleton',
  // Ruby batch 2026-09-24: Ruby Blast, Blast Pump's token payload spell — the Equipment casts it, it never sits in
  // a hand or the Shop, and no master was named for it (owner rule: wire only the art named in the batch).
  'rubyblast',
  // SET 3 NEUTRALS (2026-09-18): Rig shipped with no master (Shredder + Calibration Master landed with theirs).
  // Owner Set 3 batch (2026-10-13): Indy, the Golden Monkey and Amplification Agnus shipped with no art yet.
  'n3_indy', 'n3_goldenmonkey', 'n3_agnus',
  // The three rune-only tokens of the owner's 2026-11-23 runes: no art yet (art is wired only on the owner's ask).
  'b2_petah', 'k_furlboggen', 'n2_huntsman',
  // SET 4: NONE LEFT (owner 2026-10-13: the eight minions and the two Whispers, Tome + Runebind, are arted).
  // SET 3 DRAGONS: NONE LEFT (Matriarch arted in the 2026-10-16 re-wire: "re-wire the set 3 dragon art").
  // Owner Set 3 list 2026-10-27: Studious Steven, Choosey Dragon, Riftwalker and Beer Gut Bud are authored ahead of their art.
  'd3_studioussteven', 'd3_choosey', 'd3_riftwalker', 'dw3_beergutbud',
  // Owner design 2026-10-30: Scroll Drake (placeholder name) ships ahead of its art.
  'd3_scrolldrake',
  // THE OUTSKIRTS 32, BEASTS (owner 2026-11-29): the ten new Set 2 Beasts, Griff and Kong ship ahead of their art
  // (owner: wire none, guess none). They render the tribe placeholder (`outskirtsBeasts1129Art.test.tsx`).
  'b2_cluck', 'b2_warcolt', 'b2_fetch', 'b2_packmother', 'b2_hibernator', 'b2_houndmaster', 'b2_packelder', 'b2_beastmaster', 'b2_silverback', 'b2_bloodmoon', 'b2_griff', 'b2_kong',
  // THE OUTSKIRTS 32, DEMONS + DRAGONS (owner batch 2026-11-29): authored ahead of their art (none is wired until the
  // owner names it). The three evolved forms are listed too; Flashover's becomes-form wants Flashover's own art.
  'dm_smallprint', 'dm_finedining', 'dm_soulbroker', 'dm_moshmellows', 'dm_pitwarden', 'dm_sparky', 'dm_pitlord', 'dm_feastmaster', 'dm_backdraft', 'dm_hellfiretyrant',
  'd2_scrollrunt', 'd2_spark', 'd2_sparkscale', 'd2_towncrier', 'd2_herald', 'd2_hoardkeeper', 'd2_flashover', 'd2_flashover_lit', 'd2_sunscale',
  // THE OUTSKIRTS 32, DWARVES + KOBOLDS (owner batch 2026-11-29): the seven new Dwarves (the War Thane and the Vault Lord
  // are the forms Young Thane and Vault Guard become) and the six new Kobolds ship ahead of their art.
  'dw_piggy', 'dw_goldminer', 'dw_recruiter', 'dw_youngthane', 'dw_vaultguard', 'dw_warthane', 'dw_vaultlord',
  'k_rookieminer', 'k_gemgambler', 'k_jewelsmith', 'k_lapidary', 'k_gembastion', 'k_hothands',
  // THE OUTSKIRTS 32, NEUTRALS + SPELLS (owner batch 2026-11-29): the five new neutrals (and Stopwatch's finished form)
  // and the five new Shop spells ship ahead of their art.
  'n2_stopwatch', 'n2_stopwatch_done', 'n2_timecapsule', 'n2_tripleseeker', 'n2_mercenary', 'n2_grandarchitect',
  'sp_pocketchange', 'sp_lastorders', 'sp_tuneup', 'sp_digsite', 'sp_mirrorimage',
]);

describe('art coverage for live cards', () => {
  it('every non-token live card has art (Set 3 scaffold excluded — not shipped yet)', () => {
    const wired = (d: string) => (existsSync(d) ? new Set(readdirSync(d).map((f) => f.replace(/\.(webp|png|jpe?g)$/i, ''))) : new Set<string>());
    const minions = wired('packages/ui/src/art/minions');
    const spells = wired('packages/ui/src/art/spells');
    const missing = Object.values(CARD_INDEX)
      // `c3_` (the archived Celestials) stays excluded — out of play, and its art is not wired. `e3_` is NOT
      // excluded: Alchemist Frank has his portrait, so every Equip minion is held to the same bar as any other
      // card, and the next one authored without art fails here rather than shipping a tribe sprite.
      .filter((c) => !c.id.startsWith('c3_') && !c.id.startsWith('hm_test_') && !ART_PENDING.has(c.id))
      // An aliased id (see `ART_ALIAS`) is arted by the file it points at.
      .filter((c) => !minions.has(ART_ALIAS[c.id] ?? c.id) && !spells.has(c.id))
      .map((c) => `${c.id} (${c.name})`);
    expect(missing, `these live cards render the tribe-sprite fallback instead of their art`).toEqual([]);
  });

  it('every live HERO has both a portrait and a hero-power button', () => {
    // The card sweep above never covered heroes, so a hero could ship with no portrait and only show it on
    // the select screen. Both are plain `<heroId>.webp` globs (`art.ts`), so absence is the whole failure
    // mode. Verified green across the roster before being asserted — this is a new guard, not a fixed gap.
    const have = (d: string): Set<string> =>
      new Set(readdirSync(`packages/ui/src/art/${d}`).map((f) => f.replace(/\.(webp|png|jpe?g)$/i, '')));
    const portraits = have('heroes');
    const powers = have('powers');
    const live = HEROES.filter((h) => !h.wip);
    expect(live.filter((h) => !portraits.has(h.id)).map((h) => h.id), 'heroes with no portrait').toEqual([]);
    expect(live.filter((h) => !powers.has(h.id)).map((h) => h.id), 'heroes with no power art').toEqual([]);
  });
});
