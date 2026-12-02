// Pulls every hand-framed card's art (packages/ui/src/cardArt.data.json) back over the whole opening of its frame,
// with the smallest change: raise the zoom only when the picture is too small, then pull its shift back into range
// (R-MINION-ART-FILL-01). Minions are checked against the oval AND the Taunt shield (any minion can gain or lose Taunt),
// spells and Rubies against the spell arch. Prints one line per changed card.
//
//   npx tsx scripts/fix-card-art-cover.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { CARD_INDEX } from '@game/content';
import { coverFix, ovalArtFrame, spellArtFrame, tauntArtFrame } from '../packages/ui/src/cardArtCover.ts';

const DATA = 'packages/ui/src/cardArt.data.json';
const css = readFileSync('packages/ui/src/styles.css', 'utf8');
const measured = JSON.parse(readFileSync('packages/ui/src/minionFrame/minionFrame.measured.json', 'utf8'));
const oval = ovalArtFrame(css, measured);
const spell = spellArtFrame(css, measured.spell);
const taunt = tauntArtFrame(css, measured.taunt);

const raw = readFileSync(DATA, 'utf8');
const data = JSON.parse(raw);
const fmt = (v) => (v === undefined ? '-' : String(Math.round(v * 100) / 100));
let changed = 0;
for (const [id, entry] of Object.entries(data)) {
  const def = CARD_INDEX[id];
  if (!def) continue;
  const fixed = coverFix(def.spell || def.ruby ? [spell] : [oval, taunt], entry);
  if (fixed === entry) continue;
  const parts = [];
  for (const k of ['x', 'y', 'zoom']) if (fixed[k] !== entry[k]) parts.push(`${k} ${fmt(entry[k])} -> ${fmt(fixed[k])}`);
  console.log(`${id}: ${parts.join(', ')}`);
  data[id] = fixed;
  changed++;
}
writeFileSync(DATA, JSON.stringify(data, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
console.log(`${changed} card(s) changed`);
