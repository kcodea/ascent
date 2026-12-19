/**
 * Run telemetry (owner request 2026-07-13) — the REAL-PLAYER balance report. Unlike `balanceReport.ts` (which
 * runs greedy-bot SIMULATIONS), this reconstructs what a real player was OFFERED and PICKED by re-running their
 * finished run's action log through the deterministic reducer (the same trick as `replayRun`). No sim pollution,
 * no live instrumentation of the hot path — a finished run is `(seed, heroId, actions)`, so at each step we can
 * observe `questOffer` / `runeforgeOffer` / `shop` (offers) and the player's buy / buyQuest / buyRune (picks),
 * plus each quest's completion turn. One compact `RunTelemetry` row is uploaded per finished run; the in-app
 * report fetches recent rows and aggregates them client-side.
 *
 * Hero offers aren't in the seeded replay (the 3-hero picker rolls off UI randomness), so the caller passes the
 * offered trio in via `heroOffer`.
 */
import { CARD_INDEX, QUEST_INDEX, RUNE_INDEX, type SetId } from '@game/content';
import { createRun, type RunState, type Action } from './state';
import { HEROES } from './heroes';
import { reduce } from './reducer';
import { ancientSnapshotOf, type Replay, type BoardSnapshot } from './snapshot';
import { ancientOfferFor } from './ancients';
import type { LobbyPoolTelemetry } from './lobby/runLobby';
import { RUN_STRENGTH_FORMULA, type StrengthFormula } from './lobby/boardStrength';
import { STRENGTH_BANDS_VERSION } from './lobby/strengthBands';
import type { RankAtStart } from './rankAtStart';

/**
 * What PRODUCED a telemetry row (2026-09-22). `ladder` is a real, rated lobby run — the only thing the run-end
 * gates ever let upload. Everything else names the run's mode, with `sandbox` overriding the mode for any
 * Scene Builder run (the rig launches under mode 'practice', but a LOADED bug/QA scenario keeps its original
 * mode, so the flag, not the mode, is what identifies it). Stamped so a row's origin is SQL-filterable and a
 * sandbox row can never be mistaken for a ladder row even if a future gate slips.
 */
export type TelemetrySource = 'ladder' | 'unranked' | 'sandbox' | 'practice' | 'tutorial' | 'gauntlet' | 'ascent' | 'rift' | 'versus';

/** The source stamp for a run — pure over the two fields that decide it, so the store and the tests agree. */
export function telemetrySourceOf(run: Pick<RunState, 'mode' | 'sandbox'> & { queue?: RunState['queue'] }): TelemetrySource {
  if (run.sandbox) return 'sandbox';
  const mode = run.mode ?? 'ascent';
  // UNRANKED (R-UNRANKED-04): an Unranked game is not a ladder row, so the Balance Report (ladder only) never reads a
  // trial's bent rules (Tier 7, +10 Armor) as the real game.
  if (mode === 'lobby' && run.queue === 'unranked') return 'unranked';
  return mode === 'lobby' ? 'ladder' : mode;
}

