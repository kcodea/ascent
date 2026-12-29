// Joins the pictures of each id into one sheet. node docs/fx-overhaul/sheet.mjs <out folder> <row height> <id> [<id> ...]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const sharp = createRequire(import.meta.url)('sharp');
const [, , out, h, ...ids] = process.argv, H = +h, comp = []; let W = 0, y = 0;
for (const id of ids) { let x = 0; for (let n = 0; fs.existsSync(`${out}/${id}_${n}.jpg`); n++) { const { data, info } = await sharp(`${out}/${id}_${n}.jpg`).resize({ height: H }).toBuffer({ resolveWithObject: true }); if (x && x + info.width > 2600) { x = 0; y += H + 4; } comp.push({ input: data, left: x, top: y }); x += info.width + 4; W = Math.max(W, x); } y += H + 4; }
await sharp({ create: { width: W, height: y, channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 88 }).toFile(`${out}/sheet_${ids[0]}.jpg`);
