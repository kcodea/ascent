# Launcher pictures skip the game tests

- **Why.** v0.2.39 was held up by two pictures: the full run once on their PR, then again on `main`, which the ship waits
  for. It shipped with the old pictures instead (`--keep-launcher-art`). Owner: "do not run tests on the launcher images".
- **What.** `scripts/ci-launcher-only.mjs` runs first in `ci.yml` (job `changes`). A change made only of the files
  `npm run launcher:art` writes, plus its spec, skips `checks`, `test` and `test-heavy`, and `verify` goes green.
- **What keeps it safe.** The ship trusts `verify` on the newest commit of `main`, so there a picture commit skips only when
  the commit before it passed `verify`. Anything unclear (an error, a missing picture, two commits in a push) runs everything.
- **Checked** against the last 150 commits on `main`: it picks out the five picture commits and nothing else.
