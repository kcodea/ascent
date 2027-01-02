import { RosslerRuleText } from './rossler/RosslerFaces'; // Rossler's face words are hover terms (owner 2026-12-03)
import { Fragment, lazy, memo, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { keyLabelOf } from './keybinds/keybinds';
import { inRunTribes, type CardDef, type Tribe } from '@game/core';
import { pendingSetId } from './locationReveal/pendingLocation';
import { CARD_INDEX, CORE_SHARD_INDEX, shardCardText, CORE_BOOK_CARDS, DUOS_WHISPERS, EPIC_RUNES, GIFTS, QUEST_DEFS, RUNES, SETS, setListName, setPlaceName, activeSet, liveSets, duosPoolFor, gatedIn, poolFor, runeOfferedIn, type SetId } from '@game/content';
import { questRewardCardsFor, runeRewardCardsFor } from './compendiumRewards';
import { HEROES, chooseBothActive, coreOf, isArchivedHero, rubyStatBonus, type RunState } from '@game/sim';
import { Card, inspectViewOf, type CardView } from './Card';
import { chooseBothText } from './cardText';
import { rubyLiveText } from './instView';
import { relatedCardIds, relatedPickOneIds } from './cardRefs';
import { equipmentViewsFor } from './refViews';
import { QuestCard } from './QuestCard';
import { RuneCard } from './RuneCard';
import { CompendiumSetPicker, type SetPickerOption } from './CompendiumSetPicker';
import { CompendiumGuides } from './guides/CompendiumGuides';
import { guidesFor } from './guides/guides';
import { loadGuides, ownsMine, useGuides, type GuidesTab } from './guides/guidesStore';
import { artFor, heroArt, heroPowerArt, heroThumb, runeArt } from './art';
import { Icon } from './Icon';
import { MECHANICS, toMechInput } from './mechanics';
import { mechMedallionSrc } from './mechMedallion';
import { GLOSSARY_SECTIONS, KEYWORD_GLOSSARY, type KeywordDef } from './keywordGlossary';
import { detectCardKeywords } from './detectCardKeywords';
import { isPreRun, useGame } from './store';
import { CompendiumRules } from './CompendiumRules';
import { LazyCell, LazyRootProvider, eagerCellCount } from './bookLazy';
import rulesQuestionArt from './rules-question.png';
import { usePartyHome } from './partyHome/partyHomeFlag';
import { touchUi } from './touchUi';
import { lastTouchWasTap } from './touchInput';
import { openRuneInspect } from './runeInspectStore';
import { usePhLayer } from './partyHome/shell/usePhLayer';
import { HeroInspectCard, heroPowerFacts } from './HeroInspectCard';
import { HeroAncients, lastPickedAncient, rememberAncient, stepAncient } from './HeroAncients';
import type { AncientId } from '@game/sim';
import './compendium.css';

/** The app shell's Compendium page (party home prototype, DEV only; lazy and null in production, like the top nav). Loading
 *  the module registers the page with the shell's route; the mount itself renders nothing. */
const PhCompendiumMount = lazy(() => import('./partyHome/pages/PhCompendium').then((m) => ({ default: m.PhCompendiumMount })));
/** In a game and at hero select the book is the QUICK one (R-COMPENDIUM-QUICK-01); the full page is the menus', and one press away. */
const QuickBook = lazy(() => import('./quickBook/QuickBook').then((m) => ({ default: m.QuickBook })));
/** The same page as an overlay over a match (switch on, in a game). */
const PhCompendiumOverlay = lazy(() => import('./partyHome/pages/PhCompendium').then((m) => ({ default: m.PhCompendiumOverlay })));

/** Evolution units — non-buyable tokens a minion ascends/transforms into (Spirit Pup → Spirit Worgen,
 *  Tara → Taragosa). Detected from the SOURCE cards actually in the given set's pool (ascend targets +
 *  `spellCastTransform` destinations), so the Compendium can show these "secret" payoff forms even though they
 *  never appear in the shop.
 *
 *  Scanning the set's pool rather than the global `CARD_INDEX` is load-bearing: the index is set-agnostic by
 *  design (id→def needs no set), so the old global walk leaked every set's evolution targets into every other
 *  set — Spirit Worgen showed up under a Set-2 run's Beasts even though Spirit Pup, the only card that can
 *  transform into it, isn't in Set 2 at all (owner report 2026-07-24). An evolution form is in scope exactly
 *  when the card that evolves into it is. */
const evolutionCardsFor = (buyable: readonly CardDef[]): CardDef[] => {
  const ids = new Set<string>();
  for (const c of buyable) {
    if (c.ascendInto) ids.add(c.ascendInto);
    for (const e of c.effects) {
      if (e.do === 'spellCastTransform' && typeof e.params?.into === 'string') ids.add(e.params.into);
    }
  }
  return [...ids].map((id) => CARD_INDEX[id]).filter((c): c is CardDef => !!c);
};

// Quest-reward and rune-reward cards are SET-SCOPED: see `compendiumRewards.ts` (owner report 2026-10-26, a
// Set-1-only rune's Reconfigurator listed in a Set-2 book). The component reads them per shown set.
/** Gifts — the hand spells a rune or hero hands out (a card class outside every set, never drawable). Shown in
 *  their own left-rail section under Spells (owner ask 2026-09-18). Un-scoped: a random Gift draws from the whole
 *  class (`grantRandomGift`), and Happy Birthday has no set restriction. */
const GIFT_IDS = new Set(GIFTS.map((c) => c.id));
/** THE DUOS TOGGLE (owner ask 2026-10-30: "add a duos flag next to gilded in compendium to view duos cards in addition to
 *  regular"). Off, the book is a regular run's codex. On, it reads the shown set's DUOS pool (`duosPoolFor`, the same
 *  by-tribe rule a Duos run draws from), lists the Duos Whispers (CueBee's Pass) under Gifts, and the Duos-only runes in
 *  the Runes tab and their cards in Rune Rewards. Every Duos-only thing wears a small "Duos" tag (`isDuosOnly`). */
const DUOS_GIFTS: readonly CardDef[] = DUOS_WHISPERS;
const DUOS_GIFT_IDS = new Set(DUOS_GIFTS.map((c) => c.id));
const ALL_GIFT_IDS = new Set([...GIFT_IDS, ...DUOS_GIFT_IDS]);
/** A card that exists only in a Duos run: a `duos` card (minions, spells, the Megamimic token) or a Duos Whisper. */
export function isDuosOnly(c: CardDef): boolean {
  return !!c.duos || DUOS_GIFT_IDS.has(c.id);
}
/** The gallery's "Duos" tag (the set picker's LIVE pill), so a Duos card reads apart from the regular ones. */
const DuosTag = () => <span className="book-setpick-live book-duos-tag" aria-label="Duos only">Duos</span>;
/** Cards that belong in the MINION gallery: buyable minions + evolution units. A card can *also* be a quest
 *  reward (Badgington is a normal Tier-4 Beast that Apex Hunt grants) — it then shows in BOTH its tribe and the
 *  Quest Rewards category. Membership sets keep those overlaps correct instead of hiding a real minion. */
/** THE RUBIES in a set's Spells gallery (owner ask 2026-09-24: "the ruby types should show in the spells section of
 *  the compendium as well"). Rubies are `token: true` (minted, never drawn), so `poolFor(...).spells` drops them
 *  with every other token. The rule that brings them back is narrow on purpose: a card is listed here only when it
 *  is a RUBY (`ruby: true`), and only in a set whose pool can actually make one, i.e. at least one of the set's
 *  cards previews a Ruby (`relatedCardIds`, the same link the hover previews follow). Every Ruby type is listed
 *  once a set makes any Ruby, because "a random Ruby" draws from all of them. Hidden casts that merely TALK about
 *  Rubies (Ruby Blast, Blast Pump's payload) carry no `ruby` flag, so they stay out, as do all other tokens. */
const RUBY_CARDS: readonly CardDef[] = Object.values(CARD_INDEX).filter((c) => !!c.ruby);
export function rubyCardsFor(all: readonly CardDef[]): CardDef[] {
  const makesRubies = all.some((c) => relatedCardIds(c.id).some((id) => CARD_INDEX[id]?.ruby));
  return makesRubies ? [...RUBY_CARDS] : [];
}

/** Which gallery a card belongs to, per SET — the Compendium shows the pool of the set the player is
 *  actually in (title screen = the live set), not a hardcoded one. Memoized; sets are immutable at runtime.
 *  `spells` is the Spells gallery's membership: the set's tavern spells plus its Rubies. */
type PoolIds = { minions: Set<string>; spells: Set<string>; evolutions: CardDef[]; rubies: CardDef[] };
const poolIdsBySet = new Map<string, PoolIds>();
export function poolIds(setId: Parameters<typeof poolFor>[0], duos = false): PoolIds {
  const key = `${setId}:${duos ? 'duos' : 'reg'}`;
  const hit = poolIdsBySet.get(key);
  if (hit) return hit;
  const p = duos ? duosPoolFor(setId) : poolFor(setId);
  const evolutions = evolutionCardsFor(p.buyable);
  const rubies = rubyCardsFor(p.all);
  const ids = {
    minions: new Set([...p.buyable, ...evolutions].map((c) => c.id)),
    spells: new Set([...p.spells, ...rubies].map((c) => c.id)),
    evolutions,
    rubies,
  };
  poolIdsBySet.set(key, ids);
  return ids;
}

/** Left-rail category: a real tribe, the tribe-less "spells" bucket, the "rewards" (quest-reward cards) bucket,
 *  or the "quests" bucket (the quest DEFINITIONS themselves — objective + art, rendered as QuestCards). */
type Category = Tribe | 'spells' | 'gifts' | 'rewards' | 'quests' | 'runes' | 'runeRewards' | 'heroes' | 'shards';

export const CAT_META: Record<Category, { label: string; icon: string }> = {
  beast: { label: 'Beasts', icon: 'paw' },
  celestial: { label: 'Celestials', icon: 'clock' },
  spirit: { label: 'Spirits', icon: 'clock' }, // set 3 (owner 2026-09-09); placeholder glyph
  dragon: { label: 'Dragons', icon: 'flame' },
  mech: { label: 'Mechs', icon: 'gear' },
  undead: { label: 'Undead', icon: 'skull' },
  demon: { label: 'Demons', icon: 'eye' },
  dwarf: { label: 'Dwarves', icon: 'anvil' },
  kobold: { label: 'Kobolds', icon: 'crown' },
  neutral: { label: 'Neutral', icon: 'star' },
  spells: { label: 'Spells', icon: 'sc' },
  gifts: { label: 'Gifts', icon: 'gift' },
  rewards: { label: 'Quest Rewards', icon: 'gift' },
  quests: { label: 'Quests', icon: 'target' },
  runes: { label: 'Runes', icon: 'anvil' },
  runeRewards: { label: 'Rune Rewards', icon: 'gift' },
  heroes: { label: 'Heroes', icon: 'shield' },
  shards: { label: 'Shards', icon: 'star' }, // NEXUS: only while she is being played (owner 2026-12-27)
};

/** Left-rail categories that are NOT tribes — used to derive the selected-tribe subset from `cats`. */
const NON_TRIBE_CATS = new Set<Category>(['spells', 'gifts', 'rewards', 'quests', 'runes', 'runeRewards', 'heroes', 'shards']);
const SHARD_IDS: ReadonlySet<string> = new Set(CORE_BOOK_CARDS.map((c) => c.id));

const TIERS = [1, 2, 3, 4, 5, 6, 7] as const;
const NOOP = (): void => {};
/** The glossary's clickable terms per set + tribe scope (see `clickableTerms`). */
const CLICKABLE_TERMS = new Map<string, Set<string>>();
const EMPTY_TERMS: ReadonlySet<string> = new Set();
/** Every non-neutral tribe — the left-rail set when browsing the full game (from the title, pre-run). */
// (Was a hardcoded set-1 five — with set 2 live the title-screen book showed Mechs/Undead and no
// Kobolds/Dwarves. The ACTIVE set's tribe list is the truth; a mid-run book uses the run's own tribes.)

/** One glossary entry. `match` (when present) makes the row a live filter: clicking it scopes the gallery
 *  to the cards it matches. Terms with no sensible card filter (Gilded) omit it and render inert. */
type GlossItem = { icon: string; mechId?: string; term: string; def: string; match?: (c: CardDef) => boolean };

/** Build a text predicate from the raw search-box value. Two modes:
 *  - **Quoted** (`"Imp"`) → WHOLE-WORD match, so it hits "Imp" / "Imp King" but NOT "Improve" / "Imps" / "Impala".
 *  - **Unquoted** (`Imp`) → case-insensitive substring (the loose default).
 *  Empty / quotes-only → matches everything. Callers OR it across a card's name + text fields. */
export function makeSearchMatcher(raw: string): (text: string) => boolean {
  const trimmed = raw.trim();
  if (!trimmed) return () => true;
  const quoted = trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"');
  if (quoted) {
    const term = trimmed.slice(1, -1).trim();
    if (!term) return () => true;
    // `\b…\b` around the regex-escaped term: a word boundary on each side excludes substrings inside a larger word.
    const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return (text) => re.test(text);
  }
  const lower = trimmed.toLowerCase();
  return (text) => text.toLowerCase().includes(lower);
}

/** The glossary — every keyword / trigger / mechanic term the shipped text uses, one rule apiece, GENERATED from
 *  `KEYWORD_GLOSSARY` (`keywordGlossary.ts`): the same entries and the same wording the hover pill column
 *  (`KeywordDefs`) reads, sectioned by `KeywordDef.section`, so the two surfaces cannot drift. A row linked to a
 *  `MECHANICS` registry entry (`mechanic`) wears that mechanic's medallion glyph and filters the gallery by its
 *  `detect` predicate (exactly the minions that carry or grant it); any other row wears its own `icon` and filters
 *  by the text hit the pill uses; an `inert` row (Gilded — a display state, not a card property) has no filter.
 *  `mechIcon.test.ts` guards `GLOSSARY_MECHANIC_IDS` against the registry. */
const byId = Object.fromEntries(MECHANICS.map((m) => [m.id, m]));
const row = (d: KeywordDef): GlossItem => {
  if (d.mechanic) {
    const m = byId[d.mechanic];
    if (!m) throw new Error(`MinionBook glossary: '${d.id}' links unknown mechanic '${d.mechanic}'`);
    return { icon: m.glyph, mechId: m.id, term: d.name, def: d.def, match: (c: CardDef) => m.detect(toMechInput(c)) };
  }
  const icon = d.icon ?? 'star';
  if (d.inert) return { icon, term: d.name, def: d.def };
  return { icon, term: d.name, def: d.def, match: (c: CardDef) => detectCardKeywords({ keywords: c.keywords, text: c.text ?? '' }).some((k) => k.id === d.id) };
};

/** A glossary row's icon: the PNG medallion when its linked mechanic has authored art, else its `<Icon>` SVG
 *  glyph — same hybrid rule as the card's `.cgem` badge. Non-mechanic rows (no `mechId`) always stay SVG. */
function glossIcon(it: { icon: string; mechId?: string }): JSX.Element {
  const src = it.mechId ? mechMedallionSrc(it.mechId) : null;
  return src
    ? <img decoding="sync" className="cgem-img" src={src} alt="" aria-hidden="true" />
    : <Icon name={it.icon} />;
}

/** The registry ids the glossary renders, in section+display order. Exported for the drift test. */
export const GLOSSARY_MECHANIC_IDS: readonly string[] = GLOSSARY_SECTIONS.flatMap((sec) =>
  KEYWORD_GLOSSARY.filter((d) => d.section === sec.id && d.mechanic).map((d) => d.mechanic!));

const GLOSSARY: { title: string; items: GlossItem[] }[] = GLOSSARY_SECTIONS.map((sec) => ({
  title: sec.title,
  items: KEYWORD_GLOSSARY.filter((d) => d.section === sec.id).map(row),
}));

/** Zoom steps for the card grid — the multiplier applied to the grid's `--ch` (card height), which the CSS
 *  derives width + drawer geometry from. 0.6 fits roughly twice the cards per row; 1.6 is a reading size. */
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.6;
const ZOOM_STEP = 0.2;

/** A book card def → the view object `Card` renders. Base (printed) stats only — the book is a static
 *  reference, not a live board, so no run buffs. `gilded` shows the tripled/golden form: doubled stats, the
 *  golden frame, and the card's golden text (Card falls back to doubling the printed numbers when a card has
 *  no explicit goldenText). */
export function toView(c: CardDef, gilded = false, run?: RunState): CardView {
  // A Ruby is never Gilded (it is a spell-like token), so the Gilded toggle leaves it at its printed form.
  const gild = gilded && !c.ruby;
  const mul = gild ? 2 : 1;
  // (Both): the Compendium is run-scoped (it lists what THIS run can find), so a Choose One the run already
  // makes do both must read that way here as well — the same predicate every other surface uses.
  const both = run && chooseBothActive(run, { golden: gild }, c) ? chooseBothText(c.id, gild) : null;
  // A RUBY prints the grant it would MINT at right now: its printed base plus the run's live Ruby strength (green
  // when above the base), the same number the shop's Discover and the hand show. Printed values off-run.
  const rb = c.ruby && run ? rubyStatBonus(run) : null;
  const rubyUp = !!rb && (rb.attack > 0 || rb.health > 0);
  const atk = rubyUp ? c.attack + rb.attack : c.attack * mul;
  const hp = rubyUp ? c.health + rb.health : c.health * mul;
  const rubyText = rubyUp ? rubyLiveText(c.text, `{{+${atk}/+${hp}}}`) : null;
  const shardText = run && CORE_SHARD_INDEX[c.id] ? shardCardText(c.id, run.tier, coreOf(run)?.core!.bought ?? 0) : undefined; // a Shard's number right now
  return {
    name: c.name,
    cardId: c.id,
    tribe: c.tribe,
    tribe2: c.tribe2,
    attack: atk,
    health: hp,
    keywords: c.keywords,
    text: shardText ?? rubyText ?? both ?? c.text,
    goldenText: rubyText ?? both ?? c.goldenText,
    golden: gild,
    baseAttack: c.attack * mul,
    baseHealth: c.health * mul,
    tier: c.tier,
    spell: c.spell,
    ruby: c.ruby,
    cost: c.cost,
    target: c.target === 'friendly' ? 'friendly' : undefined,
  };
}

/** The related-card hover previews for one card (the token it summons, the spell it casts, the Ruby it makes) at
 *  PRINTED stats, or the run's live ones while the book shows the run's set. */
function refViewsFor(id: string, liveRun?: RunState): CardView[] | undefined {
  const views = [
    ...equipmentViewsFor(id, false, liveRun),
    ...relatedCardIds(id).map((rid) => CARD_INDEX[rid]).filter((d): d is CardDef => !!d).map((d) => toView(d, false, liveRun)),
    ...relatedPickOneIds(id).map((rid) => CARD_INDEX[rid]).filter((d): d is CardDef => !!d).map((d) => ({ ...toView(d, false, liveRun), refPick: true })),
  ];
  return views.length ? views : undefined;
}

/** ONE gallery card (perf pass 2026-10-09). Memoised on its def + the gilded switch + the run, so a search keystroke or
 *  a tier toggle re-renders only the cells that appear or go, never the whole wall; and lazy (bookLazy.tsx), so a card
 *  mounts only when it nears the viewport. Its view and its hover previews are built here, once, for this card only
 *  (they used to be rebuilt for every in-scope card on every open). */
export const BookCardCell = memo(function BookCardCell({ card, gilded, liveRun, eager, press }: { card: CardDef; gilded: boolean; liveRun?: RunState; eager: boolean; press?: boolean }) {
  const view = useMemo(() => toView(card, gilded, liveRun), [card, gilded, liveRun]);
  const refs = useMemo(() => refViewsFor(card.id, liveRun), [card.id, liveRun]);
  const duosTag = isDuosOnly(card);
  return <LazyCell eager={eager}>{() => <><Card card={view} forceFull suppressPop plated refCards={refs} {...(press ? { onClick: () => useGame.getState().inspectCard(inspectViewOf(view, undefined), { refs }) } : {})} />{duosTag && <DuosTag />}</>}</LazyCell>;
});

/** The Compendium subtitle while the Guides tab is up: what the chosen pill is showing. */
function guidesSubtitle(tab: GuidesTab, n: number, setName: string, searching: boolean): string {
  if (tab === 'reports') return 'Reports and tools for Team Ascent.';
  if (tab === 'community') return `Community guides for ${setName}.`;
  if (searching) return `${n} result${n === 1 ? '' : 's'}`;
  if (tab === 'mine') return `${n} guide${n === 1 ? '' : 's'} of yours.`;
  if (tab === 'bookmarked') return `${n} bookmarked guide${n === 1 ? '' : 's'} for ${setName}.`;
  return `${n} guide${n === 1 ? '' : 's'}. Build lines for ${setName}.`;
}

/** Whether the Compendium's SET PICKER lists every set: dev builds only (owner ask 2026-10-11). A player sees it once several
 *  places are live, listing those (R-SEASON-02). Read at render time, not
 *  module load, so a test can flip it with `vi.stubEnv('DEV', false)`; in a prod bundle Vite folds it to `false`. */
function compendiumSetPickerEnabled(): boolean {
  return import.meta.env.DEV;
}

const BOOK_CATS_KEY = 'ascent.compendium.cats';
function readBookCats(): Set<Category> {
  try { const v: unknown = JSON.parse(localStorage.getItem(BOOK_CATS_KEY) ?? '[]'); return new Set(Array.isArray(v) ? (v as Category[]).filter((c) => c !== 'shards') : []); } catch { return new Set(); }
}

/** A hero under the shell's Compendium: the portrait melts into the plate, the name and Health sit on it, the power below. */
const PhHeroTile = memo(function PhHeroTile({ h, onOpen }: { h: (typeof HEROES)[number]; onOpen?: (h: (typeof HEROES)[number]) => void }) {
  const art = heroThumb(heroArt(h.id));
  const pw = heroThumb(heroPowerArt(h.id));
  // This tile's own Ancient (a pick re-renders this tile alone); it starts on the last one picked anywhere this session.
  const [anc, setAnc] = useState<AncientId>(lastPickedAncient);
  // The large view opens on the Ancient this tile is showing.
  const open = onOpen ? (): void => { rememberAncient(anc); onOpen(h); } : undefined;
  return (
    <article className="phh" {...(open ? {
      role: 'button', tabIndex: 0, 'aria-label': `${h.name}. Open`,
      onClick: open,
      onContextMenu: (e: ReactMouseEvent) => { e.preventDefault(); open(); },
      onKeyDown: (e: ReactKeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } },
    } : {})}>
      <div className="phh-top">
        {art && <img className="phh-art" decoding="sync" src={art} alt="" draggable={false} />}
        <div className="phh-who">
          <span className="phh-name">{h.name}</span>
          <span className="phh-vitals">
            <span className="phh-hp" aria-label={`${h.resolve} starting Health`}><Icon name="heart" />{h.resolve}</span>
            {h.armor > 0 && <span className="phh-armor" aria-label={`${h.armor} starting Armor`}><Icon name="shield" />{h.armor}</span>}
          </span>
        </div>
      </div>
      <div className="phh-power" data-refs={`hero:${h.id}`}>
        <div className="phh-pwhead">
          {pw && <img className="phh-pwart" decoding="sync" src={pw} alt="" draggable={false} />}
          <span className="phh-pwname">{h.power.name}</span>
        </div>
        <RosslerRuleText as="p" className="phh-pwtext" text={h.power.text} />
        {h.power.unlockWave && h.power.unlockWave > 1 && <span className="phh-lock">Unlocks turn {h.power.unlockWave}</span>}
      </div>
      <HeroAncients heroId={h.id} picked={anc} onPick={setAnc} />
    </article>
  );
});

