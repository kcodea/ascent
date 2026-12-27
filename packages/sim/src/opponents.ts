import { isEchoEffect } from '@game/core'; // what counts as an Echo (R-ECHO-WATCHER-01)
/**
 * Opponent board source (M3 step 4 — "serve realistic boards"). The enemy board for a wave can be drawn
 * from a pool of real `BoardSnapshot`s (captured player boards / authored boards) instead of the
 * procedural `omen`-minion threat board. `pickOpponent` is deterministic (seeded) and only returns a board
 * when the pool has a strength-matched candidate for the wave; otherwise it returns null and the caller
 * falls back to the procedural threat (`buildEnemyBoard`). So a thin pool degrades gracefully.
 *
 * Determinism scope (be honest about it): the pool is static FOR A SESSION — registered once at startup
 * from (a) the committed synthetic floor, (b) the local board library, and (c) the live Supabase fetch —
 * and never mutated mid-run, so every replay/odds-sim within the session is byte-identical. ACROSS
 * sessions the fetched remote boards can differ, so re-deriving an old run from its (seed, actions)
 * replay may serve different opponents than were actually fought. If exact cross-session reconstruction
 * ever matters (run archives, server-side replay validation), stamp the served opponent into the run
 * record at faceOmen — see the roadmap's async-PvP hardening note.
 */
import type { BoardMinion, Rng } from '@game/core';
import { CARD_INDEX , type SetId } from '@game/content';
import type { BoardSnapshot } from './snapshot';
import { MATCHMAKING, selectionWeight } from './matchmaking';

/**
 * The served-opponent pool. Starts empty and is filled ONCE at startup via `registerOpponents` (committed
 * synthetic floor + local board library + the Supabase fetch), then stays fixed for the session — see the
 * determinism-scope note above.
 */
export const OPPONENT_POOL: BoardSnapshot[] = [];

/**
 * Pick an opponent by WAVE — you face a board at the same development stage (same amount of shopping). This
 * matters: matching by win count instead served over-developed boards to early players (a wave-5 board with
 * 0 wins — a struggling run — landed on a turn-1 player as Tier-2 units). Within that wave, opponents are
 * served by SOURCE PRIORITY and otherwise FULLY RANDOM (no power weighting):
 *   1) the live Supabase shared pool (`remote`), then
 *   2) BOT boards (`origin: 'synthetic'`) —
 * picking uniformly at random within the highest non-empty tier. Locally stored player/friend boards are NOT
 * a tier (owner ruling 2026-08-16): they used to outrank the synthetic floor, which made a dev machine field
 * a lobby of its own saved runs.
 * Widens to the closest wave if none match exactly; null only on an empty pool (→ procedural fallback, rng
 * untouched). Consumes `rng` only when it returns a board. `power` is retained for signature stability but no
 * longer weights the pick (selection is fully random within the chosen tier).
 */
/** A stable identity for "the same opponent" — the board's stamped id when present (real self / friend / remote
 *  boards), else a content-derived key (committed / synthetic boards carry no id). Two boards with the same key
 *  are treated as the same opponent for the no-repeat rule. */
export function oppKey(s: BoardSnapshot): string {
  return s.id ? `id:${s.id}` : `k:${s.author ?? ''}:${s.seed}:${s.wave}:${s.power}:${s.minions.length}`;
}

