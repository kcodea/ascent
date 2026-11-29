// ASCENT one-pager patch notes: a JSON spec in, a single-page PDF + PNG + HTML out, in the house look
// (navy gradient, gold A, gold-framed panels, real card art). Used by the `ascent-patch-onepager` skill.
//
//   npm run patch:onepager -- <spec.json> [--out <dir>]
//
// Output lands in `<dir>` (default: `.local/patch-notes/<spec file name>/`, gitignored) as
// patch-notes.pdf, patch-notes.png (2x) and patch-notes.html. The spec format is documented in
// .claude/skills/ascent-patch-onepager/SKILL.md, with a full example in that folder's example-spec.json.
//
// Cards, runes and heroes can be named instead of described: `{ "card": "Raven" }` fills the name, art, tier badge,
// type line and rules text from the live game data (CARD_INDEX / RUNES / HEROES), and any field you also write wins.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_INDEX, RUNES, EPIC_RUNES, SETS, poolFor } from '@game/content';
import { HEROES } from '@game/sim';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ART = resolve(ROOT, 'packages/ui/src/art');
const LOGO = resolve(ROOT, 'apps/web/public/ascenticon.png');

// ---------- spec types ----------
type Dir = 'buff' | 'nerf' | 'same';
interface Item {
  card?: string; rune?: string; hero?: string; // look up live data by name or id
  name?: string; art?: string; badge?: string | number | null;
  meta?: string; // "Basic • {beast:Beast}" style; `•` separates parts
  body?: string; fine?: string;
  was?: string; now?: string; dir?: Dir; // balance layout
  rows?: { label: string; value: string }[]; // feature layout: small label/value lines (e.g. Was / Gilded)
  label?: string; // icons layout
  frame?: 'rune' | 'card';
}
interface Section {
  title: string; tag?: string;
  layout?: 'cards' | 'tiles' | 'balance' | 'icons' | 'feature';
  columns?: number; half?: boolean;
  body?: string; // text under the items (icons layout) or above them
  items: Item[];
}
interface Spec { date: string; subtitle?: string; sections: Section[]; footer?: { left?: string; right?: string }; width?: number }

// ---------- live-data lookup ----------
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const enabledPool = new Set<string>();
for (const s of Object.values(SETS)) if (s.enabled) for (const c of poolFor(s.id).all) enabledPool.add(c.id);
const warnings: string[] = [];