/** The older (non-shell) hero grid's Ancients row: the same row, each cell keeping its own pick. */
function BookHeroAncients({ heroId }: { heroId: string }) {
  const [anc, setAnc] = useState<AncientId>(lastPickedAncient);
  return <HeroAncients heroId={heroId} picked={anc} onPick={setAnc} />;
}

type HeroRow = (typeof HEROES)[number];
export { heroPowerFacts };

/** A hero's large view (owner ask 2026-11-11: "show their full art ... way more satisfying"): the whole portrait on the left,
 *  uncropped; the name, starting Health and Armor, and the power on the right. The arrows (and the arrow keys) step through
 *  the heroes on show, in the grid's order. */
function PhHeroPop({ h, heroes, onPick, onClose }: { h: HeroRow; heroes: readonly HeroRow[]; onPick: (h: HeroRow) => void; onClose: () => void }) {
  usePhLayer(true, onClose);
  const at = heroes.findIndex((x) => x.id === h.id);
  const many = at >= 0 && heroes.length > 1;
  const step = useCallback((d: number) => {
    if (!many) return;
    const next = heroes[(at + d + heroes.length) % heroes.length];
    if (next) onPick(next);
  }, [many, heroes, at, onPick]);
  // The Ancient on show. It stays put as the arrows step to the next hero, so one Ancient reads across every hero.
  const [anc, setAnc] = useState<AncientId>(lastPickedAncient);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      // Up and Down step the Ancients (Left and Right stay on the heroes).
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setAnc((a) => { const next = stepAncient(a, e.key === 'ArrowUp' ? -1 : 1); rememberAncient(next); return next; });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);
  return (
    <div className="inspect-ov phh-pop" role="dialog" aria-modal="true" aria-label={h.name} onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      {many && <button type="button" className="phi-nav is-prev" aria-label="Previous hero" onClick={(e) => { e.stopPropagation(); step(-1); }}><Icon name="chevron" /></button>}
      <HeroInspectCard
        key={h.id}
        hero={h}
        art={heroArt(h.id)}
        ancient={anc}
        onAncient={setAnc}
        counter={many ? `${at + 1} / ${heroes.length}` : undefined}
        onClick={(e) => e.stopPropagation()}
      />
      {many && <button type="button" className="phi-nav is-next" aria-label="Next hero" onClick={(e) => { e.stopPropagation(); step(1); }}><Icon name="chevron" /></button>}
    </div>
  );
}

