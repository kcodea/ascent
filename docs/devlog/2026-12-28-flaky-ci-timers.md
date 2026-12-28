# 2026-12-28: two flaky CI failures (R-CI-FLAKE-01)

CI went red with every test passing, in two ways. Neither was a game bug; both fixes are test-side.

- **"sim worker: never became ready".** `simWorker/client.test.ts` made clients on the real clock with a fake worker that
  never answers. Their 10 s ready timeout ran out while the slow strength-scorer test in the same file was still going
  (about 4 s on a fast machine, 9.5 s on the red CI run), and a job no test was waiting for rejected. The tests now make
  clients through `clientOf`, whose timer never fires by itself. Reproduced by shortening the timeout to 1 s: the old file
  passes 17 of 17 and still exits red, the new one is clean.
- **"window is not defined" in `plateCoalesce.ts`.** Its load-time warm-up is guarded by `import.meta.env.MODE !== 'test'`,
  but CI picks files with `--mode light`, and that became `MODE`. So the guard was open in CI only, as were the same guards
  in `sfx.ts`, `kwfx.ts`, `HeroCeremonyPixi.ts` and `hubUrl.ts`. `vitest.config.ts` now sets `MODE` to `test` for every
  group; `testMode.test.ts` pins it.

`--mode` still selects the files as before. `npm test` locally was already `test`, so nothing changes there.
