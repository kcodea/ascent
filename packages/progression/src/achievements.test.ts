import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS, ACHIEVEMENTS_150, ACHIEVEMENTS_TRIBES_MECHANICS, ASCENDANT_DIVISION, DIVISIONS_PER_MEDAL, TRIBE_GROUPS, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_HEROES, ACHIEVEMENT_INDEX, COLLECTION_METRIC, META_METRIC, RUN_METRICS, RUN_METRIC_KEYS, SERVER_METRICS,
  SECRET_ACHIEVEMENTS, achievementCatalogHash, achievementCatalogPayload, achievementGatePasses, achievementXpOf, divisionName, evaluateAchievements, sanitizeRunMetrics,
  type AchievementDef, type AchievementSettlement,
} from './achievements';
import { factsAsV1, sanitizeProgressionFacts, type ProgressionRunFactsV2 } from './rules';
import { COSMETICS, PLUSHIE_PLATE_ID, SECRET_TITLE_NAMES, cosmeticOf, heroMasterTitleId, heroTitleId, secretTitleId } from './cosmetics';

/**
 * ACHIEVEMENTS batch 1 (owner 2026-09-28: "let's just get the normal xp related achievements in for now though").
 * The registry is data: these tests pin its shape (XP only, nothing hidden, exact player text) and the evaluator's
 * semantics, which the SQL in settle_progression mirrors (achievements.db.test.ts runs both and compares).
 */

const count = (cat: string): number => ACHIEVEMENTS.filter((a) => a.category === cat).length;
const xpOf = (cat: string): number => ACHIEVEMENTS.filter((a) => a.category === cat).reduce((s, a) => s + a.rewards.xp, 0);

