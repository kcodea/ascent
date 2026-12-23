# Mort counts every 2 Morts that died this game (2026-12-22)

Owner: "mort's increases are permanent, not per fight", then "it's every 2 mort deaths across any fights or shop phase
(funeral or ems etc)". Rule R-S6-MORT-01.

- The count is a run-wide `cardBuffs` key (`s6_u_mort:died`) fed by the same `cardDeathScaler` marker Grim uses, so it
  goes home after a fight and works for both sides. `deathTallySummon` (core) is the one read for the effect and the text.
- The dying Mort counts itself in both phases (builder's reading).
- Three Shop deaths never reached the "died this game" count: Funeral on Loan's borrowed minion, a body killed by
  board-wide damage, and a devoured body. They do now, so Grim, Spear Warden and Salandaman count them too.
