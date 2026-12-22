import { artFor } from './art';
import type { NextSpellNote } from './nextSpell';

/** The "Now: a copy of Growth" line with the spell's picture, inside a rune or Equipment tip (R-TEXT-NEXT-SPELL-01). */
export function NextSpellLine({ note }: { note: NextSpellNote }): JSX.Element {
  const art = note.cardId ? artFor(note.cardId) : undefined;
  return (
    <span className="nextspell">
      {art ? <img className="nextspell-art" src={art} alt="" draggable={false} decoding="async" /> : null}
      <span className="questbadge-tip-live nextspell-txt">{note.text}</span>
    </span>
  );
}
