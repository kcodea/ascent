/** One version of the game's cards as plain data, for `patch-cards.mjs`: tsx patch-cards-dump.mts <checkout> <out.json> */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [dir, out] = process.argv.slice(2) as [string, string];
const load = (p: string): Promise<any> => import(pathToFileURL(join(dir, p)).href);
const C = await load('packages/content/src/index.ts'), H = await load('packages/sim/src/heroes.ts');
const live = new Set<string>();
for (const id of Object.keys(C.SETS)) if (C.SETS[id].enabled) { const p = C.poolFor(id); for (const c of [...p.buyable, ...p.spells]) live.add(c.id); }
const tokens = new Set<string>();
for (const id of live) for (const t of C.referencedCardIds(C.CARD_INDEX[id])) tokens.add(t);
const list: unknown[] = [];
for (const c of Object.values(C.CARD_INDEX) as any[]) {
  list.push({ k: c.spell ? 'spell' : 'minion', id: c.id, n: c.name, t: c.tribe ?? 'neutral', t2: c.tribe2, all: c.universalTribe || undefined, tier: c.tier,
    ...(c.spell ? { cost: c.cost ?? 0 } : { a: c.attack, h: c.health, kw: c.keywords ?? [] }), x: c.text ?? '', g: c.goldenText, live: live.has(c.id) || tokens.has(c.id) });
}
for (const e of Object.values(C.EQUIPMENT_INDEX) as any[]) list.push({ k: 'equipment', id: e.id, n: e.name, cost: e.baseCost, x: e.text ?? '', g: e.goldenText, live: true });
for (const [epic, runes] of [[false, C.RUNES], [true, C.EPIC_RUNES]] as const) for (const r of runes as any[]) list.push({ k: 'rune', id: r.id, n: r.name, epic, cost: r.cost, x: r.text ?? '', live: true });
for (const h of H.HEROES) list.push({ k: 'hero', id: h.id, n: h.name, armor: h.armor, power: h.power.name, cost: h.power.cost ?? 0, x: h.power.text ?? '', live: !H.isArchivedHero(h.id) });
writeFileSync(out, JSON.stringify(list));
process.exit(0);
