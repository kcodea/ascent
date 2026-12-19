/**
 * SETTINGS THAT FOLLOW THE ACCOUNT (R-SETTINGS-SYNC-01). Player feedback, relayed by the owner 2026-12-08: "I play on
 * different computers and my settings don't save between computers. I turned on spectator messages on one computer but
 * then it didn't carry over to this computer." Owner: "can we write the settings to a table in supabase?" ... "Yes,
 * build it".
 *
 * Every setting still saves on THIS device first, exactly as before (its own localStorage key, its own module), so
 * offline play and guests are unchanged. This module mirrors a LIST of them (`syncedSettings.ts`) to one row per
 * SIGNED-IN account (`public.account_settings`, supabase/migrations/2026-12-30-account-settings.sql):
 *
 *  - NO SETTING MODULE KNOWS ABOUT THIS. A setting is listed as { id, def, get, set, parse }. A change is FOUND by
 *    comparing each `get()` with the value seen at the last look (`scan`), a moment after the player's input and when
 *    the tab is hidden. So a setting changed from anywhere (Settings, the Esc menu, a slider in a fight) is caught, and a
 *    new setter can never forget to report itself.
 *  - EACH SETTING CARRIES THE TIME IT WAS LAST CHANGED. One call (`sync_account_settings`) sends this device's changed
 *    settings and returns the account's merged map: per setting, the newer change wins. Two computers that changed
 *    different settings both keep their change.
 *  - THE FIRST TIME a device is seen, a setting still at its default counts as never changed (the account's value
 *    wins), and one the player had already moved counts as changed long ago (`SEED_T`): it fills a setting the account
 *    does not have yet, and never beats a change made since.
 *  - Guests never upload. A failed call keeps the changes and retries (backoff, `online`, the next change).
 *
 * FEATURE-DETECTED like the cloud save: until the owner runs the SQL every call answers `absent`, the module switches
 * itself off for the session and nothing else changes.
 */

/** One synced setting. `get`/`set` are the setting's own module; `parse` cleans a value from the server (undefined = refuse it). */
export interface SyncedSetting<T = unknown> {
  /** The key in the account's map. Stable for ever: renaming it orphans what players saved. */
  id: string;
  /** The value a fresh install has. */
  def: T;
  get(): T;
  set(v: T): void;
  parse(raw: unknown): T | undefined;
}

/** A setting's value on the account, with when it was last changed (ms). */
export interface SettingEntry { v: unknown; t: number }
export type SettingsMap = Record<string, SettingEntry>;

export type SettingsSyncResult =
  | { status: 'ok'; settings: SettingsMap }
  /** Transient: offline, no session, a timeout, or the server sees a guest. */
  | { status: 'unavailable' }
  /** The SQL has not been run yet. */
  | { status: 'absent' };

/** The server seam: Supabase in the app (`settingsSyncRemote.ts`), an in-memory fake in tests. */
export interface SettingsSyncApi {
  /** Send this device's changed settings (may be empty: a read) and get the account's merged map. */
  sync(changes: SettingsMap): Promise<SettingsSyncResult>;
}

/** What this device remembers between sessions. */
export interface SyncState {
  /** The account the times below were last synced with (null: never synced). */
  userId: string | null;
  /** When each setting was last changed on this device, or taken from the account. 0 = never changed. */
  t: Record<string, number>;
  /** Each setting's value at the last look, as JSON. */
  last: Record<string, string>;
  /** A change has not reached the account yet. */
  dirty: boolean;
}

export const SETTINGS_SYNC_KEY = 'ascent.settingsSync.v1';
/** The time given to a setting that was already off its default when this device was first seen. */
export const SEED_T = 1;
/** How long after the player's input the settings are looked at. */
export const SCAN_DELAY_MS = 2000;
/** A tab coming back after this long asks the account again (another computer may have changed something). */
export const REFRESH_AFTER_MS = 10 * 60 * 1000;
const RETRY_MIN_MS = 30_000;
const RETRY_MAX_MS = 10 * 60 * 1000;

const json = (v: unknown): string => { try { return JSON.stringify(v) ?? 'null'; } catch { return 'null'; } };
const emptyState = (): SyncState => ({ userId: null, t: {}, last: {}, dirty: false });

