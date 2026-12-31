# Medallion review: Quest and Evolve scroll, Echo over Rise, 30 picks (2026-12-31)

Owner: "harry should have the echo medallion over rise. lets actually do a very comprehensive review of what units have
medallions". All 276 Season 1 units were laid out on a page and he picked per unit.

- `MEDALLION_OUTRANKS` (mechIcon.ts): Echo and Start of Combat over Rise, Rally over Cleave, Spend and Watcher over
  Critical Strike. Order matters: Echo takes Rise's place before the eye takes Echo's, and Spend takes Critical Strike's
  before the eye would. R-MEDAL-ECHO-RISE-01, R-MEDAL-KEYWORD-LAST-01.
- `quest` and `evolve` are mechanics (core's `isQuestMinion` / `isEvolveMinion`) that share one picture, the scroll and
  quill. The art is `menu/patchnotes.webp` enlarged to 256 px (that file is 128 px; no larger original is in the repo).
  Quest has a Compendium row but no hover pill, and the word keeps its colour (`coloured: false`). R-MEDAL-QUEST-01.
- `REACTIVE_DO` (mechanics.ts) names the reactions whose `on` cannot say so (passive markers, Backdraft). Echo Mimic and
  Huntsman leave Echo through core's `isEchoEffect`. R-MEDAL-WATCHER-02.
- Four units joined the multiplier gem. R-MEDAL-MULTIPLIER-01.
- Kept: Kennelmaster's fist. Left blank on purpose: Rushing Soldier, Spear Warden, Lazarus, Transcendant, Pit Lord,
  Subject 1, Porkbelly (acts before it attacks, but is not a Rally).

Open: core's `DEATH_WATCHER_FACTORIES` does not list Backdraft's effect, so the engine still counts it as an Echo
(Echohorn and Hawkus can pick it for nothing). Presentation only was in scope here; offered to the owner.
