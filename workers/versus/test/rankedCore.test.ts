/**
 * VERSUS ON CLOUDFLARE — RANKED DUOS on a fake clock: the party, the team identity, the table seated by the Edge
 * Function's own seating handler (from a fake Supabase), the both-ready close and its 30 s overtime, no pause (absence =
 * auto), leaving, and the end: ONE `ranked_finish` job carrying the placement, the rating's inputs and the duo run.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HEROES, type PreparedCombatSide } from '@game/sim';
import { engineContentRevision, versusHeroSelectMs, VERSUS_PROTOCOL } from '@game/sim/versus/server';
import { parseDuosHistory } from '@game/sim/versus/duosHistory';
import { DISCONNECT_GRACE_MS, newRoomState, RoomCore, turnSeconds, type CoreDeps, type CoreEffects, type CoreState } from '../src/core/roomCore';
import { memberBoard, RANKED_AWAY_GRACE_MS, RANKED_DEAL_FALLBACK_MS, type RankedService } from '../src/core/rankedMatch';
import { LocalRankedService } from '../src/rankedService';
import { stateFromEntries, valueOfKey } from '../src/core/storage';

interface Case { name: string; matchSeed: number; round: number; p1: PreparedCombatSide; p2: PreparedCombatSide }
const FIXTURE = JSON.parse(readFileSync(fileURLToPath(new URL('../../../packages/sim/src/versus/fixtures/parity.v1.json', import.meta.url)), 'utf8')) as { cases: Case[] };
const STRONG = FIXTURE.cases.find((c) => c.p1.board.length === 7)!.p1;
const MID = FIXTURE.cases[1]!.p2;

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const TEAM = '99999999-9999-4999-8999-999999999999';
const T0 = Date.UTC(2026, 9, 28, 12, 0, 0);
const HERO_IDS = HEROES.slice(0, 6).map((h) => h.id);

function deps(): CoreDeps {
  let s = 99;
  let u = 0;
  return { random31: () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff), uuid: () => `eeeeeeee-eeee-4eee-8eee-${String(++u).padStart(12, '0')}` };
}

class H {
  now = T0;
  core: RoomCore;
  log: CoreEffects[] = [];
  constructor(state?: CoreState) {
    this.core = new RoomCore(state ?? newRoomState({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac', name: 'Party', hostUserId: U1, displayName: 'One', profile: {}, setId: 'set1', contentRevision: engineContentRevision(), protocol: VERSUS_PROTOCOL, options: { v: 1, mode: 'ranked_duos', modifiers: [] } }, this.now), deps());
  }
  async op(user: string, op: string, args: Record<string, unknown> = {}): Promise<any> {
    const { data, effects } = await this.core.op(user, op, args, this.now);
    this.log.push(effects);
    return data;
  }
  async advance(ms: number): Promise<void> { this.now += ms; this.log.push(await this.core.tick(this.now)); }
  get r() { return this.core.ranked!; }
  get g() { return this.r.m; }
  get id() { return this.g.id; }
  persisted() { return this.log.flatMap((f) => f.persist); }
}

/** The pair in round 1's shop with the table seated (`svc`: the fake Supabase). */
async function inShop(svc: RankedService = new LocalRankedService()): Promise<H> {
  const h = new H();
  h.core.connect(U1, h.now);
  h.core.connect(U2, h.now);
  await h.op(U2, 'join', { as: 'player', display: 'Two', profile: {}, content: engineContentRevision(), protocol: VERSUS_PROTOCOL });
  await h.op(U1, 'start');
  await h.op(U1, 'gate');
  await h.op(U2, 'gate');
  // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): the gates ask for the team AND the table; the heroes come after it.
  expect(h.log.at(-1)!.ranked.team).toBe(true);
  expect(h.log.at(-1)!.ranked.seat).toBe(true);
  h.log.push(h.core.rankedSetTeam(await svc.ensureTeam(U1, U2), h.now));
  h.log.push(await h.core.rankedSeat(svc, h.now));
  expect(h.r.r.seated_at).not.toBeNull();
  expect(h.r.r.dealt).toBe('table');
  await h.op(U1, 'pick_hero', { matchId: h.id, index: 0 });
  await h.op(U2, 'pick_hero', { matchId: h.id, index: 0 });
  expect(h.g.phase).toBe('shop');
  await h.op(U1, 'intro_done', { matchId: h.id });
  await h.op(U2, 'intro_done', { matchId: h.id });
  expect(h.g.shop_deadline).toBe(h.now + turnSeconds(1, 'ranked_duos') * 1000);
  return h;
}

