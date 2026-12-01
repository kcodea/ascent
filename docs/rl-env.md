# The RL environment (Phase 0 of the self-play balance bot)

Phase 0 of [`balance-bot-rl-plan.md`](balance-bot-rl-plan.md): a training environment over the REAL engine, so a
Phase 1 trainer (Python / PyTorch, owner-recommended) can learn a policy by self-play. Built 2026-12-01. No training,
no GPU, no cloud here: this is the environment, its gates, and its measured cost.

## How to run it

```bash
npx vitest run packages/sim/src/balance/rl/rl.test.ts --maxWorkers=2 --minWorkers=1   # the correctness gates (~2 min)
npm run rl:bench -- --workers 2 --seconds 30 --policy random-inproc --mask fast       # env throughput, in-worker policy
npm run rl:bench -- --workers 2 --envs 8 --seconds 30 --policy random --mask fast     # the trainer loop: batched pool + shared memory
npm run rl:bench -- --workers 1 --seconds 20 --policy random-inproc --mode pinned --set set2   # pinned mode (fixture corpus)
npm run rl:bridge -- --envs 16 --workers 4 --mode selfPlay --set set3 --mask fast [--opponents greedy]   # serve the pool on stdio
npm run rl:smoke                                                                          # Python (stdlib only) drives the bridge for 3 episodes
npm run rl:vocab                                                                          # append new content ids to the stable vocabulary
```

**Local load rule** (the owner's PC power-cuts under sustained parallel load): `rl:bench` refuses more than 4 workers
or 60 s unless passed `--i-know`. Use that flag on a box built for it, never on the owner's PC.

## Where the code lives, and why

| File | What |
|---|---|
| `packages/sim/src/balance/rl/env.ts` | `LobbyEnv` (multi-agent, turn-based, "AEC" style) and `SingleSeatEnv` (gym view: seat 0 learns, seats 1-7 in-process) |
| `packages/sim/src/balance/rl/actions.ts` | THE action space: layout, `decodeAction`, `encodeAction`, `legalMask` (exact / fast) |
| `packages/sim/src/balance/rl/observation.ts` | THE observation: `OBS_SCHEMA` (versioned layout), `encodeObservation(run, ctx)` |
| `packages/sim/src/balance/rl/vocab.ts` + `vocab.json` | the stable, append-only id vocabulary (cards, heroes, runes, quests, Equipment, Ancients, tribes, keywords) |
| `packages/sim/src/balance/rl/policies.ts` | seeded random-masked policy, `indexPolicyPilot` (seat an index policy in-process), `drivePilotThroughEnv` (parity driver) |
| `packages/sim/src/balance/rl/rl.test.ts` | the four correctness gates |
| `packages/tools/src/rl/{pool,worker,protocol}.ts` | the worker-thread env pool on SharedArrayBuffers |
| `packages/tools/src/rl/bridge.ts` + `smoke_client.py` | the stdio trainer bridge and its stdlib Python smoke client |
| `packages/tools/src/rl/bench.ts`, `vocab.ts` | `rl:bench`, `rl:vocab` |

The env sits in `sim/balance/rl/` beside the runners it drives, following the balance bot's B0 split: pure,
browser-safe simulation code in `@game/sim` (reachable as `@game/sim/balance/rl/*`), Node-only parts (threads,
stdio, files) in `@game/tools`.

### Engine-side changes (all behaviour-preserving, called out because they touch shipped code)

1. **The lobby runners became decision generators.** `recruitTurnSteps`, `selfPlayLobbySteps`, `pinnedLobbySteps`
   yield one `DecisionRequest` (`run`, `ctx`, `pilot`) per seat decision and resume with the answer.
   `playRecruitTurn`, `runSelfPlayLobby` and `runPinnedLobby` are now thin `drive(...)` wrappers that answer with
   `pilot.decide` exactly as before. So the env runs THE SAME lobby code as `balance:run`, not a copy. The existing
   balance and lobby tests pass unchanged.
2. **`pairRunLobby(lobby, { ghostSeat })`.** The pairing reads only the identity of a bye candidate's ghost (for
   the rematch veto), but the default `ghostFor` also builds the ghost's BOARD through the seat's driver. In the
   self-play lobby every table seat is `kind: 'bot'`, so each call replayed a production bot's whole run with search,
   for a board nobody reads. The self-play runner now passes a board-free resolver (`ghostSeatFor`, same order and
   rule). **Measured: a greedy self-play lobby went from ~220 s to ~0.9 s, with byte-identical records** (placements,
   round records and every per-action state hash, seeds 1-3). This was not an RL-only problem: every
   `balance:run` / `balance:matrix` self-play job paid it. The plan's "~200 ms per lobby" (2026-09-15) predates the
   ghost-rematch rule (2026-09-19) that introduced the cost.
