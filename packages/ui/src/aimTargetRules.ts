/**
 * Which board minions an armed AIM may land on, for the rules that belong to ONE of the two aim kinds only.
 *
 * The hero power and an Equipment share one aim gesture in `Recruit.tsx`, so a rule written for one can leak into the
 * other. That is what happened here (player report 2026-11-29: "I cannot cast Bloodpot on my gilded dragon"): Swap's
 * "never a Gilded minion" check ran for every aim, so with the Swap hero an Equipment could not target a Gilded minion.
 *
 * R-TARGET-EQUIP-GOLDEN-01: a hero power's Gilded restriction applies to that hero power's aim and to nothing else.
 */
export function heroAimRefusesGolden(equipArmed: boolean, heroPowerRefusesGolden: boolean, targetIsGolden: boolean): boolean {
  return !equipArmed && heroPowerRefusesGolden && targetIsGolden;
}
