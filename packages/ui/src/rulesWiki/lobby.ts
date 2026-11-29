import type { WikiEntry } from './types';

// Checked against packages/sim/src/lobby/runLobby.ts (pairRunLobby, ghostFor), rank.ts and lobbyStrength.ts
// on 2026-09-28.
export const ENTRIES: readonly WikiEntry[] = [
  {
    id: 'who-do-i-fight',
    topic: 'lobby',
    q: 'Who am I fighting? Are they real people?',
    a: "The other 7 seats are **recorded runs from real players** (or bots), so nobody has to be online at the same time as you. Each round you're matched with another player who's still alive, usually one you haven't fought in a while, so rematches are rare. If there's an odd number of players left, someone fights a **ghost**: the board of the last player knocked out (never someone you just fought or just knocked out yourself).",
    aliases: ['opponent', 'matchmaking', 'pairing', 'ghost', 'bot', 'real players', 'online'],
    seeAlso: ['goal-of-the-game', 'placement-and-rating'],
    covers: [{ rule: 'R-LOBBY-01', fp: '3ca6048e' }],
  },
  {
    id: 'placement-and-rating',
    topic: 'lobby',
    q: 'How does my Rating go up or down?',
    a: "It's all about where you **place**, and what each place is worth depends on the **medal you started the game in**: the higher the medal, the less a win pays and the more a loss costs. From 1st to 8th: **Bronze** +100, +70, +40, +15, -9, -24, -42, -60. **Silver** +90, +63, +36, +14, -11, -28, -49, -70. **Gold** +80, +56, +32, +12, -12, -32, -56, -80. **Platinum** +70, +49, +28, +11, -14, -36, -63, -90. **Diamond** +60, +42, +24, +9, -15, -40, -70, -100. **Ascendant** +50, +35, +20, +8, -17, -44, -77, -110. Every division is **250 MMR** and every medal is **1000 MMR**. There are no promotion or demotion games: cross a line and you move up or down a division **straight away**.",
    aliases: ['rank', 'ladder', 'mmr', 'points', 'promotion', 'demotion', 'medal', 'rating table', 'how much mmr'],
    seeAlso: ['goal-of-the-game', 'rank-medals', 'promotion-game', 'demotion-game'],
    covers: [{ rule: 'R-RANK-MMR-01', fp: '3d8289e3' }],
  },
];
