// ASCENT patch notes sheet: a JSON spec in, a single-page PDF + PNG + HTML out, in the house look the owner set on
// 2026-12-05 (the Dec 1 and Dec 2 sheets): a dark navy page, a location banner behind a big gold PATCH NOTES, then
// sections of highlight cards, Buffs / Nerfs / Changed panels, rule cards, quality-of-life tiles and art showcases.
// Used by the `ascent-patch-onepager` skill.
//
//   npm run patch:onepager -- <spec.json> [--out <dir>]
//
// Output lands in `<dir>` (default: `.local/patch-notes/<spec file name>/`, gitignored) as patch-notes.pdf,
// patch-notes.png (2.5x) and patch-notes.html. The spec format is documented in
// .claude/skills/ascent-patch-onepager/SKILL.md, with a full example in that folder's example-spec.json.
//
// Cards, runes and heroes can be named instead of described: `{ "card": "Raven" }` fills the name, art, type line and
// rules text from the live game data (CARD_INDEX / RUNES / HEROES), and any field you also write wins.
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
type Tone = 'up' | 'down' | 'gold';
interface Item {
  card?: string; rune?: string; hero?: string; // look up live data by name or id
  name?: string; art?: string; // art: repo-relative path; overrides the looked-up art
  meta?: string; // the small caps line: "{kobold:Kobold} • Ward", "Rune • {dragon:Dragons}"
  body?: string;
  pill?: string; // a small outlined tag beside the name: "Reworked", "Adjusted", "New"
  was?: string; now?: string; unit?: string; tone?: Tone; // balance rows: "6/7" → "3/8", unit "stats"
  big?: string; // highlights: the big number or word ("+10", "Top 4")
  eyebrow?: string; title?: string; // feature + rule cards
  rows?: { label: string; value?: string; was?: string; now?: string }[];
  icon?: string; // quality-of-life tiles: one short glyph
  artShape?: 'square' | 'card'; // feature art: 'card' is a tall card-shaped frame (a skin, a finished card)
  shots?: { src: string; caption?: string }[]; // feature: screenshots in a row under the text (repo-relative paths)
  shotCols?: string; // feature: CSS grid columns for the shots, e.g. "3fr 1fr" (default: equal)
  shotHeight?: number; // feature: shot row height in px (default 360)
}
interface Group { label: string; tone?: Tone; items: Item[] }
interface Section {
  type: 'highlights' | 'feature' | 'balance' | 'rules' | 'cards' | 'tiles' | 'art' | 'removed';
  title?: string; tag?: string;
  half?: boolean; // two `half` sections in a row sit side by side
  columns?: number;
  items?: Item[]; groups?: Group[];
}
interface Spec {
  date: string; pill?: string; intro?: string;
  banner?: string; // repo-relative path to the header art (a location scene); defaults to The Outskirts
  sections: Section[];
  footer?: string; // a fine line above the closing strip ("Fixed: ...")
  width?: number;
}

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
  const pick = live[0] ?? hits[0];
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

type Hydrated = Item & { round?: boolean };
function hydrate(it: Item): Hydrated {
  let base: Hydrated = {};
  if (it.card) {
    const c = findCard(it.card) as any;
    const tribes = [c.tribe, c.tribe2].filter((t: string | undefined) => t && !(t === 'neutral' && c.spell));
    const typeLine = c.spell ? `Spell • Tier ${c.tier}` : tribes.map((t: string) => `{${t}:${cap(t)}}`).join(' • ');
    base = { name: c.name, art: artFor('card', c.id), meta: typeLine, body: c.text };
  } else if (it.rune) {
    const r = findRune(it.rune);
    base = { name: r.name, art: artFor('runes', r.id), meta: r.epic ? 'Epic rune' : 'Rune', body: r.text, round: true };
  } else if (it.hero) {
    const h = findHero(it.hero) as any;
    base = { name: h.name, art: artFor('heroes', h.id), meta: 'Hero', body: h.power?.text ?? '' };
  }
  const out: Hydrated = { ...base, ...it };
  if (it.art) out.art = resolve(ROOT, it.art);
  return out;
}