/** One finished run's offers + picks + outcome — the row uploaded per run + aggregated for the player report. */
export interface RunTelemetry {
  /** The run's mode — the balance report only shows LOBBY rows since 2026-07-31. Absent on old rows. */
  mode?: string;
  /** The card SET the run was pinned to (`RunState.setId` via `setIdOf`), stamped at upload since 2026-09-22 so
   *  the Balance Report can read ONE set (owner ask 2026-09-22: "it should only have data for the active set").
   *  Absent on every row written before that date. A reader treats an absent set as `set1` — the same legacy
   *  default as every other pre-sets surface — and NEVER as the live set: the owner backfills the real value
   *  by SQL (see the 2026-09-22 devlog runbook) rather than the client guessing it. */
  setId?: SetId;
  /** What produced the row — see `TelemetrySource`. Absent on rows written before 2026-09-22, which were all
   *  ladder rows by construction (only `mode === 'lobby'` runs have ever uploaded). */
  source?: TelemetrySource;
  /** UNRANKED (R-UNRANKED-04, 2026-12-02): the lobby queue ('ranked' | 'unranked'). Absent on non-lobby rows and older rows. */
  queue?: 'ranked' | 'unranked';
  heroId: string;
  /** The 3 heroes offered in the pre-run picker (UI-supplied; empty if unknown). */
  heroOffer: string[];
  won: boolean;
  /** Scored wins over the course (the "wins" the report averages for heroes). */
  wins: number;
  /** Every quest that appeared in an offer this run (deduped). */
  offeredQuests: string[];
  /** Quests the player took (buyQuest). */
  pickedQuests: string[];
  /** Completed quest id → the number of TURNS it took to complete (completion wave − first-active wave). */
  questTurns: Record<string, number>;
  offeredRunes: string[];
  pickedRunes: string[];
  /** Every SHOP card SIGHTING this run (NOT deduped) — one entry per fresh shop-offer instance. The count of an
   *  id = how many times it was seen in the tavern. Split into minion vs spell at aggregation time. */
  offeredCards: string[];
  /** Every SHOP card ACQUISITION this run (NOT deduped) — one entry per shop buy. */
  boughtCards: string[];
  /** Every DISCOVER OPTION shown this run (NOT deduped) — one entry per option in each Discover's 3-card offer.
   *  Kept separate from shop sightings because a Discover offer means something very different (a targeted,
   *  usually tier-up pick) than a card lingering in the tavern. Absent on pre-split historical rows. */
  discoverOfferedCards?: string[];
  /** Every DISCOVER PICK this run (NOT deduped) — one entry per chosen Discover option. */
  discoverBoughtCards?: string[];
  /** Tavern tier reached by the end of each wave — `tierByWave[wave] = tier` (1-indexed; index 0 unused). Drives
   *  the Balance Report's shop-leveling curve (average tier by turn, split won vs lost). */
  tierByWave: number[];
  /** Every card ACQUISITION with the WAVE it happened on + its source (owner ask 2026-07-16: "what turns are
   *  minions mostly bought on"). One entry per shop buy / Discover pick — the wave-tagged superset of
   *  `boughtCards` + `discoverBoughtCards`. Absent on pre-migration historical rows. */
  buyEvents?: { id: string; wave: number; src: 'shop' | 'discover' }[];
  /** FINAL LOBBY PLACEMENT, 1–8 (owner ask 2026-08-02: "boards that buy X place 8th most often"). Supplied by
   *  the UI at upload — the reconstruction can't know it (a replay reproduces the run, not the table it sat
   *  at). Absent on every row written before this patch, so placement views are FORWARD-ONLY: they must
   *  filter to rows that carry it rather than treating a missing value as any particular finish. */
  placement?: number;
  /** The opponent pool + seat mix at lobby creation (fix 2026-09-28): pool size and recorded / hybrid / bot
   *  seat counts, with `allGenerated` flagging a table that seated no real player run. Stamped by the UI at
   *  upload from `lobbyPoolTelemetryOf(run.lobby)`; rides inside the `derived` jsonb (no SQL). Absent on
   *  earlier rows. */
  lobbyPool?: LobbyPoolTelemetry;
  /** WHICH FIELDS WERE CAPTURED LIVE (2026-10-03, the export fix). Present = `wins` is the live round-win count and
   *  the card streams are live; `tierByWave` / `choices` say whether the tier curve and the quest + rune fields were
   *  too (false only for a run resumed from a save written before live capture existed). Absent = a row written
   *  before 2026-10-03, whose `wins`, `tierByWave`, quests and runes came from `reconstructRunTelemetry`, a replay
   *  that diverges for a lobby run (`reportSources.ts` picks the best source per field for those old rows).
   *  Rides inside `derived` (no column); the flat fetch reads it back as a JSON path. */
  capture?: TelemetryCapture;
  /** The matchmaking REGIME the run was played under (2026-10-03): the band table, the strength formula and the
   *  band asked for / used. Stamped at upload inside `derived`; absent on older rows (the report then INFERS it
   *  from the build and labels it so, `reportSources.ts`). */
  regime?: RunRegime;
  /** The player's rank when the game STARTED (owner 2026-10-06, R-TELEMETRY-RANK-01): medal, division, points,
   *  rating and season, pinned on the run at creation (`RunState.rankAtStart`) and stamped at upload inside
   *  `derived` (jsonb, no SQL). Present only on a RATED lobby row; absent on older rows, which every reader treats
   *  as an UNKNOWN rank (`parseRankAtStart`). */
  rankAtStart?: RankAtStart;
  /** ANCIENTS (R-ANCIENTS-RELEASE-04): whether the run played with Ancients on (`RunState.ancientsEnabled`, pinned at
   *  creation), and the Ancient it picked: id, the hero whose pairing it was, and the wave the offer opened (the pick
   *  wave: the Shop is paused until it is answered). Stamped at upload, inside `derived` too (jsonb, no SQL), so the
   *  Balance Report can split results by Ancient. Absent = Ancients off (every row before 2026-11-16). */
  ancients?: boolean;
  ancient?: NonNullable<BoardSnapshot['ancient']>;
  /** THE ANCIENT OFFER (R-TELEMETRY-ANCIENT-01, owner ask 2026-11-19): the three Ancient ids the awakening offer
   *  showed, in offer order, and the wave it opened. Present = the run REACHED the pick (picked or not); absent on a
   *  run with Ancients on = it never filled the meter. Six short ids and a number inside `derived` (jsonb, no SQL).
   *  Absent on every row before 2026-11-19: the report then rebuilds the offer from the seed + pick wave
   *  (`ancientOfferFor`, the offer is seeded) and labels it reconstructed, and a row with neither reads "no data". */
  ancientOffer?: string[];
  ancientOfferWave?: number;
  /** TIMES SHOWN (R-TELEMETRY-OFFERS-01, owner ask 2026-11-19): how many distinct Runeforge / quest offers showed each
   *  rune / quest this run (a re-roll is a new offer). `offeredRunes` / `offeredQuests` are deduplicated per run, so
   *  this is the only per-offer count for them. Inside `derived`; absent on older rows (read as "not recorded"). */
  offerTimes?: { rune?: Record<string, number>; quest?: Record<string, number> };
  /** The hero the pre-run picker showed and the player RE-ROLLED away (R-TELEMETRY-OFFERS-01). `heroOffer` is the trio
   *  after the re-roll, so without this a re-rolled-away hero was never counted as shown. Inside `derived`. */
  heroRerolled?: string;
  /** Every card SOLD this run (R-TELEMETRY-OFFERS-01, owner 2026-11-19: "cycling cards is common"): one entry per sale
   *  with its wave, so "bought 40, sold 31" is visible. Inside `derived`; absent on older rows. */
  sellEvents?: { id: string; wave: number }[];
}

/** The offer counts a row carries (`offerTimes`, `heroRerolled`): empty when nothing was recorded. */
export function offerTelemetryOf(run: Pick<RunState, 'heroReroll'>, log?: Pick<TelemetryLog, 'runeOfferTimes' | 'questOfferTimes' | 'sellEvents'>): Pick<RunTelemetry, 'offerTimes' | 'heroRerolled' | 'sellEvents'> {
  const rune = log?.runeOfferTimes && Object.keys(log.runeOfferTimes).length ? { ...log.runeOfferTimes } : undefined;
  const quest = log?.questOfferTimes && Object.keys(log.questOfferTimes).length ? { ...log.questOfferTimes } : undefined;
  return {
    ...(rune || quest ? { offerTimes: { ...(rune ? { rune } : {}), ...(quest ? { quest } : {}) } } : {}),
    ...(run.heroReroll?.from ? { heroRerolled: run.heroReroll.from } : {}),
    ...(log?.sellEvents?.length ? { sellEvents: log.sellEvents.filter((e) => CARD_INDEX[e.id]).map((e) => ({ ...e })) } : {}),
  };
}

/** The Ancients stamp a telemetry row / derived payload carries (see `RunTelemetry.ancient`): empty when off. The
 *  offer comes from the live log when it saw one, else from the final state's seeded offer (an open offer, or the
 *  rebuilt offer of the pick), so a resumed run whose log predates offer capture still reports it. */
export function ancientTelemetryOf(run: RunState, log?: Pick<TelemetryLog, 'ancientOffer' | 'ancientOfferWave'>): Pick<RunTelemetry, 'ancients' | 'ancient' | 'ancientOffer' | 'ancientOfferWave'> {
  if (!run.ancientsEnabled) return {};
  const ancient = ancientSnapshotOf(run);
  const a = run.ancients;
  const wave = log?.ancientOffer?.length ? log.ancientOfferWave : a?.awakenedWave;
  const offer = log?.ancientOffer?.length ? log.ancientOffer
    : a?.offer?.length ? [...a.offer]
      : a?.picked && a.awakenedWave ? ancientOfferFor(run.seed, a.awakenedWave)
        : undefined;
  return {
    ancients: true, ...(ancient ? { ancient } : {}),
    ...(offer ? { ancientOffer: [...offer], ...(wave ? { ancientOfferWave: wave } : {}) } : {}),
  };
}

/** See `RunTelemetry.capture`. */
export interface TelemetryCapture {
  v: 1;
  tierByWave: boolean;
  choices: boolean;
}

/** See `RunTelemetry.regime`. `bandsVersion` = `STRENGTH_BANDS_VERSION`, `strengthFormula` = `RUN_STRENGTH_FORMULA`
 *  of the build that played the run; `band` / `bandUsed` = the band asked for and the one the seats were finally
 *  drawn from (`"0-30"`, `"uncapped"`), null when the run had no band (Platinum, an unrated table). */
