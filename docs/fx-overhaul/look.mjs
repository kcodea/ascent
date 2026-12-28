// Boots the game to a shop with minions on the board, in a hidden browser, then runs a script's default(page, { ev, wait, sleep, out, g }).
// node docs/fx-overhaul/look.mjs <out folder> <script.mjs>. Needs a dev server of THIS checkout: VITE_PERF_BENCH=1 npx vite --port 5391 (in apps/web).
import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const out = process.argv[2]; const mod = await import(pathToFileURL(path.resolve(process.argv[3])).href);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)));
await page.route('**/*', (r) => { const u = new URL(r.request().url()); return ['127.0.0.1', 'localhost'].includes(u.hostname) || u.protocol === 'data:' || u.protocol === 'blob:' ? r.continue() : r.abort(); });
const ev = (s, a) => page.evaluate(s, a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (s, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(s).catch(() => false)) return true; await sleep(100); } console.log('TIMEOUT', s.slice(0, 80)); return false; };
const g = 'window.__bench.store.getState()';
try {
  await page.goto(`http://127.0.0.1:${process.env.PORT || 5391}/?popin=0`, { timeout: 120000 });
  await wait(`!!window.__bench && !document.getElementById('bootsplash')`, 150000);
  await sleep(800);
  await ev(`(() => { const s = ${g}; s.startPractice(); s.setPracticeDraft({ godMode: false, opponents: 'bots', botDifficulty: 10, health: 'unlimited', timeMult: 0, heroes: 'all', tribes: ['dwarf', 'dragon', 'beast', 'undead'] }); })()`);
  await sleep(500); await ev(`${g}.confirmPracticeSetup()`);
  await wait(`(${g}.heroChoices || []).length > 0`, 20000);
  await ev(`window.__bench.store.setState({ pendingSeed: 424242 })`); await sleep(2000);
  await ev(`${g}.pickHero((${g}.heroChoices || [])[0])`);
  for (let i = 0; i < 20; i++) { const h = await page.$('.hsc-start'); if (h) { await h.click({ timeout: 2000 }).catch(() => {}); break; } await sleep(400); }
  await wait(`document.querySelectorAll('[data-zone=tavern] .card[data-uid]').length > 0`, 45000);
  await sleep(2500);
  await ev(`(async () => { const st = window.__bench.store, S = () => st.getState(); st.setState((s) => ({ run: { ...s.run, embers: 40 } }));
    for (let i = 0; i < 3; i++) { const o = S().run.shop?.[0]; if (o) S().dispatch({ type: 'buy', index: 0, uid: o.uid }); await new Promise(r => setTimeout(r, 200)); const h = S().run.hand?.[0]; if (h) S().dispatch({ type: 'play', uid: h.uid, index: 0 }); await new Promise(r => setTimeout(r, 200)); } st.setState((s) => ({ run: { ...s.run, embers: 40 } })); S().dispatch({ type: 'roll' }); })()`);
  await sleep(2500);
  await ev(`(() => { for (const e of document.querySelectorAll('body *')) if (e.childElementCount < 40 && /OFFENDERS/i.test(e.textContent) && getComputedStyle(e).position === 'fixed') e.style.display = 'none'; })()`);
  await mod.default(page, { ev, wait, sleep, out, g });
} finally { await b.close(); }
