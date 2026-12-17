# Fel Spikes throws a skewer, and Echohorn's trigger reads once

The owner picked S1 from five concepts ("i like skewer, branch off and build that too"). It is only for the Fel Spikes
minion (`fx/defs/fel-skewer.json`). Backdraft, Gasket and the runes have their own work; the runes stay on `fel-spike` here.

How it works:

- `fx/skewerDraw.ts` is the whole picture as arithmetic on the effect's own clock. `primitives/skewer.ts` draws it: the shaft
  on the normal FX canvas, the tip on the canvas under the cards that the ground slam already uses. The card hides the
  middle, so the tip really comes out behind it.
- `primitives/knock.ts` moves the card: the struck one is shoved along the shot and held, the thrower kicks once per volley.
- Each half is one mesh. All shots on a canvas share one shader, and the vertex buffers are pooled and built at load.
- A volley at more than two targets throws crystals at 72% size.

Timing, which is easy to get wrong:

- The hit is at 230 ms (it was 270). The beat clock reads it from the target-anchored `knock` layer, so the holds and the
  landing sound follow it. The 80 ms read buffer is off for this def: its number lands with the hit.
- The crystal plays at the combat speed, since the wait for its number is divided by it.
- A sprayer that died on its own swing launches after its 340 ms pull home, but the damage did not wait for that, so the
  numbers came before the spikes had left. It waits now. This covers every `launchOnDeath` Echo.
- A PARKED swing (Echohorn) is advanced by the engine, so the beat clock's volley hold never ran: numbers first, volley
  327 ms later, two shakes. The old spike did the same. The park now launches the volley itself and waits for it
  (`parkedVolleys`, R-ECHO-LAUNCH-02).
- A Gilded spray's second wave waits for its real contact time, or each beat's commit time adds up.

The LAST trigger also threw a second volley ("the second double fires quickly"). `ralliedVolleys` bounded each rally at the
next rally to the same minion, and the last one ran to the end of the fight, so it launched the volley Fel Spikes throws when
it dies later. `rallyBurstEnd` stops at that minion's death or the next attack. Main had this too.

Later triggers of one swing (Sylus, Gilded) are their own `rally` beats. They threw the volley 120 ms after the signal, against
360 ms for the first trigger, so the signal's later rings came out on top of the crystals ("the second double fires quickly").
`rallyLaunchDelayMs` gives every trigger the same 360 ms. The attacker also wore the gold cast flash on every trigger but the
first; `midSwingRally` drops it, since it pulses once per swing.

The trigger read twice: the stock purple skull showed as the swing began, then Echohorn's own effect drew three rings, the
last one on top of the launch. A rallier with its own effect no longer shows the skull, and that effect has one ring.
