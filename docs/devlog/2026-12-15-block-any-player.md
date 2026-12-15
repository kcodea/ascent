# Block any player (R-PLAYER-BLOCK-01)

**Owner ask (2026-12-15):** "build the block a stranger feature". Apple expects a way to block abusive users, and
blocking was only reachable from the friends list or a friend request.

## What was already true

`friends_block` never needed a friendship: it takes any account, ends a friendship or request, cancels invites, and
`friends__blocked` is checked by friend requests, every invite kind and direct messages. So there is **no database
change** here. The gap was the way in, and lobby chat.

## What shipped

- `packages/ui/src/block/`: one small window (`BlockPlayerHost`, mounted once in Game.tsx) that says what a block does
  and asks once. A guest is told to sign in. A player already blocked gets Unblock.
- Entry points: another player's Career page, a party card, a Versus room seat, a lobby opponent's pinned card, and
  the "report sent" screen. The friend menu keeps its own Block.
- Lobby chat: `lobbyChatStore.blocked`, fed from the friends list, hides a blocked sender's messages, bubbles, typing
  and unread counts in every game. It is separate from Mute, so "Unmute" never unblocks.
- `BlockPlayerHost` reads the friends list once per signed-in session, so an old block applies before any friends
  screen is opened.

## Judgement calls (not owner rulings)

- A blocked player's recorded warbands can still be drawn as opponents. A warband is not a conversation, and a block
  that removed them would thin out matchmaking.
- Their name still shows on leaderboards, history and Live Games.
- Signed-in players only, like every other friends action and like reports.

## Not covered

Live Games rows, in-match Versus cards and spectator plates have no Block (the same surfaces that have no Report).
Direct chat hiding is client-side: the messages still arrive, the blocker's screen does not show them.
