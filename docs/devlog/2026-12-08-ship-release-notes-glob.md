# Ship: the release notes step looked in the wrong file

2026-12-08. Shipping v0.2.30 built the installer and passed the smoke test, then stopped at "writing release notes"
with the draft unpublished: `patchNotes.ts: the patch-notes glob call changed`.

Cause: PR #3088 (the launcher) moved the `import.meta.glob` that collects `./patch-notes/*.ts` out of
`patchNotes.ts` into `patchNoteFiles.ts`, so the launcher's news does not carry the archive. `scripts/ship.mjs`
swaps that one call for static imports before bundling with esbuild, and still looked for it in `patchNotes.ts`.
No test made the bundle, so CI stayed green.

Fix: the swap lives in `apps/desktop/ship/shipLib.mjs` (`patchNoteGlobPlugin`) and targets `patchNoteFiles.ts`.
It also fails the build when the bundle never meets the call. `shipLib.test.ts` now makes the same bundle the ship
makes, from the real files, so moving the call again turns CI red instead of stopping a release. Rule R-SHIP-NOTES-01.

The ship script runs from the checkout it is started in, while the game code comes from the pinned commit, so
`npm run ship -- --resume` from a checkout with this fix finishes v0.2.30 at the commit it was built from.