export function pickOpponent(
  wave: number,
  power: number,
  rng: Rng,
  pool: BoardSnapshot[] = OPPONENT_POOL,
  /** Identities (`oppKey`) of boards the player faced too recently to serve again (the last N rounds). Excluded
   *  from the pick unless doing so would leave nothing to serve, in which case a repeat beats no opponent. */
  exclude: Set<string> = new Set(),
  /** Loss-streak softener input: the CURRENT loss streak when the softener is armed + unspent for this pick,
   *  else 0 (the caller — `nextOpponent` — gates the once-per-streak rule). See matchmaking.ts. */
  streakLosses = 0,
  /** The SET the asking run is pinned to. Boards built under a different set are excluded outright — their
   *  minions are that set's cards. Filtered HERE rather than at `registerOpponents` because the registry is
   *  shared across every run in the session, and two runs on different sets must both find their own boards. */
  setId: SetId = 'set1',
): BoardSnapshot | null {
  void power; // no longer weights the pick — kept so the call signature (and the recruit preview) stays stable
  // An EMPTY board is a real round of a recorded run (uploaded since 2026-10-17, R-LOBBY-08) and a lobby seat
  // serves it as that run's round, but it is never a per-wave OPPONENT: there is nothing to fight.
  pool = pool.filter((s) => (s.setId ?? 'set1') === setId && s.minions.length > 0); // legacy boards predate sets → they are set 1
  if (pool.length === 0) return null;
  // 1) Same WAVE (same development stage); widen to the closest available wave if none match exactly.
  const closestByWave = (set: BoardSnapshot[]): BoardSnapshot[] => {
    let c = set.filter((s) => s.wave === wave);
    if (c.length === 0) {
      const minDist = Math.min(...set.map((s) => Math.abs(s.wave - wave)));
      c = set.filter((s) => Math.abs(s.wave - wave) === minDist);
    }
    return c;
  };
  let candidates = closestByWave(pool);
  // 2) No-repeat: drop boards fought in the last few rounds (owner rule) — before source-tiering, so a fresh
  //    lower-priority board is preferred over repeating a higher-priority one. If that empties the same-wave
  //    set, WIDEN before surrendering: a fresh board from the nearest other wave beats an exact-wave repeat
  //    (the late-course pool thins out, so waves 16+17 could both collapse onto the same one nearby board and
  //    serve it back-to-back — owner report 2026-07-17). Only when the ENTIRE pool was fought recently is a
  //    repeat unavoidable (a repeat still beats no opponent).
  if (exclude.size) {
    const fresh = candidates.filter((s) => !exclude.has(oppKey(s)));
    if (fresh.length) candidates = fresh;
    else {
      const poolFresh = pool.filter((s) => !exclude.has(oppKey(s)));
      if (poolFresh.length) candidates = closestByWave(poolFresh);
    }
  }
  // 3) Source priority (owner ruling 2026-08-16): **Supabase snapshots only, then bot boards.** Locally
  //    stored player/friend boards are NO LONGER a tier of their own — they were being served ahead of the
  //    synthetic floor, which is how a dev machine ended up fielding a lobby of its own saved runs. They can
  //    still be reached, but only through the degenerate last resort below.
  const remote = candidates.filter((s) => s.remote);
  const bots = candidates.filter((s) => !s.remote && s.origin === 'synthetic');
  // Last resort is `candidates` rather than null so a wave with neither a remote nor a synthetic board still
  // fields SOMETHING instead of dropping to the procedural threat. In practice that only happens on a pool
  // with no Supabase reach and no floor for the wave — i.e. a local-only dev pool.
  const tier = remote.length ? remote : bots.length ? bots : candidates;
  // 4) Pick within the chosen tier. With win-rate weighting ON (matchmaking.ts — the LAST pipeline stage,
  //    so it can never override the wave filter / source cascade / no-repeat above), each candidate's chance
  //    is proportional to its ledger-derived band weight × the loss-streak softener. OFF = the exact legacy
  //    uniform pick. Both paths consume one rng draw — deterministic for a given (pool, records, seed).
  if (!MATCHMAKING.winrateWeighting) return tier[rng.int(tier.length)] ?? null;
  const weights = tier.map((s) => selectionWeight(s, streakLosses));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return tier[rng.int(tier.length)] ?? null; // degenerate all-zero → uniform, never empty
  let roll = (rng.int(1_000_000) / 1_000_000) * total;
  for (let i = 0; i < tier.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return tier[i]!;
  }
  return tier[tier.length - 1] ?? null;
}