3. **`productionBots/visibleState.ts` exports its per-card / offer / prompt / power / Equipment helpers** (`bot*`),
   so the observation reuses the production player-legal projection without paying for `toBotVisibleState`'s
   combat-side preparation on every decision.

## The env API

```ts
const env = new LobbyEnv();
let r = env.reset({ mode: 'selfPlay', setId: 'set3', seed: 7, heroId?: 'mimic', maskMode?: 'exact', shaping?: 0,
                    pilots?: { 3: pilotFor('greedy') } });   // seats listed in `pilots` are answered in-process
while (!r.done) r = env.step(policy(r.obs, r.mask, r.seat));  // r.seat = the seat that must act
r.info.finalRewards; r.info.placements; r.info.record;        // per seat; the same LobbyRecord balance:run writes
```

- `reset({ seed, heroId?, setId, mode })` → the first external decision. `observe()`, `legalMask()`, `step(index)`
  → `{ seat, obs, mask, reward, done, info }`. `current()` exposes the live `(run, ctx)` read-only (for in-process
  drivers and tests).
- `mode: 'selfPlay'`: eight live seats (`selfPlayLobbySteps`), every seat surfaces in turn unless driven in-process.
  `mode: 'pinned'`: one learner in seat 0 vs seven recorded player runs (`pinnedLobbySteps`, the held-out
  benchmark). The corpus must be registered first (`registerOpponents`; the pool's `--corpus <file>` loads a
  `balance:corpus` file, and without it the tests and pool use the small set-2 fixture `fixtures/pinnedCorpus`).
- **Reward:** placement mapped linearly to [-1, +1] (1st = +1, 8th = -1), given when the lobby ends
  (`info.finalRewards`, one per seat). Optional shaping (`shaping` > 0, OFF by default):
  `shaping × (damage dealt − damage taken) / round loss cap`, accrued per seat and paid on its next step. A failed
  (censored) lobby ends with reward 0 for everyone and `info.failure`.
- Every action goes through `reduce`; every fight through `prepareAndFight` (self-play) or the shipped
  `faceOmen` → `resolveCombat` (pinned). The env adds no rule.

## The action space (version 1, 841 indices)

Slots are positions in the run's own arrays, never uids. Board cap B = 7, hand H = 20 (the Runeforge turn's raised
cap, the largest a hand gets), shop row S = 10.

