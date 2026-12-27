import type { CardDef } from '@game/core';

/**
 * NEXUS'S SHARDS AND AWAKENINGS (owner 2026-12-26). A Shard is a plain spell that goes straight into the Core when bought:
 * never a Shop spell, never in hand, never copied or repeated. `token` keeps it out of every pool; Nexus's own Shop roll
 * (`sim/nexusOffer.ts`) is the only thing that offers one. `{P}` in a line is the live Pulse, `{2P}` twice it.
 */
export interface CoreShard { id: string; name: string; tier: number; cost: number; /** what the bought card says */ text: string; /** its line on the Core; `{n}` = how many it holds */ line: string }
const shard = (id: string, name: string, tier: number, text: string, line: string): CoreShard =>
  ({ id: `shard_${id}`, name: `${name} Shard`, tier, cost: tier <= 2 ? 1 : tier <= 4 ? 2 : 3, text, line });
export const CORE_SHARDS: readonly CoreShard[] = [
  shard('stone', 'Stone', 1, 'Give the Core **+2/+6** and **Taunt**.', '**Taunt**'),
  shard('pulse', 'Pulse', 1, 'Increase the Core\'s numbers by **2** (now **{P}**).', ''),
  shard('coin', 'Coin', 2, 'Give the Core "**Start of Turn:** gain **1 Gold**".', '**Start of Turn:** gain **{n} Gold**.'),
  shard('ember', 'Ember', 2, 'Give the Core "**Echo:** give your minions **+{P}/+{P}**".', '**Echo:** give your minions **+{nP}/+{nP}**.'),
  shard('battle', 'Battle', 3, 'Give the Core **+4** Attack and "**Rally:** give adjacent minions **+{P}/+{P}**".', '**Rally:** give adjacent minions **+{nP}/+{nP}**.'),
  shard('ward', 'Ward', 3, 'Give the Core **+4/+4** and **Ward**.', '**Ward**'),
  shard('inferno', 'Inferno', 4, 'Give the Core "**Echo:** give your minions **+{2P}/+{2P}**".', '**Echo:** give your minions **+{2nP}/+{2nP}**.'),
  shard('soul', 'Soul', 5, 'Give the Core **Rise**.', '**Rise**'),
  shard('surge', 'Surge', 5, 'Double the Core\'s numbers (now **{P}**).', ''),
  shard('giant', 'Giant', 6, 'Give the Core "**Start of Combat:** give adjacent minions this minion\'s stats".', '**Start of Combat:** give adjacent minions this minion\'s stats.'),
];
export const CORE_SHARD_INDEX: Readonly<Record<string, CoreShard>> = Object.fromEntries(CORE_SHARDS.map((s) => [s.id, s]));

/** What the Shard's own card says at this Pulse. */
export const shardCardText = (id: string, pulse: number): string => (CORE_SHARD_INDEX[id]?.text ?? '').replace(/\{P\}/g, String(pulse)).replace(/\{2P\}/g, String(2 * pulse));
export const CORE_SHARD_CARDS: readonly CardDef[] = CORE_SHARDS.map((s) => ({
  id: s.id, name: s.name, tribe: 'neutral', tier: s.tier as CardDef['tier'], attack: 0, health: 1, keywords: [], effects: [], token: true, spell: true, cost: s.cost, text: shardCardText(s.id, 1),
}));

/** Shards before the Core awakens (my pick, owner has not set it), and the chance each Shop holds one. */
export const CORE_AWAKEN_AT = 6;
export const SHARD_CHANCE_PCT = 25;
/** A Shop always holds a Shard after this many in a row without one. */
export const SHARD_MISSES_MAX = 3;

/** THE AWAKENINGS: choose 1 of 3. (Thorned was cut, owner 2026-12-27.) `name` is also the Core's new name. */
export interface CoreAwakening { id: string; name: string; text: string }
export const CORE_AWAKENINGS: readonly CoreAwakening[] = [
  { id: 'tampered', name: 'Tampered Core', text: 'When you play a minion to the left, give your minions **+{P}/+{P}**. To the right: get **2 Rubies**.' },
  { id: 'mirror', name: 'Mirror Core', text: 'When a minion next to the Core gains stats in the Shop, the one on the other side gains them too.' },
  { id: 'twin', name: 'Twin Core', text: 'Each **Shard** you buy is added twice.' },
  { id: 'resonant', name: 'Resonant Core', text: 'The minions next to the Core trigger their **Echoes** and **Rallies** an extra time.' },
  { id: 'hungry', name: 'Hungry Core', text: 'When you sell **3** minions, the Core **Consumes** a random minion in the Shop.' },
  { id: 'frothing', name: 'Frothing Core', text: 'Every **10 Gold** you spend, get a random **Dwarven Ale**. When you cast one, give your minions **+{P}/+{P}**.' },
  { id: 'grave', name: 'Grave Core', text: 'When a minion next to the Core dies, the minion on the other side gains its stats.' },
  { id: 'spellbound', name: 'Spellbound Core', text: 'After each of your first **2** Shop spells each turn, give your minions **+{P}/+{P}**.' },
];
export const CORE_AWAKENING_INDEX: Readonly<Record<string, CoreAwakening>> = Object.fromEntries(CORE_AWAKENINGS.map((a) => [a.id, a]));
