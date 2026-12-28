// Copies the game's real art and names into the dashboard at BUILD time (like apps/site's sync-art): the page itself
// never imports game code. Writes (all gitignored, regenerated on every dev / build):
//   public/game-data.json   hero names + art paths, the active set's heroes and tribes, tribe names / colours / glyphs,
//                           medal crests, mode art
//   public/art/**           hero portraits, medal crests, mode art (resized only; never re-toned), the portrait ring,
//                           the menus' backdrop (the world map), the plates' vellum grain
//   public/cursors/*.svg    the game's gauntlet cursors
// Run: `npm run sync -w apps/dash` (predev / prebuild run it).
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { ALL_CARDS, ARCHIVED_RUNES, EPIC_RUNES, RUNES, SETS, liveSets, poolFor, season1ForkBase, type SetDef } from '@game/content';
import { ANCIENTS, HEROES, RANK_MEDALS, isArchivedHero, playableHeroes } from '@game/sim';
import { ACHIEVEMENTS, COSMETICS, DIVISIONS_PER_MEDAL, TITLES, divisionName } from '@game/progression';
import { TRIBE_ICON } from '../../../packages/ui/src/gauntlet/tribeIcon';
import { ART_ALIAS } from '../../../packages/ui/src/artAlias';
import { TRIBE_LABEL } from '../../../packages/ui/src/careerData';

// Icon.tsx is compiled here with the classic JSX runtime, which needs a React global.
(globalThis as { React?: unknown }).React = React;
const { Icon } = await import('../../../packages/ui/src/Icon');

const DASH = fileURLToPath(new URL('..', import.meta.url));
const REPO = resolve(DASH, '../..');
const UI = resolve(REPO, 'packages/ui/src');
const PUB = resolve(DASH, 'public');

let written = 0;
let kept = 0;
async function put(src: string, to: string, resize?: { width: number; height?: number }): Promise<string> {
  const from = resolve(REPO, src);
  if (!existsSync(from)) throw new Error(`sync-game: missing source ${src}`);
  const out = resolve(PUB, to);
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(from).mtimeMs) { kept++; return `/${to}`; }
  mkdirSync(dirname(out), { recursive: true });
  // Resized and re-encoded only (lossless-quality WebP, alpha kept): the art is never recoloured or re-toned.
  if (resize) await sharp(from).resize({ ...resize, fit: 'cover', withoutEnlargement: true }).webp({ quality: 88, alphaQuality: 100 }).toFile(out);
  else copyFileSync(from, out);
  written++;
  return `/${to}`;
}

const heroArtFile = (id: string): string | null => {
  for (const ext of ['webp', 'png']) {
    const p = `packages/ui/src/art/heroes/${id}.${ext}`;
    if (existsSync(resolve(REPO, p))) return p;
  }
  return null;
};

// WHAT IS LIVE (2026-12-27): a season is played at several places at once, each its own set. The page reads them as ONE
// choice whose id is their ids joined ("set7,set8,set9"), and each place can still be picked alone.
const live = liveSets();
const liveId = live.map((d) => d.id).join(',');
const liveTribes = [...new Set(live.flatMap((d) => [...d.tribes]))];
const liveName = live.length > 1 || live[0]!.season ? live[0]!.name : `${live[0]!.name}: ${live[0]!.location}`;
const heroes: Record<string, { name: string; art: string | null; archived: boolean }> = {};
for (const h of HEROES) {
  const src = heroArtFile(h.id);
  heroes[h.id] = { name: h.name, art: src ? await put(src, `art/heroes/${h.id}.webp`, { width: 128, height: 128 }) : null, archived: isArchivedHero(h) };
}

