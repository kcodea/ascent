# Location pages for the ASCENT website: design

Date: 2026-12-14. Owner: Mike. Status: awaiting owner approval.

## Intent

Give each Location (what the game used to call a "set") its own page on projectascent.app. The top of the page is
that Location's painting with its name cast over it in large type. Below it is that Location's Compendium, which
anyone can browse without installing the game.

Why: the landing page sells the game's systems, but nothing on the site shows the cards themselves. A newcomer
deciding whether to download should be able to wander through the cards. A current player should be able to look a
card up and paste a link to it.

## Decisions the owner made

1. Audience: new visitors and current players, equally.
2. Two pages at launch: **The Outskirts** (`set2`) and **Cascades** (`set5`). Not Scrapyard, The Underbelly or
   Rune Barriers.
3. Each page carries the whole book, as the in-game Compendium has it: every tribe of the Location, Neutral,
   Spells, Gifts, Runes, Rune Rewards and Heroes, plus the Glossary and Rules views.
4. Every card, rune and hero is shown as a **picture of the real thing drawn by the game** (approach A below), not
   a re-implementation.
5. The page layout and the proposals in "Page behaviour" below, which the owner read and accepted as a whole
   ("nothing missing").

## Goals

- A visitor lands on `/cascades` or `/outskirts`, sees the painting and the name, scrolls, and is browsing cards
  within one screen.
- Everything on the page matches the game at the moment the pictures were last taken, and the page says when that
  was.
- A player can filter by category, tier, keyword and text, turn Duos cards on, open one card large, and copy a
  link that opens the same card for someone else.
- Adding a third Location later is a small data change, not a new build.

## Non-goals

- Guides. They are player-written and live on the game's server; the site is static.
- Golden (gilded) versions of cards. The in-game book has a toggle for them; the first version of these pages
  shows the regular card only. (My call, flagged to the owner.)
- Live values. Card text is the card's base text, as the book shows it from the title screen.
- Accounts, collection state, deck or board building, comments.
- Pages for the other three Locations.
- Automatic refresh. Pictures are retaken by a person running one command.

## Anti-goals (these would make it a failure even if it works)

- Showing a card, rune, tribe or keyword that belongs only to an unreleased Location (`set3`, `set4`) or that is
  archived. Only what a player at that Location can meet may appear: what `set2` / `set5` resolve to, plus the
  entries those link to (see "Calls made after the builder check", 1).
- Pictures that silently disagree with the game. Stale is acceptable; unlabelled stale is not.
- Slowing the landing page. Nothing from these pages may load on `/`.
- Breaking the wall between the site and the game's code (see Constraints).

## How the game does it today (what the builder is drawing from)

- A Location is a set: `packages/content/src/sets.ts`. `SETS[id].location` is the player-facing name
  (`setPlaceName`). `poolFor(setId)` and `duosPoolFor(setId)` resolve a set's cards. Cascades inherits The
  Outskirts' pool, drops fifteen cards, and adds its own. `runeOfferedIn(rune, setId)` decides a set's runes.
- The book is `packages/ui/src/MinionBook.tsx` (hosted by `partyHome/pages/PhCompendium.tsx`). Its left rail is
  `[...tribes, 'neutral', 'spells', 'gifts', 'runes', 'runeRewards', 'heroes']`. Membership helpers live beside it:
  `poolIds`, `rubyCardsFor` (Rubies appear under Spells), `runeRewardCardsFor` (`compendiumRewards.ts`),
  `isDuosOnly`, `GIFTS` / `DUOS_GIFTS`, `HEROES` from `@game/sim` minus archived heroes. Quests and Quest Rewards
  are no longer on the rail and are out of scope here.
- Its views are Cards, Glossary, Rules and Guides. The Glossary is derived per set and tribe scope; a glossary
  term filters the gallery to the cards it matches. Rules is `CompendiumRules.tsx`.
- The book's set picker (`CompendiumSetPicker`) exists only in dev builds (`compendiumSetPickerEnabled`). So the
  game's dev server can show any set's book; a production player sees only the live set.
- Rough sizes, measured 2026-12-14: The Outskirts 250 cards (273 with Duos) and 174 runes; Cascades 303 cards
  (326 with Duos) and 182 runes. The two share most of their cards and runes.