describe('the batch 1 registry', () => {
  it('ships 483 achievements: counts and XP per category (the Plushie Collector 2026-10-27: +1, 0 XP; hero titles 2026-09-29 added 33 Titled tiers, 4,950 XP; Runesmith + Guardian back 2026-10-01: +10; the 2026-10-03 150: +61,375 XP; the owner-approved long-term re-tune: +7,000 XP; Pete, Foreman Flint, Emissary, Underdweller, Membrance + Gorun back 2026-10-15: +36, +5,700 XP; the secret titles 2026-11-20: +48 hidden, +20,550 XP; the tribe batch: +40; the v2 pass: +3 Spell feats and new bars, 91 hidden, 45,950 XP in all; Regicide re-aimed at 41+ damage in one fight (350 -> 500 XP) 2026-11-20: 46,100; tribes and mechanics 2026-11-20: +100 visible, +33,000 XP; the MMR ladder 2026-11-28: the Reach family on 23 divisions, +6, XP per medal unchanged; Rossler 2026-12-03: +6, +950 XP; Cindara back 2026-12-05: +6, +950 XP; Tobin 2026-12-25: +6, +950 XP; Fibbsy, Tiff, Harlan + Odelle back 2026-12-29: +24, +3,800 XP)', () => {
    expect(ACHIEVEMENTS).toHaveLength(728);
    expect(Object.fromEntries(ACHIEVEMENT_CATEGORIES.map((c) => [c, count(c)]))).toEqual({
      career: 19, ranked: 34, heroes: 307, economy: 29, mechanics: 29, runes: 9, set2: 82, tribes: 50, combat: 43, milestones: 34, collection: 1, secret: 91,
    });
    expect(Object.fromEntries(ACHIEVEMENT_CATEGORIES.map((c) => [c, xpOf(c)]))).toEqual({
      career: 3750, ranked: 4300, heroes: 50700, economy: 5975, mechanics: 9225, runes: 2325, set2: 22450, tribes: 16100, combat: 15325, milestones: 22100, collection: 0, secret: 46100,
    });
    expect(ACHIEVEMENTS.reduce((s, a) => s + a.rewards.xp, 0)).toBe(198_350);
    // owner 2026-10-03 ("yes apply these achievement changes"): the batch 1 long-term tiers on the new curve
    expect(Object.fromEntries(['career.games.100', 'career.top_four.50', 'career.firsts.25', 'career.comebacks.10', 'career.heroes_played.15', 'career.hero_wins.15', 'career.achievements.25', 's2.kobold.rubies_life_500', 'hero.warden.mastery']
      .map((id) => [id, ACHIEVEMENT_INDEX[id]!.rewards.xp]))).toEqual({
      'career.games.100': 300, 'career.top_four.50': 300, 'career.firsts.25': 500, 'career.comebacks.10': 250, 'career.heroes_played.15': 250,
      'career.hero_wins.15': 600, 'career.achievements.25': 200, 's2.kobold.rubies_life_500': 200, 'hero.warden.mastery': 400,
    });
  });

  it('every reward pays XP (but a collection, which pays its item); ONLY the hero Titled and Mastery tiers carry a title (owner 2026-09-29), each a real catalog title', () => {
    for (const a of ACHIEVEMENTS) {
      if (a.category === 'collection') {
        // The Plushie Collector (owner 2026-10-27): the reward is the Secret plate, "Only Available From Completing This Achievement".
        expect(a.rewards, a.id).toEqual({ xp: 0, titleId: null, cosmeticId: PLUSHIE_PLATE_ID });
        expect(cosmeticOf(PLUSHIE_PLATE_ID)!.acquisition, a.id).toEqual({ type: 'achievement', id: a.id });
        continue;
      }
      expect(a.rewards.xp, a.id).toBeGreaterThan(0);
      expect(Object.keys(a.rewards).sort()).toEqual(['titleId', 'xp']);
      if (a.family === 'hero.titled') expect(a.rewards.titleId, a.id).toBe(heroTitleId(a.heroId!));
      else if (a.category === 'secret') expect(a.rewards.titleId, a.id).toBe(secretTitleId(a.id.slice('secret.'.length)));
      else if (a.id === 'career.firsts.100') expect(a.rewards.titleId, a.id).toBe('title_ascenteerianologist'); // owner 2026-11-20
      else if (a.family === 'hero.mastery') expect(a.rewards.titleId, a.id).toBe(heroMasterTitleId(a.heroId!));
      else expect(a.rewards.titleId, a.id).toBeNull();
      if (a.rewards.titleId) {
        const t = cosmeticOf(a.rewards.titleId)!;
        expect(t.category, a.id).toBe('title');
        expect(t.acquisition, a.id).toEqual({ type: 'achievement', id: a.id });
      }
    }
  });

  it('only the secret titles are hidden (owner 2026-11-20); nothing prestige, nothing from batch 2', () => {
    expect(ACHIEVEMENTS.filter((a) => a.hidden).map((a) => a.id)).toEqual(SECRET_ACHIEVEMENTS.map((a) => a.id));
    expect(SECRET_ACHIEVEMENTS.every((a) => a.category === 'secret' && a.id.startsWith('secret.'))).toBe(true);
    expect(ACHIEVEMENTS.filter((a) => a.trust === 'P')).toEqual([]);
    expect(ACHIEVEMENTS.filter((a) => a.batch !== 1)).toEqual([]);
  });

  it('ids are unique and stable-shaped; every metric is known', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const known = new Set<string>([...RUN_METRIC_KEYS, ...SERVER_METRICS, COLLECTION_METRIC]);
    for (const a of ACHIEVEMENTS) {
      expect(a.id, a.id).toMatch(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/);
      expect(a.id.length).toBeLessThanOrEqual(64);
      expect(known.has(a.metric), `${a.id}: ${a.metric}`).toBe(true);
      expect(a.target, a.id).toBeGreaterThan(0);
      // The cap bounds ONE game's value: a one-game (max) target must fit under it; a lifetime (sum) total may not.
      if (a.metric in RUN_METRICS && a.agg === 'max') expect(a.target, a.id).toBeLessThanOrEqual(RUN_METRICS[a.metric as keyof typeof RUN_METRICS].cap);
    }
    expect(ACHIEVEMENT_INDEX['s2.kobold.rubies_turn_8']!.name).toBe('Cut and Set');
  });

  it('player text: short plain sentences, no em dash or double hyphen, names at most 32 characters', () => {
    for (const a of ACHIEVEMENTS) {
      for (const t of [a.name, a.requirement]) {
        expect(t, a.id).not.toMatch(/—|–|--/);
        expect(t, a.id).toBe(t.trim());
      }
      expect(a.name.length, a.id).toBeLessThanOrEqual(32);
      expect(a.requirement, a.id).toMatch(/\.$/);
      expect(a.requirement.length, a.id).toBeLessThanOrEqual(120);
    }
  });

  it('Set 2 feats are scoped to Set 2 and grouped by tribe', () => {
    const set2 = ACHIEVEMENTS.filter((a) => a.category === 'set2');
    expect(set2.every((a) => a.setId === 'set2')).toBe(true);
    const groups = set2.reduce<Record<string, number>>((m, a) => ({ ...m, [a.group!]: (m[a.group!] ?? 0) + 1 }), {});
    expect(groups).toEqual({ kobold: 16, dwarf: 13, dragon: 14, beast: 13, demon: 16, cross: 5, rune: 5 });
    expect(ACHIEVEMENTS.filter((a) => a.category !== 'set2').every((a) => a.setId === null)).toBe(true);
  });

  it('hero templates: 50 heroes x 5; Debut and Top 4 count any game, the win tiers are Ranked only (owner default 5)', () => {
    expect(ACHIEVEMENT_HEROES).toHaveLength(50); // + Fibbsy, Tiff, Harlan and Odelle back 2026-12-29, + Rossler 2026-12-03, + Cindara 2026-12-05, + The Storyteller and The Shard Weaver 2026-12-29
    for (const h of ACHIEVEMENT_HEROES) {
      const [debut, top, win, titled, mastery] = ['debut', 'top_four', 'victory', 'titled', 'mastery'].map((t) => ACHIEVEMENT_INDEX[`hero.${h.id}.${t}`]!);
      expect([debut!.mode, top!.mode, win!.mode, titled!.mode, mastery!.mode]).toEqual(['any', 'any', 'ranked', 'ranked', 'ranked']);
      // owner 2026-09-29: "the hero's title is granted at 3 wins with a hero, then the mastery of that title is after 10 wins"
      expect([debut!.target, top!.target, win!.target, titled!.target, mastery!.target]).toEqual([3, 5, 1, 3, 10]);
      expect([debut!.rewards.xp, top!.rewards.xp, win!.rewards.xp, titled!.rewards.xp, mastery!.rewards.xp]).toEqual([25, 75, 100, 150, 400]); // Mastery 250 -> 400 (owner 2026-10-03)
      expect([top!.placementMax, win!.placementMax, titled!.placementMax, mastery!.placementMax]).toEqual([4, 1, 1, 1]);
      expect(debut!.heroId).toBe(h.id);
      // the 2026-10-03 sixth tier: 25 games of any eligible kind
      const devoted = ACHIEVEMENT_INDEX[`hero.${h.id}.devoted`]!;
      expect([devoted.mode, devoted.target, devoted.rewards.xp, devoted.placementMax, devoted.heroId]).toEqual(['any', 25, 200, null, h.id]);
    }
  });

  it('rank achievements use the ascending UI numerals (owner default 3) and read the Career best (owner default 2)', () => {
    const reach = ACHIEVEMENTS.filter((a) => a.family === 'ranked.reach');
    // The MMR ladder (owner 2026-11-28, "Reword + rebuild"): 6 medals x 4 divisions, one per division index 1..23.
    expect(reach).toHaveLength(23);
    expect(reach.map((a) => a.name).slice(0, 5)).toEqual(['Bronze 2', 'Bronze 3', 'Bronze 4', 'Silver 1', 'Silver 2']);
    expect(reach.at(-1)!.name).toBe('Ascendant 4');
    expect(reach.every((a) => a.metric === 'highestDivision' && a.mode === 'account')).toBe(true);
    expect(reach.map((a) => a.target)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
    expect(divisionName(0)).toBe('Bronze 1');
    expect(divisionName(9)).toBe('Gold 2');
    expect(DIVISIONS_PER_MEDAL).toBe(4);
    expect(ACHIEVEMENT_INDEX['ranked.reach_ascendant_1']!.target).toBe(ASCENDANT_DIVISION);
    expect(ASCENDANT_DIVISION).toBe(20);
    // every OLD id (_1.._3, the 3-per-medal family) is still in the family, so a completion already earned keeps its def
    for (const medal of ['silver', 'gold', 'platinum', 'diamond', 'ascendant']) for (const k of [1, 2, 3]) expect(ACHIEVEMENT_INDEX[`ranked.reach_${medal}_${k}`], `${medal}_${k}`).toBeDefined();
    // XP per medal is the old table's (Bronze 100 ... Ascendant 1050), the entry division the biggest step inside a medal
    // below the apex, and Ascendant 4 the top prize
    const perMedal = [0, 1, 2, 3, 4, 5].map((m) => reach.filter((a) => Math.floor(a.target / DIVISIONS_PER_MEDAL) === m).reduce((n, a) => n + a.rewards.xp, 0));
    expect(perMedal).toEqual([100, 175, 250, 350, 450, 1050]);
    for (const m of [1, 2, 3, 4]) {
      const xs = reach.filter((a) => Math.floor(a.target / DIVISIONS_PER_MEDAL) === m).map((a) => a.rewards.xp);
      expect(xs[0], `medal ${m}`).toBe(Math.max(...xs));
    }
    expect(reach.at(-1)!.rewards.xp).toBe(Math.max(...reach.map((a) => a.rewards.xp)));
  });

  it('the MMR ladder: rank-ups replace promotion games; the demotion escapes are retired, kept for the players who earned them', () => {
    const ups = ACHIEVEMENTS.filter((a) => a.family === 'ranked.promotions');
    expect(ups.map((a) => [a.id, a.target])).toEqual([['ranked.promotion_win', 1], ['ranked.promotions_5', 5], ['ranked.promotions_10', 10], ['ranked.promotions_25', 25]]);
    expect(ups.every((a) => a.metric === 'promoted' && !a.retired && /^Rank up /.test(a.requirement))).toBe(true);
    expect(ACHIEVEMENT_INDEX['ranked.promotion_win']!.name).toBe('Rank Up');
    const retired = ACHIEVEMENTS.filter((a) => a.retired).map((a) => a.id).sort();
    expect(retired).toEqual(['ranked.demotion_escape', 'ranked.demotion_escapes_10']);
    // a retired def never completes, whatever the metric says
    const r = evaluateAchievements(ACHIEVEMENTS, { mode: 'ranked', eligibleRun: true, setId: 'set2', heroId: 'warden', placement: 1, metrics: { game: 1, demotionEscape: 10 } }, {});
    expect(r.completed.filter((id) => retired.includes(id))).toEqual([]);
    expect(Object.keys(r.progress).filter((id) => retired.includes(id))).toEqual([]);
  });

  it('the tutorial keeps only the graduation achievement (owner 2026-09-28: cut the step achievements)', () => {
    const tut = ACHIEVEMENTS.filter((a) => a.mode === 'tutorial');
    expect(tut.map((a) => a.id)).toEqual(['tutorial.complete_course']);
    expect(tut[0]!.rewards).toEqual({ xp: 100, titleId: null });
  });

  it('achievementXpOf sums known ids and ignores unknown ones', () => {
    expect(achievementXpOf(['career.games.1', 'ranked.first_win', 'nope.nope'])).toBe(125);
  });
});