// Tribe colours: the game's own `--t-<tribe>` tokens (styles.css :root), read as written.
const styles = readFileSync(resolve(UI, 'styles.css'), 'utf8');
const tribes: Record<string, { name: string; color: string | null; icon: string }> = {};
for (const [id, name] of Object.entries(TRIBE_LABEL)) {
  const color = new RegExp(`--t-${id}:\\s*(#[0-9a-fA-F]{3,8})`).exec(styles)?.[1] ?? null;
  // The tribe's glyph from the game's own Icon set (the card footer / Gauntlet emblem), as static SVG markup.
  const icon = renderToStaticMarkup(React.createElement(Icon, { name: TRIBE_ICON[id as keyof typeof TRIBE_ICON] }));
  tribes[id] = { name, color, icon };
}

const medals: Record<string, string> = {};
for (const m of RANK_MEDALS) medals[m] = await put(`packages/ui/src/art/ranks/${m.toLowerCase()}.webp`, `art/ranks/${m.toLowerCase()}.webp`, { width: 128, height: 128 });

const modes: Record<string, string> = {};
for (const m of ['lobby', 'practice', 'versus', 'gauntlet', 'learn']) modes[m] = await put(`packages/ui/src/art/modes/${m}.webp`, `art/modes/${m}.webp`, { width: 480 });

const chrome: Record<string, string> = {
  backdrop: await put('apps/web/public/backdrops/world-soft.webp', 'art/world-soft.webp'),
  vellum: await put('packages/ui/src/partyHome/ornaments/vellum.webp', 'art/vellum.webp'),
  ring: await put('packages/ui/src/hero-select/heroportrait.png', 'art/heroportrait.webp', { width: 192 }),
  logo: await put('apps/web/public/ascenticon.png', 'art/ascent-mark.webp', { width: 96, height: 96 }),
};
// Round two (owner 2026-11-22): the page header's art (the title screen's home scene and the title crest, as Mike's site
// uses them), the section medallions, rune and Ancient art, and the names the new sections print.
Object.assign(chrome, {
  hero: await put('apps/web/public/homescreen.webp', 'art/homescreen.webp', { width: 1600 }),
  crest: await put('apps/web/public/frames/title-logo.png', 'art/title-crest.webp', { width: 240 }),
});
const medallions: Record<string, string> = {};
for (const m of ['startCombat', 'rebirth', 'mode-versus', 'mode-ranked', 'health', 'chooseOne', 'watcher', 'spend', 'mode-practice'])
  medallions[m] = await put(`apps/web/public/medallions/${m}.webp`, `art/medallions/${m}.webp`, { width: 64, height: 64 });

const runeArtFile = (id: string): string | null => {
  for (const name of [id, season1ForkBase(id)]) for (const ext of ['webp', 'png']) { // the game's own lookup (`runeArt`)
    const p = `packages/ui/src/art/runes/${name}.${ext}`;
    if (existsSync(resolve(REPO, p))) return p;
  }
  return null;
};
const runes: Record<string, { name: string; art: string | null }> = {};
for (const r of [...RUNES, ...EPIC_RUNES, ...ARCHIVED_RUNES]) {
  if (runes[r.id]) continue;
  const src = runeArtFile(r.id);
  runes[r.id] = { name: r.name, art: src ? await put(src, `art/runes/${r.id}.webp`, { width: 64, height: 64 }) : null };
}
const ancients: Record<string, { name: string; art: string | null }> = {};
for (const a of Object.values(ANCIENTS)) {
  const src = `packages/ui/src/art/ancients/${a.id}.webp`;
  ancients[a.id] = { name: a.name, art: existsSync(resolve(REPO, src)) ? await put(src, `art/ancients/${a.id}.webp`, { width: 96, height: 96 }) : null };
}
const achievements = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a.name]));
const cosmetics = Object.fromEntries(COSMETICS.map((c) => [c.id, { name: c.name, category: c.category }]));
const titles = Object.fromEntries(Object.values(TITLES).map((t) => [t.id, t.name]));
const divisions = Array.from({ length: RANK_MEDALS.length * DIVISIONS_PER_MEDAL }, (_, i) => divisionName(i));

