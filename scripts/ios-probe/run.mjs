// node scripts/ios-probe/run.mjs <dist> <driver args> : macOS only. Serves the bench build to the simulator app and
// reads the page's real memory (`footprint`) at each mark the in-page driver sends.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFile, spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [, , DIST, ARGS = ''] = process.argv, HERE = path.dirname(fileURLToPath(import.meta.url)), LOCAL = process.argv.includes('--local'), CAP = (+new URLSearchParams(ARGS).get('cap') || 13) * 60000, WHYONLY = ARGS.includes('only=why'), LONG = ARGS.includes('mode=long'), STACKS = ARGS.includes('mode=stacks'), OUT = 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const say0 = console.log; console.log = (...a) => { say0(...a); fs.appendFileSync(`${OUT}/log.txt`, `${new Date().toISOString().slice(11, 19)} ${a.map(String).join(' ')}\n`); };
// A tool that ignores its stop signal must never hold the queue: resolve on our own clock as well.
const sh = (c, a, o = {}) => new Promise((res) => { const ms = o.timeout || 240000; const t = setTimeout(() => { console.log('TOOL STUCK', c, a.join(' ').slice(0, 80)); res('[stuck]'); }, ms + 5000); execFile(c, a, { encoding: 'utf8', timeout: ms, killSignal: 'SIGKILL', maxBuffer: 1 << 28, ...o }, (e, out, err) => { clearTimeout(t); res((out || '') + (e ? `\n[exit ${e.code}] ${err}` : '')); }); });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };
const driver = fs.readFileSync(path.join(HERE, 'driver.js'), 'utf8').replace('PROBE_ARGS', JSON.stringify(ARGS));
const pre = ARGS.includes('diag=') ? `localStorage.setItem('ascent.phonediag.v1',${JSON.stringify(JSON.stringify(Object.fromEntries(new URLSearchParams(ARGS).get('diag').split(',').map((k) => [k, 1]))))});` : '';
const procs = async () => { const o = {}; for (const l of (await sh('ps', ['axo', 'pid=,command='])).split('\n')) { const m = l.match(/^\s*(\d+)\s+(.*)$/); if (!m || !/RuntimeRoot|CoreSimulator/.test(m[2])) continue; if (/WebKit\.WebContent/.test(m[2])) (o.web ||= []).push(m[1]); if (/WebKit\.GPU/.test(m[2])) (o.gpu ||= []).push(m[1]); } return o; };
const MB = (v, u) => +(v * ({ KB: 1 / 1024, MB: 1, GB: 1024, B: 1 / 1048576 }[u])).toFixed(1);
const measure = async (pid) => { const t = await sh('sudo', ['footprint', '-p', pid], { timeout: 90000 }); const o = { cats: {} }; const f = t.match(/Footprint:\s*([\d.]+)\s*(KB|MB|GB)/); if (f) o.mb = MB(+f[1], f[2]); const pk = t.match(/phys_footprint_peak:\s*([\d.]+)\s*(KB|MB|GB)/); if (pk) o.peak = MB(+pk[1], pk[2]);
  for (const l of t.split('\n')) { const m = l.match(/^\s*([\d.]+)\s*(KB|MB|GB|B)\s+([\d.]+)\s*(KB|MB|GB|B)\s+([\d.]+)\s*(KB|MB|GB|B)\s+(\d+)\s+(.+?)\s*$/); if (m && MB(+m[1], m[2]) >= 3) o.cats[m[8]] = MB(+m[1], m[2]); } o.raw = t; return o; };
