# Patch notes: one file per note

Every PR that shipped a gameplay change prepended to the top of `packages/ui/src/patchNotes.ts`. Two PRs on the
same day always conflicted there, and each conflict cost a rebuild and another CI run (the 2026-12-05 merge queue
lost hours to it). Stacking the PRs does not help: overlapping inserts conflict in a three-way merge.

Now each note is its own file in `packages/ui/src/patch-notes/` (`YYYY-MM-DD-slug.ts`, default export
`patchNote({...})`). `patchNotes.ts` collects them with `import.meta.glob` and merges each into its date's unlabeled
block (`mergePatchNotes`, pure and tested). The old list stays as the closed `ARCHIVE` through 2026-12-04; the three
2026-12-05 notes moved into files.

`scripts/ship.mjs` bundles the notes with esbuild, which has no `import.meta.glob`. A small esbuild plugin swaps
that one call for static imports of the same files, and throws if the call's shape ever changes. Rule:
R-TEXT-PATCHNOTES-02.
