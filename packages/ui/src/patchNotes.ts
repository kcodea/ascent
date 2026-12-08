/**
 * PATCH NOTES: the player-facing, gameplay-only changelog shown on the Patch Notes page (PatchNotesPage.tsx).
 *
 * ADD A NOTE AS ITS OWN FILE (2026-12-05). Every new change is one small file in `./patch-notes/`, named
 * `YYYY-MM-DD-short-slug.ts` (see `./patch-notes/README.md`):
 *
 *     import { patchNote } from '../patchNoteFile';
 *     export default patchNote({ date: '2026-12-06', category: 'Balance', text: 'One plain sentence.', details: ['...'] });
 *
 * The files are collected here and merged into the archive below by date, so two PRs on the same day never edit the
 * same lines (the old one-list file made every same-day pair of PRs conflict, and each conflict cost a rebuild and
 * another CI run). DO NOT add to `ARCHIVE` any more: it is the history through 2026-12-04, kept as it was.
 *
 * The viewer renders these verbatim, so the text IS what the player reads: plain English, spoiler-light (say
 * "reworked", not the internal id). No em dashes, never "Oath" or "climb".
 *
 * NO DUPLICATES: at most ONE block per date + label after the merge, and every change `text` once in the whole list.
 * `patchNotes.test.ts` fails on a repeat. A file note joins that date's unlabeled block (opening one if needed).
 *
 * MAINTENANCE CONTRACT (owner 2026-08-24): whenever a GAMEPLAY change ships (a new/changed hero, card or rune, or an
 * in-game UI/information change) add a note file in the same PR, tagged `Balance` or `Systems` (see `PatchCategory`).
 * Non-gameplay work (build, tests, docs, refactors, dev tools) does NOT belong here.
 *
 * TWO READING LEVELS (owner ask 2026-08-24): each change has a one-line `text` (the SUMMARY, shown by default) and may
 * carry `details: string[]`, revealed by the **Detailed** toggle. Write the details whenever the change has real
 * substance (exact numbers, several sub-parts, a list of cards or heroes touched).
 */
import type { PatchNoteFile } from './patchNoteFile';

/** THE TWO BUCKETS (owner ask 2026-09-21, replacing the seven per-kind tags):
 *  - `Balance` — anything that reflects a card, spell, hero or rune change or addition, AND every ranked-ladder
 *    change (medal ranks, seasons, the rank screen and its effects, leaderboard crests, rating / placement
 *    points, promotion or demotion rules).
 *  - `Systems` — mostly everything else a player can see: screens, menus, effects, sounds, tooltips, pills,
 *    trackers, replays, practice, fixes. Never engine/build/tooling (that is not a patch note at all). */
export type PatchCategory = 'Balance' | 'Systems';

/** Fixed display order of the categories. The viewer shows ONE TAB PER CATEGORY (owner ask 2026-09-23): the
 *  `Balance` bucket reads as the "Game" tab, `Systems` as the "Systems" tab, in this order. */
export const PATCH_CATEGORY_ORDER: PatchCategory[] = ['Balance', 'Systems'];

export interface PatchChange {
  category: PatchCategory;
  /** Plain-English, player-facing. One change per entry. The SUMMARY line, shown in both reading modes. */
  text: string;
  /** Optional granular breakdown, revealed by the title-screen "Detailed" toggle. Player-facing + spoiler-light,
   *  one specific per bullet (exact numbers, the individual cards/heroes touched, the sub-parts of the change). */
  details?: string[];
}

export interface PatchNote {
  /** Absolute ship date, YYYY-MM-DD. Shown as the patch's headline. */
  date: string;
  /** Optional short version/label (e.g. "Hero Batch"). Shown beside the date when present. */
  label?: string;
  changes: PatchChange[];
}

/** THE ARCHIVE through 2026-12-04, newest first. Closed: new notes are files in `./patch-notes/` (see the header). */
const ARCHIVE: PatchNote[] = [
  {
    date: '2026-12-04',
    changes: [
      {
        category: 'Systems',
        text: 'Runes that pay every few turns, like Muckbroker, now light up the turn before they pay. Their tooltip says "Next turn" or "In 2 turns".',
      },
      {
        category: 'Systems',
        text: 'Other spectators now show their portraits while you watch a game together.',
      },
      {
        category: 'Systems',
        text: 'Menus on desktop have a new rail on the right for Mode, Friends, Chat, Alerts and Settings.',
        details: [
          'Each button opens its panel right beside it. Only one panel is open at a time.',
          'Press the button again, press Escape, or click away to close it.',
          'On the home, the side panel shows your mode options. Friends, Chat or Alerts swap it, and it never leaves the screen.',
          'Friends shows your own card, your party, and each friend grouped by what they are doing, like the round of their game.',
          'Search or add a friend right under the tabs. Your party only shows when you are in one. Alone, a small Invite sits on your card.',
          'Direct messages now look like the lobby chat: names in colour, the same chat bar, and your conversations still in tabs.',
          'Chat lists your conversations, newest first. Alerts shows friend requests and invites.',
          'The mode panel has a fresh look: your mode as a card, your rank as a card, and every option on its own plate.',
          'The Settings and Friends buttons at the bottom left are gone on desktop. Phones are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: "In combat, an opponent's Avenge counter now sits closer to its minion, so your minions no longer cover it.",
      },
      {
        category: 'Systems',
        text: 'The Versus lobby list is new. Pick a lobby to see who is in it before you join.',
        details: [
          'Open rooms in the Versus panel now opens a full lobby browser.',
          'Lobbies are grouped: Friends first, then open seats, then games in progress.',
          'The selected lobby shows each player with their record, title, rank and the Host badge.',
          'You also see the mode, the modifier and how many are watching.',
          'Join takes the open seat. In Duos it names the team you join.',
          'Games in progress offer Watch instead.',
        ],
      },
      {
        category: 'Systems',
        text: 'Minion skins now have a rare holographic version, found in packs.',
        details: [
          'When a pack gives you a minion skin you already own, it has a 1 in 100 chance to be that skin\x27s holographic version instead of Aether.',
          'Each skin\x27s holographic version can be found once. After that the skin is an ordinary duplicate again.',
          'A found version adds a Holographic switch to that skin in the Collection.',
          'For now only you see your holographic skins.',
        ],
      },
      {
        category: 'Systems',
        text: 'The hero power tooltip now shows over your Equipment.',
      },
      {
        category: 'Systems',
        text: 'Scales and Flagship now buff only the Dragons and Dwarves on your board, not the ones in your hand.',
      },
      {
        category: 'Systems',
        text: 'Swap now keeps Shop buffs. A minion it brings in keeps the buffs it showed in the Shop, like Demon Horse.',
        details: ['A minion Swap sends to the Shop now gets Shop buffs cast while it waits there, like Staff of Guel.'],
      },
      {
        category: 'Systems',
        text: 'In a game, Enter now only opens chat. It no longer presses the last button you clicked.',
      },
      {
        category: 'Systems',
        text: 'Rune tooltips match hero power tooltips. Counters now sit in a strip at the bottom.',
      },
      {
        category: 'Systems',
        text: 'After opening a pack, the shop comes back behind your cards, so you can pick up your next pack from the counter straight away.',
        details: [
          'Once the last card is revealed, the dark backdrop fades and your counter rises with the packs you own.',
          'Duplicate Aether now flies straight into your wallet.',
          'After a moment your new cards fly into a deck in the corner of the shop with a burst of light, and the shelf drops back into place.',
          'Click the deck to see every reward from this visit, each pack on its own coloured band, and equip anything right from there.',
          'The Close button is gone from pack openings (Esc still skips to the end).',
          'Pick up any pack on the counter to send the cards off straight away.',
        ],
      },
      {
        category: 'Systems',
        text: "While spectating, the player's hand no longer shows over Settings or the menu.",
      },
      {
        category: 'Systems',
        text: 'Switching games while spectating is smoother.',
        details: [
          'A panel with the new player sweeps across the game, then slides away to show their board.',
          'The Live Games rail stays in view and marks the new game right away.',
          'Hovering a game on the rail no longer opens a preview card. Click it to watch.',
          'On the Live Games page, click anywhere on a game in All games to watch it. The Watch word is gone.',
        ],
      },
      {
        category: 'Systems',
        text: 'When the game you watch ends, you go back to Live Games.',
        details: [
          'With Auto on, you go straight to another live game instead.',
          'If no other game is on, you land on Live Games.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating is cleaner. Live Games, the rail and pop-ups show just the numbers.',
        details: [
          'Each game shows its round, Shop or Fight, Health, Armor, tier and watchers, with a tag for big moments.',
          'The long lines about places and fights are gone. A Final 2 shows its place as a number.',
          'The game you watch looks exactly as it does in play, just a little smaller, in the top-right corner.',
          "The Live Games rail sits on the left, away from the lobby rail. Each game shows its hero's art.",
          'A bar along the bottom shows who you watch and their game so far.',
          'Every fight is a tile: green for a win with the damage dealt, red for a loss with the damage taken. The round being played glows.',
          'Under the fights: wins, losses, ties and any streak.',
          'Live stats: APM, Gold spent, Refreshes, minions bought and sold, damage dealt and taken, Triples and their latest Tier.',
          'The rail and the bar glide in and out together. Tab opens and closes them.',
          'The shadow behind the hero sits in the right spot.',
        ],
      },
      {
        category: 'Systems',
        text: 'Auto-director: pick what Auto-follow watches.',
        details: [
          'Settings > Social > Auto-director: games in a fight or in the shop, Final 2s, highest rank, most watched, most action, most Gold spent, strongest board, or close games.',
          'An Auto switch on the rail turns it on and off.',
        ],
      },
      {
        category: 'Systems',
        text: 'More spectator pop-ups, all off to start.',
        details: [
          'New: rune picks, Ancient picks, Tier 6 and 7, win streaks, and a friend starting a game.',
          'Every pop-up now starts off. Turn on the ones you want in Settings > Social.',
        ],
      },
      { category: 'Systems', text: "The Themed Packs tab in the Pack Shop is open: Scribble, Plushie, 8 Bit, Voxel, Low Poly, Sketchbook, Encore, Crayon, Sports, Stained Glass and Sci-Fi packs are all on sale. Each pack's last card is always from its style." },
    ],
  },
  {
    date: '2026-12-03',
    changes: [
      {
        category: 'Systems',
        text: 'Card packs now cost twice as much, and Common and Rare duplicates give back less Aether.',
        details: [
          'Rarity packs: Common 200, Rare 350, Epic 600, Legendary 1000, Ancient 1700.',
          'Category and themed packs: 400. Card Plate packs 700, Attack Animation packs 1600.',
          'A duplicate Common now gives 10 Aether and a duplicate Rare 20. Epic, Legendary and Ancient duplicates are unchanged.',
          'Packs you already bought keep what you paid for them.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Shop now refreshes every 3 hours instead of every 6, with a new free Rare pack and new deals each time.',
        details: [
          'New shop windows start at 12am, 3am, 6am, 9am, 12pm, 3pm, 6pm and 9pm Eastern.',
          'Each window has its own free Rare pack, so you can claim up to 8 a day.',
        ],
      },
      { category: 'Systems', text: "On a Duos game's page in Recent Games, picking any player now shows both boards of their team. The game's stats now sit above the boards, like a Ranked game's page." },
      { category: 'Systems', text: "When something destroys one of your minions in the Shop, you now see it happen. The minion flinches, flashes and breaks away, the same way it does in a fight, with its death sound, instead of just disappearing. Anything it summons or buffs waits a moment so you see the death first." },
      { category: 'Systems', text: 'The Ranked Duos leaderboard now lists real players only, and shows each player by their chosen portrait, the same as Solo.' },
      {
        category: 'Balance',
        text: 'Griff is now Engraved. When a friendly Beast dies in combat, it summons itself from your hand, once per combat.',
        details: [
          'On the board, Griff keeps the stats it gains in combat.',
          'The Griff it summons from your hand is Engraved too. The stats that copy gains go back to the Griff in your hand after the fight.',
          "With Griff's Nest, its text now reads Twice per combat.",
        ],
      },
      {
        category: 'Balance',
        text: "New hero: Rossler, with 16 Armor. On turn 4 his power, The Light, offers two of three faces. He keeps the one he picks for the game.",
        details: [
          'Handsome: Avenge (3): fully heal your damaged minions. Twice per combat.',
          'Intelligent: End of Turn: get a copy of the last Shop spell you cast this turn.',
          'Charming: Start of Combat: give 2 friendly minions Ward.',
          'The power shows his face art once you pick.',
        ],
      },
      { category: 'Systems', text: 'Fixed: Tower Shield and Clue now get every Shop spell buff. Spell power, "next Shop spell" bonuses and extra casts all apply. Casting one also counts as casting a Shop spell, and its text shows the boosted value.' },
      { category: 'Systems', text: "Buying back a minion you swapped into the Shop now counts as a normal buy. It triggers every buy effect, like Transcription's free copy, and gets your discounts from runes, Ancients and other rules. It does not get discounts that were already on other Shop cards. A minion you get with a Swap still does not count as bought." },
      { category: 'Systems', text: 'Invite friends to watch your game with one button on the Friends list or in your chat. Watching a game? Invite them to watch it with you.' },
      {
        category: 'Systems',
        text: "Recent Games now shows everyone's Ranked Duos games. Use Mine to see only yours.",
        details: [
          'The Duos tab now looks like the Ranked tab, with the same summary bar at the top.',
          'Top 2 counts a finish in the top half of the table. The chart shows recent placements, 1st to 4th.',
          'You can filter Duos games by hero.',
        ],
      },
      {
        category: 'Systems',
        text: 'Messages from friends now pop up in game as a speech bubble at the top of the screen. Press it to reply.',
        details: [
          'New settings in Social: Show direct messages in game, and Do not disturb.',
          "Mute in a friend's chat stops their pop-ups. Their messages still arrive.",
        ],
      },
      {
        category: 'Balance',
        text: 'Bellringer Voss, Frontdrake, Money Maker and Stonehorn Archivist now arm first, then fire. They fire only while armed.',
        details: [
          'They are not armed on the turn you play them. They arm at the End of Turn before they fire.',
          'While armed, their End of Turn fires. Then they disarm.',
          'Frontdrake still fires every 3 turns. It arms on the turn before.',
          'If their End of Turn fires in combat while they are armed, it works and they stay armed. If not, nothing happens.',
          'A diamond under them shows it. Gold and pulsing means armed, in the Shop and in combat.',
        ],
      },
      {
        category: 'Systems',
        text: 'Avenge counters are now tally marks that fill up as minions die, then clear after they trigger.',
        details: [
          'Hero powers show their counters just above the power: turn pips, Avenge tallies, Pummel progress and uses left.',
          "Counters from your Ancient sit after the power's own, in the Ancient's colour.",
          "The power's cost sits on the power. Its name is in the tooltip.",
          'An Ancient picked for your hero shows its name in the tooltip title.',
        ],
      },
      {
        category: 'Systems',
        text: 'Turn countdowns are now pips that fill. You can see the whole wait and how much is left at a glance.',
        details: [
          'One pip per turn of the wait. One more lights each turn.',
          'On the turn it fires, every pip is lit and glows.',
          'Hero powers use them, like Second Hand, the Runeforges, the Dice lock and commissions.',
          'Runes and quests that count turns use them too.',
          'Minions that count turns, like Bellringer Voss, show them in the Shop and in combat.',
          'A wait longer than 6 turns shows its last 6 pips and the turns left.',
          'A minion whose countdown fires this turn glows softly under its card.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hero power tooltips are cleaner. The bottom strip says what kind of power it is and what it is doing now.',
        details: [
          'Passive, Once per turn or Once per game sits on the left.',
          'The live state sits on the right: the turn pips, Used, or the price.',
          'The separate status pill and the extra Passive tag are gone.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectators can chat while they watch. Players choose whether to read it.',
        details: [
          "New setting: Let spectators message me during games. It is off, so your game stays quiet unless you turn it on.",
          'Spectators see whether the player is reading their chat.',
          'Links are not allowed in chat. Report a message to send it to the moderators. It also mutes that person for you.',
        ],
      },
      {
        category: 'Systems',
        text: 'New Spectating settings in Social. Choose which moments from other games pop up while you watch.',
        details: [
          'Pop-ups for a final two, a knockout, a triple or a big fight, each with a Watch button. Turn any of them off.',
          'Jump to Final 2s takes you to a game the moment it reaches its final two.',
          'When the game you watch ends, Watch next offers the hottest game. With Auto-follow on it takes you there.',
        ],
      },
      {
        category: 'Systems',
        text: 'Watching a game now has a Live Games rail beside it. Switch games without leaving.',
        details: [
          'The rail lists every live game with its round, Health, place and what just happened. Hover one for a preview.',
          'Q and E go to the previous and next game. Keys 1 to 9 jump straight to one. Tab hides the rail.',
          'Under the game you see knockouts, triples and final twos in other games as they happen, with a Watch button.',
          'Turn on Jump to Final 2s or Auto-follow the hottest game to let the director pick for you.',
        ],
      },
      {
        category: 'Systems',
        text: 'Live Games is new. The hottest game leads on a big banner, with the moments happening right now below it.',
        details: [
          'The featured game is the one closest to the end: a final two first, then the fewest players left, the highest round and the highest rank.',
          'Hot right now shows knockouts, triples, the most watched game and big fights as they happen.',
          'Auto-Director watches the featured game and keeps following the hottest one.',
          'Every live game is listed below in a compact grid with a Watch button.',
        ],
      },
      { category: 'Systems', text: 'Fixed: you can rearrange minions in your hand again. Drag one sideways and let go in the hand, just like a spell.' },
      {
        category: 'Balance',
        text: 'Rune of the Returning Pack: now 5 Beasts (was 6), and it pays every 5 Beasts in a fight. It shows its count.',
        details: [
          'New text: Whenever you summon 5 Beasts in combat, get a random Beast.',
          'It can pay several times in one fight: at 5, 10, 15 Beasts and so on.',
          'Its badge and text show the count toward the next Beast. It ticks on each Beast summon and starts at 0 each fight.',
        ],
      },
      { category: 'Systems', text: 'Rune of Grave Refreshment now shows its count of Echoes toward the next free refresh. It ticks live in a fight.' },
      { category: 'Systems', text: 'Hovering a player on the lobby rail now shows their card almost at once. Dragging a card past the rail still opens nothing.' },
      { category: 'Systems', text: "Spectating: when the player you watch loses a fight, their Health drops the moment the blow lands. It no longer lags a few seconds behind." },
      { category: 'Systems', text: "A finished game's page now shows the player's Final Health, and their Armor if they had any." },
      { category: 'Balance', text: 'Broodpit: Avenge (5), was 4.' },
      { category: 'Systems', text: 'Crucible now summons exact copies of the minions it destroyed. They keep their buffs, Rubies, Echoes and counters. A Gem Carver comes back with its Rubies.' },
      { category: 'Balance', text: 'Roomworks moves to Tier 6 and is now a 6/8 (was Tier 4, 4/3).' },
      { category: 'Systems', text: 'The end screen now shows the counters under your final minions, like Avenge counts. Before, they were hidden there.' },
      { category: 'Systems', text: 'Finished games reach your Career, Recent Games and XP sooner. The game no longer waits on numbers it does not need.' },
      { category: 'Systems', text: "Career pages show each player's equipped title beside their name, and the stats across the top are larger." },
      { category: 'Balance', text: 'Aether Cup prizes are much bigger: top 1% wins 15,000 Aether, top 10% 7,500, top 25% 4,000, top 50% 2,500, and everyone who plays 500.' },
      { category: 'Systems', text: 'New setting: Tier medallions. Choose how cards show their tier: Numbered shield (the default), Metal Numbers, Orb, Plate or Pip shield.' },
      {
        category: 'Systems',
        text: 'Card pack odds are retuned. Epic and Legendary Packs now have their own odds for the last card.',
        details: [
          'Every card in every pack: Common 55%, Rare 35%, Epic 7.5%, Legendary 2%, Ancient 0.5%.',
          'Epic Pack, last card: Epic 85%, Legendary 12%, Ancient 3%.',
          'Legendary Pack, last card: Legendary 93%, Ancient 7%.',
          'Rare Pack, last card: Rare 77.8%, Epic 16.7%, Legendary 4.4%, Ancient 1.1%.',
          'Each Rarity Pack tag shows these exact odds.',
        ],
      },
    ],
  },
  {
    date: '2026-12-02',
    changes: [
      {
        category: 'Balance',
        text: 'Fixed: Chronos now repeats every End of Turn effect.',
        details: [
          'Four End of Turn effects ignored Chronos. Now they repeat like the rest.',
          'Re-Pete\'s Second Hand: 2 copies with Chronos.',
          'Aevor\'s Tempest: both ends get the buff twice with Chronos.',
          'Rune of the Coffers: +2 max Gold with Chronos.',
          'Rune of Shopkeep: the upgrade cost drops by 6 with Chronos.',
          'Gilded Chronos makes it 3 times. Two Chronos still make it 2.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: Re-Pete\'s Second Hand countdown now matches when it fires with the Ancient of Time.',
        details: [
          'The badge counted every 3rd turn. With the Ancient of Time it fires every 2nd turn, and the badge now shows that.',
          'The badge and the tooltip always agree. "now" means it fires at the end of this turn.',
          'During a fight, the count runs to the next trigger.',
        ],
      },
      { category: 'Systems', text: 'The pack shop no longer sells an Announcer Pack. Announcers can still drop from Rarity Packs.' },
      { category: 'Systems', text: 'Fixed: the Reactive Cursor setting now changes your cursor in the desktop app.' },
      {
        category: 'Systems',
        text: 'A Carnival Coin in your hand now shows its real Gold and buff with an Ancient picked.',
        details: ['With the Ancient of War or Time, the Coin shows its bigger buff. With the Ancient of Fortune, it shows its 2 Gold.'],
      },
      {
        category: 'Systems',
        text: 'Rune tooltips open again when you hover your runes in the Shop. This works when you watch someone play, too.',
        details: [
          'The empty part of your board no longer blocks the mouse over your runes and hero power.',
          'When you watch a game and the player hovers a rune, its tooltip now shows on top of the board.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hovering an opponent on the lobby rail shows their scout card again.',
        details: [
          'The top seats on the rail work in the Shop again. The shop row no longer blocks the mouse there.',
        ],
      },
      {
        category: 'Systems',
        text: 'Styled player titles on the Leaderboard now read clearly in every row, not just the top three.',
      },
      {
        category: 'Systems',
        text: 'Ranked games only face opponents recorded in Ranked games.',
      },
      {
        category: 'Systems',
        text: 'The minion from Funeral on Loan now counts as dying. Huntsman, Avenge and other death effects trigger on it.',
      },
      {
        category: 'Systems',
        text: 'Refreshing the shop now deals the new offers into the Shop one by one, right to left.',
      },
      {
        category: 'Systems',
        text: 'The lit tier pips on the Tavern stone now glow, and sit on their slots at every tier.',
      },
      {
        category: 'Systems',
        text: 'New landing dust: when a minion lands on the board, dust now billows out from under it, swirls over its neighbours and fades away.',
        details: ['The dust stays off the landing card itself, so its art and stats stay readable.', 'A hard hit that throws a card back down kicks up the same dust, more of it for a bigger hit.'],
      },
      {
        category: 'Systems',
        text: 'Tower Shield and Clue now show as Shop Spells, with the Shop spell icon.',
      },
      {
        category: 'Balance',
        text: 'Tradesman with the Ancient of Fortune: the first minion you buy from each Shop now gives you a free Refresh.',
        details: ['It adds to your free Refresh count, at most one per Shop. It replaces "your next Refresh costs 0", which did not show on the count.'],
      },
      {
        category: 'Balance',
        text: 'Conductor now gives adjacent minions +2/+2 and improves all Conductors by +2/+2, down from +3/+3.',
        details: ['Gilded Conductor doubles both: +4/+4 to adjacent minions, and all Conductors improve by +4/+4.'],
      },
      {
        category: 'Systems',
        text: 'Watching a game while the player picks an Ancient now shows the choice right away.',
        details: ['Before, the watch screen could hide the Shop and wait until the player picked.'],
      },
      {
        category: 'Systems',
        text: 'A bounce is not a cast. Bounced Rubies carry their stats only.',
        details: ['A Warding Ruby that bounces no longer gives Ward to the minion it bounces onto. Cards that bounce now show a Bounce keyword that explains this.'],
      },
      {
        category: 'Systems',
        text: 'Players knocked out in the same round now share the better placement.',
        details: ['For example, two players out together with six still in are both 7th, not both 8th. This applies in every mode.'],
      },
      {
        category: 'Balance',
        text: 'Portsmith reworked: Avenge (3): give your Rubies +2/+1. Now a 3/8.',
        details: ['Gilded gives your Rubies +4/+2. It no longer casts a Ruby when a Kobold attacks.'],
      },
      {
        category: 'Systems',
        text: 'Unranked is coming soon. Its tab is on the Play screen, but it is not open yet.',
      },
      {
        category: 'Systems',
        text: 'New: the Aether Cup. A weekly race where every Ranked game earns points, and everyone who plays wins Aether.',
        details: [
          'A 1st place is worth 3 points. 2nd to 4th is worth 1. Duos games count too.',
          'Each week runs from Tuesday 10:00 to Monday 23:59, Eastern time.',
          'Prizes go by how high you finish: top 1%, 10%, 25%, 50%, and everyone else. They pay out on their own when the week ends.',
          'Ties share the higher rank. One game is enough to enter.',
          'See your week on the Ranked tab. The full standings are on the Leaderboard, under Aether Cup.',
        ],
      },
      {
        category: 'Systems',
        text: 'Practice now lives in Learn.',
        details: [
          'Practice and all its settings are under Learn, next to the tutorials.',
          'The modes are now Ranked, Unranked, Versus, Gauntlet and Learn.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new meter under your board shows how full your hand is. It turns yellow, then orange as you near the 10-card limit, and red when your hand is full, and glows brighter as you run out of room.',
      },
      {
        category: 'Systems',
        text: 'A card you get from buying a card now goes to the right of the card you bought, not the left.',
        details: ['For example, the Dragonflame from Dragon Hoard now lands after the card that paid for it.'],
      },
      {
        category: 'Systems',
        text: 'The Equipment picker is much easier to use. It stays open while you move your mouse across to it and between the options.',
      },
      {
        category: 'Balance',
        text: 'Pre-emptive Assault is back in the Shop in The Outskirts.',
      },
    ],
  },
  {
    date: '2026-12-02',
    label: 'Card Frames',
    changes: [
      {
        category: 'Systems',
        text: 'Cards have new frames, and a numbered shield shows the tier.',
        details: [
          'The large gem at the top of the minion frame is gone.',
          'A minion with two tribes shows both as a pair of gems on each side of its frame, including a tribe it gains during the game.',
          'A numbered shield, silver or gold for Gilded, shows the tier in place of the stars. Minions on the board no longer show it.',
          'Spells have a new silver frame.',
          'Taunt minions have a new shield frame set with their tribe gems. The Immune shield and Rebirth\'s flames fit the new shield; Ward is the same bubble as on every other minion.',
          'The tier shield sits in front of Ward and the Shop\'s ice.',
          'Tier 5 and up glow behind the tier shield: faint at Tier 5, with motes rising at Tier 6, and a prismatic light at Tier 7.',
          'The honeycomb on Ward clears completely in the middle, so the minion shows through.',
          'A darker shadow runs round the inside of every frame.',
          'The Execute aura sits a little lower on the card and is a little stronger.',
          'Tribe gems are smaller, and every card is a little bigger.',
          'New setting: Board tier medallions. Turn it on to see each minion\x27s tier medallion on your warband in the Shop too. It starts off.',
          'After a fight, the gem at the top of the combat board glows yellow: click it for the fight Summary. The Summary button is gone.',
        ],
      },
    ],
  },
  {
    date: '2026-12-01',
    label: 'New Minion Frames',
    changes: [
      {
        category: 'Systems',
        text: 'Minions have a new frame: a polished silver ring set with gems in their tribe\'s colour, and a gold ring when Gilded.',
        details: [
          'A minion with two tribes shows both: the large top gem is its first tribe and the two side gems are its second.',
          'A soft shadow now runs round the inside of the ring, so the art sits behind the frame.',
          'Taunt minions keep their shield frame, and tier stars are where they were.',
        ],
      },
    ],
  },
  {
    date: '2026-12-01',
    changes: [
      {
        category: 'Balance',
        text: 'Opponents are now drawn from the 500 most recently played games, up from 250.',
        details: [
          'You meet a wider mix of players and boards.',
          'Opponent strength and the rank brackets are measured among those 500 games.',
          'Games you have already started are not affected.',
        ],
      },
      {
        category: 'Systems',
        text: 'Collection: the Minions and Heroes tabs have a new Sort By dropdown with a search box. Tick minions or heroes to see every skin made for them.',
        details: [
          'It lists the skins you own and the ones you are missing, side by side.',
          'Tick as many as you like. Each row shows the minion or hero\'s art and how many of its skins you have.',
          'On Minions, list them A to Z, by tribe or by tier. Tick a tribe or a tier to tick every minion in it. Each tribe is split by tier, so you can tick just its Tier 3 minions.',
          'By tribe, a row of tribe pills sits above the list. Press one or several to tick whole tribes at once.',
          'Type a name, or the name of one of its skins, to find it.',
          'Press the X in the dropdown, or choose All minions or All heroes, to see the whole album again.',
        ],
      },
      {
        category: 'Balance',
        text: 'Spellstone now counts only the Rubies you cast from your hand as Shop spells.',
        details: [
          'A Ruby that one of your minions or runes casts no longer counts as a Shop spell. Blazer counted one for every minion it hit in combat; Mountainbond and Assembler never counted.',
          'So Earthbreaker, Enchantment and other "when you cast a Shop spell" effects no longer trigger from those Rubies.',
          'Every Ruby still gains your Shop spell bonuses, whoever casts it.',
          'New text: "Rubies you cast from hand count as Shop spells. Your Rubies gain your Shop spell bonuses."',
        ],
      },
      {
        category: 'Balance',
        text: 'A round of card and rune changes. Two Shop spells leave the game. Every hero has more Armor, and late fights hit harder.',
        details: [
          'Every hero now starts with 10 more Armor.',
          'Lobby games: once 4 or fewer players are left, losing a fight deals its full damage. There is no cap.',
          'Ranked Duos: once 2 or fewer teams are left, there is no damage cap.',
          'Versus modes: there is no damage cap from round 12.',
          'Cinderchef: Rally now gains +1/+1, then repeats once for each Shop spell cast this turn. It always gains at least once.',
          'Candle Conduit is now 8/7. Each Ruby you get casts a Ruby on 2 other Kobolds. Gilded casts 2 Rubies on each.',
          'High King Mykel now triggers every 5 Shop spells (was 8).',
          'Great Pot now gets double the benefit from spell power.',
          'Call of the Wild now costs 3 Gold (was 1).',
          'Summoning Bulwark and Pre-emptive Assault are no longer in the Shop.',
          'Runic Hoard now triggers on Shop spells only and gives +3/+3 (was any spell, +3/+4).',
          'Compounding Wages now buffs the Dwarves on your board only, not the ones in your hand.',
          'Returning Pack now needs 6 Beasts summoned (was 5).',
          'War Drum now costs 3 (was 4) and its Shout triggers 1 extra time (was 2).',
          'Rune costs: Blart 4 (was 3), Coffers 2 (was 3), Guiding Candle 4 (was 3), Jungle 3 (was 2).',
        ],
      },
      {
        category: 'Systems',
        text: 'Watching a Ranked game to the end now earns Aether: 100, or 200 if the player you watched finishes 1st.',
        details: [
          'You need to be watching when the game ends, and for at least half of it. 5 minutes is always enough.',
          'It pays once per game, on top of the Account XP for watching. Your own games never count.',
          'Watching a Versus match still earns Account XP only.',
        ],
      },
      {
        category: 'Systems',
        text: 'Combat deaths and summons are smoother. The board no longer jumps when minions die, come back or get summoned.',
        details: [
          'A dying minion fades where it stood instead of sliding sideways under its neighbour, after a short pause so the hit lands first.',
          'When an Echo summons a minion in place of the one that died, the spot stays open and the summon appears right there. Cleave kills still close the spot.',
          'A minion with Rise comes back in its own spot without the row jumping.',
          'The spot Fel Spikes leaves closes smoothly after its last volley.',
          'A row never shows more than seven minions, even when several die at once and one of them summons.',
          'Death, summon and Rise animations always finish, even when the fight speeds up, so the row never jumps to catch up.',
        ],
      },
      {
        category: 'Systems',
        text: 'Career Trends is rebuilt. Your rating, placements and best heroes now tell the story of each window at a glance.',
        details: [
          'Six headline numbers show how each one moved against the window before it, in green or red.',
          'Your rating is the big chart, with your rank zones, the moment you reached each new medal, and your peak.',
          'A new placements chart shows how often you finished 1st through 8th.',
          'Highlights show your best hero, best tribe, current and best Top 4 streak, and most played hero.',
          'Recent games show each hero, your place and the rating you gained or lost. Click one to open it in Match History.',
          'Form and Activity show your Top 4 rate and how much you played each day. Hover any chart for that game, or click to pin it.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ranked opponents are now picked by Mid Game Strength and Final Board Strength, the two numbers a game\'s results show.',
        details: [
          'A past game sits at your table only if both of its numbers are at or under your medal\'s limit.',
          'Bronze: 40 and 40. Silver: 55 and 55. Gold: 70 and 70. Platinum: 80 and 85. Diamond: 90 and 95. The first number is Mid Game Strength, the second Final Board Strength.',
          'Ascendant can meet any game.',
          'There is no lower limit: every medal can meet weaker games.',
          'A game that ended before round 9 has no Mid Game Strength and is picked by its Final Board Strength alone.',
          'Practice with Opponent Rank set to a medal seats opponents the same way.',
        ],
      },
      {
        category: 'Systems',
        text: 'Game results now show Mid Game Strength and Final Board Strength, in place of Relevant Strength and Run Strength. Both count fights won.',
        details: [
          'Mid Game Strength: each of a player\'s boards on rounds 7, 8 and 9 fights 100 random boards from the same round. The number is how many it won or tied, averaged over the three rounds.',
          'Example: 50 of 100 on round 7, 90 on round 8 and 100 on round 9 is a Mid Game Strength of 80.',
          'A game that ended before round 9 has no Mid Game Strength. It shows greyed out.',
          'Final Board Strength: the board shown for a player fights 100 random boards from the same round. The number is how many it won or tied.',
          'A game that went past round 15 is scored by its round 15 board.',
          'The 100 boards come from the 500 most recent games, the same games you can be matched against.',
          'Hover either number to see what it was scored against.',
          'Games finished before this update show neither number.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion given an Echo now shows it. Its text lists the Echo and its icon turns to Echo.',
        details: [
          'Runic Beetle\'s "Echo: Summon a T-Rex Baby with Taunt" now shows on the minion that got it, in the Shop and in combat.',
          'A Gilded Beetle\'s Echo names the Gilded T-Rex Baby. Two of the same Echo show as (x2).',
          'The Echo icon replaces the minion\'s own icon while it has the Echo. A Watcher keeps its eye.',
        ],
      },
      {
        category: 'Balance',
        text: 'Tripling now keeps the buffs from all three copies. Cards that grow keep all three copies\' growth too.',
        details: [
          'A Gilded minion gets double the card\'s base stats, plus every buff from every copy that went in.',
          'Three 200/200 copies of a 3/3 now make a 597/597. Before, the weakest copy\'s buffs were lost and it made a 400/400.',
          'Attack and Health are counted separately. A Gilded minion never ends up below double its base stats.',
          'Rubies on every copy come over too, along with other carried bonuses like banked Imp stats, welded Attachments and extra types.',
          'Cards that improve themselves work the same way. Three Kennelmasters at +16, +10 and +4 now make a Gilded one at +29.',
          'This covers every growing card, like Trophy Stalker, Den Mother, Pack Leader, Hunter, Karthus and Flowing Monk.',
          'The same goes for a Gild made from two copies.',
        ],
      },
    ],
  },
  {
    date: '2026-11-30',
    label: 'Look Inside Packs',
    changes: [
      {
        category: 'Systems',
        text: 'Pack Shop: hover a pack and press its eye, or right-click it, to see everything its last card can be.',
        details: [
          'Items you own are lit and the rest are greyed out, with how many you have.',
          'Rarity packs show their own rarity. Category and style packs show everything in their theme, rarest first.',
          'It works on the sealed packs on your counter too. On a touch screen, press and hold a pack.',
          'The hover card on a pack is shorter: it no longer repeats the price, sale and stock shown on the pack.',
        ],
      },
    ],
  },
  {
    date: '2026-11-30',
    label: 'Hits That Land',
    changes: [
      {
        category: 'Systems',
        text: 'Minions now tumble and rattle when they are hit, and the bigger the hit, the harder they go.',
        details: [
          'A struck minion is thrown back by the blow, tips up on its edge and rattles flat again. The bigger the hit the attacker lands, the bigger the reaction.',
          'Hits of 150 damage or more also shake the two minions next to the one that was struck.',
          'Hits of 500 damage or more send a shockwave through both boards, with a ring of dust, a board shake and a heavy thud.',
          'A minion killed by a hit of 150 or more rattles for a moment before it dies.',
          'The sparks and dust of a hit now grow with the damage dealt.',
        ],
      },
    ],
  },
  {
    date: '2026-11-30',
    label: 'Outskirts Balance',
    changes: [
      {
        category: 'Balance',
        text: 'Hero changes: Gorun, Midas, Emerald Warden and Drakko.',
        details: [
          'Gorun: Blade Mastery now gives +1 Attack (was +3), and improves by +1 every 5 attacks (was +3 every 8).',
          'Midas now starts with 8 Armor (was 11).',
          'Emerald Warden now starts with 1 Armor (was 3).',
          'Drakko now starts with 10 Armor (was 8), and Drumline needs 6 Shout minion buys (was 5).',
        ],
      },
      {
        category: 'Balance',
        text: 'Glider rune now costs 3 (was 1) and gives a Dragon +4/+4 (was +6/+5) whenever you play a card.',
      },
      {
        category: 'Balance',
        text: 'The Outskirts balance: Vicious, Tort, Derenor, Pickles, Scrapper, Cave Cutter, Dawnclaw, Grim and Runic Beetle.',
        details: [
          'Vicious now gives a summoned Beast +3/+4 (was +5/+5). Each improve adds +3/+4.',
          'Tort gains Ward. Its Avenge is now 5 (was 4).',
          'Derenor now pays every 5 minions bought (was 4).',
          'Pickles moves to Tier 3 and is now a 3/4 (was Tier 2, 3/3).',
          'Scrapper moves to Tier 3 and is now a 5/1 (was Tier 2, 3/1). Its Echo gives your Rubies +2 Attack (was +1).',
          'Cave Cutter: the second option is now 2 Special Rubies (was 4 Rubies).',
          "Dawnclaw: its Echo now triggers both adjacent minions' Shouts (was one). Gilded triggers each twice. The Dawnclaw rune follows the card.",
          'Grim: its Echo now improves with Spell Power.',
          'Runic Beetle: Choose One is now Rise and +2/+1 (was +1/+1), or give a Beast "Echo: summon a T-Rex Baby with Taunt". The Flurry option is gone.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of the High King is stronger: your Brills now trigger every 8 Gold spent (was 10). It still gives you a Dwarf King, Brill.',
      },
    ],
  },
  {
    date: '2026-11-30',
    label: 'More Variety In Packs',
    changes: [
      {
        category: 'Systems',
        text: "Packs give a better mix: minion skins are now at most 45% of the cards of any rarity, so you see more card plates, portrait frames, hero skins, titles, emotes and attack animations.",
        details: [
          "Minion skins are by far the biggest group of cosmetics, so picking evenly from everything made about three quarters of all cards minion skins.",
          "Inside minion skins, and inside everything else, every item of a rarity is still equally likely. The rarity odds are unchanged.",
          "Category and themed packs still guarantee their last card from their own category or theme.",
        ],
      },
    ],
  },
  {
    date: '2026-11-30',
    changes: [
      {
        category: 'Systems',
        text: "Swapping in a minion with Equip now gives you its Equipment right away, just like playing it.",
        details: [
          "Works for Darah's Swap and the Displacement spell.",
          'A Gilded minion swapped in gives the Gilded Equipment.',
          'Its Shout still does not trigger. A swap is not a play.',
        ],
      },
      {
        category: 'Systems',
        text: "Right Hand Hank's buff now lands on the right-most Shop minion after a frozen Shop refills.",
        details: [
          'Freeze a Shop with empty slots and the minion that fills the right-most slot gets the buff.',
          'If your frozen Shop is full, the frozen right-most minion gets it instead.',
          'Market Tormentor, Picnic, Showcase and Display Case follow the same rule.',
        ],
      },
      {
        category: 'Systems',
        text: "If you let go of a pack halfway through tearing it, the torn strip is now much easier to grab again. Press anywhere on or near it. The glowing ring comes back to show you where.",
      },
      {
        category: 'Systems',
        text: "If a pack purchase does not go through, the pack now flies back to its place on the shelf instead of vanishing.",
      },
      {
        category: 'Systems',
        text: 'Fixed: the start of a game no longer flashes white.',
        details: [
          'The screen could go fully white for an instant up to three times: as hero select appeared, as your hero\'s frame opened onto the board, and as the Good Luck words ended.',
          'None of the animations change. They just end cleanly now.',
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'Equip From Packs',
    changes: [
      {
        category: 'Systems',
        text: "After opening a pack, each new item has an Equip button under it, so you can wear it straight away.",
        details: [
          "Works for hero and minion skins, titles, hero attacks, portrait frames, card plates and announcers.",
          "Duplicates have no button. A new emote has an Assign emote button instead, which takes you to your new emotes in the Collection.",
          "A new emote now shows as New in the Collection even when it went straight into an empty slot of your emote menu.",
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'New Card Plates',
    changes: [
      {
        category: 'Systems',
        text: 'Twenty new card plates in packs, most of them Common, so plain plates are finally easy to come by.',
        details: [
          "Common (14): Driftwood, Hearth Brick, Tanned Leather, Iron Banded, Slate, Wicker, Cobblestone, Parchment Scroll, Pine Log, Sandstone, Old Bone, Copper Pipe, Clay Pot and Toadstool.",
          "Rare: Coral Reef, Autumn Leaves and Blacksmith's Forge. Epic: Stained Glass and Clockwork. Ancient: Starfall.",
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'Fairer Packs',
    changes: [
      {
        category: 'Systems',
        text: "Every cosmetic of a rarity is now equally likely to come out of a pack, so you stop pulling the same few items again and again.",
        details: [
          "Before, a pack card picked a category first and then an item inside it, so a category with only one or two items at a rarity handed those out far more often (the Common card plate 8 Bit Storm turned up in almost every pack).",
          "Now the card picks straight from every item of its rarity. The rarity odds themselves are unchanged by this.",
          "Category and themed packs still guarantee their last card from their own category or theme.",
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'Pack Odds',
    changes: [
      {
        category: 'Systems',
        text: 'Card packs now roll Legendary and Ancient cosmetics less often, so the big pulls feel rarer.',
        details: [
          'Cards 1-4 of every pack: Common 45%, Rare 32%, Epic 15%, Legendary 6%, Ancient 2% (were 35%, 31%, 22%, 9%, 3%).',
          "A Rarity pack's last card still guarantees its rarity or better, at these odds above that rarity: an Epic pack's last card is now Epic 65.2%, Legendary 26.1%, Ancient 8.7%.",
          "The odds on each Rarity pack's tag in the Pack Shop show the new numbers.",
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'Pack Charge-Up',
    changes: [
      {
        category: 'Systems',
        text: 'A pack you drop on the pedestal now charges up before it opens: it rises and sways as it glows in its rarity colour, then pulses, sends a warping wave across the shop and settles into the opening.',
        details: [
          'While it charges, the other packs on the shelf and the counter fade away and the pack hovers in the shop; the shop gives way to the opening only as it pulses.',
          'The whole wind-up takes under two seconds.',
          'The pulse lands with a deep cinematic boom, and a Legendary or Ancient card now booms as it lands face up.',
          'If a pack you just bought is still going through, it hovers at the top of its rise and pulses the moment it is ready.',
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    label: 'Instant Pack Buys',
    changes: [
      {
        category: 'Systems',
        text: 'A pack you buy in the Pack Shop now lands on your counter the moment you let go, and the Aether leaves your wallet straight away.',
        details: [
          'You can buy the next pack right away, without waiting for the last one to go through.',
          'A pack you just bought can be opened once its purchase goes through, usually well under a second. Drop it on the pedestal early and it opens by itself when it is ready.',
          'If a purchase does not go through (sold out, a new price, the shop refreshed), the pack leaves your counter, your Aether comes back, and the shop tells you why.',
        ],
      },
    ],
  },
  {
    date: '2026-11-29',
    changes: [
      {
        category: 'Systems',
        text: 'With the Swap hero, Equipment can now target your Gilded minions. Before, only Swap itself was meant to skip them, but Equipment like Bloodpot was blocked too.',
      },
      {
        category: 'Systems',
        text: 'Pulling a Legendary or Ancient card from a pack no longer plays the heavy swoosh-impact sound. The reveal keeps its shimmer, and Ancient keeps its own slam.',
      },
    ],
  },
  {
    date: '2026-11-28',
    label: 'Ranked Ladder',
    changes: [
      {
        category: 'Balance',
        text: 'A new ranked ladder: every medal now has four divisions of 250 MMR, so each medal is 1000 MMR, and there are no more promotion or demotion games.',
        details: [
          'Divisions now go I, II, III, IV inside each medal. Bronze is 0 to 999 MMR, Silver 1000 to 1999, Gold 2000 to 2999, Platinum 3000 to 3999, Diamond 4000 to 4999 and Ascendant 5000 and up. Ascendant IV has no cap.',
          'Cross a 250 MMR line and you move up a division straight away, whatever place got you there. Drop below the start of your division and you go straight back down one, even out of a medal (Diamond I can drop to Platinum IV). Bronze I at 0 is the only floor.',
          'What each place is worth now depends on the medal you started the game in. 1st and 8th: Bronze +100 and -60, Silver +90 and -70, Gold +80 and -80, Platinum +70 and -90, Diamond +60 and -100, Ascendant +50 and -110. The full table for every place is in the Rules wiki.',
          'There is no lobby-strength bonus any more. Only your place and your medal move your MMR.',
          'Your rank has been moved to the same spot on the new ladder: the same medal, the same distance through it.',
          'Ranked Duos uses the same ladder, with four team places: 1st and 4th are Bronze +85 and -51, Silver +77 and -60, Gold +68 and -68, Platinum +60 and -77, Diamond +51 and -85, Ascendant +43 and -94.',
          'Rank achievements are updated: the Reach set covers every new division, the promotion achievements now count ranking up a division, and Held the Line is retired (players who earned it keep it).',
        ],
      },
    ],
  },
  {
    date: '2026-11-28',
    label: 'Card Packs',
    changes: [
      {
        category: 'Systems',
        text: 'Card packs replace chests. Every pack holds 5 cards, and you buy them in the Shop.',
        details: [
          'Rarity packs cost Common 100, Rare 175, Epic 300, Legendary 500 and Ancient 850 Aether. Themed packs, one for each category and style, cost 200.',
          'A Rarity pack rolls its first four cards at the usual odds, and its last card is guaranteed to be that rarity or better. The last card of a themed pack comes from its theme.',
          'Any card can be one you already own. A card you already own pays back Aether by its rarity: Common 20, Rare 35, Epic 60, Legendary 100, Ancient 170.',
          'The odds are shown on Rarity packs.',
          'The shop refreshes every 6 hours, with a free Rare pack in every window and a few discounted packs to snap up.',
          'Every 15 packs you buy earns you a free Epic pack.',
        ],
      },
      {
        category: 'Systems',
        text: 'Playing pays five times the Aether it did.',
        details: [
          'Ranked pays 250 Aether per game, win or lose, plus a placement bonus: 1st +700, 2nd +400, 3rd +225, 4th +175, 5th +125, 6th +75, 7th +50.',
          'Versus pays 125 for a finished match, and the winner gets 225 more.',
          'The first clear of each Gauntlet stage pays 1,000.',
        ],
      },
      {
        category: 'Systems',
        text: 'New accounts start with nine packs, and you earn a Legendary pack every 5 levels from now on.',
        details: [
          'The nine starting packs are 5 Common, 2 Rare, 1 Epic and 1 Legendary.',
          'Level packs start with the levels you reach from now on; the levels you had already passed do not count.',
          'Players here at launch also get a one-time Aether gift.',
        ],
      },
      {
        category: 'Systems',
        text: 'Chests you already hold are kept, sealed, until they are exchanged in a later update.',
      },
    ],
  },
  {
    date: '2026-11-28',
    changes: [
      {
        category: 'Systems',
        text: 'New setting, Reactive Cursor: your cursor takes the look of the tribe you have the most of on your board.',
        details: [
          'Turn it on in Settings (Cosmetics). It is off by default.',
          'Every tribe has its own painted pointer, from a Dragon claw to a Dwarf with his mug.',
          'When your cursor changes to a new tribe, it flashes with a small burst in that tribe\'s colour.',
          'A tie goes to whichever tied tribe has the minion furthest left. Dual-tribe minions count for both tribes, and All-types minions count for every tribe.',
          'Menus, replays and spectating keep the normal gauntlet.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus rounds now give you 20% more time to shop, in every Versus mode.',
        details: [
          'Versus and Versus Group: round 1 is now 29 seconds (was 24), round 6 is 91 (was 76), round 9 is 107 (was 89).',
          'Versus Duos and Ranked Duos: round 1 is now 32 seconds (was 27), round 6 is 98 (was 82), round 9 is 118 (was 98).',
          'Ranked solo games and Practice keep their usual timer.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: in Versus, picking a hero while the game was paused could be refused and give everyone a random hero.',
      },
      {
        category: 'Systems',
        text: 'Fixed: a Ranked Duos game where both players lost their connection could get stuck and never finish.',
      },
      {
        category: 'Systems',
        text: 'Going back to a saved ranked game no longer shows a false "Your game moved" message and sends you back to the round you left.',
        details: [
          'Leaving a game for the menu (or another mode) and pressing Continue keeps your progress, round after round.',
          'Switching windows while you play no longer pops up "Your game moved" either.',
          'A game you come back to is live again, so friends can watch it.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: the start of a game no longer flashes. The board stays softly dimmed from the moment your hero\'s frame opens until the Good Luck words are done.',
        details: [
          'The board under your hero\'s frame is already dimmed when the frame opens, instead of lighting up and then going dark.',
          'The players\' line-up hands straight over to the Good Luck words, with no bright moment in between.',
          'The light at the edges of the screen fades out as the frame opens, and the halo around your hero fades smoothly.',
        ],
      },
    ],
  },
  {
    date: '2026-11-27',
    changes: [
      {
        category: 'Systems',
        text: 'Fixed: Rune of Combat Prowess now replays your Ancient\'s Start of Combat effect at End of Turn.',
        details: [
          'Before, no Ancient Start of Combat effect triggered at End of Turn, so Combat Prowess did nothing for them.',
          'Like every Shop effect, the result is permanent: stats and keywords stay, a Gild is a real Gild, Shouts really trigger, and a copy is a real card.',
          'A copy that would be summoned onto a full board goes to your hand instead.',
          'Magician with the Ancient of War is the one exception, since it needs your teammate\'s board.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new ending: when your game ends, the gate closes on a crystal. Break it to travel to Terys Gate, where your results wait.',
        details: [
          'The same journey as the start of a game takes you to a new place, Terys Gate. It glows gold for a win, green for the top four, and red otherwise.',
          'A brand new results screen: your place, your rank change and your Account XP, then Match Info to see every player\'s final board, runes, hero power and Ancient, and when they went out.',
          'The announcer has new lines for every place, in every announcer voice.',
          'Arriving at Terys Gate, the portal flares awake and its runes light up.',
          'Terys Gate is also the new backdrop of the main menu.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: a spell granted while your hand was full (for example a Dragonflame from Rune of Dragon Hoard) could land on your board in a minion slot.',
      },
      {
        category: 'Systems',
        text: 'Press G in a game to open the Guides. Press G again to close them.',
        details: [
          'The Guides now look like the in-game Compendium: your guides hang down the right side, and the one you pick fills the page.',
          'Every guide shows in full: its write-up and its Core and Enablers cards, as big as in the Compendium. No more Simple or Detailed.',
          'Up and Down switch between guides.',
          'Esc, the X or a click outside also closes them.',
          'You can change the key in Settings, under Keybindings.',
        ],
      },
      {
        category: 'Systems',
        text: 'Nine new sets of minion skins in chests, 330 skins in all: Voxel, Sketchbook, Crayon, Encore, 8 Bit, Low Poly, Sports, Stained Glass and Sci-Fi.',
        details: [
          'Forty skins in each set, twenty in Crayon and thirty in Sports.',
          'A skin\'s rarity follows its minion\'s tavern tier: Tier 1-2 Common, Tier 3-4 Rare, Tier 5-6 Epic, Tier 7 Legendary.',
          'Among them: Voxel Yazzus, Sketch Orivax, Crayon Zyff, Encore Uron, 8 Bit Brisbane, Low Poly McKlusky, Bowling Enigma, Golf McKlusky, Surfer Orivax, Sci-Fi Malphas and Sci-Fi Uron. Auric Runemaster gets its first skins.',
        ],
      },
      {
        category: 'Systems',
        text: 'Watch replay can always be skipped: the diamond offers Skip Combat again, even for a fight you already skipped.',
        details: [
          'Before, if you had skipped a fight and then pressed Watch replay in the Fight Recap, the diamond stayed dim and you had to sit through the whole fight.',
          'Skipping the rewatch fast-forwards it the same way and brings you back to the recap.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Rules page in the Compendium is up to date, with 71 new questions answered.',
        details: [
          'Answers now match the current menus: the top bar, the Play screen tabs, Settings on Esc and the gear menu.',
          'New questions cover Ancients, Versus (1v1, Group and Duos), Ranked Duos, Live Games, Friends, God Mode, Match details and Game strength.',
          'Many keyword answers gained the edge cases players ask about, like Ward against Destroy, Rise with a full board, and Spell Power.',
        ],
      },
    ],
  },
  {
    date: '2026-11-25',
    changes: [
      {
        category: 'Balance',
        text: 'Set 2 balance: Kennelmaster, Demon Horse, Contract Butcher, Gasket, Raven and Drunk Daniel.',
        details: [
          'Kennelmaster is now a 1/5 and improves on Avenge (3).',
          'Demon Horse is now a 4/5.',
          'Contract Butcher is now a 3/2.',
          'Gasket is now a 6/3.',
          'Raven is now a 3/4.',
          'Drunk Daniel moves to Tier 5.',
        ],
      },
      {
        category: 'Balance',
        text: 'Pickles, Alchemist Frank, Defender and Indy join The Outskirts. They stay in The Underbelly too.',
      },
      {
        category: 'Balance',
        text: 'New Set 2 minion: Aleus (Dwarf and Demon, Tier 4, 1/7). When you cast an Ale, give minions in the Shop +2/+2.',
      },
      {
        category: 'Balance',
        text: 'Candle Conduit is back (Set 2 Kobold, Tier 6, 7/7): when you get a Ruby, it casts a Ruby on another friendly Kobold.',
      },
      {
        category: 'Balance',
        text: 'A random Ruby is now called a Special Ruby, and it is never the plain one: Warding, Golden, Splintered, Ripple or Dark.',
      },
      {
        category: 'Systems',
        text: 'The Compendium says how many cards, runes or heroes you are looking at.',
      },
      {
        category: 'Systems',
        text: 'Hero select lines are louder, and level with the announcer.',
      },
      {
        category: 'Balance',
        text: 'New Set 2 Kobold: Reflektion (Tier 3, 3/5). When a Ruby is cast on it, the Ruby bounces once to another friendly minion.',
      },
      {
        category: 'Balance',
        text: 'Cassen: finishing a commission no longer gives max Gold.',
      },
      {
        category: 'Balance',
        text: 'Chimerus now gives its Health to 2 different friendly Dragons: never another Chimerus.',
      },
      {
        category: 'Systems',
        text: 'The sound of the location now carries on through hero select, and its water is softer behind the blur.',
      },
      {
        category: 'Systems',
        text: 'Fixed Ranked Duos breaking on the second game of a party: it replayed fights from the game before and never came back to the Shop.',
      },
      { category: 'Systems', text: 'The trip back to the Shop after a fight has freshly painted scenery: new sky, hills, Shop and flowers.' },
    ],
  },
  {
    date: '2026-11-24',
    changes: [
      {
        category: 'Systems',
        text: 'Your player card has a cleaner look and more ways in: press its art to change your avatar, its title to change your title, and its rank to open your Career.',
        details: [
          'The card now matches the hero cards: a thin gold edge, a soft fade from the art, and a deep navy plate.',
          'The four tabs under your card sit behind it, glow when you point at them, and click like every other button.',
          'The same presses work on your own card in a Versus room.',
          'In the customize window each section shows its medallion, and the sample card on the Card plate tab now fits.',
        ],
      },
      {
        category: 'Systems',
        text: 'Every Ranked, Ranked Duos, Versus and Practice game now opens at its location. Shatter the crystal and its magic carries you to The Outskirts, with the tribes in your game waiting for you.',
        details: [
          'The announcer greets you as the name appears, then a parchment drops open for each tribe in that game.',
          'Hero select stands in the same place, and it stays alive around you. The tribe parchments hang on the right: press one to see its minions in the Compendium.',
          'Select Hero ripples out to your hero in their frame. They say their line, then the frame opens onto the board: there is no Start button any more.',
          'Good Luck is new: a comet leaves your hero, lights the words across the board, and carries them into the End Turn crystal as your first turn starts.',
          'Practice now starts through the gate too.',
          'In a game and at hero select the Compendium is now a quick overlay: the tribe parchments are its tabs, with one search for every card and rune in your game. The full Compendium is one press away.',
          'In Versus and Duos it plays for everyone at once, and the hero clock waits until it is over.',
        ],
      },
      {
        category: 'Systems',
        text: 'The gate now tells you when it is ready: the word ENTER fades in under the crystal once it can be shattered.',
      },
    ],
  },
  {
    date: '2026-11-23',
    changes: [
      {
        category: 'Balance',
        text: 'New Set 2 Beast: Derenor, Tier 6 9/9. When you buy 4 minions, get a random Beast.',
      },
      {
        category: 'Balance',
        text: 'Enigma now gives minions in the Shop +6/+7 for this turn when you consume a minion (was +3/+3 permanently). Gilded: +12/+14.',
      },
      {
        category: 'Balance',
        text: 'Soul Taxes is no longer offered in Set 2.',
      },
      {
        category: 'Systems',
        text: 'Change your avatar, portrait frame, title and card plate right from your player card: four tabs under it open one window.',
      },
      {
        category: 'Systems',
        text: 'Versus rooms use the new player cards: every seat shows its rank, and the two sides face each other across the VS mark.',
      },
      {
        category: 'Systems',
        text: "The Play page shows each player as a new showcase card with their portrait, title and rank, including your teammate's rank.",
      },
      {
        category: 'Balance',
        text: 'Four new runes in Set 2, and three new minions that come only from runes.',
        details: [
          'Wizened Gems (Basic, 3 Gold, Kobold): When you cast 3 Shop spells, improve your Rubies by +1/+1 and get a Ruby.',
          'Petah (Basic, 3 Gold, Beast): Get a Petah, a Tier 4 4/3 Beast. When you cast a spell, give 2 other random Beasts +3/+3.',
          'Furlboggen (Epic, 4 Gold, Kobold): Get a Furlboggen, a Tier 6 8/6 Kobold. When a Ruby is cast on it, it casts a Ruby on another minion of each type.',
          'Huntsman (Epic, 3 Gold): Get a Huntsman, a Tier 6 12/12. When any minion dies, it gains +6/+6 permanently. It gains double in the Shop.',
        ],
      },
      {
        category: 'Balance',
        text: 'Six new Epic runes in Set 2, and a new minion that comes only from a rune.',
        details: [
          'Deep Bond (4 Gold, Dwarf or Kobold): Get a Mountainbond. Your Mountainbonds only need 5 Gold spent to trigger.',
          'Golden Bell (3 Gold): Get a Gilded Bellringer Voss. It does not give a Triple Reward when played.',
          'Uninvited Guests (4 Gold, Kobold or Beast): Get a Party Crasher. Party Crashers also cast their Rubies on your Beasts.',
          'Gilded Wings (3 Gold, Dragon): Get a Gilded Transcendant. It does not give a Triple Reward when played.',
          'Double Tap (4 Gold): The first 3 targeted spells you cast each turn cast twice.',
          'Spellmaiden (3 Gold): Get a Spellmaiden, a Tier 4 3/3. When sold, double your Shop spell power.',
        ],
      },
      {
        category: 'Balance',
        text: 'Those six runes have their art, and the Sylus rune has new art.',
      },
      {
        category: 'Balance',
        text: 'Rune changes.',
        details: [
          'Summit: now Discovers a Tier 7 minion on turns 9 and 11. It used to repeat every 2 turns.',
          'Top Shelf: at your top Tier, your 2 right-most offers are always that Tier. It used to do nothing there.',
          'Spellstone is now a Basic rune.',
          'Pair is now called Tempo. It works the same.',
          'Wildfire is no longer a Demon rune, so any warband can be offered it.',
        ],
      },
    ],
  },
  {
    date: '2026-11-22',
    changes: [
      {
        category: 'Balance',
        text: 'Brood Matron now summons at most 3 Imps per combat.',
        details: [
          'Its Avenge (2) still gives your Imps +1/+1 this game every time, even after the 3 Imps are spent.',
          'A Gilded Brood Matron summons at most 6.',
          'Each Brood Matron counts its own Imps, and in combat the card shows how many it has left.',
        ],
      },
      {
        category: 'Systems',
        text: 'New main menu art: a painted map of the world.',
      },
      {
        category: 'Systems',
        text: 'Outlined text now has smooth, round outlines, with no small spikes at the letter corners.',
        details: [
          'The big numbers in a hero attack, damage numbers in combat, tribe labels on cards, hero and player names, and the Now Facing announcement.',
          'On iPhone, player names on the home screen and hero names in hero select now show their shadow too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Steel style titles, like Absolute Unit, no longer show a small red diamond after the name.',
      },
      {
        category: 'Systems',
        text: 'If the desktop game crashes, it now asks to reload instead of leaving a blank window.',
        details: [
          'Pick Reload to keep playing, or Quit to close the game.',
          'Crashes and errors on desktop and in the browser now send us a short report automatically, so we can fix them faster.',
          'Reports never include your email or your messages.',
        ],
      },
      {
        category: 'Systems',
        text: 'Titles on your home banner are bigger and easier to read.',
      },
      {
        category: 'Systems',
        text: 'Player names, Duos team names and Versus room names are now checked for slurs and hate terms.',
        details: [
          'A name with a slur or a hate term (like nazi or hitler) cannot be saved. You see "That name is not allowed. Please pick another one." and can pick another.',
          'Other rude names may be looked at by the team, and may be reset to Player.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed a finished match sometimes showing up as a saved match you could continue.',
        details: [
          'After a match ended, the main menu on another device or browser could still offer it at its last round.',
          'A match that has ended is now never saved to your account, so it is gone from every device.',
        ],
      },
      {
        category: 'Systems',
        text: 'Recent Games now lists the last 200 games.',
      },
      {
        category: 'Balance',
        text: 'Enigma now gives minions in the Shop +3/+3 when you consume a minion (was +4/+5). Gilded: +6/+6 (was +8/+10).',
      },
      {
        category: 'Balance',
        text: 'Rowdy Crowd now pays every 4 cards you play, even across turns, and gives your Dwarves +2/+3 (was once a turn, +2/+2).',
      },
      {
        category: 'Systems',
        text: 'Emerald Warden with the Ancient of War: hovering Vanguard now shows the Waking Rift card it casts.',
      },
    ],
  },
  {
    date: '2026-11-21',
    changes: [
      {
        category: 'Systems',
        text: "Fixed: extra copies of Anvilshade's Charging Soldier now gain Anvilshade's Attack too, instead of arriving as a plain 3/1.",
        details: [
          'Applies to the extra copies from Ancient of Genesis and from Echo Warden.',
        ],
      },
      {
        category: 'Balance',
        text: "Elder's Voice reworked: at End of Turn it repeats the first Shout you played from hand this turn, twice.",
        details: [
          'The minion does not need to still be on your board. If it is gone, any part of the Shout that targets the minion itself does nothing, and the rest still happens.',
          'A Gilded Shout repeats Gilded. Shout repeaters like Drakko and End of Turn repeaters like Chronos repeat it more.',
          'The rune tooltip names the Shout it will repeat this turn.',
          'It no longer does anything at Start of Combat.',
        ],
      },
      {
        category: 'Balance',
        text: 'Warm-Up is now Pummel (180) and pays up to twice per combat (was Pummel (150), once per combat).',
      },
      {
        category: 'Systems',
        text: 'Fixed minion numbers moving after a fight was over.',
        details: [
          'The Health of a minion that survived the last hit no longer jumps back up and counts down a second time.',
          'A buff from the last hit no longer drops to its old number and returns a moment later.',
          'Pressing End Combat sets every number to its final value at once.',
        ],
      },
    ],
  },
  {
    date: '2026-11-20',
    changes: [
      {
        category: 'Balance',
        text: 'Golden Monkey now Discovers from the Tier above yours up to Tier 6. It no longer offers Tier 7 minions.',
      },
      {
        category: 'Systems',
        text: 'Ancients picked in the middle of a turn: a "first minion you buy each turn" bonus now pays on your next buy instead of showing as already used.',
        details: [
          'Gorr with the Ancient of Genesis or Fortune.',
          'The same fix covers the other one-time "first buy each turn" Ancient bonuses (Gambler, Foreman Flint, Membrance and Emissary pairings).',
        ],
      },
      {
        category: 'Systems',
        text: '100 new achievements for tribes and mechanics, all paying XP.',
        details: [
          'A new Tribes section with 6 or 7 achievements for each tribe: Dwarves, Demons, Spirits, Dragons, Beasts, Undead, Kobolds and Celestials.',
          'New feats for Echo, Rally, Shout, Ward, Execute, Pummel, End of Turn, Discover, Choose One and spells in Mechanics.',
          'More for Gilding, Freezing, refreshing, selling, Gold and Shop Tiers in Economy and Build, plus new Runes, Combat and Career goals.',
          'Some are one big game or turn. Others add up across all your games.',
          'Spirit, Undead and Celestial feats unlock when those tribes are in play.',
        ],
      },
      {
        category: 'Systems',
        text: 'Achievements now pop in from the left side of the screen the moment you earn them, mid-game.',
        details: [
          'Shows the achievement name, its XP and any title it grants, with a short chime, then slides away after a few seconds.',
          'Achievements that need the whole game, like placements and your final board, pop in when the game ends.',
          'Counts in Ranked, and in Practice with Normal Health and a turn timer.',
          'Turn them off in Settings, Game tab: Achievement pop-ups.',
        ],
      },
      {
        category: 'Systems',
        text: 'When the Ascent team gifts you Aether, a message tells you how much and why the next time you log in.',
      },
      {
        category: 'Systems',
        text: 'Settings has a new Cosmetics tab: turn each kind of cosmetic on or off, in your games, replays and while spectating.',
        details: [
          'Switches for minion skins, card plates, hero skins, portrait frames, hero attacks, titles, player emotes and the announcer pack.',
          'Off shows the default look for everyone. Nothing is unequipped.',
          'Show opponent cosmetics moved here from the Social tab.',
        ],
      },
      {
        category: 'Systems',
        text: 'Settings has a new Keybindings tab: change any game key, like the Compendium, the Duos teammate peek and lobby chat.',
        details: [
          'Click a key, then press the new one. A key already in use is swapped. Reset puts one key or all of them back.',
          'Spectating: E watches the next player and Q the previous one, as well as 1 to 4.',
          'Replay keys can be changed too. Esc always stays Esc.',
        ],
      },
      { category: 'Systems', text: 'New settings: Hover sounds (Audio) turns off the tick when the mouse moves onto a button, and Show FPS counter (Video) shows your frame rate.' },
      { category: 'Systems', text: 'Disco Dan can now Freeze the Shop on turn 1. His other turn-1 Shop actions stay locked.' },
      {
        category: 'Systems',
        text: 'Secret titles are hidden in the game. Find them by doing unusual things.',
        details: [
          'Each one is a hidden achievement in the new Secrets section of your Achievements.',
          'Unlocking one grants XP and a Secret title.',
          'Every tribe has its own secrets, and so do big spell builds.',
          'Each Secret title has its own colours and a little motion, themed on the tribe or feat that earns it.',
        ],
      },
      { category: 'Systems', text: 'Finishing 1st in 100 Ranked games (the Warlord achievement) now also grants the Ascenteerianologist title. Players who already have it get the title too.' },
      { category: 'Systems', text: 'Hovering the Runeforge Re-roll button no longer pops up a stray gold block.' },
      { category: 'Systems', text: 'Hero power Discovers (Power Shifter, Mimic, Void) now show each power as your Ancient changes it, and results, scouting and the foe power tip show the power a player held at the time, not their starting one.' },
      { category: 'Systems', text: 'The Live Games tab now glows green while ranked games are being played, and shows how many are playing.' },
      { category: 'Balance', text: 'Rank crests no longer carry a separate division number pill; the division still shows in the rank name.' },
      { category: 'Systems', text: 'You can now open the Compendium from hero select. Press C or use the View Compendium button under the heroes.' },
      { category: 'Systems', text: 'The Compendium key is now C (it was Tab). Tab no longer opens it.' },
      {
        category: 'Balance',
        text: 'Brood Matron reworked: Avenge (2): Summon an Imp and give your Imps +1/+1 this game.',
        details: [
          'She no longer summons an Imp each time a friend dies.',
          'The Imp is summoned first, so it gets the +1/+1 too.',
          'Gilded: summon 2 Imps and give your Imps +2/+2 this game.',
        ],
      },
      {
        category: 'Systems',
        text: "Echohorn and other 'trigger an Echo' effects no longer pick Ashen Heir, or an Echo Mimic that has not gained an Echo yet. They trigger your next real Echo instead.",
      },
      {
        category: 'Systems',
        text: 'Your Shop tier and your Gold now stay on screen during combat.',
        details: [
          'The tier stone shows your tier but cannot be pressed in combat.',
          'The Gold pill shows the Gold you had left. Hover it to see your Gold for the next two turns.',
          'Any Gold you gain for next turn during a fight shows up in that forecast the moment it happens.',
        ],
      },
      {
        category: 'Systems',
        text: "Game results now show each opponent's Relevant Strength: how strong they were during the rounds you played them, next to their Run Strength.",
        details: [
          'Relevant Strength comes first and is larger. Run Strength, how strong their whole run was, sits beside it.',
          'Click any player in the results to see their Relevant Strength round by round, not only yours.',
          'Games finished before this update show Run Strength only, under that name.',
        ],
      },
    ],
  },
  {
    date: '2026-11-19',
    changes: [
      {
        category: 'Systems',
        text: 'An Ancient that awakens from a fight just before a rune turn is now revealed before you choose your rune.',
      },
      {
        category: 'Systems',
        text: 'A new awakening. When an Ancient awakens, all six Ancients now slam onto the screen before three are offered.',
        details: [
          'Your hero power explodes and the Shop darkens.',
          'Six tall panels pop in from left to right, one colour for each Ancient.',
          'Each Ancient slides in from off the screen and slams to a stop, with sparks and a shake.',
          'The three you can choose from shake and their edges light up. The other three fall away.',
          'The choice itself is unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'The portrait menu is rebuilt, and any hero or minion skin you own can now be your portrait.',
        details: [
          'Pick a portrait to preview it on your banner, then press Use portrait.',
          'Portraits are sorted into tabs (My Skins, Heroes, Minions, Hero Powers) and you can search by name.',
          'Minions are grouped by tribe, and a filter narrows My Skins to hero or minion skins and Minions to one tribe.',
          "A skin's edge shows its rarity colour.",
        ],
      },
      {
        category: 'Balance',
        text: 'Darah: two Ancient pairings changed.',
        details: [
          'Ancient of Fortune: minions you Swap into the Shop now cost 2 Gold to buy back (was free).',
          'Ancient of Time: Lasso is now cast at Start of Turn as well as End of Turn.',
        ],
      },
      { category: 'Systems', text: 'Match history lobby: hovering a player now blurs their hero portrait and Ancient too, and the hero portrait is the same size as the Ancient.' },
      { category: 'Systems', text: 'Start of Combat, Avenge, End of Turn and Rally now show a new effect on the minion when they trigger. The old badge pulse is gone from every minion.' },
      { category: 'Systems', text: 'Arena Heckler now shows its Start of Combat and the Taunt landing even when the minion opposite it already has Taunt.' },
      { category: 'Systems', text: 'New rank medals: Bronze through Ascendant each have new medal art.' },
      {
        category: 'Systems',
        text: 'A Shout minion played with nothing to target still triggers its Shout. Karwind and other Shout watchers now react.',
        details: [
          'Baby Gastrid with no other Dwarf, or Appetite Agent with no other Demon, still counts as a Shout.',
          'This covers every Shout that needs a target, and Drakko still makes it count twice.',
          'Backing out of a target choice still plays nothing.',
        ],
      },
      {
        category: 'Systems',
        text: "Each Ancient's name now shows in one soft colour everywhere: hero power tips, results and the Compendium.",
        details: [
          'The tag beside a hero power\'s name, like "(Bonds)", now matches the Ancient\'s name below it.',
          "In a game's results, each player's tile shows their Ancient at the top right, in a hero power frame the size of the hero portrait, instead of a small badge over the hero.",
        ],
      },
      {
        category: 'Systems',
        text: 'Buying, playing and selling in the Shop costs less work per move, so a fast turn on a big board stays smoother.',
        details: ['Nothing looks or plays different.'],
      },
      {
        category: 'Systems',
        text: 'Fast turns stay smoother. Buying or playing a card no longer redraws your whole hand.',
        details: [
          'Each card in your hand is now drawn once and then only moved.',
          'Your hand looks exactly as it did.',
        ],
      },
    ],
  },
  {
    date: '2026-11-18',
    changes: [
      { category: 'Systems', text: 'Smoother combat: background calculations no longer interrupt the fight.' },
      {
        category: 'Balance',
        text: 'Ancient of Death: Gildmaster and Cindy now count friendly deaths across fights and the Shop, and Cassen needs 5 deaths instead of 7.',
        details: [
          'Gildmaster: When 17 friendly minions die, get a Goldcrafter. It used to be Avenge (17), which needed all 17 in one fight.',
          'Cindy: When 15 friendly minions die, give your teammate a Goldcrafter. It used to be Avenge (15).',
          'Both keep counting from one fight to the next and through the Shop, like Braum. The power shows how many more deaths to go.',
          'Cassen: Avenge (5): your commission pays out 1 turn sooner. It was Avenge (7). It still counts one fight at a time.',
        ],
      },
      {
        category: 'Systems',
        text: 'The lobby rail card for each player now shows their hero power and Ancient, in a new look.',
        details: [
          "Hover a player on the rail (tap on touch) to see their hero art, Health and Armor, and their hero power with its full text.",
          'If they have picked an Ancient, the power shows it cracked open, with the Ancient named and what it does for that hero.',
          'Shop tier, Gilded made, top tribe, runes and the last three fights are all still there.',
          "In combat, your opponent's hero power icon now shows their Ancient too.",
        ],
      },
      { category: 'Systems', text: "Another player's Career page now has an Add friend button at the top. One press sends the request." },
      { category: 'Systems', text: 'Settings, Account now shows your name and tag (like Name#1234) with a Copy button, so you can share it with friends.' },
      {
        category: 'Systems',
        text: 'A Gilded minion now keeps the progress its copies had. A Billings at 9/10 Gold spent stays at 9/10 when it is Gilded.',
        details: [
          'The Gilded minion starts at the furthest progress of the copies that combined. It used to start again from 0.',
          'This covers every counter under a minion: Gold spent, cards bought, cards played, minions sold, spells and Rubies cast, Shouts, Orbits, Refreshes and Spirits played.',
          'Combining never pays the effect out. The next step pays it as normal.',
        ],
      },
      {
        category: 'Balance',
        text: 'Beardsley now improves by +2/+1 for every Beast, up from +1/+1.',
        details: [
          'The grant now runs +2/+1, then +4/+2, then +6/+3.',
          'Gilded Beardsley gives +4/+2 and improves by +4/+2.',
        ],
      },
      {
        category: 'Systems',
        text: 'Beardsley and Vicious now show their current buff during combat. The number grows as each Beast is summoned.',
      },
      {
        category: 'Balance',
        text: 'Avenge now counts one fight at a time. Leftover progress no longer carries into the next fight.',
        details: [
          'An Avenge (4) needs 4 of your minions to die in the same fight. 3 deaths in one fight and 1 in the next no longer trigger it.',
          'This fixes the hero Avenges the Ancient of Death adds, which were keeping one count across the Shop and every fight.',
          'Those Avenges still count minions that die in the Shop. That count ends when the fight starts, and each fight starts from 0.',
          'Effects worded "When X friendly minions die" are not Avenges. They still keep their count between turns.',
        ],
      },
      {
        category: 'Systems',
        text: 'Gambler with the Ancient of Death: the Dice lock now drops during the fight, the moment its Avenge triggers.',
        details: [
          'The lock number on the hero power, the locked line under the hero name and the power text all update as the Avenge fires.',
          'The number you see when the fight ends is the number you keep.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectators can no longer press the End Turn gem, Freeze, Refresh or Tier up on the game they are watching.',
        details: [
          'Before, a spectator could press the gem after a fight and their own screen left the fight early, even after the player was knocked out.',
          'The same holds while watching a replay or your Duos teammate.',
          'When the player you are watching is knocked out, their last fight stays up, then the game closes with their place as before.',
        ],
      },
      {
        category: 'Systems',
        text: 'The end of a fight and the trip back to the Shop are smoother.',
        details: [
          'The game no longer freezes for a moment as a fight ends. It was reloading the pictures for the trip back to the Shop every round.',
          'The dive through the Shop door no longer stutters as it starts.',
          'Nothing looks different. This is speed only, on desktop.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Rise, Flurry, Execute and Rebirth effects on minions are much lighter to draw, so boards full of them no longer slow the game down.',
        details: [
          'Each effect is now one picture made from the original effect, instead of dozens of moving pieces per minion.',
          'They should look the same as before. Tell us if one looks different.',
          'Phones still use the original effects for now.',
        ],
      },
      {
        category: 'Systems',
        text: 'The crystal fuse at the end of a turn costs far less to draw, and buying, selling and rolling no longer redraw the player rail. Nothing looks different.',
      },
      {
        category: 'Systems',
        text: 'Glowing effects cost far less to draw, most of all when a whole board is buffed at once.',
        details: [
          'A buff that flies to every minion on your board no longer slows the Shop while its trails are in flight.',
          'Strike bursts, the 5,000 stat rings and other glowing sparks are lighter in long fights.',
          'These effects look the same as before.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fights run smoother, most of all late in the game with big boards and big numbers.',
        details: [
          'A minion dying or a spell being cast mid-fight no longer redraws every card on the board.',
          'A rolling stat number now redraws only its own badge, not the whole card.',
          'Long fights no longer get heavier as they go on.',
          'Nothing looks or plays differently.',
        ],
      },
      {
        category: 'Systems',
        text: 'Mech and Spirit have new tribe colors that match the gems on their card frames.',
        details: [
          'Mech is now indigo instead of sky blue.',
          'Spirit is now copper orange instead of pale peach.',
        ],
      },
      {
        category: 'Systems',
        text: 'Playing very fast on a big engine board is smoother. Stat numbers land at once and effects keep pace with you instead of piling up.',
        details: [
          'This applies when you make three or more moves a second in the Shop: buying, playing, selling, casting, refreshing.',
          'Stat numbers show their new value at once with one pop. They used to roll, and on a fast turn they fell seconds behind.',
          'Buff effects from your earlier moves that have not started yet are skipped. Effects already playing finish.',
          'A minion shows one copy of an effect at a time. Effects play a little faster and lighter the faster you go.',
          'A card added to your hand appears at once, ready to grab.',
          'At normal speed nothing changes. Your stats and results are the same either way.',
        ],
      },
      {
        category: 'Systems',
        text: 'The shop stays smoother late in the game. Buying, selling, playing a card or refreshing no longer redraws every card on screen.',
        details: [
          'Each card in the shop and on your board is now drawn once and then only moved.',
          'A stat change redraws that one card, not its neighbours.',
          'Your hand is drawn on its own, apart from the rest of the screen.',
          'Nothing looks different.',
        ],
      },
      {
        category: 'Balance',
        text: 'Midas with the Ancient of War now reads: Start of Combat: give a friendly minion Ward for every Gilded minion you control.',
        details: [
          'It counts the Gilded minions on your own board. Enemy Gilded minions no longer matter.',
          'Each Ward goes to a different random friendly minion that does not have Ward yet.',
          'It used to give 2 random friendly minions Ward for each Gilded enemy minion.',
        ],
      },
      {
        category: 'Systems',
        text: 'Game results now show the hero power and the Ancient picked with it, for you and for every player in the lobby.',
        details: [
          'The hero power sits beside the runes under the final board. Hover it to read the power and what its Ancient adds.',
          'Pick a player in the lobby to see their hero power and Ancient.',
          'Lobby tiles show a small Ancient badge on the hero portrait.',
          'Games from before Ancients show the plain hero power.',
        ],
      },
      { category: 'Systems', text: 'When an Ancient awakens, you can now Peek at the board before you choose, like a Discover. Press Return to Ancients to bring the choice back.' },
      { category: 'Systems', text: 'The Ancient choice now sits on the same dark backdrop as the Runeforge, so the Ancients stand out from the board.' },
      {
        category: 'Systems',
        text: 'Reverb sounds, hovering a card and damage numbers all cost less. They look and sound the same.',
        details: [
          'Sounds with reverb now share a few reverb units, so a busy late turn no longer piles them up.',
          'The soft glow around a hovered card is no longer redrawn on every frame.',
          'The shadow under a damage number is no longer redrawn on every frame.',
        ],
      },
    ],
  },
  {
    date: '2026-11-17',
    changes: [
      { category: 'Systems', text: 'Spectating: the players you can switch between now sit in a row along the top. Click one, or press its number. Watching a single player no longer shows an extra name plate.' },
      {
        category: 'Systems',
        text: 'Duos and Versus fights now show your chance to win in the Combat Summary.',
        details: [
          'Versus, Versus group games, Versus Duos and Ranked Duos all show the win, draw and loss chance, plus the typical damage.',
          'In Duos the chance is your team\'s, for both teammates.',
          'Spectators see the same numbers as the player they watch.',
          'In Practice against bots, the typical loss now counts the extra damage bots deal.',
        ],
      },
      {
        category: 'Balance',
        text: 'Three Ancient of Fortune pairings changed: Soren, Gorun and the Auctioneer.',
        details: [
          'Soren: Reclaim becomes "Target a friendly minion to destroy it and gain 1 Gold." No copy comes back.',
          'Gorun: Gold now comes every 4 attacks, down from 5.',
          'Auctioneer: every 2 Shouts you trigger in the Recruit phase give 1 Gold next turn, instead of every Shout. The count carries over between turns, and the power shows how many more you need.',
        ],
      },
      {
        category: 'Systems',
        text: 'Card text that meant the part of your turn where you shop now says "Recruit phase" instead of "in the Shop".',
        details: [
          '"in the Shop" still means the row of cards you can buy.',
          'Changed on: Pack Leader, Archmagus Guel, Last Rites, Crowded Crypt, Gravedigger, Open Grave, the Forsaken Will quest, the Start of Turn, End of Turn and Aura glossary entries, and a tutorial tip.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating Duos: switching players during a fight no longer restarts it, and cards passed mid-fight show as they happen.',
        details: [
          'Switching to another player in the same fight picks up at the same moment, from their side.',
          'In Versus Group, switching to a player in the other fight starts it near where that player is.',
          'A card a teammate passes or gifts during a fight now lands in the watched hand at that moment, with its animation.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hero Select has a new look. Pick a hero tile to read about them, then press Select Hero.',
        details: [
          'Three hero tiles sit at the top. The selected hero shows large below, with their hero power and their Ancients.',
          'Left and Right step through the heroes. Up and Down step through the Ancients.',
          'The re-roll button is on the corner of each tile.',
          'The screen that shows every hero (Practice and Gauntlet) is now a grid of the same tiles. Click a hero to open their card, then press Select Hero. The X, a click outside the card, or Escape closes it.',
          'Phones keep the earlier layout for now.',
        ],
      },
      { category: 'Systems', text: 'New art for Shrieker. Big Spender now flashes once per turn instead of on every Gold spent.' },
      {
        category: 'Systems',
        text: 'Platinum, Diamond and Ascendant now face different opponents. The higher your rank, the stronger the past games you can meet.',
        details: [
          'Platinum: you never meet a past game whose Game strength is above 80 out of 100.',
          'Diamond: you never meet a past game whose Game strength is above 90 out of 100.',
          'Ascendant: you can meet any past game.',
          'Practice set to Platinum follows the Platinum rule.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ancients are here. The ancient gods have awoken.',
        details: [
          'Every game now has an Ancients meter around your hero power. Each Refresh adds 1 point and each combat adds 2. It fills at 16.',
          'When it fills, an Ancient awakens. Choose one of three. It pairs with your hero power for the rest of the game.',
          'There are six Ancients: Death, Fortune, War, Genesis, Time and Bonds. Each one changes every hero in its own way.',
          "You can see every hero's Ancients in the Compendium, and try them in the new Ancients tutorial in Learn.",
          'Ancients are in every mode except the tutorial. Runesmith and Guardian are resting until their Ancients are ready.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ancients that trigger now flash your hero power, the same way runes flash when they go off.',
        details: [
          'It plays every time the Ancient fires, in the Shop, at the start and end of your turn, and in combat.',
          "For example, Warden's Ancient of Fortune flashes each time one of your Wards breaks.",
          'In Duos, Priestess, Magician and Cindy Ancients flash too.',
        ],
      },
      {
        category: 'Systems',
        text: 'New art for 123 Set 2 minions and 23 rune reward cards.',
      },
      {
        category: 'Systems',
        text: "The Compendium's large hero view has a clearer look and a livelier hero power.",
        details: [
          'The hero art is slightly larger and fades more smoothly into the panel.',
          'Health and Armor show the painted medallions.',
          'Hovering the hero power circle makes it and its text spring, with a soft gold glow.',
          'The Ancients are a little larger. The one you are looking at glows in its own colour.',
        ],
      },
      {
        category: 'Balance',
        text: 'Slaughter boosts now work when the killer dies in the same hit.',
        details: [
          'A minion that kills and dies at the same time already triggered its own Slaughter. Now everything that adds to that Slaughter triggers too.',
          'This covers Law of Teeth, War Council, Blood Trail, Feeding Line and Bloodscent.',
          'Bloodscent gives its +4/+4 to the Beast that died, so it keeps the stats for the next fight.',
        ],
      },
      {
        category: 'Systems',
        text: 'Cards that trigger on Gold spent now all read "Every N Gold spent". How they work is unchanged.',
        details: [
          'Coinfire, Tapkeeper, Mountainbond, Billings, Dwarf King Brill and Stardust Peddler.',
          'The runes Overtime, Showcase, Minted Gems, Dragon Hoard, Gold for Grub and Gemspam.',
          "Brackus and Cindy's Ancient of Fortune pairings.",
        ],
      },
      {
        category: 'Systems',
        text: 'Some Ancient of Bonds buffs now start from the minion that set them off.',
        details: [
          'Frank: the buff travels from the sold minion.',
          'Warden: the buff travels from the Ward minion that gained stats.',
          'Midas: the buff travels from the Gilded minion that gained stats.',
          'Drakko: each Drakko now shows its own buff effect, with no tendril.',
          'Albus: still comes from the hero power.',
        ],
      },
      {
        category: 'Systems',
        text: "A fight's last effects now finish before you return to the Shop, at every speed.",
        details: [
          'Avenge buffs and summons, cards added to your hand and Gold gains all play out and show their result first.',
          'Fights with nothing left to show end just as fast as before.',
        ],
      },
    ],
  },
  {
    date: '2026-11-16',
    changes: [
      {
        category: 'Balance',
        text: 'Big Spender now works with everything that counts Gold spent. Each Gold you spend counts twice.',
        details: [
          'Big Spender: "Each Gold you spend counts twice for everything that counts Gold spent." Two copies count it three times.',
          'This now includes cards that count Gold spent this turn: Rope Wrangler, Baby Gastrid, Patch Job and the Rune of Spending.',
          "It also counts for Ancient Wanderer, Indy's recharge, Summit's lock, the Ancient pairings and the Spend Gold quests.",
          'Card texts show the counted number. The Gold you actually pay is unchanged.',
          'Wording: Baby Gastrid, Dragon Hoard, Gold for Grub, Bulk Order and two Ancient pairings now word Gold spent the same way.',
        ],
      },
      {
        category: 'Balance',
        text: 'Cassen reworked: four new commissions, and every finished commission gives +1 max Gold.',
        details: [
          'Shed: Discover a Shop spell. Takes 1 turn.',
          'House: gain 4 Gold. Takes 2 turns.',
          'Bridge: Discover a minion from your Shop Tier. Takes 3 turns.',
          'Castle: upgrading your Shop costs 3 less. Takes 3 turns.',
          'At Shop Tier 6 the Castle becomes the Zeppelin: Discover a Tier 7 minion. Takes 2 turns.',
          'You are still offered 3 each turn, but never the same commission twice in a row.',
          'Every commission that finishes also gives you +1 max Gold, for the rest of the game.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ancients test mode: when an Ancient gives your minions stats, a buff trail now flies from your hero power to each one.',
        details: [
          'This happens in the Shop, at Start of Turn, at End of Turn and in combat, the moment the stats land.',
          'Gorun keeps his own Blade Mastery effect.',
        ],
      },
      {
        category: 'Systems',
        text: 'Every hero portrait and hero power picture has been repainted: the same heroes and powers, with cleaner and brighter art.',
      },
      {
        category: 'Systems',
        text: 'Ancients test mode: fixes to several Ancient powers so each one does what its text says.',
        details: [
          'An Ancient now counts what already happened this turn when you awaken it: a hero power you used, minions you bought, spells you cast, minions you archived and progress toward a reward.',
          'Hunch with Bonds: Rubies, Clues and Tower Shield count as targeted spells, so they cast twice.',
          'Hunch with Death: minions that die in the Shop now count toward its Avenge (4).',
          'Indy with Time: an Engraved right-most minion stays Gilded after combat.',
          'Ancient powers with a limit per combat or per turn now show how many are left, and count down during combat.',
          'Power texts now show the real numbers, Chronos included, and say Shop tier everywhere.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: passing to a teammate with a full hand now works. The card waits and joins their hand as soon as they have room.',
        details: [
          'Before, a pass to a full hand was refused and came back to you.',
          'Now the pass goes through. You pay for it and every effect of passing happens once.',
          'Their portrait shows how many cards are waiting. Yours says their hand is full and the card waits for room.',
          'Waiting cards join their hand in the order they were passed.',
          'A pass can still come back for other reasons, like the round limit or an away teammate. Then anything the pass gave you is taken back too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Learn has a new lesson: Ancients. A two minute game that shows you how an Ancient awakens and how to use it.',
        details: [
          'You start mid game as Warden with a board of Dragons and the Ancient meter almost full.',
          'Refresh twice to awaken it, pick an Ancient, use it, then win the fight.',
          'When Ancients go live, you will be offered the lesson once on the main menu. It stays in Learn after that.',
        ],
      },
      {
        category: 'Systems',
        text: 'The last hit of a fight now finishes all of its effects, just like any other hit.',
        details: [
          'Ancients test mode: Flash with Ancient of War now gives its copy when the hit that reaches 400 damage also kills the last enemy. It copies the minion that hit just killed, and no use is spent without a copy.',
          'Every effect set off by the final kill or death still happens before the fight ends.',
        ],
      },
      {
        category: 'Systems',
        text: 'Game strength is measured more sharply, and games that ended early are never opponents.',
        details: [
          'Each board is now tested against 40 real boards of its round, four fights each (it was 30 boards, two fights), including more of the very strongest, so strong boards are told apart better.',
          'A past game is ranked every round with the board it would really put in front of you. If it was knocked out early, its last board is tested against the later rounds too.',
          'Your Game strength and round percentiles are measured against the 250 most recent games, so the numbers can shift from what you saw before. Being knocked out early never lowers your Game strength.',
          'A past game that ended before round 7 is never used as an opponent.',
          'Bronze, Silver and Gold: you only meet past games that have been fully measured.',
          'At the end of a ranked game, Continue is greyed out for a moment under "Calculating Score" while your game is measured. A bar shows the progress, and it never takes more than 5 seconds.',
        ],
      },
      {
        category: 'Systems',
        text: 'Bronze, Silver and Gold: you no longer meet a past game that had one runaway board, even if the rest of that game was ordinary.',
        details: [
          'Every past game now has a peak: its best board from round 4 on, ranked against the other boards of that round.',
          'A past game whose peak ranks above 90 out of 100 is never an opponent in Bronze, Silver or Gold. Practice set to one of those ranks follows the same rule.',
        ],
      },
      {
        category: 'Systems',
        text: 'Opponents: more variety at every table, and fewer stacked tables at the top ranks.',
        details: [
          'You now meet at most 2 past games from the same player in one game, your own included (it was 4). A third appears only when there are not enough players to fill the table.',
          'A table holds at most two opponents with a Game strength of 90 or more, and at most two in the 80s.',
          'Platinum, Diamond and Ascendant all draw opponents the same way: no rank is given stronger opponents on purpose.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ancients fixes: a hero power you gain after the pick now works as its text says, every Refresh effect counts, and more counters tick during combat.',
        details: [
          'A hero power gained after you pick your Ancient (Power Shifter) now gets that pairing in full: its cost, its uses each turn, passive or not, and its starting values.',
          "Grand Larceny, Sigil of Kinship, Spell Cart, Membrance's power and Gorr's End of Turn refresh now count as a Refresh for the Ancient meter and for Refresh pairings.",
          'Drakko, Emerald Warden and Gorun Ancient counters now update the moment they change in combat.',
          'Cindy with the Ancient of Fortune: a refresh earned before you use Golden Gratitude is kept for after your next use.',
          'Mimic: continuing a saved game no longer offers the power pick a second time.',
        ],
      },
      {
        category: 'Systems',
        text: 'Discover cards now show what you will get. A keyword, Gilded or stat change your pick gains is already on the card you see.',
        details: [
          'Ancients test mode: Keshi with Ancient of War now gives its random keyword only to minions from Keshi’s Crown’s rewards, not every Triple Reward.',
          'That keyword is rolled when the Discover opens and shown on each option. The one you take gets exactly that keyword.',
          'Also shown on the offer: a Gilded Discover, Rising Echoes and other keyword grants, Second Path stats, and Ancient grants from Quillen, Disco Dan, Underdweller and Albus.',
          'A granted Critical Strike or Engraved now shows in the card text, like a granted Rise.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: a big review pass. 59 Ancient powers across 34 heroes are reworked or retuned.',
        details: [
          'New effects for Auctioneer, Brackus, Braum, Cassen, Darah, Flash, Gambler, Hunch, Juggler, Membrance, Nadja, Pete, Priestess, Quillen, Rascal, Re-Pete and Warden, among others.',
          'Number changes, for example: Gildmaster Death is now Avenge (17), Frantic Frank War is Pummel (300), Juggler Coins give 2 Gold, Xerox pairs give 3 Gold.',
          'New limits: Gorun Death works twice per turn, Emerald Warden Death once per turn, Lord of the Risen Genesis makes at most 3 extra copies per combat.',
          'Each Ancient power card shows its new text in game.',
        ],
      },
      {
        category: 'Systems',
        text: 'Compendium: hero tiles are larger and show what each Ancient does for that hero.',
        details: [
          'Each hero shows six Ancient medallions under its hero power. Pick one to read its text for that hero.',
          'The large hero view has the same medallions. Press Up or Down to step through the Ancients, and Left or Right to step through heroes.',
          'Ancients are a preview. Some heroes do not have every Ancient written yet.',
        ],
      },
      {
        category: 'Systems',
        text: 'Match History: the Shop buffs button is now a Show Buffs button. It shows every buff you had when the game ended.',
        details: [
          'It lists the same buffs as the Buffs panel you open from your hero portrait in a game: Spell power, Ruby power, Auras, Shop Stats, Max Gold and the rest.',
          'The biggest buff is listed first.',
          'Games played before this update show only the buffs they saved.',
        ],
      },
    ],
  },
  {
    date: '2026-11-15',
    changes: [
      {
        category: 'Systems',
        text: 'New Legendary hero attack: Void. Your hero throws dark orbs that drag light into them.',
        details: [
          'Small hits throw one dark orb with a bright rim. Bigger hits throw two, then five.',
          'The biggest hits and knockouts pull the orbs into a black hole over the enemy hero. It drags both heroes toward it, collapses to a point and blasts outward.',
          'Found in crates. Equip it in the Collection.',
        ],
      },
      {
        category: 'Systems',
        text: 'Minion art is 5% larger inside its frame, so the straight bottom edge of the picture no longer shows.',
      },
      {
        category: 'Balance',
        text: 'Opponents are now drawn from the 250 most recently played games, so you stop meeting boards built before recent balance changes.',
        details: [
          'Each new game played pushes the oldest one out of the pool.',
          'Opponent strength and the rank brackets are measured among those 250 games.',
          'A game you already started keeps its opponents.',
        ],
      },
      {
        category: 'Systems',
        text: '248 runes have new art.',
        details: [
          'Each rune is now a polished gem in a carved setting made to match it.',
          'What the runes do has not changed.',
        ],
      },
      {
        category: 'Balance',
        text: 'Cinderchef now feeds on Shop spells, and Earthbreaker gives your Dragons more Health.',
        details: [
          'Cinderchef: Rally now gains +1/+1 for each Shop spell cast this turn (Gilded: +2/+2 for each). With no Shop spell cast, it gains nothing.',
          'Cinderchef counts Shop spells cast during combat the moment they land, and its text shows its current gain.',
          'Rubies, Clues and other Gifts are not Shop spells, so they do not count.',
          'Earthbreaker: now gives your Dragons +2/+2 per Shop spell (was +2/+1). Gilded: +4/+4.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune changes: Grudge, Hazard Pay, Collections and Drunk Shopkeeper are stronger.',
        details: [
          'Grudge now costs 0 and gives you 10 Armor when you take it. After you lose a combat, it still lets you Discover a minion from the Tier above your Shop.',
          'Hazard Pay gives you 5 Armor when you take it. After you lose a combat, you now gain 4 Gold and 2 free Refreshes.',
          'Collections: selling a Demon now gives Shop minions +3/+2 permanently, up from +2/+2.',
          'Drunk Shopkeeper: each Ale you cast now gives Shop minions +2/+2 permanently, up from +1/+1. Minions that show up in the Shop later get it too.',
        ],
      },
      {
        category: 'Systems',
        text: 'The announcer no longer hints at who will win a fight before it plays.',
        details: [
          'Removed the two start-of-combat lines that spoke about your chances ("The odds are against you." and "This should be comfortable.").',
          'The lines for winning or losing against the odds still play, after the fight is over.',
          'Start-of-combat lines now come in 3 seconds after the fight begins (was 1.6).',
        ],
      },
      {
        category: 'Systems',
        text: 'The announcer has eight new lines for the final two.',
        details: ['Four for when only you and one other player are left, and four for the start of the last fight.'],
      },
      {
        category: 'Systems',
        text: 'The announcer now counts the players left correctly.',
        details: [
          'It used to say "Only three remain" when five players were left, and then nothing at three. Five and three now each have their own lines.',
          'The final four lines only play when exactly four players are left.',
        ],
      },
      {
        category: 'Systems',
        text: 'The announcer has 50 new lines, in every announcer voice.',
        details: ['41 moments that only ever had one line now have two or three: close wins and losses, streaks ending, big hits, selling sprees, rune re-rolls and more.'],
      },
      {
        category: 'Systems',
        text: 'The announcer repeats itself less and talks a little less often.',
        details: [
          'Lines are now dealt like a shuffled deck that carries over between games: you hear every line for a moment before any of them comes back.',
          'The quiet gap between two announcer lines is now 15 seconds (was 12). Big moments, like fight results, knockouts and triples, only wait 10.',
        ],
      },
      {
        category: 'Systems',
        text: 'The announcer cleaned up its language.',
        details: ['Removed 15 lines with strong or out-of-place language, in every announcer voice: 6 game start lines, 6 low on time warnings, and one each from Ale casts, entering combat and knockouts.'],
      },
    ],
  },
  {
    date: '2026-11-14',
    changes: [
      {
        category: 'Balance',
        text: 'Kennelmaster reworked: When you summon a Beast, give it +1 Attack. Avenge (4): Improve this by +1 Attack.',
        details: [
          'Kennelmaster is now a 1/3. It is no longer a Start of Combat card.',
          'In the Shop, a Beast you play or summon keeps the buff. In combat, a Beast summoned mid-fight gets it for that fight.',
          'Each Avenge improvement is permanent and works right away, even mid-fight. Gilded gives +2 and improves by +2.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: Cindy now has all six Ancient powers written.',
        details: [
          'Ancients are not in Versus Duos or Ranked Duos yet. These are built and waiting.',
          'Death: Avenge (15) gives your teammate a Goldcrafter. Fortune: spending 40 Gold refreshes Golden Gratitude. War: Start of Combat, your left-most minion is Gilded.',
          "Genesis: your teammate's minion is Gilded too. Time: you and your teammate each get a Goldcrafter next turn. Bonds: the two copies are Linked, and when one gains stats, the other does too.",
        ],
      },
      {
        category: 'Balance',
        text: 'New Duos hero: Cindy. Golden Gratitude: the next minion your teammate buys gives you a Gilded copy of it. Once per game.',
        details: [
          'Cindy has 30 Health and 10 Armor. Her power costs 0 and can be used once per game.',
          'After you use it, it waits, across turns if needed, for your teammate to buy a minion. Spells do not count.',
          'You get a plain Gilded copy of that minion. Your teammate keeps the one they bought.',
          'While it waits, your teammate sees a golden glow on your portrait.',
          'Only in Versus Duos and Ranked Duos.',
        ],
      },
      {
        category: 'Balance',
        text: "Ales buff a little less: Champion's Ale gives +5/+5, Defensive Ale +3 Health and Bloody Ale +3 Attack.",
        details: ['Each was 1 higher. This balances the stronger Edward Keg-hands.'],
      },
      {
        category: 'Balance',
        text: 'Edward Keg-hands reworked: Dwarven Ales you cast from hand now have double effect, instead of casting twice.',
        details: [
          'The Ale is cast once, with its numbers doubled (tripled with a Gilded Edward).',
          "With Edward: Golden Ale gives 4 Gold. Champion's Ale gives +10/+10. Defensive and Bloody Ale give 3 random minions +6. Reinforcing Ale gets 2 minions.",
          'Only the best Edward counts. More copies add nothing.',
          'Ales cast by runes, minions or other effects are not doubled.',
          'An Ale in your hand shows its doubled numbers while Edward is on your board.',
        ],
      },
      {
        category: 'Balance',
        text: 'Vaultkeeper is back to its old form: gain +2/+2 whenever you play a Dragon, improving +2/+2 for every 4 spells cast this game.',
        details: [
          'Vaultkeeper is a Dragon again (no longer a Dwarf). Tier 6, 6/10.',
          'Gilded: +4/+4, improving +4/+4.',
          'The card shows its current gain and how many spells until the next step.',
        ],
      },
      { category: 'Systems', text: 'New art for 63 runes, including Ornate Clock, Epic Forge, Fury and Top Shelf.' },
      {
        category: 'Balance',
        text: 'Underdweller: Soulkeeper now counts every death from last combat.',
        details: [
          'A minion that died and then Rose still counts.',
          'A minion that died twice is twice as likely to be offered.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Set 2 Dragon Epic rune: Sequencing. When you cast 3 different spells, get a copy of the first one.',
        details: [
          'Sequencing (Dragon, Epic, 3 Gold): every different spell you cast joins the sequence. Casting one that is already in it does nothing.',
          'The third different spell gives you a copy of the first one, then the sequence starts over. It repeats all game.',
          'It counts spells cast in the Shop, at End of Turn and in combat, and one sequence carries between them. A copy earned in combat goes to your hand right away.',
          'The rune shows the spells in your sequence so far and how many more you need.',
          'Gifts never count. Two copies of the rune give two copies.',
        ],
      },
      {
        category: 'Balance',
        text: 'Drunk Shopkeeper now buffs your Shop for the rest of the game. Each Ale you cast adds +1/+1.',
        details: [
          'Minions that arrive in your Shop later, after a Refresh or on a new turn, have the bonus too.',
          'It used to buff only the minions in your Shop at the time.',
          'The rune shows the total it has added so far.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Set 2 Epic rune: Spell Appetite.',
        details: [
          'Spell Appetite (Epic, Demon, 3 Gold): when you cast a spell, a random Demon on your board consumes a random minion in your Shop.',
          'Rubies are spells, so they count too.',
          'With no Demon or no Shop minion, nothing happens.',
        ],
      },
    ],
  },
  {
    date: '2026-11-13',
    changes: [
      { category: 'Balance', text: 'Seasoned Ledger now improves by +1/+1 after every minion you play (was every 5).' },
      {
        category: 'Balance',
        text: 'Three new Set 2 runes: Gold for Grub, End of Quarter and Drunk Shopkeeper.',
        details: [
          'Gold for Grub (Demon, 4 Gold): every 7 Gold you spend, a random Demon on your board consumes a random minion in your Shop. Leftover Gold carries over, and Big Spender counts it twice.',
          'Gold for Grub with no Demon or no Shop minion: the Gold still counts, but nothing is eaten.',
          'End of Quarter (3 Gold): every card that enters your Shop, spells included, has a 30% chance to cost 1 less. It stacks with other discounts, and a frozen card keeps its discount.',
          'Two copies of End of Quarter roll separately, so a card can cost up to 2 less.',
          'Drunk Shopkeeper (Dwarf, 2 Gold): each Ale you cast gives the minions in your Shop +1/+1 permanently. Cards that arrive later do not get it, and a frozen card keeps it.',
        ],
      },
      { category: 'Systems', text: 'New art for 57 spells, including Dragonflame, Golden Touch, Clue and four of the Ales.' },
      { category: 'Systems', text: 'A new Ancient minion skin in chests: Dad Kobebe, for Kobebes.' },
      { category: 'Systems', text: 'When you are given an item directly, a pop-up now tells you the next time the game loads.' },
      { category: 'Systems', text: 'Inspecting a rune in the Compendium now lines the rune and the cards it gives up side by side, centred, with no overlap.' },
      {
        category: 'Balance',
        text: 'Hellfire and Wildfire are reworked. Hellfire, Pitchforks and Imp Legion now count as Demon damage, and Wildfire turns your kills into one big hit.',
        details: [
          'Hellfire: the Demon that attacks or dies deals the damage, so every hit that lands counts as Demon damage. Rad Rachel, Impossible Todd, Ruinous Lord and Rune of Ruins react to each hit.',
          "Wildfire: when one of your minions kills an enemy, that enemy's Attack is dealt as damage to a random enemy minion. 3 times per combat.",
          'Wildfire no longer chains off its own damage.',
          'Pitchforks and Imp Legion: the Imp deals the damage, so every hit that lands counts as Demon damage too, and a kill they make counts for Wildfire.',
        ],
      },
      {
        category: 'Systems',
        text: 'Pitchforks, Imp Legion, Hellfire, Wildfire and Mirror Sheen now throw fel spikes at the enemies they hit, and the damage lands as the spikes connect.',
      },
      {
        category: 'Balance',
        text: 'Hellfire and Wildfire are reworked. Hellfire now counts as Demon damage, and Wildfire turns your kills into one big hit.',
        details: [
          'Hellfire: the Demon that attacks or dies deals the damage, so every hit that lands counts as Demon damage. Rad Rachel, Impossible Todd, Ruinous Lord and Rune of Ruins react to each hit.',
          "Wildfire: when one of your minions kills an enemy, that enemy's Attack is dealt as damage to a random enemy minion. 3 times per combat.",
          'Wildfire no longer chains off its own damage.',
        ],
      },
      {
        category: 'Systems',
        text: 'Taunt given to a minion by a spell, a hero power or a rune now arrives on a beam of its own, and the shield frame appears as it lands.',
      },
      {
        category: 'Balance',
        text: 'Traveling Salesman now offers a Golden minion when it is the only copy you control. It used to leave Golden minions out.',
      },
      {
        category: 'Systems',
        text: 'Shop Madness now shows each eaten or bought Shop minion being replaced in its slot as it happens, and Demons that eat at End of Turn gain their stats one bite at a time.',
      },
      {
        category: 'Systems',
        text: 'Critical Strike given by a spell, a hero power or a rune now arrives on a beam of its own, in the Shop and in combat.',
      },
      {
        category: 'Systems',
        text: 'Minions no longer light up under the pointer while you pick a target for a card effect, the same as when you aim a spell.',
      },
      {
        category: 'Systems',
        text: 'Flurry now arrives on a beam of its own, with a gust of air and a flurry of blade swings. Runic Beetle sends it to the Beast he picks, and a spell, a hero power or a rune sends it the same way as Rise, Execute and Ward.',
      },
      {
        category: 'Systems',
        text: 'Card and rune text now names the Golden Monkey correctly. It used to read "Gilded Monkey", a card that does not exist.',
        details: [
          'Any card, rune or quest with "Golden" in its name keeps its name in text: Golden Monkey, Golden Ruby, Golden Touch, Golden Ale, Golden Splinter, Golden Handshake and The Golden Ledger.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 2 gets 43 new runes. Look for them in the Runeforge: 25 Basic and 18 Epic, for every tribe and for any board.',
        details: [
          'Basic: Piggy Bank, Hazard Pay, Second Opinion, Shield Wall, Shatterproof, Warm-Up, Golden Handshake, Late Bloomer, Loyal Customer, Shop Madness, Golden Monkey.',
          "Basic: Deep Pockets, Rowdy Crowd, Bloodscent, Last Howl, Trophy Hunter, Pitchforks, Imp Legion, Guel's Apprentice, Collections, Flamekeeper, Hatchling Roost, Dragon Hoard, Ruby Dust, Rough Cut.",
          'Epic: Top Shelf, Double Bill, Bulwark Line, Wholesale, Grudge, Bastion, Mirror Sheen.',
          "Epic: Big Spender, Royal Treasury, Feral Return, Pack Tactics, Blood Frenzy, Hellfire, Wildfire, Elder's Voice, Vein Finder, Gem Rain, Iggy Iggy.",
        ],
      },
      {
        category: 'Systems',
        text: 'Eight new hero attacks are in crates. Equip one in the Collection to change how your hero strikes.',
        details: [
          'Checkmate (Epic): chess pieces move by their own rules and take the enemy hero.',
          'Grand Finale (Epic): fireworks, ending in one huge shell over the enemy hero.',
          'Fourth Wall (Epic): the screen is a pane of glass, and the hit breaks it.',
          'Top Rope (Legendary): the two heroes wrestle, all the way to a three count.',
          'Flawless (Legendary): a fighting game combo, with a counter that ends on the real damage.',
          'Warhost (Ancient): an army of tiny soldiers. It has its own knockout version.',
          'The Reaping (Ancient): the scythe cuts the colour out of the enemy hero.',
          'Written in the Stars (Ancient): constellations come alive and strike.',
        ],
      },
    ],
  },
  {
    date: '2026-11-12',
    changes: [
      {
        category: 'Balance',
        text: 'Magician: the Magic Hat now fires on your third buy. Your teammate gets a copy of a random one of those three cards.',
        details: [
          'It used to take 5 buys, and then copy the next card you bought.',
          'Minions and spells can both come out of the hat. Each of the three cards has the same chance.',
          'The copy is the card as you bought it. You keep all three, and what you do with them later does not change the copy.',
          'The copy now rises out of the Magic Hat, so you can see which card was picked, and flies to your teammate from there.',
          'Still at most 2 copies per turn. After that your buys fill the hat up to 3, and it sends on your first buy next turn.',
          'The power shows its count out of 3, and glows when your next buy will send a copy.',
          'Magician now says one of five lines when the hat sends a copy. Your teammate hears it too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Raven and Tort now send a beam to the Beast they give Execute, and its Execute appears when the beam lands. Raven does the same when his Rally triggers at End of Turn.',
      },
      {
        category: 'Systems',
        text: 'A minion that is given Execute now shows the red Execute dagger on its medallion.',
      },
      {
        category: 'Systems',
        text: 'Mumi, Wolvie, Anubis, Gravewarden and Runic Beetle now send a ghostly beam to each minion they give Rise, in combat and in the Shop. The Rise appears when the beam lands, and several at once go out one after another.',
      },
      {
        category: 'Systems',
        text: 'Rise, Execute and Ward given by a spell, a hero power or a rune now arrive on a beam too: from your pointer for an aimed spell, from your hero portrait for any other spell, from the hero power for Lord of the Risen, and from the rune itself for a rune.',
      },
      {
        category: 'Systems',
        text: 'Gasket\'s Rally has a new look and sound: his cannon belches as the Rally medallion flashes, then a burst of gas rolls across the board as the damage lands.',
      },
      { category: 'Systems', text: 'Duos fights now show whoever is fighting. The left portrait, the runes and the hand are the player whose board is up; the other player waits in the teammate spot, and the two slide to swap places. A player whose board has fallen is greyed out.' },
      { category: 'Systems', text: 'Three Priestess hero skins in chests: Hand Drawn Priestess, Minecraft Priestess and Priestess Sweeney.' },
      { category: 'Systems', text: 'More of the 8 Bit set in chests: six 8 Bit portrait frames (Cyber, Electric, Jade Energy, Pearl, Ruby and Water) and the 8 Bit Wrangler skin.' },
      { category: 'Systems', text: 'The 8 Bit set arrives in chests: seven 8 Bit card plates (Storm, Flame, Void, Arcane, Earth, Frost and Standard) and 8 Bit skins for Beggy, Dawnclaw, Orin, Echohorn and Sylus.' },
      { category: 'Systems', text: 'Four more minion skins in chests: Storybook Beggy, Graffiti Scrapper, Blown Glass Yazzus and Retro Boulderdash.' },
      { category: 'Systems', text: 'Duos: a teammate’s board stepping in is cleaner. Minions drop into place with a small bounce and a soft landing sound each, the ring and the dark shadow are gone, and the pause before they arrive is shorter.' },
      { category: 'Systems', text: 'Five more minion skins in chests: three for Yazzus, one for Salvatore McKlusky and one for Uron.' },
    ],
  },
  {
    date: '2026-11-11',
    changes: [
      {
        category: 'Systems',
        text: 'Gem Sage now gives its random Ruby during combat, the moment you win a Ruby, instead of after the fight.',
        details: [
          'A Gem Sage that has died in the fight gives nothing for Rubies won after its death.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: when a teammate’s board steps in, its minions now drop cleanly into their slots instead of sliding in from the side.',
      },
      {
        category: 'Systems',
        text: 'Rubies look and sound new. A Ruby landing shatters into shards with a ringing sound, and when your Rubies get stronger you now see a dagger or heart with the amount gained.',
        details: [
          'When your Rubies gain Attack or Health, a gem effect plays on the card that caused it, and a dagger (Attack) or heart (Health) floats up beside the amount.',
          'That moment has its own sound: a whoosh and a pickaxe strike. The usual Shout sound no longer plays over it.',
          'The Ruby landing sound has a short echo and its pitch varies a little each time.',
          'A Ruby that gives Ward (Warding Ruby on a Kobold) now plays the Ward sound just after the gem, so you hear both.',
          'Rubies no longer play the generic spell burst on their target.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fifty-five more minion skins in chests, for the Demons, Neutrals and Dragons that had none.',
        details: [
          'Among them: Baby Voicekeeper (Ancient), Cookie Chomper, DJ Conductor, Purple Reign Orivax, Lich Grobbus and Double O Agent.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fifty-eight new minion skins in chests, for Kobolds, Dwarves and Dragons that had none.',
        details: [
          'Among them: Mecha Boulderdash, Toonstar Kobe, Don Brunni, Boxing Brewer, Bubble Mirrorwing and Dunebreaker.',
        ],
      },
      { category: 'Systems', text: 'Eight new titles in chests: Banana, Beastmaster, Dwarven Warlord, Leader of the Pack, Doom, Gem-stoned, Dragonborn and Re-Blarted.' },
      { category: 'Systems', text: 'The chat window can be moved by pressing and holding anywhere in it, not only its top strip.' },
      { category: 'Systems', text: 'Compendium: opening a hero now shows their full portrait beside their Health, Armor and power, with how the power is used and what it costs. Use the arrows or the arrow keys to flip through heroes.' },
    ],
  },
  {
    date: '2026-11-10',
    changes: [
      { category: 'Balance', text: 'Scrollz now makes only the first Shop spell you buy each turn cost 1 less (2 less when Gilded), not every spell. It still adds an extra spell to each Shop. The card shows whether the discount is ready or used this turn.' },
      { category: 'Systems', text: 'The desktop app now checks for updates on the loading screen. It tells you when you are up to date, and when a new version is downloaded you can click to restart and install it right away.' },
      { category: 'Systems', text: 'When a new version is found, the loading screen now waits while it downloads, with its own progress bar, so you can install it before playing. "Not now" skips it.' },
    ],
  },
  {
    date: '2026-11-10',
    label: 'Duos update',
    changes: [
      {
        category: 'Balance',
        text: 'Ancients test mode: Rascal, Gambler, Pete, Foreman Flint and Juggler now have all six Ancient powers.',
        details: [
          'Ancients are only in the Scene Builder test mode for now.',
          'Rascal: a third All In with an Avenge that adds Gold to it, a faster growing All In, a board buff for each Gold it pays, Discovers for each 5 Gold it pays, 4 Gold every turn, and a buff to your outer minions when you spend Gold.',
          'Gambler: an Avenge that shortens the Dice lock, two dice at once, a board buff for each pip, a Gamble on the same roll, a cheaper first minion while Dice is locked, and a Discover of the rolled Tier.',
          'Pete: an Avenge for free Refreshes, a free Refresh for buying the Contrabanana minion, a random keyword on it, two Contrabanana minions, a Contrabanana every 2 Refreshes, and Contrabanana minions of your most common type.',
          'Foreman Flint: an Avenge for Dwarves, a free Dwarf each turn, a Start of Combat buff for your Dwarves, a first Refresh full of Dwarves, an End of Turn buff for each Dwarf bought, and a buff to your other Dwarves when you buy one.',
          'Juggler: an Avenge for Carnival Coins, 3 Gold Coins, Coins that improve as you cast them, a Coin every 2 buys, Coins for your first 2 buys each turn, and double counting for your most common type.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: Kindness, Merrin, Emissary and Emerald Warden now have all six Ancient powers.',
        details: [
          'Ancients are only in the Scene Builder test mode for now.',
          'Kindness: a Grave Invitation or a Champion\'s Regalia with every Great Presence, 2 Royal Allowances, two Gift picks, 2 Shop spells each End of Turn, and Gifts that also land on a neighbour.',
          'Merrin: an Avenge that gets a Shop spell, a free Pocket Magic twice a turn, Pocket Magic spells that cast twice, a spell Discover, a recharge every 3 spells, and +3/+4 to a minion of each type per spell.',
          'Emissary: an Avenge that triggers United Front, a free first Shop spell each turn, United Front twice, a Shop spell every 5 spells, United Front at End of Turn for good, and United Front on every minion.',
          'Emerald Warden: an Avenge that gets a minion of your Tier, 2 Gold minions of your Tier, a Tier 6 Vanguard button (Waking Rift, a Tier 7 Discover, or a minion of your top type), and a minion of your Tier each End of Turn.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos fixes: on a phone, one tap on "Back to your board" now brings you back, and your teammate portrait shows their hero. Several Duos screens and texts were corrected.',
        details: [
          'Phones: a tap on "Back to your board" no longer puts you straight back on your teammate\'s board.',
          'Phones: the teammate portrait shows the hero inside its ring. It was an empty ring.',
          'Phones: the Guides, Compendium and Settings buttons now sit against the right edge of the screen, in every mode.',
          'Phones: the teammate portrait sits just left of those buttons.',
          'Phones: your hero name and your Health plate no longer overlap. The name sits just above the Health plate.',
          'Concede now says what it costs in the mode you are in. In Versus Duos your whole team goes out. In Ranked Duos you leave for good and your teammate plays on.',
          'The Pass keyword text is correct: you can pass a Gilded minion from your hand. Only spells that pass cannot target one.',
          'Party screen: the mode description is no longer drawn on top of your team name.',
          'Tag-team fights: your teammate\'s portrait now sits whole on screen at the top left of your hero, clear of your hero\'s face and name.',
          'Hero select: your teammate\'s choices are titled "Your Teammate\'s Heroes", and the screen no longer shifts when you swap between their heroes and yours.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus and Duos handle a bad connection better: a short drop no longer costs you the round, and the game now tells you when you are reconnecting.',
        details: [
          'Ranked Duos: a drop of a few seconds no longer counts as being away. Your teammate ending the turn waits for you for up to 12 seconds.',
          'If you are away when a round closes, your side fights with your newest board, not the one from the turn before.',
          'A small "Reconnecting" notice shows when your own connection drops, then "Connection lost" with what happens next.',
          'Opening the game in a second tab or window now says so in the first one, with Play here and Back to menu.',
          'A card passed to a teammate who dropped comes back to you with its Gold if they do not return.',
          'Coming back to the game from another app or tab reconnects faster.',
          'A Ranked Duos rating that is slow to save now says it is still saving.',
        ],
      },
      { category: 'Systems', text: 'Fixed: in Duos, holding Tab to peek at your teammate no longer opens the Compendium at the same time.' },
      { category: 'Systems', text: 'Fixed: in Duos, the "You" badge on the rail stays on your own plate while you watch your teammate.' },
      {
        category: 'Systems',
        text: 'Duos fights and team moments now have their own sounds and effects.',
        details: [
          'When a board falls and your teammate tags in, you hear it and see it. The new board lands with dust, a slam and a shake.',
          'The tag-in now keeps up at 2x speed and when you skip. The new board no longer fights while it is still flying in.',
          'The last 5 seconds before the next shop opens now tick down out loud.',
          'In Ranked Duos, the wait after 0:00 now shows how many seconds are left.',
          'Passing a card has its own sound. Sending and receiving sound different.',
          'The announcer now speaks in Ranked Duos for knockouts, the final fight and your result.',
          'Your team going out and your team result now show both of you together.',
          'Soft sounds were added for viewing your teammate, a teammate joining, and the round locking in.',
        ],
      },
      {
        category: 'Systems',
        text: 'Seven hero powers now tell you when they are about to pay out. Re-Pete, Gorr, Juggler, Pete, Ayse and Drakko glow when your next action, or the end of this turn, fires the power. The counter on Quillen turns gold when the next Archive fills it.',
        details: [
          'Re-Pete glows on the turn Second Hand fires, while it has a card to copy.',
          'Gorr glows at 2 minions bought this turn. Juggler glows at 2 of 3. Ayse glows at 2 of 3 Enchanted cards.',
          'Pete glows when your next refresh is the third one.',
          'Drakko glows at 4 of 5 Shout minions. It stops for good once Drakko joins you.',
          'The glow goes out the moment the power fires. It never shows in combat.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Duos hero: Magician. After you buy 5 cards, the Magic Hat activates. The next card you buy, your teammate gets a copy.',
        details: [
          'Magician starts with 8 Armor and only appears in Versus Duos and Ranked Duos.',
          'Minions and spells bought from the Shop count. The count carries over between turns.',
          'The copy is the card as you bought it, and it is free for both of you. If your teammate\'s hand is full, it waits for room.',
          'The hat sends at most 2 copies per turn. After that your buys still count up to 5, and the hat is active at the start of your next turn.',
          'The power shows its count, and glows while the hat is active.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: Underdweller, Membrance, Gorun and Mimic now have all six Ancient powers.',
        details: [
          'Ancients are only in the Scene Builder test mode for now.',
          'Underdweller: Rise on Soulkeeper Echo minions, a free Soulkeeper, minions that keep what they died with, a spare copy, a copy of the first enemy to fall, and matching copies that grow together.',
          'Membrance: Rise on Memory Echo minions, 2 Gold Memory minions, exact copies for 6 Gold, a spare copy of the first Memory buy, a copy from your last opponent each turn, and Gilded minions that grow when you buy a copy.',
          'Gorun: fallen minions pass on their Attack, Gold for attacking, Blade Mastery Health, Ward and Flurry up front, a Blade Mastery head start, and a bonus that carries to the next attacker.',
          'Mimic: its Ancient powers stay on whatever power it wields. Reclaim, Spoils, United Front and Four Peat as extras, a four option Mimicry you press yourself, and a copy of a fallen minion each turn.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: the two Duos heroes, Priestess and Magician, now have all six Ancient powers written.',
        details: [
          'Ancients are not in Versus Duos or Ranked Duos yet. These are built and waiting.',
          'Priestess: Rise on passed Echo minions, a free Passaria, +2/+2 in combat for each card you passed, a spare copy for 4 Gold, two uses a turn, and +4/+4 for both left-most minions when you pass.',
          'Magician: Rise or Taunt on Echo copies, a cheaper Shop upgrade per copy, shared minions that trade stats in combat, an 8 buy hat that sends a Gilded minion or 3 spells, a copy of a passed card each turn, and no limit each turn.',
        ],
      },
    ],
  },
  {
    date: '2026-11-09',
    changes: [
      {
        category: 'Systems',
        text: 'Selling a minion with a Sell ability now plays a coin effect where you drop it, and so does the sale that cashes the bonus Gold from Quick Sale.',
      },
      {
        category: 'Systems',
        text: 'Beardsley, Vicious and Kennelmaster now bite the Beasts they buff, with a beam from the buffer to each one. Several buffers on one Beast take quick turns.',
      },
      { category: 'Systems', text: 'Fixed: pressing Tab on the main menu opens the Compendium again (it did nothing in the desktop app).' },
      {
        category: 'Systems',
        text: 'Lobby chat has a new look: press Enter (or click the chat button) to open it over the dimmed game, type, and press Enter to send.',
        details: [
          'Enter with nothing typed, Escape, or a click on the game closes it.',
          'Everyone in the chat has their own colour, with their name at the start of each message. A reply\'s quote shows the original speaker in their colour.',
          'The chat button is now a chat icon in the bottom-left corner, just above Friends in a game.',
          'Long messages show as up to three bubbles, and the spectator list makes room for them so every bubble stays beside its speaker.',
          'Emotes are off in the lobby chat for now.',
        ],
      },
      { category: 'Systems', text: 'Right-click the chat button, or press Mute chat in the chat, to mute chat bubbles and their sounds. Do it again to unmute.' },
      { category: 'Systems', text: 'Hero select: the navy fade behind the hover Health and Armor is level, fits inside the gold frame and reaches a little lower.' },
      { category: 'Systems', text: 'Fixed: the hero you pick keeps its name, Health and power on the banner until it turns into the portrait.' },
      { category: 'Systems', text: 'Hero select: the picked hero\'s portrait always fills its ring, with no gap, and the name banner stops at the circle.' },
      { category: 'Systems', text: 'Fixed: the "update downloaded" notice now always shows under START on the main screen, and stays until you close the game.' },
    ],
  },
  {
    date: '2026-11-08',
    changes: [
      { category: 'Systems', text: 'Hero select: on a hover, the top of the Hero Power art fades from navy so the Health and Armor are easy to read.' },
      { category: 'Systems', text: 'Fixed: Attack and Health medallions no longer swell huge when lots of buffs land at once. They still bounce on every change.' },
      { category: 'Systems', text: 'Fixed: End of Turn Ruby and buff animations no longer fly to cards in your hand that they did not change.' },
      { category: 'Systems', text: 'Fixed: Watch in the friends chat window now takes you into your friend\'s game.' },
      { category: 'Systems', text: 'The "update downloaded" notice is bigger and sits under the START button.' },
      { category: 'Systems', text: 'Match History: a Shop buffs button shows the buffs your Shop minions were getting when the game ended, and where they came from.' },
      { category: 'Systems', text: 'Settings has a Save and Quit Match button in a game, right above Quit game. Press it twice to save and return to the menu.' },
      { category: 'Systems', text: 'Hero select: hovering a hero still shows its Health and Armor at the top of the banner.' },
      { category: 'Systems', text: 'Collection: the New tab glows green while the category you are viewing has something new.' },
      { category: 'Systems', text: 'Every page now opens on its first tab: Play on Ranked, the Compendium on Cards, Career on Match History.' },
      { category: 'Systems', text: 'Press Escape on any screen to open Settings, in a game too; press it again to close it. Anything already open closes first.' },
      { category: 'Systems', text: 'The Friends button glows green when a friend is online, and a green bubble shows how many messages you have unread.' },
      { category: 'Systems', text: 'The Ranked and Duos confirmation now sits centred over the START button.' },
      { category: 'Systems', text: 'Versus Group and Duos: when two players drop at once, one Unpause now covers both, so the game goes on right away.' },
      { category: 'Systems', text: 'Versus: a reconnect that stalls on a weak network is retried after a few seconds instead of leaving your screen frozen.' },
      {
        category: 'Balance',
        text: 'Braum: Investment now pays out after investing 4 (was 5).',
      },
      {
        category: 'Balance',
        text: 'Rune of the Empty Plate: every Consume now counts toward its Shop spell, not only Fodder.',
        details: [
          'A Demon eating a Shop minion counts, so the rune now works with Set 2 Demons.',
          'The Starform eating a Shop minion, a Demon eating the Starform, and a Celestial taking the Starform when you buy it all count.',
          'Progress carries over from turn to turn.',
        ],
      },
    ],
  },
  {
    date: '2026-11-07',
    changes: [
      {
        category: 'Balance',
        text: 'Roomworks: when triggered in combat, it now fires the End of Turn right away instead of when the Shop opens.',
        details: [
          'Works from any combat trigger, like Dawnclaw. It picks a random friendly minion with an End of Turn effect, with its own animation.',
          'Stats from these triggers last for that combat, like other combat triggers. Cards and Gold are yours to keep.',
          'Effects that need the Shop, like Consume or casting Lasso, do nothing in combat.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Collection has a New tab: everything still marked New, in each category.',
        details: [
          'New sits after Show All, Owned and Missing, and works with the rarity filters.',
          'An item you click stays on the New list until you change tab, so nothing jumps away while you look.',
        ],
      },
      {
        category: 'Systems',
        text: 'You can change your name from your own banner on the home screen: open its menu and pick Change name.',
      },
      { category: 'Systems', text: 'Not signed in? A Sign in button now sits at the top right of the menu bar.' },
      { category: 'Systems', text: 'Recent Games: game rows and lobby players make the menu hover and click sounds again.' },
      { category: 'Systems', text: 'Recent Games: a lobby player\x27s gold edge stays sharp over the Game strength blur.' },
    ],
  },
  {
    date: '2026-11-06',
    changes: [
      { category: 'Systems', text: 'Hero select: each hero banner\x27s portrait and text now sit centred on the banner.' },
      { category: 'Systems', text: 'Hero select: each banner now shows just the hero, its Health and Armor, and its Hero Power. Hover a banner to bring the Hero Power forward and read what it does. The difficulty sits above the banner, and the hover glow no longer shows a hard edge.' },
    ],
  },
  {
    date: '2026-11-06',
    label: 'Spectators and Chat',
    changes: [
      {
        category: 'Systems',
        text: 'Spectators now have their own rail in the top left, and game chat shows up in speech bubbles.',
        details: [
          'Spectators sit on a rail in the lobby rail style. A spectator slides out to full size when they type, talk or emote.',
          'Three dots show while someone is typing, then their message appears in a bubble beside them.',
          'Bubbles show beside spectators and hero portraits. Chat mute and the swear filter still apply.',
        ],
      },
    ],
  },
  {
    date: '2026-11-06',
    label: 'Balance Pass',
    changes: [
      {
        category: 'Balance',
        text: 'Minion balance: Portsmith is reworked, and 17 other minions changed.',
        details: [
          'Portsmith: Ward. When a Kobold attacks, cast a permanent Ruby on it. Gilded casts 2.',
          'Geode Guardian: now 2/2. Echo: Summon 2 Gemheart Golems with Taunt and cast 2 Rubies on each.',
          'Gem Carver: now summons 1 Golem. Gilded summons 2.',
          'Dawnclaw: Echo now triggers one adjacent Shout. Gilded triggers both.',
          'Coinfire: now gives +2/+1 for every 6 Gold spent.',
          'Billings: now gives 3 Dwarves +6/+6 for every 10 Gold spent.',
          'Warhorn Captain: now gives +3/+2.',
          'Gangplank: now gives +2/+2.',
          'Blazer: now 3/4.',
          'Ember Whelp: now gains +2/+2.',
          'Kennelmaster: now Avenge (4).',
          'Demon Horse: now gives +2/+3.',
          'Humphry: now gives +3/+3, plus +3/+3 for every other Dragon played this turn.',
          'Roomworks: now Tier 4.',
          'Axeman: now gains +3/+2.',
          'Beardsley: now gives +2/+1 before improving.',
          'Grobbus: now gets 1 Demon.',
        ],
      },
      {
        category: 'Balance',
        text: 'Spell balance: Crest of the Climb and Spell Cart are stronger.',
        details: [
          'Crest of the Climb: now gives +5 Attack or +5 Health.',
          'Spell Cart: the first spell you buy from it costs 1 less.',
        ],
      },
      {
        category: 'Balance',
        text: 'Hero balance: five heroes gain Armor.',
        details: [
          'Ayse: 15 Armor.',
          'Runesmith: 9 Armor.',
          'Gambler: 9 Armor.',
          'Frantic Frank: 10 Armor.',
          'Robin: 5 Armor.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune balance: ten runes changed.',
        details: [
          'Unbroken Vein: now repeats every 2 turns.',
          'Baller: now improves every 3 sales.',
          'Kindling: now gives +3/+4.',
          'Pair: now gets a random Tier 5 and a random Tier 4 minion.',
          'Lasting Cadence: now costs 6 Gold.',
          'Gem Golem: now costs 5 Gold.',
          'War Drum: now costs 4 Gold.',
          'First Round: now costs 3 Gold.',
          'Resonance: now costs 2 Gold.',
          'Bucky: now costs 2 Gold.',
        ],
      },
    ],
  },
  {
    date: '2026-11-05',
    changes: [
      {
        category: 'Systems',
        text: 'A new look for the whole game outside of fights. Your party is now the main screen, with every page one click away in the top bar.',
        details: [
          'Ranked, Versus, Practice, Gauntlet and Learn all start from the party screen. A Versus room is part of that screen too.',
          'Career, Collection, Compendium, Leaderboard, Live Games, Recent Games, Settings and Patch Notes have all been redrawn.',
          'Esc and Back now always close the top thing on screen, one press at a time.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spell cards now show their stat buffs (like +3/+4) in the Shop Spell blue, with a soft glow.',
      },
      {
        category: 'Systems',
        text: 'Fixed: in Duos, cards sent to hand during a fight now show only in the hand of the player who earned them.',
      },
      {
        category: 'Systems',
        text: 'Duos: teammates now take turns fighting first, and the rail shows it. The top player on each team fights first.',
        details: [
          'Round 1 is picked at random. After that the two teammates alternate every round. Nobody can change it.',
          'The two players swap places on the rail when the turn passes.',
          'The plate that named who fights first is gone.',
        ],
      },
    ],
  },
  {
    date: '2026-11-04',
    changes: [
      {
        category: 'Systems',
        text: 'New effects: Chorus Drake, Edward Keg-hands, Lastlight and every Epic minion now show their mechanics as they fire.',
        details: [
          'Chorus Drake bursts musical notes when he Rallies.',
          'Edward Keg-hands lights up whenever an Ale is cast while he is on your board.',
          'Lastlight sends a beam to each minion it gives Ward, and the Ward appears when the beam lands, one fire at a time.',
          'Every minion now plays the Ward-gained effect the moment its Ward appears, whatever gave it.',
          'Epic minions (Drakko, Sylus, Chronos and more) play an effect each time they add an extra trigger.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: in the desktop app, Play Ranked no longer drops you into a lobby of bots. It finds real recorded opponents again.',
      },
      {
        category: 'Systems',
        text: 'Fixed: watching a game no longer occasionally freezes at the start of a fight.',
      },
      {
        category: 'Systems',
        text: 'Your hero power\'s name now sits above the power, so tall hero portraits no longer cover it.',
      },
      {
        category: 'Systems',
        text: 'Ascent now updates itself. The desktop app downloads new versions in the background and installs them the next time you start it.',
        details: [
          'When a download finishes, a small notice tells you it will install next launch. Nothing ever installs in the middle of a game.',
          'After an update, the title screen shows what is new since the last version you played.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: in Duos, reloading mid-turn no longer brings back a minion you passed with Handout, CueBee\'s Pass or Passaria.',
      },
      {
        category: 'Balance',
        text: 'New Duos hero: Priestess. Her power, Passaria, passes a minion to your teammate.',
        details: [
          'Priestess starts with 14 Armor and only appears in Versus Duos and Ranked Duos.',
          'Passaria costs 2 Gold in total, once per turn. Pick a non-Gilded minion in the Shop or on your board. The pass itself is free.',
          'While you aim Passaria, cards in your hand stay put.',
          'If your teammate\'s hand is full, the minion waits until they have room.',
        ],
      },
      {
        category: 'Balance',
        text: 'Duos cards: Matchmaker moves to Tier 4 and CueBee moves to Tier 5.',
      },
      {
        category: 'Systems',
        text: 'Fixed: card frames, medallions and other art no longer pop in when you come back to the game after a while.',
        details: [
          'Your equipped card plate, portrait frame skins, emotes and pings now load ahead of time too.',
          'Card glows and medallion tints stay ready instead of reloading each time a card appears.',
        ],
      },
    ],
  },
  {
    date: '2026-11-03',
    changes: [
      {
        category: 'Balance',
        text: 'Fixed: Rune of Living Echoes now summons all 3 Sunmanes. If the first one survived, the other two were lost instead of arriving as space opened.',
      },
      {
        category: 'Systems',
        text: 'Aiming a card can now be cancelled. Click off target, right-click or press Esc and the card goes back to your hand, with nothing played.',
        details: [
          'Works for Shouts, Choose One, and spells with a second target.',
          'On a phone, tap empty space.',
          'Hero powers and Equipment also back out on right-click and Esc.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Shop timer no longer stops while you choose a target. Discovers still stop it. If time runs out while you aim, the card goes back to your hand.',
      },
      {
        category: 'Systems',
        text: 'Game lobbies: a player still standing when the game ended now reads Still in once, not twice.',
      },
      {
        category: 'Systems',
        text: 'Choosing a hero power (Mimic, Void, Power Shifter): each option now shows its Gold cost and whether it is Active or Passive.',
        details: [
          'Active powers wear a larger Gold coin marked PER USE: what each use costs on the turn you pick them (picking is free). Passive powers have no coin.',
          'The rules text leads with how the power is used: Passive, once per turn, once per game, uses left, or already used.',
          'The text shows the current numbers for the power, the same as your hero panel will after the pick.',
        ],
      },
      {
        category: 'Systems',
        text: 'Lobby rail: Health and Armor now show painted heart and shield medallions.',
      },
      {
        category: 'Systems',
        text: 'Lobby rail: a knocked-out player now shows the painted Echo medallion instead of the plain skull.',
      },
      {
        category: 'Systems',
        text: 'Career: Top 4 Finish, Losses and Avg Placement now wear painted gold medallions too.',
      },
      {
        category: 'Systems',
        text: 'Career: your Favorite Tribe now shows that tribe\'s new painted gold medallion.',
      },
      {
        category: 'Systems',
        text: 'Match history: hover a player in a game\'s lobby to see their Game strength right on their tile.',
      },
      {
        category: 'Systems',
        text: 'Spectating: you now see the screen exactly as the player does.',
        details: [
          "The player's mouse is always drawn on top, even over their Equipment and hero power.",
          "Duos: their teammate's portrait shows in the bottom right, with its signals, and the switcher moves up top so it never covers it.",
          'Duos: every pass plays its animation, in the shop and in the fight, both going out and coming in.',
          'Ranked Duos team names show on the lobby rail.',
        ],
      },
      {
        category: 'Systems',
        text: "Engraved now keeps each combat buff as itself. A Growth stays Growth and a Ruby stays a Ruby, so cards that use this minion's Rubies count them.",
        details: [
          'Engraved is not its own kind of buff. It just makes buffs gained in combat permanent.',
          'A minion that gets +20/+20 from Growth in combat keeps +20/+20 Growth.',
          'A golden Taurus doubles a Ruby. Now the whole doubled Ruby is kept as a Ruby.',
          'A Ruby on a Dragon next to Transcendant is now kept as a Ruby.',
          'Fixed: a permanent buff on a Dragon next to Transcendant was kept twice. It is now kept once.',
        ],
      },
    ],
  },
  {
    date: '2026-11-02',
    changes: [
      {
        category: 'Systems',
        text: "Recent Games and other players' Careers: a game's lobby now names its player instead of calling them You, and the board line reads their name too. You still shows on your own games.",
      },
      {
        category: 'Systems',
        text: 'The lobby rail shows shorter names for two heroes: Keshi the Protector is Keshi, and Lord of the Risen is Risen. Their full names still show everywhere else.',
      },
      {
        category: 'Systems',
        text: 'Compendium: the Guides view always shows its own tribe filter, even when Runes was open just before.',
      },
      {
        category: 'Systems',
        text: "Player rail: a player's info card now opens after you rest on their portrait for a second, so passing over the rail no longer pops it up. Click a portrait to open it straight away. Once a card is open, moving to other portraits shows theirs instantly, and moving off the rail closes it at once.",
      },
      {
        category: 'Systems',
        text: 'Eight new minion skins in chests, most of them hand-drawn in crayon.',
        details: [
          'Kobebes, Impossible Todd, Big Huggies, Humphry, Cinderchef, Chef Gary Toast and Drunk Daniel each get their first skins.',
        ],
      },
      {
        category: 'Systems',
        text: "Duos: when your first board wins, your teammate's minions now fly into the empty slots and add to the damage.",
        details: [
          "After a win with your first board, your teammate's board (which never fought) flies in and fills your empty slots from left to right, up to 7.",
          'A full board means no fly-in.',
          'They do not trigger anything. No Start of Combat, no summon effects.',
          'Each one adds its tier to the damage, just like a survivor. The damage count now shows every minion for Duos fights.',
          "If your first board fell and your teammate's board won, nothing flies in.",
          'Works in Versus Duos and Ranked Duos.',
        ],
      },
      { category: 'Systems', text: 'Opening a chest now shows a picture of a card plate or portrait frame you find, like skins and emotes already did.' },
      {
        category: 'Systems',
        text: 'Fixed: a rune you just bought no longer plays its arrival again when you swap to your teammate and back.',
      },
      {
        category: 'Systems',
        text: 'Fixed a finished game sometimes coming back as Continue on the main menu.',
        details: [
          'After a game ended, the menu could offer Continue at your last round. Playing it ended the same way and offered it again.',
          'A game that has ended is now gone from Continue on every device the moment it ends.',
          'Your rank result from that game was always counted once.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos fights: the second board to fight now plays all of its animations.',
        details: [
          'When a teammate’s board steps in, its Deathrattles, attack effects, Shouts, Rallies and trigger glows now play, the same as the first board’s.',
          'This fixes both teams, on your screen, your teammate’s screen and for spectators.',
          'The hero attack at the end of the fight is now the one equipped by the player whose board won it.',
        ],
      },
      {
        category: 'Systems',
        text: 'New Legendary hero attack: Golazo. Your hero plays football and scores on the enemy hero.',
        details: [
          'A goal appears on the enemy hero, and every hit ends with the ball bulging the net.',
          'Small hits are a volley after a few keepy-uppies.',
          'Bigger hits are a corner kick. It can bend straight in, find a header, or go short for a one-two.',
          'Big hits are a breakaway past defenders with stepovers, a nutmeg or a rainbow flick, and a slow-motion finish.',
          'The biggest hits and knockouts are a bicycle kick in slow motion, a thunderbolt into the net and a knee slide.',
          'With a referee whistle, the crowd and a commentator. Found in crates. Equip it in the Collection.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: a card your teammate passes you now shows up in your hand right away.',
        details: [
          'If you were watching their screen, it is in your hand the moment you switch back. It used to take up to 12 seconds.',
          'A pass that hits a network blip now tries again within a second.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: a minion that would finish your teammate\'s triple now glows teal in your Shop.',
        details: [
          'When your teammate holds a pair of a minion and a third copy shows up in your Shop, it glows teal with teal arrows rising.',
          'It keeps the teal glow in your hand, so you know to pass it to them.',
          'It updates live as your teammate buys, sells and plays.',
          'If the card would finish your own triple too, it shows your own gold glow.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ranked Duos now ends on the same results screen as ranked solo. Continue takes you back to your party.',
        details: [
          "You see your team's place out of 4, your team's rank bar and points change, then your own Account XP.",
          'Your team name and both of your heroes sit at the top.',
          'Match details opens the match stats. They no longer cover your results.',
          'XP from a Versus or Duos game that was slow to save is now retried instead of lost.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ranked Duos and Versus: the end of a match now always reaches both players. Nobody is left in a shop that never fights.',
        details: [
          'Fixed: after the last fight of a Duos game, your teammate\'s fight could start again on your screen, and End Combat led back into it.',
          'Fixed: one teammate could be left on the last shop while the other went back to the party.',
          'If your last fight does not start after the match is over, the game takes you back to the room on its own.',
          'Leave match in the Esc menu now works once the match is over. Before, it did nothing.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: when your teammate readies up in the shop, their rail card slams with a green burst and stays lit green with a check mark until the fight.',
      },
      {
        category: 'Systems',
        text: "Duos player rail: each team's backing now follows the shape of its slices, the Health numbers sit a touch further right, and team names are right-aligned with a dark outline.",
      },
      {
        category: 'Systems',
        text: 'New Legendary hero attack: Charge the Mound. The hero being hit pitches, and your hero bats.',
        details: [
          'Small: a line drive straight back up the middle. Bonk.',
          'Tier II: a screaming liner, a one-hop grounder, or a foul tip that loops around and hits them from behind. It changes from fight to fight.',
          'Tier III: a slow motion swing, a bat flip, and a moonshot that comes back down on their head. Home run.',
          'Huge: they bean your hero. Your hero slams the bat down, charges the mound and starts a dust cloud brawl, then lands one big punch. Yer out!',
          'With a bat crack, a glove pop, a slide whistle, the ballpark organ, the umpire and the crowd.',
          'Found in crates. Equip it in the Collection.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus Duos and Ranked Duos now have a Team chat beside the lobby chat.',
        details: [
          'The chat panel shows two tabs: Lobby for everyone in the game, and Team for you and your teammate.',
          'Only your teammate sees Team messages. Your opponents and spectators never do.',
          'Each tab shows its own count of new messages. The collapsed chat button adds them up.',
          'Mute, replies, emotes and the bad word filter work on both tabs.',
        ],
      },
      { category: 'Systems', text: 'The lobby chat now closes when your game ends. It no longer stays on the main menu or the menus.' },
    ],
  },
  {
    date: '2026-11-01',
    changes: [
      {
        category: 'Systems',
        text: 'In Duos games, the side rail now reads in teams.',
        details: [
          'Teammates sit together, and each team shows one place (1, 2, 3, 4) across both its heroes.',
          'Both teammates now show the team Health and Armor.',
          'Fight history names the whole team you fought, with both of their heroes.',
        ],
      },
      {
        category: 'Balance',
        text: 'The Gold Fuse now lights sooner at higher ranks.',
        details: [
          'In a ranked game, the Gold you spend before the shop timer starts now depends on your medal.',
          'Bronze and Silver: 10 Gold. Gold: 7 Gold. Platinum and Diamond: 5 Gold. Ascendant: 3 Gold.',
          'It uses your medal when the game started, so ranking up mid-game does not change it.',
          'Unranked games and Practice still use 10 Gold. The timer length is the same as before.',
        ],
      },
      { category: 'Systems', text: 'The Gold Fuse now snaps with a burst of sparks when it fills, and the shop timer punches in.' },
      {
        category: 'Systems',
        text: "The game's pills now match the lobby rail: a deep navy plate, a thin gold edge and crisp white lettering.",
        details: [
          'Covers the hero name and Health pills in the shop and in combat, the Shop Tier and Freeze labels, the turn timer and Gold Fuse, the hero power labels, and the Start Game button.',
          'Also the upgrade and Refresh costs, tooltip tags, the Rift and Ancient pills, hero difficulty, the lobby chat button and the New tag.',
          'Colours that mean something stay: the red heart, the steel blue Armor number, gold costs that turn red when you cannot afford them, a green free Refresh, and the low time warning.',
          "Your opponent's name now takes the same red tint it has on the lobby rail.",
          'Every tooltip and keyword box, the lobby rail hover card and the round box take the same navy and gold look.',
        ],
      },
      {
        category: 'Systems',
        text: 'The targeting banner now tells you what your pick will do.',
        details: [
          'Playing Baby Gastrid after spending 9 Gold reads "Select a Dwarf to grant +18 Health".',
          'It works for Shouts, Choose One picks and two-step spells, and the number is always the one you will get right now.',
          'The banner has a new navy and gold look.',
        ],
      },
      {
        category: 'Systems',
        text: "You can now hover the runes on a player's card in the lobby list.",
        details: [
          'Move from a player in the lobby list onto their card, then hover a rune to read it. On a phone, tap the player, then tap the rune.',
          'The rune shows its current numbers for that player, like your own runes do.',
          'Your own card shows every counter, the same as your rune badges.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: a card you lift from your hand right after playing a minion now shows on top of that minion.',
      },
      {
        category: 'Systems',
        text: 'Emotes on the lobby rail are smaller and sit neatly beside the player who sent them.',
        details: [
          'A bubble is now about as tall as that player\'s slice on the rail, so it grows and shrinks with the rail on every screen.',
          'It sits just left of the slice, out over the board, and never covers another player, the placement numbers, End Turn, Refresh or your Gold.',
          'On a phone it stays big enough to read.',
        ],
      },
      {
        category: 'Systems',
        text: 'New look for Amplified Equipment.',
        details: [
          'While your selected Equipment is Amplified, its slot glows a soft blue that slowly breathes.',
          'A second thin ring breathes beside it, a glint runs along the frame, and small blue motes drift up.',
          'When you use it, two soft rings leave the slot: one for each time it triggers.',
          'The new look is also much lighter on your device.',
        ],
      },
      { category: 'Systems', text: 'Duos: a spell you drag out to cast, like Broshake or Tribe Bundle, now sends its stream to your teammate from where you let go, not from your hand. A minion you play that sends something does the same.' },
      { category: 'Balance', text: 'Hero balance: twelve heroes changed. Most start with less Armor, a few with more, and Tradesman tiers up for less.', details: [
        'Guardian: Armor 10 to 6.',
        'Emerald Warden: Armor 8 to 3.',
        'Drakko: Armor 13 to 8.',
        'Brackus: Armor 11 to 8.',
        'Hunch: Armor 10 to 14.',
        'Merrin: Armor 10 to 11.',
        'Kindness: Armor 15 to 11.',
        'Rascal: Armor 9 to 10.',
        'Nadja: Armor 17 to 15.',
        'Rayse: Armor 14 to 13.',
        'Lord of the Risen: Armor 14 to 11.',
        'Tradesman: Shop upgrades now cost 1 more, down from 2 more.',
      ] },
      { category: 'Systems', text: 'Turns 6 and 9 have 25 more seconds in Versus, Duos and Ranked Duos.', details: [
        'This covers every live mode: Versus, Versus Group, Versus Duos and Ranked Duos.',
        'The ranked solo lobby and Practice keep their usual turn times.',
      ] },
      { category: 'Balance', text: "Salandaman (Duos) now counts your whole team: it has +4/+4 for each of your team's Salandamans that died this game.", details: [
        "A Salandaman that dies on your teammate's side now grows yours too, the moment it dies.",
        "In a fight, your teammate's board steps in already carrying the Salandamans your board lost.",
      ] },
      { category: 'Systems', text: 'Phones: your hero portrait and the combat foe portrait are sharp again. Before, they could look blurry.' },
      { category: 'Balance', text: 'Duos: two new spells, four new runes and a reworked one for you and your teammate.', details: [
        'Double Down (Tier 5 spell): Discover a spell. You and your teammate each get a copy.',
        'Upgrade Assist (Tier 4 spell): your teammate\'s next Shop upgrade costs 3 less.',
        'Hand-Me-Downs (rune): when you sell a minion, your teammate gets 1 Gold. Twice per turn.',
        'Buddy System (rune): when you buy a minion, your teammate\'s left-most minion gets +3/+2.',
        'Gild Pact (rune): when your teammate Gilds a minion, you both get 2 Gold Pouches.',
        'Pep Talk (rune): when you trigger a Shout, your teammate\'s left-most minion gets +2/+3. It works in combat too, so if you fight first your teammate steps in with the buff.',
        'Teammate Synergy (rune) is reworked: when you get a Triple Reward, your teammate gets one too. 3 per game.',
      ] },
      { category: 'Balance', text: 'Hero quests and forges now follow the hero power you hold.', details: [
        'Drakko and Chronos: a quest stops counting once its power is replaced, and never pays out.',
        'A hero who gains Drumline or Timelapse runs that quest, starting from zero.',
        'Runesmith and Guardian: the turn 5 and turn 8 forge visits go to whoever holds the power on that turn.',
        'Their cheaper rune prices also follow the power, including a second power held by Void.',
        'Ancients: the bonus tied to a hero power follows that power too.',
      ] },
      { category: 'Systems', text: 'Duos: every card, rune or Equipment that sends your teammate something now shows the pass stream from where it came from into their portrait.', details: [
        'Matchmaker: the minion you pick streams from its Discover card.',
        'Disco: the two options you did not take each stream from their Discover card.',
        'Cards that give your teammate a card stream from the card that did it, rune gifts from the rune, and Gold Gifter from its slot.',
        'In combat the stream leaves the minion that sent it, at that moment of the fight.',
      ] },
      { category: 'Systems', text: 'Ranked Duos: passing a card to your teammate works again. Before, every pass came straight back.' },
      { category: 'Systems', text: "Duos: when a pass comes back, the note on your teammate's portrait now says why.", details: [
        'For example: the shop closed, time ran out, your teammate is out, or you hit the pass limit for the round.',
      ] },
      { category: 'Balance', text: 'A replaced hero power now fully stops working, and the new one fully works.', details: [
        'Foreman Flint: after Power Shifter replaces Company Rate, Dwarves cost their normal price.',
        'Any hero who gains Company Rate from Power Shifter, Mimic or Void now pays 2 Gold for Dwarves.',
      ] },
      { category: 'Systems', text: 'Ranked Duos: conceding now ends your game for good. Your teammate plays on, and a reload no longer drops you back into that game.', details: ['Your board keeps fighting on auto for your teammate.', 'After a concede you watch the rest from the stands. Reloading takes you to the menu.', 'Nothing from a conceded game shows up in other screens any more.'] },
      { category: 'Systems', text: 'The big Play button, the Resume button and the Versus and Gauntlet tiles now use the painted Play medallion.' },
      { category: 'Systems', text: 'Achievements: the Career, Ranked, Heroes, Economy and Build, Combat and Collection categories now have painted icons.' },
    ],
  },
  {
    date: '2026-10-31',
    changes: [
      { category: 'Systems', text: 'New painted icons across the menus.', details: [
        'First place now wears the gilded crown, and every Replay button has the Watcher eye.',
        'The Leaderboard top three show gold, silver and bronze trophies.',
        'Career tabs, all eight Collection categories and every Guides button have their own icons.',
        'Locked items, stages and cards now show a painted padlock.',
      ] },
      { category: 'Systems', text: 'Player rail: Health and Armor are now shown as numbers on each player, with the hero art on the right.', details: [
        'Each player shows their exact Health, with Armor underneath, on a dark blue panel that fades into their hero art.',
        'The hero art now takes up the right side of each player instead of the whole panel.',
        "Hovering a player now shows their hero and what its Hero Power does.",
        "Each player now shows their hero's name, and your own panel glows teal with YOU under your hero.",
        "A small box beside each player shows their current place, 1 to 8. The 1st, 2nd and 3rd boxes are gold, silver and bronze.",
        "The hover card's rune slots are larger and centred.",
      ] },
      { category: 'Systems', text: 'Game start: see who you are facing. Every hero in the game is shown with its player name, then flies to the rail.', details: [
        'Plays after you press Start Game, before the Good Luck words and before any timer starts.',
        'A shimmer of light sweeps across the heroes. Then they fly to the rail together and lock into their slots, top to bottom.',
        'In Duos, teammates stand together. In a 1v1, the two heroes face off.',
        "The Good Luck words now always play in full, and a hero's first Discover waits until they are done.",
        'Turn it off in Settings, under Board: Lobby reveal.',
      ] },
      { category: 'Systems', text: 'The corner buttons moved. Bottom right now holds only the Compendium and Settings.', details: [
        'The Friends button is back in the bottom left. On menu pages it sits just above Settings.',
        'In a game it sits in the corner beside your Health.',
        'Rules now live in the Compendium, on its Rules tab.',
      ] },
      { category: 'Systems', text: 'Guides have a new button in the bottom right, above Settings.', details: [
        'Press it and the guides list grows up out of the button. Press it again, or Esc, to close it.',
        'The player list always shows the players now. It no longer flips to the guides.',
      ] },
      { category: 'Systems', text: 'Duos: your teammate portrait is bigger and easier to reach.', details: [
        'It sits under the Gold coin, at the foot of the player list.',
        'No more name or Teammate label on it. Drag a card onto it to pass, or click it to watch their board.',
      ] },
      { category: 'Systems', text: "Buttons now respond exactly where they're drawn.", details: [
        'Tier up, Freeze, Refresh, End Turn, your hero powers, Equipment, runes, quests, the turn clock and the corner buttons light up and click only on their art, not on the empty box around them.',
        'The Tier and Freeze labels and the Gold cost chips now press their button too.',
        'Hovering your Health no longer lights your portrait behind it.',
      ] },
      { category: 'Systems', text: 'The lobby rail is rebuilt: player slices set into the right side of the board.', details: [
        'Each player has a slice filled with their hero art. Hover it for their name. The Refresh button, the End Turn gem and the Gold coin sit snugly in cut-outs.',
        'A Health bar on every slice: red for Health, steel blue for Armor.',
        'Your slice is edged in gold. The player you fight next glows red, with crossed swords.',
        'Knocked-out players stay in their slice, greyed out with a skull, so the rail never jumps around.',
        'Round and max damage sit beside the Refresh button.',
        'Hover a slice for a compact card: Health and Armor, shop tier, Gilded made, top tribe, runes and the last three fights.',
      ] },
      { category: 'Systems', text: 'Right-click a card to inspect it again. Hold right-click to ping.', details: [
        'A quick right-click opens the big view of a card, the same as outside a game. No more double right-click.',
        'Hold right-click for a moment on a card, a shop button, a Discover option or a rune to open the ping fan.',
        'Holding right-click on your own ping clears it. Clicking the ping still works too.',
        'On a phone nothing changes: tap to inspect, tap and hold to ping.',
      ] },
      { category: 'Systems', text: 'In ranked, your hero options are rolled after your opponents are chosen, so every lobby has more variety.', details: [
        'Ranked: your three heroes, and your re-roll, never include a hero one of your seven opponents is playing.',
        'Ranked Duos: the three other teams are chosen first, then you and your teammate get heroes none of them play.',
        'Practice works as before.',
      ] },
      { category: 'Systems', text: 'Every hero in a lobby is now unique.', details: [
        'Versus, Group and Duos: no two players are offered the same hero, and a re-roll never gives you a hero someone else has.',
        'Lobbies and Ranked Duos already worked this way: every seat at the table plays a different hero.',
      ] },
      { category: 'Systems', text: 'Versus: every mode now uses the new player rail beside the board.', details: [
        'The hero art fills each slice. Hover a slice to see the player.',
        '1v1 shows you and your opponent as two slices. The separate opponent block is gone.',
        'Group games show every player. Players who are out stay in place, greyed out.',
        'Duos and Ranked Duos group each team together, with the shared Health bar once per team.',
        'Each slice shows when a player has locked in, is away or has disconnected.',
        'Click your teammate to view their board. Drag cards onto their portrait to pass, as before.',
        'Hover a player to see their hero, shop tier, Gilded made, top tribe, runes and last fights.',
      ] },
      { category: 'Systems', text: 'New painted icons across the menus, with a soft glow when you hover them.', details: [
        'Play, Career, Collection, Leaderboard, Recent Games, Live Games, Patch Notes and Settings, in the side menu and on the title screen.',
        'The same icons head each of those pages.',
        'The Friends button and the Compendium Glossary tab have their own new icons.',
      ] },
      { category: 'Systems', text: 'Fixed the cursor after viewing your teammate.' },
      { category: 'Systems', text: 'Playing a minion from your hand is more forgiving: it glows blue when letting go will play it.', details: [
        'Your warband still makes room as soon as you lift a minion toward it.',
        'Let go before the blue glow and the minion goes back to your hand.',
        'Right-click while dragging any card from your hand to put it back.',
      ] },
      { category: 'Systems', text: 'Hero art is sharper on phones.', details: [
        "Hero select, the hero pick, your portrait and the foe's portrait in combat now use the full size art.",
        'The small faces in the lobby list use a smaller image, so phones use less memory.',
      ] },
      { category: 'Systems', text: "Golden minions can now be passed from your hand. Spells that pass a minion still can't target golden ones." },
      { category: 'Systems', text: 'Match History: right-click a card to see where its stats came from.', details: [
        'The Buffs list you see in a game now shows on the boards in Match History too.',
        'The biggest buffs come first. If a card has a lot of them, the smallest are grouped into one "more" line.',
        'Only games played from now on have it.',
      ] },
    ],
  },
  {
    date: '2026-10-30',
    changes: [
      { category: 'Systems', text: 'Friends: requests and invites now show up the moment they are sent.', details: [
        'A new friend shows online right away.',
        'Live Games lists games from every version of the game.',
      ] },
      { category: 'Systems', text: 'Compendium: a new Duos toggle next to Gilded shows the Duos-only cards too.', details: [
        'Turn it on to add the Duos cards, Whispers and runes to the book, beside the regular ones.',
        'Each one wears a small Duos tag. The usual filters still apply, and Gilded works with it.',
      ] },
      { category: 'Balance', text: 'Duos: three more Duos-only cards.', details: [
        'Disco (Tier 5 spell): Discover a minion. Your teammate gets the ones you skip.',
        "Matchmaker (Tier 3): Shout: Discover a minion of your teammate's most common type and pass it to them.",
        'CueBee (Tier 4): Whisper: Pass. Each turn you get a free Pass. Aim it at a Shop minion or one of yours to send it to your teammate.',
      ] },
      { category: 'Systems', text: "Duos: a card your teammate gets from a card, spell or rune now waits if their hand is full.", details: [
        'Passes and gifts alike, like the options Disco leaves or a Gold Pouch.',
        'It lands in their hand as soon as they have room. It never comes back to you.',
        'Their portrait shows how many cards are waiting.',
        'Dragging a card onto your teammate still needs room in their hand.',
      ] },
      { category: 'Systems', text: 'Pings now work on Discover options, runes and more, not just cards and shop buttons.', details: [
        'Right-click a Discover, Choose One, hero power or Quest Shop option to ping it. Right-click it twice to inspect it.',
        'Runeforge runes, your runes, your quests, a second hero power and Equipment take pings too.',
        'A teammate or mentor can also ping your hero portrait, the lobby rail and the Duos teammate portrait.',
        'Everyone sees the ping on the same option on their own screen. It goes when the option does.',
        'Pings here use Check, X and Question.',
      ] },
      { category: 'Systems', text: 'Lobby chat now works like your friend chats: emotes, replies, and a panel you can move, resize and pin.', details: [
        'Press the emote button next to Send to add an emote to your message.',
        'Reply to any message. Your answer shows a small quote of it. Press the quote to jump back to the original.',
        'Drag the lobby chat by its title and resize it from its edges and corners. It remembers where you left it.',
        'Pinned, it stays up while you play. Unpin it and it folds away when you click the game.',
        'The new message count clears as soon as you look at the chat.',
        'If your connection drops, the messages you missed show up when it comes back.',
        'On phones the lobby chat stays in its place, with emotes and replies.',
      ] },
      { category: 'Systems', text: 'Emotes in chat are now 20% bigger, in friend chats and lobby chat.' },
      { category: 'Systems', text: 'Six new painted backdrops: Sky Colosseum, Cozy, Dwarven Arena, Cloud Island, Frozen Arena and Dunes Arena.', details: [
        'Pick one in Settings under Board backdrop. Hover an option to preview it.',
      ] },
      { category: 'Systems', text: 'Versus turns are 15% longer. Duos turns are 30% longer.', details: [
        'Versus and Versus Group: every turn clock is 15% longer. Round 1 is 24 seconds, round 12 is 92.',
        'Versus Duos and Ranked Duos: every turn clock is 30% longer. Round 1 is 27 seconds, round 12 is 104.',
        'Lobby and Practice turns are unchanged.',
      ] },
      { category: 'Balance', text: 'Duos: 12 more Duos-only cards.', details: [
        'Antsy (Tier 1 Beast): Echo: give your teammate a random Tier 1 Shop Spell.',
        'Roo (Tier 2 Kobold): when you pass a card, get 2 Rubies.',
        'Bratworst Buck (Tier 3 Dwarf): when you cast a Dwarven Ale, give your teammate a copy. Twice per turn.',
        'Salandaman (Tier 4 Beast): has +4/+4 for every Salandaman that died this game.',
        "Spencer (Tier 4 Dwarf): Echo: your team's Shop upgrades cost 1 less.",
        'Toot Toot (Tier 4 Kobold): Rally: give your teammate a minion of their most common type.',
        'Galfagan (Tier 4 Dragon): when you pass a Shop Spell, get a copy of it. Once per turn.',
        'Monstrocity (Tier 4, every type): when you buy or Discover it, your teammate gets a copy.',
        'Proxus (Tier 5 Demon): when you pass a card, a Demon eats a minion in the Shop.',
        'Hippie Hulk (Tier 6 Demon): when your teammate sells a minion, it gains that minion\'s stats. Once per turn.',
        "Broshake (Tier 2 spell): give your left-most minion and your teammate's left-most minion +3/+5.",
        'Tribe Bundle (Tier 2 spell): give your teammate a minion of their most common type.',
        'Gifts from a fight (Echo, Rally) reach your teammate the moment they happen.',
      ] },
      { category: 'Balance', text: 'Duos: nine Duos-only runes. Only a Versus Duos or Ranked Duos Runeforge offers them.', details: [
        'Spell Theory (2): when you pass a spell, get a copy of it. Once per turn.',
        'Gold Gifts (1): Equip Gold Gifter (1): give your teammate 3 Gold.',
        'Teammate Synergy (2): when you Gild a minion, your teammate gets a Triple Reward. 3 per game.',
        'Passable (1): get a Handout now and at every Start of Turn.',
        "Playing Catch (2): your team's first 3 passes each round are free. Brian's Pal is used first.",
        'Shoutful Bounty (Epic, 4): every 2 Shouts, your teammate gets a random spell. Three per turn.',
        'Echoing Results (Epic, 3): every 3 Echoes, your teammate gets a random minion. Two per turn.',
        'Salesman of the Year (Epic, 3): the first 2 minions you sell each turn also go to your teammate. Golden ones too.',
        "Megamimed (Epic, 4): get a Megamimic. At every Start of Combat it becomes a copy of your teammate's highest Health minion.",
        "Shouts and Echoes count in the Shop and in combat. A gift made in combat shows up in your teammate's hand right away.",
      ] },
      { category: 'Systems', text: 'Hover a backdrop in Settings to see a small preview of it.' },
      { category: 'Systems', text: 'The end-of-game rank screen now fits on screen. A long Account XP breakdown scrolls inside its box, and your level bar always shows.' },
      { category: 'Balance', text: 'Duos: the first Duos-only cards. They only show up in Versus Duos and Ranked Duos.', details: [
        'Hitchhiker (Tier 1): when your team passes a card, it gains +1/+2.',
        "Brian's Pal (Tier 2): your first pass each turn is free.",
        'Richmond (Tier 5 Dragon): Shout: give your team +1 max Gold.',
        'Handout (Tier 4 spell): Pass a minion from the Shop or your board. The pass itself is free.',
        'Share the Wealth (Tier 3 spell): gain +1 max Gold and give your teammate a Gold Pouch.',
        'Only dragging a card onto your teammate costs Gold. Cards that pass for you are free.',
      ] },
      { category: 'Systems', text: 'Pressing the gem to leave a fight now stops every sound and effect from it at once.', details: [
        'Your hero\'s attack, voice lines and any late combat sound no longer play on behind the return to the shop.',
        'The fight\'s result is unchanged.',
      ] },
      { category: 'Systems', text: 'Fights start more smoothly, and the game uses less memory the longer you play.', details: [
        'The sound of the gate lifting no longer sets up its echo from scratch at the start of every fight. It sounds the same.',
        'Sound effects with an echo no longer keep piling up memory over a long game.',
      ] },
      { category: 'Systems', text: 'Duos: Golden minions can no longer be passed to your teammate.', details: [
        "Drag one over your teammate's portrait and it shows why. Let go and it stays in your hand. No Gold is spent.",
      ] },
      { category: 'Systems', text: 'New lobby chat: everyone in a game can chat, players and spectators alike.', details: [
        'It sits on the left side of a Versus room, or of a lobby or Practice game while someone watches.',
        'Collapse it to a small button. A red count shows new messages.',
        'Mute anyone in the chat. Only you stop seeing them, for that game.',
        'Sign in to send. Guests can read along.',
        'Settings has a switch to hide lobby chat entirely. The bad word filter covers it too.',
      ] },
      { category: 'Systems', text: 'Chat: message alerts now clear as soon as you look at the conversation.', details: [
        'Coming back to the game with a chat open on that friend clears its alert.',
        'Clicking into the chat window or sending a reply clears it too. You no longer need to reopen the chat.',
        'Messages that arrive while you are looking at the chat never show an alert.',
      ] },
      { category: 'Systems', text: 'Chat: send emotes in messages.', details: [
        'Press the emote button beside Send to add one of your emotes.',
        'Emotes show small, inside the message. A message that is only emotes shows them a little bigger.',
      ] },
      { category: 'Systems', text: 'Chat: reply to a message.', details: [
        'Hover a message and press Reply. Your message shows a small quote of the one you answered.',
        'Press the quote to jump to the original message.',
      ] },
      { category: 'Systems', text: 'Settings now fits on one screen: its sections sit in two columns at full size, even with Advanced Controls open.' },
      { category: 'Systems', text: 'The Board backdrop list in Settings is now two columns and scrolls on its own, without moving the rest of Settings.' },
      { category: 'Balance', text: 'New Dragon in Set 3: Scrollz.', details: [
        'Scrollz is a Tier 3 3/4 Dragon and Spirit.',
        'While it is on your board, Shop spells cost 1 less. Gilded, they cost 2 less.',
        'Each Shop also offers a second spell in place of one minion, so the Shop never gets bigger.',
      ] },
      { category: 'Systems', text: 'Fixed Watch on Live Games sometimes saying it could not reach the game.', details: [
        'Watch now always connects to the server the game is on.',
        'If the first try times out, Watch tries once more on its own.',
        'When it still fails, it tells you why: you are offline, the server is down, or you need to sign in again.',
      ] },
      { category: 'Systems', text: "Chat and the Friends list have a gold scroll bar in the game's style.", details: [
        'The grey bar with arrows is gone. A slim gold bar shows when there is more to scroll.',
        'Drag it to scroll, or click the bar to jump there. The mouse wheel works as before.',
        'On a phone, swipe the list as before.',
      ] },
      { category: 'Systems', text: "The chat window's resize grip is much easier to see.", details: [
        'The bottom right corner has a gold grip.',
        'Hover any edge or corner and it lights up gold, so you can see where to drag.',
      ] },
      { category: 'Systems', text: 'Long games stay smoother. The game no longer reloads the keyword icons on your cards every time one of them fires.', details: [
        'Each keyword icon is now loaded once per session, not again each time its card triggers or is drawn.',
        'Late in a game this was hundreds of extra image loads every round, and the memory they used kept growing. It grew fastest on phones.',
      ] },
    ],
  },
  {
    date: '2026-10-29',
    changes: [
      { category: 'Balance', text: 'Three Dragons have new names. They work just as before.', details: [
        'Galas is now Quill.',
        'Whispwarder is now Shelly.',
        'Choosey Dragon is now Picky Dragon.',
      ] },
      { category: 'Systems', text: 'Fixed chat saying messages are not available when they were.', details: [
        'Chat now connects on every version of the game that can reach it.',
        'If the chat connection drops for good, it tries again on its own a moment later. Messages you typed meanwhile still send.',
      ] },
      { category: 'Systems', text: "Fixed the opponent's portrait dropping in again and again during combat and leaving a big black shadow behind, which stayed into the Shop.", details: [
        'The portrait now drops in once per fight and leaves with the fight.',
        'The dark circle over the standings and the hero power is gone.',
      ] },
      { category: 'Systems', text: 'The Friends button moves to the bottom right corner and opens into your Friends list.', details: [
        'It sits with the corner buttons, just left of Rules, on every screen.',
        'Press it and the list grows out of the button. Press it again and the list folds back in.',
        'Nothing on the left of the screen is covered any more: the side menu, the footer links and your hero.',
      ] },
      { category: 'Systems', text: 'You can move, resize and pin the chat window.', details: [
        'Drag the tabs or the top of a chat to move the window. Drag an edge or a corner to resize it.',
        'Pin it to keep it open while you play. A pinned chat does not dim the game, and clicks outside it go to the game.',
        'Your chat keeps its place, size and pin on this device.',
        'On a phone the chat stays full screen.',
      ] },
      { category: 'Systems', text: 'In the Escape menu, the leave button is now red and sits right under Resume.', details: [
        'It still says Save & Quit, Concede, Leave replay or Stop watching, whichever fits your game.',
        'It still asks for a second tap before you leave.',
      ] },
      { category: 'Systems', text: 'The "End of Turn" title no longer flashes across the screen when you end your turn.' },
      { category: 'Systems', text: "Duos: swapping to your teammate's screen and back no longer hitches. The board is redrawn in place instead of rebuilt.", details: [
        'Nothing in motion on one screen carries over to the other: no effect, glow or number roll plays on the wrong board.',
        'Coming back shows your own board exactly as you left it.',
      ] },
      { category: 'Systems', text: 'Recent Games has a new Duos tab with your Ranked Duos and Versus Duos games.', details: [
        'Each game shows your team\'s place, your team name, your hero and your teammate, and when you played.',
        'Ranked Duos games also show the rank you played at and the points you gained or lost.',
        'Open a game to see your final board and your teammate\'s, and every team in the lobby with the round it went out.',
        'Pick any player in the lobby to see their board.',
        'Your earlier Duos games are included too.',
      ] },
      { category: 'Systems', text: 'Live Games now shows each game in more detail, like your Friends list does.', details: [
        'Each row shows the mode, then what the player is doing: picking a hero, shopping, or fighting and who they fight.',
        'Lobby and Practice games also show their place among the players left, their Health and Armor, and their tavern tier.',
        'Versus and Ranked Duos show the round, what is happening and the players.',
      ] },
      { category: 'Systems', text: 'Twelve new painted backdrops to put behind the board, and the castle courtyard is the new default.', details: [
        'Pick one in Settings under Board backdrop: Castle, Runic Slate, Cosmic Energy, Dark Sanctum, Temple, Stone Courtyard, Koi Pond, Fresh Pond, Bamboo Forest, Treasure Hoard, Celestial or Autumn Fire.',
        'Each is one painted scene that fills your whole screen, ultrawide monitors included, and stays sharp on 4K screens.',
        'Everyone starts on the castle courtyard once. Oak planks and the other patterns are still in Settings if you want to switch back.',
        'Soft dark shadows now sit behind your portrait and your opponent\'s portrait, so they stand out on a bright backdrop.',
      ] },
      { category: 'Systems', text: 'Patch Notes is now a page like Settings, with the menu sidebar beside it.', details: [
        'Open it from the Patch Notes button on the main menu, or from the sidebar on any menu page.',
        'In a game, press Escape and pick Patch Notes. Your game stays on screen, dimmed.',
        'Escape, Resume, or a tap on the game closes it, the same as every other page.',
      ] },
      { category: 'Systems', text: 'Fixed: pressing Watch on a friend in the Friends list now takes you into their game from any screen.', details: [
        'Before, from a menu page like Career or Recent Games, the game started behind the page and you never saw it.',
        'Watch from the Friends list now works exactly like Watch in Live Games.',
      ] },
      { category: 'Systems', text: 'Chat now opens in a big window in the middle of the screen, with a tab for each conversation.', details: [
        'Press a friend to open their chat. Every chat you open stays as a tab, and friends with unread messages get one too.',
        'Each tab shows the unread count and has its own close.',
        'Close the window with the X, Escape, or a click outside it. In a game it barely dims the board.',
        'The friends panel is wider on desktop, so a friend\'s round, place and fight show in full.',
        'On the main menu the Friends button is back in the bottom-left corner, above the footer links.',
      ] },
      { category: 'Systems', text: 'Your Career now shows each Ranked Duos team in its own rank card, just like your solo rank.', details: [
        'One team at a time, your best ranked team first. Use the arrows to see your other teams.',
        'Each card shows the team name, your partner, games played, the medal and the MMR.',
        'It sits above Performance Trends.',
      ] },
      { category: 'Systems', text: 'Duos: swapping to your teammate\'s screen and back now starts the moment you click, with a smoother fade.' },
      { category: 'Systems', text: 'Fixed: spectating is cleaner at the end of a fight.', details: [
        'Watching a Duos fight, the fight no longer starts over when a player presses End Combat. The boards are not rebuilt and no hit plays twice.',
        'Spectators no longer stay on the shop while the player they watch is already fighting.',
        'Spectators no longer see the fight, then the old shop, then the new shop.',
        'The watched player\'s Health now drops on the hero strike, the same moment the player sees it, not a few seconds later.',
        'At the end of a match, the gate closes after the last blow lands, never in the middle of it.',
      ] },
      { category: 'Systems', text: 'Fixed: in Versus, a hero pick that did not reach the server is now sent again, so you are not left waiting for the clock or given a random hero.' },
      { category: 'Systems', text: 'Right-click a card or button once to clear your own ping on it.', details: [
        "Works on your own board, your Duos teammate's board, and as a mentor on your player's board.",
        'On a phone, long-press the card instead.',
        'Everyone who saw the ping sees it go.',
        'A ping someone else placed still opens the ping menu. A quick double right-click still inspects.',
      ] },
      { category: 'Systems', text: 'Escape in a game now opens the main menu sidebar over your game, with every menu page and Settings.', details: [
        'Your game stays on screen, dimmed, and keeps playing. The sidebar shows your shop time left so you never run out.',
        'Open Career, Collection, the Leaderboard, Recent Games, Live Games or Patch Notes without leaving your game.',
        'Resume (gold, at the top) or Escape takes you back. So does clicking your game.',
        'Save & Quit, or Concede in Versus, is in red right under Resume. Tap it twice to leave.',
        'Settings is now its own page beside the sidebar, on the main menu and in a game, with every setting on it.',
      ] },
      { category: 'Systems', text: 'Friends now live in one button in the bottom left corner, on every screen: the menus, hero select, every game, watching and replays.', details: [
        'Press it to open your friends list. Press outside it or Escape to close it.',
        'It stays as you left it when you change screens, with an open chat still open.',
        'Everything from the old Friends page is in it: your name and tag to share, Add friend, Requests and Blocked.',
        'The Friends page and its menu button are gone.',
        'Not signed in? The button shows how to sign in to add friends.',
        'On the menus it sits in the menu itself, under the last button, and its list opens beside the menu. It no longer covers or pushes anything, whatever your window size.',
      ] },
      { category: 'Systems', text: 'Smoother card dragging, most of all on phones. The card keeps up with your finger.', details: [
        'Picking a card up and dropping it no longer makes the whole screen redraw its styles.',
        'Cards making room for the one you drag no longer measure the board at every slot you pass. They slide as before.',
      ] },
      { category: 'Systems', text: 'Phones now always play in landscape. No more "rotate your device" screen.', details: [
        'Held upright, a phone shows the game turned sideways, ready to play. Turn the phone and it fits the screen as usual.',
        'On Android, your first tap also locks the screen to landscape and goes full screen.',
      ] },
      { category: 'Systems', text: 'Message your friends. Click a friend in the Friends list to open a chat.', details: [
        'Click a friend in the Friends list, bottom left, on any screen.',
        'New messages show a count on the Friends button and a short note above it. Messages sent while you were away wait for you.',
        'Friends only. Blocking a player stops their messages and hides your chat.',
        'Swear words are hidden by default. You can turn this off in Settings under Friends.',
        'Report a message from its chat. Messages are kept for 90 days.',
      ] },
      { category: 'Systems', text: 'Friend rows no longer show Remove and Block buttons. Right-click a friend (or long press on a phone) to find them.', details: [
        'They sit at the bottom of the friend menu, set apart from the invites.',
        'Each one asks you to press it again before it acts.',
        'Blocking still stops their messages and invites.',
      ] },
      { category: 'Systems', text: 'Hovering a spectator in the top left now shows its tip beside them, fully on screen.' },
      { category: 'Systems', text: 'Fixed: Duos games now end cleanly. Your result and rating change show right away, and the match is saved.', details: [
        'Ranked Duos games on the new game server could hang at the end and drop you back to the room. Their results were not being saved.',
        'Duos and Ranked Duos games now always show the opponent rail on the right. They no longer open on the 1v1 view.',
      ] },
      { category: 'Systems', text: "Fixed: a watched player's cursor no longer vanishes when they stop moving it.", details: [
        'It stays where they left it, with its card preview still open.',
        'It hides only when their mouse leaves the game window or they switch tabs.',
        'This works when you spectate, in your Duos teammate view, and in new replays.',
      ] },
      { category: 'Systems', text: 'Fixed: Kringle and other repeating End of Turn effects could sometimes buff one tick at a time again.', details: [
        'This could happen in Versus when End Turn was asked during a pause, or while you watched your teammate.',
        'End Turn now waits and plays the normal fast version once the game can take it.',
        'Repeats always speed up and finish in a few seconds, however many cards you played.',
      ] },
      { category: 'Systems', text: 'Fixed: the hero power button is back. It sits in its round socket at the bottom left of the board again, in every mode, and you can press it.' },
      { category: 'Systems', text: 'Fixed: Duo and Play could get stuck on "Opening your party..." for good.', details: [
        'Your party now opens even when the game server is slow to answer.',
        'If it still cannot open, you see why and a Try again button after a few seconds.',
        'Versus rooms got the same fix. Creating or joining a room can no longer hang without a message.',
      ] },
      { category: 'Systems', text: 'Duos fixes: pinging your teammate works, passed cards can triple, and watching a teammate in their Runeforge no longer locks you out.', details: [
        'Open your teammate view and right-click their shop, minions or hand to ping them. Your teammate sees it. The other team never does.',
        'Mentors can ping the screen they watch too.',
        'A card passed to you that makes your third copy now combines right away, Triple Reward and all.',
        'Your portrait, bottom right, always takes you back, even while your teammate has a Runeforge or Discover open.',
      ] },
      { category: 'Systems', text: 'New: live pings. Point at a card with Check, No, Question, Pass or Sell, or at a shop button with Check, No or Question.', details: [
        'Right-click a shop card, a minion, a hand card or a shop button in a game. On a phone, press and hold.',
        'Right-click a card twice quickly to inspect it. On a phone, tap it as before.',
        'A ping pops on its target. Pings fade after 5 seconds. Click one to clear it sooner. Moving the card clears it too.',
        'Everyone watching you sees your pings. In Duos your teammate sees them too. Opponents never do.',
        'Duos: open your teammate view to ping their cards. It shows on their screen.',
        'Being watched? Click a spectator in the top left to make them your Mentor. Their pings show on your screen only. Click again to remove them.',
      ] },
      { category: 'Systems', text: 'A Friends button in every game shows who is online, and right-click on a friend lets you watch or invite them.', details: [
        'The Friends button sits in the bottom right corner, next to Rules. Its number is how many friends are online.',
        'Press it to see your online friends and what they are doing. Press a friend to open their message panel. Messages are coming soon.',
        'Press anywhere else, or Escape, to close it. That press never touches your board.',
        'Right-click a friend (or press and hold on a phone), in game or on the Friends page: Spectate, Invite to lobby, Invite to Duos, Invite to spectate.',
        'Invite to lobby or Invite to Duos opens your room or party for you, then sends the invite. When they accept, they join you.',
        'Invite to spectate asks a friend to watch your game. When they accept, they are watching.',
      ] },
      { category: 'Systems', text: 'Spectators and emotes are tidier, bigger and easier to read.', details: [
        'Spectators now stand in one neat column at the top left, with bigger portraits and names.',
        'Emotes are bigger, on every screen and on phones.',
        'Each emote now sits level with the portrait it comes from, tucks over its edge, and is sized to match it.',
        'Emotes never cover each other. When several land at once they spread out, or wait a moment for room.',
        'Emotes beside the lobby rail and your opponent no longer show their words backwards.',
      ] },
      { category: 'Systems', text: 'Friends now shows what your friends are doing, in more detail.', details: [
        'Outside a game you see where they are, like Main menu, Browsing Career, Browsing the Leaderboard or Watching a replay.',
        'You also see when they are in a Versus room or a Duo party, how many players are in, and when it is starting.',
        'In a game you see the round and what they are doing: Picking a hero, Shopping, Ending turn, or Fighting and who.',
        'When a game ends you see Won the game, or the place they finished.',
        'Hover or tap a friend to see everything: Health and Armor, tier, place, teammate and players.',
        "Rather not share? Turn off Show friends what I'm doing in Settings. Friends then only see Online, or In a game with its mode.",
      ] },
    ],
  },
  {
    date: '2026-10-28',
    changes: [
      { category: 'Systems', text: 'Watching a Versus match to the end earns spectator XP again.', details: [
        'Watching a Versus 1v1, Group or Duos match to the end gives the same XP as watching any other game.',
      ] },
      { category: 'Systems', text: 'Friends now shows you as online the whole time your game is open.', details: [
        'Before, a game left in a background tab could show as Offline to your friends.',
        'Closing the game now shows you as Offline to your friends right away.',
      ] },
      { category: 'Systems', text: 'Frozen Taunt minions now get the same ice ring as every other minion, fitted to their shield.' },
      { category: 'Systems', text: 'Live Games now shows every game being played, and you can watch any of them.', details: [
        'Versus 1v1, Versus Group, Versus Duos and Ranked Duos games are listed, with every player\'s name.',
        'Casual and Practice games are listed too. Each row says what kind of game it is.',
        'A friends-only room only shows to the host\'s friends.',
      ] },
      { category: 'Systems', text: 'Friends now shows how a friend\'s game is going, and every game has a Watch button.', details: [
        'See their hero, the round, and whether they are shopping or fighting.',
        'See their Health and Armor, their tavern tier, and their place, like "3rd of 5 left".',
        'In Versus you see who is playing.',
        'Watch takes you straight into their game, Practice included.',
      ] },
      { category: 'Systems', text: 'The game board has a fresh, cleaner look.', details: [
        'The board now sits on an oak plank backdrop and casts a soft shadow onto it, with a matching version for combat.',
        'Pick what lies behind the board in Settings, under Board backdrop: Oak planks (the default), Cobblestone, Aether Stone, Sand or Stone Pavers.',
        'The board is a little bigger, and the buttons around it are a little bigger too.',
        'The end-of-turn crystal fuse is longer and slimmer.',
        'Your rune and quest slots have sharper gold rings with a glass shine, even while empty. Your opponent\'s rune slots match them in combat.',
        'Hovering your hero portrait shows a softer shadow that stays under your portrait frame, with larger text.',
        'Dragging a minion from your hand makes room on your board a little sooner.',
      ] },
      { category: 'Systems', text: 'Master hero titles have a new look. They glow, shimmer and sparkle.', details: [
        'The gold and red plate is gone. The name now shines in ice blue and violet.',
        'A light sweeps across it and a small star twinkles beside it.',
        'Both stop when your device asks for reduced motion.',
        'It is bigger on phones, so it is easy to read.',
      ] },
      {
        category: 'Systems',
        text: 'Fix: an Imp you get from any source now carries your Imp buffs.',
        details: [
          'An Imp from Underdweller\'s Discover used to arrive as a plain 1/1. It now lands with your Imp buffs.',
          'The same goes for a bought Imp and an Imp sent to your hand during combat.',
          'Discover options now show the stats the minion will land with.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Collection achievement, Plushie Collector: own every Plushie Beast skin to earn a unique reward.',
        details: [
          'Find it in Career, Achievements, under the new Collection category, with a progress bar.',
          'The reward is only available from this achievement. If you already own every Plushie Beast, it is yours the next time you play.',
        ],
      },
    ],
  },
  {
    date: '2026-10-27',
    changes: [
      {
        category: 'Balance',
        text: 'Set 3: four new minions, Gramps and Zapdash reworked, and a few tier and Gold changes.',
        details: [
          'New: Studious Steven (Tier 4 Dragon, 6/4). Shout: Cast Quick Study.',
          'New: Choosey Dragon (Tier 3 Dragon, 3/4). Rally: Cast Tribes Choice on the minion to the right of this.',
          'New: Riftwalker (Tier 6 Dragon, 8/8). Avenge (3): Cast Waking Rift.',
          'New: Beer Gut Bud (Tier 5 Dwarf, 6/2). Shout and Echo: Get a Dwarven Ale.',
          'Gramps: Sell now gives your Rubies +1 Attack and casts a Ruby on a friendly Kobold.',
          'Zapdash: now Pummel (12). Summon a Gemheart Golem and cast 2 Rubies on it. Twice per combat.',
          'Goldvein: Pummel now gives 2 Gold next turn (was 3).',
          'Whispwarder: now Tier 4 (was Tier 5).',
          'Falx and Doubletap Brewer have left Set 3.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode: Midas, Keshi, Quillen and Disco Dan now have all six Ancient powers.',
        details: [
          'Ancients are only in the Scene Builder test mode for now.',
          'Midas: Gold Pouch Echoes, 3 Gold Pouches, Start of Turn Ward, Gild Triple Rewards, Start of Turn Gilding, and Gilded minions that grow together.',
          'Keshi: an Avenge that advances the Crown, cheaper minions of your Tier, keywords on Triple Reward picks, Tier 7 Crown offers at Tier 6, a Beyond the Summit each turn, and double Crown progress.',
          'Quillen: Rise on Archive Echo picks, max Gold per Archive, a Paragon, a 2 minion Archive, a passive minion of your top type, and two Discovers for three types.',
          'Disco Dan: a locked Echo minion with Rise, 1 Gold Setlist copies, Ward and Flurry on your Setlist, a locked Tier 7, cheaper upgrades, and Setlist Gilds at 2 copies.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Ranked Duos party is now its own screen, apart from Versus.',
        details: [
          'Your team name is shown big at the top. Either teammate can rename it between games.',
          'The party has just Invite player, Start game and Back.',
          'Back takes you to the mode screen. Leaving the party before the game starts never costs rating.',
          'Ranked Duos parties no longer show in the Versus room list.',
        ],
      },
      {
        category: 'Systems',
        text: "Duos: your teammate's portrait now shows what they are up to.",
        details: [
          'When your teammate upgrades their shop, the tier-up burst plays over their portrait.',
          "While the round waits on your teammate's End of Turn, their portrait glows gold so you know the game is still going.",
          "The lobby rail holds each team in one slot: both players together, the team name, and the team's Health once.",
        ],
      },
      {
        category: 'Systems',
        text: 'Live games: the End Turn gem is now a Ready button you can switch on and off.',
        details: [
          'In Versus and Ranked Duos it reads "Ready up". Once you are ready it stays lit with a green glow. Press it again before 0:00 to cancel.',
          'The gem only cracks once the round has closed and the fight is on its way.',
          'Your End of Turn effects now start as soon as the round closes, so the fight opens sooner.',
        ],
      },
      {
        category: 'Systems',
        text: "Versus: Mend's Armor now shows to everyone right away, and nobody is shown knocked out before you see the fight that did it.",
        details: [
          "Cast Mend in the shop and every player sees your new Armor within a second. In Duos it is your teammate's Armor too.",
          "Other players' Health and Armor change when you leave the fight, never before it plays.",
          'Spectators in a group match see the same numbers as the player they watch.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ranked Duos: at 0:00 the round now waits until both teammates are ready. No more 5 second countdown.',
        details: [
          'A teammate who disconnects counts as ready, and the round still goes on its own 30 seconds after 0:00.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus is steadier. A player who drops and comes back now ends the pause on their own, and a round can no longer freeze at End of Turn.',
        details: [
          'All Versus modes: when the player who paused the game reconnects, a 3, 2, 1 countdown starts and play goes on. Nobody has to press Resume.',
          'A slow connection no longer pauses the game by mistake. A player counts as gone after about 14 seconds with no signal.',
          'If a fight takes too long to settle, the game asks for it again every 10 seconds. If it still cannot settle after 90 seconds, the match ends with no winner and nobody loses anything.',
          'A Versus match that everyone has left now closes on its own after 10 minutes, so the room is free again.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus on your screen is steadier too: End Turn never gets stuck, and coming back to the game never pauses the match on you.',
        details: [
          'Fights start sooner when the clock runs out.',
          'Coming back to the game sends your presence first.',
          'After the reconnect time, anyone can unpause for a player who came back.',
          'A pause during Hero Select now shows on screen.',
          'Lost End Turn and End Combat signals are sent again.',
          'A match that ends with no winner says "No result".',
          'In Duos, your teammate portrait sits in its proper place on large screens.',
        ],
      },
      {
        category: 'Systems',
        text: 'Twenty-nine new minion skins in chests, for many of the most-played cards that had none.',
        details: [
          'Prospector, Chronos, Lastlight, Tapkeeper, Bob Blart, Geode Guardian, Market Tormentor, Blazer, Grimoire, Flutterbutter, Right Hand Hank, Sharpshooter, Cave Cutter, Jewel and Spell Warden each get their first skins.',
          'Plushie Armadiyo completes the Plushie Beast line.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: coming back to the game after switching apps no longer shows an error.',
        details: [
          'A hiccup on the way back now recovers by itself. If it cannot, you see Game paused with one Continue button.',
          'A save sent just before you switched apps no longer says your game moved to another device.',
          'Versus and Duos matches catch up the moment you come back.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: Recent Games, Live Games, Career and Settings now fit a phone screen.',
        details: [
          'Recent Games shows the game list beside the open game, with the board, runes and Replay in view. The page scrolls.',
          'Live Games lists each game on one row with a big Watch button.',
          'Career: the Heroes tab, Practice games, Seasonal Ranked, the trends and your Ranked Duos teams are easier to read.',
          'Settings is one tall panel with full-width rows, bigger text and switches, and Done always in reach.',
          'Friends rows and empty pages are easier to read.',
        ],
      },
      {
        category: 'Systems',
        text: 'Sixteen new Card Plates in chests.',
        details: [
          'Legendary: Burden, Divine, Mytho, Plasma, Shotsun, The Last Plate and Wither.',
          'Rare: Gryphon, Huffle, Raven and Slyther. Epic: Elder, Nimbus 2K, Tattle and Trichalice. Ancient: Gjally.',
        ],
      },
      {
        category: 'Systems',
        text: 'Nine more Plushie Beasts in chests.',
        details: [
          'Plushie Beardsley, Beev, Sunmane, Bullseye, Packstrider, Wolvie, Kennelmaster, Raven and Sea Urchin.',
        ],
      },
      {
        category: 'Systems',
        text: 'Freezing the shop now encases each card in a ring of jagged ice that grows in from the top down.',
      },
      {
        category: 'Systems',
        text: 'Spell cards now glow a cool blue when hovered, and the glow hugs the spell frame instead of spilling past it.',
      },
      {
        category: 'Systems',
        text: 'Unfreezing the shop now shatters the ice off each card in a burst of frost.',
      },
    ],
  },
  {
    date: '2026-10-26',
    changes: [
      {
        category: 'Systems',
        text: 'The end-of-turn countdown is now a crystal fuse that burns into the End Turn gem.',
        details: [
          'A second before the last 20, a blue crystal fuse appears with a flash and a soft twinkle. It then burns away from left to right, and the broken crystal is pulled into the End Turn gem, swirling faster as time runs out. No two turns look quite the same.',
          'At 0:00 everything collapses into the gem, which stays charged and humming until you press End Turn.',
          'End Turn strikes the gem to release the charge. End your turn early and the rest of the fuse flashes and fades away.',
          'Versus: the gem now strikes when the round starts on its own, too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Twenty-two new minion skins in chests, including a whole line of cuddly Plushie Beasts.',
        details: [
          'Plushies: Hawkus, Oona, Panther, Tort, T-Rex, Vicious, Wooly, Dawnclaw, Echohorn, Solaris, Beetle, Elderhorn, Grim and Spots.',
          'Dawnclaw: Frostclaw, Stoneclaw and Pinata Claw. Echohorn: Stormhorn and Snowyhorn. Spots: Solar Spots. Roomworks: Cyborg Roomworks and Voidworks.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: smoother play and effects no longer go missing.',
        details: [
          'Effects come back on their own if the phone drops its graphics, for example after you switch apps.',
          'Lighter work for the phone during the shop timer, the Gold coin and Inspect.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus: End Turn is now a ready signal. You can keep playing after pressing it, and press it again to take it back.',
        details: [
          'After End Turn you can still buy, sell, roll, play, level up, pass, move your board, freeze and watch your teammate. Nothing greys out.',
          'Your board as it is when the round starts is the board that fights.',
          'Press End Turn again before the clock reaches 0:00 to take your ready back.',
          'At 0:00 shopping still ends as before, and you stay ready.',
          'Works the same in every Versus mode: 1v1, 3 to 4 players, Duos and Ranked Duos.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus: the fight starts much sooner once everyone is ready or the clock runs out.',
      },
      {
        category: 'Systems',
        text: 'Duos: your hero portrait stays yours in combat. Your teammate tags in beside it while their board fights.',
        details: [
          'The teammate portrait fades out of the bottom right and fades in over your hero, then goes back when your board steps in.',
          'The teammate portrait no longer shows a Health box (the team Health shows under your own hero).',
          'The teammate portrait now sits clear of the lobby rail.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: the main menus are rebuilt for phone screens.',
        details: [
          'The menu, Play, Career, Leaderboard and Collection now have their own phone layouts, with bigger text and buttons.',
          'The side menu fits the screen. Lists scroll, and they fade at the edge when there is more.',
          'Leaderboard: the top three sit in compact cards above the list, and your own row stays at the bottom.',
          'Collection: the categories are one row you swipe sideways.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ranked Duos: team up with a friend and face three other teams.',
        details: [
          'Pick Duo on the Ranked card, then Play. You land in your own party. Invite a friend, or join an open party.',
          'You and your teammate share one Health pool and fight together. The last team standing wins.',
          'Your team has its own rating and medal. Name your team between games.',
          'The host can keep the party to friends only.',
          "See the top teams on the Leaderboard's Duos tab, and your teams in your Career.",
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: Ruby targeting on phones.',
        details: [
          'The line from a Ruby or a targeted spell runs straight from the card to your finger again, on phones and on 60 Hz screens.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: Kringle and other repeating buffs no longer slow the game down.',
        details: [
          'Several Kringles (or Mother Moss, Striker and other "Repeat for every" cards) at End of Turn now share one short window, so four of them finish in about 4 seconds instead of 10.',
          'Every repeat still counts and the numbers still roll up to the exact final values.',
          'The sped-up repeats draw lighter ribbons, so a long chain no longer floods the board with effects.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus rooms: taking a seat no longer pops.',
        details: ['Your card now lands in the seat from exactly where you let go of it, at its own size, with one smooth settle.'],
      },
      {
        category: 'Systems',
        text: 'Phones: tapping a Discover or choice option picks it again.',
        details: [
          'A tap on a Discover, Choose One or hero power option picks it, and a tap on a Runeforge rune buys it.',
          'Hold an option to see it big first. Its Pick button takes it.',
          'Tapping a card in the Shop, on your board, in your hand or in a fight still shows it big.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: effects drawing in the wrong place on phones.',
        details: [
          'On iPhone, effects could land up and to the left of the card they were meant for, or partly off the card. They now land on it.',
          'Effects on phones are also drawn a little sharper.',
          'Dragging a card on a phone does less work each frame, for a smoother drag.',
        ],
      },
      {
        category: 'Systems',
        text: 'You can now watch a player pick their hero. In Duos, click your teammate to see their hero choices.',
        details: [
          'Spectators see Hero Select live in every mode you can watch: Versus 1v1, Group and Duos, and ranked games in Live Games. They see the heroes on offer, a re-roll, and the pick, then follow the player into the game.',
          'Ranked games now show in Live Games from Hero Select.',
          "In Duos Hero Select, your teammate's portrait sits bottom right. Click it to see their heroes and their pick. Click your own portrait to go back.",
        ],
      },
      {
        category: 'Systems',
        text: "Friends: add friends, see who's online, and invite them to your Versus room.",
        details: [
          'Open Friends from the side menu. Add a friend by name and tag (like Name#1234) or from their Career page.',
          'See who is online, who is in a game and in which mode, and watch their ranked or Versus game.',
          'In a Versus room, press Invite friends. Your friend gets an invite they can accept for 2 minutes.',
          'Friends need a saved account. You can also block a player.',
        ],
      },
      {
        category: 'Systems',
        text: 'iPhone: damage numbers, tribe labels and other text now have their glow.',
      },
      {
        category: 'Systems',
        text: 'On iPhone, the Returning To Shop letters glow again, and the Now Facing poster lettering has its inked edge.',
      },
      {
        category: 'Systems',
        text: "Versus now uses Health and Armor like a normal game, with the same damage and cap. Duos teams share 30 Health plus both heroes' Armor. Summit adds +10 Armor in Versus again.",
        details: [
          "Hearts are gone from 1v1, 3-4 player and Duos games. Each player starts on their hero's Health and Armor.",
          "A lost fight costs the winner's tier plus each surviving minion's tier, capped each round like a normal game (Max dmg is shown beside the Round). Armor goes first. A draw costs nothing.",
          'Duos: the team shares one pool. The damage comes from the board that finished the fight.',
          "Your Health box, the rail, the opponent's block, the room seats and Previous match stats all show Health and Armor.",
          'Duos: the team colour while watching your teammate no longer covers your hero, name and Health box.',
        ],
      },
      { category: 'Systems', text: "Compendium: Rune Rewards now lists every minion your set's runes can give, and search finds them." },
      {
        category: 'Systems',
        text: 'Fixed: a hero power you gain mid-game now shows its own art.',
        details: [
          'The new power fully replaces your old one. Its name, text and art now show on the button.',
          'A rune you picked with your old hero power (the Runesmith and Guardian forges) stops working when the power is replaced. Runes you bought at a Runeforge keep working.',
        ],
      },
      { category: 'Systems', text: "Other players' portraits now show in Versus rooms and the Leaderboard." },
      {
        category: 'Systems',
        text: 'Phones: pressing a card in hand no longer covers the board.',
        details: [
          'The card grows up from where it rests in your hand and stops below the Shop, still large enough to read.',
          'Phones: the Compendium shows its cards at their normal size on iPhone.',
          'Phones: the menu side bar and the title menu no longer overlap themselves when you have a saved run and the Collection.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: passing a card is now a magic stream, and your teammate\'s portrait matches yours.',
        details: [
          'A card you pass dissolves where you let go and streams into your teammate\'s portrait, which flashes as it lands.',
          'A card passed to you streams out of their portrait and forms in your hand. No more flipping cards.',
          "Your teammate's portrait is now the same size as yours, wears their portrait frame, and shows the team's hearts.",
          'In fights, the hero portrait on each side simply switches to whoever is fighting. The "steps in" sign is gone.',
        ],
      },
    ],
  },
  {
    date: '2026-10-25',
    changes: [
      { category: 'Systems', text: 'Fixed the trip back to the Shop flickering or showing its scene late, especially the first time in a game.' },
      {
        category: 'Balance',
        text: "Gilded Kennelmaster now adds up its two best copies' bonuses instead of doubling them.",
        details: [
          'A +16 and a +10 Kennelmaster now gild into a +26 one. Two fresh copies give the printed +4. Each Avenge after that adds +4.',
          'Trophy Stalker, Beardsley, Vicious and Alchemist Brisbane gild the same way: the Gilded copy starts at the two best copies added together.',
        ],
      },
      {
        category: 'Systems',
        text: 'Duos: you can now pass a card back to your teammate.',
        details: [
          'A card your teammate just passed you can go straight back. You can pass the same card again later in the turn too. Each pass costs 1 Gold.',
          'Only cards in your hand can be passed. Minions on your board stay with you.',
          "While you hold a card over your teammate's portrait, its border glows teal if letting go will pass it, or red if it will not (not enough Gold, a full hand, a teammate who is away).",
        ],
      },
      {
        category: 'Systems',
        text: 'Versus: Watch now opens a live 3-4 player match.',
        details: ['Joining a running 3-4 player match, or pressing Watch in the room, now always opens on a player still in the match, even when some players are already knocked out.'],
      },
      {
        category: 'Balance',
        text: 'Fixed: a Risen Gem Carver no longer summons Golems with the Rubies of the original.',
        details: [
          'A minion that Rises in combat comes back as a fresh copy with no Rubies on it, so a Risen Gem Carver summons plain 1/1 Golems. The card in your Shop keeps all its Rubies.',
          'Gem Crypt still lets a Risen minion keep its Rubies.',
          'A Risen Ashen Heir also starts with no stored Imp stats.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: tap a card to inspect it. A bigger game and a sharper Inspect.',
        details: [
          'Tap any card to see it big: the Shop, your board and hand, fights, Discover and Choose One picks, Runeforge runes and scouted boards. Buy and Pick buttons on the big view take the card.',
          'Holding a card no longer opens it. Hold and move to drag it as before.',
          'Holding still works for emotes on your portrait, muting a spectator and pinning a lobby seat.',
          'The game is drawn about 5% larger on phones, with every piece still in its place.',
          'The big card view and a card popped up from your hand now load their art at full detail, so they look crisp.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: fixed the Shop not drawing on iPhone.',
        details: [
          'On an iPhone the Shop minions showed only their Attack and Health in one spot, the lobby list was tiny and Tier, Freeze and the Refresh cost were huge. The whole game now draws at its proper size in Safari and from the Home Screen.',
        ],
      },
      { category: 'Systems', text: "Duos: switching to your teammate's board and back is now a quick, clean cross-fade instead of a sliding panel, and twice as fast." },
      { category: 'Systems', text: 'A refreshed ASCENT logo on the loading screen, title screen and hero select.' },
      {
        category: 'Systems',
        text: 'Duos: a card your teammate passes you now grows as it flies from their portrait to your hand, and their portrait stays in the bottom right during fights.',
        details: [
          'The passed card leaves their portrait at the size of the portrait and keeps growing until it lands full size in your hand, turning face up on the way.',
          'The portrait of your teammate stays bottom right while the fight plays, so you always see who you are fighting beside.',
          'A card is passed only when you let go of it over the portrait itself. Letting go anywhere else plays or drops it as usual.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus Duos: who fights first on your team is now picked at random each round.',
        details: [
          'Each round it is a 50/50 for each team. Nobody can change it.',
          'The plate above the rail says who fights first for the whole shop.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus Duos: a new 2v2 room mode. Team up and fight as a tag team.',
        details: [
          'Pick 2v2 in Room options. The left seats are one team, the right seats the other.',
          'One fight a round. When your board falls, your teammate\'s board flies in against whatever is left.',
          'Seven hearts per team. A loss costs 1 heart, or 2 if the winners never needed their second board.',
          'Your teammate\'s portrait sits bottom right. Drag a card from your hand onto it to give it to them. It glows when the pass will work. It costs 1 Gold. A full hand refuses it, and so does a teammate who is away.',
          'Click your teammate\'s portrait, or hold Tab, to watch their board live. Click your own portrait, press Esc, or let go of Tab to return.',
          'The plate above the rail says who fights first.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus: the Summit modifier now only unlocks Tier 7. It no longer adds Armor.',
      },
      {
        category: 'Systems',
        text: 'Versus: room options open in a cleaner centered window.',
        details: [
          'The room darkens behind it. Close it with the X, a click outside it, or Esc.',
          'Mode and Modifier each have their own section. Every choice says what it does in one line.',
          'Only the host can change them. Everyone else sees the room\'s choices, greyed.',
        ],
      },
    ],
  },
  {
    date: '2026-10-24',
    changes: [
      {
        category: 'Systems',
        text: '3-4 player Versus: Previous match stats now show the whole table, and players earn their XP when they finish.',
        details: [
          'Previous match stats show your place, every player with their place and hearts, and who you fought each round.',
          'Four players earn 125, 80, 50 and 50 XP. Three players earn 125, 50 and 50.',
          'A full room shows every player card\'s record.',
          'Fixed: a spectator\'s screen could reopen on the last fight after the match ended.',
          'Fixed: a spectator who watched to the end could miss their XP when the last fight ran long.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: the game is bigger and laid out like desktop, with every piece in its place. Press a card in hand to see it in full.',
        details: [
          'On a phone in landscape the game zooms in past the plain fit, and every piece keeps its desktop seat on the board.',
          'Your hand rests low with its cards as on desktop. Press a card to see it very large, text and all.',
          'On the board, Attack and Health sit a little further in, so neighbours never overlap.',
          'The Runeforge covers the whole screen and its rune text reads at the size of the Shop labels.',
          'The menus read at phone size: Patch Notes, Settings, the Compendium, Practice, the Leaderboard and more.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 2 balance: Tunneller Rik, Cave Cutter, Scrapper, Gem Carver, Beev, Big Huggies and Big Brain Billy changed.',
        details: [
          'Tunneller Rik: Rally now gets 1 random Ruby (was 2).',
          'Cave Cutter: Choose One is now give your Rubies +1/+1 (was +2/+1), or get 4 Rubies.',
          'Scrapper: now Tier 2 and 3/1 (was Tier 3, 5/1). Echo: your Rubies gain +1 Attack (was +1/+1).',
          'Gem Carver: now Tier 4 (was Tier 3).',
          'Beev: when a Beast attacks, give it and this +2/+1 (was +2/+2).',
          'Big Huggies: Taunt. Echo: get 2 Staves of Guel (was 2 Picnics).',
          'Big Brain Billy: now gains +2/+2 when you cast a Shop spell (was +1/+1).',
        ],
      },
      {
        category: 'Systems',
        text: 'The Engraved keyword now reads: Keeps all stats and effects gained during combat.',
        details: ['A wording update. Engraved minions keep the stats and keywords they gain in a fight, as before.'],
      },
      {
        category: 'Systems',
        text: 'Versus games and watching a game to the end now earn account XP.',
        details: [
          'Versus pays half the XP of a normal game with the same finish. A 1v1 win is 125 XP and a loss is 50.',
          'Watching a ranked game or a Versus match to the end pays 50 XP, once per game.',
          'When a game you are watching ends, the gates close and open on the menu with the result and your XP.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus rooms now have options. The host can switch a room between 1v1 and a new 3-4 player mode, and add a modifier, between games.',
        details: [
          '3-4 players: everyone meets everyone in turn. With three players, one player faces a copy of another player\'s board each round.',
          'Each player has 7 hearts. Beating a copy never hurts the player it copied. Last one standing wins.',
          'In a 3-4 player game the lobby rail shows every player and their hearts, plus the Copy while one is in play.',
          'Modifiers: Freedom (your first minion each turn is free) or Summit (the shop reaches Tier 7).',
          'The room list shows each room\'s mode. Everyone in the room is told when the host changes the options.',
          'Spectators pick which fight to watch. Versus stays unranked.',
        ],
      },
      { category: 'Systems', text: "Rebirth's glow no longer cuts off in a straight line." },
      { category: 'Systems', text: 'Fel Spikes now shows its spikes when a Start of Combat rune triggers its Echo.' },
      {
        category: 'Systems',
        text: 'A triple made at the start of your turn now plays once you are back in the shop.',
        details: [
          'It used to play during the trip back from combat, where you could hear it but not see it.',
          'On a Runeforge turn it waits until you have picked your rune.',
        ],
      },
      {
        category: 'Balance',
        text: 'Conductor reworked: every time any Conductor Shout triggers, all your Conductors improve by +3/+3 for the rest of the game.',
        details: [
          'Shout: give adjacent minions +3/+3. Improve all Conductors by +3/+3 this game.',
          'The improvement is shared. A Conductor in the Shop, in a Discover or in your hand already shows the bigger number.',
          'Every trigger counts, not just playing it. Moira, Ryme and other Shout triggers improve it too.',
          'A Conductor triggered in combat gives its neighbours stats for that fight only, but the +3/+3 improvement stays.',
          'Gilded Conductor doubles the stats it gives. The improvement is still +3/+3.',
        ],
      },
    ],
  },
  {
    date: '2026-10-23',
    changes: [
      { category: 'Systems', text: 'Hero powers and Equipment you can use right now glow much brighter in the Shop, so you never miss one.' },
      {
        category: 'Balance',
        text: "Mirrorwing now also casts again when it's in the Shop.",
        details: [
          'The first Shop spell you cast on a Mirrorwing in the Shop each turn casts again, just like on your board.',
          'It still only happens once per Mirrorwing per turn. Buying it after that does not give it another one that turn.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion summoned into the slot of a minion that Rises now attacks before it.',
        details: [
          'When a minion with Rise or Rebirth dies on its own attack and its Echo summons into its slot, those summons attack next.',
          'The returned minion attacks after them, then the rest of the board in order.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: sound effects load ahead of time and sound clearer.',
        details: [
          'The Shop and fight sounds load before the first Shop instead of after the art.',
          'Your hero, your cards and the minions in a fight have their sounds ready before they play.',
          'Sounds play at full quality instead of a reduced one.',
        ],
      },
      { category: 'Systems', text: 'Phones: crash reports now send reliably.' },
      {
        category: 'Balance',
        text: 'New Dragon in Set 3: Nitrogen.',
        details: [
          'Nitrogen is a Tier 5 6/6 Dragon: when a Dragon attacks, cast Growth.',
          'Its own attacks count. Growth gives your minions +2/+2 for the rest of that fight, plus your spell power.',
          'Gilded Nitrogen casts Growth twice.',
        ],
      },
      {
        category: 'Systems',
        text: "The opponent's hand keeps the cards they gained during the fight.",
        details: [
          'It no longer drops back to their starting cards when the fight ends or after you skip.',
          'Watching a replay, the hand shows the cards they held at that point in the fight.',
        ],
      },
      {
        category: 'Systems',
        text: 'Skip has moved onto the End Turn diamond: it glows gold while a fight can be skipped, and clicking it skips.',
        details: [
          'Hover the glowing diamond during a fight to see Skip Combat.',
          'Once the fight ends the diamond goes back to ending combat as before.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new trip back to the Shop: after each fight the camera drops into a sunny valley, RETURNING TO SHOP pops up in the sky, and you fly through the glowing doorway of the Shop.',
      },
      { category: 'Systems', text: 'The Now Facing poster is easier to read, and it and the return trip fit every screen shape, including ultrawide and windowed.' },
      { category: 'Systems', text: 'Fixed a split-second gap at the bottom of the screen as the gate lands.' },
      { category: 'Systems', text: 'The trips to and from combat are quicker, and the flash into the Shop valley is now sky blue.' },
      { category: 'Systems', text: 'Match History and Recent Games show bigger minions.' },
      { category: 'Systems', text: 'Compendium: the Runes tab can filter Basic or Epic runes.' },
      { category: 'Balance', text: 'Whisp and Gatherer leave Set 3.' },
      {
        category: 'Balance',
        text: 'Runes are cheaper. Basic runes that cost 3 to 5 Gold cost 1 less, and 6 or more cost 2 less. Epic runes that cost 4 to 7 Gold cost 1 less, and 8 or more cost 2 less.',
        details: [
          'Basic runes:',
          'Actioned Beasts: 3 to 2',
          'Afterglow: 3 to 2',
          'Aftermarket: 3 to 2',
          'Altar: 3 to 2',
          'Basic Beasts: 3 to 2',
          'Basic Celestials: 3 to 2',
          'Basic Demons: 3 to 2',
          'Basic Dragons: 3 to 2',
          'Basic Dwarves: 3 to 2',
          'Basic Kobolds: 3 to 2',
          'Basic Spirits: 3 to 2',
          'Basic Undead: 3 to 2',
          'Blood and Coin: 3 to 2',
          'Body Counting: 3 to 2',
          'Brood: 3 to 2',
          'Call and Answer: 3 to 2',
          'Carrion Coin: 3 to 2',
          'Catacomb: 3 to 2',
          'Choices: 3 to 2',
          'Chorus: 3 to 2',
          'Chosen Vessel: 3 to 2',
          'Closing Time: 3 to 2',
          'Combatative Rubies: 3 to 2',
          'Deep Breaths: 3 to 2',
          'Defiant Wings: 3 to 2',
          'Drake Skull: 3 to 2',
          'Echoing Kobolds: 3 to 2',
          'Echoing Shouts: 3 to 2',
          'Efficient Tooling: 3 to 2',
          'Ember Inheritance: 3 to 2',
          'Encore: 3 to 2',
          'Engraving: 3 to 2',
          'Epic Forge: 3 to 2',
          'Eventide: 3 to 2',
          'Evolution: 3 to 2',
          'Festival Wages: 3 to 2',
          'Fresh Pages: 3 to 2',
          'Gambling: 3 to 2',
          'Gem Crypt: 3 to 2',
          'Gemmed Decisions: 3 to 2',
          'Golden Splinter: 3 to 2',
          'Goleming: 3 to 2',
          'Grave Refreshment: 3 to 2',
          'Gravedigger: 3 to 2',
          'Heralding Star: 3 to 2',
          'Infernal Ink: 3 to 2',
          'Kindred Hand: 3 to 2',
          'Last Call: 3 to 2',
          'Loose Tongues: 3 to 2',
          'Lorekeeping: 3 to 2',
          'Merchant\'s Chorus: 3 to 2',
          'Open Enrollment: 3 to 2',
          'Pair: 3 to 2',
          'Pendant: 3 to 2',
          'Refraction: 3 to 2',
          'Refrain: 3 to 2',
          'Scattered Light: 3 to 2',
          'Scout: 3 to 2',
          'Second Wind: 3 to 2',
          'Showcase: 3 to 2',
          'Slaying: 3 to 2',
          'Small Fortune: 3 to 2',
          'Soul Toll: 3 to 2',
          'Spell Tempering: 3 to 2',
          'Spell-Fed Scales: 3 to 2',
          'Spending: 3 to 2',
          'Star Tap: 3 to 2',
          'Stellar Echoes: 3 to 2',
          'Structure: 3 to 2',
          'Sunpony: 3 to 2',
          'Thrift: 3 to 2',
          'Treasure Map: 3 to 2',
          'Trophy: 3 to 2',
          'War Chorus: 3 to 2',
          'Warding: 3 to 2',
          'Whetstone: 3 to 2',
          'Window Shopping: 3 to 2',
          'Aftershocks: 4 to 3',
          'Amplification: 4 to 3',
          'Ancient Expenditure: 4 to 3',
          'Backbeat: 4 to 3',
          'Baller: 4 to 3',
          'Bartering: 4 to 3',
          'Brew: 4 to 3',
          'Clockwork Promotion: 4 to 3',
          'Coffers: 4 to 3',
          'Compounding Wages: 4 to 3',
          'Consumption: 4 to 3',
          'Crowded Crypt: 4 to 3',
          'Deep Currents: 4 to 3',
          'Deep Feast: 4 to 3',
          'Display Case: 4 to 3',
          'Draconic Curiosity: 4 to 3',
          'Dragon\'s Pantry: 4 to 3',
          'Duplication: 4 to 3',
          'Echoed Arrival: 4 to 3',
          'Facetwright: 4 to 3',
          'Falling Embers: 4 to 3',
          'First Light: 4 to 3',
          'Five Banners: 4 to 3',
          'Flagship: 4 to 3',
          'Full Measure: 4 to 3',
          'Gilded Ledger: 4 to 3',
          'Gravity: 4 to 3',
          'Growing Chorus: 4 to 3',
          'Hatchery: 4 to 3',
          'Heavy Payroll: 4 to 3',
          'Hoardcalling: 4 to 3',
          'Hunting Bell: 4 to 3',
          'Kegheart: 4 to 3',
          'Kindling: 4 to 3',
          'Lantern Keeper: 4 to 3',
          'Last Rites: 4 to 3',
          'Living Magic: 4 to 3',
          'Muckbroker: 4 to 3',
          'Night Market: 4 to 3',
          'Overture: 4 to 3',
          'Pallbearer: 4 to 3',
          'Quick Release: 4 to 3',
          'Rallying: 4 to 3',
          'Rare Goods: 4 to 3',
          'Returning Pack: 4 to 3',
          'Rubywire: 4 to 3',
          'Ruinous: 4 to 3',
          'Runic Hoard: 4 to 3',
          'Seasoned Ledger: 4 to 3',
          'Shared Spoils: 4 to 3',
          'Spellmarket: 4 to 3',
          'Stampede: 4 to 3',
          'Tempering: 4 to 3',
          'Transcription: 4 to 3',
          'Traveling Festival: 4 to 3',
          'Underdog: 4 to 3',
          'Wake: 4 to 3',
          'Wheel: 4 to 3',
          'Accretion: 5 to 4',
          'Action: 5 to 4',
          'Bulk Order: 5 to 4',
          'Collector: 5 to 4',
          'First Round: 5 to 4',
          'Gem Sage: 5 to 4',
          'Hunger: 5 to 4',
          'Menagerie: 5 to 4',
          'Mountain Trade: 5 to 4',
          'Open Appetite: 5 to 4',
          'Reinvestment: 5 to 4',
          'Resonant Arms: 5 to 4',
          'Shopkeep: 5 to 4',
          'Soul Script: 5 to 4',
          'Spellslinging: 5 to 4',
          'Summit: 5 to 4',
          'Unbroken Vein: 5 to 4',
          'Warden: 5 to 4',
          'Epic runes:',
          'Ancient Den: 4 to 3',
          'Astral Draft: 4 to 3',
          'Attacking Gems: 4 to 3',
          'Blart: 4 to 3',
          'Bucky: 4 to 3',
          'Choir: 4 to 3',
          'Conductor: 4 to 3',
          'Conduit: 4 to 3',
          'Copycat: 4 to 3',
          'Crown: 4 to 3',
          'Crucible: 4 to 3',
          'Deathtouched Apple: 4 to 3',
          'Delayed Duplication: 4 to 3',
          'Dismantling: 4 to 3',
          'Dragon Breath: 4 to 3',
          'Dragonscale: 4 to 3',
          'Drakko: 4 to 3',
          'Dreamed Graves: 4 to 3',
          'Embers: 4 to 3',
          'Empty Hands: 4 to 3',
          'Festival Circuit: 4 to 3',
          'Flaming Dragon: 4 to 3',
          'Gem Golem: 4 to 3',
          'Gem Star: 4 to 3',
          'Gemspam: 4 to 3',
          'Grim Toast: 4 to 3',
          'Guiding Candle: 4 to 3',
          'High King: 4 to 3',
          'Inheritance: 4 to 3',
          'Keepsake Gem: 4 to 3',
          'Kobold Bebes: 4 to 3',
          'Liquidation: 4 to 3',
          'Living Treasure: 4 to 3',
          'Merry Christmas: 4 to 3',
          'Motherlode: 4 to 3',
          'Muster General: 4 to 3',
          'Ninefold Commerce: 4 to 3',
          'Open Grave: 4 to 3',
          'Overflow: 4 to 3',
          'Rising Echoes: 4 to 3',
          'Rosey\'s Garden: 4 to 3',
          'Runebound Brood: 4 to 3',
          'Runic Transposition: 4 to 3',
          'Satchel: 4 to 3',
          'Second Path: 4 to 3',
          'Secret Exchange: 4 to 3',
          'Spirit Crown: 4 to 3',
          'Starsong: 4 to 3',
          'Stoked Menagerie: 4 to 3',
          'Tempered Time: 4 to 3',
          'Transfusion: 4 to 3',
          'Twilight: 4 to 3',
          'Undertow: 4 to 3',
          'Voidmother: 4 to 3',
          'Wyrm\'s Hoard: 4 to 3',
          'Yazzus: 4 to 3',
          'Abomination: 5 to 4',
          'Adventuring: 5 to 4',
          'Aggressive Golems: 5 to 4',
          'Ancestral Roar: 5 to 4',
          'Anvil: 5 to 4',
          'Astral Refrain: 5 to 4',
          'Banquet Hall: 5 to 4',
          'Beastial Swarm: 5 to 4',
          'Bequeathed Secrets: 5 to 4',
          'Bottomless Cask: 5 to 4',
          'Bottomless Portrait: 5 to 4',
          'Cadence: 5 to 4',
          'Chipper Sticker: 5 to 4',
          'Combat Prowess: 5 to 4',
          'Counterpoint: 5 to 4',
          'Counterrotation: 5 to 4',
          'Crucible Choir: 5 to 4',
          'Dawnclaw: 5 to 4',
          'Deep: 5 to 4',
          'Deepening Vein: 5 to 4',
          'Dream Mirror: 5 to 4',
          'Endless March: 5 to 4',
          'Feast: 5 to 4',
          'First Claws: 5 to 4',
          'Food Chain: 5 to 4',
          'Growing Inferno: 5 to 4',
          'Guiding Star: 5 to 4',
          'Handy Flame: 5 to 4',
          'Herald: 5 to 4',
          'Investment: 5 to 4',
          'Last Tool: 5 to 4',
          'Lasting Cadence: 5 to 4',
          'Lasting Words: 5 to 4',
          'Living Echoes: 5 to 4',
          'Meteor Storm: 5 to 4',
          'Mirror March: 5 to 4',
          'Open Hand: 5 to 4',
          'Opened Vault: 5 to 4',
          'Overcharge: 5 to 4',
          'Red Giant: 5 to 4',
          'Restless: 5 to 4',
          'Savagery: 5 to 4',
          'Shared Revelry: 5 to 4',
          'Sold Choices: 5 to 4',
          'Soul Furnace: 5 to 4',
          'Sylus: 5 to 4',
          'Twin Tongues: 5 to 4',
          'Unbroken Scales: 5 to 4',
          'Vaultkeeper: 5 to 4',
          'Waking Dreams: 5 to 4',
          'War Council: 5 to 4',
          'Assembly: 6 to 5',
          'Baal: 6 to 5',
          'Bargain Bin: 6 to 5',
          'Double Fisting: 6 to 5',
          'Final Gate: 6 to 5',
          'Finality: 6 to 5',
          'Grand Workshop: 6 to 5',
          'Might: 6 to 5',
          'Open Constellation: 6 to 5',
          'Reconfiguration: 6 to 5',
          'Ruins: 6 to 5',
          'Ruptured Rubies: 6 to 5',
          'Second Showing: 6 to 5',
          'Shared Scripture: 6 to 5',
          'Spearline: 6 to 5',
          'Stolen Constellations: 6 to 5',
          'Supernova: 6 to 5',
          'Unity: 6 to 5',
          'Waking Reserve: 6 to 5',
          'Zoo: 6 to 5',
          'Banking: 7 to 6',
          'Den Mother: 7 to 6',
          'Mastery: 7 to 6',
          'Twin Gilding: 7 to 6',
          'Endless Appetite: 8 to 6',
          'Frontline Glory: 8 to 6',
        ],
      },
      {
        category: 'Systems',
        text: 'Career Heroes: click a hero to see its games in Match History and watch them back.',
        details: [
          'The hover panel on hero cards is gone.',
          'Click a hero to open Match History showing only that hero. Remove the hero chip to see every game again.',
          'Hero cards now show Net MMR, the rank points you gained or lost with that hero in ranked games.',
          'Sort heroes by games played, average placement or Net MMR.',
        ],
      },
      { category: 'Systems', text: 'Last Call and Return Customers have their emblem art.' },
      { category: 'Balance', text: 'Minions added to your hand during a fight can now be summoned from hand in that same fight.' },
      { category: 'Balance', text: 'Overflowing Crypt is now an Undead spell, offered in runs with Undead. It has new art.' },
      {
        category: 'Balance',
        text: 'Two new Dwarf runes in Set 3: Last Call and Return Customers.',
        details: [
          'Last Call (Basic, 3 Gold): After you Sell 3 minions, your next Dwarven Ale casts twice.',
          'Return Customers (Epic, 3 Gold): The first 2 Dwarves you Sell each turn return a plain copy to your hand.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 minion changes: Mariet, Adeptus, Gravus, Shardluck and Thymes.',
        details: [
          'Mariet: When you Sell 4 minions, get a Dwarven Ale (was a random Shop spell).',
          'Adeptus: now Tier 2 (was Tier 3). Echo: Give your Shop spells +1 Attack (was +1/+1).',
          'Gravus: now Tier 6 (was Tier 5) and 10/3 (was 8/3), and gains Taunt.',
          'Shardluck: now Tier 5 (was Tier 6) and 8/4 (was 8/5). Choose One: Cast 2 Rubies on each of your Kobolds, or cast Veinstorm 2 times.',
          'Thymes: now Tier 5 (was Tier 6) and 5/7 (was 8/10).',
        ],
      },
      {
        category: 'Balance',
        text: 'Two new Tier 7 minions: Vellum (Dragon) and Ending (Undead).',
        details: [
          'Vellum is a 12/8 Dragon. Equip Royal Edict (2): Improve your Shop spells by +2/+2. Your next 3 spells cast from hand this turn cast an additional time.',
          'Ending is a 1/1 Undead. When you Overflow a minion, give your Undead Aura +4 Health.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Set 3 spell: Overflowing Crypt.',
        details: ['Overflowing Crypt is a Tier 2 spell that costs 3 Gold. Start of Combat: Summon 2 Skeletons. If your board is full, the extra Skeletons Overflow.'],
      },
      { category: 'Balance', text: 'Picnic is no longer in Set 3.' },
      { category: 'Systems', text: 'Undead Army has new art.' },
      { category: 'Systems', text: 'Rune and quest hovers now show each card they grant only once. Lantern Keeper shows one Lantern of Souls.' },
      { category: 'Systems', text: "Traveling Festival no longer shows a growing number. Each Reveler's text now includes the rune's extra +2/+2." },
      { category: 'Systems', text: 'Opponent info now stays in place on unusual window shapes.' },
      { category: 'Systems', text: 'A minion summoned from your hand now shows it. The card lifts out of your hand and the minion forms in its slot with a small pulse. This works in combat and in the Shop.' },
      {
        category: 'Systems',
        text: "In combat you can now see your opponent's hand, face down, to the left of their runes.",
        details: [
          'The cards show the card plate your opponent has equipped. You only see how many cards they hold, never which ones.',
          'Cards your opponent gains during the fight appear in their hand as it happens.',
          'A minion they summon from hand lifts out of its card, and that card greys out for the fight.',
        ],
      },
    ],
  },
  {
    date: '2026-10-22',
    changes: [
      { category: 'Systems', text: 'Compendium: tribes are listed in alphabetical order.' },
      { category: 'Systems', text: 'Minion Book: the tribe filters show each tribe name in its colour, with no icon.' },
      { category: 'Systems', text: 'Emotes now have an 8 second cooldown (was 20).' },
      { category: 'Systems', text: 'Renamed two cosmetics: the Mushy Pee skin is now Mushy River, and the Sexy Darah emote is now Darahling.' },
      {
        category: 'Systems',
        text: "Spectators now see the player's emotes and their cursor during combat. Replays show them too.",
        details: [
          "Watching a ranked game live, the player's emote pops from their portrait, in the shop and in combat.",
          "Versus spectators see both players' emotes.",
          "The player's cursor stays visible through the fight, and hovering a minion opens its preview for the watchers.",
          "New replays show the emotes and the combat cursor at the moment they happened. Older replays play as before.",
        ],
      },
      { category: 'Balance', text: 'Picksy and Prismatic Pick now say "Discover 2 special Rubies". Same effect: the plain Ruby was never offered.' },
      {
        category: 'Balance',
        text: 'Grevlin & Co. no longer always eats by himself. A random friendly Demon now does the eating, and Grevlin can still be picked.',
        details: [
          'Every 3rd minion you sell, one random friendly Demon (Grevlin included) consumes the right-most minion in the Shop and gains its stats.',
          'Cards that count as every type can be picked too.',
          'Gilded Grevlin eats twice, and each bite picks its own random Demon.',
          'With no other Demon on your board, Grevlin eats, as before.',
        ],
      },
      {
        category: 'Systems',
        text: "Emote menu now has 8 slots. Everyone gets 5 new chat emotes: Hi, Good Choice, Too Nasty, It's Beasts and Lemon Approved.",
        details: [
          'The new emotes are free for every player, guests too. They never drop from chests.',
          'They fill your empty slots on their own. Change the order in Collections.',
          'Your first 4 slots stay as they were.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones: fixed a crash when starting a game.',
        details: [
          'Hero select, the ranked gate and the game itself now use far less graphics memory on a phone. The look is the same.',
          'If something looks out of place on your phone, Settings > Phone diagnostics > "Old stage in games" switches back to the old way.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new transition between the Shop and combat: a heavy wooden gate slams down, shows who you are facing on a nailed-up poster, then cranks back up.',
        details: [
          'Replaces the blue curtain, and nothing from the game flashes through it any more.',
          'The poster swings on its loose nail as the gate lands and as it is winched up.',
          'Its own sounds: a whoosh as it drops, a heavy thud with a cloud of dust on landing, and a winch and gears as it rises.',
          'Coming back to the Shop plays the same gate, with Returning to Shop on the poster.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Buffs list on a minion now shows damage it took in the Shop, so the list adds up to its stats.',
        details: [
          'Fel Spikes and Gasket can hit your own minions in the Shop. That damage is permanent, but the Buffs list only showed the gains, so a minion next to Rad Rachel could list hundreds of Health it did not have.',
          'Shop damage now gets its own line, for example "Fel Spikes (damage)", and losses read with a minus sign.',
        ],
      },
      {
        category: 'Systems',
        text: 'Counters under cards now show plain numbers like 1/3, never words. The Frack Attack counter now ticks during combat.',
        details: [
          'Rosey, Hellrider and Indy count Refreshes as 1/3, 2/3, 3/3 instead of "1 Refresh".',
          'Cards that act every few turns count up as 1/2, 2/2 instead of "2 Turns".',
          'Rune counters drop their words too: Rune of Unity reads 3/5, and the turn based runes read 1/2.',
          'The Frack Attack 3 attack counter goes up with every friendly attack in combat and resets when it comes back.',
        ],
      },
      {
        category: 'Balance',
        text: "Five new Kobold runes join Set 3: Refreshing Rubies, Ruby Sales, Goleming, Red Start and Rosey's Garden.",
        details: [
          'Refreshing Rubies (Basic, 2 Gold): every 4 Refreshes you press, free ones included, get a random Ruby.',
          'Ruby Sales (Basic, 1 Gold): every 3 minions you Sell, get a random Ruby.',
          'Goleming (Basic, 3 Gold): Avenge (5) summons a Gemheart Golem and casts 6 Rubies on it. It needs a free slot.',
          'Red Start (Epic, 3 Gold): at Start of Combat, cast a permanent Ruby on each of your Kobolds. Those stats stay after the fight.',
          "Rosey's Garden (Epic, 4 Gold): every Ruby you cast gives a random friendly minion +4/+5 for good, in the Shop and in combat.",
          'The two counting runes show their progress as a plain counter on the rune.',
        ],
      },
      {
        category: 'Balance',
        text: 'Five new Kobolds join Set 3: Boy Scout, Gramps, Zapdash, Frack Attack and Rosey.',
        details: [
          'Boy Scout (Tier 2, 3/3): Shout: Gain 2 free Refreshes.',
          'Gramps (Tier 3, 4/2): Sell: Cast a Ruby on all of your minions.',
          'Zapdash (Tier 3, 4/4): Pummel (10): Cast a Ruby on your Kobolds. Twice per combat.',
          'Frack Attack (Tier 4, 6/5): Start of Combat: Cast 3 Rubies on this. Repeat after 3 friendly attacks.',
          'Rosey (Tier 6, 2/2): When you cast a Ruby, this gains +2/+1 permanently. Improves every 3 Refreshes.',
        ],
      },
      { category: 'Balance', text: 'Boy Scout, Gramps, Zapdash, Frack Attack and Rosey have their art.' },
      {
        category: 'Balance',
        text: 'Kobold changes: Shardluck, Delver and Cavern Fiend are back. Kobe and Blazer leave. Dealski and Prismatic Pick are reworked.',
        details: [
          'Shardluck, Delver and Cavern Fiend return to the Kobold pool. Their stats and text are unchanged.',
          'Kobe and Blazer leave the Kobold pool.',
          'Dealski: when you play a Choose One card, get a random Ruby (was 2 Rubies).',
          'Prismatic Pick: Choose One: Discover 2 Rubies (was 1) or your next Choose One card this turn gains both effects.',
          'A Ruby Discover only offers the special Rubies, never a plain Ruby.',
          'The Prismatic Pick slot now shows when a both effects charge is armed.',
        ],
      },
      { category: 'Systems', text: 'The effect when a minion gets both Choose One options is remade.' },
      { category: 'Balance', text: 'Stellar Chorus, Shredder and Jumpstart Jules leave the Set 3 pool.' },
      { category: 'Systems', text: "Runes now show just their name, without 'Rune of'." },
      { category: 'Systems', text: '65 more runes have their emblem art. Every rune now has one.' },
      { category: 'Systems', text: '15 rune emblems are redrawn.' },
      { category: 'Systems', text: 'The five new Kobold runes have their emblem art.' },
      {
        category: 'Balance',
        text: 'Adeptus and Bicycle Bob move to Tier 3 with slightly lower stats (Adeptus 4/1, Bicycle Bob 3/7).',
        details: [
          'Adeptus: Tier 4 to Tier 3, 5/1 to 4/1. Its Echo is unchanged.',
          'Bicycle Bob: Tier 4 to Tier 3, 3/9 to 3/7. Its Overflow is unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Skip now fast-forwards the rest of a fight instead of cutting straight to the result, then slows back down so you see the hit that decides it.',
        details: [
          'The fight and its effects race at 20 times speed after you press Skip, under a fast-forward whir.',
          'It slows down smoothly to your normal replay speed for the final deciding blow.',
          'The game sounds fade back in as it slows, so the final blow plays with its sound.',
        ],
      },
      {
        category: 'Systems',
        text: 'Replays now show the recorded hand exactly as spectators see it live.',
        details: [
          'The cursor moves smoothly at the full rate and lands on the same card or button on any screen shape.',
          'A dragged card travels in the hand, the board opens its gap as it passes, and a refused drop springs back.',
          'Aim lines, hover previews, minimized overlays and a skipped fight all play back as they happened.',
          'Speed, pause and scrubbing work as before. Replays recorded before this update play as they always did.',
        ],
      },
    ],
  },
  {
    date: '2026-10-21',
    changes: [
      {
        category: 'Balance',
        text: '"When you have room" summons now wait for a free slot instead of giving up at the start of combat.',
        details: [
          'Rune of the Mirror March, Rune of the Warden and Rune of the Waking Reserve now summon the first time a slot opens in that fight, not only when your board has room at the start.',
          'A minion that Rises or Rebirths takes its own slot back, so it does not count as room.',
          'If several are waiting, they land in order, one per free slot. Mirror March copies your left-most minion as it is at that moment.',
          'A summon that never gets room is gone at the end of that fight.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 adds eleven new Basic Dragon runes.',
        details: [
          'Rune of the Runic Primer: get 2 Runebinds, and 2 more each turn.',
          'Rune of Loose Tongues: whenever you play a Dragon, get a random Whisper.',
          'Rune of Clear Voices: cast 3 different Whispers from hand in a turn to gain 2 Gold, once per turn.',
          'Rune of Spell-Fed Scales: whenever you cast a Shop Spell, a Dragon gets +6/+7.',
          'Rune of Borrowed Flame: a Whisper cast on a Dragon gives it +1/+1, and the rune grows each time.',
          'Rune of Spell Tempering: every 4 Whispers you cast make your Shop Spells +1/+1 for good.',
          'Rune of the Open Treasury: get a copy of the first Shop Spell you buy each turn.',
          'Rune of Deep Breaths: your first 2 Dragon attacks each combat cast Growth.',
          'Rune of Defiant Wings: Start of Combat, 2 Dragons get +3/+6 and Ward.',
          'Rune of the Final Utterance: Avenge (4), get a random Whisper and a Shop Spell.',
          'Rune of Ember Inheritance: your first Dragon with Echo to die each combat gives its Attack to your left-most Dragon.',
        ],
      },
      {
        category: 'Balance',
        text: 'Seven new Epic Dragon runes join the Set 3 Runeforge.',
        details: [
          'Rune of the War Council (5 Gold): at Start of Combat, cast Runebind on 3 random Dragons.',
          'Rune of the Growing Inferno (5 Gold): every Dragon attack in combat casts Growth.',
          'Rune of the Secret Exchange (4 Gold): every 3 Whispers you cast from hand, Discover a Shop spell.',
          'Rune of the Runebound Brood (4 Gold): Drake Pups you summon cast Runebind on themselves, in combat and in the Shop.',
          'Rune of Unbroken Scales (5 Gold): the first 2 times your Dragons lose Ward each combat, that Dragon gets +10/+10 and Ward back.',
          'Rune of Runic Transposition (4 Gold): a Whisper that gives a Dragon Health also gives it that much Attack. A +2/+3 Whisper gives +5/+3.',
          "Rune of the Wyrm's Hoard (4 Gold): every 3 Shop spells you cast from hand, your Shop spells get +1/+1 for the rest of the game.",
        ],
      },
      {
        category: 'Balance',
        text: 'Four new Epic Dragon runes for Whispers: Lasting Words, Twin Tongues, the Opened Vault and Bequeathed Secrets.',
        details: [
          'Rune of Lasting Words: the first Whisper you cast from hand on each Dragon each turn is permanent.',
          'Rune of Twin Tongues: Whispers cast from hand also cast on another random friendly Dragon.',
          'Rune of the Opened Vault: get a Shush. After you activate Jar of Secrets, your next Whisper cast from hand casts twice.',
          'Rune of Bequeathed Secrets: the first Dragon you sell each turn gives its Whisper stats to your left-most Dragon for good.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Sell keyword tip now shows on every card that mentions Sell, not only on "Sell:" cards.',
        details: [
          'The tip now explains both meanings: selling a minion for Gold, and "Sell:" effects that trigger when that minion is sold.',
          'Mariet, Valyou and Leeds show how close they are with the number counter under the card, and their text stays as printed. Leeds still shows its current buff.',
        ],
      },
      {
        category: 'Balance',
        text: 'An Engraved minion that loses a one-fight keyword and gets it back in combat now keeps it.',
        details: [
          'Example: a Maw of the Pit Ward that breaks, then comes back from a combat effect, is now kept for good.',
          'A one-fight keyword that is never lost, or lost and never regained, still lasts just that one fight.',
        ],
      },
      {
        category: 'Balance',
        text: 'Engraved minions now also keep keywords they gain in combat.',
        details: [
          'If an Engraved minion gains Ward, Taunt, Flurry or another keyword during a fight, it keeps it for good, even if it dies or the Ward breaks.',
          'Keywords from spells you cast in the shop for the next combat only still last just that one fight.',
          'A minion that Rises comes back as a fresh copy, and what that copy gains does not carry back.',
          'The fight recap shows what was kept, for example "+Ward".',
        ],
      },
      { category: 'Balance', text: 'Mark Eting is now Mariet and Salezar Sails is now Sailsey; both have their art.' },
      { category: 'Balance', text: 'Valyou and Leeds have their art.' },
      { category: 'Balance', text: 'The Indy minion has new art.' },
      {
        category: 'Balance',
        text: 'Four new Dwarves join Set 3, all built around selling: Sailsey, Mariet, Valyou and Leeds. Sell is now written as a keyword on every card.',
        details: [
          'Sailsey (Tier 2, 3/1): Sell: give your Dwarves +2/+3.',
          'Mariet (Tier 3, 2/6): when you Sell 4 minions, get a random Shop Spell. Gilded gets 2.',
          'Valyou (Tier 5, 6/9): when you Sell a minion, gain +3/+3. Every 4th time, also gain 2 Gold.',
          'Leeds (Tier 6, 6/8): when you play a Dwarf, give your Dwarves +2/+2. It goes up by +2/+2 every time you Sell 4 minions.',
          'The sell counts on Mariet, Valyou and Leeds carry over between turns and show on the card.',
          'Sell now reads as a capitalised keyword in all card, rune, hero and Equipment text. Nothing about how selling works has changed.',
        ],
      },
      {
        category: 'Balance',
        text: 'A minion that comes back with Rise or Rebirth starts its "per combat" limits fresh.',
        details: [
          'Pummel limits reset on a return: Tauntbreaker, Impossible Todd, Kobe, Han Gover, Goldvein and Maestro Lux.',
          'Evolving Abomination can double twice more. Brood Matron can summon 3 more Imps. Whaloo can cast 3 more Runebinds.',
          'Immune Iggy and Bounty Bot are immune on their first swings again, and show their shield again.',
          'Gryphon can earn up to 4 more free refreshes. Yeti can throw a hit back once more.',
          'Each return resets them once. Limits shared by your whole side, and "per turn" limits, are unchanged.',
        ],
      },
      {
        category: 'Balance',
        text: 'On a Summit run, Discovers and Elevation Ritual only reach Tier 7 when your Shop is Tier 7.',
        details: [
          'This matches every other random pick, which already needed a Tier 7 Shop.',
          'On a Tier 6 Shop, Elevation Ritual turns a Tier 6 minion into another Tier 6 minion.',
        ],
      },
      {
        category: 'Systems',
        text: 'New cosmetics: fourteen new hero and minion skins join the chests.',
        details: [
          'Hero skins, Rare: Golf Midas and Morning Midas.',
          'Hero skins, Epic: Amputee Midas, Mac and Melon Midas, Birthday Runesmith, Gambling Robin and Memory Membrance.',
          'Minion skins, Rare: Anvilshade, Liberty Voss, Metal Rachel and Mushy Pee.',
          'Minion skins, Epic: Cosmic Mushy, Gilded Kennelmaster and Jensen & Fi Sky.',
        ],
      },
      {
        category: 'Systems',
        text: 'Smoother play on desktop: buying, selling, playing, hovering, aiming and the start of each fight no longer stall the screen.',
        details: [
          'Actions in the shop no longer restyle the whole screen each time.',
          'Aiming a hero power or a targeted card no longer hitches as it starts and ends.',
          'The title, the first combat and the end of a game no longer pause to set up their effects. That now happens behind the loading screen.',
          'Nothing looks different. This is speed only.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 Dwarves reworked. Hank Pepe and Shift Broker now pay off when you Sell a minion, Dwarf King, Brill joins the Shop, and four Dwarves leave the Set 3 pool.',
        details: [
          'Hank Pepe: when you Sell a minion, give 3 other Dwarves +1/+1. It used to trigger when you played a Dwarf. Same Tier 3, 2/7 body.',
          'Shift Broker: when you Sell a minion, gain +2 Attack (was +1). Same Tier 1, 1/4 body.',
          'Dwarf King, Brill (Tier 6, 5/8) can now be bought in the Set 3 Shop. Rune of the High King, which used to grant it, leaves the Set 3 Runeforge.',
          'Coinfire, Striker, Billings and Lieutenant Thane leave the Set 3 pool. They stay in Set 2.',
        ],
      },
      {
        category: 'Balance',
        text: 'Thymepiece is reworked. Using it now makes cards sell for 1 more Gold for the next 8 seconds. It no longer makes cards cheaper.',
        details: [
          'Plain Thymes: cards sell for +1 Gold for 8 seconds. Gilded Thymes: +1 Gold for 16 seconds.',
          'An Amplified Thymepiece doubles the time: 16 seconds, or 32 when gilded.',
          'The extra Gold counts for every card you sell while the timer runs, from your board or your hand, and adds to every other sell bonus.',
          'It still costs 3 Gold to use. The countdown above the Equipment slot shows the time left.',
        ],
      },
      {
        category: 'Balance',
        text: 'Foamguard now resets when it comes back. A Foamguard that Rises or is Reborn returns with Ward and can gain +10/+10 and Ward again.',
        details: [
          'The first time it loses Ward, it gains +10/+10 and Ward, as before.',
          'Each time it dies and comes back through Rise or Rebirth, that trigger is ready again for the returned body.',
          'The +10/+10 still lasts for that combat only.',
          'You now see it happen: the Ward breaks, the +10/+10 lands, then the Ward forms again a moment later.',
        ],
      },
      {
        category: 'Balance',
        text: 'Four new Dwarves join Set 3: Coin Counter, Keg Runner, Champion Inu and Foamguard.',
        details: [
          'Coin Counter (Tier 1, 1/3): after you play a Dwarf, it gains +1/+1.',
          'Keg Runner (Tier 2, 3/2): sell it to gain 2 extra Gold.',
          'Champion Inu (Tier 5, 6/8): after you cast a Dwarven Ale, your Dwarves get +2/+2.',
          'Foamguard (Tier 5, 4/8): Taunt and Ward. The first time it loses Ward each combat, it gains +10/+10 and Ward.',
        ],
      },
      {
        category: 'Systems',
        text: 'Moving between the mode screen and Practice, Gauntlet, Learn or Versus is now one smooth shift. The old screen no longer flashes through, and the whole menu no longer fades out and back in.',
        details: [
          'The side menu and the background stay put. Only the content beside them changes.',
          'The old view fades up and out while the new one rises in, in about a fifth of a second.',
          'With reduced motion turned on, the views switch instantly.',
        ],
      },
      {
        category: 'Systems',
        text: 'Boards in your Career and Recent Games now show their minions at the same size, with matching Attack and Health badges.',
        details: [
          'Every badge on a board is the same size, and every number on it uses the same text size.',
          'Badges no longer overlap their neighbours on the Career page.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Versus room got a full makeover: a softer arena, the two fighters face off low and close, and joining a room now has a proper entrance.',
        details: [
          'Creating or joining a room puts you with the spectators, shown as a hand of cards along the bottom. Drag your card onto a seat to fight, and back to leave it.',
          'The host wears a crown on their card, and Start game appears once both seats are filled.',
          'Taking a seat lands your card with the same dust as playing a minion. Leaving a seat plays the sell coins and your card forms back in the hand.',
          'Every card in the room shows its wins and losses in the same size of stat pill.',
          'Hovering a card in the hand lifts it less far and a little smaller.',
          'The room list is cleaner: each room is a card with its host, both seats, how many are watching, and Join or Watch.',
          'The Versus tile turns its name red while a room is open.',
        ],
      },
      {
        category: 'Systems',
        text: 'All-types minions such as Paragon and Standard Bearer now count as every type everywhere, including effects that give, summon or offer a minion of a type.',
        details: [
          'Effects that give or offer a random minion of a type can now give an All-types minion.',
          'Sigil of Kinship can refresh All-types minions into the Shop.',
          'Hoardflame counts an All-types minion you played as a Dragon.',
          'Rune of Spellhide counts an All-types minion as a Beast.',
          'In combat, All-types minions count for Dragon, Kobold and Mech effects such as Rune of Ancestral Roar and Rune of Gemstorm.',
        ],
      },
      {
        category: 'Systems',
        text: 'Effects that give, summon or Discover a random minion now only reach Tier 7 when your Shop is at Tier 7, in the Shop and in combat.',
        details: [
          'Unlocking Tier 7 (for example with Open Road) no longer lets random effects hand out Tier 7 minions while your Shop is still at Tier 6.',
          'This includes Discovers from the tier above your Shop, such as Clockwork Assistant and Albus.',
          'Rune of the Foundry now gives a Dragon at or below your Shop tier.',
          'Effects that name Tier 7, such as Rune of the Deep and Beyond the Summit, are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Runes now push your hand past 10 cards only at the moment you get the rune, not for the rest of that turn.',
        details: [
          'The cards a rune gives you when you pick it at the Runeforge, or when a reward gives you a rune, still arrive even with a full hand.',
          'Later rune cards on that same turn, such as End of Turn grants and triggers, need a free hand slot like every other card.',
          'Quest rewards still arrive with a full hand, and cards you already hold past 10 are kept.',
        ],
      },
    ],
  },
  {
    date: '2026-10-20',
    changes: [
      { category: 'Systems', text: 'A hero power you find mid-game now always arrives ready. Before, finding a power again could leave it greyed out as spent because a different power had been used, for example Copy Machine after Masterwork. A power you already used yourself still stays used if you find it again.' },
      {
        category: 'Systems',
        text: 'Fixed: effects that give or summon a random minion could hand out a Tier 7 minion the Shop never offers. They now only pick minions the Shop could sell you.',
        details: [
          'Bullseye played through Funeral on Loan could summon Elderhorn. Rune of the Foundry could give Orivax.',
          'Bullseye and Menagerie Mammoth played through Funeral on Loan now also stay at or below your Shop tier, like they do in combat.',
          'Effects that name Tier 7 still give Tier 7, and runs with Tier 7 access can still roll it.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Chest Shop now has its own full screen, opened from the new Chest Shop button in your Collection. Pick a chest, focus it, and see exactly what you pay.',
        details: [
          'The Chest Shop button sits at the top of the Collection sidebar, above your Sealed chests.',
          'All five chests are shown side by side with their painted art. Pick one and it celebrates, with more sparks and light the higher the tier.',
          'Hover a chest to see what it guarantees and the odds for each rarity it can give.',
          'Focus Chest lists each category with how many items you have left to find in it. Switching a category on gets its own flourish.',
          'Your Chest shows the price step by step: the chest, the focus fee, and a discount for every extra category you add.',
          'The Odds bar shows the live chance of each rarity for the chest you picked. Hover a slice to see what is left to find in each category.',
          'After you open a chest you land back on the Chest Shop, ready for the next one.',
          'Your Sealed chests now show the painted chest of the tier you will open next.',
        ],
      },
      { category: 'Systems', text: 'Announcers can no longer be focused when you buy a chest. They can still drop from chests that are not focused.' },
      { category: 'Systems', text: 'Milestone chests (every 10th level) are now Epic chests, and they open straight away like any other chest you earn: they can no longer be focused. Milestone chests you already have stay Legendary.' },
      {
        category: 'Systems',
        text: 'Deep Delve Writ can now steal All-types minions such as Paragon and Standard Bearer, since they count as Dwarves.',
        details: [
          'Before, the Writ refused to cast when the only Dwarf in the Shop was an All-types minion.',
          'A minion given All types by the Anomaly Reactor counts too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Runes can only push your hand past 10 cards on a turn you get a rune.',
        details: [
          'On the turn you buy or are given a rune, its cards still arrive even with a full hand.',
          'On other turns, cards from runes (Start of Turn grants, meters, triggers) need a free hand slot, like every other card.',
          'Quest rewards still arrive on a full hand.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating: you follow the player out of a fight the moment they leave it, see the opponent when both players share a hero, can hover their Discover cards, and spectators look like players.',
        details: [
          'When the player skips a fight, your view skips with them. When they go back to the shop, you go back with them right away, and their shop moves play on the shop, never over the fight.',
          'In Versus, two players on the same hero no longer hide the opponent in combat: the portrait, Health, board and Summary show for both sides.',
          'Hover any card the player is choosing from (Discover, Gift picks, Choose One, quests) to read it, the same way you hover cards in their hand.',
          'Spectators now show like players: a bigger portrait with the name under it and a small Spectating tag.',
          'If the player you are watching reloads or reconnects, you keep following them instead of being stuck on an old frame.',
        ],
      },
      {
        category: 'Balance',
        text: 'Kobold balance: Prospector and Cave Cutter give plain Rubies again, Blazer has less Health, and Alchemist Brisbane loses its Echo.',
        details: [
          'Prospector: Shout: Get a Ruby (was a random Ruby).',
          'Cave Cutter: its second choice now gets 4 Rubies (was 4 random Rubies).',
          'Blazer: 2/7 to 2/5.',
          'Alchemist Brisbane: Shout and Rally: Your Rubies gain +1/+1 (was +2/+2, and no more Echo). It now improves by +1/+1 every 40 Gold spent (was +2/+2 every 30).',
        ],
      },
      {
        category: 'Balance',
        text: 'Vaultkeeper is now a Dwarf and a Dragon, and it improves every 4 Dragons or Dwarves you play this game.',
        details: [
          'It still gains +3/+3 whenever you play a Dragon, and each improvement adds another +3/+3 to that gain.',
          'The count covers the whole game, even before you own a Vaultkeeper, so one you find late arrives already improved.',
          'A minion that is both a Dragon and a Dwarf counts once, and playing a Vaultkeeper counts too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus rooms: hovering a card in the spectator hand pops it up once and keeps it up, with no more flickering, and the popped card is easy to grab.',
      },
      {
        category: 'Systems',
        text: 'Spectating is smoother: the player\'s hand glides at an even pace, and their buys, plays, moves and sales land as they happen.',
        details: [
          'The watched cursor no longer stalls and jumps when the connection is uneven.',
          'While the player holds a card, the board opens room for it under their hand, and when they let go the card slides into that spot once, with no snap back.',
          'A bought card slides from where it was let go into the hand, and a card put back springs home to its slot.',
          'Hover previews and targeting arrows appear as the player\'s hand reaches them.',
          'The card the player is holding always shows as that exact copy: a plain copy no longer looks golden because a golden copy of it is elsewhere.',
        ],
      },
    ],
  },
  {
    date: '2026-10-19',
    changes: [
      { category: 'Systems', text: 'The round backing circle behind the mechanic icon on cards is gone again, along with other small visual touches that had quietly reverted.' },
      {
        category: 'Systems',
        text: 'Crates are now Chests, and each paid chest has its own look and opening.',
        details: [
          'Rare, Epic, Legendary and Ancient chests each have their own art.',
          'Each one opens with more magic than the last, in its own colour: blue, purple, gold and opal.',
          'Ancient chests pull in swirling opal energy and burst with a white flash and multichrome sparkles.',
          'What\'s inside still decides the finale, so a Rare chest can still surprise you.',
          'An Ancient reward\'s sparks now shimmer through the colours, whichever chest it comes from.',
          'Ancient openings no longer freeze and turn grey before the burst: the charge flows straight into it.',
        ],
      },
      {
        category: 'Systems',
        text: 'Chests are now bought with Aether, a new currency you earn from Ranked and Versus games.',
        details: [
          'Ranked pays 50 Aether per game, win or lose, plus a placement bonus: 1st +140, 2nd +80, 3rd +45, 4th +35, 5th +25, 6th +15, 7th +10.',
          'Versus pays 25 Aether per match, and 45 more if you win.',
          'Practice games do not pay Aether.',
          'The first time you clear a Gauntlet stage it pays 200 Aether. Stages you cleared before this update do not pay Aether.',
          'There are five chests: Standard 100, Rare 200, Epic 400, Legendary 600 and Ancient 900 Aether. Each one guarantees its rarity or better.',
          'You can focus a chest on the categories you want. The fewer categories you pick, the more it costs, from +100% of the chest price for one category down to +5%. Ticking everything is free.',
          'Levels no longer give a chest each. Instead, every 10 levels you get a free Legendary chest, and existing players get the ones they have already passed.',
          'You choose a free chest\'s focus when you open it on its own. Open all leaves these free chests for you to open one by one.',
          'Sealed chests you already have still open as before.',
          'Every player gets 1,000 Aether on us to celebrate the launch, and new players get it too. The first time you open your Collection, a short note introduces Aether.',
        ],
      },
      { category: 'Systems', text: 'The Simple Glass Card Plate is now real frosted glass: a light grey pane that softly blurs whatever is behind the card.' },
      { category: 'Systems', text: 'Nothing flashes over the blue curtain between the Shop and combat any more.', details: ['Effects and pop-ups that used to poke through it (the Rebirth flame, the rune lock-in, tutorial tips, emotes, screen flashes) now stay hidden behind it until the new screen is revealed.', 'The Esc menu and the replay controls still show on top if they are open.'] },
      { category: 'Systems', text: 'Many Card Plates changed rarity, so more of them drop from chests.', details: ['Now Rare: Hand Drawn, Blue Hand Drawn, Green Hand Drawn, Smooth Aqua, Smooth Blue, Smooth Red, Beach, Magma, Bamboo, Aquarium Rocks and Amethyst.', 'Now Epic: Iridescent, Smooth Iridescent, Galaxy, Chrome, Topaz, Crackling Gemstone, Carved Aetherstone, Honey, Goop, White Magic and Runic.', 'Now Ancient: Frozen Aurora, The Howl and Nano.'] },
      { category: 'Systems', text: 'Twenty more Legendary Card Plates to find in chests.', details: ['Celestial, Runic, Verdant, Volcanic, Armored Knight, Bordered Land, Carved Aetherstone, Elegant, Frozen Aurora, Hivemind, Ironwood, Solar, Static, Twisted Ether, White Magic, Nano, Soulwitch, Spades, The Howl, Vintage Oak.'] },
    ],
  },
  {
    date: '2026-10-18',
    changes: [
      { category: 'Systems', text: 'In the Collection, Portrait Frame and Card Plate tiles now show their rarity and name on a dark band, like the minion skins, so they are easy to read.' },
      {
        category: 'Balance',
        text: 'Great Pot and Rune of the Shared Table now buff your All-types minions.',
        details: [
          'An All-types minion always gets its own buff, like Fatecarver already did.',
          'Before, it was skipped as if it had no type.',
        ],
      },
      {
        category: 'Systems',
        text: 'Another fix for the game closing itself on iPhone on the Play screen.',
        details: [
          'On phones, the effect layers are only made when a game needs them, and use less graphics memory.',
          'On phones, the menus keep fewer animations running in the background.',
          'Settings on a phone has a new Phone diagnostics section, to help us find any crash that is left.',
          'Computers are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed the game closing itself on iPhone right after pressing Play.',
        details: [
          'On phones, sound effects now load one at a time and use about a third of the memory they did.',
          'Card, hero and effect sounds on phones load the first time they play.',
          'Computers are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed the game closing itself on iPhone while you were on the menus, most often when opened from the Home Screen icon.',
        details: [
          'The menus now use far less memory on phones: the effects layers and the title art that sit hidden under a menu page stop drawing until you leave it.',
          'Nothing looks different. Computers are unchanged.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of the Embers now doubles Health after every other Shop buff from the same refresh, so the right-most minion ends at double its final Health.',
        details: [
          'Buffs that land later in the same move are now inside the doubling, such as Rune of Infernal Ink after a Sigil of Kinship.',
          'When Pete swaps the right-most minion on a refresh, the new minion gets the doubling. Before, it was lost.',
        ],
      },
      {
        category: 'Systems',
        text: 'Minions that are Immune while attacking now show it. A blue and gold shield forms as they wind up, sparks when the counterattack bounces off, and fades as they settle back into place.',
        details: [
          'Plays on Immune Iggy, Bounty Bot and Mauron, for your minions and enemy minions alike.',
          'Once Immune Iggy or Bounty Bot has used up its immune attacks for the fight, its later attacks show no shield.',
          'Bounty Bot now counts its immune attacks down live in combat, like Immune Iggy.',
        ],
      },
      {
        category: 'Systems',
        text: 'Nine new emotes join the crate pool.',
        details: [
          'Rare: Chronos Mad, Rascal Broke, Skeleton Wave and Pup Pup.',
          'Epic: Gambler, Sexy Darah and Angry Deathswarmer.',
          'Legendary: Dan the Man and Iggy.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed some games showing no particle effects at all. Sparks, smoke and bursts now play in every game.',
        details: [
          'In some games the effects layer started before it could draw particles, so hits, deaths and buffs played with no sparks or smoke for the whole game.',
          'Combat odds are worked out in smaller pieces, so the start of a fight stays smooth on slower devices.',
          'On phones, very busy moments trim their oldest, faded effects a little sooner to keep the frame rate up.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones and tablets get a bigger, easier touch UI. Buttons are easier to hit, menus and text are bigger, and card picks show large. Nothing changes with a mouse.',
        details: [
          'New Touch UI size setting (Normal, Large, Larger) in Settings on phones and tablets. Phones start on Larger, tablets on Large.',
          'Every button has a bigger invisible tap area, so a near miss still lands.',
          'Career, Leaderboard, Recent Games, Collection, Play, Practice, Versus and hero select show bigger and scroll where needed.',
          'On phones, the big card view, Discover, Choose One and the Runeforge fill most of the screen so their text reads.',
          'The corner buttons, shop pills and Settings sliders are bigger.',
          'Dragging a shop card down to buy needs a shorter pull.',
          'Typing your email, code or name opens a big field above the keyboard, and the page no longer zooms in.',
          'Buttons no longer stay lit up after you tap them.',
        ],
      },
      {
        category: 'Systems',
        text: 'Phones and tablets play better. Tap and hold works like a right-click, the game fills the whole screen, and nothing sits under the camera cutout.',
        details: [
          'Tap and hold any card to see it big, including Discover and Choose One picks. From the big view, a Buy or Pick button takes it.',
          'Tap and hold your portrait for emotes, a spectator to mute them, or a lobby seat to pin their scout card.',
          'Targeted hero powers and Equipment work with two taps: tap the power, then tap the minion.',
          'On iPhone, the game stays clear of the notch, the Dynamic Island and the home indicator, with the phone turned either way.',
          'Backgrounds now fill wide phone and ultrawide screens, and the corner buttons sit at the real screen edges.',
          'Sound starts on the first tap on iPhone, and comes back after a call or after leaving the app.',
          'Tablets can play upright. Help text says tap instead of click on touch screens.',
        ],
      },
      { category: 'Systems', text: 'Card Plates that used the light brown middle now use a darker brown one, with no extra shading behind the text.', details: ['Topaz, Blossom, Spirit Carving, Iridescent, Porcelain, Smooth Iridescent, Honey and Goop.'] },
      { category: 'Systems', text: 'The Continue button on the title screen shows your round on its own line under Continue, so it is never cut off.' },
      { category: 'Systems', text: 'Recent Games has a More button next to the hero filters. Open it to filter by any hero in the list, with how many games each one played.' },
      {
        category: 'Systems',
        text: 'Phones load much faster and use far less memory, which should stop the crashes on iPhone.',
        details: [
          'On a phone the game opens once the title and menu are ready. The rest loads in the background while you pick a mode and a hero.',
          'Phones get smaller copies of the card art, frames and boards, sized for the screen.',
          'Some art can fade in a moment late on a phone the first time you see it. Computers load everything up front, as before.',
        ],
      },
    ],
  },
  {
    date: '2026-10-17',
    changes: [
      { category: 'Systems', text: 'The Gauntlet and Learn tiles sit a little lower on the mode screen, and hero power text sits lower under thick portrait frames so it is never covered.' },
      {
        category: 'Systems',
        text: 'Recorded opponents now bring the right board in round 1.',
        details: [
          'A recorded player who had nothing on board in a round now fields an empty board that round, in any round.',
          'If they sold off their whole board on round 3, you face an empty board on round 3, not their round 2 board.',
          'Before, round 1 could show their round 2 board instead. A Disco Dan could arrive at Shop tier 2 on round 1.',
          'Every round you play is now recorded, empty boards included.',
        ],
      },
      {
        category: 'Systems',
        text: "Opponents now start with their own hero's Armor, not a flat 15.",
        details: [
          'A recorded or generated opponent starts with the same Armor as a player of that hero. A Brackus starts on 11.',
          'Health is still 30 for everyone. Practice bots and tutorial opponents keep 15 Armor.',
        ],
      },
      {
        category: 'Systems',
        text: 'Continuing a saved game now always brings back the same opponents. A recorded player could be swapped for a stand-in before.',
        details: [
          'Your save now keeps every opponent\'s boards, so a Continue on a new day serves each one exactly the boards they had.',
          'Generated opponents also keep the boards they were playing, even after a game update.',
        ],
      },
      {
        category: 'Systems',
        text: 'Opponents with Rune of the Spellstone now play their Rubies at full strength, spell power included.',
      },
      {
        category: 'Systems',
        text: 'The menus now show when a Versus room is open.',
        details: [
          'The Versus tile on the Mode screen glows and says how many rooms are open.',
          'Play on the main menu and in the side menu gets a small badge with the count. Hover it to read it.',
          'Your own room is not counted.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus room: drag your card onto an empty seat to play, or drag it up to go back to watching.',
        details: [
          'Your own card drags just like a shop card. Drop it on an empty seat to take it. A taken seat sends it back.',
          'Drag your seat card up, like selling a minion, to move to the spectators.',
          'The Join and Spectate buttons still work. Your card moves the moment you choose, and everyone sees it move.',
          'The spectator cards now sit lower, like your hand in a game.',
        ],
      },
      {
        category: 'Systems',
        text: 'Recent Games and your Career now show the rank each ranked game was played at.',
        details: [
          'The selected game shows its rank crest and name, like Platinum III, next to the record.',
          'Each game in the list shows a small crest and a short name, like Plat III.',
          'Practice and Versus games are unranked, so they show no rank. Some older games have no rank recorded.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating: you no longer show twice at the top left, and your emote wheel opens below your portrait.',
        details: [
          'The top left shows you once, then the other spectators. Two tabs on one account show as one spectator.',
          'Your emote wheel opens below your portrait, or above it when there is no room, and always stays on screen.',
        ],
      },
    ],
  },
  {
    date: '2026-10-16',
    changes: [
      { category: 'Systems', text: 'The Versus room has a new arena, and spectators show as cards too.', details: ['Spectators sit in a fan of small cards along the bottom. Hover one to see it full size.', 'Win and loss counts only include games against other players.', 'The Attack and Health on the room cards are bigger.'] },
      {
        category: 'Systems',
        text: 'Every rune now flashes in combat the moment it triggers.',
        details: [
          'Epic runes like Rune of the Wild Hunt used to trigger without their badge moving. Now every rune bounces right when it fires.',
          "Your opponent's rune badges flash too.",
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating: you now see the player minimize the Runeforge, and you can hover runes yourself.',
        details: [
          'When the player minimizes the Runeforge, a Discover or a Quest pick, it minimizes on your screen too, and comes back when they return to it.',
          "Hover any rune to read it: the player's runes, the Runeforge offer and an opponent's runes. You can't pick one.",
        ],
      },
      { category: 'Systems', text: 'In a Versus room, each player now shows as a card.', details: ['The card shows your profile picture, your name and your equipped title.', 'Its Attack is your total Versus wins against other players. Its Health is your total Versus losses.', 'It wears the card plate you have equipped.', 'The numbers update when a match ends.'] },
      {
        category: 'Systems',
        text: 'The Shop clock locks exactly at 0:00, never while it still shows 0:01. Versus now locks the Shop and hero powers at 0:00 like a lobby game.',
        details: [
          'Versus could lock your turn a moment early while the clock still read 0:01. It now locks only at 0:00.',
          'A turn you lock at 0:00 still counts as your own board, even with a little lag.',
          'In Versus, once you end your turn early the clock keeps counting but goes quiet, and the 20 second glyph fades.',
        ],
      },
      { category: 'Systems', text: 'Versus: the clock now plays its sounds and the 20 second glyph charges on the board, just like a lobby game. Hero Select ticks too. Both stop during a pause and pick up where they left off.' },
      {
        category: 'Systems',
        text: 'Spectators can emote to the player, and the spectating screen has a new layout.',
        details: [
          'While spectating, click your own portrait at the top left to open your emotes. They use the same cooldown as in a game.',
          "The player sees your emote pop from your portrait in their Spectating list at the top left. Other spectators see it too.",
          'Right-click a spectator at the top left to mute their emotes. Turn all spectator emotes off in the Esc menu.',
          'The top left now shows you as a spectator. The player you watch moves to the bottom right. In Versus you pick which player to watch there.',
          'Spectators can flip the lobby rail, read their own guides and pin a seat card.',
          'Spectators can open the fight Summary to see the same win and loss odds as the player.',
          'Fixed the cursor changing when you hover the portrait or rank while spectating.',
        ],
      },
      {
        category: 'Systems',
        text: 'Versus: emotes now show in the shop too, not only in combat.',
        details: [
          "Your opponent's emotes pop beside their portrait on the right during the shop, as they do in combat.",
        ],
      },
      {
        category: 'Systems',
        text: 'Runes that improve themselves now show their current value.',
        details: [
          'Rune of the Wild Hunt shows the Attack it gives right now, and the number goes up during combat each time a Beast attacks.',
          'The same fix covers Packcraft, Beastial Swarm, the Seasoned Ledger, Compounding Wages, the Wheel and the Baller.',
          'You see the current value in the Shop, in combat, in the Runeforge, on an opponent, when spectating, and in match details, Career and Recent Games.',
        ],
      },
      {
        category: 'Systems',
        text: 'Twenty-four more Card Plates to find in crates.',
        details: [
          'Also new: Porcelain (Epic); Spirit Carving, Iridescent, Mystic Obsidian, Smooth Iridescent, Battletorn, Ethereal, Round Magic, Verdant Magic, Emerald, Gilt Etched, Astral Relic, Blood Omen, Honey and Goop (Legendary).',
          'Aquarium Rocks, Beach, Magma and Stonevines are now Epic.',
          'New Card Plates: Simple Glass (Ancient); Dark Arcane (Epic); Chrome (Legendary); Stonevines (Epic); Standard Black, Standard Blue, Standard Pink and Standard Teal (Rare).',
          'Hand Drawn, Blue Hand Drawn and Green Hand Drawn are now Epic.',
        ],
      },
      {
        category: 'Systems',
        text: 'The menus have a new look. They sit in a painted great hall, with clearer layouts on every screen.',
        details: [
          'The Play screen is rebuilt over the great hall. Play is the big tile with the gold Play button, and Practice, Versus, Gauntlet and Learn sit beside and below it.',
          'The Play screen shows who you are across the top: portrait, name, title, rank, MMR and level. Click it to open your Career.',
          'Every mode shows its description all the time, and the mode you played last is tagged.',
          'The Practice setup is rebuilt: Sandbox and God Mode are two picture tiles, the options sit in one clear panel, and God Mode lists what it gives you.',
          'The side menu is regrouped: Play first, then Progress (Career, Collection) and Community (Leaderboard, Recent Games, Live Games), with Settings at the bottom. Click the ASCENT logo to return to the main menu.',
          'Play is the only gold button on the menus, so it is easy to find. Other buttons and tabs use the same plates as the rest of the game.',
          'Finished games use a new game card on Career and Recent Games: your placement once, big and coloured, then the hero, the final board in one row, runes, and one quiet line with the date, length, rounds, rating change and strength.',
          'Recent Games has a summary of the latest games (average placement, top 4 rate, wins, most played hero, top tribe) and hero filters.',
          'Career trends show more: MMR over the rank bands with your peak and a tooltip for every game, then placement, top 4 rate, APM and games played, each with a last 10 games line and the change from the period before.',
          'The Leaderboard puts the top three on a podium. Click any player to open their Career. Your own row stays pinned to the bottom of the screen, or your rank if you are outside the top 10.',
          "The Leaderboard and Career show each player's chosen profile picture instead of their most played hero, when they have chosen one.",
          'The Collection shows items you do not own plainly, dimmed instead of blurred, with how to get each one, a progress bar per category, and a gem shape for every rarity.',
          'Menus move more smoothly between pages, and hover sounds no longer pile up when you sweep the mouse. The ranked confirmation dims the screen with a softened view of the hall.',
          'Empty pages show a clear message in the middle of the screen, and the Versus room list sits in its own panel.',
          'The Hall of Champions is hidden for now.',
        ],
      },
      { category: 'Systems', text: 'Attack and Health badges with very big numbers now fit cleanly on every card, including the final boards in Career, Recent Games and Match details.', details: ['Numbers of four or more digits, like 1000, 10000 or 104k, shrink a little to fit inside the badge.', 'Badges keep their normal size on every screen, so they stay easy to read on the Career and Recent Games boards.'] },
      { category: 'Systems', text: 'The Leaderboard and Recent Games now show every player in the portrait frame they have equipped, not just you.', details: ['Leaderboard rows show each player their equipped frame and hero skin.', 'Recent Games shows the frame and skin each player had in that game.', 'Turning off Show opponent cosmetics puts the default ring back on other players.'] },
      {
        category: 'Balance',
        text: "Soren's Reclaim now counts as a summon in combat. Rune of the Food Chain and other summon effects now work on the minion it brings back.",
        details: [
          'Rune of the Food Chain feeds the Reclaimed minion when it is your first summon of the fight.',
          'Rune of the Hatchery, Rune of Packcraft, Rune of the Undertow, Rune of the Spare Chair and Solid Ground also apply to it.',
          'It counts for "summon minions in combat" quests and every other summon tally.',
          'This works the same for an opponent playing Soren.',
        ],
      },
      {
        category: 'Balance',
        text: 'Whispers now have a tier: the tier of the Dragon they come from. Random Whispers only give ones of your tier or lower.',
        details: [
          'Jar of Secrets, Woozy and every other way to get a Whisper only give Whispers of your current tier or lower.',
          'A Whisper Dragon on your board always gives its own Whisper, even above your tier.',
          'Tamby still copies any Whisper cast on it, whatever its tier.',
        ],
      },
      { category: 'Balance', text: 'Rune of the Conduit now works in combat too. Rubies cast during a fight bounce one more time, and you see the bounce happen. A permanent Ruby, like the ones Boulderdash casts, bounces permanently, so the minion it bounces to keeps it after the fight.' },
      { category: 'Systems', text: "Watching a live game, the next opponent's hover card could show a Shop Tier, build and runes that player never had. It now shows what they really had, like every other player on the rail." },
      { category: 'Systems', text: 'The lobby hover card now says "gilded made" instead of "gilded units". The number counts every Gilded unit that player made this game.' },
      { category: 'Systems', text: "Watching a live game, the lobby rail now matches the player's. Their next opponent and every hover card show exactly what the player sees." },
      {
        category: 'Systems',
        text: 'The main menu is cleaner. Play is the big button, and your name, rank and level sit in one card at the top right.',
        details: [
          'Report a Problem and the build number moved to the bottom left corner.',
          'Click your portrait to change it and your name to rename yourself, as before.',
        ],
      },
      {
        category: 'Systems',
        text: 'Recent Games and your Career match history are now a list of games with the selected game shown in full beside it.',
        details: [
          'Click a game in the list, or use the Up and Down keys, to see its final board, runes, Replay and details.',
          'Under the open game is its lobby: every player with a small view of their board. Click one to show their full board in place of yours, and Back to yours to return.',
          'Recent Games shows the lobby for ranked games too, and lists the last 100 games.',
          'The final board is bigger, and the runes show with their names.',
          'Career and Recent Games now fit on one screen. Only the game list scrolls.',
          'Hover the MMR chart on your Career to see the final board of that game.',
          'The Practice setup no longer shifts when you switch between Sandbox and God Mode.',
          'The Practice setup has the side menu, like the other mode screens.',
          'The Live Games button glows and shows a count while ranked games are being played.',
          'Click any chart in Performance Trends on your Career to see it large.',
          'Career shows the profile picture each player chose, bigger.',
          'Clicking between games, players, tabs and filters in the menus no longer makes a sound.',
        ],
      },
    ],
  },
  {
    date: '2026-10-15',
    changes: [
      { category: 'Systems', text: 'The lobby hover card now shows the current Shop Tier, Gilded units and build of every player. It could show an older round, most often for the player you just fought.' },
      { category: 'Systems', text: 'A skinned minion keeps its skin while it is held. Watching a game or a replay, a picked up card showed its default art until it was played. Right-click Inspect and the ladder teams show skins too.' },
      {
        category: 'Systems',
        text: 'Hero select now has one re-roll. Pick any hero on offer and swap it for a new one.',
        details: [
          'You get one re-roll per hero select. Once you use it, the re-roll buttons go away.',
          'The new hero is never one already on offer, and it fits the tribes in your game.',
          'Works in Ranked and Versus. In Versus the clock keeps running, and your opponent never sees it.',
          'Closing the game on a Ranked hero select keeps your new hero and does not give the re-roll back.',
        ],
      },
      {
        category: 'Systems',
        text: 'New card look: a fresh standard plate for every card, a painted gold plate for Gilded cards, and thirteen more Card Plates to find in crates.',
        details: [
          'Every card now wears the same standard plate, whatever its tribe. The tribe name still shows along the bottom.',
          'Gilded cards wear their own painted gold plate, always, even if you have a Card Plate equipped.',
          'New Card Plates: Mooncloud, Simple Black and Simple White (Ancient); Smooth Aqua, Smooth Blue and Smooth Red (Epic); Galaxy, Crackling Gemstone, Hand Drawn, Blue Hand Drawn, Green Hand Drawn, Topaz and Blossom (Legendary). Moonstone and Bamboo are now Epic.',
          'Some plates have decorations that reach over the card, like Blossom\'s flowers and Mooncloud\'s clouds.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spectating is now in sync with the player. You see what they point at, what they hover and where their minions go.',
        details: [
          'The hand of the player now points at the same button or card on any screen size or shape.',
          'When the player hovers a card, minion, rune, quest or hero power, you see the same preview they do.',
          'When the player drags a minion over their board, the other minions slide apart for it, as they do for the player.',
          'A targeting arrow follows the aim of the player and lands on their target. Your own mouse no longer moves it.',
          'Join or come back in the middle of a fight and you see it from where the player is, not from the start.',
          'A spectator no longer hears a buy or play that the game refused.',
          'Players now see who is spectating them, top left: their portrait, their name and "Spectating".',
        ],
      },
      { category: 'Systems', text: 'Live Games: watch ranked games as they happen. Open Live Games from the main menu, pick a player and press Watch. The best ranked players are listed first.' },
      { category: 'Systems', text: 'A minion given a new trigger now shows its badge. Hum with a kept Seed shows the Echo badge. A minion whose own badge comes first keeps it.' },
      { category: 'Systems', text: 'The eye badge now wins over the Echo badge. A minion that watches for something keeps its eye, even when it has or gains an Echo.' },
      { category: 'Systems', text: 'Spectating now shows the whole game: every effect, animation and sound the player gets, the End of Turn beats, spell casts, the combat exit and the music.' },
      { category: 'Systems', text: 'Execute now always destroys a minion it damages. Before, a minion that gained Health later in the same fight moment, like Axeman, could survive it. A Ward or Immune still blocks it.' },
      { category: 'Balance', text: 'Six heroes are back in the hero pick: Gorun, Foreman Flint, Underdweller, Pete, Membrance and Emissary. Each has its achievements and a hero title to earn.' },
      {
        category: 'Systems',
        text: 'Emotes now come from crates. Nine new emotes join the pool.',
        details: [
          'Everyone gets Zen Brian. Every other emote drops from crates: four Rare, four Epic and three Legendary.',
          'New: Depressed Hank, Nervous Voss, Tara Sad, Happy Urchin, Sly Oona, Dead Elder, Rich Pimm, Baby Rubies and Mad Tormentor.',
          'Your emote menu always shows its four slots. Empty slots are marked, so you can see what is left to fill.',
          'An emote you open shows up in your menu right away. Choose its slot in the Collection.',
          'The Angry Mushy and Sad Wrangler emotes are gone. If you already found Sad Wrangler, it is retired too.',
        ],
      },
    ],
  },
  {
    date: '2026-10-14',
    changes: [
      {
        category: 'Balance',
        text: 'Every new Shop minion now gets your Shop buffs, however it got there.',
        details: [
          'Sigil of Kinship refreshes now keep your Shop buffs, like a normal refresh. It also keeps Layaway cards.',
          'Elevation Ritual, Spell Cart, a frozen Shop topping up and cards added to the Shop work the same way.',
          'A card that replaces your right-most or left-most Shop minion keeps that slot buff.',
        ],
      },
      {
        category: 'Systems',
        text: 'New mode: Versus. Play a live 1v1 against a friend.',
        details: [
          'Open Versus from the main menu. Make a room or join one from the list.',
          'You both fight each other every round. Each player has 7 hearts, and you lose one when you lose a round. Lose all 7 and the match is over.',
          'The host starts the game, both players press the crystal, then each picks a hero.',
          'Your opponent shows on the right with their hearts. Hover them to scout their tier, runes and recent rounds.',
          'Anyone can watch a match from the stands and switch between players with 1 and 2.',
          'Versus gives XP and counts for achievements. It never changes your rank.',
          'If a player drops, the match pauses for up to 30 seconds. Concede is in the Esc menu.',
        ],
      },
      {
        category: 'Systems',
        text: 'New cosmetic: Card Plates. Find six Legendary plates in crates and wear one behind your cards.',
        details: [
          'The six: Aquarium Rocks, Amethyst, Bamboo, Beach, Magma and Moonstone.',
          'Equip one in the Collection\'s new Card Plates tab. "Use standard plate" takes it off.',
          'The Collection\'s category tabs are wider, four to a row.',
          'It replaces the plate on all your cards, whatever their tribe. Gilded cards always keep their gold plate.',
          'The players you meet see it on your cards while they have opponent cosmetics turned on.',
        ],
      },
      {
        category: 'Systems',
        text: 'The end screen opens faster. It no longer replays your whole game in the background.',
      },
      {
        category: 'Systems',
        text: 'Combat stats now update the moment a buff lands. Card text shows the same live numbers in the Shop as in your hand.',
        details: [
          'Rubies played in combat now raise a minion\'s stats as the gem lands, not on the next beat.',
          'A minion that Rises now shows the Health it gains right away.',
          'Rune of Unity\'s Undead Aura now shows on your minions when the full house forms in a fight.',
          'A Health buff that lands during a clash no longer shows twice on the minion.',
          'A buff on a minion as it is summoned no longer shows twice.',
          'Lantern Light in the Shop spell slot now shows its full value with your Tavern Tier and spell power.',
          'Shop spells, Discover, card previews and cast previews now show the same values as your hand. Growth in hand now shows its full value too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Improve no longer shows a definition pill when you hover a card. The word stays in card text.',
      },
      {
        category: 'Systems',
        text: 'Removed the old win target number and some outdated story words.',
        details: [
          'The round plaque, the hero picker and the end screen no longer show the old win target.',
          'A few hero bios, menu lines and one achievement name were reworded to match the game as it is now.',
          'The 10 promotion games achievement is now called Rising Star.',
        ],
      },
    ],
  },
  {
    date: '2026-10-13',
    changes: [
      {
        category: 'Balance',
        text: 'Set 3 update: fifteen cards leave Set 3, four are reworked or moved, and three new Neutral cards arrive.',
        details: [
          'Leaving Set 3: Beggy, Geode Guardian, Delver, Shardluck, Veinstorm, Mountainbond, Paymaster Pimm, Kringle, Blade Thrower, Gangplank, Anubis, Dreaming Deep, Constellation Prime, Cosmo Express and Yeti. The Set 2 cards among them stay in Set 2.',
          'Solburn now Collapses your Starform when you sell it, not when you play it.',
          'Shredder now gives all your minions +2/+3 for every Equipment you did not use this turn.',
          'Blaster moves to Tier 3. Calibration Master moves to Tier 4 and is now 6/4.',
          'New: Indy (Tier 4). Every 5 times you press Refresh, it adds a Golden Monkey to the Shop.',
          'New: Golden Monkey, a 6/6 Taunt. Sell it to Discover a minion from the Tier above yours.',
          'New: Amplification Agnus (Tier 7). While it is on your board, all your Equipment is Amplified.',
          'Rune of the Red Storm and Rune of Storming Veins are retired. Rune of the Living Geode leaves Set 3 and stays in Set 2.',
        ],
      },
      {
        category: 'Systems',
        text: 'Enemy boards now use every live bonus in combat, exactly like yours.',
        details: [
          'Both sides of a fight follow the same rules. A bonus that grows during a fight now grows for the enemy too.',
          'Enemy spell power, Imp Aura, Echo counts and card stacks now update during the fight.',
          'Enemy Undead get their Undead Aura from the start of the fight.',
          'Enemy Pack Mentality, Blood Trail, Echo Warden and Rune of the Herald now work like yours.',
          'Recorded opponent boards keep their hero bonuses, their quests in progress and their bonds.',
          'Cards the enemy gets in combat now show in the combat log.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hero select has a new look: a gold Select Your Hero title, and buttons that match the rest of the game.',
        details: [
          'The ASCENT logo no longer sits above the heroes on this screen.',
          'Select Your Hero is the screen title now, in the same style as the Compendium title.',
          'Start Game and Main Menu now use the same dark plate with a gold edge as the End Combat button. The Practice options Back button matches.',
        ],
      },
      { category: 'Balance', text: 'Storm Chaser: Shout now gets a Veinstorm in your hand instead of casting it. Gilded gets 2.' },
      {
        category: 'Systems',
        text: 'Weaken now shows its effect: the enemy it hits drops to 1 Health on screen at Start of Combat. Rope Wrangler shows a Gold spent counter in the Shop.',
        details: [
          'Weaken always set the Health to 1, but the card kept showing its old Health until it was hit.',
          "Rope Wrangler's counter shows your Gold spent this turn toward its next Lasso, like 4/10 Gold.",
        ],
      },
      {
        category: 'Systems',
        text: 'Emotes are here. Right-click your hero portrait in a game to say one.',
        details: [
          'Your menu holds four emotes. Pick one and its bubble pops up beside your portrait, in the shop or in combat.',
          'There are 20 seconds between emotes. The menu shows the wait.',
          'Everyone starts with four: Angry Mushy, Flirty Midas, Nervous Jensen and Zen Brian.',
          'Choose which emote sits in each of the four slots on the new Emotes tab in your Collection.',
          'The players you meet see your emotes beside your portrait on their table, at the same moment in their round.',
        ],
      },
      {
        category: 'Systems',
        text: 'Buffs from Demon damage now land one trigger at a time instead of in one big chunk.',
        details: [
          "Gasket and Fel Spikes: each pass still hits everything at once. Then every hit's reactions (Rad Rachel, Ruinous Lord, Impossible Todd, Leech, Axeman, Rune of Ruins) play in order, and each minion's numbers step up once per hit.",
          'Fixed: with Impossible Todd or Rune of Ruins on the board, those buffs used to skip their tendrils and pop in late, at the attack.',
          'The same one-at-a-time stepping now applies when a Gilded Echohorn triggers an Echo twice, or when one swing triggers a buff several times.',
          'Fixed: your minions no longer slide back and forth between Fel Spikes volleys.',
        ],
      },
      {
        category: 'Balance',
        text: 'Gasket and Fel Spikes: a minion hit by a pass now gets that pass’s Demon damage buffs before it can die.',
        details: [
          'Each pass hits everything first. Then Rad Rachel and the other Demon damage buffs land. Only then do minions at 0 Health die.',
          'So a minion that the buffs bring back above 0 survives. If the hit was bigger than the buffs, it still dies.',
        ],
      },
      {
        category: 'Systems',
        text: 'The end of a game now closes with the gate: the doors slam shut over your last fight and open on the results.',
        details: [
          'It plays when you press the gem to leave the fight that ends your game, win or lose, in ranked and in Practice.',
          'The doors open again by themselves after a moment. There is no crystal to press here.',
        ],
      },
      { category: 'Balance', text: 'Disco Dan now starts turn 1 with 0 Gold, since he cannot spend any that turn. His Gold is normal from turn 2.' },
      {
        category: 'Systems',
        text: 'Practice has a new option: Opponent Rank. Pick which rank of opponents you face.',
        details: [
          'All Ranks (the default) can seat any recorded player.',
          'Bronze, Silver and Gold seat the same opponents a player of that rank meets in ranked games.',
          'Platinum has no limit in ranked, so it plays like All Ranks.',
          'It only changes who you face. Practice is still never rated.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion from Funeral on Loan now shows "On Loan" above it in your hand, with smoke rising off it, so you can tell it apart.',
        details: [
          'Playing a card on loan this turn destroys it and triggers its Echo. The marker is there so you do not do it by accident.',
          'The words stay on the card while you drag it. The marker goes away next turn, when the card is yours to keep.',
        ],
      },
      {
        category: 'Balance',
        text: 'Vaultkeeper and Alchemist Brisbane are reworked, Mountainbond moves to Tier 6, and Mineral Master is removed.',
        details: [
          'Vaultkeeper: When you play a Dragon, gain +3/+3. Play 3 Dragons or Dwarves to improve this. Each 3 played raise the gain by +3/+3. Gilded gains double.',
          'Vaultkeeper shows its current gain on the card, and a counter for the Dragons and Dwarves played toward the next step.',
          'Rune of the Vaultkeeper: your Vaultkeepers also give their gains to an adjacent Dragon.',
          'Alchemist Brisbane: Shout, Echo and Rally: Your Rubies gain +2/+2. Spend 30 Gold to improve this. Each 30 Gold spent while she is on your board raises it by +2/+2. Gilded gives double.',
          'Alchemist Brisbane no longer casts Rubies at End of Turn.',
          'Mountainbond is now Tier 6 (was Tier 5).',
          'Mineral Master has been removed from the game.',
        ],
      },
      {
        category: 'Balance',
        text: 'Kobolds are toned down again: Veinstorm is back to the Shop only, Gemling casts it once, and Drunk Daniel gives half as much.',
        details: [
          'Veinstorm: casts on the Shop only. It no longer casts a Ruby on your own minions.',
          'That goes for everything that casts it: Gemling gems the Shop, not your board.',
          'Gemling: End of Turn now casts Veinstorm once and gets a Ruby Transfer (was: cast Veinstorm 2 times). Gilded: twice, and 2 Ruby Transfers.',
          'Party Crasher: the Rubies from its Avenge are now permanent.',
          'Drunk Daniel: End of Turn now gives your Shop spells +1/+1 (was +2/+2). Gilded: +2/+2.',
        ],
      },
      { category: 'Systems', text: 'The ranked gate now waits for you. Once it slams shut, a blue crystal forms at its centre: press it to shatter it and open the gate.' },
    ],
  },
  {
    date: '2026-10-12',
    changes: [
      {
        category: 'Systems',
        text: 'Guides: report a Community guide that should not be there. Team Ascent reviews reports and can hide a guide.',
        details: [
          'Press Report on a guide\'s card, pick a reason, and add a note if you like. You can report a guide once.',
          'A hidden guide is seen only by its author and Team Ascent. Its author is told it was hidden.',
          'Adding and removing bookmarks very quickly is now limited.',
        ],
      },
      {
        category: 'Systems',
        text: 'Guides: publish yours, and browse everyone else\'s. The Compendium\'s Guides tab has a Community list and your Bookmarked guides.',
        details: [
          'Publish a guide from its card under My guides. It asks first, and you can unpublish any time.',
          'Community shows published guides for the current set. Sort by Most bookmarked or Newest, filter by tribe, and search by title, tagline or author.',
          'Bookmark a guide to keep it under Bookmarked and in your lobby rail, when its tribe is in your game.',
          'You can delete a guide straight from its card under My guides.',
          'A guide\'s title cannot use the name Team Ascent, or words like "official".',
        ],
      },
      { category: 'Systems', text: 'Starting a ranked lobby now closes a great gate: two doors grind shut with a slam, smoke and sparks, shudder, then open on hero select.' },
      { category: 'Systems', text: 'The ranked lobby confirmation now opens over the Play menu, in the Compendium\'s gold frame: the menu darkens and blurs behind it as the window pops out.' },
      { category: 'Systems', text: 'Lobby guides: with a guide in Detailed view, clicking anywhere outside the guides panel folds it back to Simple.' },
      {
        category: 'Systems',
        text: 'Guides: write your own. Sign in, open the Compendium, and press New guide, or Duplicate on any guide to start from it.',
        details: [
          'Your guides are private for now: only you see them, under My guides and in your own lobby rail.',
          'Pick the cards, write the build, and any card name you type lights up for hovering.',
          'Edit or delete your guides any time. An unfinished guide is kept on this device if you close the Compendium.',
          'A guide that names a card which has left the set shows that card greyed out as "Missing or removed".',
        ],
      },
      { category: 'Systems', text: 'The tribe name under a card is a stronger, less washed-out version of its tribe colour, for every tribe.' },
      {
        category: 'Systems',
        text: 'Choosing a hero power (Mimic, Void, Power Shifter) now looks and works like every other Discover.',
        details: [
          'Each power is a full card: its art, its name and what it does. The hero it belongs to is named under it in green.',
          'Power cards wear their own emerald helm medallion and a five-star plaque, like the Power Shifter spell.',
          'Fixed: on power cards and Choose One cards, the stone plate sat slightly low, so the dark text panel did not meet its gold trim.',
          'The title says where the choice came from, such as "From Power Shifter".',
          'A Peek at board button lets you look at your board and Shop before you choose. You still have to pick one.',
        ],
      },
      {
        category: 'Systems',
        text: 'Leaderboard: games played now counts every game, portraits show skins, and rank badges wear their rank frame.',
        details: [
          'Games played stopped at 50. It now shows your real total.',
          'Each portrait shows the player\'s equipped skin for that hero.',
          'Rank badges now wear the frame of their rank, from Bronze to Ascendant. This shows everywhere the badge appears.',
        ],
      },
      { category: 'Systems', text: 'Rise no longer wipes a minion\'s earned stacks. The risen copy fights fresh in combat, but your Shop card keeps everything it earned.' },
      { category: 'Systems', text: 'Kobold cards: the highlighted card text and the Kobold tribe label are now a redder shade, less orange.' },
    ],
  },
  {
    date: '2026-10-11',
    changes: [
      {
        category: 'Balance',
        text: 'Kobolds are toned down: smaller Ruby buffs, one fewer Veinstorm from Gemling, and Assembler replaces Frenzied Excavator.',
        details: [
          'Ruby Mender: Shout now gives your Rubies +1 Health (was +2). Gilded: +2.',
          'Cave Cutter: choose your Rubies +2/+1 (was +2/+2), or 4 random Rubies. Gilded: +4/+2 or 8.',
          'Crownvein: Rally now gives your Rubies +1/+2 (was +2/+3). Gilded: +2/+4.',
          'Portsmith: Avenge (3) now improves your Rubies +1/+1 (was +2/+2). It still gets 2 random Kobolds.',
          'Gemling: End of Turn now casts Veinstorm 2 times (was 3). Gilded casts it 4 times.',
          'Frenzied Excavator has been removed from the game.',
          'New Kobold, Assembler (Tier 4, 4/3): End of Turn, cast 2 Rubies on your other Kobolds. Gilded casts 4.',
        ],
      },
      { category: 'Systems', text: 'Hero select: the Select Your Hero prompt is larger and sits a little higher above the heroes.' },
      { category: 'Systems', text: 'Practice hero list: heroes now fade out softly at the top and bottom edges as you scroll.' },
      { category: 'Systems', text: 'Collection: the text on hero and minion skin tiles is easier to read over the art, and no longer runs under the Equipped ribbon.' },
      {
        category: 'Balance',
        text: 'Ranked: Play now asks before it starts a ranked lobby, and abandoning a ranked match costs MMR again.',
        details: [
          'Pressing Play shows a confirmation with two answers: Yes, let\'s go. and No, go back.',
          'After you say yes, going back to the menu from hero select counts as an 8th place finish.',
          'Giving up a ranked game in progress (clearing your save, or starting a new game over it) counts as the lowest place still open: 8th with nobody out, 7th with one player out.',
          'Leaving that way always takes a second press that names the cost first.',
          'Save & Quit is still free: Continue picks the game up where you left it.',
          'Closing the game on hero select costs nothing. The next time you open it, hero select comes back with the same heroes.',
        ],
      },
      { category: 'Systems', text: 'Two more announcers join the crate rewards, both Legendary: Underdweller and Little Inu.' },
      { category: 'Systems', text: 'Announcers are now a Collection reward. The first new voice, Lemon, is a Legendary find from crates: equip it and it calls your games in place of the default announcer. You can hear a sample of any voice on the Announcers tab before you own it.' },
      { category: 'Systems', text: 'The announcer has 67 new lines. The moments you hear most games (back to the Shop, triples, knockouts, tier ups, wins and losses) no longer sound the same every time.' },
      { category: 'Systems', text: 'The Compendium now shows the current set.' },
      {
        category: 'Systems',
        text: 'Collection: items you already own no longer show as New every time you load the game.',
        details: [
          'What you have looked at is now saved on your account, so it is the same on every device.',
          'Only items you earn from now on show New.',
          'Opening a tab clears its New badges once you leave it. Selecting an item clears its badge right away.',
          'A new Mark all as seen button at the top of the Collection clears every New badge at once.',
          'The item you have equipped never shows New.',
        ],
      },
      {
        category: 'Systems',
        text: 'Celestial and Spirit cards now have their own frames, Taunt shields and card plates, like every other tribe.',
      },
      { category: 'Balance', text: 'Rad Rachel has new art.' },
      { category: 'Systems', text: 'Hero Select voices are louder again.' },
      {
        category: 'Systems',
        text: 'When a Demon deals damage, Rad Rachel, Ruinous Lord and Impossible Todd now show their buffs right away, with a tendril to each minion they buff.',
        details: [
          'Rad Rachel sends a Demon tendril to each minion she buffs. Ruinous Lord sends one to each Demon it buffs.',
          'Gasket: each pass of its Rally lands, then those buffs play, then the next pass or its attack. A Gilded Gasket shows pass, buffs, pass, buffs, attack.',
          'Fel Spikes works the same way: each volley lands, then its buffs play.',
          'The same buffs in the Shop now show a tendril from each source, Ruinous Lord included.',
        ],
      },
      {
        category: 'Systems',
        text: 'Long fights stay smooth. The combat speed-up no longer slows the screen down.',
        details: [
          'While a long fight sped up, the game redrew the whole screen every frame. A big fight could drop to about 35 frames a second. It now holds full speed.',
          'Playing a card from your hand does less work behind the scenes, so that frame finishes sooner.',
        ],
      },
      {
        category: 'Balance',
        text: 'Spell batch: cheaper spells, bigger buffs, a new Perfect Vision and a new Strange Revision. Two spells removed.',
        details: [
          'Ruby Excavation has been removed from the game.',
          'Turnabout has been removed from the game.',
          'Invitation Above now costs 3 Gold (was 4).',
          'Dragonflame now costs 2 Gold (was 3).',
          'Gamble now costs 1 Gold (was 2).',
          'Quick Study now costs 2 Gold (was 3).',
          'Blessing now costs 1 Gold (was 2).',
          'Spirit Fire now costs 3 Gold (was 2) and gives +6/+6 (was +2/+3).',
          'Growth now gives your minions +2/+2 (was +1/+1). Taragosa casts the same Growth, so it now gives +2/+2 too (was +3/+4).',
          'Staff of Guel now gives minions in the Shop +3/+3 (was +3/+4).',
          'Waking Rift now reads "Give your minions +5/+5 twice." It works the same as before.',
          'Perfect Vision is now a Tier 5 spell (was Tier 6). It sets a minion to 20/20, or to 50/50 if you are Shop Tier 6. The card shows which one applies right now.',
          'Eyes of Aresmar now costs 4 Gold (was 5).',
          'Strange Revision now costs 1 Gold (was 3). It turns a minion into a random minion of the tier above it, and the minion keeps its stats. A Tier 7 minion turns into another Tier 7.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Demon: Gasket, a Tier 4 that blasts the whole board each time it attacks.',
        details: [
          'Gasket (Tier 4, 7/3 Demon). Rally: deal 2 damage to all minions except friendly Demons.',
          'It hits every enemy, enemy Demons included, and your own non-Demons. Your Demons are safe.',
          'Gilded: deals 2 damage twice.',
          'In the Shop, a forced Rally only hits your non-Demons.',
        ],
      },
      {
        category: 'Balance',
        text: 'New Demon: Rad Rachel, a Tier 6 that pumps your whole board whenever a Demon deals damage.',
        details: [
          'Rad Rachel (Tier 6, 8/10 Demon). When a Demon deals damage, give your minions +2/+1. Gilded: +4/+2.',
          'In combat the buff lasts for that combat. Engraved minions keep it.',
          'In the Shop the buff is permanent.',
        ],
      },
      {
        category: 'Balance',
        text: 'Cavern Fiend has been removed from the game.',
      },
      {
        category: 'Systems',
        text: 'A targeted Shout that fires without you aiming it now picks a random legal target, not the same one every time.',
        details: [
          'This covers every Shout another effect triggers: Shrieker, Dawnclaw, Drakko, runes, End of Turn replays and combat re-fires.',
          'Humphry, Twilight Emissary and Brood Whelp used to always buff your biggest Dragon. Now each trigger rolls its own Dragon.',
          'Roomworks used to always pick the left-most End of Turn minion. Now it picks one at random.',
          'A Cage Breaker Shout triggered this way now destroys a random friendly Undead and Discovers, instead of doing nothing.',
          'If the clock runs out while you are aiming, the Shout lands on a random legal target. It never targets itself.',
          'A minion or rune that casts a targeted spell also picks a random legal minion. It never targets the caster.',
          'When you play the card and aim it yourself, your choice is used as before.',
        ],
      },
    ],
  },
  {
    date: '2026-10-10',
    changes: [
      {
        category: 'Balance',
        text: 'New Demon rune: Rune of the Ruinous gets you a Ruinous Lord.',
        details: [
          'Rune of the Ruinous is a Basic rune that costs 4 Gold. It shows up in Set 2 runs that have Demons.',
          'Ruinous Lord is a Tier 4 4/5 Demon you can only get from the rune.',
          'When a friendly Demon deals damage, your Demons get +1/+1. In combat it lasts for that combat. In the Shop it is permanent. Gilded: +2/+2.',
        ],
      },
      {
        category: 'Balance',
        text: 'Humphry fix: its Shout always gives at least +2/+2 now.',
        details: [
          'Humphry gives a friendly Dragon +2/+2, plus +2/+2 for every other Dragon you played this turn. Gilded: +4/+4, plus +4/+4 each.',
          'It never shows or gives +0/+0 any more, in the Shop, in hand, on the board or in combat.',
        ],
      },
      {
        category: 'Systems',
        text: 'Gameplay runs smoother: the first Shop of a game no longer stutters, and busy Shout turns cost less.',
        details: [
          'The effects layer now gets ready once, while the menu is open, instead of at the start of every game.',
          'Starting a second game is just as smooth as the first.',
          'Effects with a reverb sound, like the Shout icon, no longer cause a hitch each time they play.',
          'The charging glyph at the end of a turn no longer causes a hitch when it appears.',
          'Nothing looks or sounds different.',
        ],
      },
      {
        category: 'Systems',
        text: 'Shrieker, Dawnclaw and High King Mykel now trigger Shouts one at a time, left to right.',
        details: [
          'A dragon tendril flies from Shrieker to each Shout minion in turn, then that Shout plays out before the next one starts.',
          'Gilded Shrieker runs the whole row twice.',
          "Dawnclaw's Echo triggers its left neighbour's Shout first, then the right one, each with a beast tendril. This works in the Shop and in combat.",
          'High King Mykel sends a tendril to each Shout it triggers, one at a time.',
          'What the Shouts do is unchanged. Only how they are shown.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed a bug where the targeting line and every other effect could stop showing for the rest of a game.',
        details: [
          'Closing the hero select, a crate or a hero attack preview could break the effects layer. The targeting line went first, and nothing came back until a reload.',
          'The effects layer now recovers by itself if anything goes wrong.',
        ],
      },
      {
        category: 'Balance',
        text: 'Storm Chaser now casts Veinstorm in combat too: your minions get their Ruby right away.',
        details: [
          "When Storm Chaser's Shout triggers during combat, Veinstorm casts a Ruby on your minions in the fight right away.",
          'The Shop part of that Veinstorm lands when the fight ends.',
          'Both parts give the same Ruby, including spell power.',
          'The First Blood quest is retired.',
        ],
      },
      {
        category: 'Balance',
        text: 'Demon, Dwarf and Beast balance pass, two new Tier 6 minions, slower Gift runes, and eight cards retired.',
        details: [
          'New: Drunk Daniel, a Tier 6 Dwarf 6/6. End of Turn: give your Shop spells +2/+2.',
          'New: Hydraskus, a Tier 6 Demon 6/8. End of Turn: each of your Demons consumes a minion in the Shop.',
          'Striker now also appears in Set 2.',
          'Doubletap Brewer: now Tier 4, 4/2. End of Turn: get a Dwarven Ale, and another at Shop Tier 5 or higher.',
          'Brunni: Taunt. Echo: get a Dwarven Ale.',
          'Chef Gary Toast now gives +6/+5. Billings now gives +6/+5.',
          'Impossible Todd: Imps +2/+1 when a friendly Demon deals damage, and Pummel (20): summon an Imp, once per combat. It no longer grows itself or has Ward.',
          'Market Tormentor now gives +8/+8. Enigma now gives +4/+5. Contract Butcher now gives +2/+2. Right Hand Hank now gives +4/+3.',
          'Grobbus: Avenge (3) now gets 2 random Demons.',
          'Big Huggies: Taunt. Echo: get 2 Picnics.',
          'Soul Defiler: End of Turn: cast Staff of Guel and Picnic.',
          'Dawnclaw: its Echo triggers both adjacent Shouts again.',
          'Kennelmaster: Start of Combat gives your Beasts +2 Attack, and Avenge (3) improves it by +2.',
          'Happy Birthday now repeats every 3 turns. Merry Christmas now repeats every 2 turns. Both show a turn countdown.',
          "Retired: Hellrider, Arnold, Chicken Brawl, Common Ground, Might of Aeon, Dissipate, Rival's Reflection and Ironclad Requisition. Rune of Might still casts Might of Aeon.",
        ],
      },
      {
        category: 'Balance',
        text: 'Dragon balance pass: Vaultkeeper reworked, two new Dragons, and changes to Mushy, Karwind, Humphry, Fatecarver and more.',
        details: [
          "New: Roomworks (Tier 3, 4/3 Dragon). Shout: trigger a friendly minion's End of Turn effect. You pick which one.",
          "New: Shrieker (Tier 5, 5/4 Dragon). End of Turn: trigger your minions' Shouts, except Roomworks.",
          'Vaultkeeper reworked: when it gains Attack, it gives adjacent Dragons +3/+4. Every separate Attack buff counts.',
          'Rune of the Vaultkeeper: your Vaultkeepers now buff all your Dragons.',
          'Mushy: Shout and Echo now get a Dragonflame instead of a Growth.',
          'Karwind: now Tier 5 and gives your Dragons +4/+4. Gilded gives +4/+4 twice.',
          'Humphry: Shout gives a Dragon +2/+2, plus +2/+2 for every other Dragon played this turn. Its text shows the current total.',
          'Broodfire: Shout now gives your Dragons +3/+2.',
          'Riverback: Sell now gets you a Dragonflame.',
          'Fatecarver: now Tier 6. When you cast a Shop Spell, give a friendly minion of each type +6/+6. No more Choose One. Its alternate art is now a skin.',
          'Steward of Spells: now Tier 4 with 4/6 stats.',
          'Conductor: now Tier 3 and gives adjacent minions +3/+3.',
          'Removed: Traveling Skald, Fel Conjurer and the Rune of Living Growth.',
        ],
      },
      {
        category: 'Balance',
        text: 'Kobold and Ruby balance pass: bigger Ruby buffs, more random Rubies, and Veinstorm now hits your board too.',
        details: [
          'Veinstorm: now casts a Ruby on your minions as well as the Shop.',
          'Facetwright: both choices are now +2 (Rubies gain +2 Attack, or +2 Health).',
          'Storm Chaser: Shout now casts Veinstorm instead of giving you one. Gilded casts it twice.',
          'Scrapper: Echo now gives your Rubies +1/+1 (was +1 Attack).',
          'Ruby Mender: Shout now gives your Rubies +2 Health (was +1).',
          'Prospector: Shout now gets a random Ruby (was 2 Rubies). Gilded gets 2.',
          'Beggy: Sell now gets a random Ruby (was 2 Rubies). Gilded gets 2.',
          'Cave Cutter: choose your Rubies +2/+2 (was +1/+1), or 4 random Rubies. Gilded: +4/+4 or 8.',
          'Gemling: End of Turn now casts Veinstorm 3 times (was: get a Veinstorm). Gilded casts it 6 times.',
          'Crownvein: Rally now gives your Rubies +2/+3 (was +1/+1). New art.',
          'Portsmith: Avenge (3) now improves your Rubies +2/+2 and gets 2 random Kobolds (was +1/+1 and 1).',
          'Cavern Fiend: now Consumes the highest-Health minion in the Shop (was a random one).',
          'Tunneller Rik: Rally now gets 2 random Rubies (was 3 Rubies).',
          'Kobe: now has Ward too.',
        ],
      },
      {
        category: 'Systems',
        text: 'Gameplay runs smoother: the Shop holds a higher frame rate while you drag, buy, sell, refresh and hover.',
        details: [
          'Dragging a minion across your board or from your hand no longer stutters at the start, while it moves, or when you drop it.',
          'Cards with Flurry, Execute or Rise cost far less to draw, so a board full of them no longer slows the Shop down.',
          'Buying, selling, refreshing and freezing take less work on every click.',
          'The first time an effect plays in a game no longer freezes for a moment.',
          'Nothing looks different. The game just draws the same thing for less.',
        ],
      },
    ],
  },
  {
    date: '2026-10-09',
    changes: [
      {
        category: 'Systems',
        text: 'Steward of Spells now names the spell it will copy.',
        details: [
          'Its text reads "End of Turn: Get a copy of the last spell cast." followed by the name of that spell in brackets.',
          'The name updates as soon as you cast a spell, in the Shop and in combat. Before your first spell it shows no name.',
        ],
      },
      {
        category: 'Balance',
        text: "The Leaderboard now shows each player's MMR in its own column, next to their rank.",
        details: [
          'MMR counts 100 for every division gained plus the points in the current one, so Bronze II at 78 reads 178.',
        ],
      },
      { category: 'Systems', text: 'Menus and the Social tab load and scroll much faster.' },
      {
        category: 'Systems',
        text: 'The Compendium has a new framed look and opens, scrolls and searches much faster.',
        details: [
          'The window now wears the gold frame from the Runeforge, with the name in the centre of a new title bar.',
          'Rules, Glossary and Guides are tabs in the title bar. Search, card size and close sit on the right.',
          'The left menu shows a small portrait for every tribe and section.',
          'Cards load as you scroll, so opening the book, switching tabs and typing a search no longer stall.',
        ],
      },
      { category: 'Systems', text: 'Every hero now has a voice. Pick a hero in Hero Select and they greet you with a line of their own, and every hero line now plays at the same volume.' },
      { category: 'Systems', text: 'Hero Select voices are louder, and come in a beat later so they no longer clash with the selection sounds.' },
      { category: 'Systems', text: 'Spell cards now wear a crystal medallion in place of the purple type pill: a blue star for Shop Spells, a red gem for Rubies and a purple box for Gifts.' },
      { category: 'Systems', text: 'Spell cards now name their kind under the card, where a minion shows its tribe: Shop Spell, Ruby or Gift.' },
      { category: 'Systems', text: 'The Compendium has a new Guides tab. It shows the same build guides as the lobby rail, all open at once, with bigger minion portraits. Filter them by tribe or search them, and they follow the set you pick. The Gilded toggle now sits next to the tier filters.' },
      {
        category: 'Balance',
        text: 'Renamed 26 minions. They work exactly the same.',
        details: [
          'Menagerie Mammoth is now Wooly.',
          'Flo Rida is now Vicious.',
          'Imp Overseer is now Overseer.',
          'Lord of Want is now Malphas.',
          'Chipwick Prospector is now Prospector.',
          'Deepvein Tender is now Ruby Mender.',
          'Faultline Scrapper is now Scrapper.',
          'Gemheart Carver is now Gem Carver.',
          'Tunnelcharger Rikk is now Tunneller Rik.',
          'Gemline Martyr is now Gemling.',
          'Veinbreaker is now Cave Cutter.',
          'Gem Portsmith is now Portsmith.',
          'Deepdelve Paragon is now Delvey.',
          'Gemgorge Fiend is now Cavern Fiend.',
          'Gemstorm Mage is now Party Crasher.',
          'Embermouth Whelp is now Ember Whelp.',
          'River Drake is now Riverback.',
          'Flutterdrake is now Flutterbutter.',
          'Commander Warpath is now Warpath.',
          'Living Grimoire is now Grimoire.',
          'Warflame is now Captain Flamus.',
          'Coinfire Forewoman is now Coinfire.',
          'Dwarven Sniper is now Sharpshooter.',
          'Anvilshade Smith is now Anvilshade.',
          'Uron has a shorter name.',
          'Zyff, the Betrayer is now Zyff.',
        ],
      },
      {
        category: 'Balance',
        text: 'Bronze, Silver and Gold opponents now also have a cap on how strong their whole game was.',
        details: [
          'A recorded game with a Game strength over 40 never appears in Bronze, over 60 never in Silver, and over 75 never in Gold.',
          'This sits on top of the early-game matching from October 6. Platinum and above have no cap.',
        ],
      },
      {
        category: 'Systems',
        text: 'Match length now counts only the time you were actually in the game.',
        details: [
          'Time with the game minimised, in a background tab or on another window is not counted, and neither is time on the menus.',
          'Quitting and pressing Continue later no longer adds the time the game was closed.',
          'Older games recorded before this change show their length up to 35 minutes, and "35+ min" past that.',
        ],
      },
      { category: 'Balance', text: 'Renamed two cards to fit their names on the card: Coppercoat Spellsword is now Spellsword, and Malphas, Lord of Want is now Lord of Want. They work exactly the same.' },
      {
        category: 'Balance',
        text: 'Shortened more card names so every name fits on one line. The cards work exactly the same.',
        details: [
          'Taurus the Truth Bringer is now Truth Bringer, and Herald of the Apocalypse is now Herald of Doom.',
          'Channeling the Devourer is now Devour Soul, and Orrery, World Devourer is now World Eater.',
          'Starpath Vendor (Orbit) and Horizon Courier (Orbit) drop the "(Orbit)".',
          'Dwarven Sharpshooter is now Dwarven Sniper, and Mossmemory Colossus is now Moss Colossus.',
          'Thunderous Sovereign is now Thunderous, Gemheart Legionnaire is now Gemheart, and Runebloom Matriarch is now Matriarch.',
          'Attachment Mechanic is now Mechanic, Flamebanner Marshal is now Flamebanner, and Gnasher, the Overrun is now Gnasher.',
          'Gemstorm Instigator is now Gemstorm Mage, Reconfigured Combinator is now Reconfigurator, and Attachment Conductor is now Arc Conductor.',
        ],
      },
      {
        category: 'Systems',
        text: 'Card names have a new gilded look: a bolder serif in pale gold, with layered edges and a deeper shadow.',
        details: [
          'A gold divider now separates the name from the card text.',
          'Applies to every minion and spell card, wherever its name shows.',
        ],
      },
      {
        category: 'Balance',
        text: 'Sunmane Herald is now called Sunmane, and Crownvein Vanguard is now called Crownvein. Both work exactly as before.',
        details: ['Rune of Living Echoes now summons a Sunmane.'],
      },
      {
        category: 'Systems',
        text: 'Every build guide now has a full write-up.',
        details: [
          'Sunmane, Oona, Dragonflame, Shout Dragons, Combat Rubies, APM Mountainbond, APM Spend, Consume, Imps and Paragon Rally each have a write-up and their Core and Enabler minions.',
          'Renamed guides: Dragon Breath is now Dragonflame, Shout is now Shout Dragons, In-combat is now Combat Rubies, APM / Spend is now APM Spend, and Paragon Rally comp is now Paragon Rally.',
          'Card names in a write-up can be hovered for the full card, including cards it mentions that are not in its rows.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Max dmg pill on the lobby rail now pops and flashes when it steps up to a new value, including No cap.',
      },
      {
        category: 'Systems',
        text: 'The lobby rail has a Guides tab: flip it from the opponents to short build guides for this game.',
        details: [
          "A tab on the rail's left edge switches between Opponents and Guides. Every new game starts on Opponents.",
          "Only guides for this game's set and the tribes in your lobby are shown. Neutral guides always show.",
          'Each build is its own card. Click one to open it and see its Core and Enabler minions; hover a minion for its full card.',
          "Each guide shows its signature card art and its tribe in colour. An open guide's Detailed button widens the rail and adds the write-up; Simple folds it back.",
        ],
      },
      {
        category: 'Systems',
        text: 'The lobby rail is a little wider, with larger names and health, when your screen has room beside it.',
      },
      {
        category: 'Balance',
        text: "Cassen's Commission now always offers the same three jobs: Discover, Gold and Spell.",
        details: [
          'The rare Castle (a free Shop upgrade) and Zeppelin (a Triple Reward) jobs are gone.',
          'All three jobs are offered every time, even the one you took last.',
          'A Castle or Zeppelin you already started still pays out.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ancients test mode (Scene Builder, Set 3 only): Rayse, Cassen, Drakko, Flash and Gildmaster now have all six Ancients.',
        details: [
          'Rayse: a growing Sprout every 4 friendly deaths, summons that grow with Gold spent, summons that attack at once, double summons, Rise at End of Turn, and buffs on summon.',
          'Cassen: commissions that land sooner, give free Refreshes, buff your minions, give a minion of your Tier, pay out next turn, or pay out twice.',
          'Drakko: Undead and Beast Drakkos, cheaper Shout minions, Start of Combat buffs per Shout, Drumline up to 3 times, a Shout at End of Turn, and Drakkos that grow with every Shout.',
          'Flash: a copy of your 2nd kill, a free First or Last, Pummel and Start of Combat copies of enemy minions, 2 copies per claim, or exact copies.',
          'Gildmaster: a Goldcrafter every 14 friendly deaths, Gold or a second Triple Reward on every Triple Reward, an extra Gildcrafter use from Pummel, a Start of Turn Gild, and Gilded plays that buff your Gilded minions.',
        ],
      },
    ],
  },
  {
    date: '2026-10-08',
    changes: [
      { category: 'Systems', text: 'Fixed: the Runeforge now always offers at least one rune for your tribe when your board has enough of it. That is 2 of a tribe at a Basic Runeforge and 3 at an Epic one.' },
      {
        category: 'Systems',
        text: 'Hover previews now always stay on screen. A rune on the right of the Runeforge shows its cards to the left instead of off the edge.',
        details: [
          'Fixes the Rune of Lassoing preview, where the Lasso spell was cut off when the rune was the rightmost offer.',
          'The same fix covers card hovers in the Shop and hand, quest cards and hero power previews.',
        ],
      },
      { category: 'Systems', text: 'Hero power counters (like 0/3) and Equipment charge counts now sit in a pill that matches the hero power name.' },
      {
        category: 'Systems',
        text: 'New Practice option: God Mode. 999 Gold, no timer, and a panel to put any minion or spell in your shop and take any rune.',
        details: [
          'Practice now offers two modes: God Mode and Sandbox Mode (the Practice game you already know).',
          'When you end your turn, pick a round from 1 to 15 and fight a real player\'s board from that round.',
          'Filter minions and spells by tier and tribe. Nothing in God Mode is saved or earns rewards.',
        ],
      },
      {
        category: 'Systems',
        text: 'Settings controls are clearer: on/off options are now red/green switches, Audio shows Master with an Advanced Controls button for the other channels, and the frame cap is a Max Frame Rate dropdown.',
        details: [
          'Each button now shows only its name; the explanation sits beside it.',
          'The Settings button in the corner now matches the Compendium and Rules buttons.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Settings menu has a new look: the navy and gold of the main menu and Career page, with bigger section headings. Combat speed is now the first section.',
      },
      {
        category: 'Systems',
        text: 'Rise now reads "Returns once when destroyed with 1 health." Rules text no longer says "printed stats" anywhere.',
        details: [
          'The Rise keyword pill, glossary and Rules entries use the new line. How Rise works is unchanged: the minion comes back once as a fresh copy with 1 Health.',
          'Rules answers about Rise, plain copies and older patch notes now say "a fresh copy" or "its original Attack" instead of "printed".',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: Rune of the Undertow and Rune of the Food Chain now only count minions that actually land on the board. Summons that could not fit on a full board used to use them up.',
        details: [
          'Rune of the Undertow: the first 4 minions that land in each combat gain Ward, every round. Before, it often seemed to stop working on a full board.',
          'Rune of the Food Chain: the first minion that actually lands gains the stats of your left-most Demon. A summon that could not fit no longer wastes it.',
        ],
      },
      {
        category: 'Balance',
        text: 'Flo Rida now reads "give it +5/+5 and permanently improve this." Its growth lasts the whole game and never resets between rounds, including growth from Beasts summoned in combat.',
        details: [
          'Gilding a Flo Rida or Beardsley that is already on your board no longer doubles the growth it has earned. Its base doubles, and new growth comes at the Gilded rate.',
          'A Flo Rida or Beardsley that Rises comes back as a new minion: its growth starts again from zero, and it keeps that count after the fight.',
        ],
      },
    ],
  },
  {
    date: '2026-10-07',
    changes: [
      { category: 'Systems', text: 'Runes and the Runeforge have a cleaner new look: full rune art on every card, larger text, and a calmer hover. The small lightning badge on top of rune cards is gone.' },
      {
        category: 'Systems',
        text: 'Fixed: Rune of Shared Scripture now fires on the first Shop spell your minions cast in combat, whoever casts it. Before, most combat casts (such as Growth from Fatecarver or Lantern of Souls from Watcher) were missed.',
      },
      {
        category: 'Systems',
        text: '2 new Rare minion skins in crates for Chorus Drake: Canyon Drake and Thunderchorus Drake.',
      },
      {
        category: 'Systems',
        text: '5 new portrait frames in crates: Blossom, Neonpunk and Solar Flare (Epic), and Color Doodle and Neon Ring (Rare).',
      },
      {
        category: 'Systems',
        text: 'Fixed: the end-of-turn charge effect and its sound now pause whenever the Shop timer pauses, and stay in sync with it.',
        details: [
          'Pausing mid-turn (the menu, a Discover, an offer, any pick) now freezes the charging rune, its sparks and its build-up sound together with the timer.',
          'When the timer resumes, the effect and the sound pick up exactly where they stopped, so the build-up still peaks as the timer hits 0.',
          'Continuing a saved game in the last 20 seconds of a turn now plays the build-up from the right point instead of from the start.',
        ],
      },
      {
        category: 'Systems',
        text: 'New: a clock tick counts down the last five seconds of every Shop turn.',
        details: [
          'A different clock tick sounds on each of the final five seconds, getting louder from five down to one, then the end-of-turn explosion hits at zero.',
          'A burst of gold sparks flies off the timer on each of those ticks, growing toward the last second.',
          'The count pauses with the timer, like the charging rune.',
        ],
      },
      {
        category: 'Balance',
        text: 'Every lobby now uses the Gold Fuse: no shop clock until you spend 10 Gold in a turn, then that round\'s normal timer runs.',
        details: [
          'Applies at every rank, in unrated games and in Practice.',
          'Each shop turn starts with no clock. A bar fills as you spend Gold, and at 10 Gold the round\'s usual timer starts (for example 52 seconds on round 8, 80 seconds on round 12).',
          'The Gold Fuse is there from round 1. Early on you usually won\'t spend 10 Gold, so those rounds often have no clock, but if you do, that round\'s timer starts (for example 26 seconds on round 3).',
          'Practice\'s 1x to 4x timer setting stretches the countdown, and Unlimited still means no timer.',
          'The Bronze-only version (20 Gold, then 60 or 90 seconds) is gone, and so is the Silver promotion notice about the timer.',
          'The Gauntlet keeps its own Gold Fuse: 30 Gold, then 60 seconds.',
        ],
      },
      {
        category: 'Balance',
        text: 'Balance pass on Set 2 and Set 3 minions, plus a new Dwarf: Big Brain Billy.',
        details: [
          'New: Big Brain Billy, a Tier 2 Dwarf 2/2 in Set 2. When you cast a Shop spell, it gains +1/+1 (Gilded +2/+2).',
          'Flo Rida now gives each Beast you summon +5/+5 and improves by +5/+5 every time (5/5, then 10/10, then 15/15).',
          'Beardsley now gives each Beast you summon +1/+1 and improves by +1/+1 every time. It no longer has Ward.',
          'Wolvie\'s Echo now gives a friendly Beast Rise, with no stat buff. Gilded gives 2 Beasts Rise.',
          'Chef Gary Toast now gives your Dwarves +5/+5 (was +4/+4).',
          'Brunni is now Tier 3 (was Tier 2) in Set 2 and Set 3.',
          'Jewel joins Set 2 and stays in Set 3. Brood Matron joins Set 2.',
          'Lullaby Lou now buffs a friendly Spirit on your board +4/+6 when you cast a Shop spell (was a minion in your hand).',
          'Lens Grinder\'s Stellar Lens now gives this shop +5/+5 (was +7/+7). Gilded is +10/+10.',
          'The Great Attractor now gives this shop +3/+2 (was +4/+3).',
          'Roundabout is reworked: End of Turn, give minions in the shop +6/+7 permanently.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune changes: several costs and numbers adjusted, and Rune of Ascension is now neutral.',
        details: [
          'Rune of Ascension is no longer a Dragon rune, so it can show up whatever tribes you have.',
          'Rune of the Deep costs 5 (was 6) and now repeats every 2 turns (was every turn).',
          'Rune of the Summit costs 5 (was 3).',
          'Rune of Stormcalling and Rune of the Foundry cost 3 (were 4).',
          'Rune of the Runic Hoard now gives 3 random Dragons +3/+4 (was +2/+3).',
          'Rune of Summoning costs 1 (was 2) and improves your Imp Aura by +3/+3 (was +2/+2).',
        ],
      },
      {
        category: 'Balance',
        text: 'Some runes and Shop spells are retired from every set.',
        details: [
          'Retired runes: Ruby Resonance, Contraband, Gemcutting, Shifting Facets, the Gem Dividend, Gemscript, Gemstorm, Redirection, Ruby Shrapnel, Last Call, Profit Sharing, the Chef, Blasting Voices and the Last Word.',
          'Retired Shop spells: Hourglass Reserve, Fleeting Vigor, Deep Delve Writ, Layaway, Solid Ground, Open the Gates, Parting Cry, Closed Casket, Containment Rune, Farseer\'s Report, Marked Target, Beefy and Stolen Initiative.',
          'They no longer appear in the Shop, the Runeforge or a Discover.',
          'Arnold still casts Beefy at End of Turn, and Dwarven Sharpshooter still gives you a Deep Delve Writ.',
        ],
      },
      {
        category: 'Balance',
        text: "Elderhorn reworked: Your Beasts' Rallies and Echoes trigger an additional time, while it is on your board.",
        details: [
          'No more Choose One. It now does both, but only while Elderhorn is on your board. Sell it or lose it and the bonus ends.',
          'Golden Elderhorn gives 2 additional triggers. Two Elderhorns stack.',
          'Works on Beast Echoes in the Shop too, and on Beast Rallies that fire without an attack.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rallies that fire without an attack are now boosted by every Rally booster, in the Shop and in combat.',
        details: [
          'Covers Rallies set off by runes and effects, such as Rune of Rallying, Backbeat, the Hunting Bell and Rune of Lasting Cadence.',
          'Uron, Elderhorn (Beasts), Law of Teeth, War Council and Rune of Adventuring now apply to them everywhere.',
          'Rallying Offensive and Spark Permit still apply in combat only, as their text says.',
          'Each extra Rally counts toward your Rally quests and runes.',
        ],
      },
      {
        category: 'Balance',
        text: 'Orivax, the Spellchoir is now Orivax: Your Shouts trigger 2 additional times, while it is on your board.',
        details: [
          'No more Choose One, and no more spell mode. The bonus lasts only while Orivax is on your board.',
          'Works on every Shout: played, triggered in the Shop, and triggered mid-combat.',
          'Golden Orivax gives 4 additional triggers. Copies stack, and it adds to other Shout bonuses like Rune of the Choir.',
        ],
      },
      {
        category: 'Balance',
        text: 'Six new runes join Set 2: five for Dragons and one for spells.',
        details: [
          'Rune of the Echoing Shouts (3 Gold): when you trigger a Shout, give your Dragons +3/+2. In combat it buffs your Dragons for that fight.',
          'Rune of the Whelps (Epic, 3 Gold): when you trigger 3 Shouts, get a Brood Whelp. Shouts in combat count too.',
          'Rune of the Voicekeeper (Epic, 2 Gold): when you sell 3 Dragons, get a copy of one of them.',
          'Rune of the Flaming Dragon (Epic, 4 Gold): get a Firebird, a 6/9 Dragon that casts Dragonflame whenever you trigger a Shout.',
          "Rune of the Dragon's Egg (Epic, 2 Gold): gives you the Dragon's Egg Equipment for the rest of the game. Use it (2 Gold) to Discover a Dragon.",
          'Rune of the Wise Armory (Epic, 3 Gold): gives you the Spell Generator Equipment for the rest of the game. Use it (2 Gold) to give your spells +1/+1 and get a random spell that gives stats.',
        ],
      },
      {
        category: 'Systems',
        text: 'Runes can now give you Equipment. It stays for the rest of the game, with no minion needed.',
      },
      {
        category: 'Systems',
        text: 'The Gold cost coin on spell cards now matches the Equipment cost coin: same size, same look.',
        details: [
          'The coin is a little smaller and sits on the same corner of the card.',
          'A discounted cost now shows the same green coin with a white number that Equipment and Runes use.',
          'The orange cast count badge on spells (like x2) is now the same size as the cost coin.',
        ],
      },
      {
        category: 'Balance',
        text: 'Three new Beast runes join Set 2.',
        details: [
          'Rune of Actioned Beasts (3 Gold): when you play 5 Beasts, get a random Beast. Its badge counts down to the next one, and progress carries between turns.',
          "Rune of the Gator's Bite (Epic, 3 Gold): when you play a Beast, give the Beasts on your board +6/+6. The Beast you just played gets it too.",
          "Rune of the Sunpony (3 Gold): when a Beast attacks, give all of your Beasts +1 Attack for that fight, and the same spreading effect Sunmane Herald gives. Those Beasts then pass on what they have been given when they attack.",
        ],
      },
      {
        category: 'Systems',
        text: 'New art for nine runes, two Equipment and two minions, plus a refreshed Brood Matron.',
        details: [
          "Runes: Echoing Shouts, the Whelps, the Voicekeeper, the Flaming Dragon, the Dragon's Egg, the Wise Armory, Actioned Beasts, the Gator's Bite and the Sunpony.",
          "Equipment: Dragon's Egg and Spell Generator.",
          'Minions: Firebird and Big Brain Billy.',
        ],
      },
    ],
  },
  {
    date: '2026-10-06',
    changes: [
      {
        category: 'Systems',
        text: 'Spells that set up the next fight (like Weaken and Rallying Offensive) now work for your opponents too, and every one shows a cast at Start of Combat.',
        details: [
          'Fleeting Vigor, Field Maneuvers, Last Stand, Executioner\'s Edge, Open the Gates, Marked Target and Rallying Offensive now carry over on an opponent\'s board, like Weaken already did.',
          'Marked Target gives Taunt to the right-most minion of whoever the caster is fighting.',
          'At Start of Combat the spell card appears, then its effect lands. Your casts show on your side. An opponent\'s casts show on the right side of the screen.',
          'A spell only works in the fight it was cast for. A board that comes back in a later round does not cast it again.',
          'Opponents now fight each other with their full boards: their runes, quests and spells all count, not just their minions.',
        ],
      },
      {
        category: 'Systems',
        text: 'Rune of Beastial Swarm now triggers when a Beast that Rises or Rebirths dies.',
        details: [
          'A death before a Rise or Rebirth is a real death, so the rune pays your other Beasts and counts toward its Avenge (2).',
          'The returning Beast gets the buff too: it is one of your summoned Beasts.',
          'The same fix applies to other death effects in combat: The Bone Throne, Assembly Line, Rune of Blood and Coin, Rune of Backbeat, Rune of Moonhowl, Rune of Ancestral Roar, Rune of Ruby Shrapnel, Rune of Emberline, Candlelight Toll, Rune of the Gem Golem and Parting Cry.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed Rune of the Undertow not triggering on minions that Rise or Rebirth.',
        details: [
          'A minion that Rises or Rebirths in combat is a summon, so it now takes the Ward while the rune has Wards left.',
          'The same fix applies to Rune of the Hatchery, Rune of Packcraft, Rune of the Food Chain, Rune of the Spare Chair, Solid Ground and Containment Rune.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed Rune of the Coffers only triggering once. It now triggers every End of Turn.',
        details: [
          'Near 10 max Gold, its raise was swallowed by your normal Gold growth, so it looked like it stopped working.',
          'Each End of Turn now adds 1 max Gold on top of your normal growth, before and after 10.',
          'Its badge shows the max Gold it has added so far.',
          'The same fix applies to Bone Taxer, Souls Man and Rune of Soul Taxes.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Epic portrait frame in crates: Cosmic Glass.',
      },
      {
        category: 'Balance',
        text: 'Bronze ranked games now use the Gold Fuse, the Gauntlet-style shop timer: no clock until you spend 20 Gold in a turn.',
        details: [
          'In a ranked game you start in Bronze, each shop turn begins with no timer. A bar fills as you spend Gold.',
          'Once you have spent 20 Gold in the turn, a 60 second countdown starts. From turn 9 it is 90 seconds.',
          'A game you start in Bronze keeps this timer to the end, even if you rank up before you finish it.',
          'From Silver up, the shop timer starts at the beginning of every turn as usual. The Silver promotion screen tells you when it changes.',
          'Practice, unrated games, the tutorial and the Gauntlet keep their own timers.',
        ],
      },
      {
        category: 'Balance',
        text: 'Game strength looks at your whole game again, not just your final board.',
        details: [
          'Every round counts again, with later rounds counting more: rounds 1-5 count least, rounds 6-9 more, round 10 onward the most.',
          'Your game is then compared with everyone else\'s games.',
          'Games you already played keep the number they showed.',
        ],
      },
      {
        category: 'Balance',
        text: 'Bronze opponents now have weaker early-game boards, and ranked opponents are matched on how strong their early and late game were.',
        details: [
          'Every game now has an early rating (rounds 1-9) and a late rating (round 10 onward), each compared with everyone else\'s games.',
          'Bronze meets games whose early rating is in the bottom 20%.',
          'Silver mixes 80% early with 20% late and meets games scoring 10 to 30. Gold mixes 60% early with 40% late and meets games scoring 10 to 50.',
          'Platinum, Diamond and Ascendant meet everyone.',
          'The Game strength shown in your match history is unchanged.',
        ],
      },
      {
        category: 'Balance',
        text: 'Ayse: an Enchanted spell bought from the spell slot now counts toward Lucky Seat.',
      },
      {
        category: 'Systems',
        text: 'Baby Gastrid\'s text keeps saying "a friendly Dwarf" after you spend Gold, instead of changing to "a friendly minion". It only ever targeted Dwarves.',
      },
      {
        category: 'Systems',
        text: 'Choosing a target for a Shout now says "Shout" instead of "Battlecry".',
      },
      {
        category: 'Systems',
        text: 'The in-game Rules describe every keyword in ASCENT\'s own words. You can still search them by their classic names.',
      },
      {
        category: 'Systems',
        text: 'Runesmith and Guardian: the rune from your hero power\'s Runeforge now sits in your hero power slot, and no longer shows a loose extra rune beside your rune slots.',
        details: [
          'Guardian\'s turn 8 rune stays in the hero power slot. The turn 9 Runeforge no longer replaces it.',
          'Your rune slots show your other runes. With Rune of Duplication, the copy takes a rune slot.',
          'Runesmith and Guardian no longer open the third rune slot on their own, since their hero power rune has its own slot.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Duplication now reads "Copy the first Epic Rune you select." It works the same way.',
      },
      {
        category: 'Systems',
        text: "Fixed the lobby rail's player card opening during combat.",
      },
    ],
  },
  {
    date: '2026-10-05',
    changes: [
      {
        category: 'Systems',
        text: 'Brunni\'s End of Turn ale bubbles no longer play twice.',
      },
      {
        category: 'Systems',
        text: 'End of Turn eats and Ruby gains no longer replay as combat begins.',
        details: ['Abyssal Feeder and Feasting Bogrot no longer eat their Fodder a second time.', 'Kobold Alchemist\'s Rubies no longer roll the numbers up twice.'],
      },
      {
        category: 'Systems',
        text: 'A spell-power gain now only pops the spells in your hand it actually makes stronger.',
      },
    ],
  },
  {
    date: '2026-10-03',
    changes: [
      {
        category: 'Systems',
        text: 'The equipment slot has a sleek new look.',
        details: [
          'A soft gold-edged socket around the art, a clean name plate, and the cost and charges as neat badges on its corners.',
          'Every equipment name fits on its plate.',
          'It follows your UI theme.',
        ],
      },
      {
        category: 'Balance',
        text: 'New rune: Rune of Drakko. Get a Drakko, and every Drakko is a Dragon and a Spirit for the rest of the game.',
        details: [
          'An Epic rune that costs 4 Gold, in Set 2 and Set 3.',
          'Every Drakko counts as a Dragon and a Spirit: in the Shop, in your hand, on your board and in combat.',
          'It is still a Drakko, so it triples with your other Drakkos.',
          'It is offered when your game has Dragons or Spirits.',
        ],
      },
      {
        category: 'Balance',
        text: 'Tauntbreaker reworked: Rally removes Taunt and Rise from its target, and Pummel (25) gets a random Shop Spell once per combat.',
        details: [
          'Pummel (25) pays once per combat. The damage count carries over between combats.',
          'Gilded Tauntbreaker gets 2 random Shop Spells each time.',
          'Tauntbreaker has new art.',
        ],
      },
      {
        category: 'Balance',
        text: 'Venom\'s text now shows its Execute keyword.',
      },
      {
        category: 'Balance',
        text: 'Game strength now reflects your final board.',
        details: [
          'Each game is now rated by its last board, compared with every board seen at that round.',
          'Ranked matchmaking uses the same number, so the opponents you meet are picked by how strong their final board was.',
          'Games you already played keep the number they showed.',
        ],
      },
      {
        category: 'Balance',
        text: 'Matchmaking bands were retuned so higher ranks face stronger final boards.',
        details: [
          'Gold now meets boards between 15 and 65, Platinum 15 and up, Diamond 25 and up, Ascendant 35 and up.',
          'Bronze and Silver are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed long games sometimes showing the wrong Game strength.',
      },
      {
        category: 'Systems',
        text: 'The HUD pills, tooltips and lobby rail got a visual polish.',
        details: [
          'Pills and tooltips have a soft top sheen, a bevelled edge and a crisper metal trim.',
          'Lobby rail rows are easier to tell apart, and your own row has an accent stripe down its left side.',
          'Health bars in the rail have a recessed track and a glossy fill.',
        ],
      },
      {
        category: 'Systems',
        text: '150 new achievements to chase.',
        details: [
          'Set 2 tribes: crown a win with 7 of one tribe, and build lifetime totals of Rubies, Ales, spells and consumes.',
          'Heroes: a new Devoted tier for every hero (25 games), plus hero power and many-heroes goals.',
          'A new Combat category: flawless wins, last-minion wins, win streaks, knockouts, big damage and comebacks from low Health.',
          'A new Milestones category for the long haul: games, Top 4s, 1sts, Gold, Gilds, runes and more.',
          'The longer and harder the goal, the bigger the XP. The biggest milestones pay up to 1,500 XP.',
        ],
      },
      {
        category: 'Systems',
        text: 'Several long-term achievements now give more XP.',
        details: [
          'Veteran 300, Mainstay 300, Conqueror 500, Back from the Brink 250, Many Faces 250.',
          'Master of Many 600, Completionist 200, Gem Hoarder 200, and every hero Mastery 400.',
          'Achievements you already completed keep the XP they paid.',
        ],
      },
      {
        category: 'Systems',
        text: 'Top 4 and 1st place now give 50% more bonus XP.',
        details: [
          'Ranked: Top 4 now adds 60 XP (was 40) and 1st adds 90 more (was 60).',
          'A Ranked win is now worth 250 XP and a Top 4 finish 160.',
          'Practice still earns 60% of the Ranked amount: 150 for a win, 96 for a Top 4.',
        ],
      },
      { category: 'Systems', text: 'Kobe now shows its Pummel progress.' },
    ],
  },
  {
    date: '2026-10-02',
    changes: [
      {
        category: 'Systems',
        text: 'Damage taken now pops up briefly on the lobby rail after each fight instead of staying there. Hover a player to see their last fight.',
        details: [
          'Each player who lost Health shows the number once as you return to the shop. It rises and fades in about a second and a half.',
          'Hovering a player lists their last three fights with the damage of each.',
          'The smoke when a player is knocked out is now a softer, slightly slower veil that stays on their row.',
        ],
      },
      {
        category: 'Systems',
        text: "Fixed Rune of the Choir and other Shout effects not working on triggered Shouts, like the Auctioneer's Pulse.",
        details: [
          "A Shout triggered by anything now counts as a Shout: the Auctioneer's Pulse, Echoing Roar, Resonance, Ryme, Parting Cry and runes.",
          'Rune of the Choir, Rune of Blasting Voices, Hoardwake Ritual, Resonant Path, Orivax and Demand an Encore now add their extra triggers to these Shouts, in the Shop and in combat.',
          'Warm Embers, Opening Act and Rune of the War Drum now apply to the first Shout you trigger each turn, not only the first one you play. Each combat also gets its own Warm Embers double.',
          'Twin Sun Oath and Rune of the Drake Skull now also work on Shouts triggered in combat.',
          'Shouts fired by Rune of Shared Scripture, Rune of Ancestral Roar and Rune of the War Chorus now count for Shout quests and Shout effects, and show their own animation.',
        ],
      },
      {
        category: 'Systems',
        text: '11 new hero skins and 7 new portrait frames in crates. Two skins are now Ancient.',
        details: [
          'Hero skins: Young Tradesman (Rare); Author Quillen, Goth Rayse, Lord of Death and Midas and Melon (Legendary); Auctioneer Sweeney, Goth Nadja, Lord Callen, Merrin Sweeney, Nadja Sweeney and Rayse Sweeney (Ancient).',
          'Portrait frames: Cream, Crystal, Disco, Econ and Snare (Epic), Chromatic Scale (Legendary) and Reflective (Ancient).',
          'Leg Day Darah and Dance Night Hunch are now Ancient. Skins you already own stay yours.',
          'Bonds, Death, Fortune, Genesis, War and Gilt Scale have refreshed art.',
        ],
      },
      {
        category: 'Systems',
        text: 'Rune of Amplification now shows an effect at End of Turn.',
        details: [
          'A burst plays on your Equipment slot, and the charge turns blue right then.',
          'Replays show the same effect.',
        ],
      },
      {
        category: 'Systems',
        text: 'The MMR chart in Career now always ends on your current rating.',
        details: [
          'The chart headline now matches the number on your Seasonal Ranked crest.',
          'If your rating changed since your last recorded game, the line ends with a point at your current rating.',
        ],
      },
      {
        category: 'Systems',
        text: 'End of Turn effects that lower your Shop upgrade cost now show an effect on the Tier button.',
        details: [
          'Rune of Shopkeep now bursts on the Tier button at End of Turn, and the price drops right then.',
          'End of Turn effects that bank Gold for next turn, raise your max Gold or give a free Refresh now show on the Gold pill or the Refresh button too.',
          'Replays show the same effects.',
        ],
      },
      {
        category: 'Systems',
        text: 'Tooltips now match the new HUD style.',
        details: [
          'Tooltips use the same dark plate and thin gold edge as the health and name pills.',
          'Tooltip sizes are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Refreshed the health, name and Shop Tier pills, the turn timer, and the Skip and Summary buttons.',
        details: [
          'Health pills, hero name pills, the Tier and Freeze labels and the turn timer share one new dark and gold look.',
          'The hero select screen uses the same name and health pills.',
          'Armor now shows as its own small shield next to your health.',
          'The Skip, Summary and End Combat buttons match the new look.',
        ],
      },
      {
        category: 'Balance',
        text: 'Leaving a Ranked game early no longer counts as an 8th place finish.',
        details: [
          'Clearing your saved game, or starting a new game over it, no longer changes your Rating.',
          'Save & Quit still works the same. Continue picks the game back up and it counts when it really ends.',
        ],
      },
      {
        category: 'Balance',
        text: 'Round 15 and later are now uncapped. Max damage per loss was 20 there before.',
        details: [
          'Max damage per loss: 5 in rounds 1 to 3, 10 in rounds 4 to 7, 15 in rounds 8 to 11, 20 in rounds 12 to 14.',
          'From round 15 on, a loss deals full damage.',
          'The Gauntlet keeps its own limits.',
        ],
      },
      {
        category: 'Systems',
        text: 'The round and the max damage now sit above the player list, bigger and easier to read.',
        details: [
          'Round is on the left. The heart and the max damage for this round are on the right.',
          'Hover the heart to see what it means. Late in the game it reads No cap.',
          'The number of players left stays at the top of the list.',
        ],
      },
      {
        category: 'Systems',
        text: "Your opponent's portrait now shows their Shop Tier.",
      },
      {
        category: 'Systems',
        text: 'Replays now show the End of Turn. Every End of Turn effect plays out on the Shop before the fight, just as it did live.',
        details: [
          'Before, a replay jumped from the last Shop action straight to combat, so End of Turn effects showed nothing.',
          'Each effect gets its own beat: minion End of Turn effects, rune and quest rewards, spells cast at End of Turn and more.',
          'Rune of Lasting Cadence shows one beat for every Rally it triggers.',
          'This works for games played from now on. Older replays still skip straight to the fight.',
        ],
      },
      {
        category: 'Systems',
        text: 'Tooltips across the game now share one consistent, easier to read style.',
        details: [
          'Every tooltip now uses the hero power tooltip look: a solid dark panel, a gold title, and keywords and numbers in gold.',
          'The rune and quest tooltips are no longer see-through, so they read clearly over bright art.',
          'Shop buttons, the Gold readout, keyword pills, the lobby scout card, Career and the menus all match.',
        ],
      },
      {
        category: 'Systems',
        text: 'Ancient hero attacks now have a special finishing animation on knockouts.',
        details: [
          'When an Ancient hero attack knocks a player out, it plays a stronger version of its biggest hit.',
          'Arcana: the vortex pulses once more before it explodes.',
          'Consecration: a seventh giant sword is driven into the middle of the blades.',
          'Soul Stitch: the heart knot cinches twice before it bursts.',
          'Each one adds cyan and magenta colours, a bigger shake, a short slow motion moment and a knockout sound.',
          'Every other hero attack still plays its biggest hit on a knockout.',
        ],
      },
      {
        category: 'Systems',
        text: 'New Ancient hero attack: Soul Stitch. Crystal needles sew the loser to your hero with violet soul thread, then you pull until it snaps.',
        details: [
          'It can drop from crates at the Ancient rarity.',
          'Small hits pierce the target with one needle and tug the thread.',
          'Bigger hits cross-stitch an X into the target, or pin it with five needles and stretch it until they rip out.',
          'The biggest hits, and every knockout, drag the loser into a golden heart knot that bursts.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rayse is back. You can pick her again in Play and Practice.',
      },
      {
        category: 'Systems',
        text: 'A new Ancient hero attack in crates: Timebreak. Golden spells cut through time, slow to a crawl around your foe, then snap in and land.',
        details: [
          'Small: one golden spell slows to a crawl just short of your foe, then hits.',
          'Bigger hits bring three spells, then a whole volley in a spiral.',
          'Huge: dozens of spells circle your foe while a magic clock counts 3, 2, 1. Then they all strike at once.',
          'Equip it in the Collection, on the Attack Animations tab.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new rarity, Ancient, above Legendary. Ancient rewards drop 3% of the time and get their own crate opening.',
        details: [
          'New crate odds: Common 35%, Rare 31%, Epic 22%, Legendary 9%, Ancient 3%.',
          '6 Ancient portrait frames: Bonds, Death, Fortune, Genesis, Time and War.',
          'Now Ancient: Tee Time Sylus and Edward Colada Hands (minion skins), and the Consecration and Arcana attacks.',
          'If you already own one of the four, it stays yours.',
        ],
      },
      {
        category: 'Systems',
        text: '3 more portrait frames in crates: Simple Ring and Void (Rare), and Cherry Blossom (Epic).',
        details: [
          'Some frames changed rarity. Burnished, Sterling, Gilded and Seaglass are now Common. Shard and Prism are now Rare.',
          'Frames you already own stay yours.',
        ],
      },
      {
        category: 'Systems',
        text: 'The lobby rail has a cleaner new look.',
        details: [
          'The rail now uses the same dark plate and thin gold edge as the HUD pills, and stays crisp at any height.',
          'Each opponent row is bigger and easier to read: a larger portrait, a bolder name, and larger Health and Armor chips.',
          'Your row has a gold edge, your next opponent has a red edge, and Health and Armor use the new heart and shield chips.',
          'When a player is knocked out, their row puffs into smoke as it fades.',
          'When you are facing a ghost, its row is marked in teal instead of red.',
          'The rail is the same size and in the same place as before.',
        ],
      },
    ],
  },
  {
    date: '2026-10-01',
    changes: [
      {
        category: 'Systems',
        text: '5 more Epic portrait frames in crates (Multichrome Energy, Blue Energy, Crackling Ruby, Topaz and Jade), and Gilt Scale, Dark Cloud and Venom are now Legendary.',
        details: [
          'Frames now go by their name alone: "Fire" rather than "Fire Frame".',
          'Frames you already own stay yours.',
        ],
      },
      {
        category: 'Systems',
        text: 'Portrait frames: 21 new rings for your hero portrait, found in crates. Equip one in the Collection and every player you meet sees it.',
        details: [
          'One Common, seven Rare, eight Epic and five Legendary frames, from Honey and Vine to Stained Glass and Wind.',
          'A new Portrait Frames tab in the Collection. Use default frame puts the usual ring back.',
          'Turn off Show opponent cosmetics to see every opponent in the usual ring.',
        ],
      },
      {
        category: 'Systems',
        text: 'Some skins changed rarity. Skins you already own stay yours.',
      },
      {
        category: 'Systems',
        text: '9 new minion skins in crates: three for Commander Warpath, two each for Deepvein Tender and Wayfinder, and one each for Wardkeeper and Coppercoat Spellsword.',
      },
      {
        category: 'Systems',
        text: 'More in crates: 3 new hero skins (Goth Merrin, Iron Guardian and Robin Hood) and 10 more portrait frames (Ale, Ruby, Steel, Wood, Dark Scale, Gilt Scale, Magic, Dark Cloud, Venom and Wedding).',
      },
      {
        category: 'Balance',
        text: 'Runesmith and Guardian are back. You can pick them again in Play and Practice.',
      },
    ],
  },
  {
    date: '2026-09-30',
    changes: [
      {
        category: 'Balance',
        text: 'Impossible Todd now buffs your Imps everywhere. Imps already in the fight get +2/+1 the moment he triggers, and the Imps on your board and in your hand keep it after combat.',
        details: ['An Imp on your board no longer gets the Imp bonus counted twice when a fight starts.'],
      },
      {
        category: 'Systems',
        text: 'Smoother late games: boards full of huge minions, and shops where many cards get buffed at once, no longer drop frames.',
      },
      {
        category: 'Systems',
        text: 'Collection: hover a minion skin to see the card as it looks in a game, hero skins preview in the real portrait frame, and "Use default art" now shows the default look right away.',
      },
      {
        category: 'Systems',
        text: '12 new skins in crates: the first Indy hero skin, and 11 minion skins, including three for Nimbus.',
      },
      {
        category: 'Systems',
        text: 'Card art that fails to load on a bad connection now tries again by itself, instead of leaving a blank card.',
      },
      {
        category: 'Systems',
        text: "Dragging and reordering minions now works correctly when the game isn't full screen.",
      },
      {
        category: 'Systems',
        text: '32 new skins in crates: 16 hero skins, including the first for Ayse, Braum, Darah, Emerald Warden, Hunch, Keshi, Soren, Brackus and Robin, and 16 minion skins.',
      },
      {
        category: 'Balance',
        text: 'Ranked opponents now match your medal. Game strength shows in your match history.',
        details: [
          'Every game gets a Game strength from 1 to 100. It says how strong your boards were compared to other games. 72 means stronger than 72 out of 100 games.',
          'Later rounds count more toward it. Rounds 1 to 5 count for 20%, rounds 6 to 9 for 35% and round 10 onward for 45%. A game that ended earlier splits the weight over the rounds it played.',
          'In Ranked, Bronze meets opponents from 0 to 30, Silver from 10 to 40 and Gold from 20 to 65. Platinum meets everyone, Diamond meets 10 to 100 and Ascendant meets 20 to 100.',
          'If there are not enough opponents in your range, the range grows a little at a time.',
          'Your match history shows the Game strength of each game. Hover it to see what it means. Match details also shows how each of your rounds compared to other boards at that round, and each opponent\'s Game strength.',
          'Practice is not affected.',
        ],
      },
      {
        category: 'Systems',
        text: 'You can now face your own past games in Ranked and Practice, up to 4 of the 7 seats, like any other player.',
      },
      {
        category: 'Systems',
        text: 'Signed-in players can now continue a saved game on another device. Save and quit on one, then press Continue on the other.',
        details: [
          'Your game saves to your account at the start of each shop phase and when you quit.',
          'A game can only be played on one device at a time. If you continue it somewhere else, the first device tells you and offers to load the newer copy.',
          'When a game ends, Continue disappears on all your devices.',
          'Guests still save on their device only. Sign in to take your game with you.',
        ],
      },
      {
        category: 'Systems',
        text: 'Continue now only appears after you pick a hero and start a game. Backing out of hero select no longer leaves a run to continue.',
        details: [
          'An old saved run from the retired 17-round format is cleared instead of resumed.',
        ],
      },
      {
        category: 'Systems',
        text: 'The lobby strength number is hidden from match history for now while we improve it.',
      },
      {
        category: 'Systems',
        text: 'The loading screen now loads all the art before you play, so nothing pops in.',
        details: [
          'The bar shows real progress: every card, hero, rune and frame is ready before the menu opens.',
          'On a slow connection the first load takes longer. After that the game loads from your browser in a moment.',
        ],
      },
      {
        category: 'Systems',
        text: 'Nothing But Net: the hoop is fixed and the Huge version is longer and bigger.',
        details: [
          'The hoop is one piece again, with the backboard behind the rim, and it always sits on the hero being hit.',
          'Huge: your hero drills a three, moves up for a pass and drills another, then chest passes the ball off the backboard, leaps, catches the rebound at half court in slow motion and flies in for the slam.',
          'The ball always gets there before your hero, and the slam is one smooth flight into the explosion.',
        ],
      },
      {
        category: 'Systems',
        text: 'When the Shop timer runs out, hero powers and Equipment can no longer be used. Their buttons turn off at 0:00.',
        details: [
          'This covers every hero power, both powers for heroes with two, and Equipment.',
          'You can still end your turn, Freeze and rearrange your board at 0:00.',
          'End of Turn effects and passive powers still happen as normal.',
        ],
      },
      {
        category: 'Systems',
        text: 'Collection: hover a minion skin you own to see the card as it looks in a game, hero skins preview in the real portrait frame, and "Use default art" now shows the default look right away.',
      },
    ],
  },
  {
    date: '2026-09-29',
    changes: [
      {
        category: 'Systems',
        text: 'New Gauntlet mode in the Play menu: ten stages, each a ten-round duel against a hand-built foe.',
        details: [
          'Survive all ten rounds of a stage to clear it and unlock the next one.',
          'The announcer calls out each round as it starts.',
          'The first clear of each stage earns a crate for signed-in players. Replaying a cleared stage earns nothing more.',
          'Signed in, your progress is saved to your account. If you are not signed in, it stays on this device and clears do not earn crates.',
          'The first stages are on their way; the rest show as coming soon.',
        ],
      },
      {
        category: 'Systems',
        text: 'Practice no longer offers bot opponents. It is always against players now.',
      },
      {
        category: 'Systems',
        text: 'New Legendary hero attack: Nothing But Net. Your hero plays basketball on the loser.',
        details: [
          'Small: a jump shot from where your hero stands, swishing through a hoop on the target.',
          'Tier II: a slide to mid court with a dribble move (behind the back, a crossover or a spin), then a fadeaway jumper.',
          'Tier III: your hero runs to a spot, catches a pass from off screen, pump fakes, steps back and drains a three in slow motion.',
          'Huge: your hero fires the ball off the backboard, it bounces high, your hero leaps, catches it in slow motion and slams it down into an explosion.',
          'The dribble move and the spot change from fight to fight.',
          'With a whistle, dribbles, squeaking sneakers, the swish, the rim and the crowd.',
          'Found in crates. Equip it in the Collection.',
        ],
      },
      {
        category: 'Systems',
        text: 'Opponents are now picked at random from every whole game in the pool.',
        details: [
          'Each opponent plays the game they really played, round by round, from their first round to their last.',
          'Older games are just as likely to show up as new ones.',
          'One player can fill at most 4 of the 7 seats in your lobby.',
          'You never face your own games.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed opponents sometimes bringing impossible boards early in a game.',
        details: [
          'An opponent could show up with a board from much later in their game, like a full late-game board on round 5.',
          'Opponents now always bring the board they really had at that point in their game.',
          'Computer-played opponents now pick a rune at the Runeforge like everyone else, so none shows up rune-less from round 6.',
        ],
      },
      {
        category: 'Systems',
        text: 'Playing as a guest? A glowing Sign in! button now sits next to your portrait on the main menu.',
        details: [
          'It opens the account screen. Make a free account with just your email and your progress is saved to it.',
          'Changing your portrait now needs an account. As a guest, clicking your portrait asks you to sign in first.',
          'Once you are signed in the button goes away and your portrait works as before.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Hemorrhage, can drop from crates.',
        details: [
          'During the push-in, the effects of every hero attack could drift off the struck hero, by up to about a portrait width.',
          'They now land right on the portrait, in fights and in the Collection preview.',
          'The zoom, the shake, the timing and how the portraits move are exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Two new Epic hero attacks, Card Shark and Storm Call, can drop from crates.',
        details: [
          'Epic attacks are shorter than the Legendary ones and have three sizes instead of four.',
          'Card Shark: your hero flicks a spinning Ace into the other hero. Bigger hits throw three Aces. The biggest deal a royal flush that turns gold, then all five cards fly in and burst into confetti.',
          'Storm Call: a crackling bolt of lightning hits the other hero. Bigger hits fork into two strikes and leave the other hero buzzing with static. The biggest call down a storm cloud that drops one huge lightning strike.',
          'A knockout always plays the biggest version.',
          'Equip them from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Four new Rare hero attacks can drop from crates: Pocket Change, Come Back Around, Bubble Trouble and Shadow Step.',
        details: [
          'Rare attacks are short and playful, with a small version and a big version. Big hits and knockouts play the big one.',
          'Pocket Change: your hero flicks a spinning gold coin that pings off the other hero. The big version ricochets it and bursts into a shower of coins.',
          'Come Back Around: a wooden boomerang whirls out, thwacks the other hero and curves back to be caught. The big version throws two that cross in the air.',
          'Bubble Trouble: a shimmering bubble drifts over, swallows the other hero\'s face and pops. The big version blows a stream of little bubbles first, then one huge bubble that pops with a splash.',
          'Shadow Step: your hero vanishes in smoke, appears behind the other hero and strikes. The big version lunges, then strikes from the side, then from behind.',
          'Equip them from the Attack Animations tab of the Collection. Each has a preview button there.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Crate openings look cleaner.',
        details: [
          'A skin you open now shows its art right beside the reward banner.',
          'The reward name is crisp solid white.',
          'The chest stops shaking shortly after it bursts, instead of trembling through the reveal.',
        ],
      },
      {
        category: 'Systems',
        text: "A new Legendary hero attack, Oona's Banana Cannon, can drop from crates.",
        details: [
          "Your damage builds up, then your hero flings King Oona's painted bananas, spinning, at the other hero.",
          'They burst into juicy splats. Bigger hits fling two, then a whole barrage.',
          'On the biggest hits a giant golden banana arcs high, hangs, and lands stuck in the other hero.',
          'Then your hero rushes in and slams it in six times, driving it deeper each time. It ends in a huge splat and a shower of bananas.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Stampede, can drop from crates.',
        details: [
          'Your damage builds up, then your hero looses spirit wolves of green and amber energy at the other hero.',
          'Each wolf leaps in and a pair of ghostly jaws snaps shut on the other hero, leaving bite marks.',
          'Bigger hits send two wolves, then a whole pack that kicks up dust as it runs.',
          'On the biggest hits a giant beast rises, slams its jaws shut over the other hero, then roars.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Grave Call, can drop from crates.',
        details: [
          'Your damage builds up, then your hero raises the dead in ghostly green.',
          'A shrieking skull flies out of your hero and bites the other hero. Bigger hits send two.',
          'Bigger still, skeletal hands claw up and drag the other hero down while a swarm of ghosts strikes it.',
          'On the biggest hits a grave rift tears open, a giant skull rises out of it, screams, and chomps the other hero.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Inferno, can drop from crates.',
        details: [
          'Your damage builds up, then fire catches round your hero and fireballs of real, living flame are hurled at the other hero.',
          'Bigger hits throw two, then a volley of five that sets the other hero on fire.',
          'On the biggest hits your hero calls down a meteor. It crashes onto the other hero and explodes in a storm of fire, smoke and burning debris.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Enraged Strike hero attack now burns with real, living fire instead of painted flames.',
        details: [
          'The rage aura is a crown of flickering fire that streams behind your hero as it charges.',
          'The biggest hit sends a column of fire up as your hero rears back, and the ground bursts into flame on impact.',
          'Only the look changed. The timing and the damage are exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: "Knocking a player out now always plays your hero attack's biggest version.",
        details: [
          'Works for every hero attack style, whatever the damage number.',
          'It works both ways: when an opponent knocks you out, their attack plays its biggest version too.',
          'The damage shown and dealt is unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Unit voices and creature sounds are evened out, so no unit is much louder or quieter than the rest.',
      },
      {
        category: 'Systems',
        text: 'The Arcane Barrage hero attack now has four clear steps, like the other hero attacks, with a new finale for the biggest hits.',
        details: [
          'Small hits fire one bolt. Medium hits fire two.',
          'Big hits fire a barrage of five bolts.',
          'The biggest hits fire the huge beam. It pours into the enemy hero, collapses and detonates in a supernova.',
        ],
      },
      {
        category: 'Balance',
        text: "Mimic can no longer pick Kindness's hero power. It only works every 4th turn, so it was almost always a wasted pick.",
      },
      {
        category: 'Balance',
        text: 'Quitting a rated game now counts as finishing in the lowest place still open, and your Rating changes to match.',
        details: [
          'With nobody out yet, quitting counts as 8th. With one player out, it counts as 7th.',
          'Quitting means clearing your saved game, or starting a new game over it.',
          'Save & Quit is not quitting. Continue picks the game back up and it counts when it really ends.',
          'Practice and the tutorial are not affected.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hero titles. Finish 1st in 3 Ranked games with a hero to earn its title. Reach 10 and it becomes a golden plate with embroidered text.',
        details: [
          'Every hero has its own title, like Warded for Warden, Gambling Addict for Gambler and Albus Student for Albus.',
          'Only Ranked 1st place finishes count. The new "Titled" hero achievement pays 150 XP.',
          'The golden version replaces the title in your Collection, and swaps in if you are wearing it.',
          'Wear it from the Titles tab. It shows on your Career, the Leaderboard and Match details.',
        ],
      },
      {
        category: 'Systems',
        text: 'Unit voices and creature sounds when you play a unit or it dies are now half as loud.',
      },
      {
        category: 'Systems',
        text: 'Gold you pay to use Equipment now counts as Gold spent.',
        details: [
          'It counts toward Gold spent this turn and toward every card, rune and quest that tracks Gold spent.',
        ],
      },
      {
        category: 'Systems',
        text: 'New Rules page. Click the golden question mark in the bottom right (or open the Compendium and click Rules) and search any question about how the game works.',
        details: [
          'The golden book next to it opens the Compendium, no Tab key needed. Both buttons are on the home screen too.',
          'Covers the basics, the shop, combat, keywords, the lobby and Rating, and the controls.',
          'Search in your own words, like "sell", "who attacks first" or "Ward", or narrow it down with the topic buttons.',
          'Open a question to read the answer. "See also" links jump to related questions.',
        ],
      },
      {
        category: 'Systems',
        text: 'Opening the menu (Esc) now pauses your shop timer.',
      },
      {
        category: 'Systems',
        text: 'Bob Blart has his own voice: a big, hungry ogre. He also says his own line when he meets Chronos on your board, instead of the announcer.',
      },
      {
        category: 'Systems',
        text: 'The Collection no longer shows the Boards and Music tabs. They come back when they are ready.',
      },
      {
        category: 'Systems',
        text: 'Every unit now has a voice. Kobolds, Demons, Dragons, Beasts and neutral minions speak, roar, growl or screech when played, and cry out when they die.',
        details: [
          'Talkers get their own character voices: greedy Kobold hoarders, slick Demon dealers, an ancient Dragon sage, a gravel-voiced herald and more.',
          'Beasts and most Dragons make creature sounds instead of speaking.',
          'Void Panther and Flo Rida keep the sounds they already had when played.',
        ],
      },
      {
        category: 'Balance',
        text: 'Beast buffs now read "Give all Friendly and summoned Beasts" to make clear they reach Beasts summoned later too.',
        details: [
          'Only the wording changed. The cards work exactly as before.',
          'Kennelmaster, Grim, Armadiyo, Trophy Stalker, Rune of Beastial Swarm, Pack Mentality and The Old Hunt.',
          'Grim: "Echo: Give all Friendly and summoned Beasts +8/+8."',
        ],
      },
      {
        category: 'Systems',
        text: 'Every Dwarf now has a voice: 19 more speak, grunt or roar when played, and cry out when they die.',
        details: [
          'New talkers: Blade Thrower, Doubletap Brewer, Dwarf King Brill, High King Mykel, Chef Gary Toast, Kringle, Dwarven Sharpshooter, Lieutenant Thane, Wardkeeper and Muster General.',
          'New grunts and growls: Anvilshade Smith, Arnold, Baal, Bucky, Gangplank, Mountainbond, Tapkeeper and Charging Soldier.',
          'Paymaster Pimm keeps his coin sound when played and gains a death cry.',
        ],
      },
      {
        category: 'Systems',
        text: 'Crates now have fixed odds: Common 50%, Rare 30%, Epic 15%, Legendary 5%.',
        details: [
          'A crate first rolls its rarity at these odds, then gives you an item of that rarity you do not own yet.',
          'Every item of the rolled rarity is equally likely.',
          'The odds never change as new items are added. You can see them in the Collection, under your sealed crates.',
          'If you already own everything of the rolled rarity, you get an item from the nearest rarity that still has one.',
          'Crates still never give a duplicate.',
        ],
      },
      {
        category: 'Systems',
        text: "Match details now shows other players' titles.",
        details: [
          'Each player in the list shows the title they wore in that game, in its rarity colour, next to their hero.',
          "Turning off Show opponent cosmetics hides other players' titles. Your own always shows.",
          'Bots and games from before titles were recorded show no title.',
        ],
      },
      {
        category: 'Systems',
        text: 'Consecration got flatter, cleaner art and a new six-sword finale.',
        details: [
          'Every ring, sigil and crack now lies flat on the board.',
          'On the biggest hits, six holy swords fly in from all sides, faster and faster, and plant round the middle of the board.',
          'Then the middle collapses and a blast of holy light races across the board at the other hero.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Units now make a death sound when they die in combat. Before, most of them were silent.',
      },
      {
        category: 'Systems',
        text: 'Unit voices and creature sounds when you play a unit or it dies are now much quieter.',
      },
      {
        category: 'Systems',
        text: 'Guests now create a free account to open crates. Your crates, level and collection stay with it.',
        details: [
          'Guests still earn crates. They wait sealed in the Collection until you make an account.',
          'Making an account keeps everything you earned as a guest. You only need an email.',
          'Signing into an account you already have switches to it. Crates earned as a guest stay on the guest.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hero attack effects now stay on the hero they hit while the view zooms in.',
        details: [
          'During the push-in, the effects of every hero attack could drift off the struck hero, by up to about a portrait width.',
          'They now land right on the portrait, in fights and in the Collection preview.',
          'The zoom, the shake, the timing and how the portraits move are exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'New skins in crates: Rooks Oona, Stencil Sylus, Mace Urchin, Magician Buddy Buddy and a first Frantic Frank hero skin, Armourer Frank.',
      },
      {
        category: 'Systems',
        text: 'Card art no longer pops in. Cards, frames and heroes now load in the order you will see them.',
        details: [
          'The game fetches what is on screen first, then your shop cards, then the rest of the set in the background.',
          'If a picture is still loading, the card shows a dark portrait and the art fades in. No more blank or white frames.',
          'Coming back to the game loads the art straight from your browser, so it is ready at once.',
        ],
      },
    ],
  },
  {
    date: '2026-09-28',
    changes: [
      {
        category: 'Systems',
        text: 'New skins in crates: 13 more minion looks.',
        details: [
          'Drakko: Rock Star Drakko, Crowd Surf Drakko and Cashier Drakko.',
          'Sylus: Slam Dunk Sylus and the Legendary Tee Time Sylus.',
          'Black Belt Brian: Sketchbook Brian, a Common.',
          'One each: Joyride Jensen & Fi, Lounge Act Joker, Storm Front Nimbus, Superfan Paragon, Potion Stand Steward, Candy Cane Venom and Double Agent Zyff.',
        ],
      },
      {
        category: 'Balance',
        text: 'There is no Beast Aura any more. Beast cards now simply give all your Beasts stats, in the Shop and in combat.',
        details: [
          'In the Shop, every Beast on your board gets the stats and keeps them.',
          'In combat, every Beast in the fight gets them, including Beasts summoned later that fight. They wear off after the fight. An Engraved Beast still keeps them.',
          'Kennelmaster: "Start of Combat: Give all your Beasts +1 Attack. Avenge (4): Improve this." The improvement still lasts.',
          'Grim: "Echo: Give all your Beasts +8/+8." It no longer counts your Echoes. A Grim destroyed or triggered in the Shop buffs your board.',
          'Armadiyo: "Taunt. Echo: Give all your Beasts +2/+4."',
          'Trophy Stalker: "Rally: Give all your Beasts +5/+5." It still improves each time it attacks.',
          'Rune of Beastial Swarm: "When a friendly Beast dies, give all your Beasts +2/+2. Avenge (2): Improve this." It works in the Shop too.',
          'Pack Mentality: at Start of Combat, give all your Beasts its bonus. It still improves as you summon Beasts in combat.',
          'The Old Hunt: whenever a Beast attacks, give all your Beasts +3/+3.',
        ],
      },
      {
        category: 'Systems',
        text: 'Enraged Strike got a big polish pass.',
        details: [
          'Your hero now stops right at the other hero, so you see every hit land: the claw marks, the cracks and the knockback.',
          'A roaring burst of rage before the charge, and a scorched trail behind every dash.',
          'Double and combo hits now reel back hard and fly back in, and every hit lands with its own impact.',
          'The biggest hits are all new: a rampage of fast slams, then your hero rears back and brings down a huge overhead haymaker with a flaming crescent and a shockwave.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Consecration, can drop from crates.',
        details: [
          'Your damage builds up, then your hero calls down holy light in gold and white.',
          'A golden sigil lands on the other hero and a pillar of light smites it. Bigger hits smite twice, then rain spears of light first.',
          'On the biggest hits a huge holy sword drops from the sky, explodes into light, and sends a blast of cracked, holy ground racing at the other hero.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: "Fixed: a rare case where a ranked lobby could be filled with bots because opponent boards hadn't loaded.",
        details: [
          "A ranked game now waits for other players' boards before it starts. You will see 'Finding opponents' if they are still loading.",
          "If the boards can't be reached, you can retry, play anyway against bots, or go back to the menu.",
          'A game with no other players at the table is unrated. It does not change your rank, and the end screen says so.',
          'Boards now load in smaller pieces and retry on their own, so one slow piece no longer loses the rest.',
          'The last boards you loaded are kept, so a bad connection still finds real opponents.',
        ],
      },
      {
        category: 'Systems',
        text: 'Titles now show on the Leaderboard and the Hall of Champions, in their rarity colours.',
        details: [
          'The Leaderboard shows the title each player has equipped.',
          'The Hall of Champions shows the title a player wore in that run.',
          'Your game remembers the title you wore in each run, so Match details can show it too.',
          'Titles never show during a game. Combat and the lobby stay clean.',
          'Turning off Show opponent cosmetics hides other players\' titles.',
        ],
      },
      {
        category: 'Systems',
        text: 'After a game, Match details shows every player in your lobby and their board. You can see it again from your match history.',
        details: [
          'Press Match details on the end screen, after your placement shows. It works in Ranked and Practice.',
          'Players are listed in placement order. Players still in when you went out are listed first, with their health.',
          'Pick a player to see their board from the moment your game ended. Players who went out before you show the board they went out with.',
          'The player who knocked you out is marked.',
          'In your Career, press Lobby on a match to open the same list. Matches from before this update have no details.',
          'Other players only wear their skins if Show opponent cosmetics is on.',
          "Under each board you can see that player's runes.",
          'A small gold crown marks a player whose run is on the Hall of Champions right now.',
        ],
      },
      {
        category: 'Systems',
        text: 'The end screen is shorter. New achievements, titles and crates now wait for you in the Collection.',
        details: [
          'After a game you see your placement, the XP you earned and your level bar.',
          'The next time you open the Collection, a New rewards window shows everything new. Open your crates right there.',
          'While rewards are waiting, the Collection button has an orange NEW tag.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: some lobby opponents had no board and could be credited with knockouts they did not make.',
        details: [
          'Opponents playing Mimic now bring a real warband every round.',
          'If your paired opponent ever has no board, you fight the most recently knocked out player instead, the same as a bye. The fight is credited to that board.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Enraged Strike, can drop from crates.',
        details: [
          'It is the Classic lunge, enraged. Your damage builds up, then your hero burns with rage, dashes in leaving afterimages, and tears into the other hero.',
          'The bigger the hit, the more it hits: one strike, then a double, then a flurry of three with a big finisher.',
          'On the biggest hits your hero rises up and slams down like a meteor, leaving a crater.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: "Hero damage now builds up on screen before every hero attack: your minions' tiers, then your hero's, then the cap.",
        details: [
          "Each surviving minion's tier badge pulses from left to right, and its number pops up above it.",
          'The numbers flow together into one minion number.',
          "Your hero's tier number appears at your hero, and the minion number joins it.",
          `The full damage shows. If this round's damage cap cuts it, it gets slashed down to the cap and stamped "Damage capped".`,
          'Then the attack happens. This plays for Classic and every hero attack from the Collection.',
          'Classic, the free attack, is cleaned up: the green and red number pills are gone, and your hero lunges and hits with the same big damage number the other attacks show.',
          'The numbers are the real ones from the fight. Nothing about the damage itself changed.',
          'No hero attack freezes on the hit any more, so none of them stutters like lag.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Phantom Blades, can drop from crates.',
        details: [
          'Your damage builds up, then glowing swords appear around your hero, turn to aim, and fly straight at the other hero.',
          'The bigger the hit, the more blades: one, then a crossed pair, then a fan of five that sticks in and shatters.',
          'On the biggest hits a giant greatsword forms, locks on, and impales the other hero.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Dwarves have voices. Eleven Dwarves now speak or grunt when you play them and cry out when they die.',
        details: [
          'Talkers: Oathshield Orin, Warhorn Captain, Brunni, Edward Keg-hands, Coinfire Forewoman, Billings and Auric Runemaster.',
          'Grunts and growls: Broad-Axe Brakka, Chicken Brawl, Baby Gastrid and Kegheart Dwarf.',
          'The rest of the Dwarves, and the other tribes, follow.',
        ],
      },
      {
        category: 'Systems',
        text: 'The announcer no longer says "Tier four" on every Tavern upgrade. It has a new line that fits any tier.',
      },
      {
        category: 'Systems',
        text: 'Achievements are here. Complete them for Account XP and track them on the new Achievements tab in your Career.',
        details: [
          'Over 240 achievements across Career, Ranked, Heroes, Economy and Build, Mechanics, Runes and Set 2.',
          'Set 2 has feats for each tribe: Kobolds, Dwarves, Dragons, Beasts and Demons, plus cross-tribe and rune feats.',
          'Every hero has four: Debut, Contender, Victory and Mastery.',
          'Each one shows what it asks and its XP reward. Your own page shows your progress; other players see what you completed.',
          'Ranked and standard Practice games count. Practice needs Normal Health and a turn timer. Some feats are Ranked only.',
          'Rank achievements count your best rank so far, so your first game pays for every rank you already reached.',
          'After a game, the Account XP panel lists every achievement you unlocked.',
        ],
      },
      {
        category: 'Systems',
        text: 'The crate is now a real treasure chest.',
        details: [
          'The lid rattles as it builds up, and light leaks from the seam and the keyhole in the rarity colour.',
          'Then the lid blasts off and light pours out of the open chest as your reward rises above it.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Arcana, can drop from crates.',
        details: [
          'Your damage builds up, then your hero lobs ribbons of arcane light at the other hero.',
          'The bigger the hit, the bigger the spell: one ribbon, then two, then a barrage of five.',
          'On the biggest hits the ribbons swirl into a vortex over the other hero, then explode outward.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Tectonic Slam, can drop from crates.',
        details: [
          'Your damage builds up, then your hero hurls boulders at the other hero, and stone spikes burst out of the ground around them.',
          'Bigger hits throw more boulders, and they start to glow with magma.',
          'The biggest hits are a true earthquake: the ground cracks open to the other hero and erupts under them.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks now land centred on the hero portrait every time.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Arcane Barrage, can drop from crates.',
        details: [
          'Your damage builds up, your hero charges up, and a volley of bolts hits the other hero. The biggest hits fire one huge beam.',
          'The bigger the hit, the bigger the show.',
          'Equip it from the Attack Animations tab of the Collection. "Use Classic" puts the original attack back. There is a preview button there too.',
          'The player you hit sees your hero attack, and you see theirs.',
          'The setting Show opponent skins is now Show opponent cosmetics. Turn it off to see other players with the default look and the Classic attack.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A Legendary Black Belt Brian skin and an Epic Bellringer Voss skin join the crates.',
      },
      {
        category: 'Systems',
        text: 'Skins are here. Crates can now give hero and minion skins, and you can equip them in the Collection.',
        details: [
          'The first skins: three looks for Black Belt Brian, one for Bellringer Voss, one for Albus and one for Warden.',
          'Equip a skin from the Heroes or Minions tab of the Collection. "Use default art" puts the original back.',
          'Your skin shows everywhere that hero or minion appears: the shop, your hand and board, combat, Discover, the end screen, your Career and the Minion Book.',
          'Gilded copies keep their gold frame on top of the skin.',
          'Opponents see the skins you wore in that game, and you see theirs.',
          'The skins you wear are locked in when a game starts. Changes apply to your next game.',
          'Skins are looks only. Nothing about how a card plays changes.',
        ],
      },
      {
        category: 'Systems',
        text: 'New setting: Show opponent cosmetics. Turn it off to see other players with the default look. Your own cosmetics always show.',
      },
      {
        category: 'Systems',
        text: 'Collection now has its own screen, and opening a crate got a big new animation.',
        details: [
          'Find the Collection on the main menu, in the side menu, or on your Career.',
          'Open your crates one at a time, or Open all to go through every one.',
          'The crate builds up while it opens, then bursts. The rarer the reward, the bigger the show.',
          'Click or press a key to skip straight to your reward.',
          'Reduced motion on? The reward simply fades in.',
        ],
      },
      {
        category: 'Systems',
        text: 'Career: your name and title now sit big at the top of the page.',
        details: [
          'Your Account Level moved under your favorite hero, so Seasonal Ranked leads the right side.',
          'The hero portrait is now labelled Favorite hero.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Collection has a new layout. See every title, even the ones you have not found yet.',
        details: [
          'Every title shows, found or not. Missing ones are dimmed, so you can see what is left to find.',
          'Filter by Owned, Missing or rarity. Counts show how many you have.',
          'Pick a title to see it large, how to get it, and how it looks under your name.',
          'Your sealed crates stay in view on the side, ready to open.',
          'New titles wear a NEW badge until you look at them.',
          'Heroes, Minions, Boards and more have their own tabs, marked as coming soon.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Frost Nova, can drop from crates.',
        details: [
          'Icicles form around your hero and fire at the other hero. They shatter into shards and frost creeps over the portrait.',
          'The bigger the hit, the more icicles: one, then two, then a volley of five.',
          'On the biggest hits a frost nova blasts across the screen, freezes the other hero in ice, and shatters it.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'A new Legendary hero attack, Venom Volley, can drop from crates.',
        details: [
          'Your hero throws poison darts. They thunk into the other hero and stick, splashing venom.',
          'The bigger the hit, the more darts fly: one, then two, then a fan of five.',
          'On the biggest hits the darts glow and swell, get sucked into one point, and burst in a toxic cloud.',
          'Equip it from the Attack Animations tab of the Collection. There is a preview button there too.',
          'Hero attacks are looks only. The damage is exactly the same.',
        ],
      },
      {
        category: 'Systems',
        text: 'Fixed: after reloading during a finished fight, End Combat now works.',
        details: [
          'If you lost a fight, reloaded the game on the combat screen and pressed Continue, the End Combat button stayed off and you were stuck.',
          'Now the fight plays back and End Combat turns on. The damage you already took is not taken again.',
        ],
      },
      {
        category: 'Systems',
        text: 'Level crates: every Account Level now gives you a crate, and your first game gives you a Welcome Crate.',
        details: [
          'Open a crate to get a new title. There are 15 to find, from Common to Legendary.',
          'You never get a title you already own.',
          'Open it right after the game, or later from the Collection button on your Career.',
          'Pick the title you wear in the Collection. Other players see it on your Career.',
          'Already leveled up? Your crates are waiting for you.',
        ],
      },
    ],
  },
  {
    date: '2026-09-27',
    changes: [
      { category: 'Systems', text: 'Fix: when an opponent casts Growth in combat (like their Fatecarver), the effect now plays on their board, not yours.' },
      { category: 'Systems', text: 'Rune of Basic Dwarves now reads "Get a Dwarf", and the Runeforge now counts it as a fit for a Dwarf board.' },
      {
        category: 'Systems',
        text: 'Account Levels: earn XP from every game. Reach Level 2 to unlock the Alpha Tester title.',
        details: [
          'Ranked: 100 XP for finishing, plus 40 for Top 4, 60 for 1st, and 25 for a comeback (a win right after 4 losses in a row).',
          'Practice earns 60% of that. Practice on Unlimited Health earns 60 XP.',
          'Finishing the Learn Ascent tutorial the first time earns 250 XP.',
          'Your level, XP and title show after each game and on your Career.',
          'Playing as a guest? Your XP counts. Create an account to keep it on any device.',
        ],
      },
      {
        category: 'Systems',
        text: 'End of Turn effects that repeat now speed up. A big Kringle no longer takes minutes to finish.',
        details: [
          'Every repeat still lands on its own, and the numbers still rise as they land.',
          'The first few repeats play at normal speed, then they speed up fast.',
          'The repeats of one card never take longer than about two and a half seconds, however many there are.',
          'Sounds and buff trails are thinned out on the fast repeats, so it stays clean to watch.',
          'Covers Kringle, Striker, Mother Moss, Rope Wrangler, Rune of Action and doubled End of Turn effects.',
        ],
      },
      {
        category: 'Systems',
        text: 'Career has a new Practice tab with your finished Practice games, including the bot level, and you can watch their replays.',
        details: [
          'Each game shows your hero, placement, fight record, rounds, length, final team and runes.',
          'Pills show who you played (Bots with their level, or Players) and the Health mode.',
          'Practice games now record a replay. Watch it from the Career or Recent Games Practice tab.',
          'Games finished before this update show their results but have no replay.',
        ],
      },
      { category: 'Systems', text: 'Practice has a new Unlimited time option: no shop timer at all.' },
      { category: 'Systems', text: 'Practice has a new Heroes option. Beginner offers three starter heroes (Indy, Warden and Keshi); All offers every hero.' },
      { category: 'Systems', text: "Practice's Tribes option now explains itself: pick as many tribes as you like, and Neutrals are always included." },
      { category: 'Systems', text: 'Finished Practice games now show up in Recent Games. Before, they were never saved.' },
      {
        category: 'Systems',
        text: 'Start of Turn effects now each play their own moment after the screen returns from combat.',
        details: [
          'Each Start of Turn effect plays on its own, one after another: your minions, runes, quests, hero power and Equipment.',
          'The source lights up first, then its stats and new cards land. Numbers no longer jump up while the screen is still covered.',
          'Nothing plays until the return from combat has finished.',
          'The turn timer starts as usual, so you can shop while they play.',
          'Offers from Start of Turn, like a Discover, open after these moments.',
        ],
      },
      { category: 'Systems', text: 'Practice now lets you pick which tribes are in the game. Pick one or more tribes, or Normal for the usual random tribes.' },
      { category: 'Systems', text: "Dual Rubetta's Ruby boost now shows over the Equipment, and the Buffs panel opens on top of the Equipment." },
    ],
  },
  {
    date: '2026-09-27',
    label: 'Rune tuning',
    changes: [
      {
        category: 'Balance',
        text: 'Three runes have new prices, the War Drum rune explains itself better, and two Undead runes now need Undead in the game.',
        details: [
          'Rune of Bartering costs 4 Gold (was 6).',
          'Rune of the First Round costs 5 Gold (was 4).',
          'Rune of the Long Shift costs 3 Gold (was 2).',
          'Rune of the War Drum now reads: the first Shout you trigger each turn triggers 2 more times. It works as before.',
          'Rune of Overflow and Rune of Rising Echoes are Undead runes now. They only appear in games with Undead.',
        ],
      },
    ],
  },
  {
    date: '2026-09-26',
    changes: [
      {
        category: 'Systems',
        text: 'The game now fits phones held sideways and small windows, and works with touch.',
        details: [
          'On a smaller screen the whole game shrinks evenly, so the board, cards and buttons stay exactly where they belong.',
          'Tap a card to see it up close. Tap anything with a tip, like your hero or the Gold pill, to read it. Tap somewhere else to close it.',
          'Drag cards with your finger to buy, play and sell.',
          'Hold your phone sideways to play.',
        ],
      },
      {
        category: 'Balance',
        text: 'Gravetwin, Auric Runemaster and Graverobber now pick a random target when their Shout is triggered again.',
        details: [
          'Played from your hand, you still choose the target.',
          'When another effect triggers their Shout, in the Shop or in combat, they pick a random minion they could target. Before, they did nothing.',
          'Gravetwin copies the Echo of a random friendly Echo minion. A copy made in combat still triggers at the start of your next Shop if Gravetwin survives.',
          'Auric Runemaster Gilds a random friendly minion that is not Gilded yet. A Gild made in combat lasts for that fight.',
          'Graverobber destroys a random other friendly minion and gives you a spell of its tier.',
          'With nothing to target, the Shout does nothing.',
        ],
      },
      {
        category: 'Systems',
        text: 'Squirl Scout now shows its current bonus during combat, updating as it grows.',
      },
      {
        category: 'Systems',
        text: 'Shouts triggered during combat now take effect right away. Cards they give you arrive during the fight, and can trigger other effects.',
        details: [
          'This covers every Shout fired in a fight: by an Echo, a Rally, Parting Cry, a rune or an Ancient.',
          'Cards a Shout gives you land in your hand during the fight, so Gangplank and other hand watchers react then.',
          'A Discover from a Shout in combat gives you a random card from its offer, right away.',
          'Gold, next spell bonuses, the Squirl Scout bonus and Shop buffs from a Shout are gained the moment it fires.',
          'Shouts that need the Shop, like feeding the Starform or eating a Shop minion, still fire in the fight and finish when the Shop opens.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion given Rise now says Rise in its text.',
        details: [
          'The text starts with Rise on every card view, in the shop, your hand, your board and in combat.',
          'Once the minion Rises, the text drops it. If it gets Rise again, it comes back.',
          'Cards that already print Rise are unchanged.',
        ],
      },
      {
        category: 'Systems',
        text: 'Effects that trigger when a minion Rises now also trigger when it Rises in the Shop.',
        details: [
          'Fixed: a minion destroyed in the Shop by some effects Rose, but cards like Revenant and Rising Tide did not notice.',
          'Every Shop Rise now counts once, whatever destroyed the minion.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion summoned to attack immediately now attacks right after it lands, before the next minion in line.',
        details: [
          'Fixed: the Sunmane Herald from Rune of Living Echoes waited for another minion to start its attack before swinging.',
          'An immediate attack also cuts into a Flurry. If the first Flurry attack summons one, it lands and attacks before the second.',
          'When several arrive at once, each one lands and attacks in the order it was summoned.',
          'Afterwards the normal attack order carries on where it left off.',
        ],
      },
    ],
  },
  {
    date: '2026-09-26',
    label: 'Master Volume',
    changes: [
      {
        category: 'Systems',
        text: 'The Audio panel has a new Master slider at the top. It turns every sound in the game up or down at once.',
        details: [
          'Master scales game sounds, music and the announcer together. Each channel keeps its own slider.',
          'Master starts at 100, which sounds exactly like before.',
          'Master has its own Mute. It silences everything and leaves your other mutes as they were.',
          'Your Master setting is saved between sessions.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Rebirth',
    changes: [
      {
        category: 'Systems',
        text: 'Rebirth has its own look: soft blue and white fire over the card, and a clean burn-and-return when the minion comes back.',
        details: [
          'A minion with Rebirth is wrapped in soft blue and white fire: flames over the lower part of its portrait, along its frame and above it, with rising embers. Its stats stay clear. You can spot it at a glance in the shop, in your hand and in combat. Rise keeps its green look.',
          'When a Rebirth minion dies, it burns away in blue flame and embers hover in its slot. Then it re-forms out of a rising flame with a soft flash and a whoosh. Like Rise, the fight waits for it to return, then it attacks normally.',
          'A minion that rebirths in the shop gets the same burst.',
          'The Rebirth keyword box uses the same blue colours.',
        ],
      },
      {
        category: 'Systems',
        text: 'The hero power hover card has a cleaner dark blue style.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Triples Use Your Board First',
    changes: [
      {
        category: 'Systems',
        text: 'Triples now use the copies on your board first. Extra copies stay where they were.',
        details: [
          'When you hold more copies of a minion than a triple needs, the ones on your board are combined first.',
          'Only the copies still missing come from your hand, so a spare copy stays in your hand as a normal card.',
          'Example: two copies on your board, then an effect gives you two more. Both board copies and one new copy become the golden card, and you keep the other new copy.',
          'Buffs on the board copies carry into the golden card as before.',
          'This works the same for buying, Discover, hero powers, copies you are given, and minions you play.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Triple Reward Card',
    changes: [
      {
        category: 'Systems',
        text: 'The Triple Reward card now looks exactly like a spell in your hand.',
        details: [
          'It wears the same square spell frame, art window, Spell label and text box as every other spell.',
          'The old gold frame and orange glow are gone; it still arrives in a burst of gold.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Round Number in Combat',
    changes: [
      {
        category: 'Systems',
        text: 'The combat screen now shows the current round at the top centre, just above the Skip button.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Sell Medallion Fix',
    changes: [
      {
        category: 'Systems',
        text: 'Every minion with a Sell effect now shows the Sell medallion on its frame.',
        details: [
          'Traveling Salesman and Salvatore McKlusky showed the Discover medallion instead.',
          'Hoard Whelp showed the End of Turn medallion instead.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'New Kobold and Undead Runes',
    changes: [
      {
        category: 'Balance',
        text: 'Eleven new Set 3 runes join the Runeforge: seven Basic (six Kobold, one Undead) and four Epic Kobold runes.',
        details: [
          'Rune of Gemmed Decisions (Basic, 3 Gold, Kobold): after you play a Choose One card, get a Ruby.',
          'Rune of Echoing Kobolds (Basic, 3 Gold, Kobold): your Kobolds have "Echo: get a Ruby", including Kobolds you get later.',
          'Rune of the Red Storm (Basic, 4 Gold, Kobold): get a Veinstorm. Veinstorms also cast a Ruby on 2 friendly Kobolds.',
          'Rune of Rubywire (Basic, 4 Gold, Kobold): when you cast a Shop Spell, cast a Ruby on 2 friendly Kobolds. Works in combat too.',
          'Rune of Choices (Basic, 3 Gold, Kobold): your first Choose One card each turn gains both effects.',
          'Rune of Combatative Rubies (Basic, 3 Gold, Kobold): every 3 ally attacks cast a permanent Ruby on 2 friendly Kobolds. The count carries between fights.',
          'Rune of Body Counting (Basic, 3 Gold, Undead): every 8 friendly deaths get you a random Undead. Shop and combat deaths both count; selling does not.',
          'Rune of Storming Veins (Epic, 4 Gold, Kobold): get a Veinstorm. Veinstorms cast 2 more times from hand.',
          'Rune of Sold Choices (Epic, 5 Gold, Kobold): selling a Choose One minion repeats the option it chose.',
          "Rune of Aggressive Golems (Epic, 5 Gold, Kobold): Gemheart Golems gain \"Rally: give this minion's Attack to the minion to the right.\"",
          'Rune of Ruptured Rubies (Epic, 6 Gold, Kobold): Rubies cast in combat bounce twice.',
          'Rune of Resonance now reads its Start of Turn Ruby first. It works the same.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Fight Specials',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer now reacts to a few famous cards mid-fight.',
        details: [
          'Grim paying out with six or more Echoes behind it.',
          'Han Gover landing a Pummel payout.',
          'Kurse summoning its Golem.',
          'A Beast that Wolvie gave Rise getting back up.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer: Heroes and Tribes',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer now calls out some heroes and tribes by name, and cheers when you rank up.',
        details: [
          'Picking Brackus gets its own opening line.',
          'Facing Midas gets a line as the fight begins.',
          'Five or more Kobolds on your board gets a line.',
          'A Practice game with a Dragon surge mentions it when you return to the Shop after your first fight.',
          'A medal rank promotion gets a line on the rank screen, right after the end-of-game line.',
          'More heroes and tribes will get their own lines as they are recorded.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'More Announcer Moments',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer has 36 more moments to call out, from refresh streaks and rune picks to rematches and a few famous cards.',
        details: [
          'Shop: your first Freeze, a fifth Refresh in one turn, a rush of Gold from effects, the odd Kobold buy, a Discover opening (always for a tier 6 one), a huge single buff, your first Choose One and one that gets both effects, your first Equipment use, a tenth hero power, and quests being offered or completed.',
          'Runes: picking, skipping or re-rolling the Runeforge, filling all three rune sockets, picking Happy Birthday, and a counter rune paying out for the third time.',
          'Pacing: ending a turn fast after a shopping spree, standing idle for a while, and the clock running out.',
          'Into a fight: facing a ghost, a much higher tier, a Kobold mirror or the player who hit you hardest; and beating someone on a three-win streak.',
          'Specials: Dark Ruby, Ripple Ruby under Rune of Resonance, Disco Dan\'s opening Discovers, Great Pot or Picnic on a full board, Yazzus doubling a spell, a big Starform collapse, Flo Rida, a well-fed Goldilox and a Gemheart Golem army.',
          'Reopening a saved game gets a welcome back.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Seconds',
    changes: [
      { category: 'Systems', text: 'The announcer has something to say the first time Bob Blart and Chronos share your board.' },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer in the Fight',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer now calls out big moments during fights, right as they happen.',
        details: [
          'First blood, a 50+ damage hit, a Ward that saves a minion from a killing blow, a minion Rising or returning with Rebirth.',
          'A third Avenge, five Echoes, ten summons, Taunts soaking five attacks, a Flurry double kill, a Pummel payout, and your last minion taking down three.',
          'Execute finishing off a 50+ or 100+ Health minion, and both boards fielding the same tier 6 minion.',
          'At the end of a fight: a clutch win with one minion left on 3 Health or less, or a narrow loss to their last minion on 3 or less.',
          'Skipping a fight skips its fight lines too.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer Moments',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer has 31 new moments to call out, from tier-ups and big turns to streaks, standings and finishing second.',
        details: [
          'Shop: tier-ups, reaching tier 4 or 6 fast, selling sprees, selling a golden minion, spell chains, big turns, a full board, an all-golden board, a board passing 500 total stats, a minion reaching 250 stats, 20+ Armor, a one-tribe board, and a board of five or more tribes.',
          'Into a fight: the final showdown, being a big underdog or a heavy favourite, and ending a turn broke.',
          'After a fight: your first draw, surviving on 1 Resolve, losing your Armor, a blowout loss, a five-win streak, back-to-back losses, and a broken win streak.',
          'The table: the first player out, five or three players left, leading or trailing the lobby after round 8, rounds 10, 15 and 20, and a game that runs past round 18.',
          'Finishing second now has its own line.',
          'Each moment speaks at most once a game, and the announcer still waits between lines, so you will hear a few per game, not all of them.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Rune Tribes',
    changes: [
      {
        category: 'Balance',
        text: 'Some runes now belong to a tribe. The Runeforge only offers them when that tribe is in your game.',
        details: [
          "Rune of the Seller's Market needs Dwarves.",
          'Rune of the Spearline needs Undead.',
          'Rune of the Dream Mirror, Rune of the Open Hand, Rune of the Waking Reserve and Rune of Waking Dreams need Spirits.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Lazarus no longer needs Undead. Any game can be offered it.',
      },
      {
        category: 'Balance',
        text: 'Rune of Engraving Gems is now a Basic rune. It shows up at the Basic Runeforge and still costs 2 Gold.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Fight Recap: Cleaner',
    changes: [
      {
        category: 'Systems',
        text: 'The fight recap is shorter and to the point: one damage number, and the average damage a win or a loss would have done beside the odds.',
        details: [
          'The title reads Won against: or Defeated by:, right above your opponent.',
          'Under the odds, one big number: You dealt X in green after a win, or You took X in red after a loss.',
          'The odds now sit under a Fight Outcome Odds title, with the average damage a win deals on the left and the average damage a loss costs on the right.',
          'The odds bar is thicker.',
          'Stars of the fight, the Armor callout, and the "chance to win" and "a loss here usually costs" lines are gone.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Hero Select',
    changes: [
      {
        category: 'Systems',
        text: 'The Ascent logo on the hero select screen is bigger and now sits just above Select Your Hero.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer: New Lines',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer warns you when the Shop timer gets low, never repeats a line in a game, and has new lines for Drakko, Sylus and Ales.',
        details: [
          'Every Shop turn, when your timer reaches 15 seconds, the announcer tells you time is running out.',
          'The warning waits for any line already playing to finish. It stays quiet if the timer runs out or you end your turn first.',
          'Within one game, the announcer never plays the same recording twice. When a moment has used all its lines, it goes quiet for the rest of that game.',
          'The random card-buy lines are rarer now, but can come up to 3 times a game.',
          'New lines when you buy Drakko, buy Sylus, or cast an Ale.',
          'Entering combat has 5 new lines, 7 in all. Buying a card has 7 new lines, 8 in all.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer Variety',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer now picks a random take of each line every time, so you hear more of the different recordings.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Rune Changes',
    changes: [
      {
        category: 'Balance',
        text: 'Rune of Action reworked. At End of Turn it gives 3 random friendly minions +2/+2, and repeats that for every card you played this turn.',
        details: [
          'Was: your three left-most minions got +1/+1 for each card you played this turn.',
          'Each repeat picks new random minions and plays on its own.',
          'It always fires at least once, even on a turn you played nothing.',
          'The rune badge shows how many times it will fire.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Bulk Order reworked. Every 10 Gold you spend gives 4 random friendly minions +4/+4.',
        details: [
          'Was: every 5 Gold spent gave 3 random allies +3/+3.',
          'Leftover Gold still counts toward the next payout, across turns.',
          'The rune badge shows your progress to the next 10 Gold.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of the Bargain Bin now fills its Refresh with Shout minions only.',
        details: [
          'They still cost 1 Gold and sell for 0 Gold.',
          'If no Shout minion can be found, the Refresh works as normal and the rune waits for your next one.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 rune list updated. The Set 3 Runeforges now offer a set list of 163 runes.',
        details: [
          '83 Basic runes and 80 Epic runes.',
          'Runes taken out of Set 3 are still in the other sets they were in.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Grim Shows Its Total',
    changes: [
      {
        category: 'Systems',
        text: 'Grim now shows the full buff its Echo will give right now, and it goes up as Echoes trigger, even mid combat.',
        details: [
          'Grim reads "Echo: Give your Beast Aura +X/+Y. Improves by +3/+2 for every Echo triggered this game."',
          'The total counts every Echo triggered this game plus Grim\'s own. With 4 Echoes so far it reads +15/+10.',
          'A Golden Grim improves by +6/+4 for every Echo instead.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'New Game Start Lines',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer has 23 new lines for the start of a game, 25 in all.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Announcer Cap Removed',
    changes: [
      {
        category: 'Systems',
        text: 'The announcer no longer stops talking after 15 lines in a game. Lines are still spaced out, and each moment is still announced once.',
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Effects Fix',
    changes: [
      {
        category: 'Systems',
        text: 'Fixed stars and dust from the Discover cards sometimes staying frozen on the board.',
        details: [
          'Picking a Discover card while the cards were still landing could leave their sparkles and dust stuck on screen.',
          'Every effect drawn over or under the cards now clears the moment it ends.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Discover Look',
    changes: [
      {
        category: 'Systems',
        text: 'Discover and Choose One have a new gold title banner and a spotlight behind the cards.',
        details: [
          'The title is now gold lettering between two filigree flourishes, in the style of the Good Luck opening.',
          'A Choose One names the card (or Equipment) it came from under the title, for example "From Runic Beetle".',
          'The screen behind the choice is darker toward the edges, with a soft warm spotlight behind the cards, so your board no longer competes with the options.',
          'The Minimize button is now "Peek at board": a gold-trimmed button with an eye icon. While you peek it reads "Return to Discover" and shows how many options are waiting.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Choose One Fix',
    changes: [
      {
        category: 'Systems',
        text: 'A Choose One minion now stays in its board slot while you pick a target. It only goes back to your hand if you cancel.',
        details: [
          'After picking an option that needs a target, the minion keeps its spot on the board and the aim line starts from it.',
          'Click away at either step to cancel. The card glides back to your hand with nothing spent.',
        ],
      },
    ],
  },
  {
    date: '2026-09-25',
    label: 'Discover Entrance',
    changes: [
      {
        category: 'Systems',
        text: 'Discover and Choose One cards now float in with a little golden dust, a shimmer and new sounds.',
        details: [
          'The cards drift up into place from left to right in about half a second, with a gentle settle.',
          'Each card lands with a soft puff of golden dust and a few sparkles, and a light shimmer crosses it.',
          'A soft whoosh plays as they come in, a light tap as each one arrives, and a sparkle once they are all in.',
          'You can pick a card the moment it arrives. Clicking during the entrance finishes it at once.',
          'Every Discover in a row (like Disco Dan\'s three) now plays its own opening sound.',
          'Returning to a minimized Discover just fades it back in. With reduced motion on, the cards simply fade in.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Fight Recap Fixes',
    changes: [
      {
        category: 'Systems',
        text: 'Watch replay in the Fight Recap no longer gets stuck, and the odds bar is back with a cleaner look.',
        details: [
          'Watch replay always plays to the end and brings you back to the recap. Skip always works, even for a fight where you had no minions.',
          'The odds bar is always shown, with Win, Draw and Loss percentages under it.',
          'The damage a loss usually costs is now shown as a range, like 7-9.',
          'Hover your own seat in the lobby list to see the same card you see for other players.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Smoother Screen Wipe',
    changes: [
      {
        category: 'Systems',
        text: 'The blue screen wipe between the shop and combat is smoother on wide screens, and nothing shows through it any more.',
        details: [
          'On ultrawide screens the wipe now grows wider, so it reaches the sides at the same time as the top and bottom.',
          'The wipe keeps moving until it has covered the screen, instead of slowing to a crawl in the far corner.',
          'Its glowing edge is softer, with a light glow running just ahead of it.',
          'Damage numbers, damage counters and tooltips no longer pop up on top of the wipe.',
          'The damage you dealt to another player now shows once the shop is back, instead of during the wipe.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Banana',
    changes: [
      {
        category: 'Systems',
        text: 'King Oona now throws a banana at each Beast it doubles in combat. The stats double when the banana lands. With more than one King Oona, they throw left to right, one after another, and each doubling lands with its own banana.',
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Big Hits',
    changes: [
      {
        category: 'Systems',
        text: 'Minions with huge Attack now hit harder on screen. Once the Attack badge turns pink, purple or blue, its attacks get their own bigger impact effect and sound.',
        details: [
          'Pink Attack badge (500+): a heavy pink impact.',
          'Purple Attack badge (2000+): a bigger purple impact.',
          'Blue Attack badge (5000+): the biggest blue impact.',
          'Crits, Execute, Cleave and Flurry still show their own effects.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Fight Recap',
    changes: [
      {
        category: 'Systems',
        text: 'The Summary after a fight is now a Fight Recap, with a new look to match the rest of the game.',
        details: [
          'The top shows the result, the round, who you fought and the damage both ways, split into Armor and Resolve.',
          'The odds are now one line. A win you were not expected to get is marked Upset, and a loss you should have won is marked Heartbreaker.',
          'Stars of the fight shows your minions that dealt the most damage, got the most kills and triggered the most.',
          'What you keep shows your lasting gains as small cards, and only appears when there are some.',
          'The Procs and Log views now live in a Details drawer, closed by default.',
          'Watch replay plays the fight again from the start.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Ultrawide Fix',
    changes: [
      {
        category: 'Systems',
        text: 'The blue screen wipe between the shop and combat now covers ultrawide screens fully and no longer stalls partway.',
        details: [
          'The wipe grows to fit your screen, so 21:9 and 32:9 monitors are covered edge to edge before the scene changes.',
          'The glowing ring now stays on the edge of the wipe all the way out, instead of stopping in the middle of wide screens.',
          'The wipe still takes the same time as before.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Runeforge Entrance',
    changes: [
      {
        category: 'Systems',
        text: 'The Runeforge now opens with a short entrance. The rune tablets drop into place one by one and kick up dust as they land.',
        details: [
          'It waits until you are fully back from combat and the screen wipe has finished.',
          'The forge starts in shadow with embers rising, then brightens as the tablets land from left to right.',
          'Each tablet lands with a thud and a puff of dust, then a golden glow sweeps across it.',
          'The Epic Runeforge has heavier tablets, more dust and a purple and gold flare.',
          'Each tablet can be picked as soon as it lands. Click anywhere to skip the rest.',
          'With reduced motion turned on, the forge simply fades in.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Casts From Hand',
    changes: [
      {
        category: 'Balance',
        text: 'Effects that make spells cast more times now only work on spells you cast from hand.',
        details: [
          'Covers Yazzus, Living Grimoire, Orivax, Nimbus, Cometius and its Comet, Edward Keg-hands and Constellation Prime.',
          'Also covers Spell Thesis, Ancient Runes, Bottomless Cellar, The Endless Verse, and the Shared Pour, Bottomless Cask, Hoardflame and Dragon Breath runes.',
          'A spell cast by a minion, a rune or an Equipment casts once. A Mage-Pup or a Pourman\'s Keg pour is no longer doubled.',
          'Those casts no longer use up a Living Grimoire charge, Orivax\'s first spell, Spell Thesis or a Nimbus or Comet charge. Your next spell from hand gets it.',
          'They still count as spells you cast, so Rune of Recurrence, Mushy and friends can still remember them.',
          'Card texts now say "from hand".',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Owner Rulings',
    changes: [
      {
        category: 'Balance',
        text: 'Gilded Wolvie, Humphry and Karwind are retuned, two runes are retired, and the Spare Forge rune reward now stays in your set.',
        details: [
          'Wolvie (Gilded): its Echo now gives 1 Beast +4/+8 and Rise, instead of 2 Beasts.',
          'Humphry: its Shout now gives a friendly Dragon +5/+5 (was +3/+4). Gilded: +10/+10.',
          'Karwind: now a 2/8 (was 4/12). Its effect is unchanged.',
          'Rune of the Grave Orbit and Rune of the Full Hand are retired. No Runeforge offers them.',
          'Spare Forge and Runic Passage now hand you a random rune from your own card set only.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Good Luck',
    changes: [
      {
        category: 'Systems',
        text: 'Starting a game now opens with a short "Good Luck" over a dimmed board. Your shop timer starts only once it fades.',
        details: [
          'Plays after Start Game in the hero ceremony, for Play and Practice games.',
          'Gold lettering with sparks and a sweep of light, then a fade to the board. About two seconds.',
          'It has sound now: a shimmer as the light sweeps across the words, and a soft sparkle as the sparks burst. Both fade out gently with a light echo, so neither stops short.',
          'Your first turn keeps its full time. The clock waits until the intro is gone.',
          'Press Esc or click anywhere to skip it.',
          'Not shown in the tutorial, the Scene Builder, replays, or when you continue a saved game.',
          'With reduced motion turned on in your system settings, it is a simple fade with no sparks.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Minion Casts',
    changes: [
      {
        category: 'Systems',
        text: 'Fix: a spell a minion casts in the Shop or at End of Turn now counts exactly like a spell you cast yourself.',
        details: [
          'Rope Wrangler, Soul Defiler and Arnold cast their spells at End of Turn. Those casts now trigger every rune and minion that reacts to a spell cast.',
          'Rune of Lassoing now gives your minions +2/+2 when a Rope Wrangler casts Lasso.',
          'Runes that count spells cast, and cards that copy the last spell you cast, now see these casts too.',
          'A minion that casts Growth in the Shop now also feeds Rune of Spellweaving.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Heroes Retired',
    changes: [
      {
        category: 'Balance',
        text: '19 heroes are retired from hero select. They are no longer offered in Play or Practice, and no opponent will pick them.',
        details: [
          'Retired: Aevor, Cindara, Devourer, Emissary, Fibbsy, Foreman Flint, Gorun, Guardian, Harlan, Jensen, Membrance, Odelle, Pete, Rayse, Runesmith, Sable, Tiff, Underdweller and Yirin.',
          'Their hero powers can no longer be picked up by Mimic or the Power Shifter spell.',
          'Your past games with these heroes still show them in your history, replays and leaderboards.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Leaderboard and Recent Games',
    changes: [
      {
        category: 'Systems',
        text: 'Recent Games has a new Practice tab with the latest practice games. The Leaderboard\'s Rank heading now lines up with the ranks.',
        details: [
          'The Rank heading on the Leaderboard now sits centred over the rank medal, name and bar.',
          'Recent Games now has two tabs: Ranked (the games you saw before) and Practice.',
          'Practice rows show the hero, final team, runes, placement and record, plus the opponents and Health you picked. Practice games have no replay to watch.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Beasts and Dragons',
    changes: [
      {
        category: 'Balance',
        text: 'Five new Set 2 minions: Raven, Tort, Flo Rida, Beev and Humphry. Grim and Wolvie reworked. Karwind, Mushy, Flutterdrake and Earthbreaker changed. Dunkey, Moira, Moonhowl Mentor and Embercrest are retired.',
        details: [
          'Raven (Beast, Tier 4, 4/6): Rally: give another Beast Execute.',
          'Tort (Beast, Tier 5, 2/9): Avenge (4): give another Beast Execute.',
          'Flo Rida (Beast, Tier 6, 7/5): When you summon a Beast, give your Beasts +4/+4. Playing a Beast counts as summoning it.',
          'Beev (Beast, Tier 3, 4/4): When a Beast attacks, give it and this +2/+2.',
          'Humphry (Dragon, Tier 3, 3/5): Shout: give a friendly Dragon +3/+4.',
          'Grim is now Tier 5. Echo: give your Beast Aura +3/+2 for every Echo triggered this game. Its own Echo counts.',
          'Wolvie keeps Taunt. Its Echo now gives a Beast +2/+4 and Rise.',
          'Karwind is now Tier 4, and gives +2/+2 (was +3/+3).',
          'Mushy and Flutterdrake are now Tier 4.',
          'Earthbreaker is now Tier 3, and gives your Dragons +2/+1 per Shop spell (was +2/+3).',
          'Retired: Dunkey, Moira, Moonhowl Mentor, Embercrest, and the Rune of the White Wolf.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Compendium Rubies',
    changes: [
      {
        category: 'Systems',
        text: 'The Spells section of the Compendium now lists every kind of Ruby.',
        details: [
          'The plain Ruby, Warding, Golden, Splintered, Ripple and Dark Rubies all show, in the sets that make Rubies.',
          'They are Tier 1, so the Tier 1 filter and the search box find them like any spell.',
          'During a run, a Ruby shows the grant it would give right now, your Ruby bonus included.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Ruby Types',
    changes: [
      {
        category: 'Balance',
        text: 'Four new kinds of Ruby join the Warding Ruby. Each does something extra when it lands on a Kobold. Several Kobold cards and runes now hand out random Rubies.',
        details: [
          'New Rubies: Golden Ruby (gain 2 Gold), Splintered Ruby (bounces once), Ripple Ruby (casts again) and Dark Ruby (eats the highest Health minion in the Shop as Rubies). Each gives +1/+1 and grows with your Ruby upgrades.',
          'A random Ruby can be any of the six kinds, all equally likely.',
          'Warding Ruby now gives +1/+2.',
          'Ruby Shipment costs 2 and gets 2 random Rubies.',
          'Kobe keeps Taunt. New ability: Pummel (15): get a random Ruby, twice per combat.',
          'Shardluck is now Tier 6, 8/5: play 3 Rubies on your Kobolds, or cast Veinstorm 3 times.',
          'Gemheart Carver summons 2 Golems. Geode Guardian summons 1 Golem with Taunt. Each Golem carries the Rubies.',
          'Blast Pump casts a Ruby on all of your minions.',
          'Prismatic Pick can now Discover a special Ruby.',
          'New Kobolds: Gemheart Legionnaire (gets 5 Rubies whenever you summon a Gemheart Golem) and Dealski (gets 2 Rubies whenever you play a Choose One card).',
          'Gem Sage: when you get a Ruby, also get a random Ruby.',
          'Rune of Resonance: your Rubies always cast twice from hand, and you get a random Ruby at the start of each turn.',
          'Rune of Investment is now an Epic rune and pays random Rubies.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Picnic effect',
    changes: [
      {
        category: 'Systems',
        text: 'Picnic now has its own cast effect. A burst of gems lands on the Shop minion it buffs, however it was cast.',
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Kobolds and Dwarves',
    changes: [
      {
        category: 'Balance',
        text: 'New Dwarf/Spirit Goldilox. Striker now repeats its buff. Pickles, Flagrunner, Tromboneer, Brunni and Kurse changed. Beggy is back, Gemsmith and Double Dealer are retired.',
        details: [
          'New: Goldilox, a Tier 3 Dwarf/Spirit 2/2. "When you cast a Shop spell, gain +3/+2. Gains 2x while in hand." Ales count. Rubies and Clues do not. It also grows from spells cast in combat, and those stats stay.',
          'Striker now reads "End of Turn: give adjacent minions +1 Attack. Repeat for every card played this turn." It gives +1 even if you played nothing, then +1 more for each card.',
          'Pickles is now Tier 2 and a 3/3 (was Tier 3, 5/3).',
          'Flagrunner is now Tier 3 and a 5/4 (was Tier 4, 4/6).',
          'Tromboneer is now Tier 3 and a 4/3 (was Tier 4, 6/3).',
          'Brunni is now Tier 2 (was Tier 3). Same stats.',
          'Kurse is now a Kobold and an Undead.',
          'Beggy is back in the Kobold pool.',
          'Gemsmith and Double Dealer are no longer in the game.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    changes: [
      {
        category: 'Systems',
        text: 'Casting a spell no longer makes your warband slide across the board.',
        details: [
          'Casting Growth, or any spell, could make every minion on your board slide in from the side.',
          'It could happen after the game window changed size. Your minions now stay put when you cast.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Compendium can now show any card set. Pick one from the new Set menu at the right of the tier bar.',
        details: [
          'The Compendium still opens on the set you are playing.',
          'Choosing another set shows its minions, spells, tribes and runes.',
          'Browsing a set never changes your run or the set new games use.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Runes tab of the Compendium has a new Neutral filter next to the tribe filters.',
        details: ['Neutral shows the runes that do not need any tribe. It combines with the tribe filters.'],
      },
      {
        category: 'Systems',
        text: 'The Announcer has lots of new lines for big moments in your game.',
        details: [
          'Knock another player out with your fight and the Announcer calls it. This can happen twice in a game.',
          'New lines for a big 15 damage hit, a win after three losses in a row, and a win where none of your minions died.',
          'New lines for three golden minions on your board, your first pair, and buying four of one tribe in a turn.',
          'New lines for starting a turn with 20 Gold, spending 20 Gold with 10 still left, and a Shop minion passing 50 Attack.',
          'Some buys, and round 7, have a small chance to get a surprise line.',
          'The Three Win Streak line has a second take. A wrong Top Two take was removed.',
          'Most lines still play once per game at most, with a pause between lines. Up to 15 lines per game, plus the final result.',
        ],
      },
      {
        category: 'Systems',
        text: 'New default audio mix. Game sounds, Music and Announcer all start at 50, and 50 is now a balanced mix.',
        details: [
          'Music sits lower and the Announcer a little higher at 50 than the game sounds, so the three blend well out of the box.',
          '100 is still full volume on every channel, and 0 is still silent.',
          'Your volume sliders reset to 50 once with this update. Your mute choices are kept.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 has a leaner Runeforge. 54 runes no longer appear there. The other sets keep them.',
        details: [
          'Kobold runes cut from Set 3: Contraband, Facetwright, Gemcutting, the Lapidary, Redirection, Ruby Shrapnel, the Unbroken Vein and Shifting Facets.',
          'Dwarf runes cut from Set 3: Last Call, Shared Pour, Baal, the Chef, Mykel and Runic Exchange.',
          'Undead runes cut from Set 3: Pillaging, Rising Graves, Soul Taxes and the Grave Orbit.',
          'Spirit rune cut from Set 3: the Full Hand. Other rune cut from Set 3: Aftershocks.',
          'Every Dragon, Beast, Demon and Mech rune is now out of Set 3, since Set 3 has none of those types.',
          'The Grave Orbit and the Full Hand were only in Set 3, so no Runeforge offers them for now.',
          'Set 3 now forges 120 Basic runes and 107 Epic runes.',
        ],
      },
      {
        category: 'Systems',
        text: 'Tripling a minion has a new effect. Each copy bursts into golden sparks and sends a golden trail to your new golden minion.',
        details: [
          'Every trail starts where its copy was, on your board or in your hand.',
          'Trails arc upward, so copies already in your hand leap up and drop into your golden minion.',
          'Your golden minion appears in its slot as the last trail arrives.',
        ],
      },
      {
        category: 'Systems',
        text: 'Minions now slide into their new spots when cards leave your warband or the shop, instead of jumping.',
        details: ['This includes the copies a triple uses up from your warband.'],
      },
      {
        category: 'Systems',
        text: 'Picking a card from a Discover, a Choose One or the Runeforge has a new sound, and it plays the moment you press the card.',
        details: ['It replaces the usual click, so you hear one sound, not two.'],
      },
      {
        category: 'Systems',
        text: 'Effects are no longer cut off by a hard edge. They now play over their full area.',
        details: [
          'Soft, blurred effects could stop at an invisible line on wide screens.',
          'This was most visible around a lone minion in the middle of the board.',
          'Effects now reach the edge of your screen in the shop, at End of Turn and in combat.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spell effects and sounds now play however the spell is cast, including from runes.',
        details: [
          'Dragonflame shows its flames and plays its sound when a rune or a minion casts it, not only when you do.',
          'Great Pot has its own cast effect. It flies to each minion it buffs, from your hand, a rune or the minion that cast it.',
          'Dwarven Ales a minion pours now fly from that minion.',
          'Spells cast by runes and minions now make the spell cast sound, in the Shop, at End of Turn and in combat.',
          'Golden Ale and Reinforcing Ale show their effect when a rune or a minion casts them.',
          'A Lasso cast by a rune or a minion is thrown from that rune or minion.',
          'Staff of Guel shows its Shop effect when it is cast at End of Turn.',
          'Minions put on your board by runes, hero powers, quests, Discovers or spells now land with dust and a summon sound.',
          'Dragonflame no longer plays twice on the same minion in some combats.',
        ],
      },
      { category: 'Balance', text: 'Rune of Hoardcalling only appears in runs with Dragons again.' },
      {
        category: 'Systems',
        text: 'Runes that cast spells now flash as they cast, and the spell travels out from the rune.',
        details: [
          'The rune on your rune bar pulses and glows the moment it casts a spell.',
          'A spell that lands in one place sends a small spark out from the rune first.',
          'Runes that repeat your spells (Shared Pour, Astral Draft, Distillation, Shared Reflection, Hoardflame, Dragon Breath, Bottomless Cask) now show their extra cast coming from the rune.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spells cast by your runes now play their own effects too.',
        details: [
          'A spell a rune casts (Gilded Ledger, Spell Market, Recurrence and others) plays the same effect it plays from your hand.',
          'Where the effect travels, it now starts from the rune on your rune bar.',
          'A spell with no effect of its own now draws its trail from the rune, instead of nothing.',
          'When the same spell effect fires several times at once (two Fatecarvers on one attack), its sound plays once.',
        ],
      },
      {
        category: 'Systems',
        text: 'Discover now shows your real board behind the choices, and the plain browser tooltips are gone.',
      },
      { category: 'Balance', text: 'Rune of Spellhide now recasts its spell at Start of Combat as printed.' },
      {
        category: 'Systems',
        text: 'Growth and Waking Rift have their own effects now, wherever they are cast from.',
        details: [
          'The effect plays every time the spell is cast: from your hand, by a rune, by a minion in the Shop, at End of Turn, and in combat.',
          'Minions that cast Growth in combat (Fatecarver, Taragosa, Hoardbreaker Drake) now show it on every cast.',
          'When a minion casts one of these spells, its own effect replaces the usual buff trail from that minion.',
        ],
      },
      {
        category: 'Systems',
        text: 'Spell previews are smaller and only appear for spells cast by your runes for now.',
        details: [
          'The spell card that pops up when a rune casts a spell is smaller and quicker, sitting just above the rune.',
          'Spells cast by minions, in the shop or in combat, no longer show a preview for now.',
        ],
      },
    ],
  },
  {
    date: '2026-09-24',
    label: 'Kobolds, Celestials and Dwarves',
    changes: [
      {
        category: 'Balance',
        text: 'Pickles, Jewel, Delver, Kurse, Maestro Lux and Han Gover changed, and Facetwright\'s Choice is now just Facetwright.',
        details: [
          'Facetwright\'s Choice is renamed Facetwright. It works the same.',
          'Pickles now reads "Choose One: Get 3 Rubies or a Facetwright." (Gilded: 6 Rubies or 2 Facetwrights). The random Shop spell option is gone.',
          'Jewel now reads "Choose One: Get a random Kobold or increase your max Gold by 1." (Gilded: 2 Kobolds or +2 max Gold). It no longer Discovers.',
          'Delver is now Tier 2 and a 4/3 (was Tier 3, 5/3).',
          'Kurse now reads "Avenge (3): Summon a Gemheart Golem with this minion\'s Rubies. It attacks immediately." The Golem now attacks the moment it lands. That part is new.',
          'Gemheart Carver and Porkbelly now say "Summon a Gemheart Golem with this minion\'s Rubies". Same effect, clearer words.',
          'Maestro Lux now reads "Pummel (12): Get a random Celestial. (Once per combat.)" It no longer has a Shout.',
          'Han Gover can now trigger up to 5 times per combat (was once). Every 40 damage it deals gets a Dwarven Ale, up to 5 each fight.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: minion reworks',
    changes: [
      {
        category: 'Balance',
        text: 'Eight minions reworked: Conductor, Traveling Skald, Rope Wrangler, Soul Defiler, Moira, Impossible Todd, Muster General and Exgalloper.',
        details: [
          'Conductor now reads "Shout: give adjacent minions +2/+3 and improve this." Each time its Shout fires, that copy grows its grant by +1/+1 for the rest of the game. The old rule that every Conductor played improved every other Conductor is gone.',
          'Traveling Skald is now a 1/3, and gives +3/+2 to another friendly Dragon when it attacks (was +2/+1).',
          'Rope Wrangler now reads "End of Turn: cast Lasso. Repeat for every 10 Gold spent this turn." The extra casts land one after another, and there is no cap (was one extra cast per 6 Gold, 5 at most).',
          'Soul Defiler now casts a Staff of Guel at End of Turn instead of its growing, alternating shop buff.',
          'Moira now triggers every Shout minion you control at End of Turn, wherever they stand (was the two next to her).',
          'Impossible Todd gains +1/+2 and gives your Imps +2/+1 each time a friendly Demon deals damage (was +4/+4 and +2/+2).',
          'Muster General\'s Trooper is now a 3/3 (was 1/1). It still improves your Troopers by +1/+1 each time.',
          'Exgalloper now has Rebirth instead of its copy-summoning Echo: when it dies, it returns once with everything it had.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Cast preview',
    changes: [
      { category: 'Systems', text: 'When a rune or a minion casts a spell, the spell shows above it for a moment.', details: [
        "The spell's card fades in above the rune's node or the minion's card, stays about two seconds, then fades out, in the shop and in combat.",
        'In combat a minion that casts the same spell again and again shows it once per fight.',
      ] },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Stat-granting spells',
    changes: [
      {
        category: 'Balance',
        text: 'Stat-granting spell effects (like Rune of the Gilded Ledger) can now cast targeted spells, aimed at a random minion.',
        details: [
          'Rune of the Gilded Ledger now picks from every stat-granting Shop spell up to your Tier: board-wide buffs, targeted spells like Bulwark, Lantern Light, Spirit Fire and Shatter, and the stat Ales.',
          'At Tier 1 it can now cast Bulwark, Lantern Light or Crest of the Climb. Before, it had nothing to cast.',
          'A targeted spell lands on a random friendly minion it could legally target. If there is none, the cast does nothing.',
          'Great Pot now counts as a stat-granting spell, so Rune of Thrift makes it cheaper.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: archives and Picnic',
    changes: [
      {
        category: 'Balance',
        text: 'Eleven runes retired from the Runeforge, Rune of the Deathtouched Apple is now an Undead rune, and a new Tier 5 Shop spell, Picnic.',
        details: [
          'Retired from every Runeforge: Rune of Emberline, Rune of the Centerline, Rune of the Cindergem, Rune of the Second Litter, Rune of the Spare Chair, Rune of Moonhowl, Rune of Taurus, Rune of the Ashen Heir, Rune of the Old Pack, Rune of the Open Market and Rune of the Warpath. A run that already holds one keeps it.',
          'Rune of the Deathtouched Apple is now an Undead rune: it is offered only in runs with Undead, so it no longer appears in Set 2.',
          'New spell: Picnic (Tier 5, 1 Gold). Give the right-most Shop minion +8/+8 permanently. The buff stays on that Shop slot for the rest of the run and comes with the minion you buy from it.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: minions',
    changes: [
      {
        category: 'Balance',
        text: 'A balance pass over twenty cards: fourteen minions got new stat lines, five minions had a number tuned, and Staff of Guel gives a little more Health.',
        details: [
          'Beggy is now 2/3.',
          'Chicken Brawl is now 4/2.',
          'Deepvein Tender is now 2/3.',
          'Geode Guardian is now 4/3.',
          'Imp Overseer is now 3/3.',
          'Kennelmaster is now 2/4.',
          'Mirrorwing is now 3/4.',
          'Right Hand Hank is now 4/1.',
          'Axeman is now 2/2.',
          'Dunkey is now 5/6.',
          'Gemline Martyr is now 4/6.',
          'Grobbus is now 3/7.',
          'King Oona is now 6/6.',
          'Sunmane Herald is now 5/3.',
          'Embermouth Whelp now gains +1/+2 after you trigger a Shout (was +1/+1). Gilded gains +2/+4.',
          "Hellrider now copies the right-most Shop minion's stats every 3 refreshes (was every 4).",
          'Gemstorm Instigator now casts 3 Rubies on your Kobolds (was 2). Gilded casts 6.',
          'Gem Sage now reads: When you cast a Shop spell on this, get 3 Rubies. Gilded gets 6. It no longer doubles every Ruby you get.',
          'Legion Shepherd now summons 2 Imps with its Echo (was 1). Gilded summons 4. The Imp buff is unchanged.',
          'Staff of Guel now gives minions in the shop +3/+4 permanently (was +3/+3).',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Milestone glow fix',
    changes: [
      { category: 'Systems', text: 'Fixed the blue top-tier milestone glow lingering on units that had not reached the top stat tier, including opponent minions carrying it over between fights.' },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Warding Ruby bounce',
    changes: [
      { category: 'Balance', text: 'A Warding Ruby bounced by Resonance Idol now grants Ward to the minion it lands on.' },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: rune costs and numbers',
    changes: [
      {
        category: 'Balance',
        text: 'Rune pass: 64 runes changed Gold cost, and 14 runes changed a number or threshold. The costs first, then the numbers.',
        details: [
          'Rune of Ashen Payroll: 4 Gold to 2 Gold.',
          'Rune of Contraband: 6 Gold to 3 Gold.',
          'Rune of Open Enrollment: 5 Gold to 3 Gold.',
          'Rune of Pillaging: 4 Gold to 2 Gold.',
          'Rune of Rallying: 5 Gold to 4 Gold.',
          'Rune of Rebirth: 3 Gold to 1 Gold.',
          'Rune of Recollection: 3 Gold to 2 Gold.',
          'Rune of Refraction: 4 Gold to 3 Gold.',
          'Rune of Resonance: 3 Gold to 1 Gold.',
          'Rune of Restocking: 3 Gold to 2 Gold.',
          'Rune of Shared Pour: 3 Gold to 2 Gold.',
          'Rune of Summoning: 4 Gold to 2 Gold.',
          'Rune of the Aftermarket: 4 Gold to 3 Gold.',
          'Rune of the Altar: 1 Gold to 3 Gold.',
          'Rune of the Coffers: 5 Gold to 4 Gold.',
          'Rune of the Deep Feast: 5 Gold to 4 Gold.',
          'Rune of the Epic Forge: 4 Gold to 3 Gold.',
          'Rune of the First Round: 5 Gold to 4 Gold.',
          'Rune of the Flagship: 3 Gold to 4 Gold.',
          'Rune of the Last Word: 4 Gold to 2 Gold.',
          'Rune of the Living Geode: 4 Gold to 1 Gold.',
          'Rune of the Night Market: 5 Gold to 4 Gold.',
          'Rune of the Ornate Clock: 2 Gold to 1 Gold.',
          'Rune of the Pair: 5 Gold to 3 Gold.',
          'Rune of the Seasoned Ledger: 5 Gold to 4 Gold.',
          'Rune of the Stampede: 5 Gold to 4 Gold.',
          'Rune of the Strange Caravan: 3 Gold to 2 Gold.',
          'Rune of the Top Hat: 3 Gold to 6 Gold.',
          'Rune of the Treasure Map: 2 Gold to 3 Gold.',
          'Rune of Trade-In: 2 Gold to 1 Gold.',
          'Rune of Adventuring: 6 Gold to 5 Gold.',
          'Rune of Appraisal: 3 Gold to 2 Gold.',
          'Rune of Ascension: 5 Gold to 2 Gold.',
          'Rune of Borrowed Echoes: 5 Gold to 2 Gold.',
          'Rune of Bucky: 7 Gold to 4 Gold.',
          'Rune of Copycat: 5 Gold to 4 Gold.',
          'Rune of Counterpoint: 7 Gold to 5 Gold.',
          'Rune of Delayed Duplication: 5 Gold to 4 Gold.',
          'Rune of Engraving Gems: 4 Gold to 2 Gold.',
          'Rune of First Claws: 7 Gold to 5 Gold.',
          'Rune of Kobold Bebes: 6 Gold to 4 Gold.',
          'Rune of Lazarus: 5 Gold to 3 Gold.',
          'Rune of Living Growth: 5 Gold to 3 Gold.',
          'Rune of Mykel: 4 Gold to 2 Gold.',
          'Rune of Ninefold Commerce: 6 Gold to 4 Gold.',
          'Rune of Perfect Recall: 6 Gold to 3 Gold.',
          'Rune of Recurrence: 4 Gold to 2 Gold.',
          'Rune of Shared Reflection: 5 Gold to 3 Gold.',
          'Rune of the Ancient Den: 6 Gold to 4 Gold.',
          'Rune of the Bargain Bin: 7 Gold to 6 Gold.',
          'Rune of the Chef: 6 Gold to 5 Gold.',
          'Rune of the Conduit: 5 Gold to 4 Gold.',
          'Rune of the Corrupted Tome: 4 Gold to 1 Gold.',
          'Rune of the Crucible Choir: 6 Gold to 5 Gold.',
          'Rune of the Jungle: 6 Gold to 2 Gold.',
          'Rune of the Lapidary: 5 Gold to 3 Gold.',
          'Rune of the Motherlode: 5 Gold to 4 Gold.',
          'Rune of the Muster General: 5 Gold to 4 Gold.',
          'Rune of the Spellstone: 3 Gold to 1 Gold.',
          'Rune of the Stoked Menagerie: 5 Gold to 4 Gold.',
          'Rune of Investment: 3 Gold to 5 Gold.',
          'Rune of the Collector: 4 Gold to 5 Gold.',
          'Rune of Quick Study: 6 Gold to 2 Gold.',
          'Rune of Enchantment: 5 Gold to 2 Gold.',
          'Rune of Heavy Payroll: the left-most minion gets +8/+8 per Dwarf you get (was +12/+12).',
          'Rune of Spending: +2/+3 per Gold spent this turn (was +1/+2).',
          'Rune of the Brew: give a Dwarf +2/+3 per spend (was +4/+3).',
          "Rune of the Seller's Market: your minions get +6/+8 per sale (was +4/+3).",
          'Rune of the Shared Table: each Dwarven Ale gives one minion of each type +5/+5 (was +2/+2).',
          'Rune of Gemcutting: get 6 Rubies that give +4/+4 (was 5 Rubies at +3/+3).',
          'Rune of Compounding Wages: your Dwarves get +2/+2 every 10 Gold, improving by +2/+2 each time (was +1/+1 and +1/+1).',
          'Rune of Blood and Coin: Avenge (4) (was Avenge (5)).',
          'Rune of Carrion Coin: Avenge (3) (was Avenge (4)).',
          'Rune of Echoed Arrival: every 4th Echo minion you play triggers its Echo (was every 5th).',
          'Rune of the Summit: the Tier 7 Discover comes in 2 turns and repeats every 2 turns (was 3).',
          'Rune of Mountain Trade: a Ruby on your minions after every 5 cards played (was 6).',
          'Rune of the Returning Pack: a random Beast after 5 Beasts summoned in combat (was 6).',
          'Rune of the Bubble Crown: your spells gain +6/+6 after 9 spells (was 12), and every spell now counts, Rubies and Gifts included, not only Shop spells.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: rune reworks B',
    changes: [
      {
        category: 'Balance',
        text: 'Nineteen runes reworked: the summon, board and token runes. Several now hand over their minion every turn, a few scale as you play, and the rest got new numbers.',
        details: [
          'Rune of Full Measure: get a Baby Gastrid, and another at every Start of Turn. Baby Gastrids also grant Attack this game.',
          'Rune of Open Appetite: get an Appetite Agent, and another at every Start of Turn. They can target a minion of any type.',
          'Rune of Packcraft: when you summon a minion in combat, give it +2/+1 and improve this permanently. The rune badge shows the current grant.',
          'Rune of Reinvestment: when you summon a minion in combat, give minions in the Shop +3/+4 permanently (was +1/+1).',
          'Rune of Slaying: every 5 kills (was 6) gets you a minion of your most common type. The counter carries across fights.',
          'Rune of the Display Case: get a Market Tormentor, and another at every Start of Turn. They buff the left-most Shop slot, too.',
          'Rune of the Five Banners: now an End of Turn effect. Give a minion of each type +5/+4 (was Start of Combat +6/+6).',
          'Rune of the Hatchery: minions summoned in combat have +5/+5 and Taunt (was +3/+3).',
          'Rune of the Muckbroker: get a Muckslinger right away, then another every 2 turns.',
          'Rune of the Unbroken Vein: get a Veinbreaker, and another at every Start of Turn. They grant both effects.',
          'Rune of Beastial Swarm: a friendly Beast dying now grows your Beast Aura +2/+2 for good. Avenge (2) still improves it.',
          'Rune of Copies: now reads Start of Turn.',
          'Rune of Finality: when your last minion dies, summon 3 Imps with Ward (was 7).',
          'Rune of Living Treasure: your Gemheart Golems gain Rebirth.',
          'Rune of the Banquet Hall: the first minion you buy each turn gives its stats to 2 random friendly minions.',
          'Rune of the Deep: get a random Tier 7 minion right away, and another at every Start of Turn.',
          'Rune of the Food Chain: the first minion you summon in combat gains the stats of your left-most Demon, read at that moment.',
          'Rune of the Gem Golem: when a friendly Kobold dies, summon a Gemheart Golem carrying its Rubies. Rubies are no longer required.',
          'Rune of Lassoing: get a Rope Wrangler. Whenever Lasso is cast, give your minions +2/+2.',
          'New art for Rune of Full Measure and Rune of the Gem Golem.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance 9/23: rune reworks A',
    changes: [
      {
        category: 'Balance',
        text: 'Twenty-one spell, Shout, Dragon and economy runes reworked. Shout-counting runes now count Shouts you trigger in combat too, with one counter that carries through both halves of the turn.',
        details: [
          'Rune of the Chorus: when you trigger 3 Shouts (was 4), get a random spell. Combat Shouts count, and a trip mid-fight sends the spell to your hand.',
          'Rune of Hoardcalling: when you trigger 3 Shouts, get a Hoardflame or a Dragonflame. Same shared counter, combat included.',
          'Rune of the Drake Skull: whenever you trigger a Shout, your left and right-most Dragon get +6/+6 (was every minion at the ends of the board, +5/+5).',
          'Rune of Ancestral Roar: End of Turn, your Dragons get +6/+6 for every Shout you triggered this turn, as one lump. The badge shows the count and the lump.',
          'Rune of the Runic Hoard: when you cast a spell (any spell, Rubies included), 3 random Dragons get +2/+3.',
          'Rune of the Glider: a Dragon gets +6/+5 per card played (was +4/+4).',
          'Rune of Draconic Curiosity: pays a random spell when you buy a Dragon (was on a Dragon Discover pick).',
          'Rune of the Dragon\'s Pantry: every 5 Dragons played, get a random Dragon and a Shop spell.',
          'Rune of Distillation: a spell cast on a Shop minion also casts on your left-most and right-most minion.',
          'Rune of Lorekeeping: any spell cast on a minion (Shop spells, Rubies, Clues) gives it +3/+3 more.',
          'Rune of Enchantment: when you cast a Shop Spell in combat, your minions get +6/+8. The shop half is gone.',
          'Rune of the Spellmarket: every 4 Shop Spells cast, it casts a Staff of Guel for you.',
          'Rune of Quick Study: get a Quick Study and a Gold Font now, and again next turn.',
          'Rune of Rare Goods: get a Traveling Salesman now, and one every 2 turns.',
          'Rune of Overtime: every 12 Gold spent (was 15), get a Dwarven Ale.',
          'Rune of Gemspam: every 15 Gold spent, improve your Rubies +1/+2 and get a Ruby.',
          'Rune of the Gem Dividend: the first Ruby you cast each turn pays 3 Gold right away.',
          'Rune of Investment: every 4 minions sold, get 2 Rubies and improve your Rubies +1/+1.',
          'Rune of the Empty Plate: every 2 minions Consumed (was 3), get a random Shop spell.',
          'Rune of the Collector: every 3rd minion you buy in a turn hands you a copy of one of those three.',
          'Rune of the Golden Splinter now says once per game.',
          'Rune of the Spellstone: a Ruby now also fires your per-spell runes (Flagship, Kindling, Scales, Summoning, Might).',
          'Rune of Thrift now discounts Great Pot, Perfect Vision, Ruby Excavation, Ruby Transfer and Cupcakes too.',
          'Rune of Combat Prowess now replays Rune of Held Strength at End of Turn.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'More mechanic medallions',
    changes: [
      { category: 'Systems', text: 'New medallions: an Epic badge on units that multiply how often something happens (Drakko, Sylus, Chronos, Yazzus and other trigger multipliers), a Sell badge on "when you sell this" units, and an Equip badge on Equipment minions. Overflow now shows the Watcher eye.' },
      { category: 'Systems', text: 'Flurry no longer shows a medallion (its attack animation already marks it), and the two-sword icon now marks Execute instead. Start of Turn effects share the Start of Combat lightning medallion.' },
      { category: 'Systems', text: 'The Flurry aura on your board reads a bit stronger and holds a steady opacity instead of fading in and out.' },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Announcer timing',
    changes: [
      {
        category: 'Systems',
        text: 'Announcer: the Runeforge lines now play, and the combat and return to shop lines wait a moment longer.',
        details: [
          'The Runeforge and Epic Runeforge lines were never heard when the forge opened at the start of a turn. They play now.',
          'The entering combat lines wait about a second longer after the fight starts.',
          'The return to shop lines wait about a second after you come back from a fight.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Sell keyword',
    changes: [
      {
        category: 'Balance',
        text: 'Sell is now a keyword. Cards that did something when sold now read Sell: and the word shows its rule on hover.',
        details: [
          'Sell: Triggers when this minion is sold.',
          'Rewritten to the keyword form: Salvatore McKlusky, River Drake, Beggy, Cheap Date, Traveling Salesman, Flame Reveler, Tide Reveler and Grove Reveler. Hoard Whelp already read this way. What they do is unchanged.',
          'Cards that react to selling a different minion, spells that sell a minion, and sell-value lines keep their wording. The Sell pill only shows on a minion that triggers when it is sold itself.',
          'The Compendium glossary lists Sell under Triggers.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Fixes',
    changes: [
      {
        category: 'Systems',
        text: 'Minions and heroes no longer pass behind the hero portrait and hero power when they attack.',
        details: [
          'During a fight, every minion on either board now draws in front of the hero portrait, the hero power, the equipment slot and the rune nodes in the bottom-left corner.',
          'Hovering the hero power, the equipment slot or a rune node still opens its tooltip over the board.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Patch Notes tabs',
    changes: [
      {
        category: 'Systems',
        text: 'Patch Notes now has a Game tab and a Systems tab.',
        details: [
          'Game carries card, hero, rune, Equipment, economy and rules changes. Systems carries screens, effects, information and dev updates.',
          'Each tab lists only its own changes, and remembers which tab you left open.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Announcer',
    changes: [
      {
        category: 'Systems',
        text: 'An announcer now calls the big moments of a lobby game: the first shop, your first Equipment, a Triple, tier 6, the Runeforge, tight fights, streaks, the final four, the final two and how it ended.',
        details: [
          'Each line plays at most once per game, and never two in a row. A quiet gap of about 12 seconds sits between lines, so buying an Equipment and making a Triple on the same turn gets one call, not two.',
          'When several things happen at once the bigger moment speaks. A line about the shop is dropped once combat starts, and a line about the fight is dropped once you are back in the shop.',
          'At most eight lines per game, plus the line for how your game ended. Nothing plays in the first seconds of a fight, over the opening music, in the tutorial, in Practice setup or in a replay. Skipping a fight silences it at once.',
          'Save and Continue never repeats a line you already heard.',
          'Settings has a new Audio button. It opens three channels, Game sounds, Music and Announcer, each with its own volume slider and mute.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Music',
    changes: [
      {
        category: 'Systems',
        text: 'Background music plays during lobby games. It starts a few seconds into turn 1 and keeps going through every round.',
        details: [
          'The music starts 3 seconds into turn 1 and never stops for combat, the end of a turn or the results screen. It only plays inside a lobby or Practice game, and stops the moment you leave.',
          'Two tracks take turns, with a short pause and a soft fade between them.',
          'Settings has a Music mute and separate volume sliders for the game sounds and the music.',
          'The round won and round lost chimes at the end of a fight are gone.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Plain sentences',
    changes: [
      {
        category: 'Systems',
        text: 'Card and rune texts read as short plain sentences. No dashes.',
        details: [
          'Every card, hero, Equipment and tutorial line that used a dash to join two thoughts now uses a full stop or a comma. Numbers and effects are unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Runeforge',
    changes: [
      {
        category: 'Balance',
        text: 'Runeforge: a rune that names a tribe now "fits your board" only when you are really playing that tribe. Two of the tribe on the board at a Basic forge, three at an Epic forge.',
        details: [
          'Only the minions on your board count, not your hand.',
          'A minion that counts as every tribe counts as one of each. A minion with two tribes counts for both.',
          'The forge still guarantees one rune that fits your board when one exists, and still discounts runes that do not fit, to make changing direction cheaper. Both now use this stricter read of your board.',
          'Runes that name a mechanic (Rally, Echo, Shout and the rest) are unchanged: one card with the mechanic is enough.',
        ],
      },
      {
        category: 'Balance',
        text: "Rune of the Ornate Clock now pays its 2 Gold. It moved your Epic forge as printed but the Gold never arrived.",
        details: ['The 2 Gold lands the moment you buy the rune. The Epic forge still opens next turn instead of turn 9.'],
      },
      {
        category: 'Balance',
        text: 'Guardian plus Rune of the Epic Forge now opens two Epic forges on turn 8, one after the other. The rune used to slide its forge to the turn after you bought it.',
        details: [
          'The second forge opens as soon as you buy from or leave the first, before anything else that turn.',
          'The two forges show different runes. The usual turn-9 Epic forge is unchanged.',
          'A run saved between the two forges picks up with the second one still to come.',
        ],
      },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Balance Report: real player counts',
    changes: [
      { category: 'Systems', text: 'The Balance Report now counts players by account, not by display name. A player who changes their name is still one player, and two players who share a name are two.', details: [
        'Every player count uses the new key: the summary above the tables, the player columns on both sides of a comparison, the evidence labels, and the toggle that leaves out the most prolific player.',
        'The summary says "players". If the report ever has to fall back to display names it says so beside the count.',
        'The export file still carries a per-file player number for each run. It never carries a name or the account key.',
      ] },
    ],
  },
  {
    date: '2026-09-23',
    label: 'Hall of Champions',
    changes: [
      {
        category: 'Systems',
        text: 'Hall of Champions: a warband\'s own game now counts the same fights as its record, so the two lines agree.',
        details: [
          'The Own game line used to count the odd-seat fights against a leftover board, which the record above it never did. Both lines now read the same fight ledger.',
          'A game played before the ledger existed still shows its own tally, and its label says so.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Lobby strength as a percentage',
    changes: [
      {
        category: 'Systems',
        text: 'Lobby strength now reads as a percentage, such as 47%, and it is the field before your game.',
        details: [
          'The Easy, Even, Hard and Brutal words are gone. The number is the average win rate of the seven runs you were seated with.',
          'It no longer counts the game you just played, so the Career match row and the Recent Games row show the same number.',
          'The top 4 bonus now starts above 50. An even or easier lobby pays nothing. A 1st at 75 pays 8, a 1st at 100 pays 15, a 4th at 100 pays 7.',
          'The rank screen prints one number, such as +43 MMR, with the bonus already included.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Runeforge re-roll',
    changes: [
      {
        category: 'Systems',
        text: 'Runeforge: the rune offers no longer shift down when the free re-roll is used.',
        details: [
          'The re-roll button used to vanish once spent, and the whole forge panel re-centred around the gap. The row of runes now stays exactly where it was.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Hall of Champions + lobby strength',
    changes: [
      {
        category: 'Balance',
        text: 'A top 4 finish in a hard lobby now pays a bonus of up to 15 rating on top of the usual award.',
        details: [
          'Every lobby now has a strength score from 0 to 100: the average win rate of the seven runs you were seated with, from their record across every game they have played. An unknown run counts as 50. A bot counts as 25.',
          'The bonus scales with your placement and with the lobby strength. A 1st place earns the full scale, a 2nd earns 80 percent of it, a 3rd 62 percent and a 4th 47 percent. The strength part is 0 at 30 or below and full at 100.',
          'Some examples at the time: a 1st at strength 100 earns 15, a 1st at 75 earns 10, a 4th at 100 earns 7, a 1st at 50 earns 4 and a 4th at 50 earns 2 (the floor moved to 50 later the same day, see above). Finishing 5th to 8th never scales, and a loss never gets bigger.',
          'The bonus follows the normal promotion rules. A 1st at 90 of 100 still stops at 100. A top 4 at a division gate still promotes to 10 of 100.',
          'The rank screen printed the two parts apart at first, for example +40 RP +12 lobby (now one number, see above).',
        ],
      },
      {
        category: 'Systems',
        text: 'The Hall of Champions now ranks warbands by their record against everyone, not by lobby wins.',
        details: [
          'Every fight at your table is recorded, including the rounds played out after you are knocked out. A warband enters the Hall after 10 fights.',
          'The top 10 are ordered by win rate with a confidence adjustment, so a 30 and 2 warband ranks above a 3 and 0 one. Each row shows its full record, its win rate, how many lobbies it fought in, its own game, its last fight and the rank its player held.',
          "Your Career match results and the Recent Games rows now show each lobby's strength as a percentage, such as 47%. Higher means your seven opponents have won more of their recorded fights. It never shows before or during a game.",
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Balance Report: honest numbers',
    changes: [
      { category: 'Systems', text: 'The Balance Report now says what each number is. Buyers used to be compared with every other run, which made surviving long enough to see a card look like the card being strong. The tables keep that raw read under its real name and add two fairer ones beside it.', details: [
        'Every comparison is labelled: raw buyer association, exposed diagnostic (against runs that saw the card and passed) and adjusted association (buy against pass inside the first affordable shop offer, among runs at the same round and shop tier). None of them claims a card is overpowered.',
        'An evidence label on every row: insufficient, candidate for review or supported association. It needs enough runs on both sides and enough different players. Rows without enough go to the bottom, never ranked as the worst card.',
        'A summary above every table: how many runs and players, the dates, the content revision, how much of the data was fetched, and what the numbers can and cannot say.',
        'New filters: the balance epoch (one content revision at a time, with an explicit choice to include older ones), a date window, and a toggle that leaves out the most prolific player to see whether a conclusion rests on one person.',
        "Minions and Spells have four views: Demand, Performance, Role and timing, Evidence. Heroes compare against runs that were offered the hero and chose another. Shop Tiers add a decision table: took against declined among runs that could afford the tier-up.",
        'The export file carries a schema version, the exact fetch coverage and every exclusion, so an outside reader can tell what fed each table. Runs in the file carry a per-file player number instead of a display name.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Balance Report round 2',
    changes: [
      { category: 'Systems', text: 'The Balance Report now reads Heroes, Runes and Shop Tiers the way it reads Minions: sample size, average place, 1st and top-4 rates, and a placement delta with its 95% range. The Gold Economy table is rebuilt around what a player has, spends and leaves each round.', details: [
        'Heroes: each hero against every other run, with the offer and pick rates it had before.',
        'Runes: each rune against the runs that were offered it and skipped it, so surviving to the forge does not make every rune look good. The Basic and Epic forge chips filter the table.',
        'Shop Tiers: the leveling curve stays, and a table under it says whether reaching each tier by its usual wave goes with a better finish.',
        'Gold Economy: one row per round with the Gold a player starts on, spends (split by minions, spells, tier-ups and rolls), and leaves unspent, for all runs or by placement bucket. A chart view draws the spend curve, winners against everyone.',
        'Card Demand is gone. The Minions table already answers it.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Card readability & gilded polish',
    changes: [
      { category: 'Systems', text: 'The keyword panel beside a card now leads with the keyword shown on the card’s medallion and marks that entry with the medallion icon, so the gem and its definition line up.' },
      { category: 'Systems', text: 'Taunt and Ward no longer repeat in the medallion (the shield frame and the divine shield dome already show them), and a minion with no keyword mechanic shows no medallion at all instead of an empty gem.' },
      { category: 'Systems', text: 'Gilded (tripled) minions now wear an authored gold corner badge, and their medallion shows its natural gold.' },
      { category: 'Systems', text: 'Dragon cards’ keyword words get a soft pastel glow so they stand out against the white Dragon text colour.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Repeat per tick',
    changes: [
      { category: 'Balance', text: 'Mother Moss now lands its buffs one at a time. It gives a random Spirit +3/+4, then repeats that once for every Spirit you played this turn, each repeat on its own beat with a fresh pick.', details: [
        'The total is unchanged: the base plus one repeat per Spirit played, each +3/+4 (gilded +6/+8).',
        'Every repeat is its own buff. A Spirit picked twice is buffed twice, and you see both land.',
        'The card shows how many times it will land right now, for example (×3).',
      ] },
      { category: 'Balance', text: 'Kringle now reads: give your left and right-most Dwarves +1/+2. Repeat for every card you played this turn. That is the base buff plus one repeat per card, so it pays one more time than before.', details: [
        'Before: +1/+2 for each card played, so 3 cards paid +3/+6 per end. Now: +1/+2 once, then once per card, so 3 cards pay +4/+8 per end. A turn with nothing played still pays the base once.',
        'Gilded Kringle pays +2/+4 per tick. The number of ticks never doubles.',
        'Dwarves that react when a Dwarf gains Attack (Kneel, Tankerchief) react once per tick.',
        'The card shows how many times it will land right now, for example (×4).',
      ] },
      { category: 'Balance', text: 'Rocket Power now lands its shop buff as separate repeats: +3/+3 once, then once more for every Shop spell you cast this turn. The total is unchanged.', details: [
        'The offer breakdown counts each repeat, for example Rocket Power ×3, and a minion you buy keeps that count.',
        'The card shows how many times it will land right now, for example (×3), instead of the summed total.',
      ] },
      { category: 'Systems', text: 'A buff that repeats now plays one beat per repeat at End of Turn, with the stats rolling up on each one. End of Turn takes a little longer when a card repeats many times.', details: [
        'Mother Moss and Kringle: one beat and one ribbon per repeat, in order, on both the animated and the classic End of Turn.',
        'Squirl Scout and Dragonflame draw one ribbon per repeat, spaced apart, instead of one burst.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Milestone damage bursts',
    changes: [
      {
        category: 'Systems',
        text: "A big enough melee hit now bursts in its attack-milestone colour instead of the usual gold.",
        details: [
          'The burst behind the damage number turns pink, then purple, then blue as the attacker crosses the higher attack milestones.',
          'Only real card-versus-card hits recolour; spell and area damage keep the gold burst.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Career MMR trend',
    changes: [
      { category: 'Systems', text: 'Performance Trends on the Career page now show your MMR over time, and an All time tab joins 7, 30 and 90 days.', details: [
        'The MMR chart plots your rating after each rated run, exactly as it was, with the latest one as its headline. Practice and unrated runs are left out.',
        'All time covers every run on your account. The 7, 30 and 90 day tabs work as before.',
        'The trend panel keeps all four charts in view on a 1080p screen. The plots shrink to fit the column instead of hiding the last chart below its edge.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Balance Report',
    changes: [
      { category: 'Systems', text: 'The Balance Report now reads only the active set and never a Scene Builder run. Export all downloads the whole dataset as one file.', details: [
        'The header names the set it is reading and how many runs it found.',
        "Minions and Spells show each card's buyers, buy rate, average place, top 4 rate and a placement delta against the field, with a hot and cold colour and a chart view.",
        'Tier and tribe chips above the table summarise each group and filter the table when clicked.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Spiritbinder cascade',
    changes: [
      { category: 'Systems', text: 'An Amplified or repeated Spiritbinder now throws one beam per trigger, each on its own beat.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Thymepiece',
    changes: [
      { category: 'Balance', text: 'An Amplified Thymepiece now runs for 16 seconds instead of 8. The discount stays at 1 Gold (2 when gilded). The rule on the slot shows the doubled window while the charge is armed.' },
      { category: 'Systems', text: 'The Thymepiece countdown now sits above the Equipment slot and no longer shifts anything around it.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Amplified glow and Comet',
    changes: [
      { category: 'Systems', text: 'An Amplified Equipment now glows on its slot while it has a charge to spend. The glow stops when you use it or switch to an Equipment that is not Amplified.' },
      { category: 'Systems', text: 'Comet plays its own effect when you use it.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Crest digits',
    changes: [
      { category: 'Balance', text: 'The rank crest now shows your division as a plain digit: 1, 2 or 3. The rank name still reads Bronze II.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Hall of Champions',
    changes: [
      { category: 'Systems', text: 'The Hall of Champions is now a showcase of the runs that have won the most games.', details: [
        'Every entry is a lobby winner. Its record is the win that put it there, plus every player it has knocked out since, when its warband was served into other lobbies. Getting knocked out while that player still stood counts as a loss.',
        'Each entry shows its record, the date of its last win, and the rank its player held when they won it. A run nobody has faced yet reads 1 and 0.',
        'Sorted by most wins. Most recent is still there as a second sort.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'The lasso',
    changes: [
      { category: 'Systems', text: "Stealing a minion from the Shop now throws a lasso: the beam snaps out from the spell, from Rope Wrangler, or from the equipment slot, and the card comes to hand when it lands. Several steals cascade one after another." },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Spiritbinder beam',
    changes: [
      { category: 'Systems', text: "Spiritbinder now throws a beam at the board Spirit it buffs. The Spirit in your hand still flashes as before." },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Division numbers',
    changes: [
      { category: 'Balance', text: 'Division numbers now count up as you rank up. A medal runs I, II, III instead of III, II, I.', details: [
        'You start a medal at I and promote to II, then III, then the next medal at I. Bronze I is the floor, Ascendant III is the top.',
        'This is a name change only. Nobody moved, your points did not change, and every promotion and demotion rule works exactly as before.',
      ] },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Equipment effects',
    changes: [
      { category: 'Systems', text: 'Stellar Lens and Revelmaker now play their own effect when you use them.' },
      { category: 'Systems', text: 'The Equipment tooltip no longer stacks keyword definitions under the rule. Hover any card that carries the keyword to read it.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Live numbers in combat',
    changes: [
      {
        category: 'Systems',
        text: 'Card numbers now move during a fight. Spell power and improving spells update while combat plays, instead of jumping once the shop reopens.',
        details: [
          'A spell in your hand or on your board shows what it would cast for right now, at every moment of the fight.',
          'Front to Back and the other improving spells tick up as they are cast in combat, not at the end.',
          'Rune of Adventuring is counted in the number you see. A Rally that fires twice pumps a spell twice, and the spell prints the doubled total.',
          'The hero trackers that read combat totals were stuck for the same reason and now tick too: Attunement, Hoard and Blade Mastery.',
          'Skipping a fight, or scrubbing back through one, lands on the same numbers as watching it through.',
          'Nothing about the fight itself changed. Only the numbers you were shown were behind.',
        ],
      },
      {
        category: 'Balance',
        text: "A card you are given for selling a minion can now complete a Gild. Voicekeeper's copy combines into the Gilded version if it is your third, and pays its Triple Reward.",
        details: [
          'This covers every card a sale hands you, not just Voicekeeper: the sell runes pay into the same check.',
          'A sale that gives you nothing leaves your loose copies alone.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Kindness countdown',
    changes: [
      { category: 'Systems', text: "Kindness's hero power now says when the next Gift arrives. It counts down the turns and reads This turn on the turn it fires." },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Draws count in your record',
    changes: [
      { category: 'Systems', text: 'A fight where both boards wipe is a draw, and it is still a round. Your Career row and the in-run plaque now show it as a third number, so a 14 round run reads 8-3-3 instead of 8-3.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Warden voice line',
    changes: [
      { category: 'Systems', text: 'The Warden no longer speaks a line when you pick him in hero select.' },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Crest of the Climb scales',
    changes: [
      {
        category: 'Balance',
        text: 'Crest of the Climb now gets your spell power. Its +4 Attack or +4 Health grows with the Shop spell buffs you hold, and the card and the Choose One window both print the number it will give.',
        details: [
          'With +1 Health spell power the Health option gives +5 Health and the Attack option gives +4/+1, because spell power adds both of its stats to any stat spell, the same way it does for Growth or the Ales.',
          'The card in the Shop, in your hand and on hover, and both options in the Choose One window, print the live number in green once you have any spell power. With none, the printed +4 stands.',
          "Tower Shield (Defender's Shout) is unchanged and stays at +2/+1.",
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Avenge counter on summoned minions',
    changes: [
      {
        category: 'Systems',
        text: 'A minion summoned during combat now shows its Avenge counter starting at 0. It used to show the deaths that happened before it arrived, which the Avenge itself never counted.',
        details: [
          "The rule is unchanged: a summoned Avenge minion only counts friendly deaths from the moment it lands. A Dunkey that Bullseye's Echo summons after two deaths still needs four more before it summons its Armadiyo.",
          'Only the number printed on the card in combat was wrong. It read 2/4 on arrival in that case; it now reads 0/4 and ticks up from there.',
          'Minions that start the fight on your board, and minions returning with Rise, count exactly as before.',
        ],
      },
      {
        category: 'Balance',
        text: "A minion Soren's Reclaim brings back now counts its Avenge from the moment it returns. It used to count its own start-of-combat destruction as its first death.",
        details: [
          'A reclaimed Avenge (4) minion now needs four friendly deaths after it returns. Before this it paid one death early.',
          'This follows the same rule as every other body that enters mid-combat: deaths before it arrived are not its progress.',
          'The counter printed on the card already showed 0/4 on return. The rule now matches the card.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Final team after the last fight',
    changes: [
      {
        category: 'Systems',
        text: 'The final team shown on your Career, Recent Games and the Hall of Champions is now the board as it stood after the last combat, with the gains that carry over, instead of the board from before it.',
        details: [
          'Gains that carry between fights, such as Engraved growth and Ruby carry-backs, now show on the final team when the last combat earned them.',
          'Start of Combat buffs, shields and summons that only last for one fight no longer show. The final team is exactly what your next Shop would have opened with.',
        ],
      },
    ],
  },
  {
    date: '2026-09-22',
    label: 'Pummel carries over',
    changes: [
      {
        category: 'Balance',
        text: 'Pummel damage now carries over between combats again. The count keeps building from shop to combat to shop, pays out at each multiple of X, and pays at most once per combat.',
        details: [
          'Pummel (X): Triggers each time this minion has dealt another X damage. The damage count carries over between combats.',
          'The counter on the card shows progress toward the next payout. Han Gover at 47 damage reads 7/40 in the shop and in combat, and it no longer holds at 40/40 after a payout.',
          "One huge hit that passes several multiples of X still pays once. The extra multiples are spent, not saved, so a 120 damage hit pays once and Han Gover's next Ale comes at 160.",
          'A second crossing in the same combat pays nothing that fight. The count still moves, and the next multiple pays next combat.',
          "Goldvein's count carries over now too. It used to reset each combat.",
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Displaced minions keep Shop buffs',
    changes: [
      {
        category: 'Balance',
        text: 'A minion swapped into the Shop by Darah now keeps any Shop buff it gets there, such as Veinstorm Rubies, when it comes back to your board.',
        details: [
          'Before this, a buff landing on the swapped minion while it sat in the Shop was lost when you bought it back or swapped it home. Only a Golden Touch carried over.',
          'Every Shop buff now rides back under its own name: Veinstorm Rubies stay Rubies, so Ruby Transfer and cards that count Rubies see them.',
          'The swapped minion in the Shop now shows the buffed stats in green, and its inspect view lists the buffs it picked up there.',
          'The Displacement spell works the same way.',
          'Lasso, Whiplass-o, Deep Delve Writ, Ironclad Requisition and Buyout now return the swapped minion whole too, with all of its stats and buffs, instead of a fresh copy.',
          'A Shop spell aimed at the swapped minion now acts on its real stats. Perfect Vision sets it to 20/20 and Turnabout swaps its own Attack and Health.',
          'Ruby Transfer now takes every Ruby the swapped minion shows, its own and the ones it picked up in the Shop, so the number on the card is what the spell steals.',
        ],
      },
      {
        category: 'Balance',
        text: 'A Shop spell cast on a Shop minion that already has a buff, such as Shatter after Veinstorm, now pays both when you buy it.',
        details: [
          'Before this, the card showed both buffs but only the first one came with the purchase. The inspect view now names the spell next to the other buffs.',
          'A Shop minion Darah swaps onto your board keeps its buffs under their own names as well, so its Rubies count as Rubies.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Twilight repeats rune effects',
    changes: [
      {
        category: 'Balance',
        text: "Rune of Twilight now also repeats your runes' Start of Combat effects, such as Rune of the Underdog, not only your minions' effects.",
        details: [
          'Every rune whose text begins with Start of Combat fires one extra time per Rune of Twilight you hold, in the same order as the first pass, after your minions and runes have all fired once.',
          'Rune of the Underdog doubles again on the second pass. It picks the two lowest Attack minions again at that moment, so after the first doubling it can choose a different pair.',
          'Rune of the Crucible destroys the next three left-most minions on the second pass and they all return together when your last minion dies. On a board of six or fewer that second pass empties the board, so everything returns at once at Start of Combat and the return is spent.',
          'Rune of Sylus counts too. The Start of Combat ability it gives your Sylus doubles their Health again, so a Sylus ends up with four times its Health.',
          'Runes that grant a keyword once, such as Rebirth or Rise, pick a minion that does not have it yet.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Rank screen: plain RP line',
    changes: [
      { category: 'Systems', text: 'The rank screen shows the points you won or lost, the bar and your rank. The extra lines such as Bronze floor, capped at the gate and base RP are gone.' },
    ],
  },
  {
    date: '2026-09-21',
    label: 'No instant demotions',
    changes: [
      {
        category: 'Balance',
        text: 'Dropping to 0 points in any division now stops there and sets up a demotion game. You only move down after a 5th to 8th place finish in that game; a top-4 finish keeps your division and adds its points from 0.',
        details: [
          'Before this, only the lowest division of a medal stopped at 0. Inside a medal a big loss could drop you a division in one game. That no longer happens anywhere.',
          'A loss that lands on exactly 0 also sets up the demotion game. The rank screen says "Demotion game. Finish top 4 to stay in Gold II" and names your division.',
          "Losing the demotion game moves you down one division and lands you at 100 plus that game's points: 5th lands at 94, 6th at 84, 7th at 72, 8th at 60. From the lowest division of a medal that is the division I of the medal below.",
          'Winning it (top 4) keeps your division. The points of that finish count from 0, so a 3rd place leaves you at 16.',
          'Promotion games, the 10 point landing after a won promotion and the Bronze III floor are unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Career page fixes',
    changes: [
      {
        category: 'Systems',
        text: "Viewing another player's Career now shows their medal crest and bar instead of a bare rating number, and the match history rows leave room above the warband so the header text is never covered.",
        details: [
          "Another player's Seasonal Ranked card reads the same way yours does: crest, division bar, points and rank name, with the rating as a small caption.",
          'Each match history row keeps a clear gap between the hero name, result and PLAYED / LENGTH / GOLD SPENT line and the top of the warband cards, at every screen width.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Social menu',
    changes: [
      {
        category: 'Systems',
        text: 'The main menu is Play, Social, Patch Notes and Settings. Social opens your Career page, and its sidebar leads to the Leaderboard, Hall of Champions and Recent Games. The Career page shows your Losses next to your Top 4 rate. Patch notes now sort into Balance and Systems.',
        details: [
          'Career, Leaderboard, Hall of Champions and Recent Games left the title menu. Social opens your own Career page; the sidebar on any of those pages still jumps between all four.',
          'Patch Notes is a main plaque now. The Compendium link is gone from the title; press Tab to open it.',
          'Losses counts your 5th to 8th place finishes. Practice and tutorial games do not count.',
          'Balance covers card, spell, hero and rune changes plus every ranked-ladder change. Systems covers the rest.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Promotion landing',
    changes: [
      {
        category: 'Balance',
        text: 'Winning a promotion game now starts the next division at 10 points instead of 0, so a narrow loss right after promoting no longer drops you straight back down.',
        details: [
          "The 10 points are a cushion, not the game's award. A 1st or a 4th in the promotion game both land you at 10 / 100.",
          'A 5th place straight after promoting costs 6 and leaves you at 4, still in your new division.',
          'Bigger losses cross 0. They stop at 0 and set up a demotion game (see the "No instant demotions" note above).',
          'The rank screen shows the new bar ticking from 0 to 10 after the crest changes.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Pummel keyword',
    changes: [
      {
        category: 'Balance',
        text: "Pummel (X) is the new keyword for damage-threshold triggers. Han Gover reads Pummel (40): Get a Dwarven Ale. (Once per combat) and now pays once per combat; Goldvein reads Pummel (6): Gain 3 Gold next turn. (Once per combat).",
        details: [
          'Pummel (X): Triggers once this minion has dealt X damage in a combat. Every landed hit the minion deals counts, overkill included. The meter starts every combat at 0 and resets after it.',
          'Han Gover used to keep a lifetime damage tally with a cap of 2 Ales per hit. Now the first 40 damage he deals in a fight pays one Dwarven Ale (2 when Gilded), and that is all for that fight. His counter starts each combat at 0/40 and holds at 40/40 once he has paid out.',
          "Goldvein's rules are unchanged; only the wording moved to the keyword.",
        ],
      },
      { category: 'Systems', text: 'A Pummel now flashes and pulses on the card the moment it triggers, even when the triggering hit ends the fight. The Pummel pill in the card hover explains the keyword.' },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Plain-language text pass',
    changes: [
      {
        category: 'Systems',
        text: 'Glossary: the Orbit and Dawn / Dusk entries are gone. They are not in the game. Watcher, Permanent and Aura are reworded.',
        details: [
          'Watcher: A card that triggers off other minions.',
          'Permanent: Imbues/Buffs carry through the run permanently.',
          'Aura: A run wide bonus for every minion that it suits. Carries through shop and combat phases.',
          'Orbit and Dawn / Dusk no longer appear as keyword boxes on cards or as Compendium rows.',
          'Tooltips, the post-combat summary, quest lines, rank messages and these patch notes now read in the same plain style: short sentences, no dashes joining clauses.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Void Panther growl',
    changes: [
      {
        category: 'Systems',
        text: 'Void Panther now gives a growl when you play it from hand.',
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Ladder row portraits',
    changes: [
      {
        category: 'Systems',
        text: 'Recent Games and the Hall of Champions: bigger hero portraits in the portrait ring, larger rune pills, and the warband sits clear of its caption.',
        details: [
          "Each row's hero portrait now sits in the same gold portrait ring the Career page and hero select use, about a third larger than before.",
          'The rune pills on Recent Games grew, with a bigger emblem and larger name text. They still wrap when a run took many runes.',
          'The seven warband cards moved down so their frames no longer run into the FINAL TEAM / WINNING WARBAND caption, on every screen size.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Title screen: your portrait, name and rank',
    changes: [
      {
        category: 'Systems',
        text: "The title screen shows your portrait large in the top-right with your name and rank; Sign in / Sign out moved into Settings.",
        details: [
          "Your avatar now sits in the game's gold portrait ring, top-right of the main menu. Click it to change your avatar, or click your name on the ring's edge to rename yourself. Your current rank (say Bronze III) shows in a badge under your name once you have one.",
          "The old \"Sign in\" / \"Account\" button in that corner is gone. Sign in (and Sign out, once you're signed in) now live at the bottom of Settings; signing in still only takes an email and a one-time code.",
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Menu sidebar',
    changes: [
      {
        category: 'Systems',
        text: "Career, Leaderboard, Hall of Champions, Recent Games and the Mode screen now carry a left sidebar with Back and the main menu, so you can jump between them without returning to the title; the Career page's side columns grew to fill wide screens; the Mode screen sits on the same navy backdrop.",
        details: [
          'The sidebar holds Back at the top and, centred below it, Play, Career, Leaderboard, Hall of Champions, Recent Games and Settings. The screen you are on is the blue plaque.',
          "Back keeps doing what it did on each screen: a player's Career opened from the Leaderboard still returns to the Leaderboard; the Mode screen's Back returns to the title menu.",
          "On the Career page the centre column now stops growing once the seven cards are at full size, and any extra width goes to the stats and Seasonal Ranked columns instead of sitting empty beside the cards.",
          'The Mode screen (Play / Learn / Practice) uses the same navy backdrop as the ladder pages.',
          'Settings opened from one of these screens now offers Main menu instead of a Save & Quit no run could honour; on a laptop-width window the Career page stacks its columns so the seven cards stay readable.',
        ],
      },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Career match history',
    changes: [
      { category: 'Systems', text: 'Career match history: hero portraits now wear the portrait ring, and the fight record reads as a bare N–M.' },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Leaderboard crests',
    changes: [
      { category: 'Balance', text: 'Leaderboard: rank crests are now the size of the placement medallions, with a readable division plate.' },
    ],
  },
  {
    date: '2026-09-21',
    label: 'Rank screen: the demotion effect',
    changes: [
      {
        category: 'Balance',
        text: "Losing a division or a medal now plays its own effect (and sound) on the rank screen.",
        details: [
          "Dropping a division (say Gold II to Gold III) and dropping a medal after a lost demotion game both play it: a shock off your crest, the old crest falls away in a shower of shards, and the new one settles in. It mirrors the promotion burst.",
          "Skipping the animation (click the rank display or Skip) still settles instantly and silently.",
        ],
      },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Medal ranks: season 3 and the post-game rank screen',
    changes: [
      {
        category: 'Balance',
        text: "The ladder is now a medal and a division instead of a number: Bronze, Silver, Gold, Platinum, Diamond and Ascendant, three divisions each (III up to I), 100 points per division. Everyone starts season 3 at Bronze III. Your rank is settled by the server after every ranked lobby, and the end of every ranked game plays it out: VICTORY (or your placement), your crest, and the division bar moving from where you were to where you are.",
        details: [
          'Points by finish: 1st +40, 2nd +28, 3rd +16, 4th +6, 5th -6, 6th -16, 7th -28, 8th -40. Only ranked lobbies count; Practice and the tutorial never move your rank.',
          "Reaching 100 points unlocks a PROMOTION GAME rather than promoting on the spot (anything past 100 is discarded). Moving up a division (say Gold III to Gold II) takes a top-4 finish in that game; moving up a medal (Gold I to Platinum III) takes 1st place. A won promotion starts the next division at 0, not at the game's points.",
          'A lost promotion game (5th–8th) just costs its normal points from 100; get back to 100 and the gate reopens. At a medal gate, a 2nd–4th finish neither promotes nor gains. You stay at 100, still promotion-ready.',
          'Dropping below 0 inside a medal demotes one division and keeps the remainder (Gold II 10 after an 8th place lands on Gold III 70). Bronze III can never fall below 0. Ascendant I has no cap, so points keep going up.',
          "Dropping OUT of a medal is gated too: a loss at a medal's lowest division (Gold III) stops at 0 and arms a DEMOTION GAME for your next ranked lobby. A top-4 finish keeps you in the medal and your points apply from 0. A 5th–8th drops you to the previous medal's division I with 100 minus that game's loss (an 8th lands on Silver I 60). Arriving at 0 by winning a medal promotion does not arm it; only a loss there does.",
          'The post-game screen shows the actual points applied (a capped award at the gate says so), the outcome line when there is one ("Promotion game ready" or "Demotion game"), and CONTINUE, which is always usable and fades you back to the menu. Click the rank display or Skip to settle the animation instantly.',
          "If the rank update hasn't come back yet the screen says \"Updating rank…\". A result that can't reach the server is kept and retried, never lost, and shows \"Rank update pending\" with a Retry. Practice games show your placement and \"Unrated\".",
          "Your crest, division and bar now appear on your Career page's Seasonal Ranked card and on the Leaderboard, which orders players by division first, then points.",
          "Your career-best rank never goes down. Leaderboards sort by division first, then points.",
          'Previous-season ratings are archived, not deleted; the new season starts everyone fresh.',
        ],
      },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Kobe nerf',
    changes: [
      { category: 'Balance', text: 'Kobe now plays one permanent Ruby (gilded: two) on itself and adjacent Kobolds when it takes damage, down from three (gilded six).' },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Ladder pages backdrop',
    changes: [
      { category: 'Systems', text: 'Career, Leaderboard, Hall of Champions and Recent Games now sit on the deep navy backdrop the loading screen uses (the same one as the new rank screen) instead of the title art.' },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Leaderboard rows',
    changes: [
      { category: 'Systems', text: "The Leaderboard's rows are now big and clean: a large rank medallion, the hero portrait, the player's handle with their favourite hero, the rating as a big gold MMR number, games played, and a CAREER PAGE button that opens that player's Career (WATCH still plays their latest run). The strip of card tiles showing each player's latest board is gone. That lives on their Career page." },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Career: match wins by placement + Heroes portrait grid',
    changes: [
      {
        category: 'Systems',
        text: "On the Career page a match is now won or lost by placement: top 4 is a win, 5th to 8th a loss. Each Match History banner shows WIN or LOSS under the hero (the fight record is a small caption), the Win Rate trend is your share of top-4 finishes, and the Heroes tab is a grid of every hero you've played as a portrait with its games played. Hover or tab onto one for its W–L record, win rate, average placement, 1st-place wins, best placement and last played.",
      },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Every round counts',
    changes: [
      { category: 'Systems', text: "Your W–L record now counts every round of a run. The first two rounds used to be skipped as \"calibration\" (a leftover of the old course), so a 15-round game read 9–4; the HUD, end screen, Career, Recent Games and the Hall all count all rounds now." },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Leaderboard, Hall of Champions + Recent Games redesign',
    changes: [
      {
        category: 'Systems',
        text: "The Leaderboard, the Hall of Champions and Recent Games have been rebuilt in the Career page's style: gold-framed banners, podium medallions, circular hero portraits, and every board shown as real card tiles you can hover to inspect.",
        details: [
          "Leaderboard: a proper ranked table with gold, silver and bronze medallions for the top 3, your own row highlighted and scrolled into view, each player's rating, games played and their latest recorded board as card tiles (with how that game ended), plus a Watch button for their latest run.",
          "Hall of Champions: each victory is one banner with the champion's hero portrait and handle, their fight record and round-by-round pips, the winning warband as card tiles, the runes and quests they finished with, and the board's round-17 record.",
          "Recent Games: each recording is a banner with the player's hero and handle, the final team as card tiles, the runes they took (emblem + name), the outcome block (VICTORY or placement, date and time, W–L record, run length and rounds), and one Watch Replay button. A recording that doesn't start at round 1 is labelled as a partial recording.",
          'Hovering any board tile on these pages now opens the full card reveal (it used to open behind the page).',
        ],
      },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Career page rebuild + replay viewer',
    changes: [
      {
        category: 'Systems',
        text: "The Career page is rebuilt as three columns: your most-played hero with 1st Place Wins / Top 4 Finish / Avg Placement / Favorite Tribe, a Match History of your last 25 server runs as tall banners (hero + record, the final team as full card tiles, the runes you picked, VICTORY or your placement, date, run length, Gold spent, and Watch Replay), and Seasonal Ranked showing your MMR as a single number above your Avg Placement / Win Rate / APM trends over 7, 30 or 90 days. A new Heroes tab lists every hero you've played with runs, 1st-place wins, fight record, average and best placement, and last played.",
        details: [
          "Match History reads only your account's server runs, the last 25, newest first. Only that column scrolls. The hero panel and the Ranked card stay put.",
          "Each banner shows the final team as 7 full-size card tiles (gilded frames and stat badges included) and the run's rune picks with their art; hover a rune for its text.",
          'The rating delta and divisions are gone from Seasonal Ranked. It is your current MMR, nothing else.',
          "The Heroes tab folds every run you've played: runs, 1st-place wins, total fight W–L with win rate, average and best placement, last played. Most-played first. Your tab choice is remembered.",
          "The replay viewer's round rail lost its Power column (the stat wasn't reliable). The rail can now be dragged from any point of its surface; a plain click on a Recruit / Combat cell still seeks.",
          'Hovering a card while a replay plays now opens the same related-card and keyword previews you get live. A recorded drag no longer hides them.',
        ],
      },
    ],
  },
  {
    date: '2026-09-20',
    label: 'Top-milestone badge effect',
    changes: [
      {
        category: 'Systems',
        text: "A minion whose Attack or Health reaches the top milestone (5000) gains a glowing effect on that badge in the shop, your warband and combat alike. It stays lit for the rest of that minion's life, even if the stat later drops.",
      },
      {
        category: 'Systems',
        text: 'The top-milestone Attack and Health badge effects have a refreshed look.',
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Per-tier milestone badge colours',
    changes: [
      {
        category: 'Systems',
        text: "Milestone stat badges now wear their own colour at each tier. The disc behind the frame, and the buffed digit on the top frames, shifts as a stat rises past 50, 150, 500, 2000 and 5000, instead of one Attack colour and one Health colour across every tier.",
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Damage meters: reset + live counter',
    changes: [
      {
        category: 'Balance',
        text: "Goldvein's damage meter now resets after every combat: it reads 0/6 in the shop instead of sitting at 6/6 once it has fired.",
        details: [
          "Once per combat means the meter starts every fight fresh, progress and payout both. Damage it dealt in an earlier fight no longer counts toward the next one.",
          'In combat the counter rises with each hit and stops at 6/6 once the Gold is banked; it does not lap around to promise a second payout.',
        ],
      },
      {
        category: 'Systems',
        text: "Damage-meter counters (Goldvein, Han Gover) show progress toward the NEXT payout, and a payout lands on 0. Han Gover at 47 damage reads 7/40, not 47/40.",
      },
      {
        category: 'Systems',
        text: "Damage-meter counters tick in real time in combat as each hit lands, including the blow that ends the fight, and the final reading stays on the card through the end of combat.",
        details: [
          "Goldvein's counter did not move in combat at all before this; only Han Gover's did.",
        ],
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Overflow keyword, Yeti, Goldvein, Han Gover cap',
    changes: [
      {
        category: 'Balance',
        text: 'Goldvein joins the Kobolds: a Tier 1 2/3 that banks 3 Gold for next turn the first time it has dealt 6 damage in a combat.',
        details: [
          "Its damage meter works like Han Gover's: every landed hit it deals counts. When it reaches 6, you gain 3 Gold next turn, on top of the Gold cap. Unlike Han Gover's, the meter resets after every combat. See the follow-up patch.",
          'Once per combat: a second crossing in the same fight pays nothing, and a Goldvein that Rises does not get a second payout. The next fight re-arms it.',
          'Gilded: 6 Gold, still once per combat.',
        ],
      },
      {
        category: 'Balance',
        text: 'Chipwick Prospector has left Set 3. It is still a Set 2 card.',
      },
      {
        category: 'Balance',
        text: 'Yeti joins the Neutrals: a Tier 6 0/12 that throws the first hit it takes each combat back at 2 random enemies.',
        details: [
          "The first time Yeti takes damage in a fight, the same amount is dealt to 2 different random enemies (just the one if only one is standing). It fires once per combat. A Yeti that Rises does not get a second throw.",
          'The thrown damage is real damage: it pops a Ward, is shrugged off by Immune, and a kill resolves on the spot with its Echo.',
          'Gilding doubles the body and nothing else.',
        ],
      },
      {
        category: 'Balance',
        text: "Han Gover now reads \"(Max 2 per hit)\": one hit pays at most 2 Ales however many 40-damage marks it crosses.",
        details: [
          'The meter still counts the full damage of the hit, so the next 40 dealt pays again as normal.',
          'Gilded Han Gover still gets 2 Ales per crossing. The first crossing in a hit fills the cap, so a second crossing in the same hit pays nothing extra.',
        ],
      },
      {
        category: 'Systems',
        text: 'Overflow is now a keyword: every card and rune that reacts to a summoned minion finding no room on your board reads "Overflow: …", with its own pill, Compendium entry and medallion.',
        details: [
          'Overflow: when a minion is summoned, but does not have space on your board.',
          'Rewritten to the keyword form: Squatimus, Flowing Monk, Bicycle Bob, Cratering Hulk, Rune of Overflow and Rune of the Crowded Crypt. What they do is unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Settle-time buff ribbons',
    changes: [
      { category: 'Systems', text: "A buff that lands when a card earned in combat comes home to your hand (Gangplank paying out Han Gover's Ale, for example) now plays its ribbon once the shop is revealed instead of silently under the arena. Dual-type minions included." },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Replay Win % fix',
    changes: [
      {
        category: 'Systems',
        text: "Replay viewer: the estimated Win % (~) on older recordings now accounts for the recorded player's runes, quests, spell power and auras. It read ~0% on fights that were actually won.",
        details: [
          'The estimate used to re-fight each round with both sides stripped of their run-level effects, so a Beast build carried by Rune of Beastial Swarm or Rune of Warding looked hopeless on paper.',
          "The player's side is now rebuilt from the round's last shop state exactly as the real fight was; the opponent's side uses what the recording carries about it, so the number stays marked ~ on old recordings.",
          'New recordings are unaffected: their Win % is the exact figure the Combat Summary showed.',
        ],
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Effect cleanup crash',
    changes: [
      { category: 'Systems', text: "Fixed a crash in the shop when the effect budget trimmed an effect whose scene had already been torn down (\"Cannot read properties of null (reading 'indexOf')\")." },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Replay viewer',
    changes: [
      {
        category: 'Systems',
        text: "Replay viewer: the Power column now measures a board against the boards players actually had at that exact round, so it no longer drops off a cliff between round 12 and 13 with no change to the board.",
        details: [
          'Power used to compare a board with a bracket of rounds (10–12, 13–15, …); crossing a bracket edge swapped the yardstick and the number could fall from 99 to 11 in one round.',
          'Now every round has its own yardstick, the recorded boards at that round, and 50 means "the typical board at this round". A board that stands still while the field grows still loses Power, because the field really did grow.',
        ],
      },
      {
        category: 'Systems',
        text: "Replay viewer: the round rail is now a full table you can collapse and drag, with Recruit / Combat jump cells, Power and Win % columns, shop sounds, and the recorded player's cursor.",
        details: [
          'Each round row has two cells: Recruit jumps to that round’s shop, Combat plays that round’s fight from its start. The cell you are watching is highlighted.',
          "Power: the board's strength at the end of the recruit turn (0–100). Win %: the game's own win chance for that fight. It is exact on new recordings. Older ones show an estimate marked ~ once it has been computed.",
          'Drag the rail anywhere by its ⋮⋮ handle; collapse it to a slim badge with ◂. Your placement is remembered.',
          'Shop actions (buys, plays, rolls, upgrades…) now play their sounds during a replay. A 🔊 toggle on the transport turns them off.',
          "New recordings capture the player's pointer between drags; playback shows a small gauntlet moving with it (🖱 toggle). Older replays simply have no cursor.",
          'During a replayed drag the original card now lifts out of its row while the ghost travels, instead of staying put until the drop.',
        ],
      },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Kobold tune',
    changes: [
      { category: 'Balance', text: 'Gemheart Carver is now Tier 3 at 5/3 (was Tier 4, 6/5).' },
      { category: 'Balance', text: 'Kurse is now Tier 4 at 7/4 (was Tier 5, 10/5).' },
    ],
  },
  {
    date: '2026-09-19',
    label: 'Kurse + Pickles',
    changes: [
      {
        category: 'Balance',
        text: "Kurse (Tier 5 Kobold, 10/5): Avenge (3), summon a 1/1 Gemheart Golem, plus this minion's Rubies.",
        details: [
          "Gemheart Carver's Golem on an Avenge trigger: after every three friendly deaths in a combat, a Golem lands beside Kurse carrying every Ruby stacked on Kurse at that moment.",
          'Fires each time the count is reached, so six friendly deaths is two Golems. A full board loses the Golem.',
          'Gilded: one Golem at double stats, the same as Gemheart Carver.',
        ],
      },
      { category: 'Balance', text: "Pickles: the Ruby branch now gives 3 Rubies (was 2); Gilded 6 (was 4)." },
    ],
  },
  {
    date: '2026-09-19',
    label: 'No ghost rematches',
    changes: [
      { category: 'Systems', text: "When the table is odd and you fight a ghost (a fallen seat's board), it is never the seat you fought last round or the one you eliminated. The next most recent ghost stands in, and if the only ghost would be a rematch, another seat takes the bye." },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Dissipate',
    changes: [
      {
        category: 'Balance',
        text: 'Dissipate (Tier 5 spell, 4 Gold): sell a friendly minion and give its stats to the right-most minion in the Shop.',
        details: [
          'The minion is genuinely sold. You get its Gold, and everything that triggers on a sale triggers.',
          'Its current stats, buffs included, land on the right-most MINION in the Shop (spells are skipped).',
          'With no minion in the Shop the spell cannot be cast: it stays in your hand and nothing is sold.',
          'Available in Set 2 and Set 3.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Equipment cost coin always shows a number. A free activation reads "0", and a discounted one turns green.',
        details: [
          'A 0-cost Equipment used to show no coin at all; it now shows 0.',
          'When a rune has cut the cost below the printed price, the coin goes green, like every other discount.',
        ],
      },
      {
        category: 'Systems',
        text: "Cage Breaker: the destroyed minion now finishes dying before the Discover opens, instead of the pick covering it.",
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Rune Batch',
    changes: [
      {
        category: 'Balance',
        text: 'Eleven Set 3 runes reworked or repriced. The spell-count runes now count every spell, the Reveler runes count to 3, and the Equipment runes lost their caps and gained teeth.',
        details: [
          'Rune of Charted Skies now costs 2 and reads "After you cast 3 spells, get a copy of one of them. (Once per turn)". Every spell counts (Shop spells, Rubies, Clues, Gifts), and the copy is one of those three at random.',
          'Rune of the Astral Refrain: "After you cast 3 spells, get 2 copies of the second one." Every spell counts here too.',
          'Rune of the Astral Draft now costs 4 (was 6).',
          'Rune of Eventide: "After you Consume or Collapse a Starform, give your Shop spells +1/+1. (Once per turn)". It no longer hands out spells.',
          'Rune of Festival Wages: "After you sell 3 Revelers, your next card costs 0." Every third Reveler sold in a turn arms it.',
          'Rune of the Festival Circuit now costs 4 and reads "After you sell 3 Revelers, get a random Celestial. Your Revelers buff Celestials." While held, your Revelers’ sell buffs reach your Celestials too.',
          'Rune of Dismantling no longer caps at once per turn. Every Equip minion you sell fires its Equipment for free first, and every fire plays out.',
          'Rune of Quick Release: the sold minion’s own Equipment is never the discounted one. Only another Equipment is free.',
          'Rune of Empty Hands: the Discovered minion’s Equipment now costs 0 AND is Amplified permanently.',
          'Rune of the Dream Mirror: EVERY stat gain on a minion in your hand is now mirrored onto a random friendly minion (was the first each turn).',
          'Rune of the Endless March: a friendly Undead that rises now summons a Spear Warden (was a 1/1 Skeleton).',
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Glossary True-Up',
    changes: [
      {
        category: 'Systems',
        text: 'Every keyword is now explained in one place: the hover pills beside a card, a rune or your Equipment and the Compendium glossary read the same definitions, with new entries for Amplified, Equipment, Start of Turn, Orbit, Bleed, Improve, Aura, Gifts, Clues, summoning from hand and permanent gains. The Compendium glossary is now legible (dark text on the cream panels) and Rune of Amplification reads simply "Equipment you do not use becomes Amplified."',
        details: [
          'Amplified pill: "An Amplified Equipment will trigger its effect twice for no additional gold." It shows on Rune of Amplification, Rune of the Grand Workshop, the Calibration Wrench and Calibration Master, and is coloured in text like other keywords.',
          'Runes now show keyword pills on hover (the same column a card hover shows), and the Equipment slot tooltip lists the pills its text uses.',
          'Definitions checked against the rules: Rise returns a fresh copy with 1 Health; Rebirth returns the full body; Dawn is the left half of your board, Dusk the right, the exact middle counts as both; Attachment fuses onto a friendly minion that shares its type; Stealth is lost when the minion attacks.',
          'The Compendium glossary is sectioned Triggers / Combat keywords / Build & shop / Spells & tokens and no longer carries its own copy of any definition.',
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Equipment Neutrals',
    changes: [
      {
        category: 'Balance',
        text: 'Three new Set 3 Neutrals built around Equipment: Shredder, Calibration Master and Rig.',
        details: [
          'Shredder (Tier 4, 8/4): "End of Turn: give your left-most and right-most minions +4/+4 for every Equipment unused this turn." The card prints the total it will grant right now; a lone minion is both ends and is buffed once. Gilded +8/+8.',
          'Calibration Master (Tier 5, 9/6): "Equip Calibration Wrench (1): your next Equipment activation is Amplified." Whatever Equipment you press next triggers twice, never the Wrench itself, and the charge carries across turns until you use it. Gilded: your next two activations.',
          'Rig (Tier 3, 4/4): "When you use Equipment, this gains +4/+4." Every activation from the slot counts, the Calibration Wrench included; a Rig in your hand does not grow. Gilded +8/+8.',
        ],
      },
      {
        category: 'Balance',
        text: 'Tauntbreaker has left the Set 3 pool.',
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Han Gover, Blazer & the Rise order',
    changes: [
      {
        category: 'Balance',
        text: 'Han Gover is a Tier 4 Dwarf/Undead who hands you a Dwarven Ale every 40 damage he deals.',
        details: [
          'Tier 4, 4/7, Dwarf AND Undead. "When this deals 40 damage, get an Ale." Gilded: get 2 Ales.',
          'Every hit he lands counts: attacks, retaliation, any damage he deals. The tally KEEPS COUNTING across combats (27 this fight, 13 more next fight, and the Ale arrives).',
          'The Ale flies to your hand the moment the threshold is crossed in combat, and is waiting for you in the next shop.',
          'His progress shows on the card as a step counter (N/40), in the shop and in combat, like every other every-N tracker.',
        ],
      },
      {
        category: 'Balance',
        text: 'Blazer is now Tier 3 at 2/7 (was Tier 4, 3/8). Its Flurry + Rally Ruby play is unchanged.',
      },
      {
        category: 'Balance',
        text: 'Rise and Echo now resolve in the right order everywhere: the minion dies, its Echo fires, and only THEN does it try to Rise.',
        details: [
          'Applies to every Rise (and Rebirth) minion, in combat and in the shop: a Deathfibrillated minion, Warden Rodrick, anything that dies with Rise.',
          'The Echo goes first and its summons land in the slot the minion just left. On a full board that means the summon fits and it is the Rise that finds no room. The minion stays dead, and that counts as an overflow (Squatimus and friends pay off).',
          'A Rise minion whose Echo does not summon anything still rises on a full board, because its own slot is still free.',
          'Previously the rising minion held its slot through its Echo, so its summon overflowed and the minion came back. That read as "it rose before its Echo".',
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Bloodpot on Frank; Compendium search',
    changes: [
      { category: 'Balance', text: 'Alchemist Frank can Bloodpot himself again. Bloodpot is the one Equipment exempt from the "no card targets itself" rule.' },
      { category: 'Balance', text: 'Picksy moves to Tier 5.' },
      { category: 'Balance', text: "Comet (Cometius) and Nimbus: 'your next spell casts N additional times' now reaches every spell. A Clue or a Ruby cast next is repeated too, and its ×N badge shows the real count." },
      { category: 'Systems', text: 'Compendium: a search now drills down by the tribe (or Spells / Gifts) you have lit in the left rail. Search "equip", then pick Kobolds. The search box reads in the same grey as the rail.' },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Bicycle Bob, Robinson & Adeptus',
    changes: [
      {
        category: 'Systems',
        text: 'The Undead Aura sound can overlap itself again when rises come a few tenths of a second apart; only a burst inside the same few frames collapses into one sound (tunable in the Buff tuner). Rising Tide gets its new portrait.',
      },
      {
        category: 'Balance',
        text: 'Bicycle Bob joins the Undead: a Tier 4 3/9 that gives a random other Undead +1/+1 whenever a summoned minion does not fit. The gift improves by +1/+1 for every Undead you played this turn.',
        details: [
          'Fires in the shop and in combat, and the buff is permanent either way.',
          'Play two Undead this turn and each overflow hands out +3/+3; a gilded Ben doubles it.',
          'Ben never buffs himself. The card prints the current grant in the shop, in your hand and in combat.',
        ],
      },
      {
        category: 'Balance',
        text: 'Robinson is now Tier 4 and a 5/7 (was Tier 3, 3/6).',
      },
      {
        category: 'Balance',
        text: "Adeptus is now Tier 4, and its Echo gives your Shop spells +1/+1 (was +1 Attack only). Gilded: +2/+2.",
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Kobold, Undead & Neutral reworks',
    changes: [
      {
        category: 'Balance',
        text: "Kobold reworks: Kobe now plays permanent Rubies whenever it takes damage, Boulderdash gains Flurry, Korn and the Kob's Rally Ruby is permanent, Livewire spreads its Rubies to random Kobolds, and Dual Rubetta's improves your Rubies by +1/+1.",
        details: [
          'Kobe: Taunt. When this takes damage, play 3 permanent Rubies on this and adjacent Kobolds (was a Start of Combat cast of 2).',
          'Boulderdash: Flurry. Rally: cast 3 permanent Rubies on this. It swings twice, so the Rally pays twice.',
          'Korn and the Kob: Rally: cast a permanent Ruby on this (it carries back to your board after combat).',
          'Livewire: whenever you cast a Shop spell, cast a Ruby on this and 2 other random Kobolds (was: adjacent minions).',
          "Dual Rubetta's (Kaura L'roft): improve your Rubies by +1/+1 (was +1/+2) and cast a Ruby on your left-most and right-most Kobold.",
        ],
      },
      {
        category: 'Balance',
        text: 'Spear Warden is now a 4/2 that HAS +4/+2 for every Spear Warden that died this game. It is a true death count, not an Echo.',
        details: [
          'Every Spear Warden death counts once: in combat, in the shop (Cage Breaker, a Deathfibrillator), a copy, a gilded copy, a Rune of the Warden token.',
          'Triggering its old Echo without a death (Deathsayer, Echohorn) no longer grows it, and Echo multipliers no longer double it.',
          'The card prints its current total in place, in the shop and in combat.',
        ],
      },
      {
        category: 'Balance',
        text: "Deathsayer's Rally now triggers your left-most Echo AND your left-most Shout.",
      },
      {
        category: 'Balance',
        text: "Neptus's Rally now gives a copy of the first Shop spell you cast this turn on EVERY attack (the once-per-combat limit is gone).",
      },
      {
        category: 'Balance',
        text: 'Arena Heckler is now a 6/5: Start of Combat, it gives the minion opposite it Taunt and attacks it immediately.',
      },
      {
        category: 'Balance',
        text: 'Paragon gives +5/+5 (was +4/+4).',
      },
      {
        category: 'Balance',
        text: "No card can target itself any more. Cage Breaker and EMS's Deathfibrillator can no longer be aimed at themselves, and the same rule now applies to every aimed Shout, aimed Equipment and random-friendly effect.",
        details: [
          'Aimed Shouts (Cage Breaker, Auric Runemaster, Gravetwin, Graverobber, Brood Whelp, Twilight Emissary, Baby Gastrid, Appetite Agent, Runic Beetle) never offer their own body as a target; alone on the board they play as a plain body.',
          'Aimed Equipment (Bloodpot, Titan Hammer, Deathfibrillator) can no longer be used on the minion that granted it.',
          'Random-friendly effects (Gangplank, Drunken Oaf, Billings, Runekeg, Flowing Monk, Squirl Scout, Orbiting Familiar, Candle Conduit, Rot Weaver, and every minion that casts an aimed spell) never pick the minion itself.',
          'Positional effects ("adjacent", "left-most", "on this") and Paragon\'s "a minion of every type" are unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Spirit + Celestial reworks',
    changes: [
      {
        category: 'Balance',
        text: 'Seven Set 3 Spirits and Celestials reworked, and a Starform Collapse now feeds 3 Celestials.',
        details: [
          'Kindled Sprite is now 1/3: "Rally: gain +1 Attack permanently for every Spirit played this turn." The Attack it gains in a fight comes home with it; the card prints the total it will gain right now.',
          'Stardust Peddler is now 2/5: "When you spend 5 Gold, create a Starform, or give it +3/+3." A per-card Gold meter (the counter under the card shows N/5); gilded +6/+6.',
          'Sugarnova is now 4/2: "Shout: give your next Shop spell +4/+4" (gilded +8/+8). The bonus carries through combat if you do not spend it, every Shop spell offer and hand spell shows the boosted number in green, and exactly the next Shop spell you cast uses it up.',
          'Aspect: "When you play a Spirit, give 3 random Spirits +2/+2. Improves every 3 times this triggers." The improvement is +2/+2 per step (gilded +4/+4); the card prints its current grant and the counter shows the countdown.',
          'Crash Course: "The first Star Crash you cast on this each turn casts an additional time". It now works like Mirrorwing, but only for Star Crash (gilded: 2 additional times). It no longer spreads to other Celestials.',
          'Roundabout: "End of Turn: create a Starform and give it +10/+10" (gilded +20/+20). With a Starform already out, only the +10/+10 lands. The old Start-of-Turn create and End-of-Turn "eat the Shop" are gone.',
          'Old Timber: "Start of Combat: give your Spirits +3/+2. Improves for every Spirit played". That is +3/+2 more for each Spirit played since it was played. The card prints the current total.',
          "Collapse now grants half the Starform's stats (rounded up) to 3 random friendly Celestials (was 2). Fuse Aldrin's extra hits still land on top; Rune of the Supernova still hits all of them instead.",
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Stat pass',
    changes: [
      {
        category: 'Balance',
        text: 'A balance pass over 35 minions: most of the low-tier bodies got a little sturdier, a few late-game cards were trimmed, and Chronos finally has a body worth protecting.',
        details: [
          'Cosmo Express 2/1, Star Seed 2/2, Tidebud 2/3, Defender 3/2, Flame Reveler 4/3, Geode Guardian 3/3, Highway Hustler 3/4, Noggin 4/1, Seedling Spirit 2/4, Striker 3/3, Tide Reveler 3/4.',
          'Brunni 3/2, Adeptus 5/1, Coinfire Forewoman 3/5, Delver 5/3, Footman Captain 4/1, Gravestar Seer 0/8, Halfsies 4/4.',
          'Bellringer Voss 4/4, Blade Thrower 6/5, Blaster 8/2, Broad-Axe Brakka 5/3, Double Dealer 6/6, Gemheart Carver 6/5, Jewel 5/5, Jumpstart Jules 6/7, Uncle Orc 5/8, Wayfinder 4/2.',
          'Billings 5/6, Chronos 5/7, Drakko 3/5, Edward Keg-hands 5/7, Lodestar 5/5, Tide Caller 6/5, Twinning 4/7.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rising Tide and Squatimus now give +3/+4 (Rising Tide down from +4/+5, Squatimus up from +2/+2); Gilded doubles as before.',
      },
      {
        category: 'Balance',
        text: 'Equipment costs retuned: Blast Pump 2, Coffin Flop 3, Deathfibrillator 3, Comet 3, Prismatic Pick 1.',
        details: [
          'Blast Pump 1 → 2 and Coffin Flop 2 → 3, Deathfibrillator 2 → 3 (a little more expensive).',
          'Comet 4 → 3 and Prismatic Pick 2 → 1 (cheaper).',
        ],
      },
      {
        category: 'Balance',
        text: 'Pillager no longer appears in the Set 3 shop (it still exists as a rune reward).',
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Rune tribe tags',
    changes: [
      {
        category: 'Systems',
        text: 'Runes are now tagged with the tribe they relate to: every Ruby rune counts as Kobold, every Dwarven Ale rune as Dwarf, every Attachment rune as Mech, and a rune that hands you a tribal minion carries that tribe. The Runeforge offers a tagged rune only in a run that has that tribe, and the Compendium filters by it.',
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Compendium tier chart',
    changes: [
      {
        category: 'Systems',
        text: 'The Compendium now charts your selection by Tier: a bar graph in the tier row shows how many minions (or spells, or gifts) sit at each Tier for the tribes you have filtered to. Click a bar to filter that Tier.',
        details: [
          'The tier row stays put on the Runes and Heroes tabs instead of vanishing and shifting the whole window.',
          'Gifts have their own section under Spells.',
          'Hover any card or rune to see the cards it relates to (the token it summons, the spell it casts, the card a rune grants). These were rendering behind the book before.',
          'The Runes tab lists only the runes of the set you are looking at, and its tribe buttons filter to the runes that relate to a tribe.',
          'The operating-system tooltip (the little yellow box) no longer appears anywhere in the game.',
          'A card that gives you a Dwarven Ale now previews one Ale on hover instead of all five, a different one each time.',
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Coloured terms',
    changes: [
      {
        category: 'Systems',
        text: "Every tribe name and mechanic word in card, spell, rune and hero-power text is now coloured wherever it appears, not only the ones that happened to be in bold. The Equip, Starform and Collapse keyword pills now show on the cards that use them, with clearer definitions, and Vaultkeeper's printed grant now ticks live in combat as spells are cast.",
        details: [
          `Previously a tribe or keyword only took its colour when the card text bolded it, so plain mentions (Seedling Spirit's "Spirit", "Discover a Beast", "Collapse your Starform") read as ordinary text. They now colour on the shop, hand, board, combat, Compendium and hover surfaces alike.`,
          `Keyword pills: "Equip" (Can be triggered once per turn, per equipment, for a cost.), "Starform" (occupies a Shop slot until purchased or destroyed; buying it grants its stats to your left-most Celestial) and "Collapse" (grant 50% of your Starform's stats to 3 Celestials and destroy it).`,
          "Vaultkeeper: its \"+N/+N\" and \"spells to next step\" now count spells cast DURING the fight (yours and, for an opponent's Vaultkeeper, theirs), instead of only updating after combat.",
        ],
      },
    ],
  },
  {
    date: '2026-09-18',
    label: 'Art Batch',
    changes: [
      {
        category: 'Systems',
        text: 'Grand Larceny gets its illustration (the last Gift without one); Old Timber, Sylus, Branch Manager and Jumpstart Jules wear new portraits, and a handful of card-art framings were re-tuned.',
      },
    ],
  },
  {
    date: '2026-09-17',
    label: 'Gamble joins Set 3',
    changes: [
      {
        category: 'Balance',
        text: 'The Gamble spell is now in the Set 3 pool as well: roll a die and get a random minion or spell of that Tier.',
      },
      {
        category: 'Balance',
        text: 'Rune of Gambling, a new Basic rune in every set: get a Gamble, repeat every turn, and your Gambles grant BOTH a minion and a spell of the rolled Tier.',
      },
    ],
  },
  {
    date: '2026-09-17',
    label: 'A real die',
    changes: [
      {
        category: 'Systems',
        text: "The Gambler's roll and the Gamble spell now roll a real die. A 3D die tumbles and settles on the number. It hops in place on the power button for the Gambler, and for Gamble it is THROWN from where you released the card, bouncing across the table in the direction you flicked.",
        details: [
          "The Gambler's die lands on the power button and the number stays there for the rest of the turn, as before.",
          'Gamble: flick the card as you release it and the die rolls that way (a faster flick throws a little farther); release it still and it rolls toward the middle of the board. It bounces three times, rolling on the felt, and always stays on the table.',
          'Gamble: the die is coloured by the tier it rolled, and the card you won arrives the moment the die comes to rest on its final bounce.',
          'Both rolls now have a sound as the die leaves your hand.',
          'The roll only shows the result the game already decided, so replays and shared runs roll the same way every time.',
          'Reduced-motion: the die simply appears on its face, with no tumble or burst.',
        ],
      },
    ],
  },
  {
    date: '2026-09-17',
    label: 'Targeting sparkles linger',
    changes: [
      { category: 'Systems', text: 'When you finish aiming a spell or hero power, the targeting line\'s sparkles now drift and fade out on their own instead of blinking away with the line.' },
    ],
  },
  {
    date: '2026-09-17',
    label: 'Undead Aura + Spirit tendril sounds',
    changes: [
      { category: 'Systems', text: 'The Undead Aura surge now has its own sound cue, in the Shop and mid-combat. It never overlaps itself. Back-to-back rises share one cue.' },
      { category: 'Systems', text: "A Spirit's buff ribbon now lands with its own sound, one cue per minion it reaches, in the Shop, at Start and End of Turn, and in combat." },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Apples scales on both ends',
    changes: [
      { category: 'Balance', text: 'Apples: the "Give this shop" option now gains your Shop-spell bonus too, and its printed number shows the live value. Both ends of the Choose One scale the same way.' },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Milestone badge colours',
    changes: [
      {
        category: 'Systems',
        text: "Milestone badges now read state through the number itself: the digit turns green when a stat is buffed above its base and red when it's reduced. The disc behind the frame is a fixed colour per stat: yellow for Attack, red for Health. The lower frames (plain silver, dagger, gold) no longer glow.",
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Second hero power retired',
    changes: [
      { category: 'Balance', text: 'Void is out of the hero roster for now (Play and Practice). The second-hero-power mechanic is on hold.' },
      { category: 'Balance', text: 'The Second Calling Gift is retired: Happy Birthday and Merry Christmas no longer hand it out. A copy already in hand still casts.' },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Undead Aura surge',
    changes: [
      { category: 'Systems', text: 'Every rise of your Undead Aura now plays its own surge effect over the board, in the Shop and mid-combat alike. The minions it buffs keep their tendrils.' },
      { category: 'Systems', text: 'The "New Undead arrive +X Attack" line no longer appears on Deathswarmer, Forsaken Weaver and Karthus.' },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Two more Set 3 Runes, Rebirth tidy-up, Soul Script Collapse',
    changes: [
      {
        category: 'Balance',
        text: 'Rune of the Open Hand (Epic, 5): when you summon a minion from your hand, another friendly minion gains its stats.',
        details: [
          "Fires on every minion summoned from your hand that finds room, in combat and in the Shop, and gives the summoned minion's current Attack and Health to a random other friendly minion.",
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of the Waking Reserve (Epic, 6): at Start of Combat, summon a copy of your highest-stat minion in hand when you have room.',
        details: [
          'Highest Attack + Health in hand; the copy keeps that card\'s stats, keywords and gilding.',
          'The hand card is not marked as summoned, so a Spirit can still summon it later in the same fight.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rebirth now follows Rise exactly, apart from bringing back the full minion: a reborn minion\'s Avenge progress restarts, and one that dies on its own attack and returns is next to attack again.',
      },
      {
        category: 'Balance',
        text: 'Rune of Soul Script: your Undead are now Collapse targets alongside your Celestials (the Supernova\'s "all your Celestials" includes them), and any Undead whose text Consumes can eat the Starform.',
      },
      {
        category: 'Balance',
        text: 'Rune of the Traveling Festival: the extra +2/+2 is paid once per Reveler trigger. Holding a second copy still brings a second Reveler each turn but does not raise the bonus.',
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'One Yazzus',
    changes: [
      {
        category: 'Balance',
        text: 'Yazzus is one card again, in every set: your targeted spells cast an additional time (a Gilded Yazzus: two additional times).',
        details: [
          'Every targeted spell counts, not just Shop spells: Rubies, Tower Shields and Clues too.',
          'He is a Tier 7 4/8 everywhere; the separate "Set 3 Yazzus" is gone, and a saved run or replay that had one now shows the one Yazzus.',
          'Rune of Yazzus and Rune of Frontline Glory grant this Yazzus.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Frontline Glory leaves Set 3 (it stays a Set 1 rune).',
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Rebirth, Amplified Equipment + six Set 3 Runes',
    changes: [
      {
        category: 'Balance',
        text: 'New keyword: Rebirth. When a minion with Rebirth dies it returns once with everything it had: its full stats, buffs, keywords and effects. Rise still brings back a fresh copy with 1 Health.',
        details: [
          'Rebirth resolves before Rise: a minion holding both comes back whole first, and its Rise is still there for the next death.',
          'Its Echo fires on the Rebirth death, and the death counts for Avenge and death-watchers, just like a Rise.',
          'A Ward the minion carried at any point this combat comes back with it.',
          'The returned minion no longer has Rebirth unless something grants it again.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Rebirth now gives a random friendly minion Rebirth at Start of Combat (it no longer grants the exact-copy Echo).',
      },
      {
        category: 'Balance',
        text: 'Amplified Equipment: Rune of Amplification (4) makes Equipment you do not activate Amplified. Amplified Equipment triggers twice the next time you activate it (max 1 per Equipment). Rune of the Grand Workshop (Epic, 6) Amplifies all your Equipment now and every Start of Turn.',
      },
      {
        category: 'Balance',
        text: 'Rune of Soul Script (5, Undead + Celestial): Starforms count as Undead, so Undead Consumes, buffs and Auras reach them.',
      },
      {
        category: 'Balance',
        text: 'Rune of the Red Giant (Epic, 5, Celestial): your Starform has a 50% chance to also Consume a Shop spell when it feeds. You get a copy of that spell and the Starform gains +8/+8.',
      },
      {
        category: 'Balance',
        text: 'Rune of the Final Gate (Epic, 6, Undead): the first time each combat your board becomes empty, three random Undead that died this combat return.',
      },
      {
        category: 'Balance',
        text: 'Rune of Dreamed Graves (Epic, 4, Undead): the first minion summoned from your hand each combat gains Rebirth.',
      },
      {
        category: 'Systems',
        text: 'The Equipment charge number turns blue while that Equipment is Amplified, and its tooltip says so.',
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Set 3 runes: Spirits and Celestials',
    changes: [
      {
        category: 'Balance',
        text: 'Twenty-four new Set 3 Runes for Spirit, Celestial and Undead runs: eleven in the Runeforge and thirteen in the Epic Runeforge.',
        details: [
          'Tribe faucets: Rune of Basic / Epic Spirits, Celestials and Undead. A minion of that type (two for the Epic) now and every Start of Turn, never above your Shop Tier.',
          'Spirit play-offs: Rune of the Full Hand (every 3rd Spirit played buffs your hand +4/+4), the Chosen Vessel (each Spirit played gives your left-most hand minion +2/+2), Deep Currents (each Spirit played gives 2 random friendly Spirits +2/+2), the Spirit Crown (every 3 Spirits played improve your Shop spells +1/+1).',
          'Reveler runes: the Traveling Festival (a random Reveler every turn, and Revelers pay +2 more), the Growing Chorus (play all three Reveler types: board + hand +5/+5 and your Reveler value +2), Festival Wages (your first Reveler sold each turn makes your next card free), Shared Revelry (the first Flame, Tide and Grove sold each turn trigger twice), the Grand Procession (the first 2 Revelers played each turn return a plain copy), the Festival Circuit (the first 3 Revelers sold each turn each give a random Celestial).',
          "Celestial spell runes: Charted Skies (your 3rd Shop spell each turn Discovers a Shop spell), Falling Embers (a Star Crash every turn, and every Star Crash gives +2/+2 more, with the card showing the new value), the Meteor Shower (your first Star Crash each turn gives another), the Astral Refrain (your 3rd Shop spell each turn hands you copies of that turn's 1st and 3rd), the Astral Draft (Start of Turn: Discover a Shop spell that casts an additional time).",
          'Hand runes: the Dream Mirror (the first time a hand minion gains stats each turn, a random friendly minion gains the same) and Waking Dreams (whenever a hand minion gains stats, your minions +4/+3).',
          'Rune of the Handy Flame hands you a new rune-only Spirit: Handy Flame (Tier 5, 2/13). Whenever it gains stats, a random other minion in your hand gets +6/+4.',
          'Every metered rune shows its live progress on its badge, and the "improves" runes show their current bonus.',
        ],
      },
      { category: 'Balance', text: 'Handy Flame is a Tier 5 Spirit token reached only through its rune. No art yet.' },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Set 3 runes: Starform, Equipment, Undead',
    changes: [
      {
        category: 'Balance',
        text: 'Nineteen new Set 3 Runes: eight Basic and eleven Epic, built around the Starform, Equipment and the Undead.',
        details: [
          'Starform (Basic): Rune of First Light creates a Starform that starts +8/+8, as does every one you create after, and seeds a new one each Start of Turn if you have none; Rune of Accretion doubles what your Starform gains from the Shop minions it Consumes; Rune of Eventide pays 2 Shop spells and +1/+1 spell power the first time you Consume or Collapse a Starform each turn.',
          "Starform (Epic): Rune of the Open Constellation re-creates a Starform with the consumed one's stats after your first Consume each turn; Rune of the Supernova makes a Collapse reach ALL your Celestials; Rune of Stolen Constellations hands you a copy of every minion your Starform Consumes; Rune of Spellweaving feeds your first 3 stat-granting Shop spells each turn to your Starform too.",
          'Equipment (Basic): Rune of Efficient Tooling takes 2 Gold off your first Equipment activation each turn; Rune of Quick Release makes your next activation free after you sell an Equip minion; Rune of Resonant Arms gives your minions +8/+5 after every third Equipment effect you trigger (the badge counts toward it).',
          "Equipment (Epic): Rune of Overcharge makes your first activation each turn free and charge-less; Rune of Dismantling fires a sold Equip minion's Equipment for free before it leaves (once per turn, at a random friendly minion); Rune of Counterrotation re-triggers three different Equipment once you have activated all three; Rune of Empty Hands Discovers an Equip minion whose Equipment costs 0 for the rest of the run; Rune of the Last Tool gives your Equip minions \"Echo: this minion's Equipment costs 0 next turn\".",
          'Undead: Rune of Last Rites returns a plain copy of the first Undead you destroy in the Shop each turn; Rune of the Crowded Crypt gives your minions +1/+1 permanently whenever a summon does not fit (twice in the Shop); Rune of the Endless March summons a 1/1 Skeleton after a friendly Undead Rises; Rune of the Grave Orbit gives your Starform +15/+15 after combat for each friendly Undead that Rose.',
          'A grafted Echo (Rune of the Last Tool, Contract Rewrite, Rune of Rebirth) now fires on a Shop death as it already did in combat.',
        ],
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Echo buffs show their source',
    changes: [
      {
        category: 'Systems',
        text: "A buff granted by a minion's Echo now streams its tribe's ribbon from where that minion fell to each minion it pays, in combat and in the shop. Before this an Echo's gift simply appeared with no cue at all.",
        details: [
          'Every Echo that buffs others (Dawn Sentinel, Noggin, Sergey, Grim, Armadiyo, Imp King, Trickster, Equinox Duelist, Lodestar, Chef Raag, …) draws the ribbon a beat after its death has read.',
          'In the shop, an Echo fired by a destroy (Cage Breaker, Graverobber, EMS, a Funeral on Loan return) leaves from the slot the card just vacated.',
          "Wolvie's gift to the next Beast you summon now streams from the fallen Wolvie; a dead Grim's aura on a later Beast does the same.",
          "Flamebanner Marshal's Rally, Ashen Heir's inheritance, a Better Bot welded onto a Mech and a Bloodlust Rally used to land invisibly. Each now shows its ribbon from the minion that granted it.",
          "In the shop, Billings and Coinfire Forewoman's Gold-spent buffs, Gangplank's card-gained buff, and a Reveler's sell payout now show their ribbons too (a sold Reveler's leaves from the slot it was sold from).",
        ],
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Milestone frames',
    changes: [
      {
        category: 'Systems',
        text: "Milestone badge frames now change at new values: plain silver below 50, the silver dagger at 50, gold at 150, pink at 500, blue at 2000, and a new top crystal frame at 5000.",
      },
      {
        category: 'Systems',
        text: "The celebration when a stat crosses a milestone now bursts in that tier's own colour, matching the frame it just earned, instead of the same gold every time.",
      },
    ],
  },
  {
    date: '2026-09-16',
    label: 'Echohorn strikes on time',
    changes: [
      {
        category: 'Systems',
        text: "Echohorn's attack no longer freezes reared-back and then lands late: when the Echo it triggers resolves inside the wind-up (a summon, a buff), it now pauses briefly for the Echo and then strikes with its hit landing on contact, like every other Rally swing.",
        details: [
          'The frozen-pose hold is kept only for Echoes that play out in beats of their own (a Fel Spikes spray, a re-fired Shout, a summoned charger), where the swing waits for them and then lands.',
          "A held Echohorn whose blow was absorbed by the defender's Ward no longer stays frozen for the rest of the fight. The Ward absorb counts as its strike landing.",
        ],
      },
    ],
  },
  {
    date: '2026-09-15',
    label: 'Runeforge commits',
    changes: [
      { category: 'Systems', text: 'The Runeforge no longer offers a way to leave without a rune. Pick one of the offered Runes. The free re-roll is still there.' },
    ],
  },
  {
    date: '2026-09-15',
    label: 'Adopted hero-power prices',
    changes: [
      {
        category: 'Balance',
        text: "A hero power you pick up mid-run (Void's turn-4 picks, Mimic's disguises, Power Shifter) now starts its price clock the turn you take it. Rounded Spellbook costs 3 on the turn you pick it, not 0.",
        details: [
          "Rounded Spellbook and Buyout used to count their discount from turn 1 even when you adopted them later, so a Void picking Rounded Spellbook on turn 4 got it free from the start and its cost coin was blank. They now start at their full price (3 / 11) on the pick turn and fall 1 a turn from there, exactly like Hunch and Harlan do from turn 1.",
          "All In pays out from 1 Gold on the pick turn (it used to arrive with several turns already banked). Dragon Tamer starts at its full 5.",
          "Dynamite Dig's first dig is free for a new wielder, whatever the power it replaced had spent. Gild arrives ready even if the power it replaced was used, and its 75-Gold recharge now works for a Void, a Mimic or a Power Shifter, not only for Indy.",
        ],
      },
      { category: 'Systems', text: "Both of Void's hero-power buttons show the cost coin for any power that costs Gold, and the coin reads exactly what the power will charge. Passives (Empowering Vines and kin) still show their passive badge instead of a coin." },
    ],
  },
  {
    date: '2026-09-15',
    label: 'Hand buff cue',
    changes: [
      { category: 'Systems', text: 'A card in your hand getting stronger now bursts and pops in place with a new effect, in the Shop, at End of Turn and mid-combat alike. That covers a minion gaining stats, or a spell, Ruby or token whose printed value goes up. It replaces the old grow-and-sparkle on spells, and hand minions finally get a cue too.' },
    ],
  },
  {
    date: '2026-09-15',
    label: 'Bounce cue',
    changes: [
      {
        category: 'Systems',
        text: 'When a spell or Ruby bounces onto a different minion because of where it first landed, a ribbon now streaks from the first target to the second. One per bounce, so a doubled bounce reads as two.',
        details: [
          "Plays for Star Crash's second landing, Crash Course's extra Star Crashes, Reflector's spread, Rune of Distillation (a Shop minion to your left-most), Rune of Redirection (left-most to right-most), Rune of the Conduit, and Trouble in combat.",
          'Rubies get a red ribbon; spells get a first-pass purple-and-blue one that will be tuned later.',
          'A spell that simply casts AGAIN on the same minion (Mirrorwing, Nimbus, Yazzus, Prismcaster) does not use this cue. It will get its own.',
        ],
      },
    ],
  },
  {
    date: '2026-09-15',
    label: 'Start of Combat / End of Turn buffs show their source',
    changes: [
      {
        category: 'Systems',
        text: 'Start of Combat and End of Turn buffs now show where they come from: every minion that gets stats from another minion, a rune or a hero power gets its own ribbon (or rune sparkle) from that source.',
        details: [
          "Old Timber's Start of Combat gift to your Spirits now streams a Spirit ribbon to each one (it used to land with no effect at all).",
          "Emissary's United Front and Aevor's Tempest now draw a ribbon from the hero-power button to each minion they pay (both used to land silently).",
          'End of Turn ribbons (Kringle, Striker, Mother Moss…) aim at the slot each card is settling into, not wherever it is drawn mid-bounce.',
        ],
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Tendrils: Celestial + Equipment',
    changes: [
      { category: 'Systems', text: 'Celestials such as Wishing Star have their own buff ribbon (a moonlit periwinkle) instead of the generic one.' },
      { category: 'Systems', text: 'Equipment that buffs your minions without its own effect (Spiritbinder, the Stellar Lens’s board half) now draws the buff ribbon from the minion that granted it, like any minion-to-minion buff.' },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Starform creation',
    changes: [
      { category: 'Balance', text: 'The Starform always returns to the right-most Shop slot on a refresh. You can still drag it around during the turn.' },
      { category: 'Systems', text: 'A Starform being created has its own burst-and-ring cue on its slot. Forming one in a full Shop no longer pulls the eaten minion across the row or shuffles the other offers. It simply appears where that minion stood.' },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Tendril aim fix',
    changes: [
      { category: 'Systems', text: 'A buff ribbon aimed at a minion you just dropped now lands on its slot on the board, not on the spot where you let go of it (Aspect buffing the Spirit you played showed it).' },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Rocket Power + counters + Spirit tendril',
    changes: [
      { category: 'Balance', text: 'Rocket Power: Shout, give this shop +3/+3, then repeat it for every Shop spell you cast this turn. It used to do nothing with no spell cast.' },
      { category: 'Systems', text: "The step counter on a hovered card no longer sits on top of the card name. It now rides just under the plate's bottom gem." },
      { category: 'Systems', text: 'Spirits have their own buff ribbon: when a Spirit buffs another minion, a warm gold-and-green tendril streams between them.' },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Milestone badges',
    changes: [
      {
        category: 'Systems',
        text: 'Attack and Health badges now sit in tiered frames that light up as a unit grows, with a celebration when a stat hits a new milestone in the shop.',
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Set 3 rune roster',
    changes: [
      {
        category: 'Balance',
        text: 'Set 3 Runeforges now draw from 115 Basic and 98 Epic runes. 64 runes from Sets 1 and 2 whose mechanics Set 3 has join the pool: the Ruby, Dwarven Ale, Dwarf, Kobold, Undead and Shop-consume packages. Sets 1 and 2 are unchanged.',
        details: [
          'Basic (30): Gemcutting, Overtime, Distillation, Last Call, Basic Dwarves, Basic Kobolds, Engraving, Investment, Recollection, Resonance, Ruby Resonance, Shared Pour, Shifting Facets, the Flagship, the Gem Dividend, Compounding Wages, Facetwright, Full Measure, Heavy Payroll, Kegheart, Refraction, Shared Spoils, the Brew, the Living Geode, Mountain Trade, the First Round, the Gem Sage, the Unbroken Vein, the Warden, Contraband.',
          'Epic (34): Rising Graves, Gemstorm, Runic Exchange, the Open Market, Epic Dwarves, Epic Kobolds, the Shared Table, the Spellstone, Attacking Gems, Engraving Gems, Gemscript, Gemspam, Living Treasure, Mykel, Profit Sharing, Redirection, the Gem Golem, the High King, Yazzus, Lazarus, Ruby Shrapnel, the Bottomless Cask, the Conduit, the Deepening Vein, the Lapidary, the Motherlode, Baal, Double Fisting, Kobold Bebes, the Chef, Bucky, Mastery, the Spearline, Frontline Glory.',
          'In Set 3, Rune of Yazzus and Rune of Frontline Glory grant the Set 3 Yazzus (Tier 7). A Starform eating a Shop minion counts as your first Shop consume for Rune of the Open Market.',
        ],
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Celestial + Spirit batch',
    changes: [
      {
        category: 'Balance',
        text: 'A Celestial pass: Star Seed, Stardust Peddler, The Great Attractor, Roundabout, Lens Grinder, Wishing Star, Rocket Power (was Shooting Star), Twinning (was Twin Star) and Black Hole (was Accretion) all changed.',
        details: [
          'Star Seed: an existing Starform now gets +4/+4 (was +2/+2).',
          'Stardust Peddler: whenever you buy a minion, create a Starform if you have none. Otherwise give it +1/+2.',
          'The Great Attractor: Shout, give this shop +4/+3, then your Starform consumes the highest-Health minion. It used to eat the highest Tier, with no buff.',
          'Roundabout: now Tier 5, 7/5. End of Turn: your Starform consumes the whole Shop. Start of Turn: create one if you have none.',
          'Lens Grinder: now Tier 4, 4/6. Stellar Lens (2): create a Starform, then give this shop +7/+7 (was +10/+10, no create).',
          'Wishing Star: Shout, give adjacent minions +3/+4. It was Shout and Echo, this shop +2/+2.',
          'Rocket Power (was Shooting Star): no Flurry. Shout, this shop +3/+3 for every Shop spell cast this turn.',
          'Twinning (was Twin Star): now Tier 5.',
          'Black Hole (was Accretion): your Starform consumes 3 random Shop minions. No Star Crash any more.',
        ],
      },
      {
        category: 'Balance',
        text: "Spell tuning: Crescendo gives +2/+2 per Spirit played (was +1/+1); Lantern of Souls gives your Undead Aura +5 Attack (was +3); Staff of Guel gives +3/+3 (was +2/+2) and reads \"Give minions in the shop +3/+3\"; Aspect's Blessing is now \"a random minion in your hand +3/+2, or a random friendly minion +2/+1\".",
      },
      {
        category: 'Balance',
        text: 'Common Ground is no longer offered in Set 3.',
      },
      {
        category: 'Systems',
        text: 'New icons for the Star Destroyer and Stellar Lens, new Stellar Chorus spell art, and refreshed portraits for Picksy and Flame Reveler.',
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Drag feel',
    changes: [
      {
        category: 'Systems',
        text: 'Your warband now opens a slot to make room a little sooner as you drag a minion up from hand. You no longer have to lift it as far before the board reacts.',
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Celestial + Spirit colours',
    changes: [
      {
        category: 'Systems',
        text: 'Celestial and Spirit cards now show their tribe name on the plate gem like every other tribe, and carry a tribe colour (their names, bold rules text and medallion glyph had been unpainted).',
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Ruby targeting',
    changes: [
      {
        category: 'Systems',
        text: 'Rubies (and Ruby Transfer) now get their own targeting effect when you aim them from hand, distinct from the normal spell targeting look.',
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Set 3 art pass',
    changes: [
      {
        category: 'Systems',
        text: "A Set 3 art pass: new portraits for Lodestar, Stardust Peddler, Maestro Lux, Twin Star, Wishing Star, Zenith, Constellation Prime and Shooting Star; new spell art for Crescendo, Shared Spirit, Star Crash, Hand Soap and both branches of Aspect's Blessing, Rush Order and Split Decision; refreshed art for Plummet, Sugarnova, Aspect and twenty-odd more minions, the Magnifying Glass, Accretion, Lantern of Souls, Dragonflame and Flutter.",
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Warden rework',
    changes: [
      {
        category: 'Balance',
        text: "Warden's Aegis now costs 3 Gold (was 4): give a friendly minion Ward, then give your minions with Ward +5 Attack.",
        details: ['The buff is a flat +5 Attack to every Warded minion, the fresh one included. It no longer scales +Tier/+Tier+1 and no longer adds Health. It can be used on a minion that already has Ward. The Ward half adds nothing, but every Warded minion still gets the +5 Attack.'],
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Set 3 renames',
    changes: [
      {
        category: 'Balance',
        text: 'Thirty Set 3 minions have new names. Names only: stats, effects and art are unchanged.',
        details: [
          'Celestials: Horizon Courier → Cosmo Express · Starpath Vendor → Sugarnova · Falling Star Herald → Plummet · Crashborn Adept → Crash Course · Accretion Warden → The Great Attractor · Eclipse Warden → Totality · Orbit Keeper → Roundabout · Corona Devotee → Solburn · Star Charter → Maestro Lux · Nova Herald → Fuse Aldrin.',
          'Spirits: Dreamcurrent Mystic → Lullaby Lou · Gathering Guide → Branch Manager · Festival Keeper → Tally · Bondweaver Shaman → Knot · Spirit Artificer → Revelsmith · Festival Treasurer → Smokey Joe · Festival Luminary → Limelight · Slumbering Colossus → Dozer · Forest Colossus → Old Timber · Nurturer → Mother Moss.',
          'Kobolds: Facetbound Martyr → Shardluck · Dealer → Double Dealer · Veinchant Delver → Delver · Prismpick Artificer → Picksy · Runespark Channeler → Livewire · Splitpick Apprentice → Pickles.',
          'Neutrals: Equipment Charger → Jumpstart Jules · Splitboon Adept → Halfsies · Warband Recruiter → Uncle Orc. Undead: Soul-Lantern Hierophant → Wick Mortis.',
        ],
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Spiritbinder fix',
    changes: [
      {
        category: 'Balance',
        text: "Spiritbinder (Bondweaver Shaman's Equipment) now gives a RANDOM Spirit on your board and a random Spirit in your hand +6/+6. It no longer asks for a target.",
        details: ['It could be aimed at a non-Spirit, which the card never promised. Picking its own Spirit on the board (the Shaman itself included) closes that; the hand half was already random.'],
      },
    ],
  },
  {
    date: '2026-09-14',
    label: 'Targeting look',
    changes: [
      {
        category: 'Systems',
        text: 'New targeting effect when you aim a targeted spell, hero power or equipment: a custom glowing lasso that follows your cursor.',
        details: [
          'The aim line now plays a fully authored effect (built in the FX workshop) instead of the old default line. It is the same look across spell casts, targeted hero powers, and the two-target picker.',
          'It can layer more than the lasso now (a custom image / stream that rides your cursor), so the targeting look is tunable rather than fixed.',
          'The impact effects that fire on the target when you release are unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-13',
    label: 'Spiritbinder + art',
    changes: [
      {
        category: 'Systems',
        text: 'Stellar Chorus (and Clues) in the Shop now show the exact value they will grant right now. The tavern kept printing the base +2/+2 after spells had been cast, while the same card in hand read the true total.',
      },
      {
        category: 'Balance',
        text: "Bondweaver Shaman's Equipment is now called Spiritbinder (was Spiritbringer). Same effect.",
      },
      {
        category: 'Systems',
        text: 'New art for Spiritbinder, Revelmaker and the Comet Equipment, plus refreshed portraits for Neptus, Cometius and Spirit Artificer.',
      },
    ],
  },
  {
    date: '2026-09-13',
    label: 'Celestials: Starform rules v2',
    changes: [
      {
        category: 'Balance',
        text: 'The Starform now costs Gold, and buying it feeds it to your left-most Celestial. It appears at 6 Gold and gets 1 cheaper with every Shop refresh.',
        details: [
          'The token spawns at 6 Gold. Every refresh, paid or free, takes 1 off, down to 0. The lower price carries into your next turn; a brand-new Starform (including one Zenith re-creates) starts at 6 again.',
          'Buying it: your LEFT-most Celestial on the board consumes it and gains all of its stats. With no Celestial on board the Gold is still spent and the token is simply gone.',
          'Every normal discount applies to it: Rune of Cadence, Trade-In, the Friends-and-Family Gift, the Thymepiece window, a free first buy. The coin on the card always shows what you will pay.',
          'It still counts as a minion bought (Stardust Peddler and every "whenever you buy" effect hear it). The old free "buy to dismiss" is gone.',
        ],
      },
      {
        category: 'Balance',
        text: 'Star Destroyer is an Equipment you hold whenever you have a Starform. Use it (0 Gold, once per turn) to remove the Starform from the Shop with no other effect.',
        details: [
          'It sits in the Equipment rail beside anything your minions grant, with its own once-per-turn charge, and leaves the rail the moment the Starform is gone.',
          'Using it is a clean removal: nothing gains stats, nothing counts as bought, and Zenith does not re-create the token.',
        ],
      },
      {
        category: 'Balance',
        text: 'Collapse is now 2 random friendly Celestials (was 3), each gaining half the Starform’s stats rounded up. Corona Devotee now Collapses instead of Consuming; Nova Herald becomes a passive that adds 2 extra Collapse hits.',
        details: [
          'Corona Devotee: "Shout: Collapse your Starform." (gilded: each hit gains the full stats). Its old Consume is now what buying the token does.',
          'Nova Herald: "When you Collapse a Starform, it buffs 2 additional random Celestials." (gilded: 4). The extra hits can land on the same Celestial more than once. With two Celestials one can take three hits and the other one. Two Heralds add 4.',
          'A Collapse with a single Celestial gives it the one hit plus every extra; with none, the token still breaks and the stats go nowhere.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Starform pull animation now plays once per Collapse hit, so a Celestial hit twice pulls twice; a Star Destroyer removal plays nothing.',
      },
    ],
  },
  {
    date: '2026-09-12',
    label: 'Celestials: the Starform',
    changes: [
      {
        category: 'Balance',
        text: 'Corona Devotee, Nova Herald and Twin Star read shorter: "Consume your Starform", "Collapse your Starform" and "this does, too". Same effects.',
        details: [
          'Corona Devotee: "Shout: Consume your Starform." (gilded: "…for double its stats"). It still gains every stat the token had.',
          'Nova Herald: "Shout: Collapse your Starform." (gilded: "…each gains its full stats"). The Collapse keyword box beside the card explains the split.',
          'Twin Star: "Whenever your Starform gains stats, this does, too." (gilded: "this gains double").',
        ],
      },
      {
        category: 'Systems',
        text: 'Collapse now has its own keyword box beside the card, and so does the Starform. Hover a Celestial that names either and the side panel explains it.',
      },
      {
        category: 'Systems',
        text: 'The Starform has its own consume animation. A beam of starlight and a rush of particles fly from whatever is being consumed to whatever gains: the meal into the token, the token into Corona Devotee, and one pull to each of the three Celestials when Nova Herald collapses it.',
      },
      {
        category: 'Balance',
        text: 'Thymes and its Thymepiece are reworked: instead of banking time for next turn, using the Thymepiece makes every card in the Shop cost 1 less Gold for the next 8 seconds.',
        details: [
          'Thymepiece still costs 3 Gold to use and needs no target. Gilded Thymes: 2 less Gold, same 8 seconds.',
          'It applies to cards only: Shop minions, the spell slot and any spell offers in the row. Upgrading the Shop and refreshing cost what they always did. Prices never go below 0.',
          'The 8 seconds run on the turn clock, so anything that pauses the clock (a Discover, a Choose One, aiming) pauses the discount too. While it is active every Shop price shows the green discounted coin, and the Equipment slot counts it down ("−1 Gold · 6s").',
        ],
      },
      {
        category: 'Balance',
        text: 'Comet Conductor is now Neptus, and Orrery Artificer is now Cometius. Same cards, new names.',
      },
      {
        category: 'Balance',
        text: 'Lantern of Souls now reads "Give your Undead Aura +3 Attack." Same effect; the live text shows spell power on both stats (for example +3/+1).',
      },
      {
        category: 'Systems',
        text: 'Scaling spells now print their current value in place, in green, instead of adding a "Now +X/+Y" note at the end.',
        details: ['Stellar Chorus with two spells already cast reads "Give a minion +8/+8" in green rather than "+2/+2 … Now +8/+8". Patch Job and Crescendo follow the same rule.'],
      },
      {
        category: 'Balance',
        text: 'Set 3 Celestials: sixteen new minions, a new spell and a new Equipment built around the Starform. The Starform is a 1/1 Celestial token that lives in your Shop, grows from every shop buff and consume, and is cashed in by your Celestials.',
        details: [
          'The Starform sits in the Shop like any offer. Its Attack and Health are the counter, with no rules text. It survives every refresh in its own slot, keeps "this shop" buffs the others lose, and eats the right-most Shop minion when it is created into a full row. Buying it costs 0 Gold and simply dismisses it (that still counts as a minion bought).',
          'Star Seed (T1): Shout, create a Starform, or give the one you have +2/+2. Dawn Sentinel (T1): Taunt. Echo, a random friendly Celestial +2/+1.',
          'Stardust Peddler (T2): whenever you buy a minion, your Starform +1/+1. Wishing Star (T2): Shout AND Echo, this shop +2/+2.',
          'Accretion Warden (T3): Shout, your Starform consumes the highest-Tier Shop minion (ties go right). Shooting Star (T3): Flurry. Shout, this shop +3/+3 for each Shop spell you cast this turn. The card prints the live total. Eclipse Warden (T3): Avenge (3), get a Star Crash.',
          'Orbit Keeper (T4): End of Turn, Starform +2/+2. Start of Turn, create one if you have none. Corona Devotee (T4): Shout, consume your Starform and gain all its stats. Star Charter (T4): Shout, Discover a Celestial.',
          "Lens Grinder (T5): Equip Stellar Lens (2 Gold), this shop +10/+10. Lodestar (T5): Echo, a friendly Celestial gains this minion's stats. That means its full, undamaged stats.",
          'Twin Star (T6): whenever your Starform gains stats, this gains the same. Nova Herald (T6): Shout, collapse your Starform; 3 random friendly Celestials each gain half its stats (rounded up).',
          'Zenith (T7): whenever you cast a spell (Rubies too), your Starform +3/+3; when it collapses or is consumed, a new one appears with half its stats. Constellation Prime (T7): your Star Crashes land their +5/+7 on the chosen Celestial an extra time, and its Shout gets you 2 Star Crashes.',
          'Accretion (new T3 Celestial spell): your Starform consumes the highest-Health Shop minion, and you get a Star Crash either way.',
          'Star Crash can now be aimed at the Starform itself: it grows the token, and the second +5/+7 still lands on a random friendly minion on your board.',
          'Gilded readings double the numbers: +4/+4 (Star Seed, Wishing Star), +2/+2 per buy (Peddler), double the meal (Accretion Warden, Corona Devotee), +6/+6 per spell (Shooting Star, Zenith), +20/+20 (Stellar Lens), the full stats (Nova Herald, Zenith\'s rebirth), and two extra landings + 4 Star Crashes (Constellation Prime).',
        ],
      },
      {
        category: 'Systems',
        text: 'The Choose One window now shows the buffed numbers on a Choose One spell. With spell power up, each option prints in green exactly what it will grant.',
        details: [
          "Aspect's Blessing under +1/+1 spell power offers +4/+2 or +2/+4 in the window, not the printed +3/+1 / +1/+3.",
          "Apples' \"2 random friendly minions\" option shows its live value; its \"this shop +2/+4\" option stays as printed, because that buff never takes spell power.",
          'Crest of the Climb keeps its flat +4 Attack / +4 Health. It is designed not to scale.',
          'Minion Choose Ones (Battlecries) are unchanged: they never took spell power, so their options still print as authored.',
        ],
      },
      {
        category: 'Balance',
        text: 'Gathering Guide can no longer Discover a copy of itself.',
      },
      {
        category: 'Systems',
        text: "Standard Bearer's Rally now fires a beam of light to each minion it empowers, cascading one after another.",
      },
    ],
  },
  {
    date: '2026-09-11',
    changes: [
      {
        category: 'Systems',
        text: 'Shop prices now show every discount that the buy actually takes: Festival Treasurer\'s Spirit discount, Rune of Trade-In, Rune of Cadence and the Friends and Family Gift.',
        details: ['Festival Treasurer was working (the Spirit was charged less) but the coin never showed it, so it looked broken. The card now also says how much is banked: "Next Spirit: −N Gold".'],
      },
      {
        category: 'Balance',
        text: 'Comet Conductor now names the spell its Rally will copy once you have cast one this turn, the way Steward of Spells does.',
      },
      {
        category: 'Balance',
        text: 'Festival Keeper and Aspect track their progress in the corner counter (the same one Avenge uses) instead of in the card text.',
        details: ['Festival Keeper shows N/3 Spirits toward the next spell; Aspect shows N/3 triggers toward its next improvement. Aspect still prints its current buff live.'],
      },
      {
        category: 'Balance',
        text: 'Stellar Chorus: spell power now improves the per-spell bonus as well as the base, and the card in your hand shows the exact total it will grant.',
        details: ['With +1 spell power and two spells cast this turn it now grants (2+1) + 2 × (3+1) = +11/+11. Both printed numbers turn green when spell power applies, and the "Now +X/+Y" total appears on the hand card, not only in the shop.'],
      },
      {
        category: 'Balance',
        text: "Kaura L'roft's Equipment is now called Dual Rubetta's (was Dueling Rubetta's). Same effect, new name on the card and the Equipment.",
      },
      {
        category: 'Balance',
        text: 'Each Equipment can now be used once per turn on its own. Bonus charges are shared between all your Equipment and are spent first. They show in green.',
        details: [
          'Previously all your Equipment shared a single use per turn. Now every Equipment you hold has its own charge, so with two Equip minions on the board you can activate both each turn.',
          'Bonus charges (Equipment Charger’s Start of Turn grant, 2 when gilded) go into one shared pool that any Equipment can draw from. The pool is spent before an Equipment’s own charge.',
          'The number on an Equipment is its own remaining charge plus the shared pool. It turns green while the pool has charges in it, and drops back to plain for every Equipment the moment the pool is spent.',
        ],
      },
      {
        category: 'Balance',
        text: 'Brackus: continuing a saved run no longer re-arms his opening "locked until 70 Gold spent" condition on a later Discover.',
        details: [
          'After Save & Quit → Continue, the next card Brackus picked from any Discover could arrive locked until 70 Gold had been spent. The run-start lock was leaking back in on reload. Fixed: a resumed run keeps exactly the Discover state it was saved with.',
        ],
      },
      {
        category: 'Balance',
        text: 'Hawkus and Mineral Master now answer every extra Rally a multiplier adds. With Uron on your board, each fires twice per Rally, like Paragon already did.',
        details: [
          'Rally watchers ("whenever you trigger a Rally…") were split across two lists: the free-Rally list knew all three, the multiplier list knew only Paragon. One list now serves both, so a free Rally and an extra Rally reach the same cards.',
          'A Rally watcher that summons (Hawkus triggering an Echo) no longer fires a third time when the summoned body shifts it along the board.',
        ],
      },
      {
        category: 'Balance',
        text: 'Aspect Choreographer is now simply Aspect. Same card, shorter name.',
      },
      {
        category: 'Balance',
        text: 'Set 3: the Celestials return as eight new minions built around spells: Horizon Courier, Starpath Vendor, Gravestar Seer, Comet Conductor, Falling Star Herald, Crashborn Adept, Astral Spellcore and Orrery Artificer.',
        details: [
          'Horizon Courier (Tier 1, 1/1): Echo, get a random Shop spell.',
          'Starpath Vendor (Tier 2, 2/4): Shout, give your next Shop spell +2/+2.',
          'Gravestar Seer (Tier 3, 3/3, Celestial and Undead): whenever you cast a spell (Rubies included), this gains +4 Attack permanently.',
          'Comet Conductor (Tier 4, 4/5): Rally, get a copy of the first spell you cast this turn. Once per combat.',
          'Falling Star Herald (Tier 4, 4/6): Shout and Echo, get a Star Crash.',
          'Crashborn Adept (Tier 5, 5/8): the first time each turn you cast Star Crash on this, cast it on 2 other friendly Celestials.',
          'Astral Spellcore (Tier 6, 7/9): when you cast 3 Shop spells, give your Celestials +6/+6. Repeatable; only spells cast while it is on your board count, and its counter shows on the card like an Avenge counter.',
          'Orrery Artificer (Tier 6, 6/10): Equip Comet (4 Gold), your next spell casts 2 additional times.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3: Yazzus moves to Tier 7, matching his Set 2 tier. His stats and text are unchanged.',
      },
    ],
  },
  {
    date: '2026-09-10',
    changes: [
      {
        category: 'Balance',
        text: 'Runes and heroes are now tribe-gated. A rune that names a tribe on your board (your Dragons, a friendly Kobold) is only offered by the Forge in runs where that tribe is in play, and a hero whose power needs a tribe (Tiff needs Dragons, Flint needs Dwarves) is only offered, or adoptable through Mimic, Void and Power Shifter, in runs that rolled it.',
        details: [
          'Sixty-six runes carry a tribe now: every Dragon, Beast, Demon, Mech, Undead, Dwarf and Kobold rune, including the ones that hand you a tribe body (Kegheart, High King) and the Imp runes (Imps are Demons).',
          'The two Menagerie runes are offered whenever any of their five tribes is in the run.',
          'The hero picker now rolls the run first, so the heroes you are shown fit the tribes you are about to play.',
        ],
      },
      {
        category: 'Balance',
        text: 'Wording: "other" now always means a same-named copy can still be targeted, and "different" means no copy of that card can. Lieutenant Thane and Menagerie Mammoth read "different" to match what they already do.',
      },
      {
        category: 'Balance',
        text: 'Nine new Set 3 spells.',
        details: [
          "Aspect's Blessing (Tier 1) is a Choose One: a random minion in your hand gets +3/+1, or +1/+3.",
          'Rush Order (Tier 2, Dwarf) is a Choose One: get a random Dwarven Ale, or gain 3 Gold next turn.',
          'Shared Spirit (Tier 2): a random minion on your board and a random minion in your hand get +3/+2.',
          'Star Crash (Tier 3, Celestial): give a Celestial +5/+7; it also casts on a random friendly minion.',
          'Grave Robbery (Tier 3): destroy a friendly minion, get a random Shop spell.',
          'Hand Soap (Tier 4): the left-most minion in your hand gets +8/+8.',
          'Crescendo (Tier 6, Spirit): your minions get +1/+1 for each Spirit you played this turn.',
          'Stellar Chorus (Tier 4): give a minion +2/+2, improved by +3/+3 for each spell of any kind you cast this turn.',
          'Split Decision (Tier 5) is a Choose One: Discover a minion, or Discover a Shop spell.',
        ],
      },
      {
        category: 'Balance',
        text: 'Set 3 spell pool: nineteen spells left (the next-combat keyword spells among them) and seven tribe spells joined: Ruby Shipment, the Facetwright Choice, Veinstorm, Ruby Transfer, Lantern of Souls, Undead Army, On the House.',
        details: ['Spells are now tribe-gated: a Kobold, Dwarf or Undead spell is offered only when that tribe is one of the run tribes. Neutral spells and the Ales are always available.'],
      },
      {
        category: 'Balance',
        text: 'Adopting a hero power (Mimic, Void, Power Shifter) now runs the Gild check immediately. A held pair gilds the moment Midas Touch lands, and a gift card from the new power combines on arrival.',
      },
      {
        category: 'Balance',
        text: 'Rune of the Chipper Sticker and Rune of Refreshments now fire when you PLAY a Demon from hand or weld a Demon onto a Mech. They were only firing on token summons.',
      },
      {
        category: 'Balance',
        text: 'Summon from hand: if the board was full and the copy could not land, the hand card is no longer spent. The next summoner can still bring it out once there is room.',
      },
      {
        category: 'Balance',
        text: 'Rune of Attacking Gems now PLAYS real Rubies: Deepdelve Paragon multiplies them, Rune of Battle Refraction repeats them, Rune of Engraving Gems makes them permanent, Rune of the Spellstone counts them as casts, and they show the Ruby-landed effect.',
      },
      {
        category: 'Balance',
        text: 'Avenge timing, two fixes. A minion summoned by an Echo no longer counts the death that summoned it toward its own Avenge. A minion dying in the same clash as its allies no longer counts those deaths while it is dying.',
      },
      {
        category: 'Systems',
        text: 'Xerox reads "Summon an exact copy" (it always was one: gilding and progress ride along). Selfless Sentinel now says Ward, like every other card.',
      },
      {
        category: 'Systems',
        text: 'Shop stats now say where they came from. A bought minion lists each source separately (Rune of Reinvestment, Contract Butcher, Staff of Guel…), the Buffs panel itemizes them, and Rune of Reinvestment shows its running total on its badge, ticking live during combat.',
      },
      {
        category: 'Balance',
        text: 'Enigma now triggers on ANY consume by your minions, including Bob Blart at End of Turn and a Demon fed by Appetite Agent. It only fired when Enigma itself ate. Its shop buff plays the same effect as Contract Butcher.',
      },
      {
        category: 'Balance',
        text: 'Wolves Den (Tier 3 Undead/Beast) joins Set 3. Deathrattle, summon 3 Crypt Wolves.',
      },
      {
        category: 'Balance',
        text: 'A locked card in your hand (the Disco Dan Setlist, the Brackus Summit pick, an Hourglass Reserve) can no longer be summoned from hand by a Spirit or Rope Wrangler. It can still be buffed in hand, and Handbound Titan still reads its stats.',
      },
      {
        category: 'Balance',
        text: 'Mend: Armor set in the shop now lasts until damage removes it. It was silently reverting after one round in lobby runs.',
      },
      {
        category: 'Balance',
        text: 'Appetite Agent: the Demon you target now Consumes a RANDOM Shop minion, as printed. It always took the right-most one.',
      },
      {
        category: 'Balance',
        text: 'Bob Blart with Bottomless Banquet: the right-most Shop minion is eaten again. The bonus bite was shifting the row so Blart missed it.',
      },
      {
        category: 'Systems',
        text: 'A minion destroyed in the shop with Rise (Deathfibrillator, Cage Breaker) now plays its Echo first and rises on its own beat afterwards. Both landed in the same moment before, which read as rising before the Echo.',
      },
      {
        category: 'Systems',
        text: 'Opponent cards in combat now print the live values of their OWNER: Vaultkeeper, Chef Raag, Steward of Spells, Drunken Oaf, Runesnout Archivist, the Revelers, Runic Archivist, Spell Warden and more read as they did on the board of that player, instead of falling back to base text.',
      },
      {
        category: 'Balance',
        text: 'The Kindled Sprite on a served Spirit board now gains Attack for the Spirits its owner played that turn. It was fighting at zero.',
      },
      {
        category: 'Systems',
        text: 'The Revelers, Festival Luminary, Kindled Sprite and Nurturer now print their live value in the shop, on Discover and in combat, not only on your board and hand.',
      },
      {
        category: 'Systems',
        text: 'Shop rolls now weight each card by the copies left in the shared pool. A card down to its last copy is rarer in proportion; before, it was as likely as a full stack until it ran out.',
      },
      {
        category: 'Systems',
        text: 'Paragon now strikes each minion it empowers with a bolt of lightning when it triggers a Rally.',
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Spirits II',
    changes: [
      {
        category: 'Balance',
        text: 'The last seven Spirits, built around a new idea: summoning a minion FROM YOUR HAND. The card stays in your hand. A copy fights.',
        details: [
          'Summon from hand: the copy has the card\'s stats, keywords and gilding at that moment; the card stays in hand (greyed for the fight) and can be summoned only once per combat. Buffs it gains later never reach the copy.',
          'Tide Caller (Tier 5): Echo, summon the highest-Health minion from your hand. Dreaming Deep (Tier 7): the same, and the copy gets Ward.',
          'Seedling Spirit (Tier 2): Rally, summon a random Spirit from your hand.',
          'Handbound Titan (Tier 6): Start of Combat, gain the stats of the highest-Health minion in your hand, this combat.',
          'Flamebanner Marshal (Tier 6): Rally, 2 friendly Spirits gain the Attack of the highest-Attack minion in your hand, this combat.',
          'Hearth Whisperer (Tier 2): Taunt. Whenever it takes damage, a random minion in your hand gets +1/+2, permanently.',
          'Slumbering Colossus (Tier 4): while in your hand, every Spirit you play gives it +4/+4.',
        ],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Spirits I',
    changes: [
      {
        category: 'Balance',
        text: 'A new tribe for Set 3: Spirits. Seventeen arrive now: the Revelers you sell for a growing reward, and the Spirits that count how many you play.',
        details: [
          'Flame, Tide and Grove Reveler (Tiers 2, 2, 4): when you sell one, your Spirits get +X Attack (Flame), +X Health (Tide), or every minion gets +X/+X (Grove). X is shared by all three and goes up by one each time. A golden Reveler pays double.',
          'Revelator (Tier 5) and Spirit Artificer\'s Revelmaker (Tier 4 Equip, 2 Gold) hand you a random Reveler. Festival Treasurer (Tier 5): each Reveler you sell makes your next Spirit this turn 1 cheaper, up to 3. Grand Procession (Tier 7): the first Flame, Tide and Grove Reveler you sell each turn return a plain copy to your hand.',
          'Festival Luminary (Tier 6): Shout, 3 random Spirits get +1/+1 plus your Reveler bonus.',
          'Kindled Sprite (Tier 1): Rally, +1 Attack per Spirit played this turn. Nurturer (Tier 3): End of Turn, a random Spirit gets +3/+4, repeated for every Spirit played this turn.',
          'Festival Keeper (Tier 3): after every 3 Spirits you play, get a random spell (progress carries over). Aspect Choreographer (Tier 5): whenever you play a Spirit, 3 random Spirits get +1/+1, improving every 3 triggers. Forest Colossus (Tier 6): Start of Combat, your Spirits get +1/+1 for each Spirit played since it was played.',
          'Tidebud (Tier 1): Shout, a random Spirit on your board and one in your hand get +2 Health. Bondweaver Shaman (Tier 3): Equip Spiritbringer (2), a Spirit on your board and one in hand get +6/+6. Gathering Guide (Tier 4): Shout, if you control a Spirit, Discover a Spirit. Dreamcurrent Mystic (Tier 4): whenever you cast a Shop spell, a minion in your hand gets +4/+6.',
          'Every scaling Spirit prints its current number on the card. Spirits can also be a Practice tribe surge.',
        ],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Forsaken Mage + fixes',
    changes: [
      {
        category: 'Balance',
        text: 'Forsaken Mage now grows your Undead Aura when you cast ANY spell, not only Shop spells. Rubies, Tower Shields and Clues included.',
      },
      {
        category: 'Systems',
        text: 'Hovering a card in your hand no longer floats its referenced card high over the board. The preview sits level with the card.',
      },
      {
        category: 'Systems',
        text: 'Clue has its art, and the Set 3 Undead portraits picked up the latest masters.',
      },
      {
        category: 'Systems',
        text: 'Hovering Inspector Pell now previews a Clue at its current value, and Clue power shows in the buffs panel beside Ruby power.',
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Neutrals III',
    changes: [
      {
        category: 'Balance',
        text: 'The last three Set 3 Neutrals: Highway Hustler, Warband Recruiter and Equipment Charger. The Neutral roster is complete.',
        details: [
          'Highway Hustler (Tier 2, 2/3): Equip Whiplass-o (2), steal the highest-Tier minion in the Shop. A gilded Hustler steals two.',
          'Warband Recruiter (Tier 4, 4/5): Rally, summon a random Rally minion and get a copy of it. Works in combat and when a Rally is triggered in the shop.',
          'Equipment Charger (Tier 4, 6/2): Start of Turn, gain an Equipment charge for the turn. Golden gives two.',
        ],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Neutrals II',
    changes: [
      {
        category: 'Balance',
        text: 'Two more Set 3 Neutrals, each with a new kind of free hand spell: Defender hands out Tower Shields, Inspector Pell investigates for Clues.',
        details: [
          'Defender (Tier 2, 2/2): Shout, get 2 Tower Shields. A Tower Shield is a free spell: give a friendly minion +2/+1 and Taunt.',
          'Inspector Pell (Tier 3, 2/5): Equip Magnifying Glass (1), get 2 Clues. A Clue is a free spell: give a friendly minion +1/+1, then every Clue after it gives +1/+1 more.',
          'Tower Shields and Clues count as spells you cast, but they are not Shop spells: nothing copies them, and they take no spell power. The Set 3 Yazzus repeats them, as it does every targeted spell.',
        ],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Neutrals I',
    changes: [
      {
        category: 'Balance',
        text: 'The first of Set 3\'s Neutrals: Splitboon Adept, a Set 3 Yazzus, and Blaster returns from the archive, with fifteen returning Neutrals.',
        details: [
          'Splitboon Adept (Tier 3, 3/4): Choose One, give a friendly minion +6/+6, or give adjacent minions +3/+3.',
          "Yazzus (Set 3 only, Tier 6, 4/8): your targeted spells cast an additional time. That now includes Rubies. Set 2's Yazzus is unchanged.",
          'Blaster (Tier 4, 5/3) is back in Set 3: Taunt. Echo, deal 3 damage to all minions.',
          'Returning in Set 3: Cheap Date, Coppercoat Spellsword, Venom, Arena Heckler, Tauntbreaker, Wayfinder, Bellringer Voss, Black Belt Brian, Jensen & Fi, Sylus, Drakko, Chronos, Steward of Spells, Paragon, Mysterious Joker and Salvatore McKlusky.',
        ],
      },
      {
        category: 'Balance',
        text: 'Sylus the Reaper and Drakko the Drummer are now simply Sylus and Drakko, in every set.',
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Prismatic Pick',
    changes: [
      {
        category: 'Balance',
        text: 'Prismatic Pick\'s first option now lets you Discover a Choose One card instead of handing you a random one.',
        details: [
          "Prismatic Pick (Prismpick Artificer's Equipment): Choose One, Discover a Choose One card, or your next Choose One card this turn gains both effects. A gilded Pick opens the Discover twice.",
        ],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Undead',
    changes: [
      {
        category: 'Balance',
        text: 'Eleven new Undead join Set 3, alongside eleven returning Undead.',
        details: [
          'Rising Pup (Tier 1): Taunt, Rise.',
          'Noggin (Tier 2): Rise. Echo, a random friendly Undead gets +2/+2.',
          'Robinson (Tier 3): Equip Coffin Flop (2), Discover an Undead minion.',
          'Adeptus (Tier 3): Echo, your Shop spells get +1 Attack.',
          'EMS (Tier 4): Equip Deathfibrillator (2), give a target Undead Rise, then destroy it.',
          'Cage Breaker (Tier 4): Shout, destroy a friendly Undead to Discover an Undead.',
          'Revenant (Tier 5): after a friendly minion Rises, gains Ward and +7/+7.',
          'Rising Tide (Tier 5): when a friendly minion Rises, your minions on board and in hand get +4/+5.',
          'Squatimus (Tier 5): whenever a summoned minion does not fit, your minions get +2/+2 permanently.',
          'Warden Rodrick (Tier 5): Echo, summon a Spear Warden.',
          'Soul-Lantern Hierophant (Tier 6): Avenge (3), cast Lantern of Souls.',
          'Returning from Set 1: Deathswarmer, Spear Warden, Footman Captain, Mumi, Pillager, Soulsman, Deathsayer, Professor Greg, Sergey, Forsaken Mage and Anubis, Last Gate.',
        ],
      },
      { category: 'Balance', text: 'Deathswarmer is now a 0/3. Mumi moves to Tier 3 as a 5/2. Sergeant is renamed Sergey with new art. Anubis is now Anubis, Last Gate.' },
      { category: 'Balance', text: 'Rise now has watchers in both phases: a minion that Rises in the shop triggers Revenant and Rising Tide, and those gains are permanent.' },
      { category: 'Balance', text: 'Fixed: destroying a minion in the shop no longer fires the Echoes of your OTHER minions (a Footman Captain beside the victim was summoning a Footman).' },
      { category: 'Systems', text: 'A minion that Rises in the shop now plays out in beats: the keyword flash, the full death, then the reborn re-form on its return.' },
      { category: 'Balance', text: 'A risen minion is a fresh copy of the card: improvements it had grown (the Echo of Sergey) reset, and it comes back wearing your Auras (Spear Warden, Undead Aura).' },
      { category: 'Balance', text: 'Rising Tide is now Undead / Spirit. Spirit and Celestial are Set 3 tribes.' },
      { category: 'Balance', text: 'A minion with Rise keeps its slot while it dies: its Echo fires first, and on a full board an Echo summon overflows instead of taking that slot. The minion comes back.' },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Kobold tweaks',
    changes: [
      { category: 'Balance', text: 'Gem Bus has been retired from Set 3.' },
      { category: 'Balance', text: 'Splitpick Apprentice moves to Tier 3 as a 5/3 (was Tier 2, 2/3).' },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Set 3 Dwarves',
    changes: [
      {
        category: 'Balance',
        text: 'Eight new Dwarves join Set 3, alongside fourteen returning Dwarves and the Dwarven Ales.',
        details: [
          'Shift Broker (Tier 1): when you sell a minion, gains +1 Attack.',
          'Striker (Tier 2): End of Turn, gives its neighbours +1 Attack for each card you played this turn.',
          "Pourman (Tier 2): Equip Pourman's Keg (1), cast a random Dwarven Ale.",
          'Hank Pepe (Tier 3): when you play a Dwarf, three other Dwarves get +1/+1.',
          'Tromboneer (Tier 4): Echo, gain 3 Gold next turn, on top of the usual cap.',
          'Kneel (Tier 4): when a Dwarf gains Attack, gains +2 Health. Works in the shop and in combat.',
          "Thymes (Tier 6): Equip Thymepiece (3), 30 more seconds on next turn's timer.",
          'Tankerchief (Tier 7): when a Dwarf gains Attack, gains +1/+4.',
          'Returning from Set 2: Paymaster Pimm, Brunni, Coinfire Forewoman, Gangplank, Baby Gastrid, Blade Thrower, Broad-Axe Brakka, Billings, Doubletap Brewer, Edward Keg-hands, Kringle, Mountainbond, Lieutenant Thane and Tapkeeper.',
        ],
      },
      {
        category: 'Balance',
        text: 'Kringle (and Striker) now repeat their End of Turn once per card you played, as separate triggers.',
        details: ['Each repeat is its own buff, so anything that watches a Dwarf gaining Attack (Kneel, Tankerchief) reacts once per card played rather than once for the whole End of Turn.'],
      },
      {
        category: 'Systems',
        text: 'Striker and Kringle show the Attack they will actually hand out this End of Turn as you play cards.',
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Rune of Warding keeps its Engrave',
    changes: [
      {
        category: 'Balance',
        text: "Rune of Warding's tripled Health now carries back to the shop when the warded minion is Engraved.",
        details: ['A Dragon standing beside a Transcendant (or any Engraved minion) keeps the Health the rune gave it at Start of Combat, like every other combat gain. It was tripled for the fight and quietly lost afterwards.'],
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Bug Board round 2',
    changes: [
      { category: 'Balance', text: "Kindness's targeted Gifts now do what they say.", details: ["Unbridled Might (+2 Attack, then double), Ironclad Favor (Taunt + double Health), Champion's Regalia (Ward, Critical Strike, Flurry) and Parting Gifts were consuming the card without paying out."] },
      { category: 'Balance', text: 'A free Rally (Rune of Rallying, Backbeat, Hunting Bell) now triggers Rally watchers like Hawkus, Paragon and Mineral Master.', details: ['It already counted as a Rally for quests; now the cards that react to a Rally react to it too.'] },
      { category: 'Balance', text: 'Skybound Ascendant now transforms up to Tier 7 on every run, not just with Tier-7 access.', details: ['A Tier-6 neighbour becomes a Tier-7 minion; the card no longer prints "up to Tier 6" outside the Summit.'] },
      { category: 'Systems', text: 'Rope Wrangler no longer previews twice the cards it steals during End of Turn.', details: ['Any End-of-Turn effect that casts a spell showed its results doubled in the preview until the turn committed.'] },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Shout FX',
    changes: [
      {
        category: 'Systems',
        text: 'When a minion’s Shout fires, it now bursts with a new effect in place of the old medallion pulse. It plays in the shop as it’s played, and in combat when a card re-triggers another minion’s Shout.',
      },
    ],
  },
  {
    date: '2026-09-09',
    label: 'Tribe buff trails',
    changes: [
      {
        category: 'Systems',
        text: 'The ribbon that streams from a minion to an ally it buffs is now colored by the buffer’s tribe: green for Beasts, violet for Demons, gold for Dwarves, and so on.',
      },
    ],
  },
  {
    date: '2026-09-08',
    label: 'Ward Break FX',
    changes: [
      {
        category: 'Systems',
        text: 'Losing a Ward now bursts with a new effect, a hard spray of shards and a shockwave, whether it is consumed by a hit or lost when its bearer dies. The break sound is unchanged.',
      },
    ],
  },
  {
    date: '2026-09-08',
    label: 'Ward FX',
    changes: [
      {
        category: 'Systems',
        text: 'Gaining Ward now has a proper burst, a spray of shards and a ringing shockwave, whenever a minion gains it, in the shop as well as in combat.',
        details: [
          'The new effect plays every way a unit gains Ward mid-combat, and now also in the shop, where a Battlecry, Shout or rune granting Ward to one of your minions previously showed only the dome with no flourish.',
        ],
      },
    ],
  },
  {
    date: '2026-09-04',
    label: 'Effects frame cap',
    changes: [
      {
        category: 'Systems',
        text: 'Settings has a new Performance section with an effects frame cap: Display, 60, 120, 144, 240 or 360. It limits combat effects and card motion on high-refresh displays.',
        details: [
          'It caps combat effects and card motion only. The rest of the game still runs at your display’s refresh. To cap the whole game, use your GPU driver’s per-app frame limit.',
          'It cannot raise the rate above the refresh rate of your display, so options above it are shown dimmed and do nothing.',
          'Your choice is remembered between sessions.',
        ],
      },
    ],
  },
  {
    date: '2026-09-03',
    label: 'Standard Bearer',
    changes: [
      {
        category: 'Balance',
        text: 'Standard Bearer now triggers only when IT attacks, matching its "Rally:" text. It was mistakenly buffing every time any of your Rally minions attacked.',
        details: [
          'Bug fix: Standard Bearer had been acting like Paragon (a board-wide watcher), firing its +3/+3 spread on every friendly Rally, in both the shop and combat.',
          'It is a Rally minion, so its buff still fires each time Standard Bearer swings; it just no longer piggybacks on the Rallies of your other minions. Paragon is unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-03',
    changes: [
      {
        category: 'Systems',
        text: 'The golden burst behind combat damage numbers is back in the downloadable and itch.io builds. It had been missing there since it shipped, while showing correctly in development.',
      },
    ],
  },
  {
    date: '2026-09-02',
    label: 'New Buff FX',
    changes: [
      {
        category: 'Systems',
        text: 'The first three of the new buff effects are in: a gold shard-burst when a minion buffs itself, a ribbon trail when one minion buffs another, and a violet spray when your whole shop gets buffed.',
        details: [
          'Self-buff: when a minion buffs itself, in the shop, on a combat buff wave, or as it grows while being attacked, it bursts with a spray of gold shards and a ringing shockwave, right on the minion.',
          'Buff trail: when a minion buffs another, a ribbon now streams from the buffer to the minion it pumped, with a flick of shards at the source, and the stat count-up lands as the ribbon arrives.',
          'Shop buff: when the whole tavern is buffed (Demon Horse and friends), a wide violet spray now sweeps up across the shop. If you earn it mid-combat, it blooms on the swing alongside the +A/+H number.',
          'Cards with their own authored effect (Dragonflame, Karwind, Broodfire) keep it; the trail only plays where no card-specific effect exists.',
          'Buffs with no on-board source (spells, a fallen Echo, hero powers) and the board-wide tribe-aura wash are still awaiting their new effects.',
        ],
      },
    ],
  },
  {
    date: '2026-09-02',
    label: 'Bot Levels',
    changes: [
      {
        category: 'Systems',
        text: 'Practice bots now have ten difficulty levels instead of three, and the top levels field real utility minions.',
        details: [
          'Level 1 is the old Easy, level 3 the old Medium, level 5 the old Hard. Levels 2 and 4 sit between them.',
          'Levels 6–10 go past the old Hard: bigger boards, faster tier-ups, higher starting tiers, and heavier hits.',
          'From level 6, one to three bot minions each round are real cards with effects: Echoes that Ward allies or spray damage, Venomous, Cleave, Rally and more. Higher levels unlock nastier ones.',
          'Those utility minions use the bot board’s stats for that round, so they scale with the game. Venom stays at 1 Attack.',
          'Your saved Practice setup carries over: Easy, Medium and Hard become levels 1, 3 and 5.',
        ],
      },
    ],
  },
  {
    date: '2026-09-02',
    label: 'Buff FX',
    changes: [
      {
        category: 'Systems',
        text: 'The old buff flourishes are being retired to make way for new ones. When a minion is buffed in the shop or in combat, the stat numbers still tick up but the generic ribbon/glow no longer plays. New effects are on the way.',
        details: [
          'Removed the shop/combat “tendril” that reached from a buffer to the minion it pumped, and the “rain-down” version for buffs with no on-board source.',
          'Removed the gold self-buff burst a minion showed when it buffed itself, and the tribe-aura wave that washed across your board.',
          'Card-specific effects are untouched. Dragonflame, Karwind’s flame ring, Broodfire, the tavern Shout burst, and rune/quest reward ribbons all still play.',
          'The stat-badge count-up, the shop-buff number float, and every sound are unchanged.',
        ],
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Hero Select',
    changes: [
      {
        category: 'Systems',
        text: 'Hero select now shows each hero power’s Gold cost beside its name: (Cost: X), (Cost: Free), or (Passive).',
      },
      {
        category: 'Systems',
        text: 'A Main Menu button in the top-left of hero select takes you back to the title.',
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Reliquary Beats',
    changes: [
      {
        category: 'Systems',
        text: 'Rune of the Reliquary and Rune of the Crucible Choir now play each triggered minion as its own End-of-Turn beat.',
        details: [
          'Each Echo the Reliquary fires gets its own beat, left to right: the minion pulses, the Echo skull plays on it, and its summons or buffs land on that beat.',
          'The Crucible Choir plays its Shout minion, then its Echo minion, the same way.',
          'An Echo that does nothing in the shop no longer claims a beat, and the rune badge bursts once at the end instead of twice.',
        ],
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Repeated Shouts',
    changes: [
      {
        category: 'Systems',
        text: 'Shouts re-triggered in combat now play out one fire at a time. A Drakko-repeated Shout reads as three, not one.',
        details: [
          'When a minion re-triggers a Shout mid-fight (Dawnclaw, Ryme, Thunderous Sovereign, Chorus Drake, Embercrest and friends), each fire gets its own beat: the re-triggering minion pulses, the owner of the Shout blooms per fire, and each fire floats its own number in turn.',
          'An attack whose swing re-fires Shouts parks at the top of its wind-up while each fire plays out, one at a time with stats rolling per fire, then strikes.',
          'The Combat Log names each fire (Dawnclaw triggers the Shout of Wardkeeper), and the Procs tab lists them under a new Shout section with their count.',
        ],
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Frosted Glass',
    changes: [
      {
        category: 'Systems',
        text: 'Discover and Choose One now open over the same blurred, darkened backdrop as the hero-select screen.',
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Rubetta',
    changes: [
      {
        category: 'Systems',
        text: 'A Choose One minion now waits on the board while you pick, and glides back to your hand if you cancel.',
        details: [
          'Nothing is committed until you choose. Cancelling is still completely free.',
        ],
      },
      {
        category: 'Systems',
        text: 'A minion buffed as it attacks now shows its new stats BEFORE the swing goes out, instead of mid-lunge.',
      },
      {
        category: 'Systems',
        text: 'Everything a minion sets off by attacking now plays while it is still reared back, before the swing lands.',
        details: [
          'Spells cast from an attack, such as Flamebeat Drake and Warflame, resolve in the wind-up with their effects and stats.',
          'Rubies cast on an attack (Boulderdash) and hero-power grants (Gorun) now land their numbers there too.',
          'Previously the lunge finished first and the consequences played afterwards.',
        ],
      },
      {
        category: 'Balance',
        text: 'Gorun’s Blade Mastery now has its own effect and sound as it sharpens each swing.',
      },
      {
        category: 'Balance',
        text: 'Everything a minion sets off by attacking now fully resolves before its own attack lands.',
        details: [
          'A Rally that triggers an Echo, such as Echohorn or Deathsayer, plays out completely first, summons and all.',
          'A summoned minion that attacks immediately resolves its whole attack before the next one is summoned.',
          'If the attacker’s target dies to all that, the attacker simply settles: no damage dealt, and none taken back.',
        ],
      },
      {
        category: 'Systems',
        text: 'Each minion’s attack now gets its own moment, instead of sharing one with an attack that just happened.',
      },
      {
        category: 'Systems',
        text: 'Broodfire now sets its Dragons alight with its own effect and sound as it buffs them.',
      },
      {
        category: 'Systems',
        text: 'Dragonflame now plays its own effect and sound on every cast, wherever it was cast from.',
        details: [
          'From your hand, and from any minion that casts it mid-combat.',
          'A multicast Dragonflame shows one burst per cast, not one per play.',
        ],
      },
      {
        category: 'Balance',
        text: 'Standard Bearer now gives a minion of each type +3/+3 for the fight, instead of +2/+3 permanently.',
      },
      {
        category: 'Balance',
        text: 'Mirrorwing and Reflector now re-cast the whole spell, so they double your multicast instead of adding one cast.',
        details: [
          'A spell that was already casting 4 times now casts 8 on a Mirrorwing.',
          'Rune of Shared Reflection spreads full casts too.',
        ],
      },
      {
        category: 'Balance',
        text: 'Rune of Hoardflame and Rune of Dragon Breath now hand you their spell the moment you take them.',
        details: [
          'Previously the first copy did not arrive until the following turn.',
          'The every-turn repeat is unchanged.',
        ],
      },
      {
        category: 'Balance',
        text: "Kaura L'roft (Kobold, Tier 4): Equip Dueling Rubetta's, improve your Rubies, then cast a Ruby on your left and right-most Kobold.",
      },
      {
        category: 'Balance',
        text: 'Porkbelly settles when his Gemheart Golem kills the target, even if that target Rises.',
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Dealer',
    changes: [
      {
        category: 'Balance',
        text: 'Dealer starts watching for your first Choose One the moment she is played, instead of waiting for the next turn.',
        details: [
          'Each Dealer keeps her OWN tracker, so one bought after this turn’s first Choose One still pays for the next one.',
          'Two Dealers on board at the start of a turn is still one card’s worth. They were both waiting for the same first card.',
          'A Gilded Dealer carries two of her own, as her text says.',
        ],
      },
      {
        category: 'Balance',
        text: 'Runespark Channeler (Kobold, Tier 5): whenever you cast a Shop spell, cast a Ruby on adjacent minions.',
      },
      {
        category: 'Systems',
        text: 'The (Both) marker now plays on the inspect view too, when the card you are reading will take both halves.',
      },
    ],
  },
  {
    date: '2026-09-01',
    label: 'Rune Arrival',
    changes: [
      {
        category: 'Balance',
        text: 'Apples now prints what it will actually give: its "2 random friendly minions" half folds in your Spell Power.',
        details: [
          'Only the printed number was wrong. The buff itself always included Spell Power.',
          'Its other half (buffing this Shop) is flat by design and still prints its plain value.',
          'Apples also counts as a stat spell now, so Rune of Thrift discounts it.',
        ],
      },
      {
        category: 'Systems',
        text: 'Hovering a card that names a specific Ruby no longer also previews the plain Ruby, and a wide preview is centred instead of jammed against the left edge.',
      },
      {
        category: 'Systems',
        text: 'Stat numbers no longer dip to a wrong value (and flash red) while a Ruby lands in combat.',
        details: [
          'A minion buffed mid-fight could briefly show LESS than it had before the buff, then correct itself.',
          'The stats themselves were always right. Only the number on the badge was wrong, and only for a moment.',
        ],
      },
      {
        category: 'Systems',
        text: 'Picking a rune no longer blinks on its way to the centre, and the rune you chose now arrives in your tray with an effect of its own.',
        details: [
          'The chosen rune moves in one continuous motion. It used to flicker for a frame as the ceremony took over.',
          'Its badge stays empty while the ceremony plays, then the artwork pops in as the board comes back.',
          'The arrival has its own sound.',
        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Rune Sockets',
    changes: [
      {
        category: 'Systems',
        text: "During a fight, the opponent's runes now sit in three ornate sockets beside their portrait, always visible, so you can see how many runes they're carrying at a glance.",
        details: [
          'The three sockets always show; a rune the opponent owns fills its socket.',
        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Scouting Report',
    changes: [
      {
        category: 'Systems',
        text: 'Right-click OR left-click an opponent in the rail to open a bigger, reworked scouting report. Click away to close it.',
        details: [
          'It now shows their shop tier, gilded units (triples), the dominant tribe on their board with a count, three rune sockets, and a titled fight-history table.',
          'Each past fight shows the round, the foe’s portrait, WON/LOST, and the damage. Hover a rune to read what it does.',
          'Clicking a different opponent switches straight to their report; clicking anywhere outside closes it.',
        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'End of Turn',
    changes: [
      {
        category: 'Systems',
        text: 'Cards granted at End of Turn no longer flash at double their number before settling.',
        details: [
          'Most visible on Rope Wrangler, which can hand you five cards at once.',
          'Only the display was affected. You always received the right cards.',        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Reflector',
    changes: [
      {
        category: 'Balance',
        text: "Reflector's text now says it reacts to Rubies as well as Spells, which it always did.",
        details: [
          'Spells and Rubies share its once-per-turn trigger, so a Ruby landing first uses it up. That was invisible from a card that only mentioned Spells.',
          'No change to how the card behaves.',
        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Shop Capacity',
    changes: [
      {
        category: 'Balance',
        text: 'Rune of Open Enrollment no longer adds an extra Shop slot. It replaces an offer instead, so the Shop keeps its normal size.',
        details: [
          'It used to leave 7 minions in a 6-slot Shop.',
          'When the Shop happens to be short a card, it still simply fills the empty slot.',
          'The replaced minion goes back to the shared pool, exactly like a Refresh.',
        ],
      },
      {
        category: 'Systems',
        text: "Coppercoat Spellsword's art is re-cropped.",
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Save & Quit',
    changes: [
      {
        category: 'Systems',
        text: 'Saving and quitting mid-turn now returns you to the turn with the time you left it on, instead of restarting the round timer.',
        details: [
          'Quitting with 8 seconds left and pressing Continue used to hand back a full turn.',
          'The time was always saved correctly. It was being overwritten on the way back in.',        ],
      },
    ],
  },
  {
    date: '2026-08-31',
    label: 'Gemheart',
    changes: [
      {
        category: 'Systems',
        text: 'The Gemheart Golem has new artwork.',
        details: [
          'Every card that summons one shows the new picture. It is a single shared portrait, so the Golem looks the same wherever it comes from.',
          'Nothing about the Golem itself changed: same body, same stats, same Rubies.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Forge Facelift',
    changes: [
      {
        category: 'Systems',
        text: 'The Runeforge got a visual overhaul: an illustrated backdrop, a gold title plaque, and bigger, cleaner rune tablets.',
        details: [
          'A new forge illustration glows behind the panel.',
          'The stone banner became a gold plaque with a larger title; the Gold pill and rune tablets were resized and reseated.',
          'The anvil icon and the sigil medallion were retired from the forge for a cleaner read (the Compendium keeps the medallion).',        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'The Pulse',
    changes: [
      {
        category: 'Balance',
        text: "The Auctioneer's Pulse now has its own effect and sound, playing on the minion you call back.",
        details: [
          'A burst and a double shockwave land on the target minion, replacing the generic targeting spark.',
          'It comes with its own sound cue.',
          'No change to what the Pulse does. It still triggers a friendly minion’s Shout.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Replay Rail',
    changes: [
      {
        category: 'Systems',
        text: 'The round metrics beside a replay are simply always shown. The collapse arrow that slid away from your cursor is gone.',
        details: [
          'The arrow was pinned to the edge of the panel it opened, so pressing it moved it out from under the pointer.',
          'Gold, Acts and Tier per round are always visible now.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Replay Scrubbing',
    changes: [
      {
        category: 'Systems',
        text: 'The replay bar now covers ONE round at a time, so you can pick a round and scrub through it properly.',
        details: [
          'The timer shows your position within the round you are watching, not the whole game. On a long replay a single round used to be about forty pixels of bar.',
          'Pick the round from the rail on the left; the bar then belongs entirely to that round.',
          'Playback speed is a button with a menu (0.5x up to 5x) instead of a slider you had to drag onto the value you wanted.',
          'The whole bar is chunkier, and the scrub track is easier to grab.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Watching & Rolling',
    changes: [
      {
        category: 'Systems',
        text: 'Replays are for watching, so the board controls no longer respond to clicks. Card art no longer slides sideways when you roll.',
        details: [
          'End Turn, Freeze, Refresh and the rest are inert while a replay plays. They never did anything, but they used to press and play their sound, which read as broken.',
          'Cards can still be hovered and read while you watch.',
          'Shop cards used to grow slightly as they arrived, which dragged their art a few pixels to the left, most visibly on cards whose art sits off-centre. They now rise and fade without growing.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Replay Controls',
    changes: [
      {
        category: 'Systems',
        text: 'The replay bar can be dragged to scrub, shows how far through you are, and takes the keyboard. Playback speed now carries the shop timer with it.',
        details: [
          'Drag the bar to scrub, instead of clicking one spot at a time, with a handle showing where you are.',
          'An elapsed / total time readout sits beside it.',
          'Space plays and pauses, the arrow keys step a frame at a time, Home and End jump to either end.',
          'The shop countdown used to tick at normal speed whatever the playback speed, so a fast replay disagreed with its own clock. It now runs at the speed you are watching.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Replay Ceremony',
    changes: [
      {
        category: 'Systems',
        text: 'Watching a replay now shows the rune lock-in ceremony, the same as playing it does.',
        details: [
          'When a recorded player buys a rune, the chosen rune slides to centre, the gold frame clamps shut and the flash goes off. It used to just vanish from the forge.',
          'Replays recorded before today can still show it, unless the purchase was a duplicate rune, in which case the recording cannot say which one was picked and the ceremony is skipped.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Clean Entry',
    changes: [
      {
        category: 'Systems',
        text: 'Choosing a mode no longer flashes a game board on the way to the menu. Nothing is running until you actually start a run.',
        details: [
          'Pressing Practice showed the board for an instant before the options screen appeared. It no longer does, and the same gap on Play, Rift and Lobby is closed too.',
          'The board is not merely hidden before a run now. It is not running at all.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Practice Bots',
    changes: [
      {
        category: 'Systems',
        text: 'Practice bots now sit down with the same Resolve and Armor you do, instead of starting on little over half your health.',
        details: [
          'A bot table used to open at 18/17/16/15/14/13/12 against your 30, visible on the round-1 standings. Every seat now starts level with you.',
          'Bot games have not got longer: the bots hit each other harder to make up for the extra health, so a dominant run still finishes on the same clock.',
          'How hard bots hit YOU is unchanged on all three difficulties.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Foe Intel',
    changes: [
      {
        category: 'Systems',
        text: "Click your opponent's portrait in combat to see their run-wide Buffs Panel, the same window your own portrait opens.",
        details: [
          'Hovering the foe portrait shows the same prompt yours does; the panel drops down below their health pill, with an arrow cue underneath it.',
          "It lists the buffs their board actually brings to the fight: Spell power, Ruby power, and their tribe auras, read from the run that built it.",
          'Opponents with no run-wide buffs show no arrow or prompt, exactly like your own portrait.',
        ],
      },
    ],
  },
  {
    date: '2026-08-30',
    label: 'Gem Portal',
    changes: [
      {
        category: 'Systems',
        text: 'The combat curtain now erupts from the End Turn gem. The gem charges up, blooms the blue over the whole scene, then a sweep reveals the arena.',
        details: [
          'A short charge-up on the gem (motes spiraling in, a swelling flare) telegraphs the transition before it fires.',
          'The cover is a circle blooming out of the gem, trailed by stardust and swirling wisps along its edge; the reveal is a clean linear sweep (right-to-left into combat, left-to-right back to shop).',
          'Returning to shop, the End Combat gem drinks the scene back in. Motes and sparks stream into it as the blue closes.',
          'Smoother than before on big screens: the glow front was rebuilt to stay off the main thread.',
        ],
      },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Runeforge',
    changes: [
      {
        category: 'Systems',
        text: 'Locking in a rune now gets a short ceremony. The others clear away and your pick takes centre stage.',
        details: [
          'A gold frame closes onto your rune and a flash bursts out as it locks.',
          'The rune is yours the instant you click; the flourish plays over the top and needs no input.',
          'About a second and a half, then straight back to the board.',
        ],
      },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Equipment',
    changes: [
      {
        category: 'Systems',
        text: 'Gilding an Equip minion now announces the upgrade. The equip flourish plays again.',
        details: [
          'Playing a Gilded copy over the plain version upgrades what is in your slot, so it gets the same feedback a brand-new Equipment does.',
          'A second Gilded copy after that is silent. The slot is already at its best.',
        ],
      },
      {
        category: 'Systems',
        text: 'Your Equipment puffs out when you spend your last use for the turn.',
        details: [
          'Only when you actually run out. Spending one of two uses leaves the other and stays quiet.',
          'If something grants you an extra use, spending that one puffs again.',
        ],
      },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Kringle',
    changes: [
      {
        category: 'Systems',
        text: "Kringle's End of Turn buff now lands one hit per card you played, instead of a single lump.",
        details: [
          'Same stats as before. Five cards played is still +5/+10, it just arrives as five hits in a row.',
          'The more you played, the bigger the flurry.',
        ],
      },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Combat Controls',
    changes: [
      { category: 'Systems', text: 'The combat controls got a fresh look and tighter placement, and they now hold their spot on the board at any window size. That covers the Summary and End Combat pills and the Skip button.' },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Fixes',
    changes: [
      {
        category: 'Systems',
        text: 'A sheen sweeps the Equipment art whenever the slot shows a new one.',
        details: [
          'It plays on the first Equipment you get, and whenever you swap the slot to a different one.',
          'It stays quiet when you play another copy of an Equip minion you already have. The slot is showing the same thing.',
        ],
      },
      {
        category: 'Balance',
        text: 'Cards that arrive in your hand DURING a fight now trigger the minions that watch for them.',
        details: [
          'Gangplank and Kegheart Dwarf react the moment a card reaches your hand mid-combat, so the payout can help win the fight that earned it. Before, the stats only showed up back in the shop.',
          'A Ruby minted in combat counts as a card arriving, the same as it does in the shop.',
        ],
      },
      {
        category: 'Balance',
        text: "Sable: a Soulbound minion that gets tripled no longer breaks the bond.",
        details: [
          'The bond follows the minion into its golden copy, the way its buffs and progress already do.',
          'If BOTH bound minions merge into the same golden, the bond ends for the turn rather than binding that minion to itself.',
        ],
      },
    ],
  },
  {
    date: '2026-08-29',
    label: 'Combat Curtain',
    changes: [
      {
        category: 'Systems',
        text: 'Combat entrances got a full makeover: a blue curtain sweeps the board, announces NOW FACING with your opponent, and reveals both armies standing ready, then sweeps the other way back to the shop.',
        details: [
          "Ending your turn sweeps a dark-blue curtain across the whole board; your opponent's portrait and name are announced on it before the arena is revealed.",
          'Both armies are revealed already in position and hold a beat before the first attack.',
          'Returning to the shop plays the curtain in the opposite direction, with everything back in place when it clears.',
          "The fight screen is decluttered: the shop's Tier stone, Refresh crystal, Freeze gem and Gold coin step aside during combat and return with the shop.",
          "Your opponent's hero power now shows beside their portrait during the fight. Hover it to read what it does.",
          'Fights that end your run (or win you the lobby) skip the curtain and go straight to the results.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Equipment',
    changes: [
      {
        category: 'Balance',
        text: 'EQUIPMENT: some minions hand you a tool you can use every shop phase, for as long as they live.',
        details: [
          'An Equip minion grants its Equipment the moment you play it. The Equipment appears in its own slot beside your hero power.',
          'Using one costs Gold and spends your Equipment use for the turn. You get one use per turn, shared across every Equipment you hold.',
          'Your hero power is untouched: the two are spent separately, so holding an Equipment never costs you your power.',
          'Lose the minion and you lose its Equipment. Keep it and the Equipment comes back every turn.',
          'A Gilded Equip minion upgrades its Equipment, and holding two sources of the same one keeps the better version.',
        ],
      },
      {
        category: 'Balance',
        text: 'Alchemist Frank is a Tier 1 Neutral who equips the Bloodpot: give a friendly minion +3/+3.',
      },
      {
        category: 'Balance',
        text: 'Titan Sculptor is a Tier 6 Neutral who equips the Titan Hammer: SET a friendly minion to 50/50.',
        details: [
          'It sets, rather than adds. A smaller minion is raised to 50/50, and a bigger one is brought down to it.',
          'Gilded, the Hammer sets 100/100.',
        ],
      },
      {
        category: 'Systems',
        text: 'The Equipment slot fades in and out instead of popping.',
      },
      {
        category: 'Systems',
        text: 'The equip flourish now only plays when you actually equip something new.',
        details: [
          'Playing a second copy of an Equip minion is silent. You already hold that Equipment.',
          'The minion still counts: it keeps the Equipment alive, and a Gilded copy still upgrades it.',
        ],
      },
      {
        category: 'Systems',
        text: 'Holding more than one Equipment? Hover the slot and the others slide out to the right. Click one to switch.',
        details: [
          'Switching is free: it costs no Gold and no use, so you can change your mind before committing.',
          'Each option shows its icon, its name and what it costs right now.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Opponents Rail',
    changes: [
      {
        category: 'Systems',
        text: 'The opponents rail down the right edge got a full visual pass: a gilded backplate frame, warmer plaques, each opponent’s name on its own banner, and a shield icon on armor.',
        details: [
          'The next opponent you fight is lit brighter in place. A ring, glow and accent bar mark it, replacing the old “Next” label.',
          'A seat’s health now reads larger and bold, and sits in the same spot whether or not the seat has armor.',
          'The scouting card you open by hovering an opponent always stays fully on screen instead of being clipped at the edge.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Multipliers',
    changes: [
      {
        category: 'Balance',
        text: 'Trigger multipliers now say exactly how they combine. "Twice" multiplies, "additional" adds up.',
        details: [
          'Drakko the Drummer: "Your Shouts trigger twice." Two Drakkos are still twice. A multiplier does not stack with itself.',
          'Chronos: "Your End of Turn effects trigger twice." Same rule.',
          'Sylus the Reaper: "Your Echoes trigger 1 additional time." Every copy counts, so two Sylus mean three Echoes.',
          'Zyff and Uron read "an additional time", so they stack too. Two Urons now mean three triggers, where before the second did nothing.',
          'The two kinds combine. Drakko + Zyff means a Shout triggers FOUR times: Zyff adds a trigger, then Drakko doubles the total.',
          'Gilded Drakko and Chronos now read "three times".',
        ],
      },
      {
        category: 'Systems',
        text: 'Deaths and Echoes in the shop now animate, the same way they do in combat.',
        details: [
          'A minion destroyed in the shop plays the death dissolve; one that is rising plays its return instead.',
          'The Echo burst plays anytime an Echo triggers in the shop, from a destroy, a rune, or any card that triggers one.',
        ],
      },
      {
        category: 'Balance',
        text: 'Minions summoned by a shop Echo now arrive where the minion died, and can complete triples.',
        details: [
          "A destroyed minion's summons used to appear at the far right of your board instead of in its place.",
          'Funeral on Loan never checked for triples, so three of a kind could sit uncombined. It does now.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Destroy & Rise',
    changes: [
      {
        category: 'Balance',
        text: 'Rise now works in the shop. A minion destroyed there comes back, just as it would in combat.',
        details: [
          'Graverobber eating a minion with Rise no longer kills it outright: it returns at its base Attack with 1 Health, its Rise spent.',
          'Its Echo still resolves first, so if the Echo fills your board there is no room and the Rise is lost. It is the same rule combat uses.',
          'Funeral on Loan follows the same rule: discover a minion with Rise, play it this turn, and after its Echo it rises and stays on your board.',
        ],
      },
      {
        category: 'Systems',
        text: 'Destroying a minion in the shop now plays out instead of happening instantly.',
        details: [
          'The minion shows its death, and its Echo animation if it has one, on its own beat. They used to resolve in a single frame with nothing to see.',
          'Funeral on Loan now visibly places the borrowed minion on your board before its Echo and death play.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Choose One Flow',
    changes: [
      {
        category: 'Systems',
        text: 'Choose One now asks for your choice BEFORE you pick a target, clicking away cancels and returns the card to your hand, and a card that already does both effects says (Both) and skips the prompt.',
        details: [
          'Play the card, pick your side, then aim. The old flow made you aim first, which meant choosing after you had already committed.',
          'Nothing happens until the choice is settled: a Choose One minion waits in your hand until you pick, so it is never left on the board mid-decision.',
          'Click away from the options (or away while aiming) to cancel. The card comes straight back to your hand with nothing spent and nothing triggered.',
          "When every branch is already switched on, the card no longer asks a question with one answer. That covers a Gilded Orivax, or Facetwright's Choice and Veinbreaker with their runes. It reads (Both) and prints both effects, wherever you see it.",
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Choose One',
    changes: [
      {
        category: 'Balance',
        text: 'Apples now offers a board buff instead of a second shop buff, and its shop half got bigger.',
        details: [
          'Choose One: give this shop +2/+4 (was +1/+3), or give 2 random friendly minions +1/+1.',
          'The old "next shop +2/+4" option is gone. Both halves used to buff shops, which left the card with nothing to offer a board you already own.',
        ],
      },
      {
        category: 'Balance',
        text: 'Kringle now pays both ends of your Dwarf line.',
        details: [
          'End of Turn: gives your left AND right-most Dwarves +1/+2 for each card you played this turn (was the left-most Dwarf only).',
          'With a single Dwarf on board, that Dwarf is both ends and is buffed once.',
        ],
      },
      {
        category: 'Balance',
        text: 'Chef Gary Toast hits harder: +4/+4 per Dwarf played, up from +3/+3.',
      },
      {
        category: 'Systems',
        text: 'Six more Choose One cards now wear art for the branch you picked.',
        details: [
          "Runic Beetle, Veinbreaker, Coppercoat Spellsword, Crest of the Climb, Facetwright's Choice and Field Maneuvers each show their own second-option art once resolved.",
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Ruby Wording',
    changes: [
      {
        category: 'Systems',
        text: 'Rubies are now CAST, never "played". Every card and rune that hands out a Ruby says so the same way.',
        details: [
          '"Play a Ruby" now reads "Cast a Ruby" on 11 Kobold and Dwarf minions, 2 spells and 6 runes.',
          '"Played" now means one thing everywhere: a card leaving your hand. Rune of the Lapidary still reads "after you play 6 cards". That is a card play, not a Ruby.',
          'Wording only. No Ruby, card or rune changed what it does.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Rune Fix',
    changes: [
      { category: 'Balance', text: 'Rune of Summoning now gives the +2/+2 it promises. It was quietly paying half.', details: [
        'Every Shop spell you cast improves your Imp Aura by +2/+2, exactly as the rune reads.',
        'Rune of Mastery still doubles it, and a second copy still doubles it again.',
      ] },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Auras',
    changes: [
      {
        category: 'Systems',
        text: 'Buffs that follow a whole tribe around are now called Auras. They reach your board, your hand, the shop, and copies you pick up later. Same effects, clearer words.',
        details: [
          'A card that used to read "give your Beasts +8/+8 wherever they are" now reads "give your Beast Aura +8/+8".',
          'Eleven cards and runes were re-worded: Kennelmaster, Trophy Stalker, Grim, Armadiyo, Deathswarmer, Forsaken Mage, Lantern of Souls, Attachment Mechanic, Chorus Engine, Rune of Summoning and Rune of the Cinder Ledger.',
          'Quest rewards that grant one of these buffs read the same new way.',
          'Nothing about what they do changed. The numbers, targets and timing are untouched.',
        ],
      },
    ],
  },
  {
    date: '2026-08-28',
    label: 'Focusing on Runes',
    changes: [
      {
        category: 'Systems',
        text: 'Quests are out of the game for now while we focus on Runes.',
        details: [
          'No quest turns: turns 5 and 11 are ordinary Shop turns.',
          'The quest picker no longer appears, and no objectives are tracked.',
          'Runes are unaffected. The Runeforge still opens on turn 6, and the Epic Runeforge on turn 9.',
          'A run already in progress keeps the quest it was carrying, and it still completes and pays out.',
        ],
      },
      {
        category: 'Balance',
        text: 'Fi and Coran are temporarily out of the roster while they are redesigned.',
        details: [
          'Both are off the hero list in Play and in Practice.',
          'Their powers were built entirely around Quests, so they come back with the redesign.',
          'Neither can turn up through Mimic, the Void or Power Shifter either.',
        ],
      },
      {
        category: 'Balance',
        text: 'Henchmen are removed for now. No hero offers one.',
      },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Damage Splash',
    changes: [
      { category: 'Systems', text: 'Combat damage numbers now punch out on a golden burst that springs in with a bounce, each at a random tilt.' },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Combat Arena',
    changes: [
      {
        category: 'Systems',
        text: 'Combat now has its own board. A wipe of light sweeps across the table as the fight begins, and sweeps back when you return to the shop.',
        details: [
          'The shop board was also re-exported from the newest master, so the two boards match exactly.',
          'Returning to the shop plays the wipe in reverse.',
        ],
      },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Bug Board Round 1',
    changes: [
      { category: 'Balance', text: 'Great Pot now scales with your spell power, and its text shows the value it will actually give.', details: [
        'The +4/+4 it gives one minion of each type now adds your spell power, like every other stat-granting spell.',
        'Its printed number goes green and live once any spell power is up.',
      ] },
      { category: 'Systems', text: "Growth's improved value (from Mushy's rune) now shows everywhere, including the popup when hovering Mushy.", details: [
        'The hover popup and the mid-combat hand fly-in previously kept showing the base +1/+1 while the cast paid more.',
      ] },
      { category: 'Systems', text: 'The Refresh button now shows the real price of your next roll: a green 0 while Rune of Window Shopping is paying.', details: [
        'Free rolls from the rune also stay clickable when you have no Gold, matching what a roll actually costs.',
      ] },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Opponent Fidelity',
    changes: [
      {
        category: 'Balance',
        text: "Opponent boards now fight at full fidelity. Spell marks, grafted Echoes, and Ashen Heir's bank all carry into battle.",
        details: [
          'Parting Cry, Closed Casket and Soren’s Reclaim now work on opponent boards too. A served copy of a board fights with the same marks its owner paid for. Reclaim even destroys the exact minion its owner chose.',
          'An Echo gained in the shop (Echo Mimic, Grave Body, and friends) now actually fires when that minion dies in combat, yours and your opponents’.',
          'A copy summoned "without Echo" now stays Echo-less in combat as well, instead of quietly regaining it when the fight starts.',
          'Ashen Heir’s banked Imp stats now ride into battle: an Imp summoned mid-fight collects the bank. The bank itself stays with your Heir between fights.',
        ],
      },
    ],
  },
  {
    date: '2026-08-27',
    label: 'This Turn Rule',
    changes: [
      {
        category: 'Balance',
        text: "Effects that last \"this turn\" now correctly persist through that turn's combat. A turn runs from your shop through the fight that ends it.",
        details: [
          'Demand an Encore fixed: its extra Shout triggers now also apply to every Shout triggered in that turn\'s combat (they used to vanish when combat started).',
          'This is now the standing rule for all "this turn" effects. A sweep of every card, rune, gift and hero power that says "this turn" found Demand an Encore was the only one breaking it.',
        ],
      },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Combat Trigger Fixes',
    changes: [
      {
        category: 'Balance',
        text: 'Shouts triggered in combat now respect your Shout multipliers everywhere.',
        details: [
          'Parting Cry, Embercrest, Rune of Ancestral Roar, Rune of Shared Scripture and Rune of the War Chorus all fired a Shout exactly once, even with a "Battlecries fire 1 more time" minion on board. They now fire the extra times, just like Ryme, Dawnclaw, Thunderous Sovereign and Chorus Drake already did.',
        ],
      },
      {
        category: 'Balance',
        text: 'The Empty Graves quest reward now triggers Echoes at full strength.',
        details: [
          "The marked minion's \"Rally: trigger your leftmost Echo\" ignored every Echo multiplier (Sylus, Uron, Funeral Engine, first-Echo bonuses) and the marked minion's gilding. It now counts them all, like every other Echo trigger.",
          "The quest's reward text was also rewritten. It still described an older design.",
        ],
      },
      {
        category: 'Balance',
        text: 'A gilded Exgalloper now summons gilded copies of itself.',
        details: [
          "Its copies are exact copies without the Echo, so a gilded body's copies now carry the Gilded badge too, matching Mirrorhide Rhino.",
        ],
      },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Rune Duplicates',
    changes: [
      { category: 'Balance', text: 'Owning a second copy of a rune now always does something. Every duplicate stacks, pays again, or refunds you.', details: [
        "Recurring runes (Coffers, Flagship, Scales, the Deep, Seller's Market, …) fire once more per copy. Two Flagships give your Dwarves +4/+4 per Shop spell.",
        'Meter runes (Foundry, Returning Pack, the Vault, Golden Splinter, …) keep ONE meter but pay double at each trip. Two Returning Packs hand over 2 Beasts per 6 combat summons.',
        'Repeat runes (Wishbone, Shared Pour, the Conduit, Mastery, Corrupted Tome, …) add one more repetition per copy. Two Wishbones fire your Hero Power 3 times.',
        'One-shot runes (Small Fortune, Spare Parts, the Armory, the Altar, the Muster, Treasure Map) simply grant again. A second Treasure Map schedules its own payout.',
        'Start-of-Combat and combat-trigger runes (Rallying, Five Banners, Warding, the Underdog, Savagery, …) fire once per copy in every fight.',
        'Engine runes double their output where a doubling makes sense. Two Runes of Structure hand you 2 Shop spells per Attachment, two Contrabands smuggle 2 Ales / 2 Rubies, two Thrifts make stat spells cost 4 less.',
        "A duplicate that genuinely cannot stack, such as Twin Gilding, instead pays Gold equal to half the rune's cost (rounded up) plus a free refresh. Never a dead buy.",
        'The Runeforge stops offering runes you own whose duplicate would only pay that refund; Rune of Duplication can still reach them deliberately.',
      ] },
      { category: 'Balance', text: 'Rune of Held Strength reworked: now "Start of Combat: give your left and right-most minions the stats of the left-most minion card in your hand". It is a standing effect read fresh every fight, instead of a one-shot on purchase.' },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Load Screen Fix',
    changes: [
      { category: 'Systems', text: 'The loading bar now fills smoothly over the load, and the logo no longer jumps in size a beat after the screen appears.' },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Art Batch',
    changes: [
      { category: 'Systems', text: 'New illustrations: 7 more Gifts, the two Gift runes, and a new Aevor portrait.', details: [
        'Fast Track, Friends and Family, Grave Invitation, Parting Gifts, Second Calling, Special Delivery and Unbridled Might each get their art. 14 of the 15 Gifts are now illustrated.',
        'Happy Birthday and Merry Christmas wear their rune art in the Runeforge.',
        'Aevor has a brand-new portrait.',
      ] },
      { category: 'Systems', text: 'Stat pills now abbreviate at 100,000+ (101.1k, 10.6m, 405.1b) so late-game numbers stay readable. Anything up to 99,999 still shows in full.' },
    ],
  },
  {
    date: '2026-08-27',
    label: 'Bug Reporter',
    changes: [
      {
        category: 'Systems',
        text: 'You can now report a problem from the main menu too. Hit "Report a Problem" (or Ctrl+B) on the title screen to describe something you saw earlier, no run needed.',
        details: [
          'A menu report carries your description and build info. Use it to log something you spotted mid-game and wanted to write up later.',
        ],
      },
      {
        category: 'Systems',
        text: 'Press Ctrl+B any time during a run to report a problem. The game attaches the details automatically and the shop timer pauses while you type.',
        details: [
          'Describe what happened in your own words; the current turn and latest combat details ride along on their own.',
          'Reports send in the background and never interrupt play. Submitted while offline, a report is kept safe and sends when you reconnect.',
        ],
      },
    ],
  },
  {
    date: '2026-08-26',
    label: 'Rulebook rulings',
    changes: [
      { category: 'Balance', text: 'Six Echo and death-watcher minions now work in the Shop phase too. Anything that fires an Echo or destroys a minion during the Shop (Funeral on Loan, Ossuary Rite, Deathsayer and friends) now sets them off, instead of only combat.', details: [
        'Malphas: its Echo gives Shop minions +8/+8 when fired in the Shop.',
        'Runesnout Archivist: its Echo casts every remembered spell on your Beasts in the Shop.',
        'Scavvers: its Echo triggers an adjacent Rally in the Shop.',
        'Ashen Heir: an Imp destroyed in the Shop hands its stats to a living Imp, or to the next Imp you summon.',
        'Brood Matron: friends dying in the Shop breed Imps (still max 3 per turn).',
        'Echo Mimic: gains the Echo of a friendly minion that dies in the Shop.',
      ] },
      { category: 'Balance', text: 'Reflector now also reflects Rubies played on it during combat: one bonus Ruby spread to a random friendly minion, once per fight.' },
      { category: 'Balance', text: 'Veinstorm now folds your spell power into the Rubies it puts on the Shop, like every other stat-granting Shop spell.' },
      { category: 'Balance', text: 'Pack Leader’s text now says what it always did: it grows from Beasts played in the Shop while it’s on your board.' },
    ],
  },
  {
    date: '2026-08-26',
    label: 'Fixes',
    changes: [
      { category: 'Balance', text: 'Unused Shout charges no longer go to waste at combat. Rune of the War Drum and Warm Embers now carry an unspent charge into the fight.', details: [
        'Rune of the War Drum: if you didn’t play a Shout this shop, the first Shout that triggers during combat (a Parting Cry, Ryme, and friends) fires the extra times instead.',
        'Warm Embers’ banked double-charges work the same way: charges you didn’t spend in the shop double the next Shouts triggered in combat.',
        'Both still work exactly as before when you spend them in the shop. This only rescues charges that would have evaporated.',
      ] },
      { category: 'Balance', text: 'Pack Leader now counts the same Beasts for everyone. When your board is served as an opponent, its Pack Leader fights at full strength. An all-types minion you played was being missed.' },
      { category: 'Balance', text: 'A minion that counts as ALL types now genuinely triggers every type’s interactions.', details: [
        'Selling an all-types minion now triggers Voicekeeper (and the rest of the sell-a-type family).',
        'Effects that pick "a friendly minion of a type" can now pick an all-types minion.',
        'Rune of Trade-In discounts an all-types minion of the armed type.',
        'Pack Leader counts an all-types minion you played as a Beast.',
      ] },
      { category: 'Balance', text: 'Rune of Thrift actually works now. Every Shop spell that gives stats really is 2 Gold cheaper, Ales included, and the shown price matches what you pay.' },
      { category: 'Balance', text: 'Conductor now fires during combat. Anything that re-triggers its Shout mid-fight, such as a Parting Cry, Ryme, Dawnclaw or Rune of Shared Scripture, now buffs its neighbours for the full snowballed amount, instead of doing nothing.' },
      { category: 'Balance', text: 'Conductor’s card text now tracks what it will really give.', details: [
        'On your board and in combat it shows the buff it grants RIGHT NOW. It used to read one step high, as if you were about to play another copy.',
        'In the shop it still shows what playing it would grant.',
        'An opponent’s Conductor now shows the opponent’s number, and carries their full snowball into the fight.',
      ] },
      { category: 'Balance', text: 'Gangplank now triggers for every card that reaches your hand: bought Shop spells, minted Rubies, Discover picks, a full Buyout, and more. It was only counting a few of them.' },
      { category: 'Balance', text: 'Funeral on Loan: a borrowed Echo minion that summons now fits its summon into the slot the borrowed body leaves behind, instead of doing nothing on a full-looking board.' },
      { category: 'Balance', text: 'Rune of the Ornate Clock now MOVES your Epic Runeforge to next turn instead of also giving you the turn-9 one.' },
      { category: 'Balance', text: 'Kringle again shows its full grant. Its text was dropping the Health half the moment you played a card.' },
      { category: 'Balance', text: 'A shop buffed “for this turn” now sticks to the minion you buy.', details: [
        'Rune of the Merchant’s Chorus and Night Market Horror buff minions in the shop for the turn. Buying one used to pay only part of what the shop showed.',
        'The bought minion now arrives with the advertised stats and keeps them on the board.',
      ] },
    ],
  },
  {
    date: '2026-08-26',
    label: 'Gifts',
    changes: [
      { category: 'Balance', text: 'Gifts arrive: a new kind of free spell you are given rather than bought.', details: [
        'A Gift is handed to you by a rune or a hero, never sold in the Shop.',
        'Casting one counts as casting a spell, but a Gift is not a Shop Spell, so nothing can copy or repeat it.',
        'Fifteen to collect, from doubling a minion’s Health to robbing the whole Shop.',
      ] },
      { category: 'Balance', text: 'Kindness joins the roster. Great Presence Discovers a Gift every 4 turns.', details: [
        'Starts with 15 Armor.',
        'Every fourth turn, choose one Gift from three.',
      ] },
      { category: 'Balance', text: 'Happy Birthday (Basic) gives a random Gift right away, then another every 2 turns.' },
      { category: 'Balance', text: 'Merry Christmas (Epic) lets you Discover a Gift immediately, then again every Start of Turn.' },
      { category: 'Balance', text: 'Great Pot is a Tier 4 spell that gives a minion of each type +4/+4.' },
    ],
  },
  {
    date: '2026-08-25',
    label: 'Practice Bots',
    changes: [
      { category: 'Systems', text: 'Practice bot games are much shorter. Bots now tier up as the rounds go on, hit harder, and knock each other out instead of stalling in draws.', details: [
        'Bots move up tavern tiers over the game (faster on higher difficulties), so a lost round actually costs Resolve.',
        'Bot damage scales with difficulty. Easy hits softest, Hard hardest.',
        'Each bot now fields a slightly different board, so bot-vs-bot fights resolve instead of mirroring into draws.',
        'Bots start on less health than you, so the table thins out at a sensible pace.',
      ] },
    ],
  },
  {
    date: '2026-08-25',
    label: 'Fixes',
    changes: [
      { category: 'Balance', text: 'Resonance now works on Baby Gastrid. Re-firing its Shout buffs a random friendly Dwarf instead of doing nothing.' },
      { category: 'Balance', text: 'Aevor’s Tempest counter no longer shows a lock icon before it unlocks.' },
    ],
  },
  {
    date: '2026-08-25',
    label: 'Combat Damage',
    changes: [
      { category: 'Systems', text: 'Your Health now updates the moment combat ends, instead of staying at its old value until you return to the shop.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Load Screen',
    changes: [
      { category: 'Systems', text: 'New look for the load screen before the game opens: a larger logo on a deep-blue glow. Its loading bar now fills smoothly over three seconds before the menu appears.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Menu Polish',
    changes: [
      { category: 'Systems', text: 'Hero select now leads with the ASCENT logo at the top of the screen and a “Select Your Hero” prompt above the heroes.' },
      { category: 'Systems', text: 'Tidied the main-menu logo’s size and placement.' },
      { category: 'Systems', text: 'Added this Patch Notes screen: gameplay changes by date, opened from the title.' },
      { category: 'Systems', text: 'Title-screen button tooltips now use the game’s own styling instead of the plain browser tooltip.' },
      { category: 'Systems', text: 'Hero power and rune hover tooltips are 30% larger and easier to read.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Practice & Lobby Polish',
    changes: [
      { category: 'Systems', text: 'Fixed Practice bot games reporting the wrong placement. Beating the bots now correctly reads as 1st, and your finish reflects how many of the fights you won.' },
      { category: 'Systems', text: 'Practice bots now show real portrait icons and random player-style names instead of “Bot 1–7”.' },
      { category: 'Systems', text: 'When one player holds two seats in a lobby, the second reads with an adjective, such as “Sneaky Orangez”, instead of “Orangez (2)”.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Practice Options',
    changes: [
      { category: 'Systems', text: 'Practice now opens a setup screen. Pick your opponents (real players, or scaling bots with Easy / Medium / Hard), health (unlimited or normal elimination), shop-timer speed (1–4×), and an optional tribe surge.', details: [
        'Opponents: real players’ recorded warbands, or effectless bots that only grow in stats.',
        'Bot difficulty: Easy / Medium / Hard curves (only shown when Bots is chosen).',
        'Health: Unlimited (you can’t be eliminated) or Normal (real damage, last one standing).',
        'Time: 1–4× shop-timer speed.',
        'Tribe surge: doubles how often a chosen tribe’s cards appear.',
        'Everything is unrated, and your choices are remembered for next time.',
      ] },
      { category: 'Systems', text: 'Bots are simple, effectless opponents that only grow in stats round over round. They are a low-pressure way to practice the real game, at three difficulty curves.' },
      { category: 'Systems', text: 'Tribe surge doubles how often the chosen tribe’s cards turn up in your shop.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Patch Notes & Save Fix',
    changes: [
      { category: 'Systems', text: 'Patch Notes now has a “Detailed” toggle that expands every change into its full specifics.', details: [
        'Summary view shows the one-line headline for each change.',
        'Detailed view reveals the exact numbers and sub-parts beneath each one.',
      ] },
      { category: 'Systems', text: 'Save & Quit now brings you back with the exact time left on your turn, instead of resuming at 0 with the board locked.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Fibbsy & Hero Power Pills',
    changes: [
      { category: 'Balance', text: 'Fibbsy joins the roster. His power, Ruby Wealth, turns 1 Gold into 2 Rubies and can be used twice a turn.', details: [
        'Starts with 15 Armor.',
        'Ruby Wealth costs 1 Gold and mints 2 Rubies.',
        'Usable twice per turn, not once.',
      ] },
      { category: 'Balance', text: 'Brackus can no longer be handed out by Mimic or the Power Shifter spell. Adopting a start-of-game power mid-run did nothing.' },
      { category: 'Balance', text: 'Rune of Beastial Swarm now shows its current +X/+X value on its pill, not just the countdown to the next improve.' },
      { category: 'Balance', text: 'Fixed a bug where a minion summoned mid-combat (by Bullseye or Mammoth, say) could gain its Avenge immediately. Avenge now counts from the moment it arrives.', details: [
        'A summoned minion now starts its Avenge count at 0 instead of inheriting every friendly death that happened before it arrived.',
        'Affected any minion pulled into combat by another (Bullseye, Mammoth, and similar).',
      ] },
      { category: 'Systems', text: 'Hero power pills now show live trackers and current values during combat. Aevor’s kills, Gorun’s attack bonus, Cindara’s Avenge counter, and Vale’s per-type buff all tick as the fight happens.', details: [
        'Aevor: the kill count toward the next Tempest step ticks up as enemies fall.',
        'Gorun: the attack-bonus value and its progress to the next improve update mid-fight.',
        'Cindara: a live X/4 Avenge tracker toward the next Whelp.',
        'Vale: the per-type buff grows with each spell cast this game.',
      ] },
      { category: 'Systems', text: 'A hero’s second power (Void) now shows the full pills for cost, tracker and value, exactly like the main power.' },
      { category: 'Systems', text: 'Fibbsy’s power previews the Ruby it will mint on hover, at its current value.' },
    ],
  },
  {
    date: '2026-08-24',
    label: 'Tutorial & Save',
    changes: [
      { category: 'Systems', text: 'The Learn Ascent tutorial now goes up to Tier 6, teaches the rune system, and uses tier-accurate shops.', details: [
        'Tiers up all the way to 6 across the course.',
        'Shops only ever offer minions your current tier has unlocked, and the course explains that link.',
        'A Runeforge round introduces runes with clear direction.',
        'A spotlight now sits over the Tier-Up button when the step calls for it.',
      ] },
      { category: 'Systems', text: 'A prominent “Save & Quit” button leaves a run exactly where you left it, and the board is now snapshotted when the turn timer hits 0 so a crash resumes from that point.', details: [
        'Save & Quit sits as the primary button in the pause menu.',
        'The board is captured the moment the turn timer reaches 0, so an unexpected close resumes from there.',
      ] },
    ],
  },
  {
    date: '2026-08-23',
    label: 'Hero Batch',
    changes: [
      { category: 'Balance', text: 'Aevor joins the roster. Tempest unlocks after 15 kills, then buffs your flanks +4/+4 at end of turn, growing every 15 kills.', details: [
        'Starts with 16 Armor.',
        'Tempest stays locked until your minions have killed 15 enemies.',
        'Once unlocked, it grants your two flank minions +4/+4 at end of turn.',
        'The grant grows by +4/+4 for every further 15 kills.',
      ] },
      { category: 'Balance', text: 'Gorun joins the roster. Blade Mastery grants attackers +3 Attack, improving every 8 attacks.', details: [
        'Starts with 11 Armor.',
        'Your attacking minions get +3 Attack from the very first swing. No unlock.',
        'The bonus grows by +3 for every 8 attacks made.',
      ] },
      { category: 'Balance', text: 'Cindara joins the roster. Hoard summons a Whelp every 4 friendly deaths and improves your Whelps +2/+2.', details: [
        'Starts with 9 Armor.',
        'Every 4 friendly deaths in combat, summon a 1/1 Whelp that attacks immediately.',
        'Improving Whelps adds +2/+2, applied live to both existing and newly summoned Whelps.',
      ] },
      { category: 'Balance', text: 'Fi and Coran are temporarily in Practice only while their hero quests are reworked. They are marked “Not currently enabled in Play”.', details: [
        'Both remain fully playable in Practice.',
        'They cannot be handed out through a power Discover (Mimic / Void / Power Shifter) while pulled.',
      ] },
    ],
  },
  {
    date: '2026-08-22',
    label: 'Power Shifter & New Heroes',
    changes: [
      { category: 'Balance', text: 'Power Shifter is a Tier 5 spell that lets you Discover a brand-new hero power to replace your current one.' },
      { category: 'Balance', text: 'Rayse joins the roster: minions you summon in combat gain +2/+3 and Taunt.' },
      { category: 'Balance', text: 'Mimic joins the roster: Discover a hero power to wield each turn.' },
      { category: 'Balance', text: 'Void joins the roster: wield TWO hero powers for the rest of the run.' },
      { category: 'Balance', text: 'Cia is now Ayse: a new “Ace” reward suit, a 20% chance per card to be enchanted, enchantable spells, and enchanted cards possible from the first shop.', details: [
        'Renamed from Cia to Ayse, with a new "Ace" reward suit.',
        'Each shop card has a 20% chance to arrive enchanted.',
        'Spells can now be enchanted too.',
        'Enchanted cards can appear as early as the first shop.',
      ] },
      { category: 'Balance', text: 'Auctioneer’s hero power no longer waits until turn 3.' },
      { category: 'Balance', text: 'Rune of Rebirth now prints its granted Echo on the exact minion that received it.' },
      { category: 'Systems', text: 'The hero-select screen was redesigned, and Practice now uses the real hero cards: four across, two rows, alphabetical.' },
    ],
  },
  {
    date: '2026-08-21',
    label: 'Hero Quests & Runeforge',
    changes: [
      { category: 'Balance', text: 'Rune of the Wheel is now a standing aura on your shop, not a one-off buff each refresh.' },
      { category: 'Systems', text: 'A granted quest’s reward now shows beside its objective on the hero-power tooltip.' },
      { category: 'Systems', text: 'The hero-select board backdrop is heavily blurred so the cards read cleanly, plus more hero voice lines.' },
    ],
  },
  {
    date: '2026-08-20',
    label: 'The Runeforge',
    changes: [
      { category: 'Balance', text: '30 new runes and 16 rune-only minions arrive with the Runeforge batch.' },
      { category: 'Balance', text: 'Conductor is a snowballing minion that triggers on adjacent Shouts.' },
      { category: 'Balance', text: 'Oona doubles both stats again; Quillen counts as every type; several minions gained real tribes; Fresh Pages now Discovers on purchase.' },
      { category: 'Systems', text: 'The Hero Select Ceremony (pick presentation + explicit Start Game), a keyword-definition panel beside hovered cards, and minion medallion mechanic icons.' },
    ],
  },
  {
    date: '2026-08-19',
    label: 'Runes & Dragons',
    changes: [
      { category: 'Balance', text: '27 new runes, 6 rune reworks, and Might of Aeon.' },
      { category: 'Balance', text: 'A Dragon batch of 8 Dragons and 2 spells, plus the Standard Bearer minion.' },
      { category: 'Balance', text: '15 new minions and a set of rebalances; Beefy and Lantern Light no longer fizzle when cast in combat.' },
      { category: 'Systems', text: 'Rune triggers now burst on their badge, and the locked third rune slot shows chains.' },
    ],
  },
  {
    date: '2026-08-18',
    label: 'Balance Pass',
    changes: [
      { category: 'Balance', text: 'A broad Set 1 / Set 2 balance patch: stat tweaks, effect reworks, a new Gildmaster power, and rune tuning.' },
    ],
  },
];

/** Every note file in `./patch-notes/`, collected at build time. (The options must be an inline literal: Vite reads
 *  the call statically.) */
const FILES = import.meta.glob<{ default: PatchNoteFile }>('./patch-notes/*.ts', { eager: true });

/** Every note file, in file name order (the order `mergePatchNotes` uses). For the launcher's news tiles. */
export const PATCH_NOTE_FILES: PatchNoteFile[] = Object.entries(FILES)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([, mod]) => mod.default)
  .filter((f): f is PatchNoteFile => !!f && typeof f.date === 'string');

/** Merge note files into the archive: each joins its date's unlabeled block (file notes first, in file name
 *  order), a date with no block gets a new one, and the result stays newest first. Pure, for the tests. */
export function mergePatchNotes(archive: readonly PatchNote[], files: Readonly<Record<string, { default: PatchNoteFile }>>): PatchNote[] {
  const out = archive.map((n) => ({ ...n, changes: [...n.changes] }));
  const byDate = new Map<string, PatchNoteFile[]>();
  for (const [path, mod] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const f = mod.default;
    if (!f || typeof f.date !== 'string') throw new Error(`patch note file ${path} has no default patchNote(...) export`);
    byDate.set(f.date, [...(byDate.get(f.date) ?? []), f]);
  }
  for (const [date, notes] of byDate) {
    const changes = notes.map(({ category, text, details }) => ({ category, text, ...(details?.length ? { details } : {}) }));
    const block = out.find((n) => n.date === date && !n.label);
    if (block) block.changes.unshift(...changes);
    else out.push({ date, changes });
  }
  // Newest first; a stable sort keeps same-date blocks (a labeled patch beside the unlabeled one) in their order.
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Newest first: the archive plus every note file. */
export const PATCH_NOTES: PatchNote[] = mergePatchNotes(ARCHIVE, FILES);
