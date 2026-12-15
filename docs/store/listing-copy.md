# Listing copy (draft)

Player-level voice: what you see and do, never how it is built. Every claim below is true of the game today. Edit
freely; the character limits are the stores'.

## Name

- **ASCENT** (6 of 30 characters).
- The App Store record was created 2026-12-15 as **ASCENT: Auto Battler** (20). Use the same name on Google Play.

## Apple

**Subtitle** (30 max)

> Build a warband. Outlast seven (30)

Alternates: `Eight players. One warband.` (27) · `The auto-battler that waits.` (28)

**Promotional text** (170 max, can change without review)

> Recruit, combine and climb. Eight players enter each lobby and fights resolve themselves, so every game runs at your pace. No ads. Nothing to buy. (146)

**Keywords** (100 max, comma separated, no spaces, do not repeat the name)

> auto battler,autobattler,strategy,card,tavern,warband,tactics,roguelike,pvp,deckbuilder,minions (95)

**Description** (4,000 max)

> ASCENT is a fantasy auto-battler for eight players.
>
> Each round you visit the shop, recruit minions and arrange a warband of up to seven. Then the fight plays out on its own, and the damage you deal knocks your opponent closer to elimination. Last warband standing wins the lobby. Your placement moves your Rating up or down the ladder.
>
> PLAYS AT YOUR PACE
> The other seven seats are warbands real players built in their own games. Nobody has to be online with you, so there is no waiting on a slow opponent and no penalty for putting the phone down mid-game. Pick it back up on any device.
>
> BUILD SOMETHING BROKEN
> • Tribes that reward going all in: Dragons, Kobolds, Dwarves, Undead and more
> • Three of a kind fuse into a golden minion
> • Runes that bend the rules of a whole game
> • Quests that pay off if you can change your plan to finish them
> • Heroes with their own powers, each asking for a different warband
>
> PLAY WITH FRIENDS
> • Versus: live one-on-one and group games with a room code
> • Duos: share a lobby with a teammate
> • Watch friends' live games and replays of your own
>
> FAIR
> • Free to play
> • No ads
> • No purchases. No advantage can be bought with real money
> • The same game, account and ladder on phone and PC
>
> You can play as a guest straight away. Sign in with an email address if you want your progress on more than one device.
>
> Questions or problems: support@projectascent.app

**Categories:** Primary Games > Strategy. Secondary Games > Card.

**What's New** (first version)

> The first release of ASCENT on iPhone.

**Notes for the App Review team**

> ASCENT needs no account to review: on first launch it creates a guest profile and opens the main menu. Tap START to play.
>
> The app downloads its game content (about 270 MB) on first launch, after showing the size and asking. Later content updates arrive the same way. The content is the web build of the same game we ship on Windows; it adds no new features or purposes beyond the reviewed app, and nothing can be purchased.
>
> User-generated content: player names, lobby chat during live games, direct messages between friends, and published guides. Safeguards: an automatic name filter; "Report player" and "Block player" on every player card; message reports; moderator tools to mute or suspend accounts; a terms notice players must accept (Settings > Account links both documents).
>
> Account deletion: Settings > Account > Delete account (works for guest accounts too).
>
> Contact: support@projectascent.app

## Google Play

**Short description** (80 max)

> Eight-player fantasy auto-battler. Build a warband and outlast the lobby. (73)

**Full description** (4,000 max): use the Apple description above unchanged.

**Category:** Game > Strategy. **Tags:** Auto battler, Strategy, Card.

**Contact details:** support@projectascent.app · https://projectascent.app

## Checks to make before pasting

- "Seven" in the subtitle and "up to seven" in the description are the warband size and the number of opponents;
  confirm against `docs/GAME-RULES.md` if either changes.
- The tribe list names tribes in the Cascades set (`packages/content/src/sets.ts`). The playable tribes change with the live set, so re-check at submission time.
- "Watch friends' live games" and "Duos" must be reachable in the phone layout. If either is hidden on phones at
  launch, delete its line.
- "The same game, account and ladder on phone and PC" depends on signing in with the same email on both.
- Apple rejects descriptions that mention other platforms by brand. "PC" is normally fine; "Windows" and "Android"
  are not, in the Apple copy.