const lock = (h: H, u: string, side: PreparedCombatSide) => h.op(u, 'submit', { matchId: h.id, round: h.g.round, seq: 1, side: structuredClone(side), final: true, checkpoint: null });

describe('Ranked Duos room (Cloudflare) — the party and the table', () => {
  it('two seats, both gates: a ranked match; the table seats three recorded teams with the Edge Function\'s handler', async () => {
    const svc: RankedService = { ensureTeam: async () => ({ teamId: TEAM, name: 'The Pair', division: 2 }), soloSample: async () => [], duoSample: async () => ({ rows: [], names: {} }) };
    const h = await inShop(svc);
    expect(h.r.r.ranked_team).toBe(TEAM);
    const json = h.r.json();
    expect(json.teams).toHaveLength(4);
    expect(json.teamName).toBe('The Pair');
    expect(json.seated).toBe(true);
    const table = await h.op(U1, 'ranked_table', { matchId: h.id });
    expect((table.served as unknown[]).length).toBe(6);
    // No samples at all: generated teams, so the match is unrated (the SQL's 'generated').
    expect(h.r.r.unrated).toBe('generated');
  });

  it('a Versus room never turns into a party, and a party never into a Versus room', async () => {
    const h = new H();
    h.core.connect(U1, h.now);
    await expect(h.op(U1, 'set_options', { options: { v: 1, mode: 'duel', modifiers: [] } })).rejects.toThrow('bad_mode');
  });
});

