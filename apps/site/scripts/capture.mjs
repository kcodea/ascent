// Records the landing page's captures from the game's own dev server.
//   node apps/site/scripts/capture.mjs <slot> [<slot> ...]     (or "all")
// It starts the game dev server itself (no backend address, and the browser is blocked from anything but this
// machine), drives a fresh guest player to each moment, records the screen, then crops and encodes with ffmpeg into
// apps/site/public/captures/<slot>.{jpg,webm,mp4}. Nothing here ships: it is a dev tool.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import { ROUTINES } from './captureRoutines.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const OUT = path.resolve(HERE, '../public/captures');
const RAW = process.env.CAPTURE_RAW || path.join(os.tmpdir(), 'ascent-site-captures');
const PORT = Number(process.env.CAPTURE_PORT || 5311);
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const VIEW = { width: 1920, height: 1080 };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  // No backend: an empty address makes the game run as an offline guest.
  process.env.VITE_SUPABASE_URL = process.env.CAPTURE_BACKEND || '';
  process.env.VITE_SUPABASE_ANON_KEY = process.env.CAPTURE_BACKEND_KEY || ''; // only career-chart sets it (a dead local address)
  const { createServer } = await import('vite');
  const server = await createServer({
    root: path.join(REPO, 'apps/web'),
    configFile: path.join(REPO, 'apps/web/vite.config.ts'),
    server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false },
    logLevel: 'warn',
  });
  await server.listen();
  return server;
}

const INIT = () => {
  try {
    localStorage.setItem('ascent.perf', '0');
    localStorage.setItem('ascent.tutorial.v1', JSON.stringify({ version: 1, courses: { 'learn-ascent': { courseId: 'learn-ascent', courseVersion: 1, status: 'skipped' } }, lessons: {}, hintsSeen: [] }));
    localStorage.setItem('ascent.ancientsPrompt.seen', '1');
    localStorage.setItem('ascent.lobbyRevealOn', 'off');
    if (!localStorage.getItem('ascent.playername')) localStorage.setItem('ascent.playername', 'Wayfarer');
  } catch { /* storage blocked: the page still loads */ }
  // Watch the page's own frame clock, so a freeze in the game can be told apart from a freeze in the recording.
  window.__gaps = []; let last = performance.now();
  const tick = (t) => { if (t - last > 50) window.__gaps.push([Date.now(), Math.round(t - last)]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  // Dev-only corner controls stay out of frame, and the pointer (which a screen recording does not include) is drawn.
  const boot = () => {
    const st = document.createElement('style');
    st.textContent = '.devmenu-btn, .version, .ph-devtools { visibility: hidden !important; } #cap-cursor { position: fixed; left: 0; top: 0; width: 44px; height: 44px; z-index: 2147483647; pointer-events: none; opacity: 0; will-change: transform; }';
    document.head.append(st);
    const c = document.createElement('img');
    c.id = 'cap-cursor';
    c.src = '/cursors/gauntlet_open.svg';
    c.decoding = 'sync';
    document.documentElement.append(c);
    // A full-screen veil too faint to see (about 1/255 of black) whose opacity changes every frame. Chrome's screen
    // recorder follows whichever area of the page is animating and pauses for a quarter of a second each time that
    // area changes, which shows in a clip as a freeze. With the whole screen changing on every frame it never re-aims.
    const veil = document.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:rgb(0 0 0 / 0.008)';
    document.documentElement.append(veil);
    let flip = false;
    const beat = () => { flip = !flip; veil.style.opacity = flip ? '1' : '0.5'; requestAnimationFrame(beat); };
    requestAnimationFrame(beat);
    window.addEventListener('mousemove', (e) => { c.style.opacity = '1'; c.style.transform = 'translate(' + (e.clientX - 6) + 'px,' + (e.clientY - 2) + 'px)'; }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
};

/** A fresh guest player. `record` turns on the screen recording for this context. */
async function openPlayer(browser, slot, { record = true, query = '' } = {}) {
  const dir = path.join(RAW, slot);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: VIEW });
  await ctx.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname), (r) => r.abort());
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await page.goto(`http://127.0.0.1:${PORT}/${query}`, { waitUntil: 'commit', timeout: 180000 });
  await page.waitForFunction(() => !!window.useGame && !document.querySelector('#bootsplash') && document.querySelectorAll('.ph-navhost .ph-navtab').length > 3, null, { timeout: 180000, polling: 250 });
  // Screen recording: the browser hands over a frame each time the picture changes; ffmpeg stitches them later.
  const frames = [];
  const writes = [];
  let n = 0;
  if (record) {
    const cdp = await ctx.newCDPSession(page);
    cdp.on('Page.screencastFrame', (f) => {
      const file = path.join(dir, `f${String(n++).padStart(6, '0')}.jpg`);
      // Acknowledge first, and save without blocking: the browser holds back new frames until the last is acknowledged.
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
      writes.push(fs.promises.writeFile(file, Buffer.from(f.data, 'base64')));
      // The browser stamps each frame with when it was drawn, which is steadier than when it reaches us.
      const drawn = (f.metadata?.timestamp ?? 0) * 1000;
      frames.push({ file, t: Math.abs(drawn - Date.now()) < 5000 ? drawn : Date.now() });
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
  }
  const gpu = page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'no webgl'; }).catch(() => 'unknown');
  const p = {
    ctx, page, dir, errs, slot, frames, writes, t0, gpu,
    /** Seconds since the recording began: use for the clip's start and end. */
    now: () => (Date.now() - t0) / 1000,
    shot: async (name) => { const file = path.join(dir, `${name}.png`); await page.screenshot({ path: file }); return file; },
    /** A look at where a routine has got to. Off unless CAPTURE_SHOTS=1: a screenshot stalls the recording for about a
     *  quarter of a second, which shows in the clip as a freeze. */
    debugShot: async (name) => (process.env.CAPTURE_SHOTS ? p.shot(name) : undefined),
    ev: (fn, arg) => page.evaluate(fn, arg),
  };
  return p;
}

