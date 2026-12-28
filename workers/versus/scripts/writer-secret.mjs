/**
 * `node workers/versus/scripts/writer-secret.mjs <worker-name>` — create the result writer's secret and give it to ONE
 * Worker, without the secret ever being printed or written to disk:
 *
 *   1. 32 random bytes (hex) are generated in memory;
 *   2. they are piped to `wrangler secret put VERSUS_WRITER_SECRET --name <worker-name>` on stdin;
 *   3. only their sha256 is printed, as the SQL line the lead runs once
 *      (`insert into public.versus_cf_writer_keys ...`, supabase/migrations/2026-11-04-versus-cf-writer.sql).
 *
 * A STANDING KEY (R-SHIP-KEY-01): when ASCENT_VERSUS_WRITER_KEY is set (`npm run ship` passes the one `npm run versus:key` saved),
 * a Versus Worker gets that key instead of a new one, and no SQL line is printed: its hash is already in the table.
 *
 * Re-running rotates the key: insert the new hash, then delete the old row.
 *
 * `node workers/versus/scripts/writer-secret.mjs ascent-hub` does the same for THE FRIENDS HUB Worker, whose secret is
 * `HUB_WRITER_SECRET` (the direct message writer, `dm_cf_send`); its hash goes in the same table, noted 'ascent-hub'.
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const name = process.argv[2];
const isHub = name === 'ascent-hub';
if (!name || !(isHub || /^ascent-versus(-test)?-v\d+-[0-9a-f]+$/.test(name))) {
  console.error('usage: node writer-secret.mjs ascent-versus-v<cf>-<contentRevision> | ascent-hub');
  process.exit(2);
}
const secretName = isHub ? 'HUB_WRITER_SECRET' : 'VERSUS_WRITER_SECRET';
const standing = isHub ? '' : (process.env.ASCENT_VERSUS_WRITER_KEY ?? '');
if (standing && !/^[0-9a-f]{64}$/.test(standing)) { console.error('ASCENT_VERSUS_WRITER_KEY is not a key `npm run versus:key` made'); process.exit(2); }
const secret = standing || randomBytes(32).toString('hex');
const r = spawnSync('npx', ['wrangler', 'secret', 'put', secretName, '--name', name, ...(isHub ? ['--config', 'hub.wrangler.toml'] : [])], {
  cwd: fileURLToPath(new URL('..', import.meta.url)), input: `${secret}\n`, encoding: 'utf8', shell: process.platform === 'win32',
  env: { ...process.env, ASCENT_VERSUS_WRITER_KEY: '', WRANGLER_SEND_METRICS: 'false' },
});
if (r.status !== 0) {
  console.error('wrangler secret put failed');
  process.exit(r.status ?? 1);
}
if (standing) { console.log(`${secretName} set on ${name} (the standing key).`); process.exit(0); }
const hash = createHash('sha256').update(secret).digest('hex');
console.log(`${secretName} set on ${name}. Run once on Supabase:`);
console.log(`insert into public.versus_cf_writer_keys (key_hash, note) values ('${hash}', '${name}');`);