export interface RunRegime {
  bandsVersion: string | null;
  strengthFormula: StrengthFormula | null;
  band: string | null;
  bandUsed: string | null;
}

/** The regime THIS build stamps on a run: the band table and formula in the code, plus the run's own band. */
export function currentRegime(lobbyPool: Pick<LobbyPoolTelemetry, 'strengthBand' | 'strengthBandUsed'> | null | undefined): RunRegime {
  return {
    bandsVersion: STRENGTH_BANDS_VERSION,
    strengthFormula: RUN_STRENGTH_FORMULA,
    band: lobbyPool?.strengthBand ?? null,
    bandUsed: lobbyPool?.strengthBandUsed ?? null,
  };
}

/**
 * Reconstruct a finished run's telemetry by replaying its action log.
 *
 * NOT FOR LOBBY RUNS (2026-10-03). This replays `(seed, actions)` through a plain `createRun`, with no lobby seats
 * attached, so a lobby run diverges from its first combat (`snapshot.ts` documents the same for boards): its
 * `wins`, `tierByWave`, quests and runes come out wrong or truncated (31 of 36 rows on the 2026-10-03 epoch had the
 * wrong `wins`). A lobby run's row is built from the LIVE log (`lobbyRunTelemetry`); this stays only as the
 * fallback for a run whose live log is incomplete (a resumed pre-capture save) and for non-lobby modes. `heroOffer` is the offered hero trio
 * (from the UI; the picked hero is `replay.heroId`). Deterministic + pure — safe to run headlessly at run-end.
 */
export function reconstructRunTelemetry(replay: Replay, heroOffer: string[] = []): RunTelemetry {
  let s = createRun(replay.seed, replay.heroId);
  const offeredQuests = new Set<string>();
  const pickedQuests = new Set<string>();
  const offeredRunes = new Set<string>();
  const pickedRunes = new Set<string>();
  // Cards are counted, NOT deduped: `offeredCards` gets one entry per distinct shop-offer SIGHTING (a card sitting
  // in the shop keeps its uid, so it's counted once per fresh appearance — a reroll/refresh mints new uids) plus
  // each Discover option; `boughtCards` gets one entry per buy / Discover pick. So the array length per id = how
  // many times it was SEEN / TAKEN this run.
  const offeredCards: string[] = [];
  const boughtCards: string[] = [];
  const discoverOfferedCards: string[] = [];
  const discoverBoughtCards: string[] = [];
  const buyEvents: { id: string; wave: number; src: 'shop' | 'discover' }[] = [];
  const seenShopUids = new Set<string>(); // each shop-offer instance counts once, however many turns it lingers
  const questTurns: Record<string, number> = {};
  const seenCompleted = new Set<string>(); // quests already recorded as completed (detect the flip)
  const tierByWave: number[] = []; // tavern tier at the end of each wave (tier is monotonic, so last-write = reached)

  const questStart: Record<string, number> = {}; // first wave each quest was active (acquired), for turns-to-complete
  const recordCompletions = (st: RunState): void => {
    for (const q of st.activeQuests ?? []) {
      // Remember the wave a quest first became active, so completion records the TURNS IT TOOK (elapsed), not the
      // absolute turn it finished on (owner request 2026-07-15).
      if (!(q.questId in questStart)) questStart[q.questId] = st.wave;
      // A one-shot quest flips `completed`; a REPEATABLE never does but bumps `completionCount` on each re-fire.
      // Record the FIRST completion for either (into the existing `questTurns` — no schema change), so repeatables
      // (Forest Grove, Scrap Contract, Imp Census, Dark Bargain, …) count toward completion metrics.
      const done = q.completed || (q.completionCount ?? 0) > 0;
      if (done && !seenCompleted.has(q.questId)) {
        seenCompleted.add(q.questId);
        questTurns[q.questId] = Math.max(0, st.wave - (questStart[q.questId] ?? st.wave)); // turns to complete
      }
    }
  };

  recordCompletions(s);
  tierByWave[s.wave] = s.tier;
  for (const action of replay.actions) {
    const before = s;
    // Shop sightings: each fresh shop-offer instance (by uid) counts once.
    for (const c of before.shop ?? []) {
      if (c.uid && c.cardId && !seenShopUids.has(c.uid)) { seenShopUids.add(c.uid); offeredCards.push(c.cardId); }
    }
    // The right-hand SPELL slot is an offer too — it was invisible to the report (only `shop` was scanned).
    const slot = before.spell;
    if (slot?.uid && slot.cardId && !seenShopUids.has(slot.uid)) { seenShopUids.add(slot.uid); offeredCards.push(slot.cardId); }
    if (before.questOffer) for (const id of before.questOffer) offeredQuests.add(id);
    if (before.runeforgeOffer) for (const id of before.runeforgeOffer) offeredRunes.add(id);

    s = reduce(before, action);
    if (s === before) continue; // rejected action — no state change

    if (action.type === 'buyQuest' && before.questOffer) {
      const picked = before.questOffer[action.index];
      if (picked) pickedQuests.add(picked);
    } else if (action.type === 'buyRune' && before.runeforgeOffer) {
      const picked = before.runeforgeOffer[action.index];
      if (picked) pickedRunes.add(picked);
    } else if (action.type === 'buy') {
      // A buy resolves from the shop row OR the right-hand spell slot (the slot was missed before).
      const card = before.shop?.find((c) => c.uid === action.uid) ?? (before.spell?.uid === action.uid ? before.spell : undefined);
      if (card?.cardId) {
        boughtCards.push(card.cardId); // one entry per purchase
        buyEvents.push({ id: card.cardId, wave: before.wave, src: 'shop' }); // wave-tagged for the buy-turn read
      }
    } else if (action.type === 'discover' && before.discover) {
      // A Discover is a one-time 3-card offer resolved right here: count all 3 as seen + the chosen one as taken.
      // Tracked in its OWN streams (not the shop ones) so the report can separate tavern odds from Discover odds.
      for (const id of before.discover) discoverOfferedCards.push(id);
      const picked = before.discover[action.index];
      if (picked) { discoverBoughtCards.push(picked); buyEvents.push({ id: picked, wave: before.wave, src: 'discover' }); }
    }
    recordCompletions(s);
    tierByWave[s.wave] = s.tier;
  }

  // ROUND WINS FOR THE REPORT (owner 2026-08-24: "wins should be how many round wins the hero gets"). Count
  // EVERY won round, not `runRecord`'s scored count — that slices off `CONFIG.calibrationRounds`, a retired
  // course rule with no meaning in the lobby, so a hero that won rounds 1-2 was silently denied them. `rec` is
  // still used for the win/loss/draw record elsewhere; only the report's `wins` figure changes.
  const roundWins = s.history.reduce((n, r) => (r === 'win' ? n + 1 : n), 0);
  return {
    heroId: replay.heroId,
    heroOffer,
    // COURSE-shaped only: a LOBBY never reaches phase 'victory' (`advanceCombat`'s victory branch excludes
    // it), so a replay can never tell you a lobby was won — every lobby row read as a loss, which is why the
    // Balance Report's shop curve showed 100% "lost runs" (owner report 2026-08-02; same root cause as the
    // Hall of Champions bug on 2026-07-31). The lobby answer is placement 1, which only the caller knows, so
    // the store overrides this at upload. Left as the course default rather than guessed here.
    won: s.phase === 'victory',
    wins: roundWins,
    offeredQuests: [...offeredQuests],
    pickedQuests: [...pickedQuests],
    questTurns,
    offeredRunes: [...offeredRunes],
    pickedRunes: [...pickedRunes],
    offeredCards: offeredCards.filter((id) => CARD_INDEX[id]),
    boughtCards: boughtCards.filter((id) => CARD_INDEX[id]),
    discoverOfferedCards: discoverOfferedCards.filter((id) => CARD_INDEX[id]),
    discoverBoughtCards: discoverBoughtCards.filter((id) => CARD_INDEX[id]),
    tierByWave,
    buyEvents: buyEvents.filter((e) => CARD_INDEX[e.id]),
  };
}