// ---------- text ----------
const TRIBE: Record<string, string> = {
  beast: '#63d24e', kobold: '#ff6a4d', demon: '#c47dff', dwarf: '#f5c842', dragon: '#d4cdff', neutral: '#c2b59b',
  mech: '#8f84ff', undead: '#3fd0bf', celestial: '#b3bce4', spirit: '#ff9d5c', any: '#c9a8ff', gold: '#f3c75a', up: '#55d98a', down: '#ff5f6d',
};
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
const metaHtml = (m = '', cls = 'meta') => m ? `<div class="${cls}">${m.split('•').map((p) => rich(p.trim())).join('<i>•</i>')}</div>` : '';
const dataUri = (p?: string) => {
  if (!p) return '';
  const ext = extname(p).slice(1).toLowerCase();
  return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${readFileSync(p).toString('base64')}`;
};
const img = (it: Hydrated, cls: string) => it.art ? `<img class="${cls}${it.round ? ' round' : ''}" src="${dataUri(it.art)}" alt="">` : `<div class="${cls} noart"></div>`;
const pillHtml = (p?: string) => p ? `<span class="pill">${esc(p)}</span>` : '';

// ---------- sections ----------
function heading(s: Section): string {
  if (!s.title) return '';
  return `<div class="sh"><h2>${esc(s.title)}</h2>${s.tag ? `<span class="stag">${esc(s.tag)}</span>` : ''}<span class="rule"></span></div>`;
}

function highlights(s: Section): string {
  const items = (s.items ?? []).map(hydrate);
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? items.length},1fr)">${items.map((it) =>
    `<div class="card hl">${it.art ? `<img class="hlart" src="${dataUri(it.art)}" alt="">` : ''}<div class="hltxt">` +
    `<div class="big">${rich(it.big ?? '', false)}</div><div class="hltitle">${rich(it.title ?? it.name ?? '', false)}</div>` +
    `<div class="muted">${rich(it.body)}</div></div></div>`).join('')}</div>`;
}

function shotsHtml(it: Item): string {
  if (!it.shots?.length) return '';
  const cols = it.shotCols ?? `repeat(${it.shots.length},1fr)`;
  return `<div class="shots" style="grid-template-columns:${cols};height:${it.shotHeight ?? 360}px">${it.shots.map((sh) => {
    const p = resolve(ROOT, sh.src);
    if (!existsSync(p)) { warnings.push(`No screenshot at ${p}.`); return '<div class="shot noart"></div>'; }
    return `<figure class="shot"><img src="${dataUri(p)}" alt="">${sh.caption ? `<figcaption>${rich(sh.caption, false)}</figcaption>` : ''}</figure>`;
  }).join('')}</div>`;
}

function feature(s: Section): string {
  return (s.items ?? []).map(hydrate).map((it) =>
    `<div class="card featwrap"><div class="feat">${it.art ? `<img class="featart${it.round ? ' round' : ''}${it.artShape === 'card' ? ' cardshape' : ''}" src="${dataUri(it.art)}" alt="">` : ''}<div class="feattxt">` +
    (it.eyebrow ? `<div class="eyebrow">${rich(it.eyebrow, false)}</div>` : '') +
    `<div class="feattitle">${rich(it.title ?? it.name ?? '', false)}</div><div class="featbody">${rich(it.body)}</div>` +
    (it.rows?.length ? `<div class="frows">${it.rows.map((r) => `<span class="frl">${rich(r.label, false)}</span><span>${rich(r.value)}</span>`).join('')}</div>` : '') +
    `</div></div>${shotsHtml(it)}</div>`).join('');
}

