/**
 * A FOE ENTERS ONCE (R-COMBAT-ENTER-ONCE-01, hand-summon round 5 2026-11-30). The opening arrival bounce
 * (`enemyarrive`) is a rule on every foe unit that is not dying, summoned or tagging in. A foe summoned mid-fight
 * carries `.summoned` only for its own beat, so when that class dropped the rule matched it afresh and the arrival
 * replayed over the summon: the token sank to nothing, jumped 64 px up and bounced back in (an enemy Griff looked
 * summoned twice). The arrival belongs to the opening only, so every rule that plays it must be off once the fight
 * is on (`.fighting`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the foe arrival plays only before the fight', () => {
  it('every rule that runs `enemyarrive` is scoped off once `.fighting`', () => {
    const rules = [...css.matchAll(/([^{}]+)\{[^}]*animation:\s*enemyarrive\b[^}]*\}/g)].map((m) => m[1]!.trim());
    expect(rules.length).toBeGreaterThan(0);
    for (const sel of rules) for (const part of sel.split(',')) expect(part, part).toMatch(/:not\(\.fighting\)/);
  });
});