// ── CSV export: per-card acquisition analytics (owner ask 2026-07-16) ───────────────────────────────────────

/**
 * Build a per-card CSV over the fetched telemetry rows — the spreadsheet the owner analyzes offline. One row
 * per card that was ever SEEN (shop or Discover), with:
 *  - exposure/acquisition counts split by source + the shop conversion rate,
 *  - WIN-RATE IMPACT: win% of runs that bought it vs win% of runs that SAW it but never bought (the lift),
 *  - buy-turn distribution (avg + per-wave counts, waves 1..17) from the wave-tagged `buyEvents`
 *    (pre-migration rows contribute to the counts/win columns but not the turn columns).
 * Percent columns are 1-dp numbers; blank = no data (never divide by zero).
 */
export function buildCardCsv(rows: RunTelemetry[]): string {
  const MAX_WAVE = 17;
  interface Acc {
    shopSeen: number; shopBought: number; discSeen: number; discPicked: number;
    runsSeen: number; runsBought: number; winsWhenBought: number; seenNotBought: number; winsSeenNotBought: number;
    buyWaves: number[]; // one entry per wave-tagged acquisition
  }
  const acc = new Map<string, Acc>();
  const get = (id: string): Acc => {
    let a = acc.get(id);
    if (!a) { a = { shopSeen: 0, shopBought: 0, discSeen: 0, discPicked: 0, runsSeen: 0, runsBought: 0, winsWhenBought: 0, seenNotBought: 0, winsSeenNotBought: 0, buyWaves: [] }; acc.set(id, a); }
    return a;
  };
  for (const r of rows) {
    for (const id of r.offeredCards) get(id).shopSeen++;
    for (const id of r.boughtCards) get(id).shopBought++;
    for (const id of r.discoverOfferedCards ?? []) get(id).discSeen++;
    for (const id of r.discoverBoughtCards ?? []) get(id).discPicked++;
    for (const e of r.buyEvents ?? []) get(e.id).buyWaves.push(e.wave);
    // Per-RUN presence: seen = offered anywhere; bought = acquired anywhere. Drives the win-rate split.
    const seen = new Set([...r.offeredCards, ...(r.discoverOfferedCards ?? [])]);
    const bought = new Set([...r.boughtCards, ...(r.discoverBoughtCards ?? [])]);
    for (const id of seen) {
      const a = get(id);
      a.runsSeen++;
      if (bought.has(id)) { a.runsBought++; if (runWon(r)) a.winsWhenBought++; }
      else { a.seenNotBought++; if (runWon(r)) a.winsSeenNotBought++; }
    }
    // Bought without a recorded sighting (granted/conjured paths) still counts as a bought run.
    for (const id of bought) {
      if (seen.has(id)) continue;
      const a = get(id);
      a.runsBought++;
      if (runWon(r)) a.winsWhenBought++;
    }
  }
  const pct = (n: number, d: number): string => (d > 0 ? (Math.round((n / d) * 1000) / 10).toString() : '');
  const esc = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const waveCols = Array.from({ length: MAX_WAVE }, (_, i) => `buys_t${i + 1}`);
  const header = ['id', 'name', 'type', 'tribe', 'tier', 'runs_seen', 'runs_bought', 'win_pct_when_bought',
    'win_pct_seen_not_bought', 'win_lift_pct', 'shop_seen', 'shop_bought', 'shop_conversion_pct',
    'discover_seen', 'discover_picked', 'avg_buy_turn', ...waveCols];
  const lines = [header.join(',')];
  const ids = [...acc.keys()].sort((x, y) => (acc.get(y)!.runsBought - acc.get(x)!.runsBought) || x.localeCompare(y));
  for (const id of ids) {
    const def = CARD_INDEX[id];
    if (!def || def.token) continue; // skip tokens/rewards that leak in — the sheet is the buyable pool
    const a = acc.get(id)!;
    const withPct = pct(a.winsWhenBought, a.runsBought);
    const withoutPct = pct(a.winsSeenNotBought, a.seenNotBought);
    const lift = withPct !== '' && withoutPct !== '' ? (Math.round((Number(withPct) - Number(withoutPct)) * 10) / 10).toString() : '';
    const avgTurn = a.buyWaves.length > 0 ? (Math.round((a.buyWaves.reduce((s2, w) => s2 + w, 0) / a.buyWaves.length) * 10) / 10).toString() : '';
    const perWave = Array.from({ length: MAX_WAVE }, (_, i) => a.buyWaves.filter((w) => w === i + 1).length.toString());
    lines.push([
      id, esc(def.name), def.spell ? 'spell' : 'minion', def.tribe, String(def.tier),
      String(a.runsSeen), String(a.runsBought), withPct, withoutPct, lift,
      String(a.shopSeen), String(a.shopBought), pct(a.shopBought, a.shopSeen),
      String(a.discSeen), String(a.discPicked), avgTurn, ...perWave,
    ].join(','));
  }
  return lines.join('\n');
}

// ── Aggregation: many run rows → the player balance report ──────────────────────────────────────────────────