describe('the 2026-10-03 150 (owner: "add 150 more achievements"; themes Tribes & cards, Heroes deeper, Combat feats, Long-term grind)', () => {
  const theme = (a: AchievementDef): string => (a.category === 'set2' ? 'tribes' : a.category === 'heroes' ? 'heroes' : a.category);
  // 157 since 2026-12-03 (+ Rossler's Devoted tier). 156 since 2026-10-15: each re-enabled hero (Pete, Foreman Flint, Emissary, Underdweller, Membrance, Gorun) adds its Devoted tier (+6, +1,200 XP)
  it('150 new (164 with the 2026-10-15 heroes, Rossler, Cindara and the six of 2026-12-29), by theme: 38 / 56 / 36 / 34, 64,175 XP, XP only (Warlord gained the 100 wins title 2026-11-20), never hidden', () => {
    expect(ACHIEVEMENTS_150).toHaveLength(164); // + Fibbsy's, Tiff's, Harlan's and Odelle's 2026-12-29, + The Storyteller's and The Shard Weaver's 2026-12-29, + Cindara's Devoted tier 2026-12-05
    const by = ACHIEVEMENTS_150.reduce<Record<string, number>>((m, a) => ({ ...m, [theme(a)]: (m[theme(a)] ?? 0) + 1 }), {});
    expect(by).toEqual({ tribes: 38, heroes: 56, combat: 36, milestones: 34 });
    expect(ACHIEVEMENTS_150.reduce((s, a) => s + a.rewards.xp, 0)).toBe(64_175);
    for (const a of ACHIEVEMENTS_150) {
      expect(a.rewards.titleId, a.id).toBe(a.id === 'career.firsts.100' ? 'title_ascenteerianologist' : null); // owner 2026-11-20: the 100 wins title
      expect(a.hidden, a.id).toBe(false);
      expect(ACHIEVEMENTS, a.id).toContain(a);
    }
  });

  it('XP scales steeply with difficulty (owner: "some of the larger longer term ones should easily be 500+ xp")', () => {
    const band = (lo: number, hi: number): number => ACHIEVEMENTS_150.filter((a) => a.rewards.xp >= lo && a.rewards.xp <= hi).length;
    expect([band(25, 100), band(101, 300), band(301, 499), band(500, 749), band(750, 1500)]).toEqual([10, 91, 13, 24, 26]); // 91 with Fibbsy, Tiff, Harlan and Odelle back 2026-12-29, 87 with the two heroes of 2026-12-29, 85 with Cindara (2026-12-05), 84 with Rossler's Devoted tier (2026-12-03); 77 before the six Devoted tiers of 2026-10-15
    expect(Math.max(...ACHIEVEMENTS_150.map((a) => a.rewards.xp))).toBe(1500);
    // the biggest milestones sit clearly above 500
    for (const id of ['career.games.1000', 'ranked.games.1000', 'career.firsts.250', 'career.top_four.500', 'combat.kills_life_5000']) {
      expect(ACHIEVEMENT_INDEX[id]!.rewards.xp, id).toBeGreaterThanOrEqual(1000);
    }
  });

  it('names are unique across achievements and the cosmetic catalog (titles included)', () => {
    const lower = (s: string): string => s.toLowerCase();
    expect(new Set(ACHIEVEMENTS.map((a) => lower(a.name))).size).toBe(ACHIEVEMENTS.length);
    const cosmetics = new Set(COSMETICS.map((c) => lower(c.name)));
    expect(ACHIEVEMENTS_150.filter((a) => cosmetics.has(lower(a.name))).map((a) => a.name)).toEqual([]);
    // a secret title shares its name with ONLY the hidden achievement that grants it
    const secretNames = new Set(SECRET_TITLE_NAMES.map(([, n]) => lower(n)));
    expect(secretNames.size).toBe(SECRET_TITLE_NAMES.length);
    expect(ACHIEVEMENTS.filter((a) => a.category !== 'secret' && secretNames.has(lower(a.name))).map((a) => a.name)).toEqual([]);
    expect(COSMETICS.filter((c) => !c.id.startsWith('title_secret_') && secretNames.has(lower(c.name))).map((c) => c.id)).toEqual([]);
  });

  it('a lifetime tier of a batch 1 family keeps that family and its metric (so the family reads as one ladder)', () => {
    for (const [id, family] of [['career.games.1000', 'career.games'], ['career.firsts.250', 'career.firsts'], ['career.top_four.500', 'career.top_four'], ['ranked.promotions_25', 'ranked.promotions'], ['career.achievements.200', 'career.achievements'], ['career.comebacks.25', 'career.comebacks']] as const) {
      const a = ACHIEVEMENT_INDEX[id]!;
      const first = ACHIEVEMENTS.find((x) => x.family === family)!;
      expect([a.family, a.metric, a.mode, a.placementMax], id).toEqual([first.family, first.metric, first.mode, first.placementMax]);
    }
  });

  it('the new run metrics are the 11 the observer counts (trust O, like every run metric)', () => {
    const fresh = ['heroPowerUses', 'flawlessWins', 'lastStandWins', 'combatWinStreakMax', 'undefeated', 'knockouts', 'heroDamageCombatMax', 'heroDamageDealt', 'enemyKillsCombatMax', 'enemyKills', 'brink'];
    for (const k of fresh) expect(RUN_METRIC_KEYS, k).toContain(k);
    for (const a of ACHIEVEMENTS.filter((x) => fresh.includes(x.metric))) expect(a.trust, a.id).toBe('O');
  });
});