/** A stored state, cleaned. Pure. */
export function parseSyncState(raw: string | null): SyncState {
  try {
    const o = JSON.parse(raw ?? 'null') as Partial<SyncState> | null;
    if (!o || typeof o !== 'object') return emptyState();
    const t: Record<string, number> = {};
    for (const [k, v] of Object.entries(o.t ?? {})) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) t[k] = v;
    const last: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.last ?? {})) if (typeof v === 'string') last[k] = v;
    return { userId: typeof o.userId === 'string' ? o.userId : null, t, last, dirty: o.dirty === true };
  } catch { return emptyState(); }
}

/**
 * LOOK AT EVERY SETTING: one whose value differs from the last look was changed now. A setting never seen before is
 * seeded (`SEED_T` when it is already off its default, else 0). Returns the next state and whether anything changed.
 * Pure (the settings' `get` aside).
 */
export function scanSettings(state: SyncState, settings: readonly SyncedSetting[], now: number): { state: SyncState; changed: boolean } {
  const t = { ...state.t };
  const last = { ...state.last };
  let changed = false;
  for (const s of settings) {
    let cur: string;
    try { cur = json(s.get()); } catch { continue; }
    const seen = last[s.id];
    if (seen === undefined) {
      last[s.id] = cur;
      if (t[s.id] === undefined) {
        t[s.id] = cur === json(s.def) ? 0 : SEED_T;
        if (t[s.id]! > 0) changed = true;
      }
    } else if (seen !== cur) {
      last[s.id] = cur;
      // Never behind what this device already holds, even if its clock was set back.
      t[s.id] = Math.max(now, (t[s.id] ?? 0) + 1);
      changed = true;
    }
  }
  return { state: { ...state, t, last, dirty: state.dirty || changed }, changed };
}

/** A different account on this device: its own values win, and what this device has only fills what it lacks. Pure. */
export function rebaseForAccount(state: SyncState, settings: readonly SyncedSetting[], userId: string): SyncState {
  if (state.userId === userId) return state;
  // The first account this device syncs with keeps the times as they are (changes made before signing in count).
  if (state.userId === null) return { ...state, userId, dirty: true };
  const t: Record<string, number> = {};
  for (const s of settings) t[s.id] = state.last[s.id] === undefined || state.last[s.id] === json(s.def) ? 0 : SEED_T;
  return { userId, t, last: state.last, dirty: true };
}

/** What this device sends: every setting it has a change time for. Pure. */
export function changesToSend(state: SyncState, settings: readonly SyncedSetting[]): SettingsMap {
  const out: SettingsMap = {};
  for (const s of settings) {
    const t = state.t[s.id] ?? 0;
    const v = state.last[s.id];
    if (t > 0 && v !== undefined) out[s.id] = { v: JSON.parse(v) as unknown, t };
  }
  return out;
}

/**
 * TAKE THE ACCOUNT'S MAP: a setting the account changed more recently than this device is applied through its own
 * `set` (after `parse`). Unknown ids (a newer build's settings) and refused values are left alone. Returns the next
 * state and the ids applied.
 */
export function applyRemote(state: SyncState, settings: readonly SyncedSetting[], remote: SettingsMap): { state: SyncState; applied: string[] } {
  const t = { ...state.t };
  const last = { ...state.last };
  const applied: string[] = [];
  for (const s of settings) {
    const r = remote[s.id];
    if (!r || typeof r.t !== 'number' || !(r.t > (t[s.id] ?? 0))) continue;
    let v: unknown;
    try { v = s.parse(r.v); } catch { v = undefined; }
    if (v === undefined) continue;
    try {
      if (json(s.get()) !== json(v)) { s.set(v); applied.push(s.id); }
      last[s.id] = json(s.get());
      t[s.id] = r.t;
    } catch { /* a setting that cannot be applied keeps this device's value */ }
  }
  return { state: { ...state, t, last }, applied };
}

export interface SettingsSyncDeps {
  api: SettingsSyncApi;
  /** The signed-in REAL account (null for a guest or no session). */
  userId: () => string | null;
  /** The synced settings. A function, so the list is read after every module has loaded. */
  settings: () => readonly SyncedSetting[];
  now?: () => number;
  load?: () => string | null;
  save?: (raw: string) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
  /** Told the ids just taken from the account (the Settings page re-reads its sliders). */
  onApplied?: (ids: string[]) => void;
}

export interface SettingsSync {
  /** Look at the settings now; a change found is sent. */
  noteInput(): void;
  /** Ask the account (and send anything pending). Resolves when the call has settled. */
  sync(): Promise<void>;
  /** Send only if this device has something pending. */
  flush(): Promise<void>;
  /** Not switched off (the SQL is there, as far as this session knows). */
  active(): boolean;
  /** When the account last answered (0: not this session). */
  lastSyncedAt(): number;
}

