# A resume never repeats what the run start gave

- Player report, relayed by Kevin: "storyteller initial quest selection screen pops up on every game resume for that match". It was not mobile only: any
  full close and Continue did it, and phones close background apps more often.
- `deserialize` lays the save over a fresh run of the same hero, and JSON drops a cleared field, so a used-up run-start offer came back from the fresh
  run. Same class as Disco Dan, Brackus and Mimic before. `questOffer` and `epicForgeWave` now come from the save.
- It was more than an annoyance: a second pick swapped the adventure and kept the count, so progress on a long goal could finish a short one at once.
- Guardian had it too, unreported: each Continue after turn 8 booked another Epic Runeforge.
- `resumeRunStart.test.ts` clears every field that only some heroes start with and fails if a resume restores it, so a new hero cannot repeat this.
- A game saved while the repeated choice was on screen still shows it one last time.
