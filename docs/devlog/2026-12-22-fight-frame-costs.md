# Where a heavy fight's frames go (2026-12-22)

Owner: "near perfect 60 frames per second at all times, no matter how many effects are running at the same time."

Method: prod bench build, headless Chrome at 874x402 @3x with an iPhone user agent, 4x CPU slowdown, desktop GPU. A staged
late 7v7 (361 events, 22 s recorded), one seeded result for every run. **A desktop GPU says nothing about an iPhone's.**

| Build | fps | Main thread ms per frame | Frames over 18 ms |
|---|---|---|---|
| before (2 runs) | 140 / 149 | 6.2 / 5.8 | 5% / 5% |
| after (2 runs) | 161 / 161 | 5.4 / 5.3 | 4% / 4% |
| after, effects at 1x resolution | 154 | 5.6 | 5% |
| after, no blend modes or backdrop filters | 153 | 5.6 | 5% |
| after, effects off | 249 | 2.8 | 2% |

- **Fixed:** `.rgp-endhp svg + *` (match history) put "anything next to anything" in Blink's sibling invalidation set, so
  mounting a fight restyled ~850 elements in one 80 ms frame. `featureSubjects.test.ts` now rejects the shape.
- **Fixed:** each `trackUnits` / follow play looked up and measured its cards every frame (about 1.1 s of a 22 s fight).
  `fx/unitFrameReads.ts` shares one reading per card per frame.
- **Not fixed:** single frames of 150 ms or more survive in every variant, effects off included. The trace shows script
  (React commits and the beat's cue work) plus style in the same task. This is the next thing to split up.
- Asking for 32 stacked effects gave at most 8 live plays (the phone caps) and about 1% of frames over 18 ms.
- An unchanged build scored 71 to 149 fps across the day, so only interleaved runs count.
