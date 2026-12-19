// LOCAL ONLY: a made-up /api/cosmetics answer for `vite` / `vite preview` (vite.config.ts), so the Cosmetics part can be
// worked on with no database. Deterministic (its own seeded rng); real cosmetic ids + categories when the synced game
// names are there, so the page shows real names.
import { fixtureOverview } from './fixture';
import type { CosmeticItem, CosmeticsData } from './types';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FALLBACK: Array<{ id: string; category: string }> = Array.from({ length: 60 }, (_, i) => ({
  id: `sample_${['hero_skin', 'minion_skin', 'card_plate', 'hero_attack', 'portrait_frame', 'emote', 'title'][i % 7]}_${i}`,
  category: ['hero_skin', 'minion_skin', 'card_plate', 'hero_attack', 'portrait_frame', 'emote', 'title'][i % 7]!,
}));
const RARITIES = ['common', 'common', 'common', 'rare', 'rare', 'epic', 'legendary'];

export function fixtureCosmetics(p: { from?: string | null; to?: string | null } = {}, now = new Date(), catalog?: Array<{ id: string; category: string }>): CosmeticsData {
  const o = fixtureOverview(p, now);
  const r = rng(71);
  const cat = catalog && catalog.length ? catalog : FALLBACK;
  const series = o.series.map((s) => { const opened = Math.round(r() * 40); return { t: s.t, opened, bought: Math.round(opened * (0.6 + r() * 0.3)) }; });
  const opened = series.reduce((a, s) => a + s.opened, 0);
  const bought = series.reduce((a, s) => a + s.bought, 0);
  const looks: Array<[string, string]> = [['rarity', 'rarity-common'], ['rarity', 'rarity-rare'], ['rarity', 'rarity-epic'], ['rarity', 'rarity-legendary'], ['category', 'category-minion_skin'], ['category', 'category-card_plate'], ['themed', 'themed-watercolor']];
  const share = looks.map(() => r());
  const total = share.reduce((a, x) => a + x, 0);
  const byLook = looks.map(([kind, id], i) => {
    const op = Math.round((opened * share[i]!) / total);
    const bo = Math.round((bought * share[i]!) / total);
    return { kind, id, opened: op, bought: bo, spent: bo * (100 + Math.round(r() * 300)) };
  }).sort((a, b) => b.opened - a.opened);
  const cards = opened * 5;
  const byRarity = [['common', 0.48], ['rare', 0.35], ['epic', 0.1], ['legendary', 0.05], ['ancient', 0.02]].map(([rarity, f]) => {
    const n = Math.round(cards * (f as number));
    return { rarity: rarity as string, cards: n, duplicates: Math.round(n * (0.2 + r() * 0.6)) };
  });
  const players = 40;
  const items: CosmeticItem[] = cat.map((c, i) => {
    const owners = r() < 0.25 ? 0 : Math.round(players * r() * r());
    return { id: c.id, category: c.category, rarity: RARITIES[i % RARITIES.length]!, owners, equipped: Math.round(owners * r() * 0.6) };
  }).sort((a, b) => b.owners - a.owners || b.equipped - a.equipped || a.id.localeCompare(b.id));
  return {
    bucket: o.bucket,
    packs: {
      opened, openers: Math.min(players, Math.round(opened / 6) + 1), made: bought + Math.round(opened * 0.15), bought,
      spent: byLook.reduce((a, l) => a + l.spent, 0), sealedNow: 23, cards, duplicates: byRarity.reduce((a, x) => a + x.duplicates, 0),
      series, byLook,
      bySource: [{ source: 'shop', made: bought }, { source: 'level', made: Math.round(opened * 0.06) }, { source: 'reward', made: Math.round(opened * 0.05) }, { source: 'free', made: Math.round(opened * 0.03) }, { source: 'welcome', made: 9 }],
      byRarity,
    },
    players: { owners: players, equippers: 31 },
    items,
  };
}
