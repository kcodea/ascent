/**
 * THE EQUIPMENT TIP (R-TEXT-EQUIP-TIP-01, owner 2026-12-30: "text here is biffed, maybe others are too?"). The hero
 * power tip's frame: the name in the title band with "Gilded" on its right, what it does, then the footer strip with the
 * charges on the left and "Not enough Gold" on the right. The name is printed once, and nothing is joined on with a dot.
 */
import type { JSX } from 'react';
import { mdBold } from './Card';
import { NextSpellLine } from './NextSpellLine';
import type { NextSpellNote } from './nextSpell';
import { PowerTipFoot } from './PowerTipFoot';

/** The charges in words. `shared` = how many of them come from the pool every Equipment draws on. */
export function chargeWords(uses: number, shared: number): string {
  if (uses <= 0) return 'No charges left';
  return `${uses} charge${uses === 1 ? '' : 's'} left${shared > 0 ? ` (${shared} shared)` : ''}`;
}

export function EquipTip({ name, gilded, rule, next, uses, shared, amplified, tooDear }: {
  name: string; gilded: boolean; rule: string; next: NextSpellNote | null;
  uses: number; shared: number; amplified: boolean;
  /** It costs more Gold than you have. Said only while a charge is left: with none, Gold would not help. */
  tooDear: boolean;
}): JSX.Element {
  return (
    <div className="herotip" role="tooltip">
      <div className="herotip-head"><b>{name}</b>{gilded && <span className="hptip-kind">Gilded</span>}</div>
      <span className="herotip-rule" dangerouslySetInnerHTML={{ __html: mdBold(rule) }} />
      {next && <NextSpellLine note={next} />}
      {amplified && <span className="herotip-rule" dangerouslySetInnerHTML={{ __html: mdBold('**Amplified:** your next use triggers twice.') }} />}
      {/* NO glossary pills here (owner 2026-09-22): the Equipment tooltip is a rule plus its charges, and a stacked
          definition box under it made a small hover into a wall of text. The same definitions are one hover away on any
          card that carries the keyword. */}
      <PowerTipFoot kind={chargeWords(uses, shared)} state={tooDear && uses > 0 ? 'Not enough Gold' : null} />
    </div>
  );
}
