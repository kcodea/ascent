// @vitest-environment jsdom
/**
 * R-SESSION-SAVE-MOVED-01 (player report 2026-11-28, Rooks: "When I went back to it, I played a few rounds then it
 * essentially errored out ... took me back to ... when I left the ranked game ... then it did it again a round later").
 *
 * The real client sync (`createCloudSave`) against the real game session rules (`SessionCore`) and a model of the
 * Supabase row (`put_saved_run` / `session_cf_flush`, one row per account, revision-checked). A session game's per-round
 * save is held on the hub and written to the row under THIS device's id; Continue's claim goes to Supabase directly.
 * Those two paths drifted apart and the device was told its own game had "moved to another device".
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createCloudSave, deviceId, loadLease, noteLocalSave, saveProgress, type CloudRow, type CloudRowMeta, type CloudSaveApi, type PutResult } from './cloudSave';
import { SessionCore, SessionError, newSessionMeta } from '../../../workers/versus/src/core/sessionCore';

const U = 'user-1';
const G = 'run:G';
const save = (wave: number, phase = 'recruit'): string => JSON.stringify({ run: JSON.stringify({ wave, phase }), actions: [] });

/** A game session (real rules), the Supabase row (a model of the SQL), and the client sync, on one fake clock. */
function world() {
  let row: (CloudRowMeta & { content: string }) | null = null;
  const sbPut = (runKey: string, expected: number, device: string, content: string | null): PutResult => {
    const at = new Date(now).toISOString();
    if (!row) {
      if (expected === 0 && content !== null) { row = { runKey, revision: 1, deviceId: device, updatedAt: at, content }; return { status: 'ok', revision: 1 }; }
      return { status: 'conflict', current: null };
    }
    if ((row.runKey === runKey && row.revision === expected) || (expected === 0 && content !== null && row.runKey !== runKey)) {
      row = { runKey, revision: row.revision + 1, deviceId: device, updatedAt: at, content: content ?? row.content };
      return { status: 'ok', revision: row.revision };
    }
    return { status: 'conflict', current: { runKey: row.runKey, revision: row.revision, deviceId: row.deviceId, updatedAt: row.updatedAt } };
  };
  const session = new SessionCore(newSessionMeta('G', 0));
  let held = '';
  let publisherHere = true;
  let quietSince: number | null = null;
  let now = 1_000_000;
  /** The session's alarm / park: write the held save when it is due. */
  const flush = (): void => {
    const plan = session.plan(now, publisherHere, quietSince, false);
    const m = session.meta.save;
    if (!plan?.save || !m) return;
    const r = sbPut(m.runKey, m.base, m.deviceId, held);
    session.flushed(plan, r.status === 'ok'
      ? { save: { status: 'ok', revision: r.revision } }
      : { save: { status: 'conflict', current: r.status === 'conflict' && r.current ? { run_key: r.current.runKey, revision: r.current.revision, device_id: r.current.deviceId, updated_at: r.current.updatedAt } : null } }, now);
  };
  let local = '';
  const api: CloudSaveApi = {
    fetchMeta: async () => (row ? { runKey: row.runKey, revision: row.revision, deviceId: row.deviceId, updatedAt: row.updatedAt } : null),
    fetchRow: async () => (row ? { runKey: row.runKey, revision: row.revision, deviceId: row.deviceId, updatedAt: row.updatedAt, payload: { v: 1, save: row.content } } as CloudRow : null),
    put: async (a) => {
      if (!a.payload) return sbPut(a.runKey, a.expected, a.deviceId, null); // a claim: Supabase directly, never the session
      try {
        const rev = session.save(U, a.runKey, a.expected, a.deviceId, now);
        held = a.payload.save;
        return { status: 'ok', revision: rev };
      } catch (e) {
        if (e instanceof SessionError && e.code === 'conflict') {
          const m = session.meta.moved!;
          return { status: 'conflict', current: { runKey: m.run_key, revision: m.revision, deviceId: m.device_id, updatedAt: m.updated_at } };
        }
        throw e;
      }
    },
    clear: async () => 'ok',
  };
  const moved: (CloudRowMeta | null)[] = [];
  const cs = createCloudSave({
    api, userId: () => U, readLocal: () => local, seatRuns: () => undefined,
    onMoved: (c) => { moved.push(c); },
    heldBySession: () => true,
    progressOf: saveProgress,
  });
  return {
    session, cs, moved,
    get local() { return local; },
    row: () => row,
    /** A shop start's autosave (store.ts writeSave): local first, then the upload. */
    shopStart: async (content: string): Promise<void> => { local = content; noteLocalSave(G, now); await cs.requestUpload(); },
    /** Save & Quit: the held save is written now, and the game's live socket goes. */
    saveAndQuit: async (content: string): Promise<void> => {
      local = content; noteLocalSave(G, now); await cs.requestUpload();
      publisherHere = false; quietSince = now;
      session.park(U, now); flush();
    },
    /** The title's reconcile (store.ts syncCloudAtTitle): adopt writes the row's save into the local slot. */
    titleReconcile: async (): Promise<string> => {
      const { decision, row: r } = await cs.checkAtTitle(G);
      if (decision === 'adopt' && r) { local = r.payload.save; cs.adopted(r); }
      if (decision === 'push') await cs.requestUpload();
      return decision;
    },
    continueGame: async (opts: { live: boolean }): Promise<void> => {
      await cs.claim();
      await cs.idle();
      if (opts.live) { publisherHere = true; quietSince = null; }
    },
    goQuiet: (): void => { publisherHere = false; quietSince = now; },
    tick: (ms: number): void => { now += ms; flush(); },
    tabReturn: () => cs.movedElsewhere(),
    /** A content-less claim of the row straight on Supabase, by `device`. */
    sbClaim: (device: string): PutResult => sbPut(row!.runKey, row!.revision, device, null),
  };
}

