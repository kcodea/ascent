# Location Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `/cascades` and `/outskirts` to projectascent.app: the Location's painting and name on top, and below it that Location's whole Compendium, browsable, with every entry shown as a picture drawn by the game.

**Architecture:** A dev-only hook in the game (`?bookExport`) exposes what the book lists for a set and draws one entry at a time. A site script drives the game's dev server with playwright-core, saves one picture per entry plus one data file per Location, and commits them. The two pages are static: a shared shell, pure filter/search/URL modules, and a DOM view that reads only the committed data and pictures.

**Tech Stack:** Vite multi-page site (`apps/site`), TypeScript, Vitest + jsdom, playwright-core with installed Chrome, sharp. Game side: React in `packages/ui`, mounted from `apps/web`.

**Spec:** `docs/superpowers/specs/2026-12-14-site-location-pages-design.md` (owner-approved 2026-12-14). Read it first, including "Calls made after the builder check".

## Global Constraints

- Two Locations only: `outskirts` → `set2` ("The Outskirts"), `cascades` → `set5` ("Cascades").
- Nothing under `apps/site` may import `@game/*` or reach into `packages/`. `apps/site/src/boundary.test.ts` scans scripts too and stays unchanged. The quoted strings `'@game/'` and `'…packages/…'` must not appear in an import, `src`, `href` or `url()` anywhere in `apps/site`.
- The game-side hook is dev-only: every entry point is behind `import.meta.env.DEV`, so a player build contains none of it.
- Only what a player at that Location can meet may appear: entries in the Location's book lists, plus entries reachable from them through related links. No archived entry. No golden versions. No Guides.
- Site house rules: no `title=` attributes; no inline `style` attributes in HTML; no literal colours outside `apps/site/src/styles/tokens.css`; animation only inside `@media (prefers-reduced-motion: no-preference)`; no bare `cursor: pointer`; no em dashes in copy; no raw exception text shown to visitors.
- Every picture has a text alternative (name, then text). The whole book works from the keyboard.
- No sideways scroll at 390 px or 1920 px wide.
- The landing page (`/`) loads no book script, style, data or picture.
- The Outskirts shows exactly: `Not in the current rotation.` under its name.
- Never push to `main`; PR, green `verify`, squash-merge. Merging and any production deploy need the owner's explicit go. `npm run site:preview` is free.
- The export tool runs the game as an offline guest with the network blocked, as `apps/site/scripts/capture.mjs` does.
- Words on the pages are drafted into the owner's copy doc ("ASCENT website copy", Claude Docs project `ecd793da-1125-4c1b-a535-56b6fe99fa1c`, node `12724910-bf70`) and the site follows the doc.

## Review Focus

1. A search or filter combination that matches nothing: the gallery shows one plain line ("No entries match.") and the filters stay usable. Test in Task 6.
2. A link to an entry that no longer exists (`#e=card:gone`): the page opens normally with no large view and no error. Test in Task 7.
3. The data file fails to load (offline, 404): the book area shows "The Compendium could not be loaded. Reload the page to try again." and the painting and title still show. Test in Task 6.
4. A link to a Duos-only or linked-only entry while Duos is off or its category is not selected: the large view still opens; the gallery is not changed to suit it. Test in Task 7.
5. A picture that came out blank or half-drawn during export: the export fails loudly and names the entry, writing nothing for it. Test in Task 3.

## File Structure

Game (PR 1):

- `packages/ui/src/bookExport/bookContents.ts`: pure "what does the book list for this set" (moved out of `MinionBook.tsx`, which then calls it).
- `packages/ui/src/bookExport/bookExportData.ts`: turns book contents into the plain export shape.
- `packages/ui/src/bookExport/BookExportStage.tsx`: dev-only screen that draws one entry.
- `packages/ui/src/bookExport/*.test.ts(x)`.
- `packages/ui/src/index.ts`, `apps/web/src/main.tsx`: the dev-only mount.

Site (PR 2):

- `apps/site/scripts/gameServer.mjs`: `startServer` moved out of `capture.mjs`, shared.
- `apps/site/scripts/exportBook.mjs`: the export command.
- `apps/site/public/book/pics/<kind>/<id>.webp`, `apps/site/public/book/<location>.json`: committed outputs.
- `apps/site/src/book/types.ts`, `locations.ts`, `bookSearch.ts`, `bookFilter.ts`, `bookUrl.ts`, `bookData.ts`, `bookView.ts`, `bookInspect.ts`, `pictures.json` (draw-key ledger).
- `apps/site/src/location.ts`: the pages' entry script.
- `apps/site/src/styles/book.css`.
- `apps/site/cascades/index.html`, `apps/site/outskirts/index.html`.
- Modified: `apps/site/vite.config.ts`, `apps/site/src/artManifest.json`, `apps/site/index.html`, `apps/site/ai.html`, `apps/site/src/site.test.ts`, `apps/site/README.md`, `apps/site/package.json` / root `package.json` (script names).