describe('sanitizing run metrics (a bad counter must never cost XP)', () => {
  it('keeps known non-negative integers within the cap, drops everything else', () => {
    expect(sanitizeRunMetrics({ rubyPlays: 12, goldSpent: -1, spellsCast: 1.5, alesCast: '3', futureMetric: 9, tierSixByRound9: 2, finalKobolds: 5 }))
      .toEqual({ rubyPlays: 12, finalKobolds: 5 });
    expect(sanitizeRunMetrics(null)).toEqual({});
    expect(sanitizeRunMetrics([1, 2])).toEqual({});
  });

  it('sanitizeProgressionFacts keeps V1 as V1 and cleans V2 metrics; factsAsV1 drops them', () => {
    const v2: ProgressionRunFactsV2 = {
      version: 2, runId: 'r', mode: 'ranked', setId: 'set2', patch: 'p', heroId: 'warden', placement: 2, waveReached: 12, terminal: true,
      comebackAfterFourLosses: false, combats: { wins: 5, losses: 6, draws: 0 }, metrics: { rubyPlays: 9 },
    };
    const dirty = { ...v2, metrics: { rubyPlays: 9, bogus: 4 }, extra: 'x' };
    expect(sanitizeProgressionFacts(dirty)).toEqual(v2);
    const v1 = factsAsV1(v2);
    expect(v1.version).toBe(1);
    expect('metrics' in v1).toBe(false);
    expect(sanitizeProgressionFacts(v1)).toEqual(v1);
    expect(sanitizeProgressionFacts({ ...v2, version: 3 })).toBeNull();
    expect(sanitizeProgressionFacts({ ...v2, metrics: null })).toBeNull();
  });
});

