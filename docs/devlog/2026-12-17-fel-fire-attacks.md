# Fel fire: Backdraft burns its target open, Gasket roars

Owner pick (2026-12-16, from four concept pieces): *"can we use burnthrough for the backdraft minion, and backdraft for
gasket's attack?"*, in fel green.

**What plays now.** Backdraft throws one ember per enemy it hits. The card catches, burns open like paper, and the fire
behind it bursts out as the number shows. Gasket's Rally draws air and embers out of every minion it is about to hit, goes
quiet for a blink, then sends one roar out to all of them, landing as the damage shows. Each Gilded pass has its own roar.

**How.** `packages/ui/src/felFire/`: `fireMesh.ts` (one instanced mesh and one shader per layer), `felFireDraw.ts` (both
pictures as pure functions of time), `felFireFx.ts` (when they play, the pool, cleanup). A binding row asks for one with
`scene`. The old def ids stay on the same rows, so removing `scene` brings the old look back.

**Worth knowing.**
- Gasket's first pass is timed from the Rally pulse (`onRallyPulse` is now told how long the hold is), because the beat
  clock stands still while the lunge drives it. Later passes are timed from the beat clock itself.
- The roar runs on the canvas BEHIND the minions. That is what keeps a spared Demon clean, and the numbers readable.
- A scene's hit is its brightest frame, so `runeSpikeLead` adds no read buffer for it. Backdraft's hit lands about 90 ms
  later than its fel spike did.

Rule: R-FELFIRE-FX-01.