## The shared data shape

Defined once in `apps/site/src/book/types.ts` (Task 3) and mirrored by the game hook (Task 2). Field names are fixed here so every task agrees.

```ts
export type LocationId = 'outskirts' | 'cascades';
export type BookKind = 'card' | 'rune' | 'hero';
/** Rail categories: a tribe id, or one of these. */
export type BookCat = string; // 'beast' | … | 'neutral' | 'spells' | 'gifts' | 'runes' | 'runeRewards' | 'heroes'

export interface BookEntry {
  key: string;            // `${kind}:${id}`, unique, used in links and as the picture path stem
  kind: BookKind;
  id: string;
  name: string;
  text: string;           // plain text, no markup
  cats: BookCat[];        // rail categories it is listed under; [] = reachable only through a related link
  tier?: number;          // cards only, 1..7
  tribes: string[];       // card: its tribe(s); rune: the tribes its filter pills use; hero: []
  terms: string[];        // glossary term ids it matches
  duos: boolean;          // Duos-only
  epic?: boolean;         // runes: forge (true = Epic, false = Basic)
  power?: { name: string; text: string }; // heroes
  related: string[];      // keys, in the game's order
  isNew?: boolean;        // cascades only: its key is absent from outskirts
  drawKey: string;        // changes when the picture would
  w: number; h: number;   // picture pixels
}
export interface BookGlossarySection { title: string; items: { id: string; term: string; def: string; filters: boolean }[] }
export interface BookFile {
  location: LocationId; setId: 'set2' | 'set5'; name: string;
  gameVersion: string; generatedAt: string; // ISO date
  cats: { id: BookCat; label: string }[];   // rail order
  entries: BookEntry[];
  glossary: BookGlossarySection[];
  rulesHtml: string;                        // only h3, h4, p, ul, ol, li, strong, em; no attributes
}
```

---

## PR 1: the game's dev-only export hook

Branch `feat/book-export-hook` off `origin/main`. Run `npm install` in the worktree first if `node_modules` is missing.

### Task 1: Pull "what the book lists" into a pure module

**Files:**
- Create: `packages/ui/src/bookExport/bookContents.ts`, `packages/ui/src/bookExport/bookContents.test.ts`
- Modify: `packages/ui/src/MinionBook.tsx` (the list-building `useMemo`s around lines 540-760 call the new function; no behaviour change)

**Interfaces:**
- Produces:

```ts
export interface BookContents {
  cats: { id: Category; label: string }[];           // rail order: tribes, neutral, spells, gifts, runes, runeRewards, heroes
  cards: { card: CardDef; cats: Category[] }[];      // every card the Cards view can list, with each category it is listed under
  runes: RuneDef[];
  heroes: HeroRow[];
}
export function bookContentsFor(setId: SetId, duos: boolean): BookContents;
```

`Category` and `HeroRow` are exported from `MinionBook.tsx` (export the existing types).

- [ ] **Step 1: Write the failing test** `bookContents.test.ts`:

```ts
it('lists set5 with its tribes first, then the fixed categories', () => {
  const c = bookContentsFor('set5', false);
  expect(c.cats.map((x) => x.id)).toEqual(['kobold', 'dragon', 'beast', 'demon', 'dwarf', 'neutral', 'spells', 'gifts', 'runes', 'runeRewards', 'heroes']);
});
it('never lists a card from outside the set, an archived card, or a quest-only token', () => {
  for (const set of ['set2', 'set5'] as const) {
    const allowed = new Set([...duosPoolFor(set).all.map((x) => x.id), ...GIFTS.map((g) => g.id), ...DUOS_GIFTS.map((g) => g.id), ...runeRewardCardsFor(set, true).map((x) => x.id), ...poolIds(set, true).rubies.map((x) => x.id), ...poolIds(set, true).evolutions.map((x) => x.id)]);
    for (const { card } of bookContentsFor(set, true).cards) expect(allowed.has(card.id), card.id).toBe(true);
  }
});
it('adds Duos-only cards only when asked', () => {
  const off = bookContentsFor('set5', false).cards.filter((x) => isDuosOnly(x.card));
  const on = bookContentsFor('set5', true).cards.filter((x) => isDuosOnly(x.card));
  expect(off).toHaveLength(0);
  expect(on.length).toBeGreaterThan(0);
});
it('offers only runes the set offers', () => {
  for (const r of bookContentsFor('set5', false).runes) expect(runeOfferedIn(r, 'set5')).toBe(true);
});
```