- Location paintings: `apps/web/public/locations/<outskirts|cascades>/flat.webp` (the un-layered painting).
- The site already drives the game's dev server with playwright-core and installed Chrome to record its clips:
  `apps/site/scripts/capture.mjs`. It runs the game as an offline guest with the network blocked.

## Approaches considered

- **A. Pictures of the real cards (chosen).** A tool opens the game, has it draw every entry with its own frame,
  badges and text, and saves each as an image. The site shows the images and keeps a data file beside them for
  search, filters and screen readers. Exact match with the game; a frame change is picked up by rerunning the
  tool. Costs: several hundred images, text inside an image cannot be selected, and a refresh is a manual step.
- **B. Cards rebuilt in the site's own HTML and CSS.** Lighter and selectable, but a second copy of the card
  design that drifts whenever the game's cards change (they changed the week before this was written).
- **C. Art tile with text beside it.** Simplest and lightest, but it no longer looks like the game, which is the
  thing the owner wants carried onto the site.

The owner picked A because the game's look is the point, and the site already records the game this way.

## What gets built

### 1. The export tool (dev tool, never ships)

One command, in the spirit of `capture.mjs`, that for each Location in a small list (`outskirts` → `set2`,
`cascades` → `set5`):

- Resolves exactly what that Location's book shows, per category, using the game's own membership rules above (not
  a re-derivation). Duos-only entries are included and marked.
- Has the game draw each entry the way the book's gallery does (same component, same size class, plated, full
  text) on a transparent background, and saves one image per entry.
- Writes a data file per Location, and the Glossary and Rules content as text.

Requirements:

- **Pictures are stored once per entry id and kind**, shared by both pages (most entries are on both).
- **A picture is rewritten only when the entry changed**, so a refresh does not churn hundreds of files in git.
  How "changed" is detected is the builder's call (for example a hash of the entry's definition plus a frame
  version).
- Image format, pixel size and quality are the builder's call, within: sharp at the gallery size on a 2x screen,
  sharp enough to read in the large view, and a target of roughly 40 KB or less per gallery image.
- The data file carries, per entry: id, kind (minion, spell, gift, rune, rune reward, hero), name, full text as
  plain text, tier, tribe or category, keywords, Duos-only flag, the ids of related entries (the same links the
  game's hover previews follow), and for Cascades whether the entry is absent from The Outskirts. It also carries
  the game version and the date it was generated.
- It must run with no backend and must not touch a real account, like the existing capture tool.
- Outputs are committed to the repo so CI and deploys need no game build.

### 2. The pages

- Addresses: `/cascades` and `/outskirts`, built as extra pages of the existing Vite multi-page site (the way
  `/ai`, `/terms` and `/privacy` are).
- One shared page shell and one shared script; a Location is a row of data (id, set, name, painting, tribes,
  optional status line). Adding a Location means adding a row and running the export.

Top of the page:

- The Location's painting fills the first screen's width, with the Location's name over it in the site's title
  face, large. The treatment should sit comfortably beside the landing page's top scene (same fonts, gold and
  navy tokens).
- The Outskirts shows one line under its name: "Not in the current rotation."
- A small bar over the painting: the ASCENT mark linking home, and links to the other Location and to AI USE.

The book:

- View switch: Cards, Glossary, Rules.
- Category rail on the left in the game's order: the Location's tribes, Neutral, Spells, Gifts, Runes, Rune
  Rewards, Heroes. On narrow screens it becomes a strip that scrolls sideways.
- Filters above the gallery: tier 1 to 7, keyword, a search box, a Duos switch, and on Cascades a "New" switch
  (entries The Outskirts does not have). Search follows the game's rule: plain text is a loose match on name and
  text, text in double quotes is a whole-word match.
- The page opens on the Location's first tribe, not on everything.
- Gallery of pictures, loaded as they scroll into view, each with reserved space so nothing jumps.
- Clicking or tapping an entry opens it large, with its name and text as real text beside it and its related
  entries as pictures that can be opened in turn. The address updates so the link reopens that entry. Esc, a close
  control and clicking outside close it.
- Glossary: the Location's terms and definitions as text. Choosing a term switches to Cards filtered to the
  entries it matches.
- Rules: the book's rules as text.
- A quiet line at the foot of the book: the game version and date the pictures were taken.