describe('Ranked Duos room (Cloudflare) — the close (R-RANKED-DUOS-GATE-01)', () => {
  it('both ended: the round closes and resolves at once; one fight of the four teams carries the live result', async () => {
    const h = await inShop();
    await lock(h, U1, STRONG);
    expect(h.g.phase).toBe('shop');
    await lock(h, U2, MID);
    expect(h.g.phase).toBe('combat');
    const rows = await h.op(U1, 'ranked_rounds', { matchId: h.id, from: 1 });
    expect(rows).toHaveLength(1);
    expect(rows[0].fights.some((f: { a_team: string; b_team: string; live_result: unknown }) => (f.a_team === 'a' || f.b_team === 'a') && f.live_result != null)).toBe(true);
    expect(Object.keys(rows[0].vitals).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('one never ends: the round waits past 0:00 for the 30 s overtime, then closes on their candidate', async () => {
    const h = await inShop();
    await lock(h, U1, STRONG);
    await h.op(U2, 'submit', { matchId: h.id, round: 1, seq: 1, side: structuredClone(MID), final: false, checkpoint: null });
    await h.advance(turnSeconds(1, 'ranked_duos') * 1000 + 1000);
    expect(h.g.phase).toBe('shop'); // past 0:00, still open for the teammate
    await h.advance(30_000);
    expect(h.g.phase).toBe('combat');
  });

  it('identical rooms produce identical rounds (deterministic)', async () => {
    const a = await inShop();
    const b = await inShop();
    for (const h of [a, b]) { await lock(h, U1, STRONG); await lock(h, U2, MID); }
    const da = (await a.op(U1, 'ranked_rounds', { matchId: a.id }))[0].digest;
    const db = (await b.op(U1, 'ranked_rounds', { matchId: b.id }))[0].digest;
    expect(da).toBe(db);
  });
});

describe('Ranked Duos room (Cloudflare) — absence, leaving, the end', () => {
  it('no pause: an absent player is on auto after the grace (their last board plays); back = off auto', async () => {
    const h = await inShop();
    h.core.disconnect(U2, h.now);
    await h.advance(DISCONNECT_GRACE_MS);
    expect(h.g.paused_at).toBeNull();
    // A short drop is not an absence (R-RANKED-DUOS-AWAY-GRACE-01): away only after the reconnect grace.
    expect(h.g.seats.find((s) => s.seat === 'p2')!.auto).toBe(false);
    await h.advance(RANKED_AWAY_GRACE_MS - DISCONNECT_GRACE_MS);
    expect(h.g.seats.find((s) => s.seat === 'p2')!.auto).toBe(true);
    await lock(h, U1, STRONG);
    expect(h.g.phase).toBe('combat'); // an auto seat counts as ended
    h.core.connect(U2, h.now);
    expect(h.g.seats.find((s) => s.seat === 'p2')!.auto).toBe(false);
  });

  it('a concede is for good (R-RANKED-DUOS-CONCEDE-01): the teammate plays on, and the conceder seat takes nothing again', async () => {
    const h = await inShop();
    await h.op(U1, 'forfeit', { matchId: h.id });
    const p1 = h.g.seats.find((s) => s.seat === 'p1')!;
    expect(p1.left_at).not.toBeNull();
    expect(p1.auto).toBe(true);
    expect(h.g.phase).toBe('shop'); // not over: my teammate is still in
    expect((h.r.json().leftAt as Record<string, string>).p1).toBeTruthy(); // the client reads this to keep me out
    // A reload: the client comes back and tries to play the seat again.
    h.core.connect(U1, h.now);
    expect(h.g.seats.find((s) => s.seat === 'p1')!.auto).toBe(true); // back is not un-conceded
    await expect(lock(h, U1, STRONG)).rejects.toThrow('left');
    await lock(h, U2, MID); // the teammate ends the turn: my board plays on auto
    expect(h.g.phase).toBe('combat');
  });

  it('both leave: the pair is placed, the match ends, and ONE ranked_finish job carries everything', async () => {
    const h = await inShop({ ensureTeam: async () => ({ teamId: TEAM, name: null, division: 0 }), soloSample: async () => [], duoSample: async () => ({ rows: [], names: {} }) });
    await lock(h, U1, STRONG);
    await lock(h, U2, MID);
    await h.op(U1, 'combat_ready', { matchId: h.id, round: 1 });
    await h.op(U2, 'combat_ready', { matchId: h.id, round: 1 });
    await h.op(U1, 'leave');
    expect(h.g.phase).toBe('shop');
    await h.op(U2, 'leave');
    expect(h.g.phase).toBe('complete');
    const jobs = h.persisted().filter((j) => j.kind === 'ranked_finish');
    expect(jobs).toHaveLength(1);
    const row = jobs[0]!.row as { placement: number; rounds: unknown[]; submissions: unknown[]; match: { ranked_team: string } };
    expect(row.placement).toBeGreaterThanOrEqual(2);
    expect(row.rounds).toHaveLength(1);
    expect(row.submissions).toHaveLength(2); // both live boards of round 1, for the duo run
    expect(row.match.ranked_team).toBe(TEAM);
  });

  it('played to the end: a placement, and the room is a party again', async () => {
    const h = await inShop();
    let guard = 0;
    while (h.g.phase !== 'complete' && guard++ < 60) {
      await lock(h, U1, STRONG);
      await lock(h, U2, STRONG);
      if (h.g.phase === 'combat') { await h.op(U1, 'combat_ready', { matchId: h.id, round: h.g.round }); await h.op(U2, 'combat_ready', { matchId: h.id, round: h.g.round }); }
    }
    expect(h.g.phase).toBe('complete');
    expect(h.r.r.teams.find((t) => t.team === 'a')!.placement).not.toBeNull();
    expect(h.core.state.room.status).toBe('open');
    // DUOS MATCH HISTORY (R-DUOS-HISTORY-01): the finish job carries the whole table, the live pair's boards included.
    const fin = h.persisted().find((j) => j.kind === 'ranked_finish')!.row as { history: unknown; placement: number };
    const hist = parseDuosHistory(fin.history)!;
    expect(hist.mode).toBe('ranked_duos');
    expect(hist.teams).toHaveLength(4);
    const live = hist.teams.find((t) => t.team === 'a')!;
    expect(live.kind).toBe('live');
    expect(live.placement).toBe(fin.placement);
    expect(live.members.map((m) => m.userId)).toEqual([U1, U2]);
    expect(live.members.every((m) => m.board && m.board.minions.length === STRONG.board.length && m.board.round === h.g.round)).toBe(true);
    for (const t of hist.teams.filter((x) => x.team !== 'a')) {
      expect(t.kind).not.toBe('live');
      expect(t.members).toHaveLength(2);
      expect(t.members.every((m) => m.userId === undefined && m.heroId !== '')).toBe(true);
    }
    // Table order: by placement, a team still standing ahead of the placed ones below it.
    const places = hist.teams.map((t) => t.placement ?? 1.5);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it('the duo run records EVERY round\'s boards, the deciding round included (R-RANKED-DUOS-RECORD-01)', async () => {
    // Owner ruling 2026-11-02: Ranked Duos records are 1:1 with ranked solo, which records every round it fought. The
    // round that placed the team never opened a next shop, so its boards never folded into the record: every Cloudflare
    // duo run on the live project ended one round short (duo_runs.last_round = the match's round - 1).
    const h = await inShop();
    const sent: Record<number, { p1: PreparedCombatSide; p2: PreparedCombatSide }> = {};
    let guard = 0;
    while (h.g.phase !== 'complete' && guard++ < 60) {
      const round = h.g.round;
      // A board per round and seat that is told apart from the others (odd rounds swap the two boards).
      const p1 = round % 2 ? STRONG : MID;
      const p2 = round % 2 ? MID : STRONG;
      sent[round] = { p1, p2 };
      await lock(h, U1, p1);
      await lock(h, U2, p2);
      if (h.g.phase === 'combat') { await h.op(U1, 'combat_ready', { matchId: h.id, round }); await h.op(U2, 'combat_ready', { matchId: h.id, round }); }
    }
    expect(h.g.phase).toBe('complete');
    const end = h.g.round;
    expect(end).toBeGreaterThan(1);
    const fin = h.persisted().filter((j) => j.kind === 'ranked_finish');
    expect(fin).toHaveLength(1);
    const row = fin[0]!.row as { rounds: { round: number }[]; submissions: { round: number; seat: string; prepared_side: unknown }[] };
    const committed = row.rounds.map((r) => r.round);
    expect(committed).toEqual(Array.from({ length: end }, (_, i) => i + 1));
    // Both live seats, every committed round, exactly once: the deciding round too, with the board it fought.
    expect(row.submissions.map((s) => `${s.round}${s.seat}`)).toEqual(committed.flatMap((r) => [`${r}p1`, `${r}p2`]));
    for (const s of row.submissions) expect(s.prepared_side).toEqual(sent[s.round]![s.seat as 'p1' | 'p2']);
    // And the room's own storage holds the deciding round's boards (a restore before the write still has them).
    expect((valueOfKey(h.core.state, `rhist:${end}`) as unknown[] | undefined)?.length).toBe(2);
  });

  it('a round that never resolved is not recorded (the pair left mid-shop): only fought rounds, like solo', async () => {
    const h = await inShop({ ensureTeam: async () => ({ teamId: TEAM, name: null, division: 0 }), soloSample: async () => [], duoSample: async () => ({ rows: [], names: {} }) });
    await lock(h, U1, STRONG);
    await lock(h, U2, MID);
    await h.op(U1, 'combat_ready', { matchId: h.id, round: 1 });
    await h.op(U2, 'combat_ready', { matchId: h.id, round: 1 });
    expect(h.g.round).toBe(2);
    await lock(h, U1, MID); // round 2: one lock, then both leave before it resolves
    await h.op(U1, 'leave');
    await h.op(U2, 'leave');
    const row = h.persisted().find((j) => j.kind === 'ranked_finish')!.row as { submissions: { round: number; seat: string }[] };
    expect(row.submissions.map((s) => `${s.round}${s.seat}`)).toEqual(['1p1', '1p2']);
  });

  it('the table could not be seated yet: the heroes are dealt the old way when it is late, the round waits in resolving and resolves once it is', async () => {
    const h = new H();
    h.core.connect(U1, h.now);
    h.core.connect(U2, h.now);
    await h.op(U2, 'join', { as: 'player', display: 'Two', profile: {}, content: engineContentRevision(), protocol: VERSUS_PROTOCOL });
    await h.op(U1, 'start');
    await h.op(U1, 'gate');
    await h.op(U2, 'gate');
    // OPPONENTS FIRST: no table yet = no heroes yet; a self-registered offer is ignored and a pick is refused.
    await h.op(U1, 'register_offer', { matchId: h.id, offer: HERO_IDS.slice(0, 3) });
    expect(h.r.g.priv.p1!.hero_offer).toBeNull();
    await expect(h.op(U1, 'pick_hero', { matchId: h.id, index: 0 })).rejects.toThrow('not_dealt');
    expect(h.g.hero_deadline).toBeNull();
    await h.advance(RANKED_DEAL_FALLBACK_MS);
    expect(h.r.r.dealt).toBe('fallback');
    expect(h.r.g.priv.p1!.hero_offer).toHaveLength(3);
    expect(h.g.hero_deadline).toBe(h.now + versusHeroSelectMs(h.g.set_id));
    for (const u of [U1, U2]) await h.op(u, 'pick_hero', { matchId: h.id, index: 0 });
    for (const u of [U1, U2]) await h.op(u, 'intro_done', { matchId: h.id });
    await lock(h, U1, MID);
    await lock(h, U2, MID);
    expect(h.g.phase).toBe('resolving');
    expect(h.r.r.seat_retry_at).not.toBeNull();
    h.log.push(await h.core.rankedSeat(new LocalRankedService(), h.now));
    expect(h.g.phase).toBe('combat');
  });

  it('a party rebuilt from its storage keys mid-match carries on identically', async () => {
    const h = await inShop();
    await lock(h, U1, STRONG);
    const store = new Map<string, unknown>();
    for (const fx of h.log) for (const k of fx.dirty) {
      const v = valueOfKey(h.core.state, k);
      if (v === undefined) store.delete(k); else store.set(k, structuredClone(v));
    }
    const revived = new H(stateFromEntries(store)!);
    revived.now = h.now;
    revived.core.restoreSockets([U1, U2], h.now);
    await lock(revived, U2, MID);
    await lock(h, U2, MID);
    const d1 = (await h.op(U1, 'ranked_rounds', { matchId: h.id }))[0].digest;
    const d2 = (await revived.op(U1, 'ranked_rounds', { matchId: h.id }))[0].digest;
    expect(d2).toBe(d1);
  });
});

describe('Ranked Duos room (Cloudflare) — passing (R-DUOS-PASS-RANKED-01)', () => {
  // Owner 2026-11-01: "duos keeps saying pass returned. why?" A plain turn-1 drag pass of a Shop Spell (Lantern Light)
  // from hand, Gold and time left, the teammate's hand not full: the Cloudflare room refused it `not_duos`, because its
  // pass gate read `mode === 'duos'` alone while Ranked Duos passes the same way (the SQL's `versus_duos__is`).
  const lantern = { uid: 'L1', cardId: 'lanternlight', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false, passFrom: 'hand' };

  it('a manual pass of a spell from hand reaches the live teammate, is answered, and the opponents never see it', async () => {
    const h = await inShop();
    await h.op(U2, 'duos_hand_room', { matchId: h.id, room: 5 });
    const row = await h.op(U1, 'duos_pass', { matchId: h.id, round: 1, seq: 0, card: lantern });
    expect(row).toMatchObject({ from_seat: 'p1', to_seat: 'p2', status: 'sent', round: 1 });
    expect(h.core.passAudience(h.log.at(-1)!.passes[0]!).sort()).toEqual([U1, U2].sort());
    const rows = await h.op(U2, 'duos_passes', { matchId: h.id, from: 1 });
    expect(rows.map((r: { card: { cardId: string } }) => r.card.cardId)).toEqual(['lanternlight']);
    expect((await h.op(U2, 'duos_answer_pass', { matchId: h.id, fromSeat: 'p1', seq: 0, landed: true })).status).toBe('landed');
    // Turn 2 too (the owner's second refusal): the next round's pass goes through.
    await lock(h, U1, STRONG);
    await lock(h, U2, MID);
    await h.op(U1, 'combat_ready', { matchId: h.id, round: 1 });
    await h.op(U2, 'combat_ready', { matchId: h.id, round: 1 });
    expect(h.g.phase).toBe('shop');
    expect(h.g.round).toBe(2);
    await expect(h.op(U2, 'duos_pass', { matchId: h.id, round: 2, seq: 0, card: { ...lantern, uid: 'L2' } })).resolves.toMatchObject({ from_seat: 'p2', to_seat: 'p1', round: 2 });
    // The rest of the card-pass rules hold here as in Versus Duos.
    await expect(h.op(U1, 'duos_pass', { matchId: h.id, round: 1, seq: 1, card: lantern })).rejects.toThrow('not_shop');
    await expect(h.op(U1, 'duos_pass', { matchId: h.id, round: 2, seq: 1, card: { cardId: 'lanternlight', passFrom: 'board' } })).rejects.toThrow('bad_card');
  });
});

describe('memberBoard (versus_ranked_duos__member_board)', () => {
  it('serves the round\'s own board, the last one past the end, an empty one in a gap, nothing before the start', () => {
    const solo = { kind: 'solo', boards: [{ wave: 2, minions: [1] }, { wave: 4, minions: [2] }] };
    expect(memberBoard(solo, 1).form).toBe('none');
    expect(memberBoard(solo, 2)).toEqual({ form: 'snapshot', board: { wave: 2, minions: [1] } });
    expect(memberBoard(solo, 9)).toEqual({ form: 'snapshot', board: { wave: 4, minions: [2] } });
    expect((memberBoard(solo, 3).board as { minions: unknown[] }).minions).toEqual([]);
    const duo = { kind: 'duo', rounds: [{ round: 1, side: { board: [1], state: {} } }, { round: 3, side: { board: [3], state: {} } }] };
    expect(memberBoard(duo, 2)).toEqual({ form: 'side', board: { board: [], state: {} } });
    expect(memberBoard({ kind: 'generated' }, 2).form).toBe('none');
  });
});

describe('Ranked Duos room (Cloudflare) — longer turns 6 and 9 (R-VERSUS-TURN-TIME-02), +20% (R-VERSUS-TURN-TIME-03)', () => {
  it('the server deadline is the +20% Versus clock: rounds 6 and 9 keep their bonus on top', async () => {
    const h = await inShop();
    const lengths: number[] = [];
    for (let round = 1; round <= 10; round++) {
      expect(h.g.round).toBe(round);
      lengths.push((h.g.shop_deadline! - h.now) / 1000);
      await lock(h, U1, STRONG);
      await lock(h, U2, STRONG);
      expect(h.g.phase).toBe('combat');
      await h.op(U1, 'combat_ready', { matchId: h.id, round });
      await h.op(U2, 'combat_ready', { matchId: h.id, round });
    }
    expect(lengths).toEqual([32, 35, 41, 47, 53, 98, 74, 82, 118, 94]);
  });
});

describe('Ranked Duos room (Cloudflare) — both players gone for good, alarms only (R-RANKED-DUOS-ALARM-01)', () => {
  /** What the Durable Object does on its own: sleep to `nextAlarm`, tick, repeat. Nothing else wakes the room. */
  async function alarmsOnly(h: H, forMs: number): Promise<void> {
    const end = h.now + forMs;
    for (;;) {
      const next = h.core.nextAlarm(h.now);
      if (next == null || next > end) return;
      h.now = next;
      h.log.push(await h.core.tick(h.now));
    }
  }

  it('the rounds keep playing on auto and the match still ends (no stall in a shop whose close is already past)', async () => {
    const h = await inShop();
    await lock(h, U1, STRONG);
    await lock(h, U2, MID);
    expect(h.g.phase).toBe('combat');
    h.core.disconnect(U1, h.now);
    h.core.disconnect(U2, h.now);
    await alarmsOnly(h, 15 * 60_000);
    // Before the fix, the shop after the first all-auto combat view never closed: its close time was already in the
    // past, so no alarm was set for it, and the 10 minute abandon backstop had no alarm of its own.
    expect(h.g.round).toBeGreaterThan(2);
    expect(h.g.phase).toBe('complete');
    expect(h.persisted().filter((j) => j.kind === 'ranked_finish')).toHaveLength(1);
  });
});
