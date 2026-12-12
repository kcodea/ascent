// Builds the painted pictures of the five modes in the stage, and of Live Games (shown with the Career page), from the
// owner's masters.
// Run by hand when a master changes:
//   node scripts/build-mode-art.mjs "<folder with versus.png, tag-team.png, ...>"
// A master that is missing is skipped, so the pictures can arrive one at a time.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SRC = process.argv[2];
if (!SRC) throw new Error('usage: node scripts/build-mode-art.mjs "<folder with the masters>"');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/modes');
const MODES = ['versus', 'tag-team', 'ranked-duos', 'gauntlet', 'live-games', 'practice'];

for (const id of MODES) {
  const master = ['png', 'webp', 'jpg'].map((ext) => path.join(SRC, `${id}.${ext}`)).find((f) => fs.existsSync(f));
  if (!master) {
    console.log(id, 'no master, skipped');
    continue;
  }
  // 16:9, cut from the middle of the painting (the prompts keep everything important in the middle 80% of the height).
  const out = await sharp(master).resize(1280, 720, { fit: 'cover', position: 'centre' }).webp({ quality: 84, effort: 6 }).toFile(path.join(OUT, `${id}.webp`));
  console.log(id, `${out.width}x${out.height}`, `${Math.round(out.size / 1024)} KB`);
}