/** How evenly the frames arrived: count, average rate, and the gaps between frames (ms). */
function frameStats(p, cut) {
  const fr = cut && cut.end > cut.start ? p.frames.filter((f) => f.t >= p.t0 + cut.start * 1000 && f.t <= p.t0 + cut.end * 1000) : p.frames;
  const d = fr.slice(1).map((f, i) => f.t - fr[i].t).sort((x, y) => x - y);
  if (!d.length) return 'no frames';
  const q = (k) => d[Math.min(d.length - 1, Math.floor(d.length * k))];
  const secs = (fr[fr.length - 1].t - fr[0].t) / 1000;
  return 'frames ' + fr.length + ', ' + (fr.length / secs).toFixed(1) + ' fps avg, gap ms p50 ' + q(0.5).toFixed(0) + ' p90 ' + q(0.9).toFixed(0) + ' p99 ' + q(0.99).toFixed(0) + ' max ' + d[d.length - 1].toFixed(0);
}

function ff(args) {
  const r = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr || r.error?.message}`);
}

/** Turn the saved frames into one constant-rate file ffmpeg can cut (each frame is held until the next one). */
function stitch(p) {
  const list = path.join(p.dir, 'frames.txt');
  const lines = [];
  p.frames.forEach((f, i) => {
    const next = p.frames[i + 1];
    lines.push(`file '${f.file.split(path.sep).join('/')}'`, `duration ${(((next ? next.t : f.t + 40) - f.t) / 1000).toFixed(3)}`);
  });
  // The first frame is not at t0: pad so clip times measured from t0 line up.
  const lead = p.frames.length ? (p.frames[0].t - p.t0) / 1000 : 0;
  fs.writeFileSync(list, lines.join('\n') + '\n');
  const raw = path.join(p.dir, 'raw.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `tpad=start_duration=${lead.toFixed(3)}:start_mode=clone,fps=60`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', raw]);
  return raw;
}

/** Cut [start, end] seconds, crop to {x,y,w,h} (source pixels), scale to at most 1280 wide, write jpg + webm + mp4. */
/** `squeeze` raises both encoders' quality factor (smaller files): for a long, busy clip that would otherwise be too heavy. */
function encode(slot, raw, { start, end, crop, still, png, width = 1280, share, then, squeeze = 0 }) {
  const crfWebm = String(36 + squeeze);
  const crfMp4 = String(26 + squeeze);
  const c = crop ?? { x: 0, y: 0, w: VIEW.width, h: VIEW.height };
  const outW = Math.min(width, c.w) & ~1;
  const outH = Math.round((outW * c.h) / c.w) & ~1;
  const vf = `crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${outW}:${outH}:flags=lanczos`;
  const cut = ['-ss', String(start), '-t', String(end - start), '-i', raw];
  const base = path.join(OUT, slot);
  // A still-only slot is cut from a screenshot, not from the recording.
  if (png) { ff(['-i', png, '-frames:v', '1', '-vf', vf, '-q:v', '5', `${base}.jpg`]); return; }
  ff(['-ss', String(still ?? start), '-i', raw, '-frames:v', '1', '-vf', vf, '-q:v', squeeze ? '8' : '5', `${base}.jpg`]);
  // The social share card (1200x630) is cut from the same moment, full frame.
  if (share) ff(['-ss', String(still ?? start), '-i', raw, '-frames:v', '1', '-vf', 'crop=1920:1008:0:36,scale=1200:630:flags=lanczos', '-q:v', '5', path.resolve(OUT, '../share.jpg')]);
  if (end <= start) return;
  // "then" switches to a second framing part-way through (a cut to a wider view), at the same output size.
  if (then) {
    const t = then.crop;
    const part = (a, b, k, tag) => `[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS,crop=${k.w}:${k.h}:${k.x}:${k.y},scale=${outW}:${outH}:flags=lanczos,setsar=1,fps=60[${tag}]`;
    const graph = `${part(start, then.at, c, 'a')};${part(then.at, end, t, 'b')};[a][b]concat=n=2:v=1:a=0[v]`;
    const src = ['-i', raw, '-an', '-filter_complex', graph, '-map', '[v]'];
    ff([...src, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', crfWebm, '-row-mt', '1', `${base}.webm`]);
    ff([...src, '-c:v', 'libx264', '-preset', 'slow', '-crf', crfMp4, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${base}.mp4`]);
    return;
  }
  ff([...cut, '-an', '-vf', `${vf},fps=60`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', crfWebm, '-row-mt', '1', `${base}.webm`]);
  ff([...cut, '-an', '-vf', `${vf},fps=60`, '-c:v', 'libx264', '-preset', 'slow', '-crf', crfMp4, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${base}.mp4`]);
}

/** Pauses of this script itself (ms epoch, length): if it stalls, frames go unacknowledged and the browser stops sending. */
const LAGS = [];
{ let last = Date.now(); setInterval(() => { const n = Date.now(); if (n - last > 60) LAGS.push([n, n - last - 10]); last = n; }, 10).unref(); }

async function main() {
  const asked = process.argv.slice(2);
  const slots = asked.includes('all') ? Object.keys(ROUTINES) : asked;
  if (!slots.length || slots.some((s) => !ROUTINES[s])) {
    console.error(`usage: capture.mjs <slot>...  slots: ${Object.keys(ROUTINES).join(', ')}, all`);
    process.exit(2);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({ headless: !process.env.CAPTURE_HEADED, executablePath: CHROME, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  let failed = 0;
  for (const slot of slots) {
    const routine = ROUTINES[slot];
    let p;
    try {
      p = await openPlayer(browser, slot, { query: routine.query ?? '' });
      const cut = await routine.run(p);
      const pageGaps = await p.ev(() => window.__gaps).catch(() => []);
      await p.ctx.close();
      await Promise.all(p.writes);
      const raw = stitch(p);
      if (cut && !process.env.CAPTURE_PROBE) encode(routine.out ?? slot, raw, cut);
      if (cut) console.log('NODE-LAGS', slot, LAGS.filter(([t]) => t >= p.t0 + cut.start * 1000 && t <= p.t0 + cut.end * 1000).map(([t, d]) => ((t - p.t0) / 1000 - cut.start).toFixed(1) + 's:' + d + 'ms').join(' ') || 'none');
      if (cut) console.log('PAGE-GAPS', slot, pageGaps.filter(([t]) => t >= p.t0 + cut.start * 1000 && t <= p.t0 + cut.end * 1000).map(([t, d]) => ((t - p.t0) / 1000 - cut.start).toFixed(1) + 's:' + d + 'ms').join(' ') || 'none');
      if (cut) { const fr = p.frames.filter((f) => f.t >= p.t0 + cut.start * 1000 && f.t <= p.t0 + cut.end * 1000); console.log('REC-GAPS', slot, fr.slice(1).map((f, i) => [f.t, f.t - fr[i].t]).filter(([, d]) => d > 50).map(([t, d]) => ((t - p.t0) / 1000 - cut.start).toFixed(1) + 's:' + Math.round(d) + 'ms').join(' ') || 'none'); }
      console.log('STATS', slot, frameStats(p, cut), await p.gpu);
      console.log('OK', slot, JSON.stringify(cut ?? {}), raw, p.errs.length ? `pageerrors: ${p.errs.join(' | ')}` : '');
    } catch (e) {
      failed++;
      console.log('FAIL', slot, e.message.slice(0, 400));
      try { await p?.shot('fail'); await p?.ctx.close(); } catch { /* already closed */ }
    }
  }
  await browser.close();
  await server.close();
  process.exit(failed ? 1 : 0);
}

main();