/** The Compendium's views: the card gallery, or one of the three codex panels. */
export type CompendiumView = 'cards' | 'rules' | 'glossary' | 'guides';
/** What a host frame receives (see `frame`). */
export interface CompendiumParts {
  subtitle: string; controls: ReactNode; body: ReactNode; view: CompendiumView; pickView: (v: CompendiumView) => void;
  /** A text panel (Rules / Glossary) is up: the card controls are empty. */
  codex: boolean;
}

/** "1 hero", "24 minions", "1 match": the count's noun, singular when it is one. */
export const countNounFor = (n: number, plural: string): string => (n !== 1 ? plural
  : plural.split(' & ').map((w) => (w === 'heroes' ? 'hero' : w === 'matches' ? 'match' : w.replace(/s$/, ''))).join(' & '));

/**
 * The Compendium (C) — a filterable codex of minions + spells: the whole card set when opened from the
 * title (pre-run), or scoped to the active run's tribes once a run is underway. A blurred
 * full-screen overlay styled like an open tome: tier filters (1–6) across the top, tribe + Spells categories
 * down the left (multi-select, both axes), and a single scrolling gallery of cards. Right-click a card
 * for the enlarged inspect (the global Inspect overlay handles it). UI-only — reads `run.pool`'s eligibility
 * rule (neutral + active tribes) off `BUYABLE_CARDS` so the contents stay stable as you buy/sell.
 */
/** `frame` (the app shell's Compendium page, partyHome/pages/PhCompendium.tsx): render the book's parts inside the host's
 *  own page instead of the overlay window. Every filter, view and state is the book's own; only the framing changes. */
export function MinionBook({ frame }: { frame?: (parts: CompendiumParts) => ReactNode } = {}) {
  // THE APP SHELL (party home prototype, DEV switch): on the menus the Compendium is a page under the top nav.
  const shell = usePartyHome();
  // HERO SELECT is pre-run but not a menu: the shell's top nav has no place there, so the book opened from it (its View
  // Compendium button) is the in-game overlay over the picker.
  const onMenus = useGame((s) => isPreRun(s) && s.heroChoices === null);
  const full = useGame((s) => s.bookFull || s.bookOpensTo !== 'cards');
  // The shell's route (PhBookNav) mounts the page itself; loading PhCompendium registers it (setCompendiumPage).
  if (!frame && shell && onMenus && PhCompendiumMount) return <Suspense fallback={null}><PhCompendiumMount /></Suspense>;
  // In a game and at hero select: the quick one, unless the player asked for the full book (or for a view only it has), or is on
  // touch, where the full page's layout is the tuned one.
  if (!frame && shell && !onMenus && !full && !touchUi().on && useGuides.getState().pendingEdit === null) return <Suspense key="quick" fallback={null}><QuickBook /></Suspense>;
  // In a game: one design, the same page, as an overlay over the match.
  if (!frame && shell && !onMenus && PhCompendiumOverlay) return <Suspense fallback={null}><PhCompendiumOverlay /></Suspense>;
  return <BookView frame={frame} />;
}