/** A fresh, mutation-safe clone of a snapshot's board for handing to `simulate` (protects the static pool). */
export function opponentBoard(snap: BoardSnapshot): BoardMinion[] {
  const board: BoardMinion[] = snap.minions.map((m) => ({
    cardId: m.cardId,
    ...(m.sourceUid ? { sourceUid: m.sourceUid } : {}), // the owner's run-card uid: its uid-keyed combat mods name bodies by it (R-SYMMETRY-01)
    attack: m.attack,
    health: m.health,
    keywords: [...(m.keywords ?? [])],
    ...(m.golden ? { golden: true } : {}),
    ...(m.addedTribes && m.addedTribes.length ? { addedTribes: [...m.addedTribes] } : {}), // Anomaly Reactor: spell-added tribe → combat tribe2
    ...(m.bloodlust ? { bloodlust: true } : {}), // Bloodlust: pending Start-of-Combat immune strike
    ...(m.chosenOption !== undefined ? { chosenOption: m.chosenOption } : {}), // Choose One: the branch it became, so a served board reads the same single branch
    ...(m.taughtSpellId ? { taughtSpellId: m.taughtSpellId } : {}), // Mage-Pup: the spell it learned
    ...(m.summonBonus ? { summonBonus: m.summonBonus } : {}),
    ...(m.chefGrantedLast ? { chefGrantedLast: m.chefGrantedLast } : {}), // Rune of the Chef: a served Chef pays its OWNER's tally
    // Per-minion accruals the snapshot persisted (see `cleanBoard`): carry them ALL so a served board is as
    // strong AND reads as accurately as the board it was captured from. `instantiate` seeds each into the
    // combat Minion, and the combat snapshot re-emits them, so the enemy card shows the OPPONENT's real value
    // (a served Sergeant's improved HP-grant, Tara's ascend progress) — not the printed base. Dropping these
    // (the old bug) made every served enemy read its base rule text + fight weaker than the real board.
    ...(m.hpGrantBonus ? { hpGrantBonus: m.hpGrantBonus } : {}), // Sergeant: improved Deathrattle HP grant
    ...(m.ascendProgress ? { ascendProgress: m.ascendProgress } : {}), // Tara: ascend progress toward Taragosa
    // QUEST (minion keyword): the counter (defined, 0 included, = this body tracks), the paid mark, the rolled type.
    ...(m.minionQuestProgress !== undefined ? { minionQuestProgress: m.minionQuestProgress } : {}),
    ...(m.minionQuestDone ? { minionQuestDone: true as const } : {}),
    ...(m.minionQuestTribe ? { minionQuestTribe: m.minionQuestTribe } : {}),
    ...(m.minionQuestRolled ? { minionQuestRolled: m.minionQuestRolled } : {}),
    ...(m.core ? { core: m.core } : {}), // Nexus's Core: a served one keeps its Pulse and Shards
    ...(m.spellProgress ? { spellProgress: m.spellProgress } : {}), // Archmagus Guel: on-board spell tally
    ...(m.spiritTally ? { spiritTally: m.spiritTally } : {}), // Set 3 Spirits: Forest Colossus's tally
    ...(m.damageDealt ? { damageDealt: m.damageDealt } : {}), // Han Gover: the damage meter
    ...(m.soldProgress ? { soldProgress: m.soldProgress } : {}), // Runic Archivist (display-only)
    ...(m.boardFirstSpellId ? { boardFirstSpellId: m.boardFirstSpellId } : {}), // Spell Warden (display-only)
    ...(m.overflowBonus ? { overflowBonus: m.overflowBonus } : {}), // Flowing Monk: flat triple-combine grant bonus
    ...(m.rallyMechAtk ? { rallyMechAtk: m.rallyMechAtk } : {}), // Better Bot Rally welded onto a host Mech
    ...(m.rallySpellWeld ? { rallySpellWeld: m.rallySpellWeld } : {}), // Perfect Core Rally welded onto a host
    // Per-instance COMBAT state — must be restored or the served board fights differently than it was captured:
    ...(m.copiedEcho?.length ? { copiedEcho: m.copiedEcho.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })) } : {}), // Gravetwin: copied Echo procs on combat death
    ...(m.grantedEffects?.length ? { grantedEffects: m.grantedEffects.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })) } : {}), // runtime shop grafts: a served grafted Deathrattle fires (owner ruling 2026-08-27)
    ...(m.whisperTick ? { whisperTick: m.whisperTick } : {}), // Hatcher: display-only tier progression
    ...(m.seedEchoes ? { seedEchoes: m.seedEchoes } : {}), // Seed (Set 3): the captured Drake Pup Echo stacks fire
    ...(m.echoStripped ? { echoStripped: true as const } : {}), // "without Echo" mark: a served stripped copy stays silent (owner ruling 2026-08-27)
    ...(m.impBank ? { impBank: { ...m.impBank } } : {}), // Ashen Heir: the captured bank pays out mid-fight (cloned — the pool's copy is never spent)
    // One-combat spell/power marks (owner ruling 2026-08-27): a served board fights WITH the marks it was
    // captured with, exactly like bloodlust above.
    ...(m.resummon ? { resummon: true as const } : {}), // Soren's Reclaim: the exact instance the player marked
    ...(m.partingCry ? { partingCry: true as const } : {}), // Parting Cry: the served copy's Shout fires on death
    ...(m.closedCasket ? { closedCasket: true as const } : {}), // Closed Casket: the served copy detonates at Start of Combat
    ...(m.bloodbinderMode ? { bloodbinderMode: m.bloodbinderMode } : {}), // Bloodbinder: this fight's Rally stat (atk/hp)
    ...(m.bloodlustRally ? { bloodlustRally: true as const } : {}), // Bloodlust weld: on-attack Rally
    ...(m.universalTribe ? { universalTribe: true as const } : {}), // Anomaly Reactor "All": every tribe in combat
    // Display-only accruals (no combat behavior) — carried so the served enemy's live card text reads its real
    // per-tick / cadence / sell value, not the printed base:
    ...(m.eotBonus ? { eotBonus: m.eotBonus } : {}), // Ritualist: accrued End-of-Turn grant
    ...(m.sellBonus ? { sellBonus: m.sellBonus } : {}), // Trail Forager: accrued sell value
    ...(m.eotTick ? { eotTick: m.eotTick } : {}), // Frontdrake / Money Maker / Vineweaver: cadence counter
    ...(m.buffs && m.buffs.length ? { buffs: m.buffs.map((b) => ({ ...b })) } : {}), // recruit-buff breakdown for inspect
  }));
  // Enemy hero power — Soren's Reclaim: a board captured from a Soren run arms it, so ONE enemy minion is
  // destroyed at Start of Combat (its Deathrattle fires) and an exact copy is resummoned when there's room.
  // LEGACY captures (pre-2026-08-27, no `marksCarried`) didn't record which minion the player marked, so we
  // reconstruct with a deterministic heuristic: the highest-stat minion that HAS a Deathrattle (the only kind
  // worth reclaiming — a vanilla minion would just be a tempo loss). Ties break to the earliest slot; if no
  // minion has a Deathrattle, mark nothing. New captures carry the EXACT player-marked instance on the minion
  // itself (restored above) — the heuristic could mis-mark a different body than the player chose, so it is
  // skipped entirely for them, including a genuinely markless new-capture board.
  if (snap.heroId === 'soren' && !snap.marksCarried) {
    let best = -1, bestScore = -1;
    for (let i = 0; i < board.length; i++) {
      if (!CARD_INDEX[board[i]!.cardId]?.effects.some(isEchoEffect)) continue;
      const score = board[i]!.attack + board[i]!.health;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best >= 0) board[best]!.resummon = true;
  }
  return board;
}

