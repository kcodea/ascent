#!/usr/bin/env node
/**
 * CLATTER CAPTURE: pictures of the hit clatter (R-HIT-CLATTER-01) without playing a game.
 *
 * Opens the DEV Clatter Lab (`?clatterlab=1`, packages/ui/src/hitClatter/clatterLab.tsx) in headless Chrome at
 * 1920 x 1080 and writes, per damage amount:
 *   strip-<amount>.png   the lab's contact sheet: twelve copies of one card frozen along the same clatter
 *   live-<amount>.png    real frames of one hit (a CDP screencast), cropped to the two rows, in a grid, each cell
 *                        labelled with its ms after the hit
 *   live-<amount>-zoom.png   the same frames at full size around the struck card, its neighbours and the attacker
 *   bare-<amount>-zoom.png   the same hit with the contact effects off (the clatter alone), full size
 *   board.png            the lab at rest
 * plus live-2000-cleave(.png, -zoom.png): a 2,000 cleave that kills.
 *
 * Usage: node scripts/clatter-capture.mjs [--out dir] [--url http://...] [--amounts 20,100,300,2000] [--headed]
 *   --url    reuse a running dev server (its origin); otherwise a Vite dev server for apps/web is started on a free
 *            port from this checkout and stopped at the end
 *   --out    default .perf-gauntlet/clatter-capture/<timestamp>/ (git-ignored)
 * CHROME_PATH picks the browser (default: the installed Chrome, as scripts/perf-gauntlet.mjs finds it).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(`--${k}`);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = path.resolve(arg('out', path.join(ROOT, '.perf-gauntlet', 'clatter-capture', stamp)));
const AMOUNTS = arg('amounts', '20,100,300,2000').split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0);
const W = 1920, H = 1080;
/** How long one hit is filmed (ms), and how many frames a sheet holds at most. */
const FILM_MS = 1100;
/** The times (ms after the hit) a sheet shows: dense through the blow, sparse through the ring-out. */
const SHEET_TIMES = [0, 16, 33, 50, 66, 83, 100, 133, 166, 200, 250, 300, 366, 433, 500, 600, 700, 800, 950, 1100];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
  const hit = c.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('No Chrome found: set CHROME_PATH.');
  return hit;
}

const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
});