function BookView({ frame }: { frame?: (parts: CompendiumParts) => ReactNode }) {
  const run = useGame((s) => s.run);
  // Hero select browses like the title: no run is on yet (the store's `run` there is the dormant or finished one), and the
  // run about to start pins the active set, so the book shows that whole set.
  const showTitle = useGame((s) => s.showTitle || s.heroChoices !== null);
  const onTitle = useGame((s) => s.showTitle); // hero select opens on the place that game will be played at
  const closeBook = useGame((s) => s.closeBook);
  // The dimmed surround closes the Compendium only for a press that BEGAN on it. A press that began inside the window
  // and ended on the surround (a text selection dragged out of a text box) still lands its click on the surround.
  const pressBeganOnSurround = useRef(false);
  // THE SET PICKER (owner ask 2026-09-24: "view any card sets, default to the active set"). The DEFAULT is the set
  // the book has always opened on: from the TITLE the ACTIVE set (what a new run would play; the same question
  // `createRun` asks, which is why `activeSet()` is read here), mid-run the run's own PINNED set (normally the
  // same set; it only differs after a set flip, and then the book must still describe the game being played).
  // The picker is VIEW-ONLY: it swaps which pool the book reads and nothing else. The book remounts on every
  // open, so it resets to the default each time (no set choice is ever persisted).
  // DEV-ONLY (owner ask 2026-10-11: "the compendium only shows the active set. the set selector should be a dev-only
  // tool"): in a player build (`build:web`, the exe, itch) the picker is not rendered and `setId` never leaves the
  // default, so the book is pinned to the active set like every other dev tool behind `import.meta.env.DEV`.
  const everySet = compendiumSetPickerEnabled();
  const live = liveSets();
  const showSetPicker = everySet || live.length > 1;
  const runSetId: SetId = run.setId ?? 'set1';
  // A PARCHMENT at hero select (R-LOCATION-08) opens it on one tribe of the set that game is played with.
  const [asked] = useState(() => useGame.getState().bookTribe);
  const [setId, setSetId] = useState<SetId>(() => asked?.setId ?? (showTitle ? (onTitle ? activeSet().id : pendingSetId(useGame.getState())) : runSetId));
  // "Findable this run" scoping (the run's active tribes, its Choose One (Both) text) applies ONLY while the
  // book shows the run's own set. Browsing any other set, or browsing from the title, shows that WHOLE set.
  const browsingRun = !showTitle && setId === runSetId;
  const shardsShown = browsingRun && !!run.nexus;
  const setOptions: SetPickerOption[] = useMemo(
    () => Object.values(SETS).filter((d) => everySet || live.includes(d) || d.id === runSetId).map((d) => ({ id: d.id, name: everySet ? setListName(d) : setPlaceName(d), live: live.includes(d) })),
    [everySet, runSetId], // the live sets are fixed for the life of a build
  );
  const [duos, setDuos] = useState(false); // THE DUOS TOGGLE: add the Duos-only cards to the book (see DUOS_GIFTS)
  const pool = duos ? duosPoolFor(setId) : poolFor(setId);
  const { minions: MINION_POOL_IDS, spells: SPELL_POOL_IDS, evolutions: EVOLUTION_CARDS, rubies: RUBIES } = poolIds(setId, duos);
  const gifts: readonly CardDef[] = useMemo(() => (duos ? [...GIFTS, ...DUOS_GIFTS] : GIFTS), [duos]);
  const giftIds = duos ? ALL_GIFT_IDS : GIFT_IDS;
  // The reward buckets of the SHOWN set (owner report 2026-10-26): only what that set's runes / quests can hand you.
  const RUNE_REWARD_CARDS = runeRewardCardsFor(setId, duos);
  const RUNE_REWARD_IDS = useMemo(() => new Set(RUNE_REWARD_CARDS.map((c) => c.id)), [RUNE_REWARD_CARDS]);
  const QUEST_REWARD_CARDS = questRewardCardsFor(setId);
  const QUEST_REWARD_IDS = useMemo(() => new Set(QUEST_REWARD_CARDS.map((x) => x.card.id)), [QUEST_REWARD_CARDS]);

  const [tiers, setTiers] = useState<Set<number>>(() => new Set());
  const [cats, setCats] = useState<Set<Category>>(() => (asked ? new Set<Category>([asked.tribe]) : frame ? readBookCats() : new Set()));
  const [heroPop, setHeroPop] = useState<(typeof HEROES)[number] | null>(null);
  const [search, setSearch] = useState(''); // free-text search over card/quest/rune name + text ("Imp", "Ward", …)
  // The filters read a DEFERRED copy (perf 2026-10-09): the box updates on the keystroke, the gallery a beat later at
  // low priority, and an older filter pass is dropped when a newer keystroke lands.
  const searchQ = useDeferredValue(search);
  const [gilded, setGilded] = useState(false); // show every card's tripled/golden form
  // ZOOM (owner ask 2026-08-02): scales the grid's card size so more/fewer cards fit. Persisted, because a
  // browsing preference that resets every open is one the player has to re-set every time. Clamped to the
  // steps the grid actually reads (the CSS derives --cw/--ccw from --ch, so one variable drives all three).
  const [zoom, setZoom] = useState<number>(() => {
    try { const v = Number(localStorage.getItem('ascent.bookzoom')); return v >= ZOOM_MIN && v <= ZOOM_MAX ? v : 1; } catch { return 1; }
  });
  useEffect(() => { try { localStorage.setItem('ascent.bookzoom', String(zoom)); } catch { /* ignore */ } }, [zoom]);
  // Every open starts on Cards, the leftmost view (owner 2026-11-08, R-PH-TAB-DEFAULT-01: "in compendium, cards should be
  // the section that always opens, even if left off on a different section"); a request for a given view (Rules, a guide
  // to edit) still wins below.
  const [openView] = useState<CompendiumView>('cards');
  const [glossary, setGlossary] = useState(openView === 'glossary'); // swap the gallery for the keyword codex
  const [rules, setRules] = useState(() => openView === 'rules' || useGame.getState().bookOpensTo === 'rules'); // swap the gallery for the Rules wiki (searchable Q&A); exclusive with glossary
  // THE GUIDES VIEW (owner 2026-10-09): a header toggle beside Glossary ("move the guides button to the top next to
  // glossary"), exclusive with Rules / Glossary and with the left-rail tabs. Unlike those two codex panels it keeps the
  // tier bar (its chart space carries the guides' tribe pills, its end the set picker) and the search box.
  const [guidesOn, setGuidesOn] = useState(() => openView === 'guides' || useGuides.getState().pendingEdit !== null);
  const codex = glossary || rules; // a text panel is up: the card-gallery controls (search, Gilded, zoom) step aside
  const [kw, setKw] = useState<{ term: string; icon: string; mechId?: string; match: (c: CardDef) => boolean } | null>(null); // active keyword filter (from the glossary)
  // RUNES TAB tribe filter (owner ask 2026-09-18): the tier row's chart space shows one button per tribe; a rune
  // is "related" to a tribe when its `tribes` gate names it (the gate exists exactly where the text names a
  // tribe — ruling 2026-09-16). No button lit = every rune.
  const [runeTribes, setRuneTribes] = useState<Set<Tribe>>(() => new Set());
  // RUNES TAB forge filter (owner ask 2026-10-23): Basic / Epic pills; none lit = both. ANDs with the tribe pills.
  const [runeForges, setRuneForges] = useState<Set<'basic' | 'epic'>>(() => new Set());
  // GUIDES TAB tribe filter (owner ask 2026-10-09), the Runes tab's pills: no pill lit (or "All") = every guide.
  const [guideTribes, setGuideTribes] = useState<Set<Tribe>>(() => new Set());
  // The lit pills as a list, for the Guides tab's Community list (it asks the server with them).
  const guidePills = useMemo(() => [...guideTribes], [guideTribes]);

  // Browsing the run's own set → scope to its active tribes (mirrors `stockPool`: neutral is always findable, so
  // it's added below regardless). The title, or any other set picked → that set's WHOLE tribe roster.
  const runTribes = run.tribes;
  // ALPHABETICAL by name (owner 2026-10-23: the run's tribe roll order made the rail look random). Neutral and the
  // Library stay after them in their fixed order.
  const tribes: Tribe[] = useMemo(
    () => (browsingRun ? [...runTribes] : [...SETS[setId].tribes]).sort((a, b) => CAT_META[a].label.localeCompare(CAT_META[b].label)),
    [browsingRun, runTribes, setId],
  );

  // Switching sets drops the tribe filters the new set doesn't have (a Mechs chip means nothing in Set 2), so the
  // gallery can never be stuck filtered on an invisible chip. Tier, search, Gilded and keyword filters carry over.
  const pickSet = (next: SetId): void => {
    if (next === setId) return;
    const nextTribes = new Set<Tribe>(!showTitle && next === runSetId ? runTribes : SETS[next].tribes);
    setCats((prev) => new Set([...prev].filter((c) => NON_TRIBE_CATS.has(c) || c === 'neutral' || nextTribes.has(c as Tribe))));
    setRuneTribes((prev) => new Set([...prev].filter((t) => t === 'neutral' || nextTribes.has(t))));
    setGuideTribes((prev) => new Set([...prev].filter((t) => t === 'neutral' || nextTribes.has(t))));
    setSetId(next);
  };

  // Left-rail categories: the active (or all) tribes, then Neutral (always findable), then Spells, Runes,
  // Rune Rewards and Heroes.
  //
  // QUESTS + QUEST REWARDS ARE HIDDEN (owner 2026-08-24: "not a system that's currently active"). Only the two
  // left-rail buttons are removed, so the buckets can never be selected — every `cats.has('quests')` /
  // `cats.has('rewards')` branch below (and `questsToShow`, `QUEST_REWARD_CARDS`) simply stays dormant rather
  // than being deleted, so restoring the tab when quests come back is a one-line change here. A quest-reward
  // token that is ALSO a real minion still shows in its tribe gallery (BUYABLE_CARDS membership is unchanged);
  // only the pure reward-only tokens, which needed the now-absent bucket to appear, go dark.
  const categories: Category[] = useMemo(() => [...tribes, 'neutral', 'spells', ...(shardsShown ? ['shards' as const] : []), 'gifts', 'runes', 'runeRewards', 'heroes'], [tribes, shardsShown]);

  // THE MENU PORTRAITS (polish 2026-10-09): each left-menu row wears a round portrait of real painted art, the lobby
  // rail's row grammar. A tribe (and Neutral) shows its highest-tier minion in the SHOWN set (ties by name), Spells the
  // set's highest-tier spell, Gifts / Rune Rewards their highest-tier card, Runes the set's first rune with art, Heroes
  // the first hero with art. Deterministic, per set; a row with no art keeps its glyph.
  const railArt = useMemo(() => {
    const best = (cards: readonly CardDef[]): string | undefined => {
      const pick = [...cards].filter((c) => !!artFor(c.id)).sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name))[0];
      return pick ? artFor(pick.id) : undefined;
    };
    const m = new Map<Category, string | undefined>();
    // The REGULAR pool always: the rail's art stays put when the Duos toggle flips.
    const pool = poolFor(setId);
    for (const t of [...tribes, 'neutral' as Tribe]) m.set(t, best(pool.buyable.filter((c) => c.tribe === t && !c.spell)));
    m.set('spells', best(pool.spells));
    m.set('gifts', best(GIFTS));
    m.set('shards', best(CORE_BOOK_CARDS));
    m.set('runeRewards', best(runeRewardCardsFor(setId)));
    const rune = [...RUNES, ...EPIC_RUNES].find((r) => !r.duos && runeOfferedIn(r, setId) && !!runeArt(r.id));
    m.set('runes', rune ? runeArt(rune.id) : undefined);
    const hero = HEROES.find((h) => !isArchivedHero(h) && !!heroArt(h.id));
    m.set('heroes', hero ? heroArt(hero.id) : undefined);
    return m;
  }, [tribes, setId]);

  // Heroes for the Heroes tab — every shippable hero (archived ones are withheld, like the picker: `wip`, and while
  // the Ancients switch is on a hero with no pairings), searchable by
  // name or power. Not run-scoped (heroes aren't tribe-bound), same as the Runes tab.
  const heroesToShow = useMemo(() => {
    const m = makeSearchMatcher(searchQ);
    return HEROES.filter((h) => !isArchivedHero(h) && (!h.duosOnly || duos))
      .filter((h) => m(h.name) || m(h.power.name) || m(h.power.text))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [searchQ, duos]);

  // Every rune (both forges) for the Runes tab — Basic set first, then Epic, each alphabetical. Not run-scoped
  // (runes aren't tribe-bound); shown as read-only RuneCards.
  const runesToShow = useMemo(() => {
    const m = makeSearchMatcher(searchQ);
    const match = (r: { name: string; text: string }): boolean => m(r.name) || m(r.text);
    // NEUTRAL (owner ask 2026-09-24) = the runes with NO tribe gate (`tribes` absent or empty: the forge offers them
    // in every run). It ORs with the tribe pills like any other pill, and a tribe-gated rune never matches it.
    const tribeOk = (r: { tribes?: readonly Tribe[] }): boolean =>
      runeTribes.size === 0 || !!r.tribes?.some((t) => runeTribes.has(t)) || (runeTribes.has('neutral') && !r.tribes?.length);
    // Set-scoped (owner ask 2026-09-18): only the runes the SHOWN set's Runeforge can offer — a rune with no `sets`
    // is offered everywhere; otherwise its scope must name this set.
    const setOk = (r: { id: string; sets?: readonly string[] }): boolean => runeOfferedIn(r, setId);
    const basic = runeForges.size === 0 || runeForges.has('basic');
    const epic = runeForges.size === 0 || runeForges.has('epic');
    return [
      ...(basic ? [...RUNES].sort((a, b) => a.name.localeCompare(b.name)) : []),
      ...(epic ? [...EPIC_RUNES].sort((a, b) => a.name.localeCompare(b.name)) : []),
    ].filter((r) => (duos || !r.duos) && setOk(r) && match(r) && tribeOk(r)); // Duos-only runes ride the Duos toggle
  }, [searchQ, runeTribes, runeForges, setId, duos]);

  // The Compendium SUBSCRIBES to the guides store (unlike the rail's snapshot), and refreshes it when the tab opens.
  const guideList = useGuides((s) => s.list);
  // The pill (Team Ascent / My guides / Bookmarked / Community) lives in the guides store, so this list and the tab's
  // toolbar agree.
  const guideTab = useGuides((s) => s.tab);
  const guideMine = useGuides((s) => s.mine);
  const guideBookmarked = useGuides((s) => s.bookmarked);
  // The player's own guides and bookmarks are listed (and counted in the subtitle) only while the store holds them for
  // the account that is signed in: ones it still holds for another account are never handed to the tab.
  const guideMineOwner = useGuides((s) => s.mineOwner);
  const guideAccountId = useGame((s) => s.account.userId);
  const guidesAreMine = ownsMine({ mineOwner: guideMineOwner }, guideAccountId);
  useEffect(() => { if (guidesOn) void loadGuides(); }, [guidesOn]);

  // The build GUIDES for the Guides tab (owner ask 2026-10-09: "the same guides from the rail but in an expanded/full
  // view"): the SAME data the lobby rail reads (`guidesFor`), for the SHOWN set (it follows the set picker) and its
  // tribes (the run's, while browsing the run). Narrowed by the tribe pills (a tribe-less guide is Neutral) and the
  // search box (title, tagline, write-up).
  const guidesToShow = useMemo(() => {
    const m = makeSearchMatcher(searchQ);
    // My guides lists every guide the player owns, whatever its set or tribe (a guide that did not carry over is
    // repaired from here); Bookmarked is this set's bookmarks; Team Ascent keeps the set + lobby-tribe rule. The
    // Community list is asked for by the tab itself (it is handed the pills and the search text below), so it gets none.
    const base = guideTab === 'mine' ? (guidesAreMine ? [...guideMine] : [])
      : guideTab === 'bookmarked' ? (guidesAreMine ? guideBookmarked.filter((g) => g.sets.includes(setId)) : [])
      : guideTab === 'community' ? []
      : guideTab === 'reports' ? [] // the team's panel reads its own lists
      : guidesFor(setId, tribes, guideList);
    return base
      .filter((g) => guideTribes.size === 0 || (g.tribes.length ? g.tribes.some((t) => guideTribes.has(t)) : guideTribes.has('neutral')))
      .filter((g) => m(g.title) || m(g.tagline) || m(g.body));
  }, [setId, tribes, guideTribes, searchQ, guideList, guideTab, guideMine, guideBookmarked, guidesAreMine]);

  // The quest DEFINITIONS to show in the Quests tab — scoped like the cards: every quest whose tribe is neutral
  // or in `tribes`, narrowed further by any selected tribe chips. Sorted lesser → greater → capstone, then name.
  const questTierOrder = { lesser: 0, greater: 1, capstone: 2 } as const;
  const questsToShow = useMemo(() => {
    const tribeSel = [...cats].filter((x): x is Tribe => !NON_TRIBE_CATS.has(x));
    const m = makeSearchMatcher(searchQ);
    return QUEST_DEFS
      .filter((qd) => gatedIn(qd.sets, setId)) // the shown set's quests only
      .filter((qd) => qd.tribe === 'neutral' || tribes.includes(qd.tribe))
      .filter((qd) => tribeSel.length === 0 || tribeSel.includes(qd.tribe))
      .filter((qd) => m(qd.name)) // search matches the quest name
      .sort((a, b) => questTierOrder[a.tier] - questTierOrder[b.tier] || a.name.localeCompare(b.name));
  }, [tribes, cats, searchQ, setId]);

  // Every eligible card: minions whose tribe is neutral or in `tribes`, plus every tavern spell and every
  // quest-reward card whose granting quest is in scope. Buyable tokens are dropped by `BUYABLE_CARDS`; the
  // quest-reward tokens are re-added here (they're the whole point of the Quest Rewards category).
  const allCards = useMemo(() => {
    const inScope = (c: CardDef): boolean => inRunTribes(c, tribes); // the engine's own run-tribe gate (dual types count)
    const minions = pool.buyable.filter(inScope);
    // Evolution units (Spirit Worgen, Taragosa) — shown alongside their tribe's minions though never buyable.
    // Already scoped to THIS set (their source card is in its pool); `inScope` then narrows to the run's tribes.
    const evolutions = EVOLUTION_CARDS.filter(inScope);
    const rewards = QUEST_REWARD_CARDS.filter((x) => x.tribe === 'neutral' || tribes.includes(x.tribe)).map((x) => x.card);
    // De-dupe by id: a card can appear in more than one bucket (Badgington is a buyable Beast AND an Apex Hunt
    // reward). The category filter below re-derives which gallery it shows in from the pool-membership sets.
    const seen = new Set<string>();
    const out: CardDef[] = [];
    // Rune rewards are not tribe-scoped (the Runeforge isn't tribe-bound; `grantRune` ignores the gate) but ARE
    // set-scoped (`runeRewardCardsFor`) — added like spells. The set's
    // Rubies ride with its spells (un-scoped too: Ruby spells are neutral, so a Ruby is findable in any run of it).
    for (const c of [...minions, ...evolutions, ...pool.spells, ...(shardsShown ? CORE_BOOK_CARDS : []), ...RUBIES, ...rewards, ...RUNE_REWARD_CARDS, ...gifts]) {
      if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out;
  }, [tribes, pool, shardsShown, RUBIES, QUEST_REWARD_CARDS, RUNE_REWARD_CARDS, gifts]); // all per-set (+ the Duos toggle): they change only when the shown set does


  const query = searchQ.trim().toLowerCase();
  // Free-text match over a card's name + printed text (and golden text) — powers the search box. Quote the query
  // ("Imp") for a whole-word match; leave it unquoted (Imp) for a loose substring.
  const searchMatch = makeSearchMatcher(searchQ);
  // A minion also matches on its TRIBE (owner report 2026-10-26: "mech" must find the Mech rune rewards, whose text
  // never says Mech), by id and rail label ("mech" / "Mechs"), either tribe of a dual body. Spells, Gifts and
  // Rubies carry a placeholder neutral tribe, so they are matched on name + text only.
  const tribeMatch = (t: Tribe | undefined): boolean => !!t && (searchMatch(t) || searchMatch(CAT_META[t].label));
  const matchText = (c: CardDef): boolean => searchMatch(c.name) || searchMatch(c.text ?? '') || searchMatch(c.goldenText ?? '')
    || (!c.spell && !c.ruby && (tribeMatch(c.tribe) || tribeMatch(c.tribe2)));

  // The Runes / Heroes / Quests tabs render their own galleries — the card gallery (and its tier chart) is empty there.
  const ownGalleryTab = guidesOn || cats.has('quests') || cats.has('runes') || cats.has('heroes');

  // Every card the CURRENT category / keyword / search selection yields, BEFORE the tier chips narrow it — the
  // tier chart counts these (so selecting Tier 3 highlights that bar instead of emptying the other six).
  const inCategory = useMemo(() => {
    if (ownGalleryTab) return [];
    // A text search scans every in-scope card (minions + evolutions + spells + gifts + quest/rune rewards) — with
    // NO rail chips lit it is global, so typing "Imp" surfaces every match. With chips lit it DRILLS DOWN inside
    // the search (owner ask 2026-09-18: search "equip", then narrow by tribe): a lit tribe keeps only matches of
    // that tribe (either tribe of a dual-tribe body); a lit Spells / Gifts / rewards chip keeps only that pool.
    // Tier chips still narrow it (below).
    if (query) {
      const hits = allCards.filter(matchText);
      const tribeSel = [...cats].filter((x): x is Tribe => !NON_TRIBE_CATS.has(x));
      const poolSel = [...cats].filter((x) => NON_TRIBE_CATS.has(x));
      if (tribeSel.length === 0 && poolSel.length === 0) return hits;
      return hits.filter((c) => {
        const tribeOk = tribeSel.length === 0 || tribeSel.includes(c.tribe) || (!!c.tribe2 && tribeSel.includes(c.tribe2));
        const poolOk = poolSel.length === 0
          || (poolSel.includes('spells') && SPELL_POOL_IDS.has(c.id)) || (poolSel.includes('gifts') && giftIds.has(c.id)) || (poolSel.includes('shards') && SHARD_IDS.has(c.id))
          || (poolSel.includes('rewards') && QUEST_REWARD_IDS.has(c.id)) || (poolSel.includes('runeRewards') && RUNE_REWARD_IDS.has(c.id));
        return tribeOk && poolOk;
      });
    }
    // Spells / Gifts / Quest Rewards / Rune Rewards are EXCLUSIVE modes, not additive axes: selecting any shows
    // ONLY those pools (or several, if several are on) and hides the minion gallery entirely. With none selected,
    // the gallery is minions-only — spells never leak into a tribe search unless the player toggles them on.
    // Membership is by pool set (not the `spell` flag), so a minion that's also a reward shows correctly in both.
    const showSpells = cats.has('spells');
    const showGifts = cats.has('gifts');
    const showRewards = cats.has('rewards');
    const showRuneRewards = cats.has('runeRewards');
    const showShards = cats.has('shards');
    const special = showShards || showSpells || showGifts || showRewards || showRuneRewards;
    const tribeSel = [...cats].filter((x): x is Tribe => !NON_TRIBE_CATS.has(x));
    return allCards.filter((c) => {
      if (kw && !kw.match(c)) return false;
      if (special) {
        return (showShards && SHARD_IDS.has(c.id)) || (showRewards && QUEST_REWARD_IDS.has(c.id)) || (showSpells && SPELL_POOL_IDS.has(c.id)) || (showGifts && giftIds.has(c.id)) || (showRuneRewards && RUNE_REWARD_IDS.has(c.id));
      }
      // Minion mode: buyable minions + evolutions only, narrowed by the selected tribes.
      if (!MINION_POOL_IDS.has(c.id)) return false;
      return tribeSel.length === 0 || tribeSel.includes(c.tribe) || (!!c.tribe2 && tribeSel.includes(c.tribe2));
    });
  }, [allCards, cats, kw, query, ownGalleryTab, RUNE_REWARD_IDS, QUEST_REWARD_IDS, SPELL_POOL_IDS, MINION_POOL_IDS, giftIds]); // (matchText derives from `query`, the listed dep)

  const filtered = useMemo(
    () => inCategory.filter((c) => tiers.size === 0 || tiers.has(c.tier)).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)),
    [inCategory, tiers],
  );

  // THE TIER CHART (owner ask 2026-09-18): how the current selection sits along the tiers — one bar per tier,
  // counting `inCategory` (so filtering to Undead shows where the Undead minions fall; Spells shows the spells).
  const tierCounts = useMemo(() => TIERS.map((t) => inCategory.filter((c) => c.tier === t).length), [inCategory]);
  const tierMax = Math.max(1, ...tierCounts);
  // Each bar is STACKED by tribe in rail order (owner ask 2026-09-18: colour-coded by tribe) — so the unfiltered
  // gallery reads as a tribe breakdown per tier, and a single-tribe filter paints its bars in that tribe's colour.
  // Spells / Gifts / rewards carry no tribe worth colouring: they stack as one segment in their rail colour.
  const stackColour = (c: CardDef): string => {
    if (cats.has('gifts') && giftIds.has(c.id)) return '#ffd27a';
    if (cats.has('runeRewards') && RUNE_REWARD_IDS.has(c.id)) return '#c9a4ec';
    if (c.spell || c.ruby) return 'var(--acc)';
    return `var(--t-${c.tribe})`;
  };
  const tierStacks = useMemo(() => {
    const order = [...tribes, 'neutral' as Tribe];
    return TIERS.map((t) => {
      const by = new Map<string, number>();
      for (const c of inCategory) if (c.tier === t) { const k = stackColour(c); by.set(k, (by.get(k) ?? 0) + 1); }
      // Tribe segments in rail order, then the non-tribe colours.
      const keys = [...by.keys()].sort((a, b) => {
        const ia = order.findIndex((tr) => a === `var(--t-${tr})`), ib = order.findIndex((tr) => b === `var(--t-${tr})`);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      return keys.map((k) => ({ colour: k, n: by.get(k)! }));
    });
  }, [inCategory, tribes, cats]); // (stackColour reads `cats`, listed)
  // What the chart is counting, for its caption — mirrors the subtitle's noun.
  const chartNoun = query ? 'matches' : [cats.has('spells') && 'spells', cats.has('shards') && 'Shards', cats.has('gifts') && 'gifts', cats.has('rewards') && 'quest rewards', cats.has('runeRewards') && 'rune rewards'].filter(Boolean).join(' & ') || 'minions';

  // Related-card hover previews (owner ask 2026-09-18): the same popup the shop shows — the token a card summons,
  // the spell it casts, the Ruby it makes — at PRINTED stats (bar the Ruby grant below). Built once per
  // card id; `Card` opens it after the usual hover delay.
  // While the book shows the run's own set, a preview reads the run (a Ruby preview prints the grant it would
  // mint at now, like the shop's); browsing the title or another set, it stays printed.
  const liveRun = browsingRun ? run : undefined;
  // The gallery scroller, the root the lazy cells observe; and how many cells mount up front (about two rows).
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  const eagerN = useMemo(() => (frame ? Math.min(12, eagerCellCount(zoom)) : eagerCellCount(zoom)), [zoom, frame]); // the shell's first screen shows about 12; the rest mount a few a frame
  // (The previews are built per mounted card, in BookCardCell.)

  // A glossary term is a live filter only if at least one in-scope card matches it — otherwise the row
  // renders inert (no dead-end clicks). Scope-aware: a keyword absent from this run's tribes reads inert.
  // Built only while the glossary is up (perf 2026-10-09: it scanned every card's keywords on every open).
  // Cached per set + tribe scope for the session: the answer only changes when the in-scope cards do.
  const clickableTerms = useMemo(() => {
    if (!glossary) return EMPTY_TERMS;
    const key = `${setId}|${tribes.join(',')}`;
    const hit = CLICKABLE_TERMS.get(key);
    if (hit) return hit;
    const s = new Set<string>();
    for (const g of GLOSSARY) for (const it of g.items) if (it.match && allCards.some(it.match)) s.add(it.term);
    CLICKABLE_TERMS.set(key, s);
    return s;
  }, [allCards, glossary, setId, tribes]);

  const toggleTier = (t: number): void =>
    setTiers((prev) => { const next = new Set(prev); if (next.has(t)) next.delete(t); else next.add(t); return next; });
  const toggleCat = (c: Category, add = false): void => {
    // A rail tab while Guides is up leaves Guides for that tab (it selects it fresh, not toggled off).
    if (guidesOn) { setGuidesOn(false); setCats(new Set([c])); return; }
    // THE SHELL's RAIL: one behaviour for the whole rail, and what is lit is what shows. A plain press switches to that row,
    // and a press on the lit row goes back to All minions. Ctrl / Shift + press adds or drops a tribe, among tribes only.
    if (frame) {
      setCats((prev) => {
        if (add && !NON_TRIBE_CATS.has(c)) {
          const next = new Set([...prev].filter((x) => !NON_TRIBE_CATS.has(x)));
          if (next.has(c)) next.delete(c); else next.add(c);
          return next;
        }
        return prev.size === 1 && prev.has(c) ? new Set() : new Set([c]);
      });
      return;
    }
    setCats((prev) => { const next = new Set(prev); if (next.has(c)) next.delete(c); else next.add(c); return next; });
  };

  // Click a glossary term → scope the gallery to the minions that carry it. Clears the tribe/tier filters
  // (so you see the full set), swaps back to the gallery, and shows a clearable chip in the tier bar.
  const filterByKeyword = (it: GlossItem): void => {
    if (!it.match) return;
    setKw({ term: it.term, icon: it.icon, mechId: it.mechId, match: it.match });
    setCats(new Set());
    setTiers(new Set());
    setGlossary(false);
    setGuidesOn(false);
  };

  // ...and the rail with it. A row this set does not have goes back to All minions.
  useEffect(() => {
    if (!frame) return;
    if ([...cats].some((c) => !categories.includes(c))) { setCats(new Set()); return; }
    if (asked) return; // a parchment's visit is not the player's own choice of where the book opens
    try { localStorage.setItem(BOOK_CATS_KEY, JSON.stringify([...cats])); } catch { /* a convenience only */ }
  }, [frame, cats, categories]);

  // THE SHELL: every rail, filter, search or view change starts at the top of its list. Before paint, so no jump shows.
  useLayoutEffect(() => {
    if (!frame) return;
    for (const el of document.querySelectorAll('.phb-book :is(.book-grid, .bookguides, .book-gloss-body, .wiki-list)')) el.scrollTop = 0;
  }, [frame, cats, tiers, kw, rules, glossary, guidesOn, runeTribes, runeForges, guideTribes, guideTab, searchQ, duos, setId]);

  // THE SHELL on touch: the whole cell answers a finger, the plate's edge and the gap round the card too (the card's own tap
  // opens the large view); and a held rune opens its large view like a tapped one.
  const cellTap = (e: ReactMouseEvent<HTMLDivElement>): void => {
    if (!lastTouchWasTap()) return;
    const t = e.target as Element;
    if (t.closest('.card, .runecard')) return;
    // A plate overhangs its cell, so a press in the gap between cells goes to the nearest card (one read, on a tap only).
    const near = (): Element | undefined => {
      let best: Element | undefined; let min = Infinity;
      for (const c of e.currentTarget.querySelectorAll('.book-cell')) {
        const r = c.getBoundingClientRect();
        const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
        if (d < min) { min = d; best = c; }
      }
      return best;
    };
    (t.closest('.book-cell') ?? near())?.querySelector<HTMLElement>('.card, .runecard')?.click();
  };
  const runeHold = (e: ReactMouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    (e.target as Element).closest<HTMLElement>('.runecard')?.click();
  };

  // The book's three PARTS, so a host can frame them its own way (the app shell's page, `frame` below): the live
  // subtitle, the header controls (search + card size) and the body (a codex panel, or the tier row + rail + gallery).
  const subtitle: string = rules
      ? 'Rules & how-to. Search any question.'
      : glossary
      ? 'Keywords & abilities. Click one to see its minions.'
      : query && guidesOn
        // The Guides tab says what its pill shows. The Community list is searched on the server, so it
        // has no count here.
        ? `${guidesSubtitle(guideTab, guidesToShow.length, SETS[setId].name, true)}${guideTab === 'community' || guideTab === 'reports' ? '' : ` for "${searchQ.trim().replace(/^"(.*)"$/, '$1')}"`}`
      : query
        ? `${(cats.has('quests') ? questsToShow.length : cats.has('runes') ? runesToShow.length : cats.has('heroes') ? heroesToShow.length : filtered.length)} result${
            (cats.has('quests') ? questsToShow.length : cats.has('runes') ? runesToShow.length : cats.has('heroes') ? heroesToShow.length : filtered.length) === 1 ? '' : 's'
          } for "${searchQ.trim().replace(/^"(.*)"$/, '$1')}"`
      : guidesOn
        ? guidesSubtitle(guideTab, guidesToShow.length, SETS[setId].name, false)
      : cats.has('heroes')
        ? `${heroesToShow.length} heroes. Every champion and their power.`
        : cats.has('runes')
        ? (frame ? `${runesToShow.length} runes in this set` : `${runesToShow.length} runes. This set's Basic and Epic Runeforge stock.`)
        : cats.has('quests')
        ? `${questsToShow.length} quests ${browsingRun ? 'available this run' : 'in the game'}`
        : `${filtered.length} ${
            [cats.has('spells') && 'spells', cats.has('shards') && 'Shards', cats.has('gifts') && 'gifts', cats.has('rewards') && 'quest rewards', cats.has('runeRewards') && 'rune rewards']
              .filter(Boolean)
              .join(' & ') || 'minions'
          } ${!browsingRun || cats.has('runeRewards') || cats.has('gifts') ? 'in the game' : 'findable this run'}`;
  // HOW MANY ARE ON SCREEN, in the filter row (owner 2026-11-25, R-COMPENDIUM-COUNT-01): what every filter and the search left. The shell's book
  // only: the classic window prints it in its subtitle.
  const [countN, countNoun] = cats.has('heroes') ? [heroesToShow.length, 'heroes'] : cats.has('runes') ? [runesToShow.length, 'runes'] : cats.has('quests') ? [questsToShow.length, 'quests'] : [filtered.length, chartNoun];
  const controls = (
    <>
      {frame && !codex && showSetPicker && <CompendiumSetPicker options={setOptions} value={setId} onChange={pickSet} />}
            {!codex && (
              <input
                className="book-search"
                type="search"
                placeholder={frame ? 'Search' : 'Search… (Imp, or "Imp" exact)'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search cards, quests, and runes by name or text"
              />
            )}
            {!codex && (
              <div className="book-zoom" role="group" aria-label="Card size">
                <button
                  className="book-zoom-btn"
                  onClick={() => setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - ZOOM_STEP) * 10) / 10))}
                  disabled={zoom <= ZOOM_MIN}
                  aria-label="Smaller cards (more per screen)"
                >−</button>
                <span className="book-zoom-val">{Math.round(zoom * 100)}%</span>
                <button
                  className="book-zoom-btn"
                  onClick={() => setZoom((z) => Math.min(ZOOM_MAX, Math.round((z + ZOOM_STEP) * 10) / 10))}
                  disabled={zoom >= ZOOM_MAX}
                  aria-label="Bigger cards (fewer per screen)"
                >+</button>
              </div>
            )}
    </>
  );
  const body = (
        rules ? (
          <CompendiumRules />
        ) : glossary ? (
          /* The glossary panel — replaces the tier bar + gallery with the keyword codex. */
          <div className="book-gloss-body">
            {GLOSSARY.map((group) => (
              <section className="gloss-group" key={group.title}>
                <h3 className="gloss-grouphead">{group.title}</h3>
                {group.items.map((it) =>
                  clickableTerms.has(it.term) ? (
                    <button className="gloss-row is-click" key={it.term} onClick={() => filterByKeyword(it)} aria-label={`Show minions with ${it.term}`}>
                      <span className="gloss-ico">{glossIcon(it)}</span>
                      <span className="gloss-txt">
                        <span className="gloss-term">{it.term}</span>
                        <span className="gloss-def">{it.def}</span>
                      </span>
                    </button>
                  ) : (
                    <div className="gloss-row" key={it.term}>
                      <span className="gloss-ico">{glossIcon(it)}</span>
                      <span className="gloss-txt">
                        <span className="gloss-term">{it.term}</span>
                        <span className="gloss-def">{it.def}</span>
                      </span>
                    </div>
                  ),
                )}
              </section>
            ))}
          </div>
        ) : (
          <>
        {/* Tier filters across the top (multi-select), the tier chart centred beside them, and the active keyword
            filter at the far right. ALWAYS rendered — it used to unmount on the Runes / Heroes tabs (their pools
            aren't tiered), which dropped the whole window by a row every time you switched (owner report
            2026-09-18). Now the bar holds its place; on those tabs the chips dim and the chart goes quiet. */}
        <div className={`book-tiers${ownGalleryTab ? ' is-inert' : ''}${ownGalleryTab && !guidesOn && !cats.has('runes') && !kw && (frame || !showSetPicker) ? (frame ? ' is-countonly' : ' is-bare') : ''}`}>
          <span className="book-axislabel">Tier</span>
          {TIERS.map((t) => (
            <button
              key={t}
              className={`book-tier${tiers.has(t) ? ' on' : ''}`}
              onClick={() => toggleTier(t)}
              aria-pressed={tiers.has(t)}
              disabled={ownGalleryTab}
              aria-label={ownGalleryTab ? 'This tab is not organised by tier' : `Tier ${t}`}
            >
              {t}
            </button>
          ))}
          {/* GILDED sits with the tier chips (owner 2026-10-09: "move the Gilded button next to the minion tiers"):
              both shape the card gallery, so it goes quiet with them on the untiered tabs. */}
          <span className="book-tiers-div" aria-hidden="true" />
          <button
            className={`book-gilded${gilded ? ' on' : ''}`}
            onClick={() => setGilded((g) => !g)}
            aria-pressed={gilded}
            disabled={ownGalleryTab}
            aria-description="Show every card's tripled (Gilded) form"
          >
            <span className="book-gilded-ico" aria-hidden="true" /> Gilded
          </button>
          {/* DUOS (owner ask 2026-10-30: "add a duos flag next to gilded"): the Gilded toggle's twin. It adds the Duos-only
              cards (and the Duos runes, on the Runes tab) to the book, so it stays live on the Runes tab. */}
          <button
            className={`book-gilded book-duos${duos ? ' on' : ''}`}
            onClick={() => setDuos((d) => !d)}
            aria-pressed={duos}
            disabled={guidesOn || cats.has('quests')}
            aria-description="Add the Duos-only cards to the book"
          >
            Duos
          </button>
          <div className="book-chart" role="group" aria-label={`${chartNoun} by tier`}>
            {/* Guides first: a rail tab left lit under the Guides view must not swap in its own filters (R-COMPENDIUM-GUIDES-FILTER-01). */}
            {guidesOn ? (
              /* Guides aren't tiered: the chart space carries their tribe filter, like the Runes tab's. */
              <div className="book-runetribes book-guidetribes" role="group" aria-label="Filter guides by tribe">
                <span className="book-chart-cap">guides by tribe</span>
                <button
                  className={`book-runetribe${guideTribes.size === 0 ? ' on' : ''}`}
                  style={{ '--c': 'var(--ui-title)' } as CSSProperties}
                  onClick={() => setGuideTribes(new Set())}
                  aria-pressed={guideTribes.size === 0}
                  aria-label="Every guide"
                >
                  <img className="book-guides-all" decoding="sync" src={`${import.meta.env.BASE_URL}menu/guides.webp`} alt="" draggable={false} />
                  <span>All</span>
                </button>
                {[...tribes, 'neutral' as Tribe].map((t) => (
                  <button
                    key={t}
                    className={`book-runetribe${guideTribes.has(t) ? ' on' : ''}`}
                    style={{ '--c': `var(--t-${t})` } as CSSProperties}
                    onClick={() => setGuideTribes((prev) => { const next = new Set(prev); if (next.has(t)) next.delete(t); else next.add(t); return next; })}
                    aria-pressed={guideTribes.has(t)}
                    aria-label={t === 'neutral' ? 'Neutral guides' : `${CAT_META[t].label} guides`}
                  >
                    <span>{CAT_META[t].label}</span>
                  </button>
                ))}
              </div>
            ) : cats.has('runes') ? (
              /* Runes aren't tiered — the chart space carries the tribe filter instead (owner ask 2026-09-18). */
              <div className="book-runetribes" role="group" aria-label="Filter runes by tribe">
                <span className="book-chart-cap">runes by tribe</span>
                {/* The set's tribes, then NEUTRAL (the untribed runes), styled the same. */}
                {[...tribes, 'neutral' as Tribe].map((t) => (
                  <button
                    key={t}
                    className={`book-runetribe${runeTribes.has(t) ? ' on' : ''}`}
                    style={{ '--c': `var(--t-${t})` } as CSSProperties}
                    onClick={() => setRuneTribes((prev) => { const next = new Set(prev); if (next.has(t)) next.delete(t); else next.add(t); return next; })}
                    aria-pressed={runeTribes.has(t)}
                    aria-label={t === 'neutral' ? 'Runes with no tribe' : `Runes that name ${CAT_META[t].label}`}
                  >
                    <span>{CAT_META[t].label}</span>
                  </button>
                ))}
                {/* BASIC / EPIC (owner ask 2026-10-23): which forge the rune comes from. ANDs with the tribe pills. */}
                <span className="book-chart-cap book-runeforge-cap">forge</span>
                {(['basic', 'epic'] as const).map((f) => (
                  <button
                    key={f}
                    className={`book-runetribe book-runeforge${runeForges.has(f) ? ' on' : ''}`}
                    style={{ '--c': f === 'epic' ? '#b078e6' : 'var(--ui-title)' } as CSSProperties}
                    onClick={() => setRuneForges((prev) => { const next = new Set(prev); if (next.has(f)) next.delete(f); else next.add(f); return next; })}
                    aria-pressed={runeForges.has(f)}
                    aria-label={f === 'epic' ? 'Epic runes' : 'Basic runes'}
                  >
                    <span>{f === 'epic' ? 'Epic' : 'Basic'}</span>
                  </button>
                ))}
              </div>
            ) : ownGalleryTab ? (
              <span className="book-chart-quiet">not tiered</span>
            ) : (
              <>
                <span className="book-chart-cap">{chartNoun} by tier</span>
                {TIERS.map((t, i) => {
                  const n = tierCounts[i]!;
                  const on = tiers.size === 0 || tiers.has(t);
                  return (
                    <button
                      key={t}
                      className={`book-bar${on ? '' : ' is-off'}${tiers.has(t) ? ' is-picked' : ''}${n === 0 ? ' is-empty' : ''}`}
                      style={{ '--h': n / tierMax } as CSSProperties}
                      onClick={() => toggleTier(t)}
                      aria-pressed={tiers.has(t)}
                      aria-label={`Tier ${t}: ${n} ${chartNoun}`}
                    >
                      <span className="book-bar-n">{n}</span>
                      <span className="book-bar-fill">
                        {tierStacks[i]!.map((seg) => (
                          <span key={seg.colour} className="book-bar-seg" style={{ '--seg-c': seg.colour, '--seg-h': seg.n / tierMax } as CSSProperties} />
                        ))}
                      </span>
                      <span className="book-bar-t">{t}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
          {/* The far-right cluster: the active keyword chip (when one is on), then the SET PICKER (dev only), always
              last. Not rendered at all when it would be empty, so a player build's tribe pills centre in the space
              right of Gilded instead of leaving a gap where the picker was. */}
          {frame && !guidesOn && <span className="book-count" aria-hidden="true"><b>{countN}</b> {countNounFor(countN, countNoun)}</span>}
          {(kw || (showSetPicker && !frame)) && <div className="book-tiers-end">
            {kw && (
              <button className="book-kwchip" onClick={() => setKw(null)} aria-label="Clear keyword filter">
                {glossIcon(kw)} {kw.term} <span className="book-kwx">✕</span>
              </button>
            )}
            {showSetPicker && !frame && <CompendiumSetPicker options={setOptions} value={setId} onChange={pickSet} />}
          </div>}
        </div>

        <div className="book-main">
          {/* Tribe + Spells filters down the left (multi-select). */}
          <div className="book-rail">
            {categories.map((c, i) => (
              <Fragment key={c}>
                {/* Group captions (polish 2026-10-09): the minion tribes first, then the other galleries. */}
                {i === 0 && <span className="book-railcap">Minions</span>}
                {i === 0 && frame && (
                  <button
                    className={`book-cat phb-all${!guidesOn && cats.size === 0 ? ' on' : ''}`}
                    style={{ '--c': 'var(--ui-title)' } as CSSProperties}
                    onClick={() => { setGuidesOn(false); setCats(new Set()); }}
                    aria-pressed={!guidesOn && cats.size === 0}
                  >
                    <span className="book-catlabel">All minions</span>
                  </button>
                )}
                {c === 'spells' && <span className="book-railcap">Library</span>}
                <button
                  className={`book-cat${!guidesOn && cats.has(c) ? ' on' : ''}`}
                  style={{ '--c': c === 'spells' ? 'var(--acc)' : c === 'shards' ? '#3fcf8e' : c === 'rewards' ? 'var(--gold)' : c === 'quests' ? 'var(--acc-dk)' : c === 'runes' ? '#b078e6' : c === 'gifts' ? '#ffd27a' : c === 'runeRewards' ? '#c9a4ec' : c === 'heroes' ? '#e0b34a' : `var(--t-${c})` } as CSSProperties}
                  onClick={(e) => toggleCat(c, e.ctrlKey || e.metaKey || e.shiftKey)}
                  aria-pressed={!guidesOn && cats.has(c)}
                  aria-label={CAT_META[c].label}
                >
                  {railArt.get(c)
                    ? <img className="book-catface" decoding="sync" src={railArt.get(c)} alt="" draggable={false} />
                    : <span className="book-catico"><Icon name={CAT_META[c].icon} /></span>}
                  <span className="book-catlabel">{CAT_META[c].label}</span>
                </button>
              </Fragment>
            ))}
          </div>

          {/* The scrolling gallery — cards, the quest DEFINITIONS (Quests tab), the runes (Runes tab), or the
              heroes (Heroes tab). */}
          {guidesOn ? (
            <CompendiumGuides guides={guidesToShow} tribes={tribes} setTribes={SETS[setId].tribes} run={liveRun} setId={setId} pillTribes={guidePills} search={searchQ} />
          ) : cats.has('heroes') ? (
            heroesToShow.length > 0 ? (
          frame ? (
            <div key="heroes" className="book-grid is-heroes phh-grid" ref={setGridEl}>
              {/* The rows on screen plus half a screen: the rest mount ahead of the scroll, a few a frame. */}
              <LazyRootProvider root={gridEl} lookahead="50%">
                {heroesToShow.map((h, i) => <LazyCell key={h.id} eager={i < eagerN}>{() => <PhHeroTile h={h} onOpen={setHeroPop} />}</LazyCell>)}
              </LazyRootProvider>
            </div>
          ) : (
          <div className="book-grid is-heroes">
                {heroesToShow.map((h) => {
                  const art = heroArt(h.id);
                  return (
                    <div className="book-cell" key={h.id}>
                      {h.duosOnly && <DuosTag />}
                      <div className="bookhero">
                        <div className="bookhero-art">
                          {art ? <img decoding="sync" src={art} alt={h.name} draggable={false} /> : <Icon name="shield" />}
                        </div>
                        <div className="bookhero-name">{h.name}</div>
                        <div className="bookhero-hp" aria-label="Starting Health + Armor">
                          <Icon name="heart" />{h.resolve}
                          {h.armor > 0 && <span className="bookhero-armor" aria-description="Starting Armor">+{h.armor}</span>}
                        </div>
                        <div className="bookhero-pw" data-refs={`hero:${h.id}`}><b>{h.power.name}</b> · <RosslerRuleText text={h.power.text} /></div>
                        {h.power.unlockWave && h.power.unlockWave > 1 && (
                          <div className="bookhero-lock">Unlocks turn {h.power.unlockWave}</div>
                        )}
                        <BookHeroAncients heroId={h.id} />
                      </div>
                    </div>
                  );
                })}
              </div>
              )
            ) : (
              <div className="book-empty">No heroes match your search.</div>
            )
          ) : cats.has('runes') ? (
            <div className="book-grid is-runes" ref={setGridEl} onClick={frame ? cellTap : undefined} onContextMenu={frame ? runeHold : undefined}>
              <LazyRootProvider root={gridEl}>
                {runesToShow.map((r, i) => (
                  <LazyCell key={r.id} eager={i < eagerN}>{() => <><RuneCard rune={r} affordable onBuy={frame ? () => openRuneInspect({ rune: r, affordable: false, pick: NOOP, fromBook: true }) : NOOP} />{r.duos && <DuosTag />}</>}</LazyCell>
                ))}
              </LazyRootProvider>
            </div>
          ) : cats.has('quests') ? (
            questsToShow.length > 0 ? (
              <div className="book-grid">
                {questsToShow.map((q) => (
                  <div className="book-cell" key={q.id}>
                    <QuestCard quest={q} onBuy={() => {}} readOnly />
                  </div>
                ))}
              </div>
            ) : (
              <div className="book-empty">No quests for these tribes.</div>
            )
          ) : filtered.length > 0 ? (
            // `--book-zoom` scales the grid's card metrics (see styles.css); `plated` gives every card the
            // same carved PLATE it wears in hand, so the Compendium reads as the game does (owner 2026-08-02).
            <div className="book-grid" ref={setGridEl} style={{ '--book-zoom': zoom } as CSSProperties} onClick={frame ? cellTap : undefined}>
              <LazyRootProvider root={gridEl}>
                {filtered.map((c, i) => (
                  <BookCardCell key={c.id} card={c} gilded={gilded} liveRun={liveRun} eager={i < eagerN} press={!!frame} />
                ))}
              </LazyRootProvider>
            </div>
          ) : (
            <div className="book-empty">No cards match these filters.</div>
          )}
          {frame && heroPop && <PhHeroPop h={heroPop} heroes={heroesToShow} onPick={setHeroPop} onClose={() => setHeroPop(null)} />}
        </div>
          </>
        )
  );
  const view: CompendiumView = rules ? 'rules' : glossary ? 'glossary' : guidesOn ? 'guides' : 'cards';
  const pickView = (v: CompendiumView): void => { setRules(v === 'rules'); setGlossary(v === 'glossary'); setGuidesOn(v === 'guides'); };
  if (frame) return <>{frame({ subtitle, controls, body, view, pickView, codex })}</>;

  return (
    <div className="book-ov" role="dialog" aria-label={`Compendium. Press Esc${keyLabelOf('compendium') ? ` or ${keyLabelOf('compendium')}` : ''} to close.`}
      onMouseDown={(e) => { pressBeganOnSurround.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressBeganOnSurround.current && e.target === e.currentTarget) closeBook(); }}>
      <div className="book" onClick={(e) => e.stopPropagation()}>
        {/* The window's painted frame (the Runeforge frame's corners + rails, compendium.css) carries two crests: the
            top one over the title, the foot one under the gallery. Decorative, inert. */}
        <span className="book-crest" aria-hidden="true" />
        <span className="book-crest book-crest-foot" aria-hidden="true" />
        {/* THE HEADER (polish 2026-10-09): a three-part title bar under the frame's crest. Left, the three views as
            menu tabs; centre, the name and the live subtitle; right, search, card size and close. */}
        <div className="book-head">
          <div className="book-head-l">
            <div className="book-views" role="group" aria-label="Compendium views">
              <button
                className={`book-gloss book-rules${rules ? ' on' : ''}`}
                onClick={() => { setRules((r) => !r); setGlossary(false); setGuidesOn(false); }}
                aria-pressed={rules}
                aria-description="Rules. Search how anything in the game works."
              >
                <img className="book-rules-ico" decoding="sync" src={rulesQuestionArt} alt="" draggable={false} /> Rules
              </button>
              <button
                className={`book-gloss${glossary ? ' on' : ''}`}
                onClick={() => { setGlossary((g) => !g); setRules(false); setGuidesOn(false); }}
                aria-pressed={glossary}
                aria-description="Glossary. Every keyword and trigger, defined."
              >
                <img className="book-rules-ico" decoding="sync" src={`${import.meta.env.BASE_URL}menu/glossary.webp`} alt="" draggable={false} /> Glossary
              </button>
              <button
                className={`book-gloss${guidesOn ? ' on' : ''}`}
                onClick={() => { setGuidesOn((g) => !g); setRules(false); setGlossary(false); }}
                aria-pressed={guidesOn}
                aria-description="Guides. Build guides for this set, the same ones as the lobby rail."
              >
                <img className="book-rules-ico" decoding="sync" src={`${import.meta.env.BASE_URL}menu/guides.webp`} alt="" draggable={false} /> Guides
              </button>
            </div>
          </div>
          <div className="book-head-c">
            <div className="book-titleblock">
              <div className="book-titletext">
                <div className="book-title">Compendium</div>
                <div className="book-sub">{subtitle}</div>
              </div>
            </div>
          </div>
          <div className="book-head-r">
            {controls}
            <button className="book-close" onClick={closeBook} aria-label="Close (Tab / Esc)">✕</button>

          </div>
        </div>

        {body}
      </div>
    </div>
  );
}