let peakL = null, nowL = null;
let n = 0, t0 = Date.now(); const rows = [];
let queue = Promise.resolve(); const mark = (...a) => (queue = queue.then(() => mark1(...a)).catch((e) => console.log('MARK', e)));
let stage = 'boot'; const mark1 = async (name, deep, info) => { stage = name; if (LONG) { console.log('MARK', name, JSON.stringify(info)); return; } console.log('MARK', name); const p = LOCAL ? {} : await procs(), id = String(n++).padStart(3, '0'); const row = { t: Math.round((Date.now() - t0) / 1000), name };
  for (const k of ['web', 'gpu']) for (const pid of p[k] || []) { const m = await measure(pid); if (k === 'web' && (m.mb || 0) < 60) continue; row[k] = { mb: m.mb, peak: m.peak, cats: m.cats }; if (deep) { fs.writeFileSync(`${OUT}/${id}-${k}-footprint.txt`, m.raw); fs.writeFileSync(`${OUT}/${id}-${k}-vmmap.txt`, await sh('sudo', ['vmmap', '--summary', pid])); }
    if (deep === 2) fs.writeFileSync(`${OUT}/${id}-${k}-sample.txt`, await sh('sudo', ['sample', pid, '5', '-mayDie']));
    if (STACKS && k === 'web' && deep) { fs.writeFileSync(`${OUT}/${id}-heap.txt`, await sh('sudo', ['heap', '-s', pid], { timeout: 600000 })); fs.writeFileSync(`${OUT}/${id}-history.txt`, await sh('sudo', ['malloc_history', pid, '-callTree'], { timeout: 900000 })); } }
  row.took = Math.round((Date.now() - t0) / 1000) - row.t; row.info = info; row.layers = { now: nowL && { mb: nowL.mb, n: nowL.n }, peak: peakL && { mb: peakL.mb, n: peakL.n, at: peakL.at } }; if (peakL) fs.writeFileSync(`${OUT}/${id}-layers.txt`, `NOW ${nowL.mb} n${nowL.n}\n${nowL.top.join('\n')}\n\nPEAK ${peakL.mb} n${peakL.n} at ${peakL.at}\n${peakL.top.join('\n')}\n`); peakL = null; rows.push(row); console.log(JSON.stringify(row)); fs.writeFileSync(`${OUT}/rows.json`, JSON.stringify(rows));
  if (!LOCAL && /^(menu|forge|r\d fight|first shop)$/.test(name)) await sh('xcrun', ['simctl', 'io', 'booted', 'screenshot', '--type=jpeg', `${OUT}/${id}-${name.replace(/\W+/g, '_')}.jpg`], { timeout: 25000 }); };
let gotWhy; const why = new Promise((r) => (gotWhy = r)); let done; const end = new Promise((r) => (done = r));
let first = true; http.createServer((q, r) => { if (first) { first = false; console.log('first request', q.url); } const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__mark') { mark(u.searchParams.get('name'), +u.searchParams.get('deep'), JSON.parse(u.searchParams.get('info') || '{}')).then(() => r.end('ok')); return; }
  if (u.pathname === '/__layers') { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { r.end(); try { const l = JSON.parse(b); l.at = Math.round((Date.now() - t0) / 1000); nowL = l; if (!peakL || l.mb > peakL.mb) peakL = l; } catch {} }); return; }
  if (u.pathname === '/__log') { console.log('PAGE', Math.round((Date.now() - t0) / 1000), nowL ? `layers ${Math.round(nowL.mb)}MB/${nowL.n}` : '', u.searchParams.get('m')); return r.end(); }
  if (u.pathname === '/__why') { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { console.log('WHY', b); r.end(); if (u.searchParams.get('last')) gotWhy(); }); return; }
  if (u.pathname === '/__died') { console.log('*** THE PAGE WAS KILLED'); r.end(); return done(1); }
  if (u.pathname === '/__done') { r.end(); return done(0); }
  let f = path.join(DIST, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const h = { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-length': fs.statSync(f).size };
  if (f.endsWith('index.html')) { h['content-security-policy'] = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:"; const b = fs.readFileSync(f, 'utf8').replace('<head>', `<head><script>${pre}</script>`).replace('</body>', () => `<script>${driver}</script></body>`); h['content-length'] = Buffer.byteLength(b); r.writeHead(200, h); return r.end(b); }
  const rg = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); if (rg) { const a = +rg[1], z = rg[2] ? +rg[2] : h['content-length'] - 1; r.writeHead(206, { ...h, 'content-length': z - a + 1, 'content-range': `bytes ${a}-${z}/${h['content-length']}` }); return fs.createReadStream(f, { start: a, end: z }).pipe(r); }
  r.writeHead(200, h); fs.createReadStream(f).pipe(r); }).listen(5199, '127.0.0.1');
