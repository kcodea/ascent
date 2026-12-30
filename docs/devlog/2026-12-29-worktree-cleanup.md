# Finished worktrees clear themselves

Kevin's PC held 212 linked worktrees, about 270 GB: each task makes a full checkout plus `node_modules` (about 1.2 GB), and
`npm run worktrees:prune` only ran when somebody typed it. `npm run task` now runs it in the background.

The old check also had gaps, fixed before letting it run alone (`scripts/worktree-prune-rules.mjs`):

- It called a squash-merged tree "commits not on origin" once the remote branch was gone, so those stayed forever. A HEAD
  that is a merged or closed PR's head commit now counts as finished, because GitHub keeps that commit.
- It did not look at files git ignores (`.env`, `.local/`) or at a worktree stored inside another one, and would have
  deleted both. It also ignored `git worktree lock` and programs running from the tree.
- It deleted the local branch. Branches now stay.
- Without `gh` it judged by the remote branch alone. It now removes nothing.