export function createSettingsSync(deps: SettingsSyncDeps): SettingsSync {
  const now = deps.now ?? (() => Date.now());
  const load = deps.load ?? (() => { try { return localStorage.getItem(SETTINGS_SYNC_KEY); } catch { return null; } });
  const save = deps.save ?? ((raw: string) => { try { localStorage.setItem(SETTINGS_SYNC_KEY, raw); } catch { /* lasts this session */ } });
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));

  let state: SyncState | null = null;
  let off = false;
  let running: Promise<void> | null = null;
  let again = false;
  let retryMs = RETRY_MIN_MS;
  let retryTimer: unknown = null;
  let syncedAt = 0;

  const read = (): SyncState => (state ??= parseSyncState(load()));
  const write = (next: SyncState): void => {
    const before = state ? json(state) : '';
    state = next;
    const after = json(next);
    if (after !== before) save(after);
  };
  const scan = (): boolean => {
    const r = scanSettings(read(), deps.settings(), now());
    write(r.state);
    return r.changed;
  };

  async function once(): Promise<void> {
    const uid = deps.userId();
    if (off || !uid) return;
    scan();
    write(rebaseForAccount(read(), deps.settings(), uid));
    const sent = changesToSend(read(), deps.settings());
    const res = await deps.api.sync(sent);
    if (res.status === 'absent') { off = true; return; }
    if (res.status !== 'ok') { scheduleRetry(); return; }
    retryMs = RETRY_MIN_MS;
    syncedAt = now();
    // The account changed under the call (a sign-out, another account): this answer is not for who is here now.
    if (deps.userId() !== uid) return;
    // A setting the player changed while the call was in flight is newer than the answer: found first, kept, sent next.
    const changedMeanwhile = scan();
    const r = applyRemote(read(), deps.settings(), res.settings);
    write({ ...r.state, dirty: changedMeanwhile });
    if (r.applied.length) { try { deps.onApplied?.(r.applied); } catch { /* a listener never breaks the sync */ } }
    if (changedMeanwhile) again = true;
  }

  function scheduleRetry(): void {
    if (retryTimer != null) return;
    retryTimer = setTimer(() => { retryTimer = null; void run(); }, retryMs);
    retryMs = Math.min(RETRY_MAX_MS, retryMs * 2);
  }

  function run(): Promise<void> {
    if (running) { again = true; return running; }
    if (retryTimer != null) { clearTimer(retryTimer); retryTimer = null; }
    running = (async () => {
      try {
        do { again = false; await once(); } while (again && !off);
      } catch { scheduleRetry(); } finally { running = null; }
    })();
    return running;
  }

  return {
    noteInput() {
      if (off) return;
      const changed = scan();
      if ((changed || read().dirty) && deps.userId()) void run();
    },
    sync: () => run(),
    flush() {
      if (off) return Promise.resolve();
      scan();
      return read().dirty && deps.userId() ? run() : Promise.resolve();
    },
    active: () => !off,
    lastSyncedAt: () => syncedAt,
  };
}

/**
 * THE TRIGGERS. A setting only ever changes because the player did something, so one passive listener on input arms
 * ONE timer (never reset while armed) and the look happens `SCAN_DELAY_MS` later: no polling, nothing per frame.
 * Hiding the tab sends what is pending; coming back after `REFRESH_AFTER_MS` asks the account again.
 */
export function installSettingsSyncTriggers(sync: SettingsSync, win: Window = window): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const arm = (): void => {
    if (timer != null || !sync.active()) return;
    timer = setTimeout(() => { timer = null; sync.noteInput(); }, SCAN_DELAY_MS);
  };
  const onVisibility = (): void => {
    if (win.document.visibilityState === 'hidden') { void sync.flush(); return; }
    if (sync.active() && Date.now() - sync.lastSyncedAt() > REFRESH_AFTER_MS) void sync.sync();
  };
  const onOnline = (): void => { void sync.flush(); };
  const opts = { capture: true, passive: true } as const;
  win.addEventListener('pointerup', arm, opts);
  win.addEventListener('keyup', arm, opts);
  win.document.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('online', onOnline);
  // THE FIRST LOOK, soon after startup: what the settings are before the player touches anything, so a change made
  // in this session is told apart from a value the device already had.
  arm();
  return () => {
    if (timer != null) clearTimeout(timer);
    win.removeEventListener('pointerup', arm, opts);
    win.removeEventListener('keyup', arm, opts);
    win.document.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('online', onOnline);
  };
}