- [ ] **Step 2: Run** `npx vitest run packages/ui/src/bookExport/bookContents.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `bookContentsFor`** by MOVING the book's existing membership logic (pool ids, Rubies under Spells, gifts, rune rewards, the rune list the Runes tab shows from the title screen, the hero list the Heroes tab shows) out of the component into this function, unscoped by run (`browsingRun` false). Then make `MinionBook.tsx` build its lists from it. Do not re-derive a rule; move it.
- [ ] **Step 4: Run** the new test, then `npx vitest run packages/ui/src -t Compendium` and `npx vitest run packages/ui/src/compendium*.test.tsx packages/ui/src/hero-select/heroSelectCompendium.test.tsx`. Expected: all PASS (the existing book tests prove no behaviour change).
- [ ] **Step 5: Run** `npm run typecheck:web && npx eslint packages/ui/src/MinionBook.tsx packages/ui/src/bookExport`. Expected: clean.
- [ ] **Step 6: Commit** `refactor(ui): the Compendium's lists come from one pure function`.

### Task 2: The dev-only export hook and stage

**Files:**
- Create: `packages/ui/src/bookExport/bookExportData.ts`, `bookExportData.test.ts`, `BookExportStage.tsx`, `BookExportStage.test.tsx`
- Modify: `packages/ui/src/index.ts` (export `mountBookExport`), `apps/web/src/main.tsx` (dev-only branch)

**Interfaces:**
- Consumes: `bookContentsFor` (Task 1).
- Produces, for the site script, on `window.__bookExport` when the page is opened at `/?bookExport=1` in a dev build:

```ts
interface BookExportApi {
  data(setId: 'set2' | 'set5'): Omit<BookFile, 'location' | 'generatedAt'> ; // entries carry w: 0, h: 0, no isNew
  show(key: string): Promise<void>;   // draws that entry alone; resolves when fully drawn
}
```

and one DOM contract: the drawn entry is the only child of `#book-export-stage`, which has `data-ready="<key>"` once every image inside it has decoded, and the page background is transparent.

- [ ] **Step 1: Write the failing test** `bookExportData.test.ts`:

```ts
it('gives every entry a unique key and plain text', () => {
  const d = bookExportDataFor('set5');
  expect(new Set(d.entries.map((e) => e.key)).size).toBe(d.entries.length);
  for (const e of d.entries) { expect(e.text).not.toMatch(/[<{}]/); expect(e.name.length).toBeGreaterThan(0); }
});
it('includes Duos-only entries, marked', () => {
  expect(bookExportDataFor('set5').entries.some((e) => e.duos)).toBe(true);
});
it('follows related links until nothing new, as cats: [] entries', () => {
  const d = bookExportDataFor('set5'); const keys = new Set(d.entries.map((e) => e.key));
  for (const e of d.entries) for (const r of e.related) expect(keys.has(r), `${e.key} -> ${r}`).toBe(true);
  expect(d.entries.some((e) => e.cats.length === 0)).toBe(true);
});
it('keeps unreleased tribes out', () => {
  const ok = new Set(['kobold', 'dragon', 'beast', 'demon', 'dwarf', 'neutral']);
  for (const e of bookExportDataFor('set5').entries) for (const t of e.tribes) expect(ok.has(t), `${e.key} ${t}`).toBe(true);
});
it('gives heroes their power and runes their forge', () => {
  const d = bookExportDataFor('set2');
  expect(d.entries.filter((e) => e.kind === 'hero').every((e) => e.power && e.power.text.length > 0)).toBe(true);
  expect(d.entries.filter((e) => e.kind === 'rune').every((e) => typeof e.epic === 'boolean')).toBe(true);
});
it('reduces the rules to bare tags', () => {
  expect(bookExportDataFor('set2').rulesHtml).not.toMatch(/<(?!\/?(h3|h4|p|ul|ol|li|strong|em)>)/);
});
it('changes an entry drawKey when its definition changes', () => {
  expect(drawKeyOf({ a: 1 })).not.toBe(drawKeyOf({ a: 2 }));
});
```