describe('the evaluator (the TS mirror of settle_progression)', () => {
  const ranked = (over: Partial<AchievementSettlement> = {}): AchievementSettlement => ({
    mode: 'ranked', eligibleRun: true, setId: 'set2', heroId: 'warden', placement: 1, metrics: { game: 1 }, ...over,
  });
  const d = (over: Partial<AchievementDef>): AchievementDef => ({
    id: 'x.test', version: 1, name: 'T', requirement: 'T.', category: 'career', group: null, family: null, mode: 'any', setId: null, heroId: null,
    placementMax: null, metric: 'game', agg: 'max', target: 1, rewards: { xp: 10, titleId: null }, hidden: false, trust: 'O', batch: 1, showProgress: false, retired: false, ...over,
  });

  it('gates: mode, set, hero, placement', () => {
    const s = ranked();
    expect(achievementGatePasses(d({ mode: 'ranked' }), { ...s, mode: 'practice' })).toBe(false);
    expect(achievementGatePasses(d({ mode: 'any' }), { ...s, mode: 'practice', eligibleRun: false })).toBe(false);
    expect(achievementGatePasses(d({ mode: 'any' }), { ...s, mode: 'practice', eligibleRun: true })).toBe(true);
    expect(achievementGatePasses(d({ mode: 'any' }), { ...s, mode: 'tutorial', eligibleRun: false })).toBe(false);
    expect(achievementGatePasses(d({ mode: 'tutorial' }), { ...s, mode: 'tutorial', eligibleRun: false })).toBe(true);
    expect(achievementGatePasses(d({ mode: 'account' }), { ...s, mode: 'tutorial', eligibleRun: false })).toBe(true);
    expect(achievementGatePasses(d({ setId: 'set2' }), { ...s, setId: 'set3' })).toBe(false);
    expect(achievementGatePasses(d({ heroId: 'indy' }), s)).toBe(false);
    expect(achievementGatePasses(d({ placementMax: 4 }), { ...s, placement: 5 })).toBe(false);
    expect(achievementGatePasses(d({ placementMax: 4 }), { ...s, placement: null })).toBe(false);
    expect(achievementGatePasses(d({ placementMax: 4 }), { ...s, placement: 4 })).toBe(true);
  });

  it('sum accumulates, max keeps the best; completion at the target pays once', () => {
    const sum = d({ id: 'a.sum', agg: 'sum', target: 3 });
    const max = d({ id: 'a.max', metric: 'rubyPlaysTurnMax', target: 8 });
    let prior: Record<string, { progress: number; completed: boolean }> = {};
    const run = (m: Record<string, number>): ReturnType<typeof evaluateAchievements> => {
      const r = evaluateAchievements([sum, max], ranked({ metrics: m }), prior);
      for (const [id, p] of Object.entries(r.progress)) prior = { ...prior, [id]: { progress: p, completed: r.completed.includes(id) || !!prior[id]?.completed } };
      return r;
    };
    expect(run({ game: 1, rubyPlaysTurnMax: 5 })).toEqual({ progress: { 'a.max': 5, 'a.sum': 1 }, completed: [], xp: 0 });
    expect(run({ game: 1, rubyPlaysTurnMax: 3 })).toEqual({ progress: { 'a.sum': 2 }, completed: [], xp: 0 });
    expect(run({ game: 1, rubyPlaysTurnMax: 9 })).toEqual({ progress: { 'a.max': 9, 'a.sum': 3 }, completed: ['a.max', 'a.sum'], xp: 20 });
    // completed: never again
    expect(run({ game: 1, rubyPlaysTurnMax: 12 })).toEqual({ progress: {}, completed: [], xp: 0 });
  });

  it('the meta family counts completions so far, this settlement included, evaluated last by target', () => {
    const defs = [d({ id: 'b.one' }), d({ id: 'b.two' }), d({ id: 'meta.2', metric: META_METRIC, target: 2 }), d({ id: 'meta.3', metric: META_METRIC, target: 3 })];
    const r = evaluateAchievements(defs, ranked(), {});
    expect(r.completed).toEqual(['b.one', 'b.two', 'meta.2', 'meta.3']);
    expect(r.xp).toBe(40);
  });

  it('a Set 2 feat does not move in a Set 1 run; a Ranked-only feat does not move in Practice', () => {
    const s2 = ACHIEVEMENT_INDEX['s2.kobold.rubies_turn_8']!;
    const win = ACHIEVEMENT_INDEX['s2.kobold.win_banner']!;
    expect(evaluateAchievements([s2], ranked({ setId: 'set1', metrics: { rubyPlaysTurnMax: 9 } }), {}).completed).toEqual([]);
    expect(evaluateAchievements([s2], ranked({ metrics: { rubyPlaysTurnMax: 9 } }), {}).completed).toEqual([s2.id]);
    expect(evaluateAchievements([win], ranked({ mode: 'practice', metrics: { finalKobolds: 5 } }), {}).completed).toEqual([]);
    expect(evaluateAchievements([win], ranked({ placement: 2, metrics: { finalKobolds: 5 } }), {}).completed).toEqual([]);
    expect(evaluateAchievements([win], ranked({ metrics: { finalKobolds: 5 } }), {}).completed).toEqual([win.id]);
  });

  it('a hidden def evaluates exactly like a visible one (the framework supports hidden: true)', () => {
    const h = d({ id: 'hidden.test', hidden: true });
    expect(evaluateAchievements([h], ranked(), {}).completed).toEqual(['hidden.test']);
  });

  it('the whole catalog: a first Ranked win as Warden at Silver 1 completes exactly the expected set', () => {
    const r = evaluateAchievements(ACHIEVEMENTS, ranked({ metrics: { game: 1, highestDivision: 4, heroesPlayed: 1, heroesWon: 1, goldSpentTurnMax: 21 } }), {});
    expect(r.completed.sort()).toEqual([
      'career.games.1', 'economy.spend_turn_20', 'ranked.first_game', 'ranked.first_top_four', 'ranked.first_win',
      'ranked.reach_bronze_2', 'ranked.reach_bronze_3', 'ranked.reach_bronze_4', 'ranked.reach_silver_1', 'hero.warden.victory',
      'career.achievements.10', // the meta family, evaluated last: Silver 1 is now the 4th Reach step, so this is the 10th completion
    ].sort());
    expect(r.xp).toBe(25 + 50 + 25 + 50 + 100 + 25 + 25 + 50 + 75 + 100 + 50);
    expect(r.progress['hero.warden.debut']).toBe(1);
    expect(r.progress['hero.warden.mastery']).toBe(1);
  });
});

