// The Moderation tab's pure logic (no DOM), so it is unit tested: names, labels, the confirm text, the action bodies,
// the log lines, the tab's count and the view in the URL hash.
import type { DmReport, FlagKind, LogEntry, ModAction, NameFlag, Who, PlayerReport, Sanction, SanctionDays, SanctionKind } from './modTypes';

export type View = 'analytics' | 'moderation';

/** `#range=7d&view=moderation` -> moderation; anything else is the analytics view. */
export function viewOfHash(hash: string): View {
  return new URLSearchParams(hash.replace(/^#/, '')).get('view') === 'moderation' ? 'moderation' : 'analytics';
}
/** The analytics hash with the view added (the analytics view keeps its hash exactly as before). */
export function withView(hash: string, view: View): string {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  if (view === 'moderation') q.set('view', 'moderation');
  else q.delete('view');
  const s = q.toString();
  return s ? `#${s}` : '#';
}

/** `Kevin#1111`, `Kevin` with no tag, or a short id when the account has no name at all. */
export function handle(w: Who | null | undefined): string {
  if (!w) return 'Unknown player';
  if (w.name) return w.tag ? `${w.name}#${w.tag}` : w.name;
  return `No name (${w.id.slice(0, 8)})`;
}

/** The open items the Moderation tab's count shows (reports + names). */
export const openCount = (c: { reports: number; names: number; players?: number } | null | undefined): number => (c ? c.reports + c.names + (c.players ?? 0) : 0);

export const KIND_LABEL: Record<FlagKind, string> = { account: 'Account', team: 'Duos team', room: 'Versus room' };
export const REASON_LABEL: Record<DmReport['reason'], string> = { abuse: 'Abuse', spam: 'Spam', cheating: 'Cheating', other: 'Other' };
/** The four reasons a player can pick when reporting a player (the game's labels). */
export const PLAYER_REASON_LABEL: Record<PlayerReport['reason'], string> = { name: 'Offensive name', behaviour: 'Abusive behaviour', cheating: 'Cheating', other: 'Something else' };
export const SOURCE_LABEL: Record<string, string> = { career: 'Career page', friend: 'Friend menu', party: 'Party card', 'versus-room': 'Versus room', lobby: 'Lobby opponent' };

/** "First report" or "Reported by 3 players (2 open)". */
export function playerReportCountLabel(r: Pick<PlayerReport, 'reportedBy' | 'reportedOpen'>): string {
  const base = r.reportedBy <= 1 ? 'First report' : `Reported by ${r.reportedBy} players`;
  return r.reportedOpen > 1 ? `${base} (${r.reportedOpen} open)` : base;
}

/** The names on a player report: what the reporter saw, and the profile's then and now, only where they differ. */
export function playerReportNames(r: Pick<PlayerReport, 'seenName' | 'profileName' | 'reported'>): string[] {
  const now = r.reported ? handle(r.reported) : 'Gone (deleted)';
  const out: string[] = [];
  const bare = (n: string): string => n.split('#')[0]!;
  if (r.seenName && bare(r.seenName) !== bare(now)) out.push(`Seen as: ${r.seenName}`);
  if (r.profileName && r.profileName !== now) out.push(`Name when reported: ${r.profileName}`);
  return out;
}

/** What a reset does, said before it happens (the in-page confirm step). */
export function resetConfirmText(kind: 'account' | 'team', name: string | null): string {
  const was = name ? `"${name}"` : 'this name';
  return kind === 'account'
    ? `Reset ${was} to "Player"? The #tag stays unless Player already has it. They cannot take this name back. This is logged.`
    : `Clear the team name ${was}? The team shows its default "Name & Name" again. They cannot take this name back. This is logged.`;
}

/** The current name of a flag's target, when it moved since the flag (renamed, or already reset). */
export function currentNameNote(f: NameFlag): string | null {
  if (f.kind === 'room') return null;
  if (!f.current.exists) return 'Gone (deleted)';
  const now = f.current.name ?? null;
  if (now === f.name) return null;
  if (now == null) return f.kind === 'team' ? 'Now: the default name' : 'Now: no name';
  return `Now: ${f.kind === 'account' && f.current.tag ? `${now}#${f.current.tag}` : now}`;
}

const trimNote = (note: string | undefined): string | undefined => {
  const t = (note ?? '').trim();
  return t ? t.slice(0, 500) : undefined;
};
export const reviewAction = (reportId: string, note?: string): ModAction => ({ action: 'review', reportId, ...(trimNote(note) ? { note: trimNote(note) } : {}) });
export const reviewPlayerAction = (reportId: string, note?: string): ModAction => ({ action: 'review-player', reportId, ...(trimNote(note) ? { note: trimNote(note) } : {}) });
export const clearAction = (flagId: string, note?: string): ModAction => ({ action: 'clear', flagId, ...(trimNote(note) ? { note: trimNote(note) } : {}) });
export const resetAction = (kind: 'account' | 'team', targetId: string, note?: string): ModAction =>
  ({ action: 'reset', kind, targetId, ...(trimNote(note) ? { note: trimNote(note) } : {}) });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const sanctionAction = (kind: SanctionKind, userId: string, days: SanctionDays, note?: string): ModAction =>
  ({ action: 'sanction', kind, userId, days, ...(trimNote(note) ? { note: trimNote(note) } : {}) });
export const liftAction = (kind: SanctionKind, userId: string, note?: string): ModAction =>
  ({ action: 'lift', kind, userId, ...(trimNote(note) ? { note: trimNote(note) } : {}) });

/** MUTE AND SUSPEND (R-MOD-SANCTION-01). The lengths, in the order the picker shows them. */
export const SANCTION_LENGTHS: ReadonlyArray<{ value: string; days: SanctionDays; label: string }> = [
  { value: '1', days: 1, label: '1 day' }, { value: '7', days: 7, label: '7 days' }, { value: '30', days: 30, label: '30 days' },
  { value: 'permanent', days: null, label: 'Permanent' },
];
/** The picker's value back to a length; anything unknown is the shortest, never permanent. */
export const sanctionDaysOf = (value: string | null | undefined): SanctionDays => SANCTION_LENGTHS.find((l) => l.value === value)?.days ?? (value === 'permanent' ? null : 1);
export const SANCTION_VERB: Record<SanctionKind, string> = { mute: 'Mute', suspend: 'Suspend' };
/** "Muted until 22 Dec 2026" / "Suspended permanently"; null when nothing is in force. */
export function sanctionLabel(kind: SanctionKind, s: Sanction | null | undefined): string | null {
  if (!s) return null;
  const word = kind === 'mute' ? 'Muted' : 'Suspended';
  if (s.permanent || !s.until) return `${word} permanently`;
  const d = new Date(s.until);
  return Number.isFinite(d.getTime()) ? `${word} until ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : word;
}
/** What the confirm step says before a sanction is applied. */
export function sanctionConfirmText(kind: SanctionKind, name: string | null): string {
  const who = name ? `"${name}"` : 'this player';
  return kind === 'mute'
    ? `Mute ${who}? They can still play. They cannot send lobby chat or direct messages, or publish guides. They are told they are muted and until when.`
    : `Suspend ${who}? The account cannot sign in until it ends. Rank, items and history are kept. They are told it is suspended and until when.`;
}

/** The SQL's refusals (409) and the guard's, in plain words. */
export const ACTION_ERROR: Record<string, string> = {
  not_found: 'That item is gone. The list has been refreshed.',
  not_open: 'Someone already handled that one. The list has been refreshed.',
  bad_kind: 'A Versus room cannot be reset from here. It lives only while the room is open.',
  bad_target: 'That id is not valid.',
  no_free_tag: 'No free #tag for "Player" right now. Try again.',
  name_blocked: 'That name is not allowed.',
  bad_length: 'Pick 1 day, 7 days, 30 days or permanent.',
};

const nameOf = (v: Record<string, unknown> | null): string => {
  if (!v) return '';
  const n = v.name == null ? 'the default name' : String(v.name);
  return v.tag ? `${n}#${String(v.tag)}` : n;
};

const untilOf = (v: Record<string, unknown> | null): string => {
  if (!v) return '';
  if (v.permanent === true || typeof v.until !== 'string') return ' permanently';
  const d = new Date(v.until);
  return Number.isFinite(d.getTime()) ? ` until ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '';
};

/** One log row as a plain sentence. */
export function logLine(e: LogEntry): string {
  switch (e.action) {
    case 'review_report': return 'Marked a DM report reviewed';
    case 'review_player_report': return 'Marked a player report reviewed';
    case 'clear_flag': return `Cleared the flag on ${(KIND_LABEL[(e.kind ?? 'account') as FlagKind] ?? String(e.kind)).toLowerCase()} "${nameOf(e.before)}"`;
    case 'mute': return `Muted an account${untilOf(e.after)}`;
    case 'suspend': return `Suspended an account${untilOf(e.after)}`;
    case 'unmute': return 'Lifted a mute';
    case 'unsuspend': return 'Lifted a suspension';
    case 'reset_name': return `Reset ${e.kind === 'team' ? 'team' : 'account'} name "${nameOf(e.before)}" to ${e.kind === 'team' ? 'the default name' : `"${nameOf(e.after)}"`}`;
    default: return String(e.action);
  }
}

/** `22 Nov 14:05` in the viewer's clock; `5m ago` style when it is recent. */
export function when(iso: string, nowMs: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.round((nowMs - t) / 1000);
  if (s >= 0 && s < 60) return 'just now';
  if (s >= 0 && s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s >= 0 && s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "Reported 3 times (2 open)" for the sender. */
export function reportCountLabel(r: DmReport): string {
  const n = r.senderReports;
  const base = n === 1 ? 'First report' : `Reported ${n} times`;
  return r.senderOpen > 1 ? `${base} (${r.senderOpen} open)` : base;
}