beforeEach(() => { localStorage.clear(); });

describe('R-SESSION-SAVE-MOVED-01: a resumed session game is never told it moved to another device', () => {
  it('Continue claims past a session still holding a save: the session learns the claim, its next write lands, nothing is reported', async () => {
    const w = world();
    for (let r = 1; r <= 3; r++) { await w.shopStart(save(r)); w.tick(40_000); }
    await w.saveAndQuit(save(4)); // Save & Quit at round 4: the row holds round 4
    w.tick(20 * 60_000);
    await w.titleReconcile();
    await w.continueGame({ live: true });
    for (let r = 5; r <= 7; r++) { await w.shopStart(save(r)); w.tick(40_000); } // held on the hub, the row stays at 4
    // The screen leaves the game (the title) and Continue is pressed again: the session still holds round 7, unwritten.
    w.goQuiet();
    await w.titleReconcile();
    await w.continueGame({ live: false });
    w.tick(70_000); // the session goes to write its held save (the player is quiet)
    await w.shopStart(save(8));
    w.tick(70_000);
    expect(w.moved).toEqual([]);
    expect(w.session.meta.moved).toBeNull();
    expect(saveProgress(w.row()!.content)).toBe(8); // the row moved on with the game, never stuck at round 4
  });

  it('after the session writes the row (the player quiet), coming back to the tab does not report a move', async () => {
    const w = world();
    await w.shopStart(save(1));
    await w.saveAndQuit(save(2));
    await w.titleReconcile();
    await w.continueGame({ live: false }); // resumed with no live socket: the session writes each save a minute later
    await w.shopStart(save(3));
    w.tick(70_000); // written by the session under this device's id; the lease trails the row by one
    expect(await w.tabReturn()).toBe(false);
    expect(w.moved).toEqual([]);
    expect(loadLease()!.revision).toBe(w.row()!.revision);
  });

  it('the title never adopts an older copy of this device own game over a newer local save', async () => {
    const w = world();
    await w.shopStart(save(1));
    await w.saveAndQuit(save(2)); // the row: round 2, written under this device's id
    await w.titleReconcile();
    await w.continueGame({ live: true });
    await w.shopStart(save(5)); // held on the hub; the local slot is at round 5, the row still at round 2
    w.sbClaim(deviceId()); // this device moved the row's revision on without that save (a claim whose answer was lost)
    expect(await w.titleReconcile()).toBe('push');
    expect(saveProgress(w.local)).toBe(5); // never rolled back to round 2
    expect(w.moved).toEqual([]);
  });

  it('a row ANOTHER device wrote is still reported as moved', async () => {
    const w = world();
    await w.shopStart(save(1));
    await w.saveAndQuit(save(2));
    await w.titleReconcile();
    await w.continueGame({ live: true });
    w.sbClaim('another-device'); // Continue on another device claims the run
    const m = await w.tabReturn();
    expect(m).not.toBe(false);
    expect(m && m.deviceId).toBe('another-device');
    await w.shopStart(save(3));
    w.goQuiet();
    w.tick(70_000); // the session's write is refused: that IS another device, so the run is marked moved
    expect(w.session.meta.moved?.device_id).toBe('another-device');
  });
});
