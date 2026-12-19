/**
 * Writes the card-set fingerprint of the tree it runs in (see `content/src/setPoolFingerprint.testkit.ts`).
 *
 *   tsx packages/tools/src/set-pool-fixture.ts <out.json> <source label>
 *
 * The committed fixture (`packages/content/src/fixtures/originMainPools.json`) is taken on a CLEAN `origin/main`
 * worktree: copy this file and the testkit there, run it, copy the JSON back. It deliberately uses only what `main`
 * exports and the plain `sets` rule for runes (absent = every set), so it states main's pools in main's own terms.
 */
import { writeFileSync } from 'node:fs';
import { ALL_CARDS, EPIC_RUNES, RUNES, SETS, poolFor, type SetId } from '@game/content';
import { fingerprintPools } from '../../content/src/setPoolFingerprint.testkit';

const [out, source = 'unknown'] = process.argv.slice(2);
if (!out) throw new Error('usage: set-pool-fixture <out.json> <source label>');

const offered = (r: { sets?: readonly string[] }, setId: string): boolean => !r.sets || r.sets.includes(setId);
const fp = fingerprintPools({
  source,
  setIds: Object.keys(SETS),
  poolIds: (id) => poolFor(id as SetId).all.map((c) => c.id),
  runeIds: (id) => ({
    basic: RUNES.filter((r) => offered(r, id)).map((r) => r.id),
    epic: EPIC_RUNES.filter((r) => offered(r, id)).map((r) => r.id),
  }),
  cards: ALL_CARDS,
});
writeFileSync(out, `${JSON.stringify(fp, null, 1)}\n`);
console.log(`wrote ${out}: ${Object.keys(fp.sets).join(', ')}; ${Object.keys(fp.defs).length} card defs`);
