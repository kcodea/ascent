// The JSON the moderation RPCs return (supabase/migrations/2026-11-28-moderation.sql). The Pages Functions pass it
// through unchanged, so this file is the Moderation tab's contract with that SQL.

/** A player as the SQL names them (`moderation.who`). `name` / `tag` are null for an account with no profile row. */
export interface Who { id: string; name: string | null; tag: string | null; muted?: Sanction | null; suspended?: Sanction | null }

/** A mute or suspension in force (`moderation.sanction_json`, 2027-01-07-moderation-sanctions.sql; R-MOD-SANCTION-01).
 *  Absent on a database the file is not applied to. */
export interface Sanction { permanent: boolean; until: string | null }
export type SanctionKind = 'mute' | 'suspend';
/** The lengths a moderator can pick (owner 2026-12-15: "1 day, 7 days, 30 days, permanent"); null is permanent. */
export type SanctionDays = 1 | 7 | 30 | null;

export interface ContextLine { id: string; by: 'reported' | 'reporter'; body: string; at: string }

export interface DmReport {
  id: string;
  createdAt: string;
  reason: 'abuse' | 'spam' | 'cheating' | 'other';
  status: 'open' | 'reviewed' | 'actioned' | 'dismissed';
  reviewedAt: string | null;
  reviewedBy: string | null;
  note: string | null;
  messageId: string;
  body: string;
  sentAt: string;
  reporter: Who | null;
  sender: Who | null;
  /** Every report ever made against this sender (this one included), and how many are still open. */
  senderReports: number;
  senderOpen: number;
  context: ContextLine[];
}

/** A player reported by another player (supabase/migrations/2027-01-05-player-reports.sql, R-PLAYER-REPORT-01). */
export interface PlayerReport {
  id: string;
  createdAt: string;
  reason: 'name' | 'behaviour' | 'cheating' | 'other';
  status: 'open' | 'reviewed';
  /** What the reporter typed, if anything. */
  note: string | null;
  /** Where in the game it was made: career, friend, party, versus-room, lobby. */
  source: string | null;
  /** The name the reporter saw (a lobby opponent is a recorded board, so it can be older than the profile). */
  seenName: string | null;
  /** The profile's name#tag when the report was made. */
  profileName: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  modNote: string | null;
  reporter: Who | null;
  reported: Who | null;
  /** How many different players have reported this one, and how many of those reports are still open. */
  reportedBy: number;
  reportedOpen: number;
}

export type FlagKind = 'account' | 'team' | 'room';

export interface NameFlag {
  id: string;
  kind: FlagKind;
  targetId: string;
  name: string;
  term: string | null;
  /** 'block' only for a name stored before the filter existed (the filter refuses new ones). */
  severity: 'flag' | 'block';
  status: 'open' | 'cleared' | 'reset' | 'closed';
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  note: string | null;
  owner: Who | null;
  current: { exists: boolean; name?: string | null; tag?: string | null; members?: Array<Who | null> };
  canReset: boolean;
}

export interface LogEntry {
  id: number;
  at: string;
  actor: string;
  action: 'review_report' | 'clear_flag' | 'reset_name' | 'review_player_report' | 'mute' | 'suspend' | 'unmute' | 'unsuspend';
  kind: string | null;
  targetId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  note: string | null;
}

export interface ModQueue {
  /** `players` is absent until 2027-01-05-player-reports.sql is applied. */
  counts: { reports: number; names: number; players?: number };
  reports: DmReport[];
  players?: PlayerReport[];
  names: NameFlag[];
  log: LogEntry[];
}

export interface Verdict { verdict: 'ok' | 'flag' | 'block'; term: string | null }
export interface SearchAccount { id: string; name: string | null; tag: string | null; verdict: Verdict; openFlag: boolean; muted?: Sanction | null; suspended?: Sanction | null }
export interface SearchTeam { id: string; name: string | null; members: Array<Who | null>; verdict: Verdict; openFlag: boolean }
export interface ModSearch { q: string; accounts: SearchAccount[]; teams: SearchTeam[] }

export type ReportsFilter = 'open' | 'reviewed' | 'all';
export type NamesFilter = 'open' | 'done' | 'all';

/** The POST /api/moderation/action bodies (src/server/moderation.ts `actionCall` is the server's allow-list). */
export type ModAction =
  | { action: 'review'; reportId: string; note?: string }
  | { action: 'review-player'; reportId: string; note?: string }
  | { action: 'clear'; flagId: string; note?: string }
  | { action: 'reset'; kind: 'account' | 'team'; targetId: string; note?: string }
  | { action: 'sanction'; kind: SanctionKind; userId: string; days: SanctionDays; note?: string }
  | { action: 'lift'; kind: SanctionKind; userId: string; note?: string };
