/**
 * OLD AND NEW CARDS FOR A PATCH NOTE (owner 2026-12-29). Compares every card, rune, Equipment and hero power between two
 * versions of the game and writes what changed to `packages/ui/src/patch-notes/cards/<note>.json`, one entry for each card
 * the note names. The Patch Notes page draws the before and after cards from it. Never write one by hand.
 *
 *   npm run patch:cards                      the Balance notes this branch adds: origin/main against your files
 *   npm run patch:cards -- --note <slug>     a note already on main: the commit that added it against the one before
 *   npm run patch:cards -- --since <date>    every Balance note from that ship date on
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = join(ROOT, 'packages/ui/src/patch-notes'), OUT = join(NOTES, 'cards'), TMP = join(ROOT, '.local/patch-cards');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };

/** Every card as the player reads it, at one commit (or the working tree for `null`). */
const seen = new Map();
function catalog(ref) {
  const key = ref ? git('rev-parse', '--short=12', ref) : 'work';
  if (seen.has(key)) return seen.get(key);
  const file = join(TMP, `${key}.json`);
  if (!ref || !existsSync(file)) {
    let dir = ROOT;
    mkdirSync(TMP, { recursive: true });
    if (ref) {
      dir = join(TMP, key);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(join(dir, 'node_modules/@game'), { recursive: true });
      writeFileSync(join(TMP, `${key}.tar`), execFileSync('git', ['archive', key, 'packages/core', 'packages/content', 'packages/sim', 'tsconfig.base.json'], { cwd: ROOT, maxBuffer: 1 << 30 }));
      execFileSync('tar', ['-xf', `../${key}.tar`], { cwd: dir });
      rmSync(join(TMP, `${key}.tar`));
      for (const p of ['core', 'content', 'sim']) symlinkSync(join(dir, 'packages', p), join(dir, 'node_modules/@game', p), 'junction');
    }
    execFileSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts/patch-cards-dump.mts'), dir, file], { cwd: ROOT, stdio: 'inherit' });
    if (ref) rmSync(dir, { recursive: true, force: true });
  }
  const c = new Map(JSON.parse(readFileSync(file, 'utf8')).map((x) => [`${x.k}:${x.id}`, x]));
  seen.set(key, c);
  return c;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function diff(before, after) {
  const out = [];
  for (const [key, now] of after) {
    const old = before.get(key) ?? before.get(key.replace(':s6_', ':')); // a card's first season copy is that card, changed
    if (!old) { if (now.live) out.push({ now }); continue; }
    if (!now.live && !old.live) continue;
    const was = {};
    for (const f of new Set([...Object.keys(old), ...Object.keys(now)])) if (f !== 'live' && f !== 'id' && !same(old[f], now[f])) was[f] = old[f] ?? null;
    if (Object.keys(was).length) out.push({ now, was });
  }
  return out;
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const names = (text, n) => new RegExp(`(^|[^\\w])${escape(n)}($|[^\\w])`).test(text);

function run(jobs) {
  const left = new Map();
  for (const { slug, from, to } of jobs) {
    const text = readFileSync(join(NOTES, `${slug}.ts`), 'utf8').replace(/\\(['"])/g, '$1');
    const all = diff(catalog(from), catalog(to));
    const named = all.filter(({ now, was }) => names(text, now.n) || (was?.n && names(text, was.n)));
    // a season's own copy of a card and the card it came from, changed the same way, are one row: the season's
    const twin = (a, b) => a !== b && a.now.k === b.now.k && a.now.n === b.now.n && same(a.was, b.was) && b.now.id.endsWith(`_${a.now.id}`);
    const mine = named.filter((a) => !named.some((b) => twin(a, b)));
    const pair = `${from}..${to ?? 'work'}`;
    if (!left.has(pair)) left.set(pair, new Set(all.map((c) => c.now.n)));
    for (const c of mine) left.get(pair).delete(c.now.n);
    // in the order the note names them
    const at = (c) => Math.min(...[c.now.n, c.was?.n].filter(Boolean).map((n) => { const i = text.indexOf(n); return i < 0 ? 1e9 : i; }));
    mine.sort((a, b) => at(a) - at(b));
    const file = join(OUT, `${slug}.json`);
    if (mine.length) writeFileSync(file, `[\n${mine.map(({ now: { live: _live, ...now }, was }) => `  ${JSON.stringify(was ? { now, was } : { now })}`).join(',\n')}\n]\n`);
    else if (existsSync(file)) rmSync(file);
    console.log(`${slug}: ${mine.map((c) => c.now.n).join(', ') || 'no card changed'}`);
  }
  for (const [pair, s] of left) if (s.size) console.log(`! changed in ${pair} but named in none of its notes: ${[...s].join(', ')}`);
}

mkdirSync(OUT, { recursive: true });
const balance = (slug) => /category:\s*'Balance'/.test(readFileSync(join(NOTES, `${slug}.ts`), 'utf8'));
const landed = (slug) => { const c = git('log', '--diff-filter=A', '--format=%h', '--', `packages/ui/src/patch-notes/${slug}.ts`).split('\n').pop(); return { slug, from: `${c}^`, to: c }; };
const slugs = readdirSync(NOTES).filter((f) => /^\d{4}-.*\.ts$/.test(f)).map((f) => f.slice(0, -3));
const since = arg('--since'), one = arg('--note');
if (one) run([landed(one)]);
else if (since) run(slugs.filter((s) => s >= since && balance(s)).map(landed));
else {
  const base = git('merge-base', 'HEAD', 'origin/main'), old = new Set(git('ls-tree', '--name-only', base, 'packages/ui/src/patch-notes/').split('\n').map((f) => f.split('/').pop().replace(/\.ts$/, '')));
  const mine = slugs.filter((s) => !old.has(s) && balance(s));
  if (!mine.length) console.log('This branch adds no Balance note.');
  run(mine.map((slug) => ({ slug, from: base, to: null })));
}
