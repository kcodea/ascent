/**
 * What the Equipment test layouts ask of the board. `on`: the Pick up layout draws the Equipment itself at the pointer, so Recruit
 * draws no aim line and no card opens its reveal. `quiet`: aiming from one minion to its neighbour (EquipWorn.tsx), where a
 * reveal would cover the very row you aim at; the aim line stays.
 */
export const equipCarry = { on: false, quiet: false };
