# 2027-01-01 — Dead code sweep: what nothing could reach is gone

Owner ask: "do some very sweeping code review ... polish any old or bad or outdated code". Eight reviewers read the repo by
area; this change is the part with no effect on play. About 2,200 lines out.

- **Code:** about 220 exported names that occurred exactly once in the repo (their own definition), what only they used, unused
  imports, 12 store fields and actions nobody read, and three screens with no importer (`RunTrophies`, `FirstLaunchPanel`,
  `fx/ui/DefLibrary`). Eight sounds of the old wrestling attack.
- **CSS:** about 290 classes no screen writes. Only whole selectors went; rule order is unchanged.
- **Docs:** `PRODUCT.md`, `CLAUDE.md`, `docs/card-sets.md` and others said things that are no longer true (the 17-round
  course, "one live set", the old release commands, wrong paths).
- **CI:** the Versus Worker is now type-checked; nothing did before.

**Kept on purpose:** names with a documented reason (`GildedDeltaKind` carries owner rulings, `questLab` is a console tool,
`heldArtStats` is in the performance playbook), the `.handgrant` styles, and styles the open lobby rail PR touches.
An export that appears once can still be a false positive when `patchNotes.ts` or a glob uses it, so the type check is the
judge, not the name count.