If the tribe test fails because a linked entry genuinely carries another tribe, drop that entry and its link in the exporter (the spec's "nothing from outside" rule) and say so in the report.

- [ ] **Step 2: Run** it. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `bookExportDataFor(setId): Omit<BookFile, 'location' | 'generatedAt'>` and `drawKeyOf(value: unknown): string`** in `bookExportData.ts`. Decisions: `key` is `card:<id>` / `rune:<id>` / `hero:<id>`; `text` is the card's printed text flattened with the same helper the book uses for search; `terms` come from running each glossary row's `match` (export `GLOSSARY` from `MinionBook.tsx`); `filters` is whether the row has a `match`; rune `tribes` and `epic` are the fields the book's rune filter pills read; hero `power` is the hero's standard power name and text; `related` uses `relatedCardIds` then `relatedPickOneIds`; `rulesHtml` is `renderToStaticMarkup(<CompendiumRules />)` reduced to the allowed tags with attributes stripped; `gameVersion` is the version string the title screen shows; `drawKey` hashes the entry's view payload plus a module constant `BOOK_DRAW_VERSION = 1` (bump it when frame art changes).
- [ ] **Step 4: Write the failing test** `BookExportStage.test.tsx`: rendering the stage then calling `show('card:<a set5 id>')` leaves exactly one child in `#book-export-stage` and sets `data-ready` to that key; `show('card:nope')` rejects with a message naming the key.
- [ ] **Step 5: Implement `BookExportStage`** and `mountBookExport(root: HTMLElement): void`. The stage draws inside the book's own surface scope (`.book`, the class `compendium.css` keys the card tokens on) at the gallery's default size: a card as `BookCardCell` does (`<Card card={toView(def)} forceFull suppressPop plated />`, no Duos tag, no hover previews), a rune as the Runes tab does (`RuneCard`), a hero as `PhHeroTile` with no click handler. It sets `data-ready` only after every `<img>` inside has decoded and one further animation frame has passed. `mountBookExport` renders the stage and assigns `window.__bookExport`.
- [ ] **Step 6: Wire the mount** in `apps/web/src/main.tsx`: when `import.meta.env.DEV && new URLSearchParams(location.search).has('bookExport')`, dynamically import `mountBookExport` from `@game/ui` and call it INSTEAD of rendering `<Game />`; make `html` and `body` backgrounds transparent in that branch.
- [ ] **Step 7: Run** `npx vitest run packages/ui/src/bookExport && npm run typecheck && npm run lint && npm run build:web`. Expected: all PASS. Then confirm the player build has none of it: `grep -c "book-export-stage" apps/web/dist/assets/*.js` prints only zeros.
- [ ] **Step 8: Commit** `feat(ui): dev-only Compendium export hook (?bookExport)`, push, open PR 1. STOP: merging needs the owner's go. PR 2 branches from `origin/main` after it lands.

---

## PR 2: the export tool and the pages

Branch `feat/site-location-pages` off `origin/main` (after PR 1 merged).

### Task 3: The export command and its outputs

**Files:**
- Create: `apps/site/scripts/gameServer.mjs`, `apps/site/scripts/exportBook.mjs`, `apps/site/src/book/types.ts`, `apps/site/src/book/locations.ts`, `apps/site/src/book/pictures.json`, `apps/site/src/book/bookFiles.test.ts`
- Modify: `apps/site/scripts/capture.mjs` (import `startServer` from `gameServer.mjs`), `apps/site/package.json` and root `package.json` (script `site:book` → `node apps/site/scripts/exportBook.mjs`), `apps/site/README.md`
- Output (committed): `apps/site/public/book/pics/<kind>/<id>.webp`, `apps/site/public/book/outskirts.json`, `apps/site/public/book/cascades.json`

**Interfaces:**
- Consumes: `window.__bookExport` and the `#book-export-stage[data-ready]` contract (Task 2).
- Produces: the types in "The shared data shape"; `LOCATIONS` in `locations.ts`:

```ts
export const LOCATIONS: readonly { id: LocationId; setId: 'set2' | 'set5'; name: string; painting: string; status?: string }[] = [
  { id: 'outskirts', setId: 'set2', name: 'The Outskirts', painting: '/locations/outskirts.webp', status: 'Not in the current rotation.' },
  { id: 'cascades', setId: 'set5', name: 'Cascades', painting: '/locations/cascades.webp' },
];
export const picOf = (e: Pick<BookEntry, 'kind' | 'id'>): string => `/book/pics/${e.kind}/${e.id}.webp`;
```

- [ ] **Step 1: Write the failing test** `bookFiles.test.ts` (reads the committed files from disk):

```ts
for (const loc of LOCATIONS) describe(loc.id, () => {
  const file = JSON.parse(readFileSync(join(PUBLIC, 'book', `${loc.id}.json`), 'utf8')) as BookFile;
  it('has a picture on disk for every entry', () => { for (const e of file.entries) expect(existsSync(join(PUBLIC, picOf(e))), e.key).toBe(true); });
  it('has real picture sizes', () => { for (const e of file.entries) { expect(e.w).toBeGreaterThan(100); expect(e.h).toBeGreaterThan(100); } });
  it('resolves every related key', () => { const k = new Set(file.entries.map((e) => e.key)); for (const e of file.entries) for (const r of e.related) expect(k.has(r)).toBe(true); });
  it('names the set and a version', () => { expect(file.setId).toBe(loc.setId); expect(file.gameVersion).toMatch(/\d/); expect(Date.parse(file.generatedAt)).not.toBeNaN(); });
});
it('marks as new only what The Outskirts lacks', () => {
  const o = new Set(load('outskirts').entries.map((e) => e.key));
  for (const e of load('cascades').entries) expect(!!e.isNew, e.key).toBe(!o.has(e.key));
  expect(load('outskirts').entries.some((e) => e.isNew)).toBe(false);
});
it('keeps every gallery picture small', () => { /* every file under public/book/pics is <= 120 * 1024 bytes */ });
```

- [ ] **Step 2: Run** `npx vitest run apps/site/src/book/bookFiles.test.ts`. Expected: FAIL, files missing.
- [ ] **Step 3: Move `startServer`** (and `PORT`, `REPO`, `CHROME`) into `gameServer.mjs`; `capture.mjs` imports them. Run `npx vitest run apps/site` to confirm nothing else changed.
- [ ] **Step 4: Implement `exportBook.mjs`.** Usage: `node apps/site/scripts/exportBook.mjs [--all] [--only <key>]`. It starts the game server, launches Chrome through playwright-core with the same network block `capture.mjs` uses, opens `http://127.0.0.1:<PORT>/?bookExport=1` with `deviceScaleFactor: 2.5`, and calls `__bookExport.data` for `set2` and `set5`. For each distinct key: skip it when `pictures.json[key] === drawKey` and the file exists (unless `--all`); otherwise `show(key)`, wait for `#book-export-stage[data-ready="<key>"]`, take `locator.screenshot({ omitBackground: true })`, and encode with sharp to WebP (quality 80, resized to at most 720 px wide). **Blank check (Review Focus 5):** if fewer than 5% of the pixels are non-transparent, or the encoded file is under 3 KB, throw `Picture for <key> came out blank` and write nothing for that key. Then write `w`/`h` into the entries, set `isNew` on Cascades, write both JSON files (stable key order, 1-space indent, `generatedAt` = today's date only), update `pictures.json`, and delete pictures whose key no longer exists. No string in this file may spell an import of game code; set ids are plain strings passed to the page.
- [ ] **Step 5: Add a unit test for the blank check**: export the predicate `isBlank({ opaqueRatio, bytes }): boolean` from a small `apps/site/scripts/bookPicture.mjs` and test `isBlank({ opaqueRatio: 0.01, bytes: 9000 })` is true, `isBlank({ opaqueRatio: 0.4, bytes: 2000 })` is true, `isBlank({ opaqueRatio: 0.4, bytes: 30000 })` is false.
- [ ] **Step 6: Run the export** `npm run site:book`. Expected: it prints a count per Location and writes several hundred pictures. Open six of them (a minion, a spell, a Ruby, a rune, a hero, a linked token) and confirm each is fully drawn with a transparent surround.
- [ ] **Step 7: Run** `npx vitest run apps/site && npx tsc -p apps/site --noEmit`. Expected: PASS.
- [ ] **Step 8: Document** the command in `apps/site/README.md` (what it does, when to run it, `--all`, that it is run by hand before a publish).
- [ ] **Step 9: Commit** `feat(site): export the Compendium's pictures and data for The Outskirts and Cascades`.

### Task 4: Search, filter and address logic (pure)

**Files:**
- Create: `apps/site/src/book/bookSearch.ts`, `bookFilter.ts`, `bookUrl.ts`, and a `.test.ts` beside each

**Interfaces:**
- Produces:

```ts
export function makeSearchMatcher(raw: string): (text: string) => boolean;
export interface BookState {
  view: 'cards' | 'glossary' | 'rules';
  cats: string[];          // selected rail categories
  tiers: number[];         // [] = all
  term: string | null;     // glossary term id
  q: string;
  duos: boolean;
  onlyNew: boolean;
  runeTribes: string[];    // [] = all
  forge: 'all' | 'basic' | 'epic';
  open: string | null;     // entry key in the large view
}
export function defaultState(file: BookFile): BookState;        // view 'cards', cats [file.cats[0].id], everything else empty/off
export function visibleEntries(file: BookFile, s: BookState): BookEntry[];
export function toHash(s: BookState, file: BookFile): string;   // '' for the default state
export function fromHash(hash: string, file: BookFile): BookState;
```

- [ ] **Step 1: Write the failing tests.** `bookSearch.test.ts`: `makeSearchMatcher('Imp')('Improve')` true; `makeSearchMatcher('"Imp"')('Improve')` false; `makeSearchMatcher('"Imp"')('Imp King')` true; `makeSearchMatcher('  ')('x')` true; case is ignored. `bookFilter.test.ts`, over a small hand-built `BookFile`:
  - default state lists only the first category's entries, in file order;
  - an entry with `cats: []` is never listed, whatever is selected;
  - `duos: false` hides `duos: true` entries, `duos: true` adds them;
  - two selected categories list the union, each entry once;
  - `tiers: [2]` keeps tier-2 cards and is ignored for runes and heroes;
  - a non-empty `q` searches name and text (and a hero's power name and text) across ALL categories with `cats.length > 0`, ignoring the rail;
  - `term` keeps entries whose `terms` include it;
  - `onlyNew` keeps `isNew` entries;
  - with `cats: ['runes']`, `runeTribes: ['beast']` keeps runes whose `tribes` include it and `forge: 'epic'` keeps `epic === true`;
  - a combination that matches nothing returns `[]`.
  `bookUrl.test.ts`: `toHash(defaultState(f), f)` is `''`; `fromHash(toHash(s, f), f)` deep-equals `s` for a state using every field; `fromHash('#e=card:gone', f).open` is `null`; `fromHash('#c=nope,beast', f).cats` is `['beast']`; `fromHash('#garbage%%%', f)` equals `defaultState(f)`.
- [ ] **Step 2: Run** `npx vitest run apps/site/src/book`. Expected: the three new files FAIL.
- [ ] **Step 3: Implement the three modules.** Hash format: `#` then `&`-joined pairs, keys `v` (view), `c` (cats, comma list), `t` (tiers), `k` (term), `q` (URI-encoded), `d=1`, `n=1`, `rt` (rune tribes), `f` (forge), `e` (open key); omit any pair at its default. Unknown keys and unknown values are dropped silently.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(site): Compendium search, filter and address logic`.

### Task 5: The Location page shell

**Files:**
- Create: `apps/site/cascades/index.html`, `apps/site/outskirts/index.html`, `apps/site/src/location.ts`, `apps/site/src/styles/book.css`, `apps/site/src/location.test.ts`
- Modify: `apps/site/vite.config.ts` (inputs `cascades`, `outskirts`), `apps/site/src/artManifest.json` (`"locations/outskirts.webp"` ← `apps/web/public/locations/outskirts/flat.webp`, `"locations/cascades.webp"` ← `apps/web/public/locations/cascades/flat.webp`, each `{ "width": 1920, "format": "webp" }`), `apps/site/index.html` and `apps/site/ai.html` (top links), `apps/site/src/site.test.ts`

**Interfaces:**
- Consumes: `LOCATIONS` (Task 3).
- Produces: each page's markup contract, used by Tasks 6 and 7:

```html
<body class="page page--location" data-location="cascades">
  <header class="loc"> … <img class="loc__art"> <h1 class="loc__name">Cascades</h1> <p class="loc__status" hidden></p> … </header>
  <main class="book" data-book> <p class="book__note" data-book-note>Loading the Compendium.</p> </main>
  <dialog class="inspect" data-inspect></dialog>
  <script type="module" src="/src/location.ts"></script>
</body>
```

- [ ] **Step 1: Write the failing test** `location.test.ts`, for each of `LOCATIONS`: the page file exists; `body[data-location]` is its id; `h1.loc__name` text is its name; `img.loc__art` `src` is its painting, has empty `alt` and explicit `width`/`height`; `.loc__status` text equals `status` and is not `hidden` when there is one, and is `hidden` otherwise; the bar has a home link `a.page__home[href="/"]`, a link to the other Location, and a link to `/ai`; the page's script is `/src/location.ts` and it does not reference `/src/main.ts`; `<title>` is `<name> | ASCENT`; there is a canonical link to `https://projectascent.app/<id>`; no element has a `style` or `title` attribute. In `site.test.ts`, change the top-links test to expect hrefs `['/outskirts', '/cascades', '/ai']` with text `['The Outskirts', 'Cascades', 'AI Use: Our Promise']`, and add: `index.html` contains no `/book/` and no `location.ts`.
- [ ] **Step 2: Run** `npx vitest run apps/site/src/location.test.ts apps/site/src/site.test.ts`. Expected: FAIL.
- [ ] **Step 3: Build the two pages and the top of the page.** Follow `ai.html` for head and bar (`.page__bar`, `.page__home`, `.page__links`). The painting covers the header at full width (`object-fit: cover`, header height `min(72vh, 56.25vw)` with a 22rem floor); the name sits centred over it in the title face at `--fs-name`, white with the landing title's gold edge treatment reused from `sections.css`; a navy fade from the tokens at the header's foot leads into the book. The status line sits under the name in the eyebrow style. `location.ts` imports `tokens.css`, `base.css`, `sections.css` and `book.css` and, in this task, only reads `document.body.dataset.location`. Add both pages to `vite.config.ts` the way `ai` is listed, add the two paintings to `artManifest.json`, run `npm run sync-art --workspace apps/site`, and add the two links to the top rows of `index.html` and `ai.html`.
- [ ] **Step 4: Run** `npx vitest run apps/site && npx tsc -p apps/site --noEmit && npm run build --workspace apps/site`. Expected: PASS, and `dist/cascades/index.html` and `dist/outskirts/index.html` exist.
- [ ] **Step 5: Preview and look.** `npm run site:preview`, open `/cascades` and `/outskirts` at 1920 and 390 wide with playwright-core + installed Chrome; confirm no sideways scroll (`document.documentElement.scrollWidth <= innerWidth`) and read a screenshot of each.
- [ ] **Step 6: Commit** `feat(site): Location pages with painting and title`.

### Task 6: The book (rail, filters, gallery, Glossary, Rules)

**Files:**
- Create: `apps/site/src/book/bookData.ts`, `bookView.ts`, `bookView.test.ts`, `bookData.test.ts`
- Modify: `apps/site/src/location.ts`, `apps/site/src/styles/book.css`

**Interfaces:**
- Consumes: `BookFile`, `BookState`, `defaultState`, `visibleEntries`, `toHash`, `fromHash`, `picOf`.
- Produces:

```ts
export async function loadBook(id: LocationId, fetcher?: typeof fetch): Promise<BookFile>; // throws on a bad response or shape
export interface BookViewHandle { state(): BookState; set(patch: Partial<BookState>): void; }
export function mountBook(root: HTMLElement, file: BookFile, opts: { initial: BookState; onChange(s: BookState): void; onOpen(key: string): void }): BookViewHandle;
```

- [ ] **Step 1: Write the failing tests.** `bookData.test.ts`: `loadBook` requests `/book/cascades.json`; resolves the parsed file; rejects when `ok` is false; rejects when `entries` is not an array. `bookView.test.ts` (jsdom, hand-built file):
  - mounts a view switch with three buttons (Cards, Glossary, Rules), a rail with one toggle button per `file.cats` entry in order, each with `aria-pressed`;
  - the gallery holds one `button.book__cell[data-key]` per `visibleEntries` result, each containing an `img` with `loading="lazy"`, `decoding="async"`, `width`/`height` from the entry, `src` from `picOf`, and `alt` equal to `name + '. ' + text`;
  - clicking a rail button toggles it and re-lists; `onChange` receives the new state;
  - typing in the search box (after its debounce) lists matches from every category;
  - tier buttons toggle; they carry `aria-disabled="true"` when only Runes or only Heroes are selected;
  - the Duos switch and, only when `file.location === 'cascades'`, a New switch exist and filter;
  - with only Runes selected, a rune tribe pill row and a Basic / Epic control appear and filter;
  - **(Review Focus 1)** a state that matches nothing shows a single `p.book__empty` reading `No entries match.` and the filters remain in the DOM;
  - a live region (`aria-live="polite"`) announces the count, as `N entries`;
  - Glossary view lists every section title and term with its definition; a term with `filters: true` is a button that sets `{ view: 'cards', term: id }`; one with `filters: false` is plain text;
  - Rules view puts `file.rulesHtml` in `.book__rules`;
  - the foot line reads `Cards as of ASCENT <gameVersion>, <generatedAt>.`;
  - clicking a cell calls `onOpen` with its key;
  - no element has a `title` or `style` attribute.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement `bookData.ts` and `bookView.ts`.** Plain DOM, no framework. Re-list by rebuilding the gallery's children (a few hundred nodes at most). Search debounce 120 ms. The rail is a column on the left from 900 px wide, a sideways-scrolling strip below that. Gallery is a CSS grid, `repeat(auto-fill, minmax(11.5rem, 1fr))`, smaller minimum on phones; each cell reserves its space with `aspect-ratio` from the entry's `w`/`h`. Controls use the existing pill and gem styles and the site's cursor rule. Hover and focus lift a cell with `transform` only, inside the reduced-motion guard.
- [ ] **Step 4: Wire `location.ts`**: find the Location, `loadBook`, `mountBook` with `fromHash(location.hash, file)`, write `toHash` back with `history.replaceState` on change, and re-read on `hashchange`. **(Review Focus 3)** on a rejected load, set `[data-book-note]` to `The Compendium could not be loaded. Reload the page to try again.` and leave the header untouched; add a test for this in `location.test.ts` by exporting `startLocation(doc, fetcher)` from `location.ts`.
- [ ] **Step 5: Run** `npx vitest run apps/site && npx tsc -p apps/site --noEmit && npx eslint apps/site/src`. Expected: PASS.
- [ ] **Step 6: Preview and look** at both pages, 1920 and 390: first tribe showing, rail and filters usable, no sideways scroll, pictures sharp, Tab reaches every control in order. Confirm in the network log that `/` requests nothing under `/book/`.
- [ ] **Step 7: Commit** `feat(site): browsable Compendium on the Location pages`.

### Task 7: The large view and shareable links

**Files:**
- Create: `apps/site/src/book/bookInspect.ts`, `bookInspect.test.ts`
- Modify: `apps/site/src/location.ts`, `apps/site/src/styles/book.css`

**Interfaces:**
- Consumes: `BookFile`, `BookEntry`, `picOf`, the `dialog[data-inspect]` element, `BookViewHandle`.
- Produces: `export function mountInspect(dialog: HTMLDialogElement, file: BookFile, opts: { onClose(): void; onOpen(key: string): void }): { open(key: string): boolean; close(): void }` (`open` returns false for an unknown key).

- [ ] **Step 1: Write the failing test** `bookInspect.test.ts`:
  - `open('card:a')` fills the dialog with the entry's picture (same `alt` rule), an `h2` with its name, its text as paragraphs, a tier and tribe line for a card, the forge for a rune, and for a hero the power's name and text; then calls `showModal`;
  - related entries render as buttons with their pictures, in order; clicking one calls `onOpen` with that key;
  - a "Copy link" button writes `location.origin + location.pathname + '#e=<key>'` to the clipboard and changes its label to `Link copied` (and does nothing visible if the clipboard call rejects);
  - the close button, Esc (the dialog's `cancel` event) and a click on the backdrop each close it and call `onClose`; focus returns to the cell that opened it;
  - **(Review Focus 2)** `open('card:gone')` returns false, leaves the dialog closed, and throws nothing;
  - **(Review Focus 4)** with a state where Duos is off, `open` of a `duos: true` entry and of a `cats: []` entry both succeed.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement `bookInspect.ts`** on the native `<dialog>` (focus trap and Esc come with it). Layout: picture left at up to 22.5rem wide, words right; stacked on phones. Related entries in a row under the words.
- [ ] **Step 4: Wire it in `location.ts`**: `onOpen` sets `state.open` (so the address gains `e=<key>`), `onClose` clears it, and on load or `hashchange` a state with `open` set opens the dialog. Opening never changes the rail, filters or view. Add to `location.test.ts`: starting at `#e=card:gone` mounts the book with no open dialog and the hash is rewritten without `e`.
- [ ] **Step 5: Run** `npx vitest run apps/site && npx tsc -p apps/site --noEmit && npx eslint apps/site/src`. Expected: PASS.
- [ ] **Step 6: Preview and look**: open a minion, a rune, a hero and a linked token; follow a related entry; copy a link, open it in a fresh tab and confirm the same entry opens; check 390 wide.
- [ ] **Step 7: Commit** `feat(site): open an entry large and link straight to it`.

### Task 8: Copy doc, page details, records, PR

**Files:**
- Modify: `apps/site/cascades/index.html`, `apps/site/outskirts/index.html` (description, share tags using the painting), `apps/site/README.md`
- Create: `docs/devlog/2026-12-14-site-location-pages.md`

- [ ] **Step 1: Add a "Location pages" section** to the owner's copy doc listing every visible string as built: the two top links, each page's title and status line, the view names, rail labels, filter labels, `No entries match.`, the load-failure line, the foot line pattern, `Copy link` / `Link copied`, and each page's description. Insert it after the "Links at the top of the page" section; change nothing else in the doc.
- [ ] **Step 2: Add** `meta name="description"`, `og:title`, `og:description`, `og:image` (the painting, absolute URL), `og:url` and `twitter:card` to both pages, matching how `index.html` does it. Extend `location.test.ts` to assert them.
- [ ] **Step 3: Write the devlog entry**: what shipped, the dev hook, the `site:book` command and when to rerun it, and that pictures are hand-refreshed.
- [ ] **Step 4: Full check.** `npm run typecheck && npm run lint && npm test && npm run build:web` and `npx vitest run apps/site`. Expected: all green. Report the numbers.
- [ ] **Step 5: Final preview pass** at 1920 and 390 on both pages plus `/` and `/ai` (top links present, landing unchanged otherwise). Record the preview URL.
- [ ] **Step 6: Commit, push, open PR 2.** STOP: merging and publishing each need the owner's go.

## Self-review notes

- Spec coverage: painting and title (Task 5); every category, Duos, tiers, keyword, search (Tasks 1-4, 6); rune filters (2, 4, 6); Glossary and Rules (2, 6); pictures from the game, stored once, rewritten only when changed (2, 3); related entries and deep links (2, 7); "New" on Cascades (3, 4, 6); status line (5); version line (6); getting there and copy doc (5, 8); the wall and the landing page untouched (constraints, tests in 5 and 6). Golden cards and Guides are out by the spec.
- The rail's "keyword" filter is the glossary term (`term`), chosen from the Glossary view as in the game; there is no separate keyword dropdown.
