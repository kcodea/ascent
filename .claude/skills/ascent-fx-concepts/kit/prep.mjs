// Make a working folder for a concept sheet: engine + an example to edit + the art it needs.
//   node .claude/skills/ascent-fx-concepts/kit/prep.mjs <out folder> buff|attack [minion ids...] [rune:<id> spell:<id>...]
// Run it again with more ids to add art. It never overwrites index.html, app.js or fx.js once they exist.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const KIT = import.meta.dirname, ROOT = path.resolve(KIT, '../../../..'), [out, kind = 'buff', ...ids] = process.argv.slice(2);
if (!out || !['buff', 'attack'].includes(kind)) { console.error('usage: prep.mjs <out folder> buff|attack [minion ids...] [rune:<id>]'); process.exit(1); }
const sharp = createRequire(path.join(ROOT, 'package.json'))('sharp'), img = path.join(out, 'img'); fs.mkdirSync(img, { recursive: true });
for (const f of ['index.html', 'app.js', 'fx.js']) { const to = path.join(out, f); if (!fs.existsSync(to)) fs.copyFileSync(path.join(KIT, kind, f), to); }
if (!fs.existsSync(path.join(out, 'engine.js'))) fs.copyFileSync(path.join(KIT, 'engine.js'), path.join(out, 'engine.js'));
for (const f of ['board', 'splash']) fs.copyFileSync(path.join(KIT, f + '.webp'), path.join(img, f + '.webp'));
// every frame an example names, plus the plain set, at the size the sheet draws them
const src = ['app.js', 'fx.js'].map((f) => fs.readFileSync(path.join(out, f), 'utf8')).join('\n');
const frames = new Set(['shadow-silver', 'shadow-gilded', 'silver-neutral', ...(src.match(/(?:silver|gilded)-[a-z]+(?:-[a-z]+)?/g) ?? [])]);
for (const f of frames) { const p = path.join(ROOT, 'apps/web/public/frames/minion', f + '.webp'); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(img, f + '.webp')); else console.log('no frame called', f); }
const art = path.join(ROOT, 'packages/ui/src/art'), named = [...new Set([...src.matchAll(/'([a-z][a-z0-9_]+)'/g)].map((m) => m[1]))].filter((id) => fs.existsSync(path.join(art, 'minions', id + '.webp')));
for (const raw of new Set([...named, ...ids])) { const [k, id] = raw.includes(':') ? raw.split(':') : ['minion', raw], p = path.join(art, k + 's', id + '.webp'); if (!fs.existsSync(p)) { console.log('no art for', raw); continue; } await sharp(p).resize(340, 340, { fit: 'cover' }).webp({ quality: 84 }).toFile(path.join(img, id + '.webp')); }
console.log('ready:', path.resolve(out), fs.readdirSync(img).length, 'pictures');
