/**
 * `tsx workers/versus/scripts/server-plan.ts` — what a ship of THIS checkout would do to the two servers, changing nothing
 * (R-SHIP-PARALLEL-01). Prints one line, `server-plan: {json}`:
 *
 *   workerUrl, contentRevision   the Versus Worker this build talks to (named after its engine, so known before it exists)
 *   workerLive                   true: it answers /health, players may be on it. false: Cloudflare says there is none (404).
 *                                null: could not tell, so nothing starts early.
 *   hubUrl, hubCurrent           whether the live friends hub already runs this checkout's hub code
 */
import { contentRevision } from '@game/content';
import { FRIENDS_HUB_LIVE_URL, HUB_HEALTH_PATH } from '../src/hubProtocol';
import { VERSUS_CF_PROTOCOL } from '../src/protocol';
import { hubCodeHash } from './deploy-hub';

const rev = contentRevision();
const workerUrl = `https://ascent-versus-v${VERSUS_CF_PROTOCOL}-${rev}.team-ascent.workers.dev`;

async function get(url: string): Promise<{ status: number; body: Record<string, unknown> | null } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    return { status: res.status, body: res.ok ? ((await res.json()) as Record<string, unknown>) : null };
  } catch { return null; }
}

const [worker, hub] = await Promise.all([get(`${workerUrl}/health`), get(`${FRIENDS_HUB_LIVE_URL}${HUB_HEALTH_PATH}`)]);
console.log(`server-plan: ${JSON.stringify({
  workerUrl, contentRevision: rev,
  workerLive: worker?.body ? true : worker?.status === 404 ? false : null,
  hubUrl: FRIENDS_HUB_LIVE_URL, hubCurrent: hub?.body?.code === hubCodeHash(),
})}`);
