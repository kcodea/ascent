# Cindara re-activated, with her Ancients

Owner 2026-12-05: "re-activate cindara", with six Ancient pairings for Hoard. Rule R-ANC-CINDARA-01.

- All six resolve through one combat body, `hoardFire` in `simulate.ts` (a hoisted function: Time calls it from Start
  of Combat, which runs before the Avenge registrations). `QuestCombatMods.ancientHoard` carries the pairing.
- Owner calls: Death's risen Whelp returns at the current Hoard size with full Health; Fortune counts a Whelp played
  from hand in the Shop as well as combat summons.
- Genesis: the handed-out Whelp is minted at the 1/1 base and lifted to the Hoard size with `buffHand`; every later fire
  grows Whelps in hand (`buffHand`, permanent) and settle adds the fight's Hoard gain to Whelps on the Shop board.
- War's Dragon buff is a combat buff (combat buffs are combat-only); the Whelp level still rises as normal.
- Progression: Cindara joins the hero achievements with a placeholder title pair, "Hoardkeeper" (rename freely).

## Deploy

Run the two new `title_hero_cindara*` rows from the hero titles seed (`insert ... on conflict do nothing`), then
redeploy `submit-progression` and `progression-inventory`.
