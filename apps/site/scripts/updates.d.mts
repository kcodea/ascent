export interface PatchCard {
  now: { k: string; id: string; n: string; t?: string; all?: boolean; tier?: number; a?: number; h?: number; cost?: number; x: string };
  was?: { tier?: number; a?: number; h?: number; cost?: number; x?: string };
}
export interface Section {
  type: string;
  id?: string;
  nav?: string;
  tone: string;
  title: string;
  [more: string]: unknown;
}
export interface Update {
  slug: string;
  live: boolean;
  /** Shown on the cover while the update is announced but not released. */
  soon?: string;
  date: string;
  name: string;
  scene: string;
  sections: Section[];
  [more: string]: unknown;
}
export const SECTION_TYPES: string[];
export function rich(text: string): string;
export function markChanged(text: string, other: string): string;
export function chips(card: PatchCard): string[];
export function cardsOf(note: string): PatchCard[];
export function updatesFor(opts: { drafts: boolean }): Update[];
export function renderUpdate(update: Update): string;
export function renderIndex(updates: Update[]): string;
