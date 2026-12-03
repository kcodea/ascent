# 2026-12-02: Board tier medallions setting

Owner: "create a togglable setting for players to turn on the tiear medallions for their warband minions or off (like we
have now)".

- **R-TIER-BADGE-BOARD-02.** A device-saved switch, `packages/ui/src/boardTierBadges.ts` (localStorage
  `ascent.boardTierBadges`, the `FpsCounter` pattern), OFF by default so the board stays as shipped
  (R-TIER-BADGE-BOARD-01). `Card.tsx` reads it: a board card draws the unpainted seat only while it is off; on, it takes
  the Shop path (the shield image plus the Tier 5+ `TierAura`). It applies live through `useSyncExternalStore`.
- **Where.** "Board tier medallions" in Settings > Video > Board (PhSettings) and in the in-game menu's Board section
  (EscMenu), beside the backdrop picker.
- **Scope call.** "Warband minions" was read as every board minion (`onBoard`): your warband in the Shop, BOTH sides in
  combat, and the end screens, guides and ladder boards that pass `onBoard`. Narrowing it to your own side only would
  need the `own` flag Unit.tsx already passes.
- **Not measured.** With the switch on, Tier 5+ cards on a full combat board run their auras (opacity and transform loops,
  up to 18 motes each at Tier 6). Off by default, so the shipped board pays nothing.
