/**
 * "YOUR SPELLS GOT STRONGER", from anything and in any phase: a minion, a rune, the hero's power, an Equipment (R-SPELL-EDGE-FIRE-01).
 * Every place that shows a spell power gain calls this one function. Where Edge Fire cannot be drawn (reduced motion, no canvas) the gain
 * still floats up over its source and the held spells still pop; above the Skip speeds nothing plays.
 */
import { fireHandBuffOnHandSpells } from '../handBuffFx';
import { floatSpellPowerNumber } from '../spellPowerFxConfig';
import { playSpellEdge, type SpellEdgeOptions, type SpellGain } from './spellEdgeFx';
import { spellBuffSourceEl } from './spellEdgeSource';

export function fireSpellBuff(gain: SpellGain, o: SpellEdgeOptions): void {
  if (playSpellEdge(gain, o) || (o.speed ?? 1) > 8) return;
  const r = (o.el ?? spellBuffSourceEl(o.by) ?? document.querySelector('[data-zone="tavern"]'))?.getBoundingClientRect();
  if (r) floatSpellPowerNumber(r.left + r.width / 2, r.top + r.height * 0.2, gain.attack, gain.health);
  fireHandBuffOnHandSpells(o.hand);
}