for (const c of ['gauntlet_default.svg', 'gauntlet_open.svg']) await put(`apps/web/public/cursors/${c}`, `cursors/${c}`);

// Each fun stat's token (apps/dash/src/fun.ts names the keys): the game's own gold menu icons, medallions and spell art.
const FUN_ART: Record<string, string> = {
  ale: 'packages/ui/src/art/spells/wo_champion.webp', ruby: 'packages/ui/src/art/spells/ruby.webp', consume: 'packages/ui/src/art/spells/consume.webp',
  gild: 'packages/ui/src/art/spells/goldentouch.webp', refresh: 'packages/ui/src/art/spells/refreshtexts.webp', discover: 'packages/ui/src/art/spells/discoverspell.webp',
  shout: 'apps/web/public/medallions/shout.webp', spell: 'apps/web/public/medallions/spell.webp', sell: 'apps/web/public/medallions/sell.webp',
  pummel: 'apps/web/public/medallions/pummel.webp', echo: 'apps/web/public/medallions/echo.webp', rally: 'apps/web/public/medallions/rally.webp',
  power: 'apps/web/public/medallions/power.webp', epic: 'apps/web/public/medallions/epic.webp', crit: 'apps/web/public/medallions/crit.webp',
  spend: 'apps/web/public/menu/spend.webp', skull: 'apps/web/public/menu/losses.webp', sword: 'apps/web/public/menu/attacks.webp',
  demon: 'apps/web/public/menu/tribe-demon.webp', beast: 'apps/web/public/menu/tribe-beast.webp', flag: 'apps/web/public/menu/milestones.webp',
  runes: 'apps/web/public/menu/runes.webp', minions: 'apps/web/public/menu/minions.webp', podium: 'apps/web/public/menu/top4.webp',
  trophy: 'apps/web/public/menu/first.webp', clock: 'apps/web/public/menu/recent.webp', play: 'apps/web/public/menu/play.webp',
  // the nav's icons
  career: 'apps/web/public/menu/career.webp', live: 'apps/web/public/menu/live.webp', friends: 'apps/web/public/menu/friends.webp',
  mechanics: 'apps/web/public/menu/mechanics.webp', settings: 'apps/web/public/menu/settings.webp', watcher: 'apps/web/public/menu/watcher.webp',
  chart: 'apps/web/public/menu/avgplacement.webp', leaderboard: 'apps/web/public/menu/leaderboard.webp',
  collection: 'apps/web/public/menu/collection.webp', // the Cosmetics part (2026-12-06)
};
const fun: Record<string, string> = {};
for (const [k, src] of Object.entries(FUN_ART)) fun[k] = await put(src, `art/fun/${k}.webp`, { width: 256 });

