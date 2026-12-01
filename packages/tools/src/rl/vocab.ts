/**
 * `npm run rl:vocab` — regenerate the RL env's STABLE vocabulary (`packages/sim/src/balance/rl/vocab.json`) by
 * APPENDING every id the current build knows that the committed file lacks. Existing rows never move (that is the
 * contract a trained checkpoint relies on); `--check` exits 1 instead of writing when the file is stale.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extendVocab, liveIds, VOCAB_KINDS, type VocabFile } from '@game/sim/balance/rl/vocab';

const file = fileURLToPath(new URL('../../../sim/src/balance/rl/vocab.json', import.meta.url));
const base = JSON.parse(readFileSync(file, 'utf8')) as VocabFile;
const next = extendVocab(base, liveIds());
const added = VOCAB_KINDS.map((k) => [k, next.lists[k].length - (base.lists[k]?.length ?? 0)] as const).filter(([, n]) => n > 0);
if (process.argv.includes('--check')) {
  if (added.length) { console.error(`rl vocab is stale: ${added.map(([k, n]) => `${k} +${n}`).join(', ')} — run npm run rl:vocab`); process.exit(1); }
  console.log('rl vocab up to date');
} else {
  // One id per line inside each list keeps diffs to appended lines only.
  const body = `{\n  "version": 1,\n  "lists": {\n${VOCAB_KINDS.map((k) => `    "${k}": [\n${next.lists[k].map((id) => `      ${JSON.stringify(id)}`).join(',\n')}\n    ]`).join(',\n')}\n  }\n}\n`;
  writeFileSync(file, body);
  console.log(added.length ? `rl vocab: appended ${added.map(([k, n]) => `${k} +${n}`).join(', ')}` : 'rl vocab: nothing to append');
  for (const k of VOCAB_KINDS) console.log(`  ${k}: ${next.lists[k].length} rows (+2 reserved)`);
}