const TONE_ICON: Record<Tone, string> = { up: '▲', down: '▼', gold: '◆' };
function balance(s: Section): string {
  const groups = s.groups ?? [];
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? Math.min(2, groups.length)},1fr)">${groups.map((g) => {
    const tone = g.tone ?? 'gold';
    const rows = g.items.map(hydrate).map((it) => {
      const t = it.tone ?? tone;
      const change = it.was != null
        ? `<div class="chg"><span class="was">${rich(it.was, false)}</span><span class="arr">→</span><span class="now ${t}">${rich(it.now ?? '', false)}</span></div>`
        : `<div class="chg"><span class="now ${t} solo">${rich(it.now ?? '', false)}</span></div>`;
      return `<div class="brow">${img(it, 'bart')}<div class="btxt"><div class="bname">${esc(it.name ?? '')}${pillHtml(it.pill)}</div>${metaHtml(it.meta)}` +
        `<div class="bdesc">${rich(it.body)}</div></div><div class="bnum">${change}${it.unit ? `<div class="unit">${esc(it.unit)}</div>` : ''}</div></div>`;
    }).join('');
    const n = g.items.length;
    return `<div class="card bal"><div class="bhead ${tone}"><span class="bicon ${tone}">${TONE_ICON[tone]}</span><span class="blabel ${tone}">${esc(g.label)}</span>` +
      `<span class="bcount">${n} change${n === 1 ? '' : 's'}</span></div>${rows}</div>`;
  }).join('')}</div>`;
}

function rules(s: Section): string {
  const items = (s.items ?? []).map(hydrate);
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? Math.min(2, items.length)},1fr)">${items.map((it) =>
    `<div class="card rc">${it.eyebrow ? `<div class="eyebrow">${rich(it.eyebrow, false)}</div>` : ''}<div class="rctitle">${rich(it.title ?? it.name ?? '', false)}</div>` +
    `<div class="muted">${rich(it.body)}</div>` +
    (it.rows?.length ? `<div class="rrows">${it.rows.map((r) => `<div class="rr"><span class="rrl">${rich(r.label)}</span>` +
      (r.was != null ? `<span class="rrv"><s>${rich(r.was, false)}</s><span class="arr">→</span><b class="up">${rich(r.now ?? '', false)}</b></span>` : `<span class="rrv"><b>${rich(r.value ?? '')}</b></span>`) + '</div>').join('')}</div>` : '') +
    (it.art ? `<div class="rcart">${img(it, 'rcimg')}<div>${it.pill ? `<span class="kw">${esc(it.pill)}</span>` : ''}<div class="muted">${rich(it.meta ?? '')}</div></div></div>` : '') +
    '</div>').join('')}</div>`;
}

function cards(s: Section): string {
  const items = (s.items ?? []).map(hydrate);
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? Math.min(2, items.length)},1fr)">${items.map((it) =>
    `<div class="card cc">${img(it, 'ccart')}<div class="cctxt"><div class="bname">${esc(it.name ?? '')}${pillHtml(it.pill)}</div>${metaHtml(it.meta)}` +
    `<div class="ccbody">${rich(it.body)}</div></div></div>`).join('')}</div>`;
}

function tiles(s: Section): string {
  const items = s.items ?? [];
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? 4},1fr)">${items.map((it) =>
    `<div class="card tile"><div class="ticon">${esc(it.icon ?? '◆')}</div><div class="ttitle">${rich(it.title ?? it.name ?? '', false)}</div><div class="tbody">${rich(it.body)}</div></div>`).join('')}</div>`;
}

