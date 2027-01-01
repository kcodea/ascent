# Working concurrently on ASCENT

This repo is worked by **several sessions at once** — Kevin, Mike, and multiple Claude Code agents. That
parallelism only pays off if sessions stay out of each other's way. Almost every concurrency failure here
traces to **one root cause: multiple sessions sharing a single working directory + one git index.** When one
session runs `git switch` or tears down a worktree, it moves the branch and deletes files *under* another
session mid-task. Fix that structurally and the rest gets easy.

> **The one rule that prevents most pain:** your session works in **its own checkout** and touches **nothing
> else's** — never another session's worktree, branch, or the shared primary checkout.

> 📋 **Want the step-by-step moves** (START → WORK → FINISH per session)? See the human runbook:
> [`multi-session-playbook.md`](multi-session-playbook.md). This doc is the *why*; that one is the *how*.

---

## 1. One isolated checkout per active session (highest leverage)

Never do feature work as two live sessions in the same folder.

- **Preferred — a dedicated worktree per task**, owned by exactly one session. There's a helper for this:
  ```sh
  npm run task -- fix/my-thing        # isolated worktree off latest origin/main (--install to also npm install)
  npm run task:list                   # every worktree
  npm run task:done -- fix/my-thing   # tear it down after the PR merges
  ```
  It fetches origin, branches off `origin/main`, and drops the tree under `.claude/worktrees/<slug>` (gitignored;
  NOT a Desktop sibling — Windows leaves hollow husks when siblings are torn down). Under the hood it's just
  `git fetch origin && git worktree add .claude/worktrees/<slug> -b <branch> origin/main` — do that by hand if
  you prefer. **Work only in that tree.**
- **Or a separate clone** per person if worktrees keep colliding.
- Treat the **primary `Desktop/ascent` checkout as a shared reference**, not a place anyone does feature edits
  or branch switches.
- **Never `git worktree remove` / `prune` a tree you didn't create.** Remove only your own, when you're done.
  The one exception is `npm run worktrees:prune` (owner 2026-10-26: ~465 finished agent worktrees, each a full
  checkout plus its own node_modules, had piled up). It removes only provably finished trees: clean, nothing
  unpushed, PR merged/closed or already in `main`, no open PR, not serving 5173, and idle 24h+. It keeps a tree that holds
  files git ignores (`.env`, `.local/`), another worktree, or a running program, and it never deletes a local branch. Dry run
  by default; `-- --apply` deletes. **`npm run task` runs it in the background every time a new task starts** (owner
  2026-12-29: 212 copies, about 270 GB, had piled up because it only ran by hand; log: `.claude/worktree-prune.log`). If you
  made your tree with `git worktree add`, run `npm run worktrees:prune -- --apply` yourself. Remove your own tree with `npm run task:done -- <branch>` when its PR merges.

## 2. Commit + push early — origin is the only durable copy

A worktree in a shared repo is one stray `prune` away from gone; local-only work goes with it. So:

- Push within minutes of starting; open the PR early (**draft is fine**).
- If your worktree disappears, don't panic — recreate it from `origin/<branch>`; the code is safe on origin.

## 3. Keep branches tiny; take `main` in constantly

`main` can move **7+ commits in a single session**. A branch that lives a day conflicts badly.

- Scope work to hours, not days.
- `git fetch` + merge/rebase `origin/main` **before every push** and **before opening/merging** a PR.
- Land fast. The longer a branch lives, the worse the merge.

## 4. Split by ownership seam — two sessions never edit the same file

Parallelism pays **only along clean seams**. The expensive conflicts live in these chokepoints — coordinate
before touching them, and don't have two sessions in one at once:

- `packages/sim/src/state.ts` + `reducer.ts` (run state)
- `packages/core/src/types.ts` (shared types / combat event vocab)
- `packages/ui/src/store.ts` (Zustand)
- `packages/ui/src/styles.css` (big, touched by lots of UI work)
- `packages/content/src/opponentPool.data.ts` (generated — never hand-edit; re-run `npm run pool`)

Ownership map (update as work shifts):
- **Kevin** — engine + content + run loop: `packages/core/**`, `packages/content/**`, `packages/sim/**`, `packages/tools/**`
- **Mike** — presentation: `packages/ui/**`, `apps/web/**`

If two tasks must touch the same file, run them **sequentially**, not concurrently.

## 5. Look before you start (avoid duplicate work)

