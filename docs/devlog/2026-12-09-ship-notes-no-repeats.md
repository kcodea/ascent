# Release notes: a ship lists the notes added since the previous release (R-SHIP-NOTES-02)

**What happened.** v0.2.31 shipped a day after v0.2.30. Its release page listed 11 items, and 6 of them were already
on the v0.2.30 page (the launcher, the emblem on entry, in-launcher updates, both music changes, click-to-open packs).

**Why.** Step 6 of `scripts/ship.mjs` picked notes by date: `notesSince` keeps every note dated on or after the day
BEFORE the previous release (R-UPDATE-NOTES-DAY-01, added so a time-zone skew never drops a note). v0.2.30 was
published at 2026-12-09 00:08 UTC, the evening of 2026-12-08 locally, with notes dated 2026-12-08. The window for
v0.2.31 therefore started on 2026-12-08 and took those notes again. The same happens to any release that follows an
evening ship, so it was not a one-off.

**The fix.** The ship now asks git which note files were ADDED between the previous release's tag and the shipped
commit (`git diff --name-status --diff-filter=A <tag> <sha> -- packages/ui/src/patch-notes`) and lists exactly those:

- `addedPatchNoteFiles(nameStatus)` and `notesFromFiles(modules, files)` in `apps/desktop/ship/shipLib.mjs`.
- `scripts/ship.mjs` step 6 uses them, with the game's own `PATCH_NOTE_MODULES` from the same esbuild bundle as before.
- The plan step (and so `--dry-run`) prints how many notes the release will list.
- Fallback: when the previous release is unknown (first ship, a plan saved by an older ship, or git cannot read the
  tag) the notes are picked by date as before.

**Checked.** Rebuilding the v0.2.31 notes with the fixed code gives exactly the five items of the corrected page.
The v0.2.31 page itself was corrected by hand with `gh release edit --notes-file` (owner: "Yes, fix them").

**Not covered.** A note file edited after it shipped is not listed again. The in-game "Updated to vX" panel still goes
by date, as R-UPDATE-NOTES-DAY-01 allows.