/** A Vite dev server for apps/web from THIS checkout. Returns its origin and a stop function. */
async function startDevServer() {
  const port = await freePort();
  const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: path.join(ROOT, 'apps', 'web'), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' },
  });
  let tail = '';
  const keep = (b) => { tail = (tail + b.toString()).slice(-2000); };
  proc.stdout.on('data', keep);
  proc.stderr.on('data', keep);
  let exited = false;
  proc.once('exit', () => { exited = true; });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) {
    if (exited) throw new Error(`the dev server exited:\n${tail}`);
    try { if ((await fetch(origin)).ok) return { origin, stop: () => { try { proc.kill(); } catch { /* gone */ } } }; } catch { /* not up yet */ }
    await sleep(250);
  }
  proc.kill();
  throw new Error(`the dev server did not answer on ${origin}:\n${tail}`);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (text, w) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="30"><rect width="${w}" height="30" fill="#000" fill-opacity="0.72"/>`
  + `<text x="10" y="21" font-family="Consolas, monospace" font-size="18" font-weight="700" fill="#ffe9a8">${esc(text)}</text></svg>`);

/** Films one hit: screencast frames from just before `run` to FILM_MS (+ extra) after it, as [{ ms, data }]. */
async function film(page, cdp, run, extraMs = 0) {
  const frames = [];
  const onFrame = (f) => {
    frames.push({ at: f.metadata.timestamp * 1000, data: Buffer.from(f.data, 'base64') });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  await sleep(200);
  // The hit's wall-clock time, read in the page in the same task that fires it.
  const t0 = await page.evaluate(`(() => { const t = performance.timeOrigin + performance.now(); ${run}; return t; })()`);
  await sleep(FILM_MS + extraMs + 150);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  return frames.map((f) => ({ ms: Math.round(f.at - t0), data: f.data })).filter((f) => f.ms >= -40 && f.ms <= FILM_MS + extraMs);
}

/** A grid of the frames nearest SHEET_TIMES (+ a few past the end for a longer film), each cropped to `crop` and
 *  labelled with its real time. `cellW` is the width one cell is drawn at. */
async function sheet(frames, crop, title, file, cols, cellW) {
  const last = frames.length ? frames[frames.length - 1].ms : 0;
  const times = [...SHEET_TIMES];
  for (let t = 1250; t <= last; t += 150) times.push(t);
  const picked = [...new Set(times.map((t) => frames.reduce((best, f) => (!best || Math.abs(f.ms - t) < Math.abs(best.ms - t) ? f : best), null)))].filter(Boolean);
  const cellH = Math.round((cellW * crop.height) / crop.width);
  const rows = Math.ceil(picked.length / cols);
  const head = 34;
  const cells = await Promise.all(picked.map(async (f, i) => ({
    input: await sharp(f.data).extract(crop).resize(cellW, cellH).composite([{ input: label(`${f.ms} ms`, 130), left: 0, top: 0 }]).png().toBuffer(),
    left: (i % cols) * (cellW + 4), top: head + Math.floor(i / cols) * (cellH + 4),
  })));
  const width = cols * (cellW + 4) - 4;
  await sharp({ create: { width, height: head + rows * (cellH + 4) - 4, channels: 3, background: '#101010' } })
    .composite([{ input: label(`${title} · ${frames.length} frames filmed, ${picked.length} shown`, width), left: 0, top: 0 }, ...cells])
    .png().toFile(file);
}

let server = null;
let browser = null;
run: try {
  fs.mkdirSync(OUT, { recursive: true });
  let origin = arg('url', '');
  if (!origin) {
    log('starting the dev server ...');
    server = await startDevServer();
    origin = server.origin;
  }
  const url = new URL(origin);
  url.searchParams.set('clatterlab', '1');
  browser = await chromium.launch({
    executablePath: chromePath(), headless: !flag('headed'),
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--mute-audio',
      '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  // --dials '{"puffScale":0}': start with these Hit Clatter dials (the tuner's own saved-dials key, DEV only).
  if (arg('dials', '')) await page.addInitScript(`localStorage.setItem('ascent.hitClatter', ${JSON.stringify(arg('dials', ''))})`);
  log(`opening ${url.href}`);
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('window.__clatterLab && window.__clatterLab.ready === true', null, { timeout: 240000 });
  await page.waitForFunction('!document.getElementById("bootsplash")', null, { timeout: 240000 });
  /** Every picture in the lab loaded and decoded, then a moment for fonts and the FX warm-up. */
  const settle = async (ms = 500) => {
    await page.evaluate(`Promise.all([...document.querySelectorAll('.clatterlab img')].map((i) => i.complete ? (i.decode ? i.decode().catch(() => {}) : 0) : new Promise((r) => { i.onload = i.onerror = r; })))`);
    await sleep(ms);
  };
  // The DEV perf readout sits over the board's left edge: out of the pictures.
  await page.addStyleTag({ content: '.perfhud{display:none !important}' });
  await settle(2500);
  await page.screenshot({ path: path.join(OUT, 'board.png') });
  const cdp = await page.context().newCDPSession(page);

  // --perf: what the clatter costs. The same volley of massive hits (one every 350 ms, cleaves included) with the
  // clatter ON and with it OFF (reduced motion: no clatter, the old squash), judged on main-thread work per second
  // (CDP, display-independent) and on the rAF intervals. A dev-server build, so read the two against each other.
  if (flag('perf')) {
    await cdp.send('Performance.enable');
    if (arg('css', '')) await page.addStyleTag({ content: arg('css', '') });
    if (arg('eval', '')) await page.evaluate(arg('eval', ''));
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const volley = async (label, reduced) => {
      if (!flag('steady')) await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await page.evaluate('window.__clatterLab.clear()');
      await settle(600);
      const before = await metrics();
      const dts = await page.evaluate(`new Promise((done) => {
        const dts = []; let last = performance.now(); let n = 0; const t0 = last;
        window.__loaf = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__loaf.push({ at: Math.round(e.startTime - t0), dur: Math.round(e.duration), block: Math.round(e.blockingDuration), render: Math.round(e.startTime + e.duration - e.renderStart), style: Math.round(e.startTime + e.duration - e.styleAndLayoutStart), scripts: e.scripts.map((x) => Math.round(x.duration) + 'ms ' + x.invokerType + ' ' + (x.sourceFunctionName || x.invoker) + ' ' + (x.sourceURL || '').split('/').slice(-2).join('/').split('?')[0]) }); }).observe({ type: 'long-animation-frame', buffered: false }); } catch {}
        const hit = () => { window.__clatterLab.hit(2000, { target: 1 + (n % 5), from: 1 + ((n * 3) % 5), cleave: n % 3 === 0 }); n++; };
        hit(); const iv = setInterval(hit, 350);
        const tick = (t) => { dts.push(t - last); last = t; if (t - t0 < 8400) requestAnimationFrame(tick); else { clearInterval(iv); done(dts); } };
        requestAnimationFrame(tick);
      })`);
      const after = await metrics();
      for (const e of await page.evaluate('window.__loaf')) log(`   LoAF @${e.at} ${e.dur}ms (render ${e.render}, style+layout ${e.style}) ${e.scripts.join(' | ')}`);
      { let at = 0; const slow = []; for (const d of dts) { at += d; if (d > 8) slow.push(`${d.toFixed(0)}ms@${at.toFixed(0)}`); } if (slow.length) log(`   slow frames: ${slow.join(' ')}`); }
      const sorted = [...dts].sort((x, y) => x - y);
      const q = (f) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * f))];
      const secs = 8.4;
      const per = (k) => (((after[k] - before[k]) * 1000) / secs).toFixed(1);
      log(`${label}: frames ${dts.length}  median ${q(0.5).toFixed(2)} ms  p95 ${q(0.95).toFixed(2)}  p99 ${q(0.99).toFixed(2)}  worst ${sorted[sorted.length - 1].toFixed(2)}  >8ms ${dts.filter((d) => d > 8).length}  >16ms ${dts.filter((d) => d > 16).length}  |  per second: task ${per('TaskDuration')} ms, script ${per('ScriptDuration')}, style ${per('RecalcStyleDuration')}, layout ${per('LayoutDuration')}`);
    };
    if (flag('steady')) { for (let k = 1; k <= 5; k++) await volley(`clatter ON  ${k}`, false); break run; }
    await volley('warm-up      ', false);
    await volley('clatter OFF  ', true);
    await volley('clatter ON   ', false);
    await volley('clatter OFF 2', true);
    await volley('clatter ON  2', false);
    break run;
  }

  /** Page px around the lab units `pick` keeps, plus room for a tilted card. */
  const cropOf = (pick, pad) => page.evaluate(`(() => {
    const r = [...document.querySelectorAll('.clatterlab .unit')].filter((u) => (${pick})(u.getAttribute('data-uid'))).map((u) => u.getBoundingClientRect());
    const l = Math.min(...r.map((x) => x.left)), t = Math.min(...r.map((x) => x.top));
    const rt = Math.max(...r.map((x) => x.right)), b = Math.max(...r.map((x) => x.bottom));
    const left = Math.max(0, Math.floor(l - ${pad})), top = Math.max(0, Math.floor(t - ${pad}));
    return { left, top, width: Math.min(${W}, Math.ceil(rt + ${pad})) - left, height: Math.min(${H}, Math.ceil(b + ${pad})) - top };
  })()`);
  /** Both rows; and the struck card with its two neighbours over the attacker, at full size. */
  const crop = await cropOf('() => true', 90);
  const zoom = await cropOf('(uid) => ["e2", "e3", "e4", "p2", "p3", "p4"].includes(uid)', 50);
  const sheets = async (frames, title, name) => {
    await sheet(frames, crop, title, path.join(OUT, `${name}.png`), 4, 720);
    await sheet(frames, zoom, `${title} · the struck card, its neighbours and the attacker, full size`, path.join(OUT, `${name}-zoom.png`), 5, zoom.width);
  };

  for (const amount of AMOUNTS) {
    await page.evaluate(`window.__clatterLab.strip(${amount})`);
    await settle(400);
    await page.screenshot({ path: path.join(OUT, `strip-${amount}.png`) });
    await page.evaluate('window.__clatterLab.clear()');
    await settle(500);
    const frames = await film(page, cdp, `window.__clatterLab.hit(${amount})`);
    await sheets(frames, `hit(${amount})`, `live-${amount}`);
    await page.evaluate('window.__clatterLab.clear()');
    await settle(500);
    const bare = await film(page, cdp, `window.__clatterLab.hit(${amount}, { fx: false })`);
    await sheet(bare, zoom, `hit(${amount}, { fx: false }) · the clatter alone, full size`, path.join(OUT, `bare-${amount}-zoom.png`), 5, zoom.width);
    log(`  ${amount}: strip-${amount}.png, live-${amount}.png, live-${amount}-zoom.png (${frames.length} frames)`);
  }
  await page.evaluate('window.__clatterLab.clear()');
  await settle(500);
  const frames = await film(page, cdp, 'window.__clatterLab.hit(2000, { cleave: true, kill: true })', 500);
  await sheets(frames, 'hit(2000, { cleave: true, kill: true })', 'live-2000-cleave');
  log(`  2000 cleave + kill: live-2000-cleave.png, live-2000-cleave-zoom.png (${frames.length} frames)`);
  if (errors.length) log(`page errors (${errors.length}):\n  ${[...new Set(errors)].slice(0, 8).join('\n  ')}`);
  log(`\nclatter capture written to ${OUT}`);
} catch (e) {
  console.error(e instanceof Error ? e.stack : e);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { /* closed */ }
  server?.stop();
}