Thirty seconds here saves an hour of a duplicated or conflicting change:

```sh
gh pr list                       # is someone already doing this?
git branch -a                    # in-flight branches
git log --oneline origin/main -10   # what just landed
```

## 6. Shared-resource hygiene

- **Port 5173 is the WORKING-BRANCH host** (owner rule 2026-09-14). It always serves the tree named by
  `.claude/active-worktree` in the primary checkout — `npm run task -- <branch>` writes that pointer as it
  creates the tree and bounces the port, `npm run task:serve -- <branch>` re-points it at an existing tree,
  `npm run task:done` clears it (5173 then falls back to the primary checkout / `main`). The desktop app's
  `web` launch config and `npm run dev:active` both go through `scripts/dev-active.mjs`, which reads the
  pointer at start-up — so the port can never silently serve a stale tree. **Don't start vite on 5173 by
  hand from a specific directory**; if the owner says 5173 is on the wrong branch, `task:serve` the right
  one. (A second session that needs its own preview takes another port — `web-verify` on 5193, `fx-stage`
  on 5401 — never fights over 5173.)
- **Other dev-server ports:** give each session its own. For a throwaway preview to eyeball, serve a
  self-contained page from scratch with a standalone server (`python -m http.server <port> --directory <dir>`)
  — it survives the git churn a worktree dev server won't.
- **Verify the branch** right before any commit/merge: `git branch --show-current` (assume a neighbor may have
  switched the shared checkout).
- **Never push to `main` directly** (see the main collaboration rules); every change lands via PR + green CI.

## 7. CI: what runs where

`.github/workflows/ci.yml` produces the required **`verify`** check. Since 2026-10-28 it splits its tests so
parallel PRs stop queueing behind GitHub's concurrent-job cap:

| Job | Pull request | Push to `main` | Nightly (07:31 UTC) | Manual dispatch |
| --- | --- | --- | --- | --- |
| `checks` (typecheck, lint, build:web) | yes | yes | yes | yes |
| `test (light 1-4/4)` | yes | yes | yes | yes |
| `test-heavy` (5 self-play shards, ~10-13 min) | only with the `ci:heavy` label | yes | yes | yes |
| `verify` (aggregator) | yes | yes | yes | yes |

- `verify` fails unless `checks` and every light shard **succeeded**. The heavy shards may be `skipped` (their
  normal PR state); when they did run, anything but success fails `verify` too. So a heavy regression shows as
  a **red CI run on `main`** (and on the nightly), not on the PR that caused it. Whoever sees it fixes forward.
- **Opt a PR in** when it touches bots, self-play, lobby pairing or armor: add the `ci:heavy` label (adding it
  re-runs CI with the heavy shards; they keep running on later pushes while the label stays). Or run the
  workflow by hand from the Actions tab on your branch.
- **Launcher pictures skip the build and the game tests** (R-CI-LAUNCHER-PICTURES-01): a change made only of the files
  `npm run launcher:art` writes, plus its spec, gets a green `verify` in about a minute (job `changes`,
  `scripts/ci-launcher-only.mjs`). On `main` it takes the result of the commit before: while that one is still being tested, `verify`
  waits for it, so pictures can merge at any time. If that commit failed, everything runs.
- **Concurrency:** a new push to a PR cancels that PR's in-flight run. Runs on `main`, nightly and dispatch are
  never cancelled. Adding an unrelated label starts a separate run that does not cancel the real one.
- **A test that fails at random is a bug to fix at its cause** (R-CI-FLAKE-01): never re-run until green, never add `retry`. Time
  limits (60 s) only catch hung tests. Fix every random roll in advance (`setseed` in a database test) and leave no timer running.
- **A slow case gets its own file** (R-CI-SPEED-01): vitest runs files side by side but one file's tests in turn. The heavy groups are
  globs (`bots{,.*}.test.ts`), so a new `bots.<case>.test.ts` joins its group by itself (the self-play
  lobby's two groups name their files instead).
- The strategist benchmark stays in `nightly-slow-tests.yml`; phone budgets stay in `phone-budgets.yml` (own
  concurrency group, UI paths only). Neither is part of `verify`.

---

### TL;DR

Own your checkout, push early, keep branches short, take `main` in often, split by ownership seam, and look
before you leap. If you do only one thing: **give every concurrent session its own worktree off latest
`origin/main` and never touch anyone else's.**