const data = {
  setId: liveId,
  setName: liveName,
  activeTribes: liveTribes,
  activeHeroes: playableHeroes(liveTribes).map((h) => h.id),
  heroes,
  tribes,
  medals,
  modes,
  chrome,
  medallions,
  divisions,
  fun,
};
// The long name lists (~100 kB) only the round-two sections print: a second file, fetched the first time one opens.
// Cards for the balance view: name, tier, tribes, minion or spell, art (resized), and which sets draw them.
// The game's own lookup (`artFor`): an alias, the card's own file, then the card a Season 1 version (`s6_<id>`) was made from.
const cardArtFile = (id: string, spell: boolean): string | null => {
  const base = season1ForkBase(id);
  for (const name of [ART_ALIAS[id], id, `${id}1`, base, `${base}1`]) if (name) for (const ext of ['webp', 'png']) {
    const p = `packages/ui/src/art/${spell ? 'spells' : 'minions'}/${name}.${ext}`;
    if (existsSync(resolve(REPO, p))) return p;
  }
  return null;
};
const cards: Record<string, { name: string; tier: number; tribe: string; tribe2?: string; spell: boolean; art: string | null }> = {};
for (const c of ALL_CARDS) {
  if (c.token || cards[c.id]) continue;
  const spell = !!c.spell;
  const src = cardArtFile(c.id, spell);
  cards[c.id] = { name: c.name, tier: c.tier, tribe: c.tribe, ...(c.tribe2 ? { tribe2: c.tribe2 } : {}), spell, art: src ? await put(src, `art/cards/${c.id}.webp`, { width: 64, height: 64 }) : null };
}
// Round three (2026-11-28): every minion, tokens too (a final board can hold one), with its art at share-card size, for
// the fun stats' biggest-minion cards. Art as drawn, resized only.
const minions: Record<string, { name: string; art: string | null }> = {};
for (const c of ALL_CARDS) {
  if (c.spell || minions[c.id]) continue;
  const src = cardArtFile(c.id, false);
  minions[c.id] = { name: c.name, art: src ? await put(src, `art/minions/${c.id}.webp`, { width: 256, height: 256 }) : null };
}
const setCards: Record<string, string[]> = {};
for (const id of Object.keys(SETS)) { const p = poolFor(id as keyof typeof SETS); setCards[id] = [...p.buyable, ...p.spells].map((c) => c.id); }
// The Balance tab's Set list, newest first: the live season as one, its places, then the older sets. A season's whole
// card list (`set6`) is a dev table nobody plays, so it is left out.
const played = Object.values(SETS).filter((d) => d.location !== d.name) as SetDef[];
const placeName = (d: SetDef): string => (d.season === 0 ? `Season 0: ${d.location}` : `${d.name}: ${d.location}`);
const sets = Object.fromEntries([
  ...(live.length > 1 ? [[liveId, { name: liveName, enabled: true }]] : []),
  ...live.map((d) => [d.id, { name: placeName(d), enabled: true }]),
  ...played.filter((d) => !d.enabled).reverse().map((d) => [d.id, { name: placeName(d), enabled: false }]),
]) as Record<string, { name: string; enabled: boolean }>;
if (live.length > 1) setCards[liveId] = [...new Set(live.flatMap((d) => setCards[d.id]!))];

// The Balance tab lists every playable hero / tribe even with no game in the range (owner 2026-11-30: "i cant see all
// heroes"): each set's playable heroes and tribes, and for "All sets" every hero a lobby can deal (any tribes).
const setHeroes: Record<string, string[]> = {};
const setTribes: Record<string, string[]> = {};
for (const [id, d] of Object.entries(SETS)) { setTribes[id] = [...d.tribes]; setHeroes[id] = playableHeroes(d.tribes).map((h) => h.id); }
if (live.length > 1) { setTribes[liveId] = liveTribes; setHeroes[liveId] = data.activeHeroes; }
const allHeroes = playableHeroes().map((h) => h.id);

const names = { runes, ancients, achievements, cosmetics, titles, cards, setCards, sets, minions, setHeroes, setTribes, allHeroes };
mkdirSync(PUB, { recursive: true });
writeFileSync(resolve(PUB, 'game-data.json'), `${JSON.stringify(data)}\n`);
writeFileSync(resolve(PUB, 'game-names.json'), `${JSON.stringify(names)}\n`);
// Per-tribe colour classes (the page's CSP forbids inline style attributes, so the colours travel as a stylesheet).
const css = Object.entries(tribes).filter(([, t]) => t.color).map(([id, t]) => `.tr-${id} { --tc: ${t.color}; }`).join('\n');
writeFileSync(resolve(PUB, 'game.css'), `/* generated by scripts/sync-game.mts: the game's --t-<tribe> colours */\n${css}\n`);
const bare = [...new Set(live.flatMap((d) => setCards[d.id]!))].filter((id) => cards[id] && !cards[id]!.art);
if (bare.length > 0) console.warn(`sync-game: ${bare.length} live cards have no picture: ${bare.join(', ')}`);
console.log(`sync-game: live ${liveName} (${liveId}), ${Object.keys(heroes).length} heroes, ${Object.keys(tribes).length} tribes; art ${written} written, ${kept} up to date`);
