# Gallows throws his axe when something else sets his Rally off

Owner report, with Rallying: "this didnt trigger gallows animation - i thought we fixed this". Rule: `R-GALLOWS-AXE-01`.

The Axe Throw only listened for his own swing. A Rally set off without one (`fireFreeRally`: Rallying, Backbeat, Blood Frenzy, Pack
Tactics, an Echo) logs an `sc` line "Rally" from him and then the damage, and that damage showed the stock burst.

- `freeAxes` reads that shape from the log. The line has a beat of its own, so the throw plays through the end of its wait, and the
  wait is never shorter than the flight (550 ms at 1x). The engine is untouched.
- With no swing to ride, the throw runs on `freeClock`. An axe already in the air keeps its landing time if the beat clock is re-armed.