function artShow(s: Section): string {
  const items = (s.items ?? []).map(hydrate);
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? 3},1fr)">${items.map((it) =>
    `<div class="card show">${it.art ? `<img src="${dataUri(it.art)}" alt="">` : ''}<div class="showtxt"><div class="showname">${esc(it.name ?? '')}</div>${metaHtml(it.meta, 'meta')}</div></div>`).join('')}</div>`;
}

function removed(s: Section): string {
  const items = (s.items ?? []).map(hydrate);
  return `<div class="grid" style="grid-template-columns:repeat(${s.columns ?? Math.min(3, items.length)},1fr)">${items.map((it) =>
    `<div class="rm"><div class="rmart">${it.art ? `<img src="${dataUri(it.art)}" alt="">` : ''}<span class="stamp">Removed</span></div><div class="rmname">${esc(it.name ?? '')}</div></div>`).join('')}</div>`;
}

const RENDER: Record<Section['type'], (s: Section) => string> = { highlights, feature, balance, rules, cards, tiles, art: artShow, removed };
const sectionHtml = (s: Section) => `<section>${heading(s)}${RENDER[s.type](s)}</section>`;

function pageHtml(spec: Spec): string {
  const blocks: string[] = [];
  for (let i = 0; i < spec.sections.length; i++) {
    const s = spec.sections[i];
    if (s.half && spec.sections[i + 1]?.half) { blocks.push(`<div class="pair">${sectionHtml(s)}${sectionHtml(spec.sections[i + 1])}</div>`); i++; }
    else blocks.push(sectionHtml(s));
  }
  const W = spec.width ?? 1200;
  const banner = resolve(ROOT, spec.banner ?? 'apps/web/public/locations/outskirts/flat.webp');
  if (!existsSync(banner)) warnings.push(`No banner art at ${banner}.`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Patch Notes ${esc(spec.date)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&display=swap">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;background:#0c1229}
body{font-family:Outfit,'Segoe UI',system-ui,sans-serif;color:#e8ecfa;-webkit-font-smoothing:antialiased;background:linear-gradient(180deg,#0e1530 0%,#0c1229 40%,#0a0f22 100%)}
.hero{position:relative;height:400px;padding:56px 60px 0;overflow:hidden}
.hero .bg{position:absolute;inset:0;background:url('${existsSync(banner) ? dataUri(banner) : ''}') right center/cover no-repeat;
  -webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,.75) 45%,#000 75%),linear-gradient(180deg,#000 55%,transparent 100%);-webkit-mask-composite:source-in;mask-composite:intersect}
.hero .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(12,18,41,.92) 0%,rgba(12,18,41,.55) 45%,rgba(12,18,41,0) 75%)}
.hero>*:not(.bg):not(.shade){position:relative}
.brand{display:flex;align-items:center;gap:14px;font-size:17px;font-weight:700;letter-spacing:.32em;color:#f3c75a}
.brand img{width:30px;height:30px;object-fit:contain}
h1{margin-top:14px;font-size:104px;font-weight:900;letter-spacing:-.01em;line-height:.95;
  background:linear-gradient(180deg,#fff1b8 0%,#f3c75a 45%,#c48a26 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 12px rgba(0,0,0,.55))}
.dateline{display:flex;align-items:center;gap:14px;margin-top:22px}
.dateline b{font-size:23px;font-weight:700;color:#fff}
.dpill{padding:4px 12px;border-radius:999px;background:linear-gradient(180deg,#f7d778,#e0a93a);color:#2a1a04;font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
.intro{margin-top:14px;max-width:560px;font-size:18px;line-height:1.45;color:#d6dcf2}
main{padding:0 60px 10px;display:flex;flex-direction:column;gap:34px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.sh{display:flex;align-items:baseline;gap:14px;margin-bottom:16px}
.sh h2{font-size:25px;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#fff;white-space:nowrap}
.stag{font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#8992b8;white-space:nowrap}
.rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(140,155,210,.45),rgba(140,155,210,0));transform:translateY(-6px)}
.grid{display:grid;gap:18px}
.card{position:relative;border-radius:14px;background:linear-gradient(180deg,#1b2449 0%,#151c3b 100%);border:1px solid rgba(120,140,220,.22);box-shadow:0 10px 24px rgba(0,0,0,.3);overflow:hidden}
.muted{font-size:14px;line-height:1.5;color:#aab3d6}.muted b{color:#fff}
.eyebrow{font-size:11px;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:#f3c75a}
.meta{margin-top:3px;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#a99cf0}
.meta i{font-style:normal;color:#6f78a6;margin:0 6px}
.pill{display:inline-block;margin-left:10px;padding:2px 7px;border-radius:4px;border:1px solid rgba(243,199,90,.6);color:#f3c75a;font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;vertical-align:4px}
img.round{border-radius:50%!important}
.noart{background:#0f1530}
/* highlights */
.hl{min-height:168px;padding:26px 24px}
.hlart{position:absolute;right:-10px;top:0;height:100%;width:52%;object-fit:cover;-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 55%);mask-image:linear-gradient(90deg,transparent 0%,#000 55%);opacity:.95}
.hltxt{position:relative;max-width:62%}
.big{font-size:58px;font-weight:900;line-height:1;background:linear-gradient(180deg,#fff1b8,#f3c75a 55%,#c48a26);-webkit-background-clip:text;background-clip:text;color:transparent}
.hltitle{margin-top:10px;font-size:21px;font-weight:700;color:#fff}
.hl .muted{margin-top:6px}
/* feature */
.feat{display:flex;align-items:center;gap:30px;padding:30px 30px}
.featwrap{background:radial-gradient(600px 260px at 90% 20%,rgba(90,110,220,.25),transparent 70%),linear-gradient(180deg,#1d2a5c,#151d42);border-color:rgba(130,150,255,.4)}
.featart.cardshape{width:200px;height:auto;max-height:310px;object-fit:contain;border:0;border-radius:0;box-shadow:none;filter:drop-shadow(0 14px 24px rgba(0,0,0,.55))}
.shots{display:grid;gap:14px;padding:0 30px 30px}
.shot{position:relative;margin:0;min-height:0;border-radius:10px;overflow:hidden;border:1px solid rgba(243,199,90,.35);box-shadow:0 10px 24px rgba(0,0,0,.45)}
.shot img{width:100%;height:100%;object-fit:cover;object-position:top left;display:block}
.shot figcaption{position:absolute;left:0;right:0;bottom:0;padding:22px 14px 10px;background:linear-gradient(180deg,transparent,rgba(8,12,30,.92));font-size:13px;font-weight:700;color:#fff}
.featart{order:2;flex:none;width:190px;height:190px;object-fit:cover;border-radius:16px;border:1px solid rgba(243,199,90,.45);box-shadow:0 12px 30px rgba(0,0,0,.45)}
.feattxt{flex:1;min-width:0}
.feattitle{margin-top:6px;font-size:40px;font-weight:900;letter-spacing:.01em;color:#fff;line-height:1.05}
.featbody{margin-top:10px;font-size:16px;line-height:1.5;color:#d6dcf2}.featbody b{color:#fff}
.frows{display:grid;grid-template-columns:auto 1fr;gap:8px 18px;margin-top:16px;font-size:14.5px;color:#d6dcf2;line-height:1.4}
.frows b{color:#fff}.frl{color:#f3c75a;font-weight:800}
/* balance */
.bal{padding:0}
.bhead{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid rgba(120,140,220,.18)}
.bhead.up{background:linear-gradient(90deg,rgba(60,180,110,.22),rgba(60,180,110,.04))}
.bhead.down{background:linear-gradient(90deg,rgba(230,70,90,.22),rgba(230,70,90,.04))}
.bhead.gold{background:linear-gradient(90deg,rgba(243,199,90,.18),rgba(243,199,90,.03))}
.bicon{width:22px;height:22px;border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#0c1229}
.bicon.up{background:#55d98a}.bicon.down{background:#ff5f6d}.bicon.gold{background:#f3c75a}
.blabel{font-size:17px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.blabel.up{color:#55d98a}.blabel.down{color:#ff5f6d}.blabel.gold{color:#f3c75a}
.bcount{margin-left:auto;font-size:10.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#8992b8}
.brow{display:flex;align-items:center;gap:14px;padding:14px 20px;border-bottom:1px solid rgba(120,140,220,.12)}
.brow:last-child{border-bottom:0}
.bart{flex:none;width:58px;height:58px;object-fit:cover;border-radius:10px;border:1px solid rgba(243,199,90,.35);box-shadow:0 4px 10px rgba(0,0,0,.4)}
.btxt{flex:1;min-width:0}
.bname{font-size:17px;font-weight:800;color:#fff}
.bdesc{margin-top:4px;font-size:12.5px;line-height:1.4;color:#aab3d6}.bdesc b{color:#fff}
.bnum{flex:none;text-align:right;max-width:44%}
.chg{display:flex;align-items:baseline;justify-content:flex-end;gap:7px;white-space:nowrap}
.was{font-size:16px;color:#8f98bf}.arr{font-size:14px;color:#8f98bf}
.now{font-size:24px;font-weight:900}.now.solo{font-size:22px}.now.up{color:#55d98a}.now.down{color:#ff5f6d}.now.gold{color:#f3c75a}
.unit{margin-top:3px;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#8992b8}
/* rule cards */
.rc{padding:24px 24px}
.rctitle{margin-top:6px;font-size:22px;font-weight:800;color:#fff}
.rc>.muted{margin-top:8px}
.rrows{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.rr{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;border-radius:8px;background:rgba(10,15,36,.55);border:1px solid rgba(120,140,220,.14)}
.rrl{font-size:13.5px;color:#aab3d6}.rrv{display:flex;align-items:baseline;gap:8px;font-size:15px;color:#fff}
.rrv s{color:#8f98bf}.rrv b.up{font-size:18px;color:#55d98a;font-weight:900}
.rcart{display:flex;align-items:center;gap:16px;margin-top:16px}
.rcimg{flex:none;width:80px;height:80px;object-fit:cover;border-radius:10px;border:1px solid rgba(243,199,90,.35)}
.kw{display:inline-block;margin-bottom:6px;padding:3px 9px;border-radius:999px;background:rgba(60,80,200,.5);border:1px solid rgba(140,160,255,.6);font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#fff}
/* cards */
.cc{display:flex;gap:18px;padding:18px 20px;align-items:flex-start}
.ccart{flex:none;width:96px;height:96px;object-fit:cover;border-radius:12px;border:1px solid rgba(243,199,90,.4);box-shadow:0 6px 14px rgba(0,0,0,.4)}
.cctxt{min-width:0}.ccbody{margin-top:6px;font-size:14px;line-height:1.5;color:#c9d0ee}.ccbody b{color:#fff}
/* tiles */
.tile{padding:18px 16px}
.ticon{font-size:20px;color:#f3c75a;line-height:1}
.ttitle{margin-top:10px;font-size:14.5px;font-weight:800;color:#fff}
.tbody{margin-top:5px;font-size:12px;line-height:1.45;color:#aab3d6}.tbody b{color:#fff}
/* art showcase */
.show{height:200px}
.show img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.show::after{content:'';position:absolute;inset:40% 0 0;background:linear-gradient(180deg,transparent,rgba(8,12,30,.92))}
.showtxt{position:absolute;left:18px;bottom:14px;z-index:1}
.showname{font-size:20px;font-weight:800;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.6)}
/* removed */
.rm{text-align:center}
.rmart{position:relative;height:136px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,95,109,.45)}
.rmart img{width:100%;height:100%;object-fit:cover;filter:grayscale(1) brightness(.6)}
.stamp{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-12deg);padding:5px 16px;border:3px solid #ff5f6d;border-radius:8px;color:#ff5f6d;font-size:21px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;background:rgba(40,8,16,.55)}
.rmname{margin-top:10px;font-size:15px;font-weight:800;color:#fff}
.fineline{margin:4px 60px 0;font-size:13px;line-height:1.5;color:#aab3d6}.fineline b{color:#fff}
.close{display:flex;align-items:center;justify-content:space-between;margin:26px 60px 0;padding:22px 0 40px;border-top:1px solid rgba(140,155,210,.3)}
.close .brand{font-size:14px}.close .brand img{width:22px;height:22px}
.close span{font-size:12.5px;color:#aab3d6}
</style></head><body>
<header class="hero"><div class="bg"></div><div class="shade"></div>
<div class="brand"><img src="${dataUri(LOGO)}" alt="">ASCENT</div>
<h1>PATCH NOTES</h1>
<div class="dateline"><b>${esc(spec.date)}</b>${spec.pill ? `<span class="dpill">${esc(spec.pill)}</span>` : ''}</div>
${spec.intro ? `<div class="intro">${rich(spec.intro, false)}</div>` : ''}
</header>
<main>${blocks.join('')}</main>
${spec.footer ? `<div class="fineline" style="margin-top:30px">${rich(spec.footer)}</div>` : ''}
<div class="close"><div class="brand"><img src="${dataUri(LOGO)}" alt="">ASCENT</div><span>Thanks for playing.</span></div>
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
const W = spec.width ?? 1200;
const page = await browser.newPage({ viewport: { width: W, height: 1000 }, deviceScaleFactor: 2.5 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => (document as any).fonts.ready);
const H = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
await page.screenshot({ path: resolve(out, 'patch-notes.png'), fullPage: true });
await page.pdf({ path: resolve(out, 'patch-notes.pdf'), width: `${W}px`, height: `${H + 2}px`, printBackground: true, pageRanges: '1' });
await browser.close();

for (const w of warnings) console.warn('warning:', w);
console.log(`Wrote ${W}x${H} sheet to ${out}\n  patch-notes.pdf\n  patch-notes.png\n  patch-notes.html`);