describe('the catalog payload', () => {
  it('one row per def, sorted, with the evaluation columns; the hash is stable and moves with any change', () => {
    const p = achievementCatalogPayload();
    expect(p.items).toHaveLength(ACHIEVEMENTS.length);
    expect(p.items.map((i) => i.achievementId)).toEqual([...p.items.map((i) => i.achievementId)].sort());
    // every def is live except the retired ones (the MMR ladder's demotion escapes, 2026-11-28)
    expect(p.items.filter((i) => !i.active).map((i) => i.achievementId)).toEqual(ACHIEVEMENTS.filter((a) => a.retired).map((a) => a.id).sort());
    expect(achievementCatalogHash(p)).toBe(achievementCatalogHash(achievementCatalogPayload()));
    const changed = achievementCatalogPayload(ACHIEVEMENTS.map((a) => (a.id === 'career.games.1' ? { ...a, rewards: { xp: 26, titleId: null } } : a)));
    expect(achievementCatalogHash(changed)).not.toBe(achievementCatalogHash(p));
    expect(achievementCatalogHash(p)).toMatch(/^a1-[0-9a-f]{16}$/);
  });
});

describe('the secret titles (owner 2026-11-20: "50 new SECRET titles ... tied to hidden achievements")', () => {
  const base: AchievementSettlement = { mode: 'ranked', eligibleRun: true, setId: 'set2', heroId: 'warden', placement: 3, metrics: {} };
  const one = (id: string): AchievementDef[] => [ACHIEVEMENT_INDEX[id]!];

  it('91 built (48, Avenger and Indecisive left out, plus 5 per tribe theme, plus the v2 Spell trio), each hidden, paying 250 to 800 XP and its own Secret title granted by it', () => {
    expect(SECRET_ACHIEVEMENTS).toHaveLength(91);
    expect(SECRET_TITLE_NAMES).toHaveLength(91);
    for (const a of SECRET_ACHIEVEMENTS) {
      expect(a.hidden, a.id).toBe(true);
      expect(a.rewards.xp, a.id).toBeGreaterThanOrEqual(250);
      expect(a.rewards.xp, a.id).toBeLessThanOrEqual(800);
      const t = cosmeticOf(a.rewards.titleId)!;
      expect(t, a.id).toMatchObject({ category: 'title', rarity: 'secret', acquisition: { type: 'achievement', id: a.id }, active: true, name: a.name });
      expect(RUN_METRIC_KEYS, a.id).toContain(a.metric);
      expect(a.requirement, a.id).not.toMatch(/[—–]|--|\boath\b|\bclimb/i);
    }
  });

  it('the evaluator: a one-game feat completes at its target and pays its XP; below it nothing moves for a flag', () => {
    expect(evaluateAchievements(one('secret.window_shopper'), { ...base, metrics: { refreshesTurnMax: 39 } }, {})).toEqual({ progress: { 'secret.window_shopper': 39 }, completed: [], xp: 0 });
    expect(evaluateAchievements(one('secret.window_shopper'), { ...base, metrics: { refreshesTurnMax: 40 } }, {})).toEqual({ progress: { 'secret.window_shopper': 40 }, completed: ['secret.window_shopper'], xp: 400 });
    // every def is 'max': the best game counts, games never add up
    expect(evaluateAchievements(one('secret.king_brills_jester'), { ...base, metrics: { dwarfPlays: 50 } }, { 'secret.king_brills_jester': { progress: 50, completed: false } }).completed).toEqual([]);
    // the v2 Spell trio: Yazzus Himself reads the LOWER half of Front to Back
    expect(evaluateAchievements(one('secret.yazzus_himself'), { ...base, metrics: { frontToBackMin: 500 } }, {})).toMatchObject({ completed: ['secret.yazzus_himself'], xp: 800 });
    expect(evaluateAchievements(one('secret.hocus_pocus'), { ...base, metrics: { spellBuffs: 299 } }, {}).completed).toEqual([]);
    expect(SECRET_ACHIEVEMENTS.every((a) => a.agg === 'max')).toBe(true);
  });

  it('the gates: a "win the game" feat needs 1st in Ranked; a Top 4 feat counts a standard Practice too; a run-only feat counts any eligible game', () => {
    const win = one('secret.no_rerolls');
    expect(evaluateAchievements(win, { ...base, metrics: { noRefreshGame: 1 } }, {}).completed).toEqual([]);
    expect(evaluateAchievements(win, { ...base, placement: 1, metrics: { noRefreshGame: 1 } }, {}).completed).toEqual(['secret.no_rerolls']);
    expect(evaluateAchievements(win, { ...base, mode: 'practice', placement: 1, metrics: { noRefreshGame: 1 } }, {}).completed).toEqual([]);
    const roach = one('secret.cockroach');
    expect(evaluateAchievements(roach, { ...base, mode: 'practice', placement: 4, metrics: { oneHealthRounds: 5 } }, {}).completed).toEqual(['secret.cockroach']);
    expect(evaluateAchievements(roach, { ...base, placement: 5, metrics: { oneHealthRounds: 9 } }, {}).completed).toEqual([]);
    expect(evaluateAchievements(one('secret.overkill'), { ...base, mode: 'practice', placement: null, metrics: { hitDamageMax: 1_400 } }, {}).completed).toEqual(['secret.overkill']);
    expect(evaluateAchievements(one('secret.overkill'), { ...base, eligibleRun: false, metrics: { hitDamageMax: 1_400 } }, {}).completed).toEqual([]);
  });

  it('each secret feat is stricter than, or different from, the visible achievement on the same metric', () => {
    for (const a of SECRET_ACHIEVEMENTS) {
      for (const v of ACHIEVEMENTS.filter((x) => !x.hidden && x.metric === a.metric && x.agg === a.agg)) {
        const same = v.target === a.target && v.mode === a.mode && v.placementMax === a.placementMax && v.setId === a.setId;
        expect(same, `${a.id} duplicates ${v.id}`).toBe(false);
      }
    }
  });

  it('the catalog payload carries the hidden flag and the title for the database', () => {
    const row = achievementCatalogPayload().items.find((i) => i.achievementId === 'secret.starstruck')!;
    expect(row).toMatchObject({ hidden: true, titleId: 'title_secret_starstruck', metric: 'starformAttackMax', target: 150, xp: 450, category: 'secret', active: true });
  });
});

