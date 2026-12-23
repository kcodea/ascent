import { forkBaseId, type CardDef } from '@game/core';

/** A cast that should play the `ruby-target` aim effect instead of `spell-target`: a Ruby token (`ruby:true`)
 *  or an explicitly ruby-themed TARGETABLE spell. Kept as an explicit id set rather than an effect scan on
 *  purpose (owner 2026-09-14: include `rubytransfer`, exclude `veinstorm`, which is also ruby-themed) — the
 *  membership is a deliberate design call, so a new ruby spell is opted in here by hand (a Season 1 fork counts as its base,
 *  R-S6-FORK-BASE-01). Targetability is
 *  implicit: only a targetable cast draws an aim line, so untargeted ruby spells and ruby minions never reach
 *  this. */
const RUBY_AIM_SPELL_IDS: ReadonlySet<string> = new Set(['rubytransfer']);
export function playsRubyAim(def: CardDef | undefined): boolean {
  if (!def) return false;
  return def.ruby === true || RUBY_AIM_SPELL_IDS.has(forkBaseId(def.id));
}