function findCard(q: string) {
  if (CARD_INDEX[q]) return CARD_INDEX[q];
  const hits = Object.values(CARD_INDEX).filter((c) => norm(c.name) === norm(q));
  if (!hits.length) throw new Error(`No card named "${q}". Use its id, or describe it by hand (name/art/meta/body).`);
  const live = hits.filter((c) => enabledPool.has(c.id));
  const pick = (live[0] ?? hits[0]);
  if (hits.length > 1) warnings.push(`"${q}" matched ${hits.map((c) => c.id).join(', ')}; used ${pick.id} (pass the id to choose).`);
  return pick;
}
function findRune(q: string) {
  const all = [...RUNES, ...EPIC_RUNES];
  const r = all.find((x) => x.id === q) ?? all.find((x) => norm(x.name) === norm(q));
  if (!r) throw new Error(`No rune named "${q}".`);
  return r;
}
function findHero(q: string) {
  const h = HEROES.find((x) => x.id === q) ?? HEROES.find((x) => norm(x.name) === norm(q));
  if (!h) throw new Error(`No hero named "${q}".`);
  return h;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function artFor(kind: string, id: string): string | undefined {
  for (const dir of kind === 'card' ? ['minions', 'spells', 'skins'] : [kind]) {
    for (const ext of ['webp', 'png', 'jpg']) { const p = resolve(ART, dir, `${id}.${ext}`); if (existsSync(p)) return p; }
  }
  warnings.push(`No art found for ${kind} "${id}" under packages/ui/src/art. Pass "art" with a file path.`);
  return undefined;
}

function hydrate(it: Item): Item {
  let base: Item = {};
  if (it.card) {
    const c = findCard(it.card) as any;
    const tribes = [c.tribe, c.tribe2].filter((t: string | undefined) => t && !(t === 'neutral' && c.spell));
    const typeLine = c.spell ? 'Spell' : tribes.map((t: string) => `{${t}:${cap(t)}}`).join(' / ');
    const stats = c.spell ? (c.cost != null ? `${c.cost} Gold` : '') : `${c.attack}/${c.health}`;
    base = { name: c.name, art: artFor('card', c.id), badge: `T${c.tier}`, meta: [typeLine, stats].filter(Boolean).join(' • '), body: c.text, frame: 'card' };
  } else if (it.rune) {
    const r = findRune(it.rune);
    base = { name: r.name, art: artFor('runes', r.id), badge: r.cost, meta: r.epic ? 'Epic' : 'Basic', body: r.text, frame: 'rune' };
  } else if (it.hero) {
    const h = findHero(it.hero) as any;
    base = { name: h.name, art: artFor('heroes', h.id), badge: null, meta: 'Hero', body: h.power?.text ?? '', frame: 'card' };
  }
  const out = { ...base, ...it };
  if (it.art) out.art = resolve(ROOT, it.art);
  return out;
}

// ---------- rendering ----------
const TRIBE: Record<string, string> = {
  beast: '#63d24e', kobold: '#ff6a4d', demon: '#c47dff', dwarf: '#f5c842', dragon: '#d4cdff', neutral: '#c2b59b',
  mech: '#8f84ff', undead: '#3fd0bf', celestial: '#b3bce4', spirit: '#ff9d5c', any: '#c9a8ff', gold: '#ffd66b', up: '#6ee67a', down: '#ff7070',
};
// Words painted automatically in their tribe colour (the house look: "Beasts" green, "Rubies" red, "Ale" gold).
const AUTO: [RegExp, string][] = [
  [/\b(Beasts?)\b/g, 'beast'], [/\b(Kobolds?|Rub(?:y|ies))\b/g, 'kobold'], [/\b(Demons?)\b/g, 'demon'],
  [/\b(Dwarf|Dwarves|Dwarven Ales?|Ales?)\b/g, 'dwarf'], [/\b(Dragons?)\b/g, 'dragon'], [/\b(Mechs?)\b/g, 'mech'],
  [/\b(Undead)\b/g, 'undead'], [/\b(Celestials?)\b/g, 'celestial'], [/\b(Spirits?)\b/g, 'spirit'],
];
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
/** **bold**, {tribe:text} explicit colour, auto tribe words, newlines. Auto-colouring skips {..} spans. */
function rich(s = '', auto = true): string {
  const parts: string[] = [];
  let rest = esc(s);
  rest = rest.replace(/\{([a-z]+):([^}]+)\}/g, (_m, t, txt) => { parts.push(`<span style="color:${TRIBE[t] ?? t}">${txt}</span>`); return `\u0000${parts.length - 1}\u0000`; });
  if (auto) for (const [re, t] of AUTO) rest = rest.replace(re, (m) => { parts.push(`<span style="color:${TRIBE[t]}">${m}</span>`); return `\u0000${parts.length - 1}\u0000`; });
  rest = rest.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  return rest.replace(/\u0000(\d+)\u0000/g, (_m, i) => parts[Number(i)]);
}
const metaHtml = (m = '') => m ? `<div class="meta">${m.split('•').map((p) => rich(p.trim())).join('<i>•</i>')}</div>` : '';
const dataUri = (p?: string) => {
  if (!p) return '';
  const ext = extname(p).slice(1).toLowerCase();
  return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${readFileSync(p).toString('base64')}`;
};
const artHtml = (it: Item, size: number) => `<div class="art ${it.frame === 'rune' ? 'rune' : ''}" style="width:${size}px;height:${size}px">` +
  (it.art ? `<img src="${dataUri(it.art)}" alt="">` : '') +
  (it.badge != null && it.badge !== '' ? `<span class="badge">${esc(String(it.badge))}</span>` : '') + '</div>';

function dirOf(it: Item): Dir {
  if (it.dir) return it.dir;
  const tot = (s?: string) => { const m = s?.match(/^(\d+)\/(\d+)$/); return m ? Number(m[1]) + Number(m[2]) : null; };
  const a = tot(it.was), b = tot(it.now);
  return a != null && b != null ? (b > a ? 'buff' : b < a ? 'nerf' : 'same') : 'same';
}

function itemHtml(layout: string, it: Item): string {
  switch (layout) {
    case 'tiles':
      return `<div class="tile">${artHtml(it, 150)}<div class="name">${esc(it.name ?? '')}</div>${metaHtml(it.meta)}<div class="body">${rich(it.body)}</div>${it.fine ? `<div class="fine">${rich(it.fine)}</div>` : ''}</div>`;
    case 'balance': {
      const d = dirOf(it);
      return `<div class="row">${artHtml(it, 150)}<div class="txt"><div class="name">${esc(it.name ?? '')}</div>${metaHtml(it.meta)}` +
        `<div class="change">${rich(it.was ?? '')}<span class="arrow">→</span><b class="${d}">${rich(it.now ?? '')}</b></div>${it.fine ? `<div class="fine">${rich(it.fine)}</div>` : ''}</div></div>`;
    }
    case 'icons':
      return `<div class="icon">${artHtml(it, 104)}<div class="label">${esc(it.label ?? it.name ?? '')}</div></div>`;
    case 'feature':
      return `<div class="feature">${artHtml(it, 200)}<div class="txt">${it.meta ? `<div class="headline">${rich(it.meta)}</div>` : ''}<div class="body big">${rich(it.body)}</div>` +
        (it.rows?.length ? `<div class="rows">${it.rows.map((r) => `<span class="rl">${rich(r.label)}</span><span>${rich(r.value)}</span>`).join('')}</div>` : '') +
        `${it.fine ? `<div class="fine">${rich(it.fine)}</div>` : ''}</div></div>`;
    default:
      return `<div class="row">${artHtml(it, 146)}<div class="txt"><div class="name">${esc(it.name ?? '')}</div>${metaHtml(it.meta)}<div class="body">${rich(it.body)}</div>${it.fine ? `<div class="fine">${rich(it.fine)}</div>` : ''}</div></div>`;
  }
}

function sectionHtml(s: Section): string {
  const layout = s.layout ?? 'cards';
  const cols = s.columns ?? ({ cards: 2, tiles: 4, balance: 3, icons: 5, feature: 1 } as Record<string, number>)[layout] ?? 2;
  const items = s.items.map(hydrate);
  // A balance row reads "was → now", so the tier badge would repeat (or contradict) it: off unless the spec sets one.
  if (layout === 'balance') for (let i = 0; i < items.length; i++) if (s.items[i].badge === undefined) items[i].badge = null;
  return `<section class="panel ${layout}"><header><h2>${rich(s.title, false)}</h2>${s.tag ? `<span class="tag">${esc(s.tag)}</span>` : ''}</header>` +
    `<div class="grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${items.map((it) => itemHtml(layout, it)).join('')}</div>` +
    (s.body ? `<div class="sbody">${rich(s.body)}</div>` : '') + '</section>';
}