describe('tribes and mechanics (owner 2026-11-20: "come up with another 100 achievements to add as well across tribes and mechanics")', () => {
  const M = ACHIEVEMENTS_TRIBES_MECHANICS;
  const base: AchievementSettlement = { mode: 'ranked', eligibleRun: true, setId: 'set2', heroId: 'warden', placement: 3, metrics: {} };

  it('100 visible defs, XP only (100 to 600), 50 per side: the Tribes category holds 6 or 7 per tribe, no Mech', () => {
    expect(M).toHaveLength(100);
    expect(M.filter((a) => a.category === 'tribes')).toHaveLength(50);
    const groups = M.filter((a) => a.category === 'tribes').reduce<Record<string, number>>((m, a) => ({ ...m, [a.group!]: (m[a.group!] ?? 0) + 1 }), {});
    expect(groups).toEqual({ dwarf: 6, demon: 6, spirit: 6, dragon: 6, beast: 6, undead: 7, kobold: 7, celestial: 6 });
    expect(Object.keys(groups)).toEqual([...TRIBE_GROUPS]);
    expect(M.reduce((s, a) => s + a.rewards.xp, 0)).toBe(33_000);
    for (const a of M) {
      expect(a.hidden, a.id).toBe(false);
      expect(a.rewards, a.id).toEqual({ xp: a.rewards.xp, titleId: null });
      expect(a.rewards.xp, a.id).toBeGreaterThanOrEqual(100);
      expect(a.rewards.xp, a.id).toBeLessThanOrEqual(600);
      expect(a.setId, a.id).toBeNull();
      expect(ACHIEVEMENTS, a.id).toContain(a);
      expect(a.requirement, a.id).not.toMatch(/\boath\b|\bclimb/i);
      expect(a.name, a.id).not.toMatch(/\b(bronze|silver|gold|golden|platinum|diamond|ascendant|champion)\b/i);
    }
    // a lifetime family shows its bar; a one-game feat does not
    expect(ACHIEVEMENT_INDEX['tribe.dwarf.plays_1000']!.showProgress).toBe(true);
    expect(ACHIEVEMENT_INDEX['tribe.dwarf.attack_500']!.showProgress).toBe(false);
  });

  it('no def in the whole catalog repeats the predicate of another (metric, aggregation, target, mode, placement, set, hero)', () => {
    const key = (a: AchievementDef): string => [a.metric, a.agg, a.target, a.mode, a.placementMax, a.setId, a.heroId].join('|');
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const a of ACHIEVEMENTS) {
      const k = key(a);
      if (seen.has(k) && (M.includes(a) || M.some((x) => x.id === seen.get(k)))) dupes.push(`${a.id} = ${seen.get(k)}`);
      seen.set(k, a.id);
    }
    expect(dupes).toEqual([]);
  });

  it('names never reuse a cosmetic name (titles included)', () => {
    const cosmetics = new Set(COSMETICS.map((c) => c.name.toLowerCase()));
    expect(M.filter((a) => cosmetics.has(a.name.toLowerCase())).map((a) => a.name)).toEqual([]);
  });

  it('the evaluator: a lifetime def adds up across games, a one-game def keeps the best, the Ranked banner needs 1st', () => {
    const plays = [ACHIEVEMENT_INDEX['tribe.demon.plays_1000']!];
    const r1 = evaluateAchievements(plays, { ...base, metrics: { demonPlays: 600 } }, {});
    expect(r1).toEqual({ progress: { 'tribe.demon.plays_1000': 600 }, completed: [], xp: 0 });
    expect(evaluateAchievements(plays, { ...base, metrics: { demonPlays: 400 } }, { 'tribe.demon.plays_1000': { progress: 600, completed: false } }))
      .toEqual({ progress: { 'tribe.demon.plays_1000': 1_000 }, completed: ['tribe.demon.plays_1000'], xp: 300 });
    const pummel = [ACHIEVEMENT_INDEX['mechanic.pummel_5']!];
    expect(evaluateAchievements(pummel, { ...base, metrics: { pummelsCombatMax: 4 } }, { 'mechanic.pummel_5': { progress: 4, completed: false } }).completed).toEqual([]);
    expect(evaluateAchievements(pummel, { ...base, mode: 'practice', metrics: { pummelsCombatMax: 5 } }, {}).completed).toEqual(['mechanic.pummel_5']);
    const banner = [ACHIEVEMENT_INDEX['tribe.undead.win_banner']!];
    expect(evaluateAchievements(banner, { ...base, metrics: { finalUndead: 5 } }, {}).completed).toEqual([]);
    expect(evaluateAchievements(banner, { ...base, placement: 1, metrics: { finalUndead: 5 } }, {}).completed).toEqual(['tribe.undead.win_banner']);
    // the final-2 ladder is server-known (the settled placement), Ranked only
    const two = ACHIEVEMENT_INDEX['career.final_two.10']!;
    expect([two.trust, two.mode, two.placementMax, two.metric]).toEqual(['S', 'ranked', 2, 'game']);
  });
});