/** One display row of the player report. Rates are whole percents (−1 = n/a); averages are 1-dp or null. */
export interface PlayerReportRow {
  id: string;
  name: string;
  offered: number;
  picked: number;
  games: number;
  offerRate: number;
  pickRate: number;
  winRate: number;
  /** Heroes/quests/runes only (won runs among picked / picked games). */
  avgWins: number | null;
  /** Quests only — average number of turns a completed quest took (completion wave − first-active wave). */
  avgTurns: number | null;
  /** Cards only — the offered/picked totals split by SOURCE, so the report separates tavern odds from Discover
   *  odds. `offered`/`picked` above stay the combined totals (used for ranking). 0 on non-card rows. */
  shopOffered: number;
  shopPicked: number;
  discoverOffered: number;
  discoverPicked: number;
  /** Placement analytics — null when NO row carrying this entry had a placement (pre-2026-08-02 data, or a
   *  non-lobby run). `avgPlace` is the mean finish among placed runs that TOOK it; `firstRate`/`lastRate` are
   *  whole percents of those runs; `placedGames` is the sample size behind all three. */
  avgPlace: number | null;
  firstRate: number;
  lastRate: number;
  placedGames: number;
}

/** The shop-leveling curve: average tavern tier reached by each wave, split by outcome. `won`/`lost` are indexed
 *  by wave (index 0 unused); a null slot = no runs reached that wave. Feeds the Balance Report's curve chart. */
export interface ShopCurve {
  maxWave: number;
  wonRuns: number;
  lostRuns: number;
  won: (number | null)[];
  lost: (number | null)[];
  /** Average wave at which a run first REACHES each tavern tier, indexed by tier (1..6; index 0 unused). T1 is
   *  always wave 1 (a given). A null slot = no run reached that tier. Shown beside the Y-axis tier labels. */
  avgWaveToTier: (number | null)[];
  /** The same mean-tier-by-wave curve, one series PER PLACEMENT (index 1..8; index 0 unused) — owner ask
   *  2026-08-02 ("avg shop curve by placement"). Built only from rows carrying a placement, so it is empty on
   *  pre-2026-08-02 data; `placedRuns[p]` is the sample size behind series `p`. */
  byPlacement: ((number | null)[] | null)[];
  placedRuns: number[];
}

/** The finished player report: five ranked tables + the shop-leveling curve + the run count behind them. */
export interface PlayerReport {
  totalRuns: number;
  heroes: PlayerReportRow[];
  quests: PlayerReportRow[];
  runes: PlayerReportRow[];
  minions: PlayerReportRow[];
  spells: PlayerReportRow[];
  shopCurve: ShopCurve;
}

/** Did this run WIN? Placement is authoritative when present (1 = the lobby win), because rows uploaded
 *  before the 2026-08-02 fix carry `won: false` on every lobby run — the replay could not know. Falls back to
 *  the stored flag for course-era rows, which have no placement. */
export const runWon = (r: RunTelemetry): boolean => (r.placement != null ? r.placement === 1 : r.won);

/** Average the per-run `tierByWave` arrays into two mean curves (won runs vs lost runs), indexed by wave. */
function aggregateShopCurve(rows: RunTelemetry[]): ShopCurve {
  const sum = { won: [] as number[], lost: [] as number[] };
  const cnt = { won: [] as number[], lost: [] as number[] };
  // Per-placement curves (1..8), same shape as the won/lost pair above.
  const pSum: number[][] = Array.from({ length: 9 }, () => []);
  const pCnt: number[][] = Array.from({ length: 9 }, () => []);
  const placedRuns = Array.from({ length: 9 }, () => 0);
  let maxWave = 0;
  for (const r of rows) {
    const bucket = runWon(r) ? 'won' : 'lost';
    const t = r.tierByWave ?? [];
    for (let w = 1; w < t.length; w++) {
      const tier = t[w];
      if (tier == null) continue;
      sum[bucket][w] = (sum[bucket][w] ?? 0) + tier;
      cnt[bucket][w] = (cnt[bucket][w] ?? 0) + 1;
      const p = r.placement;
      if (p != null && p >= 1 && p <= 8) {
        pSum[p]![w] = (pSum[p]![w] ?? 0) + tier;
        pCnt[p]![w] = (pCnt[p]![w] ?? 0) + 1;
      }
      if (w > maxWave) maxWave = w;
    }
    if (r.placement != null && r.placement >= 1 && r.placement <= 8) placedRuns[r.placement]!++;
  }
  const mean = (b: 'won' | 'lost'): (number | null)[] => {
    const out: (number | null)[] = [];
    for (let w = 1; w <= maxWave; w++) out[w] = cnt[b][w] ? Math.round((sum[b][w]! / cnt[b][w]!) * 100) / 100 : null;
    return out;
  };
  // Average wave a run first reaches each tier (2..6) — the first wave whose recorded tier ≥ the target, averaged
  // over the runs that got there. T1 is a given (wave 1). Feeds the Y-axis "avg turn to reach this tavern" labels.
  const tierSum: number[] = [];
  const tierCnt: number[] = [];
  for (const r of rows) {
    const t = r.tierByWave ?? [];
    for (let tier = 2; tier <= 6; tier++) {
      let firstWave: number | null = null;
      for (let w = 1; w < t.length; w++) {
        if (t[w] != null && t[w]! >= tier) { firstWave = w; break; }
      }
      if (firstWave != null) { tierSum[tier] = (tierSum[tier] ?? 0) + firstWave; tierCnt[tier] = (tierCnt[tier] ?? 0) + 1; }
    }
  }
  const avgWaveToTier: (number | null)[] = [];
  for (let tier = 1; tier <= 6; tier++) {
    avgWaveToTier[tier] = tier === 1 ? 1 : (tierCnt[tier] ? Math.round((tierSum[tier]! / tierCnt[tier]!) * 10) / 10 : null);
  }
  // One mean series per placement; null for a placement no run finished at (so the chart can skip it).
  const byPlacement: ((number | null)[] | null)[] = [];
  for (let place = 1; place <= 8; place++) {
    if (!placedRuns[place]) { byPlacement[place] = null; continue; }
    const series: (number | null)[] = [];
    for (let w = 1; w <= maxWave; w++) {
      series[w] = pCnt[place]![w] ? Math.round((pSum[place]![w]! / pCnt[place]![w]!) * 100) / 100 : null;
    }
    byPlacement[place] = series;
  }
  return {
    byPlacement,
    placedRuns,
    maxWave,
    wonRuns: rows.filter(runWon).length,
    lostRuns: rows.filter((r) => !runWon(r)).length,
    won: mean('won'),
    lost: mean('lost'),
    avgWaveToTier,
  };
}

