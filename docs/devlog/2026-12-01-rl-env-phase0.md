# 2026-12-01 — RL balance bot, Phase 0: the training environment

The owner approved Phase 0 of `docs/balance-bot-rl-plan.md` (the environment only; no training, no cloud). Built
on `feat/rl-env-phase0`; the operator's guide is [`docs/rl-env.md`](../rl-env.md).

**What shipped.** `packages/sim/src/balance/rl/`: `LobbyEnv` (eight seats, turn-based, plus pinned mode against
recorded players) and `SingleSeatEnv` (gym view) over the REAL lobby runners; an 841-index discrete action space with
reducer-exact masks; a versioned 3,691-float player-legal observation; an append-only id vocabulary
(`vocab.json`, `npm run rl:vocab`) so a checkpoint transfers to new sets. `packages/tools/src/rl/`: a worker-thread
env pool on SharedArrayBuffers, `rl:bench`, and `rl:bridge` (stdio, length-prefixed binary frames) with a stdlib
Python smoke client (`rl:smoke`).

**How it reuses the engine.** The lobby runners (`playRecruitTurn`, `runSelfPlayLobby`, `runPinnedLobby`) became
decision generators with the old functions as thin drivers, so the env and `balance:run` run the same code. Parity
is exact: greedy (self-play and pinned) and the generalist played through the action space reproduce the runner's
records action by action.

**The big side finding.** Self-play lobbies were spending ~99% of their time in `pairRunLobby` → `ghostFor`, which
replayed a production bot's whole run with search to build a ghost BOARD that only its seat id was read from (the
ghost-rematch veto, 2026-09-19). `pairRunLobby` now takes an optional ghost-seat resolver and the self-play runner
passes a board-free one: a greedy self-play lobby went from ~220 s to ~0.9 s with byte-identical records. Every
`balance:run` / `balance:matrix` self-play job benefits.

**Measured.** ~0.65-0.8 s per self-play lobby per core with a random policy (fast masks), near-linear to 4 workers
(4.9 lobbies/s). Extrapolated ~17-20 lobbies/s on 16 cores, below the plan's 50; the profile points at
`questCombatMods` during recruit actions, `structuredClone` per reduce, and the fast mode's per-step probe. Pinned
mode runs ~24 lobbies/s on one core. Exact masks cost ~4×.

**Found, not fixed.** `heroPower` accepts a passive power (Re-Pete's Second Hand) and Fortifies a shop offer.
Masked in the env; reported for its own fix.