/** A snapshot is servable only if EVERY minion's cardId still exists in the current build. A board captured
 *  by an older version can reference a card a later patch removed/renamed (e.g. Corrupted Lifebinder); serving
 *  it would throw `Unknown card` in `instantiate` and hard-lock combat (the End-Turn freeze). Drop such boards
 *  at the door so the pool only ever holds boards this build can actually fight. */
export function isServableBoard(snap: BoardSnapshot): boolean {
  return snap.minions.every((m) => CARD_INDEX[m.cardId] !== undefined);
}

/**
 * Append boards to the served pool. The app calls this ONCE at startup (with the deterministic bootstrap
 * pool), and step 3's library will grow it in batches. Keep it static for a session — inject before any run
 * faces combat and don't mutate mid-run, or replays stop being byte-identical.
 *
 * Stale boards (referencing a card this build no longer has) are filtered out here — they'd otherwise crash
 * combat when served. Both sources (bootstrap pool + persisted player boards) route through this, so neither
 * can poison the pool with an unfightable board.
 */
export function registerOpponents(snaps: BoardSnapshot[]): void {
  // Dedupe by identity (`oppKey`): the between-runs pool refresh (owner ask 2026-07-18) re-fetches the full
  // remote pool, so registration must be idempotent — only genuinely NEW boards append. Within a run the
  // pool still never mutates (the refresh runs at run END), so replays stay byte-identical in-session.
  const seen = new Set(OPPONENT_POOL.map(oppKey));
  for (const s of snaps) {
    if (!isServableBoard(s)) continue;
    const k = oppKey(s);
    if (seen.has(k)) continue;
    seen.add(k);
    OPPONENT_POOL.push(s);
  }
}