interface Acc {
  /** Placement analytics (owner ask 2026-08-02) — accumulated ONLY over rows that carry a placement (lobby
   *  runs since the 2026-08-02 capture). `placedGames` is the denominator, NOT `games`: mixing in pre-capture
   *  rows would silently drag every average toward whatever the missing values are assumed to be. */
  placeSum: number;
  placedGames: number;
  firsts: number; // placement 1
  lasts: number; // placement 8 (or the table's last seat)
  offered: number; // runs this was offered in
  picked: number; // runs this was picked in
  games: number; // runs picked (= games played with it)
  won: number; // won runs among picked
  winsSum: number; // Σ scored wins among picked (hero avg wins)
  turnsSum: number; // Σ turns-to-complete among picked+completed (quest avg turns)
  turnsCount: number;
  shopOffered: number; // cards only — sightings/buys split by source (shop vs Discover)
  shopPicked: number;
  discOffered: number;
  discPicked: number;
}
const blankAcc = (): Acc => ({ placeSum: 0, placedGames: 0, firsts: 0, lasts: 0, offered: 0, picked: 0, games: 0, won: 0, winsSum: 0, turnsSum: 0, turnsCount: 0, shopOffered: 0, shopPicked: 0, discOffered: 0, discPicked: 0 });
const pct = (n: number, d: number): number => (d === 0 ? -1 : Math.round((100 * n) / d));
const avg1 = (sum: number, n: number): number | null => (n === 0 ? null : Math.round((10 * sum) / n) / 10);

function toRows(
  m: Map<string, Acc>,
  total: number,
  nameOf: (id: string) => string,
  opts: { wins?: boolean; turns?: boolean } = {},
): PlayerReportRow[] {
  const rows = [...m.entries()].map(([id, a]): PlayerReportRow => ({
    id, name: nameOf(id),
    offered: a.offered, picked: a.picked, games: a.games,
    offerRate: pct(a.offered, total),
    pickRate: pct(a.picked, a.offered),
    winRate: pct(a.won, a.games),
    avgWins: opts.wins ? avg1(a.winsSum, a.games) : null,
    avgTurns: opts.turns ? avg1(a.turnsSum, a.turnsCount) : null,
    shopOffered: a.shopOffered, shopPicked: a.shopPicked,
    discoverOffered: a.discOffered, discoverPicked: a.discPicked,
    avgPlace: avg1(a.placeSum, a.placedGames),
    firstRate: pct(a.firsts, a.placedGames),
    lastRate: pct(a.lasts, a.placedGames),
    placedGames: a.placedGames,
  }));
  // Rank by win rate (games as tiebreak); minions (no win) fall back to pick volume.
  rows.sort((x, y) => (y.winRate - x.winRate) || (y.games - x.games) || (y.picked - x.picked));
  return rows;
}

/** Aggregate finished-run telemetry rows into the player report (heroes / quests / runes / minions). */
export function aggregatePlayerReport(rows: RunTelemetry[]): PlayerReport {
  const heroes = new Map<string, Acc>();
  const quests = new Map<string, Acc>();
  const runes = new Map<string, Acc>();
  const minions = new Map<string, Acc>();
  const spells = new Map<string, Acc>();
  const bump = (m: Map<string, Acc>, id: string): Acc => { let a = m.get(id); if (!a) { a = blankAcc(); m.set(id, a); } return a; };

  // Placement is credited on the PICKED side only, and only from rows that carry one (see `Acc`). `lastSeat`
  // defaults to 8 — the standard table — so "last place" means the bottom seat of a full lobby.
  const LAST_SEAT = 8;
  const creditPlace = (a: Acc, place: number | undefined): void => {
    if (place == null) return;
    a.placeSum += place; a.placedGames++;
    if (place === 1) a.firsts++;
    if (place >= LAST_SEAT) a.lasts++;
  };

  for (const r of rows) {
    // Heroes: offered = the trio; picked = the chosen hero; games/win/avgWins credited to the pick.
    for (const id of r.heroOffer) bump(heroes, id).offered++;
    // A run with no captured hero-offer still credits its pick as offered+picked (so pick rate stays ≤100%).
    if (!r.heroOffer.includes(r.heroId)) bump(heroes, r.heroId).offered++;
    const hp = bump(heroes, r.heroId);
    hp.picked++; hp.games++; hp.winsSum += r.wins; if (runWon(r)) hp.won++;
    creditPlace(hp, r.placement);

    const creditPicked = (m: Map<string, Acc>, offered: string[], picked: string[], turns?: Record<string, number>): void => {
      for (const id of offered) bump(m, id).offered++;
      for (const id of picked) {
        const a = bump(m, id);
        if (!offered.includes(id)) a.offered++; // ensure pick rate ≤ 100%
        a.picked++; a.games++; if (runWon(r)) a.won++;
        creditPlace(a, r.placement);
        const t = turns?.[id];
        if (t !== undefined) { a.turnsSum += t; a.turnsCount++; }
      }
    };
    creditPicked(quests, r.offeredQuests, r.pickedQuests, r.questTurns);
    creditPicked(runes, r.offeredRunes, r.pickedRunes);

    // Cards: offer = seen, pick = acquired. No win credit (per spec). Split minion vs spell AND shop vs Discover —
    // `offered`/`picked` accumulate the combined total (for ranking); the shop*/disc* fields track each source.
    for (const id of r.offeredCards) { const def = CARD_INDEX[id]; if (def) { const a = bump(def.spell ? spells : minions, id); a.offered++; a.shopOffered++; } }
    for (const id of r.boughtCards) { const def = CARD_INDEX[id]; if (def) { const a = bump(def.spell ? spells : minions, id); a.picked++; a.games++; a.shopPicked++; creditPlace(a, r.placement); } }
    for (const id of r.discoverOfferedCards ?? []) { const def = CARD_INDEX[id]; if (def) { const a = bump(def.spell ? spells : minions, id); a.offered++; a.discOffered++; } }
    for (const id of r.discoverBoughtCards ?? []) { const def = CARD_INDEX[id]; if (def) { const a = bump(def.spell ? spells : minions, id); a.picked++; a.games++; a.discPicked++; creditPlace(a, r.placement); } }
  }

  const total = rows.length;
  const heroName = (id: string): string => HEROES.find((h) => h.id === id)?.name ?? id;
  return {
    totalRuns: total,
    heroes: toRows(heroes, total, heroName, { wins: true }),
    quests: toRows(quests, total, (id) => QUEST_INDEX[id]?.name ?? id, { wins: true, turns: true }),
    runes: toRows(runes, total, (id) => RUNE_INDEX[id]?.name ?? id, { wins: true }),
    minions: toRows(minions, total, (id) => CARD_INDEX[id]?.name ?? id),
    spells: toRows(spells, total, (id) => CARD_INDEX[id]?.name ?? id),
    shopCurve: aggregateShopCurve(rows),
  };
}

// ── LIVE capture ────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The acquisition streams, recorded AS THE RUN IS PLAYED rather than re-derived from its action log.
 *
 * Why this exists: `reconstructRunTelemetry` replays `(seed, actions)` from scratch, and a replay only yields
 * the right answer if it reproduces the run exactly. For a LOBBY run that is not guaranteed — the same reason
 * `saveRunBoards` REFUSES to replay one (its seats aren't attached, so it diverges from the first combat) and
 * the lobby captures its boards live instead. Telemetry was still replaying, and a divergence is silent and
 * ASYMMETRIC: sightings are recorded before `reduce`, so they survive, while a buy is only recorded if the
 * replay's `reduce` accepts it — producing exactly "every card seen, nothing ever bought" (owner report
 * 2026-08-03: "I literally just played a game where I bought Sunmanes").
 *
 * Recording live removes the class of bug rather than the instance. Mutated in place and returned by identity:
 * this runs on every dispatched action, so it must not allocate per action.
 */
