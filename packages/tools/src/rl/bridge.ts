/**
 * `npm run rl:bridge` — the TRAINER BRIDGE: an `EnvPool` served over stdio with the length-prefixed binary framing in
 * `protocol.ts`, so a Python / PyTorch trainer drives the real engine without a socket or a native module.
 *
 *   tsx packages/tools/src/rl/bridge.ts --envs 16 --workers 4 --mode selfPlay --set set3 --mask fast [--opponents greedy]
 *
 * stdout carries ONLY protocol frames; logs go to stderr. `--opponents <pilot>` drives seats 1-7 in-process (a
 * single-learner env); without it all eight seats surface and the trainer answers each (self-play).
 */
import type { SetId } from '@game/content';
import { ACTION_COUNT, ACTION_SPACE_VERSION, BLOCKS, type MaskMode } from '@game/sim/balance/rl/actions';
import { OBS_SCHEMA, OBS_SIZE, OBS_VERSION } from '@game/sim/balance/rl/observation';
import { VOCAB_KINDS, vocabSize } from '@game/sim/balance/rl/vocab';
import { EnvPool } from './pool';
import { META, META_F, PROTOCOL_VERSION, type PoolConfig } from './protocol';

const argv = process.argv.slice(2);
const arg = (k: string, d?: string): string | undefined => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const mode = arg('mode', 'selfPlay') as PoolConfig['mode'];
const opponents = arg('opponents');
const config: PoolConfig = {
  mode, setId: arg('set', 'set3') as SetId, envCount: Number(arg('envs', '4')), workers: Number(arg('workers', '1')),
  seedBase: Number(arg('seed', '1')), maskMode: arg('mask', 'exact') as MaskMode, shaping: Number(arg('shaping', '0')),
  ...(arg('hero') ? { heroId: arg('hero') } : {}), ...(arg('max-rounds') ? { maxRounds: Number(arg('max-rounds')) } : {}),
  ...(arg('corpus') ? { corpusFile: arg('corpus') } : {}),
  ...(opponents && mode === 'selfPlay' ? { inProcess: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((s) => [s, opponents])) } : {}),
};

const pool = new EnvPool(config);
const log = (s: string): void => { process.stderr.write(`[rl:bridge] ${s}\n`); };

function frame(buf: Buffer): Buffer { const h = Buffer.alloc(4); h.writeUInt32LE(buf.length, 0); return Buffer.concat([h, buf]); }
function send(header: object, withPayload: boolean): void {
  process.stdout.write(frame(Buffer.from(JSON.stringify(header), 'utf8')));
  if (withPayload) {
    const payload = Buffer.concat([
      Buffer.from(pool.obs.buffer, pool.obs.byteOffset, pool.obs.byteLength),
      Buffer.from(pool.masks.buffer, pool.masks.byteOffset, pool.masks.byteLength),
      Buffer.from(pool.meta.buffer, pool.meta.byteOffset, pool.meta.byteLength),
    ]);
    process.stdout.write(frame(payload));
  }
}

const schema = {
  protocol: PROTOCOL_VERSION, envCount: config.envCount, mode: config.mode, setId: config.setId, maskMode: config.maskMode,
  obs: { version: OBS_VERSION, size: OBS_SIZE, fields: OBS_SCHEMA.fields },
  actions: { version: ACTION_SPACE_VERSION, size: ACTION_COUNT, blocks: BLOCKS, endTurn: BLOCKS.END_TURN.start },
  meta: { width: META_F, fields: META },
  vocab: Object.fromEntries(VOCAB_KINDS.map((k) => [k, vocabSize(k)])),
};

let pending = Buffer.alloc(0);
let busy = Promise.resolve();
process.stdin.on('data', (chunk: Buffer) => {
  pending = Buffer.concat([pending, chunk]);
  for (;;) {
    if (pending.length < 4) return;
    const len = pending.readUInt32LE(0);
    if (pending.length < 4 + len) return;
    const msg = JSON.parse(pending.subarray(4, 4 + len).toString('utf8')) as { op: string; actions?: number[] };
    pending = pending.subarray(4 + len);
    busy = busy.then(() => handle(msg)).catch((e: Error) => { send({ op: 'error', message: e.message }, false); });
  }
});
process.stdin.on('end', () => { void busy.then(() => pool.close()).then(() => process.exit(0)); });

async function handle(msg: { op: string; actions?: number[] }): Promise<void> {
  switch (msg.op) {
    case 'hello': send({ op: 'hello', ...schema }, false); return;
    case 'reset': await pool.reset(); send({ op: 'obs', episodes: pool.episodes.splice(0) }, true); return;
    case 'step':
      if (!msg.actions || msg.actions.length !== config.envCount) throw new Error(`step needs ${config.envCount} actions`);
      await pool.step(msg.actions);
      send({ op: 'obs', episodes: pool.episodes.splice(0) }, true);
      return;
    case 'close': send({ op: 'bye' }, false); await pool.close(); process.exit(0);
    default: throw new Error(`unknown op ${msg.op}`);
  }
}
log(`serving ${config.envCount} ${config.mode} envs on ${config.workers} worker(s) (obs ${OBS_SIZE}, actions ${ACTION_COUNT})`);