function pageHtml(spec: Spec): string {
  const blocks: string[] = [];
  for (let i = 0; i < spec.sections.length; i++) {
    const s = spec.sections[i];
    if (s.half && spec.sections[i + 1]?.half) { blocks.push(`<div class="pair">${sectionHtml(s)}${sectionHtml(spec.sections[i + 1])}</div>`); i++; }
    else blocks.push(sectionHtml(s));
  }
  const W = spec.width ?? 1545;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Patch Notes ${esc(spec.date)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&display=swap">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;background:#0a1532}
body{font-family:Outfit,'Segoe UI',system-ui,sans-serif;color:#e9eeff;-webkit-font-smoothing:antialiased;
  background:radial-gradient(1200px 500px at 50% -120px,#24489a 0%,rgba(36,72,154,0) 70%),linear-gradient(180deg,#152c66 0%,#0e1e4a 35%,#0a1636 100%);padding:44px 72px 40px}
.top{display:flex;align-items:center;gap:40px;padding-bottom:26px;border-bottom:2px solid rgba(214,170,80,.55)}
.top img{width:96px;height:96px;object-fit:contain;filter:drop-shadow(0 4px 10px rgba(0,0,0,.5))}
.top h1{font-size:76px;font-weight:800;letter-spacing:.04em;color:#eef2ff;flex:1;line-height:1}
.when{text-align:right}.when b{display:block;font-size:34px;font-weight:700;color:#ffd66b}
.when span{display:block;margin-top:8px;font-size:22px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#a9b6e4}
main{display:flex;flex-direction:column;gap:26px;margin-top:24px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:28px}
.panel{border:2px solid rgba(214,170,80,.6);border-radius:24px;padding:22px 34px 28px;background:linear-gradient(180deg,rgba(32,54,120,.55),rgba(14,26,64,.55));box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.panel header{display:flex;align-items:baseline;justify-content:space-between;gap:20px;padding-bottom:12px;margin-bottom:24px;border-bottom:2px solid;border-image:linear-gradient(90deg,rgba(214,170,80,.55),rgba(214,170,80,0) 75%) 1}
.panel h2{font-size:34px;font-weight:700;color:#ffd66b}
.tag{font-size:19px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#9fb0e0;white-space:nowrap}
.grid{display:grid;gap:26px 34px}
.art{position:relative;flex:none;border-radius:14px;border:2px solid rgba(214,170,80,.7);box-shadow:0 6px 16px rgba(0,0,0,.45);background:#0b1430}
.art.rune{border-color:rgba(190,150,255,.75)}
.art img{width:100%;height:100%;object-fit:cover;border-radius:12px;display:block}
.badge{position:absolute;top:-16px;left:50%;transform:translateX(-50%);min-width:40px;height:40px;padding:0 8px;border-radius:20px;
  background:radial-gradient(circle at 35% 30%,#ffe9a3,#e0a93a 60%,#a66d14);color:#2a1a04;font-weight:800;font-size:21px;display:flex;align-items:center;justify-content:center;border:2px solid #fff2c4;box-shadow:0 3px 8px rgba(0,0,0,.5)}
.row{display:flex;gap:24px;align-items:flex-start}.txt{min-width:0}
.name{font-size:30px;font-weight:700;color:#fff;line-height:1.15}
.meta{margin-top:4px;font-size:19px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#b9a8ff}
.meta i{font-style:normal;color:#d6aa50;margin:0 10px}
.body{margin-top:8px;font-size:23px;line-height:1.38;color:#eef1ff}.body b{color:#fff;font-weight:800}
.body.big{font-size:27px;font-weight:600}
.fine{margin-top:6px;font-size:19px;line-height:1.4;color:#a8b6e6}
.tile{display:flex;flex-direction:column;align-items:center;text-align:center}.tile .name{margin-top:18px}.tile .body{font-size:20px}
.change{margin-top:8px;font-size:30px;color:#c7d0f2;display:flex;align-items:baseline;gap:14px}.change .arrow{color:#e9eeff}
.change b{font-size:34px;font-weight:800}.change .buff{color:${TRIBE.up}}.change .nerf{color:${TRIBE.down}}.change .same{color:#ffd66b}
.icon{display:flex;flex-direction:column;align-items:center;gap:10px}.icon .label{font-size:19px;font-weight:700;color:#e9eeff}
.sbody{margin-top:22px;font-size:23px;line-height:1.4}
.feature{display:flex;gap:28px;align-items:flex-start}.headline{font-size:32px;font-weight:700;color:#fff}
.rows{display:grid;grid-template-columns:auto 1fr;gap:6px 30px;margin-top:12px;font-size:23px}.rl{color:#ffd66b;font-weight:700}
footer{display:flex;justify-content:space-between;gap:30px;margin-top:30px;padding-top:20px;border-top:2px solid rgba(214,170,80,.45);font-size:21px;color:#c9d3f5}
footer b{color:#fff}
</style></head><body>
<div class="top"><img src="${dataUri(LOGO)}" alt=""><h1>PATCH NOTES</h1><div class="when"><b>${esc(spec.date)}</b>${spec.subtitle ? `<span>${esc(spec.subtitle)}</span>` : ''}</div></div>
<main>${blocks.join('')}</main>
${spec.footer ? `<footer><div>${rich(spec.footer.left)}</div><div style="text-align:right">${rich(spec.footer.right)}</div></footer>` : ''}
</body></html>`;
}

function chromePath(): string | undefined {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  return ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
}

// ---------- main ----------
const args = process.argv.slice(2);
const specPath = args.find((a) => !a.startsWith('--'));
if (!specPath) { console.error('Usage: npm run patch:onepager -- <spec.json> [--out <dir>]'); process.exit(2); }
const oi = args.indexOf('--out');
const spec: Spec = JSON.parse(readFileSync(resolve(specPath), 'utf8'));
const out = oi >= 0 ? resolve(args[oi + 1]) : resolve(ROOT, '.local/patch-notes', basename(specPath, extname(specPath)));
mkdirSync(out, { recursive: true });

const html = pageHtml(spec);
if (/\u2014|--/.test(JSON.stringify(spec))) warnings.push('The spec contains an em dash or "--". House style: no em dashes in player text.');
writeFileSync(resolve(out, 'patch-notes.html'), html);

const exe = chromePath();
if (!exe) { console.error('No Chrome or Edge found. Set CHROME_PATH. The HTML was still written to', out); process.exit(1); }
const browser = await chromium.launch({ executablePath: exe, headless: true });
const W = spec.width ?? 1545;
const page = await browser.newPage({ viewport: { width: W, height: 1000 }, deviceScaleFactor: 2 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => (document as any).fonts.ready);
const H = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
await page.screenshot({ path: resolve(out, 'patch-notes.png'), fullPage: true });
await page.pdf({ path: resolve(out, 'patch-notes.pdf'), width: `${W}px`, height: `${H + 2}px`, printBackground: true, pageRanges: '1' });
await browser.close();

for (const w of warnings) console.warn('warning:', w);
console.log(`Wrote ${W}x${H} one-pager to ${out}\n  patch-notes.pdf\n  patch-notes.png\n  patch-notes.html`);