### 3. Getting there

- The landing page's top link row gains THE OUTSKIRTS and CASCADES beside AI USE: OUR PROMISE.
- Each Location page links to the other.
- Words on these pages go into the owner's copy doc ("ASCENT website copy") in a new section, and the site
  follows the doc, as everywhere else on the site.

## Calls made after the builder check

A fresh reviewer read this document as a builder. None of its questions needed the owner; these are my calls, each
flagged to the owner at hand-over.

1. **Related entries outside the lists.** An entry's related entries (the game's `relatedCardIds` /
   `relatedPickOneIds` links, for example a token a minion summons) are exported and pictured even when they sit in
   no rail category, because a player at that Location meets them through that card. They appear only in the
   large view, never in the gallery or in search results, and they can be opened and deep-linked. One hop is
   followed repeatedly until nothing new is found. The "nothing from outside" test asserts: every entry is in the
   Location's lists or reachable from one that is; no archived entry; nothing whose tribe is not one of the
   Location's tribes or neutral.
2. **Heroes.** The gallery picture is the book's own hero tile. The large view is that portrait with the hero's
   name, hero power name, power icon and power text as real text beside it. The power's name and text are part of
   the data and of search. The game's richer hero popup (facts, Ancient versions) is not reproduced.
3. **Copy.** The builder drafts the few lines of page copy, puts them in the owner's copy doc in a new section,
   and builds from the doc. The owner edits the doc afterwards, as on the rest of the site. No blocking wait.
4. **Glossary and Rules.** The Glossary is fixed to the whole Location (what the book shows from the title
   screen), not to the rail selection. Rules is exported as the game has it, one shared file for both pages, with
   no curation.
5. **Rune filters.** The Runes category keeps the book's own filters: the tribe pills (including Neutral) and the
   forge (Basic / Epic). The data carries each rune's tribes and forge. Tier filters are inert for Runes and
   Heroes, as in the game.
6. **Rail selection.** Multi-select, as in the game. The page opens with the Location's first tribe selected.
   Search scans the whole Location regardless of the rail, as in the game. The selection, filters and open entry
   are all reflected in the address.

## Constraints

- **The wall stays up.** Nothing under `apps/site` may import `@game/*` or reach into `packages/`
  (`apps/site/src/boundary.test.ts` scans the whole app, scripts included, and stays as it is). The export tool
  gets at the game through the running game page or from outside `apps/site`; the pages consume only the committed
  images and data.
- Site house rules, all test-enforced or standing: no `title=` tooltips; no inline `style` attributes in HTML; no
  literal colours outside `tokens.css`; animation only inside a `prefers-reduced-motion: no-preference` block; no
  bare `cursor: pointer`; no em dashes in copy; no raw exception text shown to visitors.
- Every image has a text alternative (the entry's name and text), and the whole book works from the keyboard.
- Pages must not scroll sideways at 390 px or 1920 px wide.
- Production deploys happen only on the owner's explicit go for that deploy. Previews are free.
- `main` changes only by PR, squash-merged after a green `verify`.

## Left to the builder

- Where the export tool lives and how it reaches the game's membership rules without breaking the wall.
- How entries are drawn in isolation (driving the real book in the dev server, or a small dev-only harness page in
  the game). If the game needs a dev-only hook for this, it goes in its own small PR and never ships to players.
- Image format, size, naming and folder layout; whether the large view uses a second, bigger image.
- Data file shape and whether it is fetched or built into the page.
- The exact look of the rail, filters and large view, within the site's existing tokens and components.
- Page titles, descriptions and share images (the painting is the obvious share image).
- Test design. At minimum: every entry in the data has its image on disk; no entry comes from outside `set2` /
  `set5`; the filters and the deep link behave; the landing page loads none of this.

## Risks worth naming

- **Repo weight.** Several hundred images, on the order of 20 to 30 MB, are added once; refreshes add only what
  changed if the "only when changed" rule holds.
- **Drawing entries headlessly.** The game lazy-loads gallery cells and decodes art asynchronously; a picture
  taken too early is blank. The tool must wait for each entry to be fully drawn and should fail loudly on a blank
  one.
- **The Outskirts is retired.** Its cards will drift from anything a new player can see in the game. The status
  line covers this; the owner chose to include it.