export interface TelemetryLog {
  offeredCards: string[];
  boughtCards: string[];
  discoverOfferedCards: string[];
  discoverBoughtCards: string[];
  buyEvents: { id: string; wave: number; src: 'shop' | 'discover' }[];
  /** Shop-offer uids already counted as seen — an offer lingering across turns counts once, a refresh mints
   *  new uids. Serialized as an array so the log survives a quit-and-resume in the save file. */
  seenShopUids: string[];
  /** LIVE TIER CURVE + CHOICES (2026-10-03). All OPTIONAL so a save written before them still loads: such a log
   *  creates them on its first action and records the wave it started on in `liveFromWave`, so a resumed run is
   *  known to be PARTIAL and its row falls back to the replay for these fields rather than reporting a curve that
   *  begins mid-run. `tierByWave[wave] = tier` at the end of that wave (index 0 unused), the replay's shape. Quest
   *  and rune ids are deduped arrays (a run sees a handful). `questStart` = the wave each quest first became
   *  active, for `questTurns`. */
  liveFromWave?: number;
  tierByWave?: number[];
  offeredQuests?: string[];
  pickedQuests?: string[];
  questTurns?: Record<string, number>;
  questStart?: Record<string, number>;
  offeredRunes?: string[];
  pickedRunes?: string[];
  /** THE ANCIENT OFFER (R-TELEMETRY-ANCIENT-01): the first awakening offer seen and the wave it opened. Optional, so
   *  an older save loads; `ancientTelemetryOf` falls back to the run's seeded offer when it is missing. */
  ancientOffer?: string[];
  ancientOfferWave?: number;
  /** Per-offer counts (R-TELEMETRY-OFFERS-01): each distinct Runeforge / quest offer (by its id list) counts every id
   *  in it once; `lastRuneOffer` / `lastQuestOffer` are the joined ids of the offer last counted. Optional (old saves). */
  runeOfferTimes?: Record<string, number>;
  questOfferTimes?: Record<string, number>;
  lastRuneOffer?: string;
  lastQuestOffer?: string;
  /** Every sale, with its wave (R-TELEMETRY-OFFERS-01). Optional (old saves). */
  sellEvents?: { id: string; wave: number }[];
}

/** Per-log Set index over `seenShopUids` — see the note in `recordTelemetryAction`. WeakMap-keyed on the
 *  log object itself, so a resumed (deserialized) log rebuilds its index on first use and a discarded log
 *  frees it with no bookkeeping. The `size !== length` guard re-syncs if anything else ever grows the array. */
const SEEN_UID_INDEX = new WeakMap<TelemetryLog, Set<string>>();

export const emptyTelemetryLog = (): TelemetryLog => ({
  offeredCards: [], boughtCards: [], discoverOfferedCards: [], discoverBoughtCards: [], buyEvents: [], seenShopUids: [],
  // A fresh log starts with the run (wave 1), so its tier curve and choices are complete.
  liveFromWave: 1, tierByWave: [], offeredQuests: [], pickedQuests: [], questTurns: {}, questStart: {}, offeredRunes: [], pickedRunes: [],
});

const addOnce = (arr: string[], id: string): void => { if (!arr.includes(id)) arr.push(id); };

/** Each quest's first completion -> the turns it took; mirrors `recordCompletions` in `reconstructRunTelemetry`. */
function noteQuests(log: TelemetryLog, st: RunState): void {
  const start = (log.questStart ??= {});
  const turns = (log.questTurns ??= {});
  for (const q of st.activeQuests ?? []) {
    if (!(q.questId in start)) start[q.questId] = st.wave;
    const done = q.completed || (q.completionCount ?? 0) > 0;
    if (done && !(q.questId in turns)) turns[q.questId] = Math.max(0, st.wave - (start[q.questId] ?? st.wave));
  }
}

/**
 * Fold one dispatched action into the live log. `before`/`after` are the run state either side of `reduce`,
 * so an action the reducer REJECTED (`after === before`) records nothing but its sightings — matching what the
 * player actually saw. Mirrors the per-action branches in `reconstructRunTelemetry` exactly; the two must stay
 * in step, which is why they live in the same file.
 */