if (LOCAL) { const c = await end; await queue; process.exit(c); }
const list = JSON.parse(await sh('xcrun', ['simctl', 'list', 'devices', 'available', '-j'])).devices; let dev;
for (const rt of Object.keys(list).filter((k) => /iOS/.test(k)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) for (const want of ['iPhone 16', 'iPhone 17 Pro', 'iPhone 17']) { const d = list[rt].find((x) => x.name === want); if (d) dev = { ...d, rt }; }
console.log('device', dev?.name, dev?.rt); await sh('xcrun', ['simctl', 'boot', dev.udid]); console.log((await sh('xcrun', ['simctl', 'bootstatus', dev.udid], { timeout: 600000 })).split('\n').slice(-3).join(' '));
const app = `${OUT}/Probe.app`; fs.mkdirSync(app, { recursive: true }); fs.copyFileSync(path.join(HERE, 'Info.plist'), `${app}/Info.plist`);
console.log(await sh('xcrun', ['-sdk', 'iphonesimulator', 'swiftc', '-parse-as-library', '-target', 'arm64-apple-ios17.0-simulator', '-o', `${app}/Probe`, path.join(HERE, 'main.swift'), path.join(HERE, 'CrashNotes.swift')])); console.log(await sh('codesign', ['-s', '-', '--force', app]));
console.log(await sh('xcrun', ['simctl', 'install', 'booted', app]), await sh('xcrun', ['simctl', 'launch', 'booted', 'com.kcodea.ascent.probe'], STACKS ? { env: { ...process.env, SIMCTL_CHILD___XPC_Malloc: '1', SIMCTL_CHILD___XPC_MallocStackLogging: 'lite', SIMCTL_CHILD_Malloc: '1' } } : {})); t0 = Date.now();
if (LONG) {
  const ls = spawn('xcrun', ['simctl', 'spawn', 'booted', 'log', 'stream', '--style', 'compact', '--predicate', 'subsystem == "com.apple.WebKit" AND (eventMessage CONTAINS "reason=" OR eventMessage CONTAINS "nresponsive" OR eventMessage CONTAINS "crash" OR eventMessage CONTAINS "emory pressure" OR eventMessage CONTAINS "process exited")']);
  ls.stdout.on('data', (d) => { fs.appendFileSync(`${OUT}/webkit.txt`, d); });
  const mem = async () => { const p = await procs(); const pids = [...(p.web || []), ...(p.gpu || [])]; if (pids.length) { const o = await sh('top', ['-l', '1', '-stats', 'pid,command,mem,cmprs,cpu', ...pids.flatMap((x) => ['-pid', x])], { timeout: 20000 }); console.log('MEM', Math.round((Date.now() - t0) / 1000), stage, '|', nowL ? `layers ${Math.round(nowL.mb)}/${nowL.n}` : '', '|', o.split('\n').filter((l) => /^\d+\*?\s/.test(l)).map((l) => l.replace(/\s+/g, ' ').trim()).join(' ; ')); } setTimeout(mem, 12000); }; if (!WHYONLY) void mem();
}
const code = await Promise.race([end, new Promise((r) => setTimeout(() => { console.log('CAP'); r(2); }, CAP))]);
await Promise.race([queue, new Promise((r) => setTimeout(r, 60000))]);
if (LONG) {
  console.log('RESULT', code === 1 ? 'DIED BY ITSELF' : code === 2 ? 'time limit, still alive' : 'played to the end, still alive');
  if (code !== 1) { const p = await procs(); console.log('killing the page on purpose, to test the recorder', p.web); for (const x of p.web || []) await sh('kill', ['-9', x]); }
  await Promise.race([why, new Promise((r) => setTimeout(r, 300000))]);
  await sh('bash', ['-c', `mkdir -p ${OUT}/ips; cp ~/Library/Logs/DiagnosticReports/*WebKit* ${OUT}/ips/ 2>/dev/null; ls -la ~/Library/Logs/DiagnosticReports | tail -20`]).then((x) => console.log(x));
} fs.rmSync(app, { recursive: true, force: true }); process.exit(code === 1 ? 1 : 0);
