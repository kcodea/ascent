# 2026-12-06 — Wolvie no-chain + Worker hero gate

**Wolvie** (owner: "Change wolvie to be different beast so it cannot give another wolvie rise"). New
`excludeSameCard` param on the shared `deathrattleBuffRandomTribe` arena body: bodies with the source's
`cardId` (plain or Gilded) are out of the target pool. One body, so Shop, End of Turn and combat all get it.
Text: "Taunt. Echo: give a friendly non-Wolvie Beast Rise." (R-ECHOKW-01 rewritten; it was still describing
the 2026-09-24 +2/+4 version.)

**Runesmith offered in Duos** (owner report). Root cause: the "no Ancients = archived" gate
(`heroArchivedByAncients`) is installed into `heroes.ts` as a side effect of loading `ancientsRelease.ts`. The
Versus Worker deals every hero offer (1v1, Group, Duos, Ranked Duos) through the lean
`@game/sim/versus/server` entry, which never loads that module, so in the Worker the gate was the no-op
default and Runesmith/Guardian were dealt. Client-side lobby picks were unaffected.

Fix: `ancientsSwitch.ts`, a lean module holding `ANCIENTS_LIVE` and `HEROES_WITHOUT_ANCIENTS`; `heroes.ts`
starts with that lean gate, and `ancientsRelease.ts` still swaps in the exact `ANCIENT_PAIRINGS` check where it
loads. Importing `ancientsRelease` into the Worker entry was rejected: it drags the Ancients + recruit engine into
the Cloudflare bundle. `ancientsSwitch.test.ts` pins the mirror to `ANCIENT_PAIRINGS`;
`versus/heroOffersAncientsGate.test.ts` imports only `versus/server` to model the Worker bundle.

**Needs a Versus Worker deploy** to take effect live (the deal runs in the Worker).