| Block | Start | Size | Action |
|---|---|---|---|
| END_TURN | 0 | 1 | `faceOmen` (the runner adds `deferFight` in self-play) |
| ROLL, FREEZE, UPGRADE | 1-3 | 3 | |
| BUY_HENCHMAN, CANCEL_CHOICE, CLOSE_SCOUT | 4-6 | 3 | |
| REROLL_FORGE, SKIP_FORGE | 7-8 | 2 | Runeforge reroll / leave |
| BUY_SHOP[s] | 9 | 10 | buy the shop-row offer at s (Starform and row spells included) |
| BUY_SPELL | 19 | 1 | buy the right-hand spell slot |
| SELL[b] | 20 | 7 | |
| PLAY[h] | 27 | 20 | play hand card h with no seat / target (untargeted spell; Choose One / aimed Shout opens its prompt; minion at the right edge) |
| PLAY_AT[h][j] | 47 | 160 | minion h into board index j (a Magnetic minion at an occupied j attaches) |
| CAST_BOARD[h][b] | 207 | 140 | hand card h aimed at board minion b (spells, Rubies, a minion whose Shout aims: one-step) |
| CAST_SHOP[h][s] | 347 | 200 | hand card h aimed at shop offer s |
| MOVE[b][j] | 547 | 49 | reposition (j ≠ b) |
| HAND_MOVE[h][j] | 596 | 100 | reorder hand (first 10 slots, j ≠ h) |
| POWER[p][…] | 696 | 50 | hero power slot p (0 / Void's 1): untargeted, @board b, @shop s, commission ×5, flash first/last |
| DISCOVER[i] | 746 | 8 | |
| CHOOSE_ONE[i] | 754 | 4 | |
| AIM_BOARD / AIM_SHOP / AIM_HAND | 758 / 765 / 775 | 7 / 10 / 20 | answer an open aim (`battlecryTarget`) |
| QUEST[i], PICK_POWER[i], RUNE[i], ANCIENT[i] | 795 / 799 / 803 / 809 | 4 / 4 / 6 / 6 | |
| EQUIP_SELECT[e] | 815 | 8 | |
| EQUIP_USE, EQUIP_USE_BOARD[b], EQUIP_USE_SHOP[s] | 823 / 824 / 831 | 1 / 7 / 10 | activate the selected Equipment |

**Masks.** `exact` (default) probes the reducer: an index is legal iff `reduce` accepts its action (on a shallow
copy: `reduce` only writes top-level per-action scratch to its input, which the copy absorbs). Moves, hand moves and
minion seats beyond the first follow structural rules (pinned by the brute-force test). A cheap, sound pre-filter
(Gold for buys / roll / upgrade, the wielded power's targeting, the selected Equipment's aim set) skips doomed
probes. `fast` uses the structural pre-filter only plus a few heuristics; the env probes only the ONE picked action
and returns `info.rejected` (no state change, bit cleared) when it is refused. `fast` is the throughput mode; it can
hide a rare legal index, so evaluation uses `exact`.

**Not represented, on purpose:** `reorderShop` (cosmetic, the action catalog's `never`); the Duos-only actions;
dev / God Mode tooling; the controller transitions (`settleCombat`, `resolveCombat`, `landCombat`,
`resolveShopDeath`, the clock ticks, the combat previews); a two-aim Equipment's second target (none exists since
2026-11-30); hand reorders past slot 10. **Masked although the reducer accepts them:** no-op moves onto the same
index; `play { targetUid }` on a Choose One card that still prompts (the reducer calls it the LEGACY replay shape,
"nothing in the new flow ever sends" it); `heroPower` on a PASSIVE power (an engine quirk, below); an untargeted
power with a uid (the same outcome as the untargeted index).

## The observation (version 1, 3,691 float32)

`encodeObservation(run, ctx)` writes a flat `Float32Array`. The full field list (offset, size, kind, name) is
`OBS_SCHEMA.fields`; the bridge's `hello` returns it so a trainer never hardcodes an offset.

| Offset | Size | Content |
|---|---|---|
| 0 | 3,392 | 53 card tokens × 64 floats: board 7, hand 20, shop 10, spell offer 1, Discover options 8, scouted next-opponent board 7 |
| 3,392 | 299 | scalars: economy + self (Gold, max Gold, tier, upgrade / refresh cost, free rolls, round, Resolve, Armor, loss cap, counts, frozen, hero row), two hero-power slots (present, ready, cost, targeting one-hot), run counters, auras, the open prompt (kind one-hot + its quest / power / rune / Ancient rows), owned runes (16 rows), active quests (4 × row, progress, done), Equipment (8 × row, cost, charges, selected, target mode), lobby (alive count, next-opponent flags, and 7 other seats × 18: alive, health, armor, hero row, is-next, ghost, intel tier / triples / top tribe / count / age / runes / quests, last-fought board power / count / tier / age) |

Card token (64): present, vocab row, Attack, Health, tier, golden, live cost, spell, Ruby, kept, Starform, Attack /
Health above printed, the five per-instance accruals, tribe multi-hot (16), keyword multi-hot (24), 6 reserved.
Conventions: `row:*` fields are vocabulary rows (0 = empty, 1 = unknown), cast to int for an embedding;
stat-like magnitudes are `sign(x)·ln(1+|x|)`; counts, Gold, tier, Resolve and Armor are raw.

**Player-legal only.** Inputs are the production projection's own helpers and the seat's `SeatContext` scout (the
rail: next opponent, every living seat's intel as recorded at settle, live health, the seat's OWN memory of boards it
fought). Never read: `seed`, `rngCursor`, the shared minion pool, `servedBoards`, `lastCombat`,
`scoutedNextOpponent`, another seat's run, `ctx.scoutedOpponent`.

**The vocabulary is append-only.** `vocab.json` lists every id per kind; a row never moves. `npm run rl:vocab` appends
new content (a new set adds rows at the end), and the test fails while the committed file lags the build. Today:
766 cards, 62 heroes, 528 runes, 117 quests, 34 Equipment, 6 Ancients, 10 tribes, 19 keywords (+2 reserved rows each).

## The trainer bridge (protocol version 1)

`rl:bridge` serves an `EnvPool` over stdio with length-prefixed frames (`protocol.ts`): request = `u32le(len)` +
JSON `{op: hello | reset | step | close, actions?}`; response = `u32le(len)` + JSON header, then for `reset` / `step`
`u32le(len)` + one binary payload = obs (float32, envs × 3,691) ++ masks (uint8, envs × 841) ++ meta (float64,
envs × 8: seat, reward, done, round, rejected, seed). Python reads it with `struct` and (in Phase 1)
`numpy.frombuffer`, zero parsing. Finished episodes arrive in the header's `episodes` list with per-seat placements
and final rewards; an env auto-resets (its row then holds the next episode's first decision, `done` = 1, gym
vector-env style). Seeds are a pure function of (seed base, env id, episode), so a pool run is reproducible.

Inside Node the pool shards envs over worker threads that write observations straight into SharedArrayBuffers; a
step message carries only the action indices.

## Correctness gates (`rl.test.ts`, all green)

- **(a) Determinism:** two runs with the same seed and actions give identical observations (hash per step),
  rewards and placements, in both mask modes.
- **(b) Parity with `balance:run`:** the greedy pilot (self-play seeds 1-3, pinned seeds 1-2 on the fixture corpus)
  and the generalist (smoke budget, seed 1, 8 rounds) are played THROUGH the action space (pilot action → index →
  mask check → `step` → decoded action) and reproduce `runSelfPlayLobby` / `runPinnedLobby` exactly: every seat's
  placement, elimination round, final board, and every accepted action's pre/post state hash. This also proves the
  mask probes have no side effect on the live run. Exact parity is possible because the env drives the same
  generator the runner drives.
- **(c) Masks:** over random-masked games (set 2 and set 3, plus a Mimic seat for the power Discover), at sampled
  decisions, every mask-legal index is accepted by the reducer, and a BRUTE FORCE over all 841 indices finds no
  accepted, non-no-op action whose outcome no legal index reaches (outside the documented exclusions above). Every
  legal candidate the production generator (`productionBots/legalActions.ts`) offers encodes to a legal index:
  nothing it offers is unrepresentable.
- **(d) No hidden information:** changing the seed, RNG cursor, pool, served boards and the paired seat's raw last
  combat leaves the observation byte-identical.

Blocks the random games did not reach (so their masks are checked only by construction, not by the brute force):
QUEST, ANCIENT, CLOSE_SCOUT, AIM_HAND. Quests and the Ancients offer need longer or switched-on games; the test
should grow a targeted fixture for each before Phase 1 relies on them.

## Measured throughput (2026-12-01, owner's PC, set 3 self-play unless noted)

Random-masked policy (~850 decisions and ~21 rounds per lobby; a learned policy will make fewer, a random one
shuffles). "In-worker" = the policy runs inside the workers (the env's own cost); "pool" = the trainer's loop
(batched step over shared memory, policy on the main thread, a barrier per batch).

| Run | Workers | Lobbies/s | Decisions/s | ms per lobby per worker |
|---|---|---|---|---|
| in-worker, fast masks | 1 | 1.55 | 1,346 | 645 |
| in-worker, fast masks | 2 | 2.90 | 2,500 | 689 |
| in-worker, fast masks | 4 | 4.93 | 4,195 | 811 |
| in-worker, exact masks | 4 | 1.17 | 1,075 | 3,417 |
| pool (8 envs / worker), fast masks | 1 | 1.37 | 1,280 | 732 |
| pool (8 envs / worker), fast masks | 2 | 1.97 | 1,852 | 1,017 |
| pool (8 envs / worker), fast masks | 4 | 2.47 | 2,656 | 1,622 |
| generalist pilot in every seat (smoke budget) | 4 | 0.06 | 41 | ~64,600 |
| pinned (fixture corpus), random learner, fast | 1 | 23.9 | 879 | 42 |

**Reading it.** The env itself scales almost linearly (~0.65-0.8 s per self-play lobby per core). Extrapolated: a
16-core PC gives **~17-20 self-play lobbies/s** (about 14 usable workers), a 64-core cloud box **~65-80** (fewer if its
vCPUs are hyperthreads). **The ≥ 50 lobbies/s target on 16 cores is NOT met today: it needs ~2.5-3× more speed per
lobby.** Where the time goes (CPU profile, fast masks): `questCombatMods` inside `playerCombatSideState` (~20%, it
runs on recruit actions, not just at combat), `structuredClone` in `reduceCore` (~15-20%), and the env's one probe
per step in fast mode (~25%, a second `reduce` of the same action). Exact masks cost ~4×. The batched pool loses
half its throughput at 4 workers to the per-batch barrier (an END_TURN that triggers a round of fights stalls the
whole batch); Phase 1 should run more envs per worker and step workers asynchronously instead of in lockstep.
Pinned mode is far above target (only one live run per lobby). The generalist is ~100× too slow to be a training
opponent; it is a baseline and an evaluation opponent only.

## Known gaps and follow-ups

- Throughput below target (above). Candidates: cache the combat-side scalers between recruit actions; skip the
  fast-mode probe by letting the runner report a rejection to the env instead of failing the seat after three; a
  non-lockstep pool.
- A single-learner self-play episode keeps simulating after seat 0 is knocked out (its placement is already fixed);
  stopping early would save a large share of the cost of bad early policies.
- QUEST / ANCIENT / CLOSE_SCOUT / AIM_HAND need targeted coverage fixtures (above).
- **Engine quirk found (not changed here):** the reducer's `heroPower` never checks `power.passive`, so a raw
  `heroPower { uid: <offer> }` on a passive power (Re-Pete's Second Hand, seen via Mimic) falls through to the
  generic Fortify branch and buffs the offer +1/+1. No player can press a passive power; a bot, replay or crafted
  client action can. The env masks it.
- The production candidate generator files Albus' Empowerment as a `friendly` power, but the reducer also lets it
  land on a shop offer; the env's exact mask follows the reducer.
