import { CARD_INDEX, type EquipmentDefinition } from '@game/content';
import type { RunState } from '@game/sim';

/**
 * WHICH SPELL WILL IT CAST? (Suulomade's ask 2026-12-22, passed on by the owner; R-TEXT-NEXT-SPELL-01.) Every rune,
 * Equipment and minion that casts or copies a spell you ALREADY cast shows that spell before it pays: runes and Equipment
 * as a picture-and-name line in their tip, minions as the spell's own card beside their hover popup.
 *
 * Each source reads the SAME run field its effect reads, so the preview can never name another spell.
 */

/** The spell ids a minion on your side would cast or copy right now, for its hover popup. Empty = nothing remembered. */
export function nextSpellIdsForCard(
  run: Pick<RunState, 'lastSpellCastId' | 'lastSpellThisTurnId' | 'firstSpellThisTurnId' | 'rememberedSpellIds'>,
  cardId: string,
  boardFirstSpellId?: string,
): string[] {
  const def = CARD_INDEX[cardId];
  if (!def) return [];
  const ids = new Set<string | undefined>();
  if (cardId === 'd2_recaller' && run.lastSpellThisTurnId !== 'sp_tuneup') ids.add(run.lastSpellThisTurnId); // Equip Recollection never copies Tune-Up
  for (const e of def.effects ?? []) {
    const which = (e.params as { which?: string } | undefined)?.which;
    switch (e.do as string) {
      case 'spellCopyRecent': case 'deathrattleCastLastSpell': ids.add(run.lastSpellCastId); break;
      case 'endOfTurnRecastFirstSpell': ids.add(run.lastSpellThisTurnId); break;
      case 'endOfTurnCopyCastSpell': {
        const id = which === 'first' ? run.firstSpellThisTurnId : run.lastSpellThisTurnId;
        if (id !== 'seconddraft') ids.add(id); // never copied (core NO_COPY_SPELL_IDS)
        break;
      }
      case 'rallyGrantFirstSpellCopy': case 'orbitCopyFirstSpell': ids.add(run.firstSpellThisTurnId); break;
      default: break;
    }
  }
  if (cardId === 'd2_spellkeeper') ids.add(boardFirstSpellId);
  if (cardId === 'runesnout_archivist') for (const id of run.rememberedSpellIds ?? []) ids.add(id);
  return [...ids].filter((id): id is string => !!id && !!CARD_INDEX[id]);
}

/** One "Now: ..." line and the card pictured beside it (absent while nothing is remembered). */
export interface NextSpellNote { text: string; cardId?: string }

/** The line for an Equipment that copies a spell cast this turn (Recollection). Null for every other Equipment. */
export function equipmentNextSpell(
  run: Pick<RunState, 'lastSpellThisTurnId' | 'firstSpellThisTurnId'>,
  def: EquipmentDefinition,
  version: 'plain' | 'gilded',
): NextSpellNote | null {
  if (def.effectId !== 'battlecryCopyCastSpell') return null;
  const params = (def.params ?? {}) as { which?: string; except?: string };
  const id = params.which === 'first' ? run.firstSpellThisTurnId : run.lastSpellThisTurnId;
  const spell = id ? CARD_INDEX[id] : undefined;
  if (!spell) return { text: 'Now: no Shop spell cast yet this turn' };
  if (spell.id === params.except) return { text: `Now: nothing. ${spell.name} can't be copied`, cardId: spell.id };
  return { text: `Now: ${version === 'gilded' ? '2 copies' : 'a copy'} of ${spell.name}`, cardId: spell.id };
}
