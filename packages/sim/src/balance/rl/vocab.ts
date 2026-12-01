/**
 * RL ENV (Phase 0) — the STABLE VOCABULARY: every id the observation names (cards, heroes, runes, quests, Equipment,
 * Ancients, tribes, keywords) mapped to a fixed integer, committed in `vocab.json`.
 *
 * The contract a trained policy relies on: an index NEVER moves. New content (a new set, a new rune) only APPENDS rows
 * at the end of its list, so a checkpoint's embedding table stays valid and only grows (the plan's "a new set only adds
 * rows — the bot transfers"). Removing an id from the game leaves its row in place (it simply stops appearing).
 *
 * Index 0 is PAD (an empty slot), index 1 is UNK (an id the committed vocabulary does not know yet — the build is ahead
 * of `vocab.json`). `npm run rl:vocab` regenerates the file by appending; `vocab.test.ts` fails when the committed file
 * is stale (an UNK would reach a trainer) or when an existing row moved.
 */
import { CARD_INDEX, EQUIPMENT_INDEX, QUEST_INDEX, RUNE_INDEX } from '@game/content';
import { TRIBES } from '@game/core';
import { ANCIENT_IDS } from '../../ancients';
import { HERO_INDEX } from '../../heroes';
import committed from './vocab.json';

export const PAD = 0;
export const UNK = 1;
/** Rows reserved before the first id (PAD, UNK). */
export const RESERVED = 2;

export type VocabKind = 'cards' | 'heroes' | 'runes' | 'quests' | 'equipment' | 'ancients' | 'tribes' | 'keywords';
export const VOCAB_KINDS: readonly VocabKind[] = ['cards', 'heroes', 'runes', 'quests', 'equipment', 'ancients', 'tribes', 'keywords'];

export interface VocabFile {
  /** Bumped only if the FILE FORMAT changes — never for appended rows. */
  version: 1;
  lists: Record<VocabKind, string[]>;
}

/** Every keyword code the engine knows (core `Keyword`). Append-only, like the rest. */
export const KEYWORD_CODES: readonly string[] = ['T', 'DS', 'V', 'W', 'R', 'C', 'M', 'SC', 'CN', 'FD', 'IMM', 'ST', 'RL', 'SL', 'CR', 'EG', 'RB', 'RW', 'RC'];

/** The ids the CURRENT build knows, per kind (sorted, so a regeneration appends in a deterministic order). */
export function liveIds(): Record<VocabKind, string[]> {
  return {
    cards: Object.keys(CARD_INDEX).sort(),
    heroes: Object.keys(HERO_INDEX).sort(),
    runes: Object.keys(RUNE_INDEX).sort(),
    quests: Object.keys(QUEST_INDEX).sort(),
    equipment: Object.keys(EQUIPMENT_INDEX).sort(),
    ancients: [...ANCIENT_IDS].sort(),
    tribes: [...TRIBES].sort(),
    keywords: [...KEYWORD_CODES].sort(),
  };
}

/** `base` with every live id it lacks APPENDED (existing rows untouched). Pure — the CLI writes the result. */
export function extendVocab(base: VocabFile, live: Record<VocabKind, string[]> = liveIds()): VocabFile {
  const lists = {} as Record<VocabKind, string[]>;
  for (const k of VOCAB_KINDS) {
    const have = [...(base.lists[k] ?? [])];
    const seen = new Set(have);
    for (const id of live[k]) if (!seen.has(id)) { have.push(id); seen.add(id); }
    lists[k] = have;
  }
  return { version: 1, lists };
}

export const VOCAB: VocabFile = committed as VocabFile;

const INDEX: Record<VocabKind, Map<string, number>> = Object.fromEntries(
  VOCAB_KINDS.map((k) => [k, new Map((VOCAB.lists[k] ?? []).map((id, i) => [id, i + RESERVED]))]),
) as Record<VocabKind, Map<string, number>>;

/** The stable row of `id` in `kind` (PAD for an absent id, UNK for one the committed vocabulary lacks). */
export function vocabIndex(kind: VocabKind, id: string | undefined | null): number {
  if (id === undefined || id === null || id === '') return PAD;
  return INDEX[kind].get(id) ?? UNK;
}

/** Rows a trainer must allocate for `kind` (reserved rows included). Grows when content is added; never shrinks. */
export function vocabSize(kind: VocabKind): number {
  return (VOCAB.lists[kind]?.length ?? 0) + RESERVED;
}
