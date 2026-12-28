/**
 * `npm run versus:key` — set up THIS computer's standing Versus server key, once (R-SHIP-KEY-01).
 *
 * Each content change makes a new Versus Worker, and each used to get a new random key whose hash someone had to add to
 * Supabase in the middle of a ship. With a standing key every new Worker shipped from this computer gets the same one, so
 * its hash is added once. The key is written to the untracked root `.env` (beside the service-role key) and never printed;
 * only its sha256 is, inside the one SQL line to run. Each developer has their own.
 *
 * To replace a key: take the line out of `.env`, run this again and its SQL line. Delete the old row only once no Worker
 * players still use was shipped with it, or that Worker's results are refused.
 */
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { primaryCheckout } from './lib/devEnv.mjs';
import { WRITER_KEY_ENV, parseEnvText, writerKeySql } from '../apps/desktop/ship/shipLib.mjs';

// The primary checkout's .env, also when run from a second worktree: one key per computer.
const ROOT = primaryCheckout(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const file = path.join(ROOT, '.env');
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
let key = parseEnvText(text)[WRITER_KEY_ENV];
if (key) console.log('This computer already has a standing Versus key.');
else {
  // Never write a secret into a file git would pick up.
  try { execFileSync('git', ['check-ignore', '-q', '.env'], { cwd: ROOT }); } catch { console.error('✗ .env is not git-ignored here: nothing was written'); process.exit(1); }
  key = randomBytes(32).toString('hex');
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${WRITER_KEY_ENV}=${key}\n`, { mode: 0o600 });
  console.log('A standing Versus key was saved in .env.');
}
console.log(`Run this once in the Supabase SQL Editor (safe to run again):\n\n${writerKeySql(key)}\n`);
