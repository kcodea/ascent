# Selection lines for the last three heroes

Owner, 2026-12-29: "what heroes dont have selection voicelines? please make them". Three of the 53 playable heroes had none.
The owner picked each from three voices with two lines each:

| Hero | Voice (ElevenLabs stock) | Line |
| --- | --- | --- |
| The Storyteller (`tobin`) | Bill | "Gather round! Have I got a story for you." |
| The Shard Weaver (`nexus`) | Lily | "Piece by piece, we become one." |
| Priestess | Alice | "What I hold, I give to you." |

- Made with `eleven_v3`, unlike the older lines (`eleven_multilingual_v2`): the bracketed words in `vo-lines.json` direct the voice and are not spoken.
- Stock voices, because the key in use can speak but not search the voice library.
- Levelled once with the hero-select chain (`HERO_SELECT_LUFS`). These are the exact files the owner heard.
- `heroSelectLines.test.ts` now fails when a playable hero has no line. The game itself stays silent without an error, which is
  how these three were missed (R-HERO-LINE-01).
