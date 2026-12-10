/**
 * THE LAUNCHER'S TWO UPDATE PICTURES (owner 2026-12-09: "i need an image for the new update for the cosmetics section
 * of the launcher, as well as for the patch notes section ... whenever we ship ascent, this should be baked in going
 * forward. if none are provided, you should make the judgement calls, and generate them yourself").
 *
 *   npm run launcher:art                    # build both pictures from scripts/launcher-art.json and wire them in
 *   npm run launcher:art -- --preview <dir> # render into <dir> only: nothing in the repo changes
 *
 * The desktop launcher's "Latest" column has a wide PATCH NOTES tile and a small COSMETICS tile. Each release gets one
 * picture for each, and names the patch note each tile reads from. This script draws them from a short spec
 * (scripts/launcher-art.json), composing the game's own art in headless Chrome at three times the tile's size:
 *
 *   layout "image"    one picture, cropped to the tile (an image Mike or Kevin handed over; any size)
 *   layout "panels"   one to five pieces of art side by side, cut on a slant, with optional pack wrappers on top
 *   layout "minions"  minions drawn in their real ring frames (apps/web/public/frames/minion), over a soft backdrop
 *
 * It writes apps/web/public/launcher/<label>-patch-notes.webp and <label>-cosmetics.webp (and removes the pictures of
 * the release before), then regenerates packages/ui/src/launcherArt.ts, which the game reads to fill the tiles
 * (launcherNews.ts). `npm run ship` refuses to ship when that file has not changed since the previous release
 * (launcherArtProblem in apps/desktop/ship/shipLib.mjs).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = path.join(ROOT, 'scripts', 'launcher-art.json');
const OUT_DIR = path.join(ROOT, 'apps', 'web', 'public', 'launcher');
const WIRED = path.join(ROOT, 'packages', 'ui', 'src', 'launcherArt.ts');
const NOTES_DIR = path.join(ROOT, 'packages', 'ui', 'src', 'patch-notes');
const FRAMES_DIR = path.join(ROOT, 'apps', 'web', 'public', 'frames', 'minion');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** The tiles, in CSS pixels as the launcher draws them (launcher.css: `.tile-pic`, a 340px column, 1px borders). */
export const TILES = {
  patchNotes: { kind: 'gameplay', file: 'patch-notes', width: 338, height: 142 },
  cosmetics: { kind: 'cosmetics', file: 'cosmetics', width: 163, height: 90 },
};
/** Rendered at three times the tile, so it stays sharp on a scaled display and under the tile's hover zoom. */
export const SCALE = 3;

const LABEL_RE = /^\d{4}-\d{2}-\d{2}(-\d+)?$/;
const NOTE_RE = /^[a-z0-9-]+$/;
const FRAME_RE = /^(silver|gilded)-[a-z-]+$/;

