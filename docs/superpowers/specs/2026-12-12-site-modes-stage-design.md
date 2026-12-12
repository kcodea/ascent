# Website: the modes section becomes a six-tab stage

Short design, for owner approval. Site only (`apps/site`); nothing in the game changes.

## Why

The last section of projectascent.app is titled "Other game modes" under an "And more" label and gives each of three
modes one small picture and one sentence. Owner, 2026-12-11: the modes "are so unique and deserve a more robust
description". He wants all six ways to play given equal weight: Versus, the two-against-two tag team, Ranked Duos,
Gauntlet, Live Games and Practice.

## Approaches considered

- **A. One stage, six tabs (chosen by the owner).** Tabs across the top; picking one swaps a large clip and its
  description. A full description per mode for one screen of page length, and it behaves differently from the feature
  sections above it. Cost: five modes are behind a click, softened by auto-advance.
- **B. A row per mode.** Everything visible, but six more screens of the same clip-and-text layout the page already
  uses five times.
- **C. Six richer cards.** Cheapest, but still reads as an afterthought, which is the problem being fixed.

## The design

**Heading.** Label "Choose your game", title "Six ways to play". (My wording; the owner can change it in the copy doc.)

**Tabs, in this order:** Versus, 2v2 Tag Team, Ranked Duos, Gauntlet, Live Games, Practice. Each tab is the mode's
name; the selected tab wears the gold edge the page already uses.

**Each panel holds:**

1. A 16:9 clip or still on the left (on top on a phone).
2. The mode's name and a one-line hook.
3. A paragraph of two or three sentences.
4. Three short facts.
5. A row of three quick stats: players, rated or unrated, live or at your own pace.

**Behaviour.**

- Clicking or tapping a tab shows its panel with a short fade. Left and right arrow keys move between tabs.
- The stage advances to the next tab every 7 seconds while it is on screen, and stops for good the first time the
  visitor clicks, taps, focuses or hovers it. No auto-advance for visitors who ask for reduced motion.
- On a phone the tabs are one row that swipes sideways.
- With scripts off, all six panels show stacked, so nothing is hidden.
- A clip plays only while its panel is the one showing.

**Draft copy.** Every claim below is from `docs/GAME-RULES.md` on `main`, 2026-12-12.

| Mode | Hook | Paragraph | Facts | Stats |
| --- | --- | --- | --- | --- |
| Versus | Your friends, live, in your own room. | Open a room and it stays open: play, rematch and swap seats without ever leaving. Go head to head, or seat three or four for a round robin where everyone fights everyone. | Up to 20 friends can watch from the stands. Every player shows as a card: wins are Attack, losses are Health. The host can add a twist: Freedom or Summit. | 2 to 4 players. Unrated. Live. |
| 2v2 Tag Team | Two boards a side. One fight. | Team up in a Versus room for a single tag-team fight each round. When your board falls, your teammate's steps in against whatever is left standing. | You each build your own board with your own Gold and hero. The second board arrives with its own Start of Combat. If the first board wins outright, the second flies in to add to the damage. | 4 players, 2 teams. Unrated. Live. |
| Ranked Duos | Climb the ladder as a team. | Flip the Ranked card to Duo, invite a friend and name your team. You share one team rating and one medal, and every game puts you against three other teams. | Your party stays together between games. All eight heroes at the table are different. Your team's progress shows after every game. | 2 players, 4 teams. Rated. Play with a friend. |
| Gauntlet | Ten rounds. One opponent. Survive. | Single-player stages, each a duel against one hand-built opponent whose board grows every round. You don't have to beat it, only outlast it. | Five stages so far, one for each tribe. The opponent gains runes in rounds 6 and 9. Clearing a stage unlocks the next. | 1 player. Unrated. At your own pace. |
| Live Games | Watch any ranked game as it happens. | Every ranked game in progress is listed, from the hero pick onward, with no delay. The hottest game is featured, and you can hop between games without leaving your seat. | Tabs for the hottest games, your friends, Ranked and Duos. Jump straight to a final two. Auto-follow keeps you on the best game running. | Any number watching. Live. |
| Practice | Try anything, risk nothing. | Sandbox Mode is a full game on your terms: choose the heroes, Health, turn length, tribes and the rank of the players you face. God Mode hands you 999 Gold, no clock and any card or rune on demand. | Unlimited Health if you want it. Face Bronze, Silver, Gold or Platinum boards. Test a build before you take it to Ranked. | 1 player. Unrated. At your own pace. |

After approval this copy goes into the "ASCENT website copy" doc, which stays the source for the site's words.

**Pictures and clips.**

- Reuse today's three stills (Versus, Duos, Gauntlet) so the section can ship.
- I can record new clips for Gauntlet and Practice (God Mode) with the existing recording rig, since they are
  single-player.
- Versus, 2v2 Tag Team, Ranked Duos and Live Games need several signed-in players on screen, which the rig cannot do
  and must not fake against the real servers. These start as stills. Open question for the owner: stage them himself
  and send screenshots or clips, or accept stills for now.

## Not in scope

- No change to any other section, the top of the page, or the game.
- No promise of browser or phone play, and nothing about modes that are not live (Unranked Trials, Cascades).
- No reward claims for watching Live Games.

## How it is checked

- Tests: six tabs and six panels, each tab wired to its panel for screen readers; one panel showing at a time once
  scripts run; arrow keys move the selection; auto-advance stops on interaction and never starts under reduced motion;
  every panel has a hook, a paragraph, three facts and three stats; no em dashes; the existing site rules (no inline
  styles, no colours outside the tokens, no `title=` tooltips).
- Preview at desktop and phone widths before anything goes to projectascent.app, which stays the owner's call.

## Changes after approval (owner, 2026-12-12)

- **Painted pictures, not clips.** Each mode gets one painted image that sums it up; the prompts are in the owner's
  Reference Art / Mode Art folder and `apps/site/scripts/build-mode-art.mjs` builds the site's files from them.
- **An arrow at each side of the stage** steps one mode back or on.
- **Live Games moved out of the stage** into "Every game on record", as a card under the medals. The stage has five
  tabs and its title is "Five ways to play".
