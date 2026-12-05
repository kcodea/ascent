/**
 * REPORT A LOBBY CHAT MESSAGE (owner 2026-12-03, moderation from day one; R-LOBBY-CHAT-REPORT-01). The message and the
 * few before it, as this reader saw them, go to the moderation queue through `lobby_chat_report`
 * (supabase/migrations/2026-12-03-lobby-chat-reports.sql; stored `verified = false`, since lobby chat lives only in the
 * game's Durable Object). Signed-in accounts only; one report per message; the server caps 30 a day. The report never
 * reaches the reported player. The reader mutes them at once on this screen, so the chat stops right away.
 */
import { supabaseClient } from '../remoteBoards';
import type { ShownChatMsg } from './lobbyChatStore';

/** How many messages before the reported one go with it. */
export const REPORT_CONTEXT = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A message that can be reported: someone else's, stored (not sending or failed), from an account (a uuid). Pure. */
export const canReportLobby = (m: ShownChatMsg, me: string | null): boolean =>
  !m.state && !m.id.startsWith('local:') && UUID.test(m.from) && (!me || m.from.toLowerCase() !== me);

/** The report's arguments: the message, and up to `REPORT_CONTEXT` messages before it (as shown). Pure. */
export function reportArgs(gameKey: string, m: ShownChatMsg, msgs: readonly ShownChatMsg[], reason = 'abuse') {
  const i = msgs.findIndex((x) => x.id === m.id);
  const before = (i > 0 ? msgs.slice(Math.max(0, i - REPORT_CONTEXT), i) : []).filter((x) => !x.state);
  return {
    p_game: gameKey.slice(0, 120), p_message: m.id.slice(0, 64), p_reported: m.from, p_body: m.body.slice(0, 2000),
    p_sent_at: new Date(m.at).toISOString(),
    p_context: [...before, m].map((x) => ({ from: x.from, name: x.name, body: x.body, at: new Date(x.at).toISOString() })),
    p_reason: reason,
  };
}

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
const remoteRpc: Rpc = async (fn, args) => {
  const c = supabaseClient();
  if (!c) return { error: 'no_backend' };
  // rows: a scalar RPC (one jsonb answer: reported or not).
  return c.rpc(fn, args);
};
let rpc: Rpc = remoteRpc;
/** Tests: a fake RPC. */
export function setLobbyChatReportRpcForTests(fn: Rpc | null): void { rpc = fn ?? remoteRpc; }

/** Send the report. True when it was taken. */
export async function reportLobbyChat(gameKey: string, m: ShownChatMsg, msgs: readonly ShownChatMsg[]): Promise<boolean> {
  try {
    const { error } = await rpc('lobby_chat_report', reportArgs(gameKey, m, msgs));
    return !error;
  } catch { return false; }
}