const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const url = (p) => pathToFileURL(abs(p)).href;
const esc = (s) => String(s).replace(/[^A-Za-z0-9 %.,()#-]/g, '');

/** Every problem with a spec, as plain sentences. Empty when it can be drawn. */
export function specProblems(spec, has = existsSync) {
  const out = [];
  if (!spec || typeof spec !== 'object') return ['the spec is not an object'];
  if (!LABEL_RE.test(String(spec.label))) out.push('"label" must be the day these pictures were made, YYYY-MM-DD (a second set the same day: YYYY-MM-DD-2)');
  for (const key of Object.keys(TILES)) {
    const t = spec[key];
    if (!t || typeof t !== 'object') { out.push(`"${key}" is missing`); continue; }
    if (t.note !== undefined) {
      if (!NOTE_RE.test(String(t.note))) out.push(`${key}.note must be a patch note's file name without ".ts"`);
      else if (!has(path.join(NOTES_DIR, `${t.note}.ts`))) out.push(`${key}.note: no patch note named ${t.note}`);
    }
    const need = (p, what) => { if (typeof p !== 'string' || !has(abs(p))) out.push(`${key}: ${what} not found: ${p}`); };
    if (t.layout === 'image') need(t.image, 'image');
    else if (t.layout === 'panels') {
      if (!Array.isArray(t.panels) || t.panels.length < 1 || t.panels.length > 5) out.push(`${key}.panels must hold 1 to 5 pieces of art`);
      else t.panels.forEach((p) => need(p && p.art, 'panel art'));
      (Array.isArray(t.packs) ? t.packs : []).forEach((p) => need(p, 'pack wrapper'));
    } else if (t.layout === 'minions') {
      if (!Array.isArray(t.minions) || t.minions.length < 1 || t.minions.length > 4) out.push(`${key}.minions must hold 1 to 4 minions`);
      else t.minions.forEach((m) => {
        need(m && m.art, 'minion art');
        if (!m || !FRAME_RE.test(String(m.frame)) || !has(path.join(FRAMES_DIR, `${m.frame}.webp`))) out.push(`${key}: no minion frame named ${m && m.frame}`);
      });
    } else out.push(`${key}.layout must be "image", "panels" or "minions"`);
  }
  return out;
}

const BASE_CSS = `
  html, body { margin: 0; background: #070b18; }
  .stage { position: relative; overflow: hidden; background: #0a1020; }
  .fill { position: absolute; inset: 0; }
  .shade { position: absolute; inset: 0; box-shadow: inset 0 0 26px rgba(4, 7, 18, 0.55); }
`;

function imageHtml(t) {
  return `<div class="fill" style="background: url('${url(t.image)}') ${esc(t.focus || '50% 30%')} / cover no-repeat"></div>`;
}

function panelsHtml(t, W, H) {
  const n = t.panels.length;
  const slant = n > 1 ? Math.round(H * 0.2) : 0;
  const each = W / n;
  const parts = t.panels.map((p, i) => {
    const first = i === 0;
    const last = i === n - 1;
    const clip = `polygon(${first ? 0 : slant}px 0, 100% 0, ${last ? '100%' : `calc(100% - ${slant}px)`} 100%, 0 100%)`;
    return `<div style="position:absolute; top:0; height:100%; left:${each * i - slant / 2}px; width:${each + slant}px; clip-path:${clip};
      background: url('${url(p.art)}') ${esc(p.focus || '50% 25%')} / ${esc(p.zoom || 'cover')} no-repeat"></div>`;
  });
  const lean = (Math.atan(slant / H) * 180) / Math.PI;
  for (let i = 1; i < n; i++) {
    parts.push(`<div style="position:absolute; top:-10%; height:120%; left:${each * i - 0.75}px; width:1.5px; transform:skewX(${-lean}deg);
      background: linear-gradient(180deg, #f6dc9a, #c8953f); box-shadow: 0 0 5px rgba(0,0,0,0.75)"></div>`);
  }
  const packs = Array.isArray(t.packs) ? t.packs : [];
  packs.forEach((p, i) => {
    const turn = (i - (packs.length - 1) / 2) * 13;
    const shift = (i - (packs.length - 1) / 2) * H * 0.42;
    parts.push(`<img src="${url(p)}" alt="" style="position:absolute; top:50%; left:50%; height:${H * 0.9}px;
      transform: translate(calc(-50% + ${shift}px), -50%) rotate(${turn}deg); filter: drop-shadow(0 3px 5px rgba(0,0,0,0.7))">`);
  });
  return parts.join('\n');
}

function minionsHtml(t, W, H) {
  const n = t.minions.length;
  const mid = (n - 1) / 2;
  const back = t.backdrop || t.minions[Math.round(mid)].art;
  const parts = [
    `<div style="position:absolute; inset:-24px; background: url('${url(back)}') center / cover no-repeat; filter: blur(14px) brightness(0.36) saturate(1.15)"></div>`,
    `<div class="fill" style="background: radial-gradient(ellipse at 50% 38%, rgba(255,214,140,0.2), rgba(8,12,28,0) 62%), linear-gradient(180deg, rgba(8,12,28,0) 50%, rgba(8,12,28,0.7))"></div>`,
  ];
  // The middle minion is drawn last (on top) and largest; the others step down in size towards the edges.
  const order = t.minions.map((_, i) => i).sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid));
  for (const i of order) {
    const m = t.minions[i];
    const off = Math.abs(i - mid);
    const h = H * (1.07 - 0.13 * off); // the ring is 87% of the frame's height: the middle one just clears the tile's edges
    const x = n === 1 ? W / 2 : W * (0.5 + ((i - mid) / Math.max(1, n - 1)) * (n === 2 ? 0.34 : 0.64));
    const y = H * (0.5 + 0.035 * off);
    const metal = String(m.frame).startsWith('gilded') ? 'gilded' : 'silver';
    parts.push(`<div style="position:absolute; left:${x}px; top:${y}px; height:${h}px; aspect-ratio: 1240 / 1500; transform: translate(-50%, -50%); filter: drop-shadow(0 4px 7px rgba(0,0,0,0.7))">
      <div style="position:absolute; left:10.5%; top:10%; width:79%; height:85.4%; clip-path: ellipse(50% 50%); background: url('${url(m.art)}') ${esc(m.focus || '50% 40%')} / cover no-repeat"></div>
      <div class="fill" style="background: url('${url(path.join(FRAMES_DIR, `shadow-${metal}.webp`))}') center / 100% 100% no-repeat"></div>
      <div class="fill" style="background: url('${url(path.join(FRAMES_DIR, `${m.frame}.webp`))}') center / 100% 100% no-repeat"></div>
    </div>`);
  }
  return parts.join('\n');
}