/** What `registerOpponentRuns` did with a batch, for pool telemetry. */
export interface RunRegistration {
  /** Runs accepted whole (every board servable). */
  runs: number;
  /** Boards those runs contributed (after the one-board-per-wave dedupe). */
  boards: number;
  /** Runs refused outright because at least one of their boards could not be served. */
  dropped: number;
}

/**
 * Register the shared pool BY WHOLE RUN (pool whole-runs fix 2026-09-29, R-LOBBY-08). The shared pool used to
 * arrive as the newest N boards of each wave and was reassembled into runs here; early waves hold more rows than
 * late ones, so an older run kept its late boards and lost its early ones, and a lobby seat served a wave-10
 * board on round 5. Each element of `runs` is ONE run's complete recording (the server returns runs, not boards).
 * A run is all or nothing: if any of its boards references a card this build no longer has (the check
 * `registerOpponents` applies board by board) or is malformed, the WHOLE run is refused, because dropping one
 * board would punch a hole the seat would have to paper over. An EMPTY board is not malformed: it is a round the
 * player really played with nothing on board (Disco Dan's turn 1), uploaded since 2026-10-17 (R-LOBBY-08), and the
 * run keeps it; a run with no minions in ANY board is refused. Duplicate waves (a re-upload) keep the first.
 * Idempotent like `registerOpponents`.
 */
export function registerOpponentRuns(runs: ReadonlyArray<readonly BoardSnapshot[]>): RunRegistration {
  const out: RunRegistration = { runs: 0, boards: 0, dropped: 0 };
  const whole: BoardSnapshot[] = [];
  for (const run of runs) {
    if (!run.length) continue;
    if (!run.every((s) => !!s && Array.isArray(s.minions) && isServableBoard(s)) || !run.some((s) => s.minions.length > 0)) { out.dropped++; continue; }
    const byWave = new Map<number, BoardSnapshot>();
    for (const s of run) if (!byWave.has(s.wave)) byWave.set(s.wave, s);
    out.runs++;
    out.boards += byWave.size;
    whole.push(...byWave.values());
  }
  registerOpponents(whole);
  return out;
}