export function recordTelemetryAction(log: TelemetryLog, before: RunState, action: Action, after: RunState): TelemetryLog {
  // Perf (audit 2026-08-06): `seenShopUids` stays an ARRAY on the log (the save-file shape is unchanged and
  // old saves load as-is), but membership is checked against a Set index cached per log object. The array
  // `.includes` it replaces was O(actions × offers) — every dispatch scanned every uid ever seen, per shop
  // slot, which by a roll-heavy late turn was hundreds of string compares per click. The WeakMap survives a
  // resume (the Set is rebuilt once from the deserialized array) and can't leak (the log object is its key).
  const seen = log.seenShopUids;
  let seenIdx = SEEN_UID_INDEX.get(log);
  if (!seenIdx || seenIdx.size !== seen.length) { seenIdx = new Set(seen); SEEN_UID_INDEX.set(log, seenIdx); }
  const note = (uid: string, cardId: string): void => {
    if (seenIdx.has(uid)) return;
    seenIdx.add(uid);
    seen.push(uid);
    log.offeredCards.push(cardId);
  };
  // Shop sightings: each fresh offer instance (by uid) counts once, however many turns it lingers. The
  // right-hand SPELL slot is an offer too.
  for (const c of before.shop ?? []) {
    if (c.uid && c.cardId) note(c.uid, c.cardId);
  }
  const slot = before.spell;
  if (slot?.uid && slot.cardId) note(slot.uid, slot.cardId);

  // LIVE TIER CURVE + CHOICES (2026-10-03). A log from an older save lacks these: create them now and remember
  // the wave capture began, so the row knows this run's curve and choices are partial.
  if (!log.tierByWave) {
    log.liveFromWave = before.wave;
    log.tierByWave = []; log.offeredQuests = []; log.pickedQuests = []; log.questTurns = {}; log.questStart = {}; log.offeredRunes = []; log.pickedRunes = [];
  }
  const tiers = log.tierByWave;
  if (tiers[before.wave] == null) { tiers[before.wave] = before.tier; noteQuests(log, before); }
  if (before.questOffer) for (const id of before.questOffer) addOnce(log.offeredQuests ??= [], id);
  if (before.runeforgeOffer) for (const id of before.runeforgeOffer) addOnce(log.offeredRunes ??= [], id);
  // TIMES SHOWN (R-TELEMETRY-OFFERS-01): a new offer (a different id list) counts each id once; an offer that stays open
  // across actions counts once. Cleared when the offer closes, so the next forge visit counts even if identical.
  const runeKey = before.runeforgeOffer?.length ? before.runeforgeOffer.join(',') : undefined;
  if (runeKey !== log.lastRuneOffer) {
    if (runeKey) { const t = (log.runeOfferTimes ??= {}); for (const id of before.runeforgeOffer!) t[id] = (t[id] ?? 0) + 1; }
    log.lastRuneOffer = runeKey;
  }
  const questKey = before.questOffer?.length ? before.questOffer.join(',') : undefined;
  if (questKey !== log.lastQuestOffer) {
    if (questKey) { const t = (log.questOfferTimes ??= {}); for (const id of before.questOffer!) t[id] = (t[id] ?? 0) + 1; }
    log.lastQuestOffer = questKey;
  }
  // THE ANCIENT OFFER (R-TELEMETRY-ANCIENT-01): opens once per run, so the first one seen is the one.
  if (!log.ancientOffer && after.ancientsEnabled) {
    const a = after.ancients?.offer?.length ? after.ancients : before.ancients?.offer?.length ? before.ancients : undefined;
    if (a?.offer) { log.ancientOffer = [...a.offer]; log.ancientOfferWave = a.awakenedWave ?? before.wave; }
  }

  if (after === before) return log; // rejected action — nothing was acquired
  tiers[after.wave] = after.tier; // tier only rises, so the last write of a wave is the tier the wave ended on
  noteQuests(log, after);
  if (action.type === 'buyQuest' && before.questOffer) {
    const picked = before.questOffer[action.index];
    if (picked) addOnce(log.pickedQuests ??= [], picked);
  } else if (action.type === 'buyRune' && before.runeforgeOffer) {
    const picked = before.runeforgeOffer[action.index];
    if (picked) addOnce(log.pickedRunes ??= [], picked);
  }
  if (action.type === 'sell') {
    const sold = before.board.find((c) => c.uid === action.uid);
    if (sold?.cardId) (log.sellEvents ??= []).push({ id: sold.cardId, wave: before.wave });
  }
  if (action.type === 'buy') {
    // A buy resolves from the shop row OR the right-hand spell slot.
    const card = before.shop?.find((c) => c.uid === action.uid) ?? (before.spell?.uid === action.uid ? before.spell : undefined);
    if (card?.cardId) {
      log.boughtCards.push(card.cardId);
      log.buyEvents.push({ id: card.cardId, wave: before.wave, src: 'shop' });
    }
  } else if (action.type === 'discover' && before.discover) {
    for (const id of before.discover) log.discoverOfferedCards.push(id);
    const picked = before.discover[action.index];
    if (picked) { log.discoverBoughtCards.push(picked); log.buyEvents.push({ id: picked, wave: before.wave, src: 'discover' }); }
  }
  return log;
}

/** Overlay a live-captured log onto a reconstructed row, replacing the replay-derived acquisition streams with
 *  what actually happened. ONLY the card streams are replaced: the row's `wins`, tier curve, quests and runes stay
 *  replay-derived, and for a LOBBY run those are wrong or truncated as well (the replay diverges from the first
 *  combat; the old comment here claimed the replay got them right, which the 2026-10-03 audit disproved). A lobby
 *  run uses `lobbyRunTelemetry`, which reads every field live; this remains for the partial-log fallback and the
 *  non-lobby modes. */
export function withLiveTelemetry(t: RunTelemetry, log: TelemetryLog): RunTelemetry {
  return {
    ...t,
    offeredCards: log.offeredCards.filter((id) => CARD_INDEX[id]),
    boughtCards: log.boughtCards.filter((id) => CARD_INDEX[id]),
    discoverOfferedCards: log.discoverOfferedCards.filter((id) => CARD_INDEX[id]),
    discoverBoughtCards: log.discoverBoughtCards.filter((id) => CARD_INDEX[id]),
    buyEvents: log.buyEvents.filter((e) => CARD_INDEX[e.id]),
  };
}

/** The live round-win count: every won round of the run's own history (the same count `uploadVictory` sends). */
export const liveRoundWins = (final: Pick<RunState, 'history'>): number => final.history.reduce((n, r) => (r === 'win' ? n + 1 : n), 0);

/** The live tier curve closed against the run's final state: exactly waves 1..`final.wave` (index 0 unused), the
 *  final wave's tier read from the final state, a wave with no recorded action carrying the previous wave's tier. */
export function liveTierByWave(log: Pick<TelemetryLog, 'tierByWave'>, final: Pick<RunState, 'wave' | 'tier'>): number[] {
  const src = log.tierByWave ?? [];
  const out: number[] = [];
  let carry = 1;
  for (let w = 1; w <= final.wave; w++) {
    const t = w === final.wave ? Math.max(final.tier, src[w] ?? 0) : src[w];
    if (t != null) carry = Math.max(carry, t);
    out[w] = carry;
  }
  return out;
}

/**
 * THE LOBBY RUN'S TELEMETRY ROW, from live capture (2026-10-03; owner "yes fix these issues" on the export audit).
 * Every field comes from what the run actually did: `wins` from its own history, the card streams, tier curve,
 * quests and runes from the live log. Nothing re-simulates the lobby run as an Ascent run.
 *
 * The one exception is a run resumed from a save written before live tier/choice capture existed
 * (`liveFromWave > 1`): its curve and choices would start mid-run, so for those fields alone it calls `fallback`
 * (the replay) and says so in `capture`. `won` / `placement` are the caller's (only the lobby knows them).
 */
export function lobbyRunTelemetry(
  log: TelemetryLog, final: RunState, heroOffer: string[], fallback: () => RunTelemetry,
): RunTelemetry {
  const complete = log.tierByWave != null && (log.liveFromWave ?? 1) <= 1;
  if (complete) noteQuests(log, final);
  const base: RunTelemetry = complete
    ? {
        heroId: final.heroId, heroOffer, won: false, wins: 0,
        offeredQuests: [...(log.offeredQuests ?? [])], pickedQuests: [...(log.pickedQuests ?? [])], questTurns: { ...(log.questTurns ?? {}) },
        offeredRunes: [...(log.offeredRunes ?? [])], pickedRunes: [...(log.pickedRunes ?? [])],
        offeredCards: [], boughtCards: [], tierByWave: liveTierByWave(log, final),
      }
    : fallback();
  return {
    ...withLiveTelemetry(base, log),
    heroId: final.heroId,
    heroOffer,
    wins: liveRoundWins(final),
    capture: { v: 1, tierByWave: complete, choices: complete },
    ...ancientTelemetryOf(final, log),
    ...offerTelemetryOf(final, log),
  };
}