/** The page that draws one tile's picture, at the tile's own CSS size. */
export function tileHtml(t, size) {
  const { width: W, height: H } = size;
  const inner = t.layout === 'image' ? imageHtml(t) : t.layout === 'panels' ? panelsHtml(t, W, H) : minionsHtml(t, W, H);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>
    <div class="stage" id="stage" style="width:${W}px; height:${H}px">${inner}<div class="shade"></div></div></body></html>`;
}

/** The generated packages/ui/src/launcherArt.ts for a spec. */
export function wiredSource(spec) {
  const row = (key) => {
    const t = spec[key];
    const tile = TILES[key];
    const note = t.note ? `, note: '${t.note}'` : '';
    return `  ${tile.kind}: { picture: 'launcher/${spec.label}-${tile.file}.webp'${note} },`;
  };
  return `/**
 * GENERATED by \`npm run launcher:art\` (scripts/launcher-art.mjs) from scripts/launcher-art.json. Do not edit by hand.
 *
 * The desktop launcher's two update pictures for this release, and the patch note each tile reads from
 * (launcherNews.ts). \`picture\` is a path inside the game's shipped files (apps/web/public); \`note\` is a file name in
 * ./patch-notes/ without its extension. Made new for every Ship Ascent (CLAUDE.md, "Releasing: Ship Ascent").
 */
import type { LauncherArt } from './launcherNews';

export const LAUNCHER_ART: LauncherArt = {
${Object.keys(TILES).map(row).join('\n')}
};
`;
}

async function main() {
  const argv = process.argv.slice(2);
  const at = argv.indexOf('--preview');
  const preview = at >= 0 ? path.resolve(argv[at + 1] || '') : null;
  if (argv.some((a) => a.startsWith('--') && a !== '--preview') || (at >= 0 && !argv[at + 1]) || argv.length > (at >= 0 ? 2 : 0)) {
    console.error('usage: npm run launcher:art [-- --preview <dir>]');
    process.exit(2);
  }
  const spec = JSON.parse(readFileSync(SPEC, 'utf8'));
  const problems = specProblems(spec);
  if (problems.length > 0) {
    console.error(`\nscripts/launcher-art.json cannot be drawn:\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
    process.exit(1);
  }

  const require = createRequire(path.join(ROOT, 'package.json'));
  const { chromium } = require('playwright-core');
  const sharp = require('sharp');
  const outDir = preview ?? OUT_DIR;
  mkdirSync(outDir, { recursive: true });
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'launcher-art-'));
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const made = [];
  try {
    for (const [key, tile] of Object.entries(TILES)) {
      const page = await browser.newPage({ viewport: { width: tile.width, height: tile.height }, deviceScaleFactor: SCALE });
      const file = path.join(tmp, `${key}.html`);
      writeFileSync(file, tileHtml(spec[key], tile));
      await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
      await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
      const png = await page.locator('#stage').screenshot({ type: 'png' });
      await page.close();
      const name = `${spec.label}-${tile.file}.webp`;
      await sharp(png).webp({ quality: 88 }).toFile(path.join(outDir, name));
      made.push(name);
    }
  } finally {
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  }

  if (!preview) {
    for (const f of readdirSync(OUT_DIR)) if (!made.includes(f)) rmSync(path.join(OUT_DIR, f));
    writeFileSync(WIRED, wiredSource(spec));
  }
  console.log(`launcher:art: ${preview ? 'previewed' : 'wrote'} ${made.join(', ')} in ${path.relative(ROOT, outDir) || outDir}`);
  for (const key of Object.keys(TILES)) console.log(`  ${key}: ${spec[key].layout}${spec[key].note ? `, reads from ${spec[key].note}` : ', reads from the newest note'}`);
  if (!preview) console.log('  wired in packages/ui/src/launcherArt.ts');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
