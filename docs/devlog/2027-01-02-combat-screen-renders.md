# A fight re-renders the whole screen about once a beat

- A 7v7 (57 beats) re-rendered `Recruit` 238 times. Now 86. Rule: R-PERF-COMBAT-RENDERS-01.
- Where they came from: the beat's layout effect set the lunge mark and an empty bolt list every beat (a forced second render), and
  every damage number and shake re-rendered the screen when it came and when it went.
- The numbers and the shake moved to `combatFxStore.ts`. The lunge mark is worked out during render and corrected by the effect only
  when a body of the swing was not on screen.
- The trap: that forced second render was also what made React run the beat's passive effects (sounds, numbers, pulses) before the
  paint. Without it, on a render over about 5 ms, they ran after it. `fx.beat()` keeps it, through a component that draws nothing.
- Still two renders: a lunging minion that dies or arrives on that beat. Effects check for the `dying` class and measure the body, so
  they must find it as before.
- The shake is a `data-shake` attribute, not a class: React rewrites `.app`'s whole class when a phase class moves.
- Checked by playing 29 seeded fights (some also at 2.5x, in StrictMode, with seeks and a Skip) before and after and comparing every unit's class and inline style, every number and the shake
  at each 16 ms step. The only differences: a finished entrance class leaves at the end of its animation instead of at the next
  render (up to about a second sooner), and a fallen body's closed, invisible slot can stay one step longer.
