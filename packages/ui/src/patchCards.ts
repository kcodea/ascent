/**
 * WHAT A PATCH NOTE CHANGED, as data (owner 2026-12-29, R-PATCHNOTES-CARDS-01): one entry for each card, rune, Equipment or
 * hero power, with every printed value now and the values it had before. `npm run patch:cards` writes the files from the game
 * itself (`scripts/patch-cards.mjs`); they are a record of that day, so a later change never alters an old note.
 */
import type { Keyword, Tribe } from '@game/core';

export type PatchKind = 'minion' | 'spell' | 'equipment' | 'rune' | 'hero';
export interface PatchCard {
  k: PatchKind;
  id: string;
  /** Name. */
  n: string;
  t?: Tribe;
  t2?: Tribe;
  all?: boolean;
  tier?: number;
  a?: number;
  h?: number;
  cost?: number;
  kw?: Keyword[];
  /** Rules text, plain and Gilded. */
  x: string;
  g?: string;
  epic?: boolean;
  armor?: number;
  /** A hero power's name. */
  power?: string;
}
/** `was` holds only what differed (null = it had none). Absent = the card is new. */
export interface PatchCardChange { now: PatchCard; was?: { [K in keyof PatchCard]?: PatchCard[K] | null } }

const FILES = import.meta.glob<PatchCardChange[]>('./patch-notes/cards/*.json', { eager: true, import: 'default' });
const slugOf = (path: string): string => path.split('/').pop()!.replace(/\.\w+$/, '');
/** Note file name (no extension) to its cards. */
export const PATCH_CARDS: Readonly<Record<string, PatchCardChange[]>> = Object.fromEntries(Object.entries(FILES).map(([p, c]) => [slugOf(p), c]));
export const cardsOfNote = (path: string): PatchCardChange[] | undefined => PATCH_CARDS[slugOf(path)];

/** The card as it was. */
export function before({ now, was }: PatchCardChange): PatchCard | null {
  if (!was) return null;
  const old: Record<string, unknown> = { ...now };
  for (const [f, v] of Object.entries(was)) { if (v === null) delete old[f]; else old[f] = v; }
  return old as unknown as PatchCard;
}

/** Good for the player, bad for the player, or neither. */
export type Turn = 'up' | 'down' | '';
export interface ValueChange { label: string; from: string; to: string; turn: Turn }
const NUMBERS = [['tier', 'Tier', -1], ['cost', 'Cost', -1], ['a', 'Attack', 1], ['h', 'Health', 1], ['armor', 'Armor', 1]] as const;
/** Every changed value outside the rules text. A lower Tier or cost is a buff. */
export function valueChanges(c: PatchCardChange): ValueChange[] {
  const old = before(c), { now, was } = c;
  if (!old || !was) return [];
  const out: ValueChange[] = [];
  if (was.n) out.push({ label: 'Name', from: was.n, to: now.n, turn: '' });
  for (const [f, label, good] of NUMBERS) {
    const a = old[f], b = now[f];
    if (a !== b && a !== undefined && b !== undefined) out.push({ label, from: String(a), to: String(b), turn: (b - a) * good > 0 ? 'up' : 'down' });
  }
  if ('t' in was || 't2' in was || 'all' in was) out.push({ label: 'Type', from: typeName(old), to: typeName(now), turn: '' });
  if ('epic' in was) out.push({ label: 'Rune', from: old.epic ? 'Epic' : 'Basic', to: now.epic ? 'Epic' : 'Basic', turn: '' });
  return out;
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const typeName = (c: PatchCard): string => (c.all ? 'All' : [c.t, c.t2].filter((t): t is Tribe => !!t).map(cap).join(' / '));

/** The one text the note is about: the plain text, or the Gilded one when only that changed. Null when neither did. */
export function textChange(c: PatchCardChange): { from: string; to: string; gilded: boolean } | null {
  const old = before(c);
  if (!old) return null;
  if (old.x !== c.now.x) return { from: old.x, to: c.now.x, gilded: false };
  // no Gilded text of its own yet: the Gilded card read as the plain one (a stat number in it was doubled, so not then)
  const g = old.g ?? (/\+\d/.test(old.x) ? undefined : old.x);
  if (g !== undefined && c.now.g !== undefined && g !== c.now.g) return { from: g, to: c.now.g, gilded: true };
  return null;
}

/** The Game tab's filter. */
export type PatchFilter = 'all' | 'units' | 'spells' | 'runes' | 'heroes' | 'ancients';
export const PATCH_FILTERS: readonly (readonly [PatchFilter, string])[] = [['all', 'All'], ['units', 'Units'], ['spells', 'Spells'], ['runes', 'Runes'], ['heroes', 'Heroes'], ['ancients', 'Ancients']];
const FILTER_OF: Record<PatchKind, PatchFilter> = { minion: 'units', equipment: 'units', spell: 'spells', rune: 'runes', hero: 'heroes' };
export const filterOf = (c: PatchCardChange): PatchFilter => FILTER_OF[c.now.k];
/** A note with no card data (everything before 2026-12-23) goes by the words of its headline. */
const SAYS: readonly (readonly [PatchFilter, RegExp])[] = [
  ['ancients', /\bAncients?\b/], ['heroes', /\bhero(es)?\b/i], ['runes', /\brunes?\b|\bRuneforge\b/i], ['spells', /\bspells?\b|\bRub(y|ies)\b/i], ['units', /\bminions?\b|\bEquipment\b|\bGilded\b|\d+\/\d+/],
];
export function inFilter(f: PatchFilter, change: { text: string; cards?: readonly PatchCardChange[] }): boolean {
  if (f === 'all') return true;
  return change.cards?.length ? change.cards.some((c) => filterOf(c) === f) : SAYS.some(([k, re]) => k === f && re.test(change.text));
}
export const cardsIn = (f: PatchFilter, cards: readonly PatchCardChange[]): readonly PatchCardChange[] => (f === 'all' ? cards : cards.filter((c) => filterOf(c) === f));

/** The details the card rows do not already say: a bullet that opens with a changed card's name is that card's row. */
export function detailsLeft(change: { details?: readonly string[]; cards?: readonly PatchCardChange[] }): string[] {
  const names = (change.cards ?? []).flatMap((c) => [c.now.n, ...(c.was?.n ? [c.was.n] : [])]);
  return (change.details ?? []).filter((d) => !names.some((n) => d.startsWith(n)));
}
