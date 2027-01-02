/** WHAT THE CORE GIVES, as short values for the hero power. Pure: everything is read off the Core's own record. */
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT, CORE_AWAKENING_INDEX } from '@game/content';
import { awakeningCount } from './heroMinionText';

export interface CoreLine {
  key: string; label: string; value: string;
  /** The Shard kinds behind it, with how many of each. */ gems: { id: string; n: number }[];
  /** It keeps working, so the power's face can show it. */ live: boolean;
}
/** The Shards that give the Core itself stats: one entry. */
const SELF = ['shard_stone', 'shard_surge', 'shard_giant'] as const;
const both = (n: number): string => `+${n}/+${n}`;
export const coreTotal = (c: CoreState): number => Object.values(c.shards).reduce((a, n) => a + n, 0);

/** The awakened Core's own Shard. Giant's gives the Core stats, so it has no line of its own. */
function ownLine(c: CoreState): CoreLine | null {
  const a = c.awake[0], id = `shard_${a}`, n = c.shards[id] ?? 0, g = c.given?.[id] ?? 0;
  const line = (label: string, value: string, live = false): CoreLine => ({ key: 'own', label, value, gems: [{ id, n }], live });
  if (!a || n === 0) return null;
  switch (a) {
    case 'tampered': return line('Rubies', both(g), true);
    case 'hungry': return line('Shop minions', both(g), true);
    case 'mirror': return line('Gave neighbors', both(g));
    case 'twin': return line('Discovered', `${n} ${n === 1 ? 'Shard' : 'Shards'}`);
    case 'resonant': return line('Rise or Flurry', `${n} given`);
    case 'frothing': return line('Dwarven Ales', `${n} given`);
    case 'spellbound': return line('Shop spells', `${n} given`);
    default: return null;
  }
}
/** Every line the Core really has, in a fixed order. End of Turn is always there: the Core starts with it. */
export function coreLines(c: CoreState): CoreLine[] {
  const n = (id: string): number => c.shards[id] ?? 0, g = (id: string): number => c.given?.[id] ?? 0;
  const own = ownLine(c), self = SELF.filter((id) => n(id) > 0);
  return [
    { key: 'endTurn', label: 'End of Turn', value: c.everyMinion ? both(c.pulse) : `+${c.pulse}`, gems: [{ id: 'shard_pulse', n: n('shard_pulse') }], live: true },
    ...(n('shard_battle') ? [{ key: 'rally', label: 'Rally', value: both(g('shard_battle')), gems: [{ id: 'shard_battle', n: n('shard_battle') }], live: true }] : []),
    ...(n('shard_ember') ? [{ key: 'echo', label: 'Echo', value: both(g('shard_ember')), gems: [{ id: 'shard_ember', n: n('shard_ember') }], live: true }] : []),
    ...(own ? [own] : []),
    ...(self.length ? [{ key: 'self', label: 'The Core', value: both(self.reduce((a, id) => a + g(id), 0)), gems: self.map((id) => ({ id, n: n(id) })), live: false }] : []),
  ];
}
/** The line that matters now: End of Turn in the Shop, Rally in a fight, Echo once the Core is dead. */
export function coreNow(lines: readonly CoreLine[], fighting: boolean, dead: boolean): CoreLine {
  const at = (k: string): CoreLine | undefined => lines.find((l) => l.key === k);
  return (fighting ? (dead ? at('echo') : at('rally') ?? at('echo')) : undefined) ?? lines[0]!;
}
/** How far off the next thing is: the Awakening, or what the awakened Core counts toward. */
export function coreNext(c: CoreState): string {
  const a = c.awake[0], left = CORE_AWAKEN_AT - coreTotal(c);
  if (!a) return left > 0 ? `${left} more to awaken` : 'The Core awakens';
  const k = awakeningCount(c);
  if (!k) return CORE_AWAKENING_INDEX[a]?.name ?? '';
  const more = k.total - k.current;
  return a === 'frothing' ? `Ale in ${more} Gold` : a === 'hungry' ? `Sell ${more} to Consume` : `Buff in ${more} ${more === 1 ? 'spell' : 'spells'}`;
}
/** Where each fanned out entry sits: an angle (degrees, 0 is right) and a radius in the power's own units (128 is its width). */
export function fanSpots(lines: readonly CoreLine[]): { x: number; y: number }[] {
  const wide = lines.length > 4 || lines.some((l) => l.gems.length > 2), step = wide ? 40 : 36, r = wide ? 250 : 226;
  const from = wide ? 4 - (lines.length - 1) * step : -76 - ((lines.length - 1) * step) / 2;
  return lines.map((_, i) => { const a = ((from + i * step) * Math.PI) / 180; return { x: Math.cos(a) * r, y: Math.sin(a) * r - 25 }; });
}
