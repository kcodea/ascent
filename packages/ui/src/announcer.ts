/**
 * THE ANNOUNCER (owner ask 2026-09-23): *"i added announcer sfx here … I named them for when they should
 * trigger. they shouldn't trigger more than once per game, though. and they shouldn't trigger back to back for
 * things like equipment or triples etc."* Plus: *"we'll need an announcer toggle and audio channel as well,
 * similar to music."*
 *
 * One-shot voice lines on game moments, driven from the store like the music (`syncAnnouncer(state, prev)`
 * on every store update, React-free) and spoken through a PRIORITY QUEUE, not a FIFO:
 *
 *  · ONCE PER EVENT PER RUN, tracked in the store's `announced` slice (persisted with the autosave, keyed by the
 *    run seed, reset by every new run) so a Save & Continue never replays a line. Three events may speak twice
 *    (BackToShop and Triple at least ANNOUNCER_REPEAT_GAP_WAVES waves apart, Knockout at least
 *    ANNOUNCER_KNOCKOUT_GAP_WAVES apart). Exceptions added 2026-09-25: the generic random buy lines speak up to
 *    ANNOUNCER_RANDOM_BUY_MAX times (ANNOUNCER_RANDOM_BUY_GAP_WAVES apart), and TimeRunningOut every Shop turn.
 *  · The VARIANT (which take) is a fresh RANDOM pick every time (owner 2026-09-25: "random pick every time, no
 *    seeds") from the takes NOT YET HEARD this game: THE NO-REPEAT BAG (owner 2026-09-25: "we have a global rule to
 *    never repeat lines except maybe the generic random buys sometimes?"). The bag is the slice's `heard`, persisted
 *    like `fired`, so a Save & Continue keeps it. An event whose every take has been heard goes SILENT for the rest
 *    of the game, except the REUSABLE_BAG events (the four generic random buys and TimeRunningOut), which
 *    reshuffle and start over. ACROSS games the pick is dealt from THE DECK (announcerDeck.ts, owner 2026-11-15): a
 *    take dealt in one game stays out of the next games until every take of that moment has been dealt.
 *  · THE CHANCE TABLE (`ANNOUNCER_CHANCE` in announcerConfig.ts, a Chance dial per event in the Announcer tuner):
 *    below 1, an event's moment rolls a SEEDED chance from the run seed + event + wave + index (`announcerRoll`),
 *    so a replay rolls the same way. The generic buy lines 6% per qualifying buy, Round 7 10%, everything else 1.
 *  · SPECIALTY lines (SPECIALTY_EVENTS: a named card bought, an Ale cast) speak the first time the thing happens
 *    in a game; a dropped one tries again the next time, at most as many tries as it has takes.
 *  · A GLOBAL COOLDOWN, in TWO GAPS (owner 2026-11-16: "lets do the two gaps"): a BIG moment (priority
 *    ANNOUNCER_BIG_MOMENT_PRIORITY and up: results, standings, knockouts, triples) may speak
 *    ANNOUNCER_BIG_COOLDOWN_MS after the previous line; every other line waits the full ANNOUNCER_COOLDOWN_MS.
 *    No line within its own gap of the previous one, and never while a line is
 *    playing. An event that lands inside the cooldown is DROPPED, not queued (that is what stops the Equipment →
 *    Triple → TierSix chatter on one turn). A dropped event stays unfired: it may speak later if its moment
 *    recurs (BackToShop, a later Equipment) and is still valid (TierSix cannot recur).
 *  · PRIORITY with a SHELF LIFE: when several events are pending at once the highest priority speaks and the
 *    rest are dropped; combat lines expire when the next shop opens, shop lines when combat starts; the two
 *    end-of-game lines never expire and wait out the cooldown.
 *  · TIMING: the Face Omen lines wait ANNOUNCER_FACE_OMEN_DELAY_MS after the flip, the return-to-shop lines (and a
 *    forge that opens with the return) ANNOUNCER_BACK_TO_SHOP_DELAY_MS after `resolveCombat` (owner 2026-09-23:
 *    "they play too quickly and should be offset by about 1s").
 *  · SILENCE RULES: nothing in the first ANNOUNCER_COMBAT_SILENCE_MS of a combat resolution; nothing over the
 *    music's turn-1 fade-in (GameStart waits until ANNOUNCER_GAME_START_DELAY_MS); never on the title, in a
 *    tutorial, a sandbox rig or a replay; a Skip (`stopAllAudio`) or leaving the run cancels the queue and the
 *    playing line at once (ANNOUNCER_STOP_FADE_MS).
 *  · NO per-game line cap (owner 2026-09-25: "we can remove a max number of things the announcer says, as long as we
 *    have the cooldown and stuff"). The cooldown, once-per-event rule, priority and shelf life keep it from chattering.
 *
 * AUDIO: its OWN channel — a third gain on the SFX AudioContext (like the music's), with its own volume + mute
 * (`ascent.announcervol.v2`, `ascent.announcermuted`; the slider defaults to 50, which plays gain 0.7), NOT ducked by the Game-sounds mute or slider.
 * The clips are PUBLIC files (`apps/web/public/announcer/`), fetched + decoded LAZILY on first need into a
 * cached buffer (never the eager `import.meta.glob` bank in sfx.ts). Without Web Audio an HTMLAudioElement per
 * line carries the level. Lines never overlap each other.
 */
import { isPostGameHeld, onPostGameRelease } from './locationReveal/postGameHold';
import { CARD_INDEX } from '@game/content';
import { ALE_IDS, TRIBES, forkBaseId, type Tribe } from '@game/core';
import {
  boardIntel, chooseBothActive, chooseBothStateOf, CONFIG, defIsTribe, offerBuyStats, pairRunLobby, playerOpponent, roundLossCap, seatsAliveOf, type CapLiftRule, type PreparedBoard, type RunLobby,
  type RunState, type ShopCard,
} from '@game/sim';
import { runeTally } from './runeTally';
import { isEntered } from './entered';
import { ANNOUNCER_DECK_KEY, dealTake, parseDeck, type AnnouncerDeck } from './announcerDeck';
import { DEFAULT_SLIDER, sliderToGain } from './audio/volumeCurve';
import { masterLevel, masterOutput, onMasterChange } from './audio/master';
import { createLineCache } from './audio/lineCache';
import { audioBufferBytes } from './audio/phoneAudio';
import { ANNOUNCER_CHANCE, announcerEventChance, announcerEventOffset, announcerEventVolume, announcerLineGain } from './announcerConfig';
import { isMusicWanted, isWatchScreen, MUSIC_FADE_MS, MUSIC_START_DELAY_MS, type MusicStateLike } from './music';
import { COMBAT_MOMENT_EVENTS, COMBAT_SPECIAL_EVENTS, finalMoments, newCombatScan, scanCombat, type CombatScan, type FrameAt, type UnitStats } from './announcerCombat';
import type { CombatEvent, MinionSnapshot } from '@game/core';
import {
  type AnnouncedSlice, type AnnouncerEvent, announcedFor, firedWaves, hasFired, heardTakes, UNCAPPED_EVENTS, withAnnounced,
} from './announcerSlice';

export type { AnnouncerEvent } from './announcerSlice';
export { ANNOUNCER_CHANCE } from './announcerConfig';

// ── The constants (one name each; the tests and the devlog read these) ──────────────────────────────────────
/** No line within this of the previous one ending. THE cooldown. */
export const ANNOUNCER_COOLDOWN_MS = 15_000; // 12 s until 2026-11-15, then 25 s for a day (owner 2026-11-16: "lets have filler wait 15 seconds")
/** The SHORT gap, for the big moments (owner 2026-11-16: "lets do the two gaps"). The one 25 s gap of 2026-11-15 dropped most fight
 *  results and standings lines, because they land seconds after the start-of-combat line: the game went quiet. */
export const ANNOUNCER_BIG_COOLDOWN_MS = 10_000;
/** A moment at this priority or above is BIG and waits only the short gap (Triple, 30, is the lowest one). */
export const ANNOUNCER_BIG_MOMENT_PRIORITY = 30;
/** Lines per game, GameWon / GameLoss excepted. 8 at first; the owner raised it to 15 with the second batch of
 *  lines (2026-09-24). */
/** GameStart: after the first shop lands, past the music's 3 s start + its fade-in. */
export const ANNOUNCER_GAME_START_DELAY_MS = MUSIC_START_DELAY_MS + 1000;
/** No line over the music's turn-1 fade-in: the quiet window after a wave-1 run lands. */
export const ANNOUNCER_TURN_ONE_QUIET_MS = MUSIC_START_DELAY_MS + MUSIC_FADE_MS;
/** Nothing in the first 3 s of a combat resolution (the lines detected DURING the fight: the verdict lines, the
 *  combat board stat). The Face Omen lines are the entry itself and sit inside this window on purpose. */
export const ANNOUNCER_COMBAT_SILENCE_MS = 3000;
/** The Face Omen lines (EnteringCombat / AfterLoss / StartCombatUnder10hp) wait out the combat-start stinger +
 *  wipe. 600 ms at first; the owner heard them "too quickly" and asked for about a second more (2026-09-23). */
export const ANNOUNCER_FACE_OMEN_DELAY_MS = 3000; // 1600 until 2026-11-15 (owner: "start of combat should go from 1.6 to 3 seconds")
/** The return-to-shop lines (BackToShop, TopFour / TopTwo, a forge opening WITH the return) wait out the return
 *  wipe. They used to fire the instant `resolveCombat` landed (~30 ms); same owner ask, about a second later. */
export const ANNOUNCER_BACK_TO_SHOP_DELAY_MS = 1000;
/** GameWon / GameLoss: into the rank / post-game screen. */
export const ANNOUNCER_END_DELAY_MS = 1000;
/** Equipment: let the equipment SFX land first. */
export const ANNOUNCER_EQUIPMENT_DELAY_MS = 400;
/** A cancelled line's fade (Skip, leaving the run). */
export const ANNOUNCER_STOP_FADE_MS = 100;
/** "Under 10 hp": Resolve at or below this, Armor not counted. */
export const ANNOUNCER_LOW_RESOLVE = 10;
/** Losing a fight the odds gave the player at least this. */
export const ANNOUNCER_HIGH_ODDS = 0.65;
/** Winning a fight the odds gave the player at most this. */
export const ANNOUNCER_LOW_ODDS = 0.35;
/** A minion at or above this Attack or Health. */
export const ANNOUNCER_BIG_STAT = 100;
/** BackToShop: at most this many per game, the first no earlier than this wave. */
export const ANNOUNCER_BACK_TO_SHOP_MAX = 2;
export const ANNOUNCER_BACK_TO_SHOP_MIN_WAVE = 2;
/** Triple: at most this many per game. */
export const ANNOUNCER_TRIPLE_MAX = 2;
/** A repeatable event's second line comes at least this many waves after its first. */
export const ANNOUNCER_REPEAT_GAP_WAVES = 5;
/** Knockout: at most this many per game, the second at least this many waves after the first. */
export const ANNOUNCER_KNOCKOUT_MAX = 2;
export const ANNOUNCER_KNOCKOUT_GAP_WAVES = 1;
/** BigHit: the damage your win deals the opposing hero (round-capped, what the hero actually takes) at or above this. */
export const ANNOUNCER_BIG_HIT = 15;
/** ComebackWin: a win right after at least this many losses in a row. */
export const ANNOUNCER_COMEBACK_LOSSES = 3;
/** FlawlessVictory: a win with no friendly minion dying, from this wave on. */
export const ANNOUNCER_FLAWLESS_MIN_WAVE = 5;
/** GoldenArmy: this many gilded minions on the board at once. */
export const ANNOUNCER_GOLDEN_ARMY = 3;
/** RichTurn: a Shop turn that opens with at least this much Gold. */
export const ANNOUNCER_RICH_GOLD = 20;
/** BigSpender: at least this much Gold spent this turn while still holding at least ANNOUNCER_BIG_SPENDER_LEFT. */
export const ANNOUNCER_BIG_SPENDER_SPENT = 20;
export const ANNOUNCER_BIG_SPENDER_LEFT = 10;
/** ShopBigBuff: a Shop minion offer at MORE than this Attack. */
export const ANNOUNCER_SHOP_BIG_ATTACK = 50;
/** TribeFour: this many minions of one tribe bought in one Shop turn. */
export const ANNOUNCER_TRIBE_BUYS = 4;
/** The generic buy lines' chance per qualifying buy: 6% (owner 2026-09-25, was 10%). The live value is the tuner's
 *  `ANNOUNCER_CHANCE` table (announcerConfig.ts); this is its default, exported for the tests. */
export const ANNOUNCER_RARE_CHANCE = ANNOUNCER_CHANCE.randomCardBuy;
/** The generic random buy lines: up to this many per game, at least ANNOUNCER_RANDOM_BUY_GAP_WAVES apart (owner
 *  2026-09-25: the one exception to the no-repeat rule). */
export const ANNOUNCER_RANDOM_BUY_MAX = 3;
export const ANNOUNCER_RANDOM_BUY_GAP_WAVES = 2;
/** The generic random buy events. */
export const RANDOM_BUY_EVENTS: readonly AnnouncerEvent[] = ['randomCardBuy', 'randomSpellBuy', 'randomBeastBuy', 'randomDwarfBuy'];
/** Events that RESHUFFLE their no-repeat bag once every take has been heard (every other event goes silent). */
export const REUSABLE_BAG_EVENTS: readonly AnnouncerEvent[] = [...RANDOM_BUY_EVENTS, 'timeRunningOut'];
/** The SPECIALTY lines: a named card or rune, an Ale. First time it happens, retried when dropped (see the header). */
export const SPECIALTY_EVENTS: readonly AnnouncerEvent[] = ['buyDrakko', 'buySylus', 'castAle'];
/** The named cards the specialty buy lines listen for, by CARD ID (ids never change on a rename). `drummer` is the
 *  shop minion named Drakko (there is also a HERO named Drakko; a hero is never bought, so it cannot trigger this);
 *  `sylus` is the shop minion Sylus (Rune of Sylus grants one at the Runeforge, which is not a buy). */
export const ANNOUNCER_NAMED_BUYS: Readonly<Record<string, AnnouncerEvent>> = { drummer: 'buyDrakko', sylus: 'buySylus' };
/** Round7: the wave whose Shop may (rarely) say it. */
export const ANNOUNCER_ROUND_SEVEN = 7;
/** THE GAUNTLET'S ROUND CALL (owner 2026-09-30): a recorded "Round N" for rounds 1 to 10 (a stage is 10 rounds). */
export const ANNOUNCER_GAUNTLET_ROUNDS = 10;
/** The ONLY events a Gauntlet stage speaks. Every other line keys on an 8-seat table (seat counts, standings,
 *  knockouts) or the rated game and would misfire on a Gauntlet's 2-seat one (owner ruling 2026-09-29), so the queue
 *  refuses anything else while a Gauntlet is on screen (`enqueue`). */
export const GAUNTLET_ANNOUNCER_EVENTS: readonly AnnouncerEvent[] = ['gauntletRound'];
/** VERSUS (owner 2026-10-14: the announcer 1:1 with the lobby): every line speaks EXCEPT the ones that read the 8-seat
 *  table, placement or rank, which would misfire on a Versus table. Since 2026-10-26 Versus plays on Health and Armor
 *  with the lobby's damage (R-VERSUS-HEALTH-01), so the Health, Armor and damage lines speak there too. */
export const VERSUS_SILENT_EVENTS: readonly AnnouncerEvent[] = [
  'topFour', 'topTwo', 'gameWon', 'gameLoss', 'secondPlace', 'thirdPlace', 'fourthPlace', 'midPlace', 'seventhPlace', 'lastPlace', 'knockout', 'finalShowdown', 'lobbyLast', 'firstOut',
  'leaderboardTop', 'playersRemain', 'comebackWin', 'rankUp', 'ghostFight', 'resumeGame',
];
/**
 * RANKED DUOS (2026-11-10, owner: "make the beats much stronger for duos"). A Ranked Duos
 * game runs as `mode === 'versus'`, so every line above was silent in it, although it IS a placement table with
 * knockouts, a final two and a rank. These are the silenced lines that read a table of four TEAMS correctly, spoken
 * there again, but only when raised by the TEAM detectors (`detectDuosTable`, the Face Omen's final check): the solo
 * detectors count seats, and a Duos table loses its seats two at a time. No new recordings: the existing takes.
 *  - `firstOut`: the first team is out. `knockout`: the team we just fought is out. `topTwo`: two teams are left.
 *  - `finalShowdown`: a fight with two teams left.
 *  - `gameWon` / `secondPlace` / `gameLoss` / `rankUp`: the team's result (`announceTeamResult`; its run has left
 *    the screen by then, so they speak outside the queue).
 * Still silent in Ranked Duos: `topFour` and `playersRemain` (seat counts that mean nothing for four teams),
 * `lobbyLast` / `leaderboardTop` (one pool per team: the seat compare misreads it), `comebackWin`, `ghostFight`,
 * `resumeGame`. Versus 1v1, Group and Versus Duos are unchanged: all of these stay silent there.
 */
export const RANKED_DUOS_TABLE_EVENTS: readonly AnnouncerEvent[] = ['firstOut', 'knockout', 'topTwo', 'finalShowdown'];
/** The one take round `round` may play ("Round N"), or none past the recorded rounds. */
export function gauntletRoundTakes(round: number): readonly string[] {
  return round >= 1 && round <= ANNOUNCER_GAUNTLET_ROUNDS ? [`gauntlet-round-${round}`] : [];
}
/** TimeRunningOut: the Shop clock's seconds left that trigger it, EVERY Shop turn (owner 2026-09-25: "the running
 *  out of time can play everytime theres 15 seconds left"). */
export const ANNOUNCER_TIME_WARNING_SECONDS = 15;
/** EnteringCombat is "the first Face Omen": if the first one is dropped it may still speak up to this wave. */
export const ANNOUNCER_ENTERING_COMBAT_MAX_WAVE = 3;

// ── The moment catalog's first batch (owner 2026-09-25): thresholds as the catalog words them ─────────────────
/** LateGame: the game passes this round (the Shop of the round after it opens). */
export const ANNOUNCER_LATE_GAME_ROUND = 18;
/** RoundMilestone: these rounds' Shops. */
export const ANNOUNCER_ROUND_MILESTONES: readonly number[] = [10, 15, 20];
/** BrokeTurn: ending a Shop turn with 0 Gold and nothing bought, after this round. */
export const ANNOUNCER_BROKE_AFTER_WAVE = 5;
/** FastTier: tier 4 by round 5, or tier 6 by round 9. */
export const ANNOUNCER_FAST_TIERS: readonly { tier: number; byWave: number }[] = [{ tier: 4, byWave: 5 }, { tier: 6, byWave: 9 }];
/** SellSpree: this many minions sold in one Shop turn. */
export const ANNOUNCER_SELL_SPREE = 4;
/** SpellChain: this many spells cast in one Shop turn. */
export const ANNOUNCER_SPELL_CHAIN = 4;
/** BigTurn: this many cards played in one Shop turn. */
export const ANNOUNCER_BIG_TURN = 5;
/** BoardTotal: the board's summed Attack + Health passes these (in order; each a separate moment). */
export const ANNOUNCER_BOARD_TOTALS: readonly number[] = [500, 1000];
/** A full board. */
export const ANNOUNCER_BOARD_SLOTS = 7;
/** MinionHits250: a minion at or above this Attack or Health. */
export const ANNOUNCER_HUGE_STAT = 250;
/** ArmorUp: Armor at or above this. */
export const ANNOUNCER_ARMOR_UP = 20;
/** LobbyLast / LeaderboardTop: only after this round. */
export const ANNOUNCER_STANDINGS_AFTER_WAVE = 8;
/** PlayersRemain: someone else is knocked out and exactly one of these many remain. */
export const ANNOUNCER_PLAYERS_REMAIN: readonly number[] = [5, 3];
/** FiveWinStreak: this many wins in a row. */
export const ANNOUNCER_FIVE_STREAK = 5;
/** LosingStreak: this many losses in a row. */
export const ANNOUNCER_LOSING_STREAK = 2;
/** StreakBroken: a loss ending a win streak at least this long. */
export const ANNOUNCER_STREAK_BROKEN = 3;
/** MixedBoard: a full board spanning at least this many different tribes. */
export const ANNOUNCER_MIXED_TRIBES = 5;

// ── The moment catalog's third batch (owner 2026-09-25, group C): thresholds as the catalog words them ─────────
/** GoldRush: this much Gold gained from effects in one Shop turn (a sale's base value and turn income are not effects). */
export const ANNOUNCER_GOLD_RUSH = 10;
/** RefreshStreak: the Nth Refresh of one Shop turn. */
export const ANNOUNCER_REFRESH_STREAK = 5;
/** DiscoverOpen: a Discover of these tier minions always speaks (every other Discover rolls the chance table). */
export const ANNOUNCER_DISCOVER_ALWAYS_TIER = 6;
/** RunePayout: a counter rune (one with a live `x/N` tally) paying out for this many times in a game. */
export const ANNOUNCER_RUNE_PAYOUTS = 3;
/** RuneSlotsFull: the player's rune sockets (the two open ones and the chained third, QuestBadges.tsx). */
export const ANNOUNCER_RUNE_SOCKETS = 3;
/** HeroPowerBig: hero power uses in one game. */
export const ANNOUNCER_HERO_POWER_BIG = 10;
/** BigBuffMoment: one effect's buff on one minion, at least this much Attack AND Health. */
export const ANNOUNCER_BIG_BUFF = 20;
/** FastTurn: ending a turn with at least this many seconds left, after at least ANNOUNCER_FAST_TURN_BUYS buys. */
export const ANNOUNCER_FAST_TURN_SECONDS = 40;
export const ANNOUNCER_FAST_TURN_BUYS = 3;
/** Idle: this many seconds of Shop clock with no action. */
export const ANNOUNCER_IDLE_SECONDS = 20;
/** Outgunned: the foe's tier at least this far above the player's. */
export const ANNOUNCER_OUTGUNNED_TIERS = 2;
/** StreakStopper: beating a foe on a win streak at least this long. */
export const ANNOUNCER_STREAK_STOPPER = 3;
/** Goldilox: grown PAST this much Attack and Health above its printed stats, in hand. */
export const ANNOUNCER_GOLDILOX_GROWTH = 20;
/** GemheartGolem: this many Gemheart Golems on the board. */
export const ANNOUNCER_GOLEM_ARMY = 3;
/** StarformCollapse: a collapsed Starform over this much Attack. */
export const ANNOUNCER_STARFORM_ATTACK = 30;
/** RippleResonance: a Ripple Ruby's landings on one cast (Ripple doubles each cast, Resonance casts it twice). */
export const ANNOUNCER_RIPPLE_LANDINGS = 4;
/** The cards the third batch's special lines key on, by CARD ID (found by name in the tests; ids never change). */
export const ANNOUNCER_BATCH_3_CARDS = {
  floRida: 'b2_florida', goldilox: 'dw3_goldilox', golem: 'gemheart-shard', greatPot: 'greatpot', picnic: 'sp_picnic',
  starform: 'ce3_starform', yazzus: 'yazzus', darkRuby: 'dark-ruby', rippleRuby: 'ripple-ruby',
} as const;
export const ANNOUNCER_BATCH_3_RUNES = { resonance: 'rune_resonance', happyBirthday: 'rune_happy_birthday' } as const;
/** TribeBuyLines / MirrorMatch: the tribe the one approved take names ("Another Kobold for the hoard.", "Kobold
 *  against Kobold!"). The other tribes speak once they have takes of their own. */
export const ANNOUNCER_TAKE_TRIBE: Tribe = 'kobold';
// ── The moment catalog's group D (owner 2026-09-25): KEYED takes ──────────────────────────────────────────────
// These moments want a line PER HERO or PER TRIBE ("Brackus. A king takes the field.", "Kobolds everywhere!"). Each
// moment's takes are keyed by the hero id / tribe; a moment only speaks when its key has a take (or the moment has a
// GENERIC take that reads right for any key). A new take drops in by adding it to its key's list here (and the file
// to apps/web/public/announcer/): the event's ANNOUNCER_LINES row is built from these maps, so nothing else changes.
// Today each moment has exactly ONE approved take, and each one names its hero / tribe, so each key map has one entry
// and no generic take: the other heroes / tribes stay silent until their lines are recorded.
export interface KeyedTakes<K extends string> {
  /** Per key (a hero id, a tribe): the takes that name it. */
  byKey: Readonly<Partial<Record<K, readonly string[]>>>;
  /** Takes that read right for ANY key: the fallback when a key has none of its own. Empty = a key without its own
   *  takes stays silent. */
  generic: readonly string[];
}
/** HeroPick: the picked hero, by HERO ID. */
export const HERO_PICK_TAKES: KeyedTakes<string> = { byKey: { brackus: ['hero-pick-1'] }, generic: [] }; // "Brackus. A king takes the field."
/** OpponentHero: the hero of the seat the player is about to fight, by HERO ID. */
export const OPPONENT_HERO_TAKES: KeyedTakes<string> = { byKey: { midas: ['opponent-hero-1'] }, generic: [] }; // "Midas and his Gold again."
/** TribeTakeover: the tribe with 5+ minions on the board. */
export const TRIBE_TAKEOVER_TAKES: KeyedTakes<Tribe> = { byKey: { kobold: ['tribe-takeover-1'] }, generic: [] }; // "Kobolds everywhere!"
/** TribeSurge: a Practice game played with picked tribes (`practiceConfig.tribes`), keyed by a picked tribe. */
export const TRIBE_SURGE_TAKES: KeyedTakes<Tribe> = { byKey: { dragon: ['tribe-surge-1'] }, generic: [] }; // "Dragons are surging this game."
/** The takes a keyed moment may speak for `key`: its own, else the generic ones (none = the moment stays silent). */
/** PlayersRemain (owner 2026-11-15: "lets do one line per count"): each count has its OWN takes, so a line never names
 *  a count that is not on the table (R-TEXT-ANNOUNCER-01). Keyed by the players left; four left is TopFour's moment. */
export const PLAYERS_REMAIN_TAKES: KeyedTakes<string> = {
  byKey: {
    5: ['players-remain-five-1', 'players-remain-five-2'], // "Only five remain." / "Five left standing."
    3: ['players-remain-1', 'players-remain-three-2'], // "Only three remain." / "Down to three."
  },
  generic: [],
};
export function keyedTakes<K extends string>(t: KeyedTakes<K>, key: K | null | undefined): readonly string[] {
  const own = key ? t.byKey[key] : undefined;
  return own && own.length ? own : t.generic;
}
/** Every take of a keyed moment (its ANNOUNCER_LINES row): each key's, then the generic ones. */
const allKeyedTakes = <K extends string>(t: KeyedTakes<K>): readonly string[] =>
  [...(Object.values(t.byKey) as (readonly string[])[]).flat(), ...t.generic];
/** TribeTakeover: this many minions of one tribe on the board. */
export const ANNOUNCER_TRIBE_TAKEOVER = 5;
/** TribeSurge: said on the return to this wave's Shop (the first return), so the game's GameStart welcome still
 *  speaks at the first Shop. */
export const ANNOUNCER_TRIBE_SURGE_WAVE = 2;

/** The Announcer slider's storage key. `.v2` since the default-mix curve (owner 2026-09-24): the stored value is a
 *  SLIDER position that `sliderToGain('announcer', …)` turns into the gain, so the old `ascent.announcervol` (a raw
 *  gain) is no longer read and every player starts once on the new default, the 50 mark (= the owner's 0.7 gain). */
const ANNOUNCER_VOLUME_KEY = 'ascent.announcervol.v2';

/** The clips, per event, in variant order. Files live at `<BASE_URL>announcer/<name>.mp3`. NEW EVENTS GO AT THE
 *  END (the rare-line rolls still hash an event's index in this table). Which take plays is a fresh random pick. */
export const ANNOUNCER_LINES: Record<AnnouncerEvent, readonly string[]> = {
  // 25 takes (owner 2026-09-25: the StartGame folder, byte/audio duplicates dropped). Which take plays is picked at random each time.
  // Takes 10, 11, 18, 20, 21 and 24 CUT 2026-11-15 (language: R-TEXT-ANNOUNCER-03, `ANNOUNCER_CUT_TAKES`). The numbers
  // of the takes that stay never change (a saved game's heard-takes list names them).
  gameStart: [
    'game-start-1', 'game-start-2', 'game-start-3', 'game-start-4', 'game-start-5', 'game-start-6', 'game-start-7',
    'game-start-8', 'game-start-9', 'game-start-12', 'game-start-13', 'game-start-14', 'game-start-15', 'game-start-16',
    'game-start-17', 'game-start-19', 'game-start-22', 'game-start-23', 'game-start-25',
  ],
  backToShop: ['back-to-shop-1', 'back-to-shop-2', 'back-to-shop-3', 'back-to-shop-4', 'back-to-shop-5', 'back-to-shop-6'],
  equipment: ['equipment-1', 'equipment-2', 'equipment-3', 'equipment-4'],
  triple: ['triple-1', 'triple-2', 'triple-3', 'triple-4', 'triple-5'],
  tierSix: ['tier-six-1', 'tier-six-2', 'tier-six-3', 'tier-six-4'],
  runeforge: ['runeforge-1', 'runeforge-2', 'runeforge-3', 'runeforge-4'],
  epicRuneforge: ['epic-runeforge-1', 'epic-runeforge-2', 'epic-runeforge-3', 'epic-runeforge-4'],
  // 7 takes (owner 2026-09-25: five ElevenLabs takes from the Entering Combat folder joined the first two).
  // Take 4 CUT 2026-11-15 (language: R-TEXT-ANNOUNCER-03).
  enteringCombat: ['entering-combat-1', 'entering-combat-2', 'entering-combat-3', 'entering-combat-5', 'entering-combat-6', 'entering-combat-7'],
  enteringCombatAfterLoss: ['entering-combat-after-loss', 'entering-combat-after-loss-2', 'entering-combat-after-loss-3'],
  startCombatUnder10hp: ['start-combat-under-10hp', 'start-combat-under-10hp-2', 'start-combat-under-10hp-3'],
  surviveUnder10hp: ['survive-under-10hp', 'survive-under-10hp-2', 'survive-under-10hp-3'],
  losingLowOddsFight: ['losing-low-odds-fight-1', 'losing-low-odds-fight-2'],
  winningLowOddsFight: ['winning-low-odds-fight-1', 'winning-low-odds-fight-2'],
  threeWinStreak: ['three-win-streak-1', 'three-win-streak-2', 'three-win-streak-3', 'three-win-streak-4'],
  minionHits100Stats: ['minion-hits-100-stats', 'minion-hits-100-stats-2'],
  topFour: ['top-four-1', 'top-four-2', 'top-four-3', 'top-four-4'],
  // Takes 4-7: the fun final-two lines (owner 2026-11-15: "some fun ones for the final 2 showdown").
  topTwo: ['top-two-1', 'top-two-2', 'top-two-3', 'top-two-4', 'top-two-5', 'top-two-6', 'top-two-7'],
  gameWon: ['game-won', 'game-won-2', 'game-won-3', 'game-won-4', 'game-won-5', 'game-won-6'],
  gameLoss: ['game-loss-1', 'game-loss-2', 'game-loss-3', 'game-loss-4', 'game-loss-5'],
  // The second batch (owner 2026-09-24).
  // knockout-4 CUT 2026-11-15 (language: R-TEXT-ANNOUNCER-03).
  knockout: ['knockout-1', 'knockout-2', 'knockout-3', 'knockout-5', 'knockout-6'],
  bigHit: ['big-hit', 'big-hit-2'],
  comebackWin: ['comeback-win', 'comeback-win-2'],
  flawlessVictory: ['flawless-victory', 'flawless-victory-2'],
  goldenArmy: ['golden-army', 'golden-army-2'],
  richTurn: ['rich-turn', 'rich-turn-2'],
  bigSpender: ['big-spender'],
  shopBigBuff: ['shop-big-buff', 'shop-big-buff-2'],
  pair: ['pair-1', 'pair-2', 'pair-3', 'pair-4'],
  tribeFour: ['tribe-four', 'tribe-four-2'],
  randomSpellBuy: ['random-spell-buy-1', 'random-spell-buy-2', 'random-spell-buy-3', 'random-spell-buy-4'],
  // RandomCardBuy1 + the seven 'Buying Cards/Any' takes (owner 2026-09-25).
  randomCardBuy: ['random-card-buy', ...Array.from({ length: 7 }, (_, i) => `random-card-buy-${i + 2}`)],
  randomBeastBuy: ['random-beast-buy', 'random-beast-buy-2', 'random-beast-buy-3', 'random-beast-buy-4'],
  randomDwarfBuy: ['random-dwarf-buy', 'random-dwarf-buy-2', 'random-dwarf-buy-3', 'random-dwarf-buy-4'],
  round7: ['round-7'],
  // The shop-clock warning (owner 2026-09-25): 21 takes from the Low on time folder, in folder timestamp order.
  // Takes 4, 5, 14, 15, 19 and 21 CUT 2026-11-15 (language: R-TEXT-ANNOUNCER-03). Take 20 ("Bollocks") stays: owner.
  timeRunningOut: [
    'time-running-out-1', 'time-running-out-2', 'time-running-out-3', 'time-running-out-6', 'time-running-out-7', 'time-running-out-8',
    'time-running-out-9', 'time-running-out-10', 'time-running-out-11', 'time-running-out-12', 'time-running-out-13', 'time-running-out-16',
    'time-running-out-17', 'time-running-out-18', 'time-running-out-20',
  ],
  // The specialty lines (owner 2026-09-25): the Special folder. BuyingDrakko / BuyingDrakko2 first, then the
  // ElevenLabs takes in folder timestamp order.
  buyDrakko: Array.from({ length: 5 }, (_, i) => `buy-drakko-${i + 1}`),
  buySylus: Array.from({ length: 4 }, (_, i) => `buy-sylus-${i + 1}`),
  // Take 2 CUT 2026-11-15 (it curses: R-TEXT-ANNOUNCER-03).
  castAle: ['cast-ale-1', 'cast-ale-3', 'cast-ale-4', 'cast-ale-5', 'cast-ale-6'],
  // The moment catalog's first batch (owner 2026-09-25): one ElevenLabs take each (the catalog's example line,
  // generated with the owner's cloned announcer voice). A moment the catalog lets recur (TierUp, RoundMilestone,
  // BoardTotal) speaks once until it gets more takes: the no-repeat bag goes silent when its takes run out.
  lateGame: ['late-game-1', 'late-game-2'],
  roundMilestone: ['round-milestone-1'],
  secondPlace: ['second-place-1', 'second-place-2', 'second-place-3', 'second-place-4', 'second-place-5'],
  brokeTurn: ['broke-turn-1', 'broke-turn-2'],
  fastTier: ['fast-tier-1', 'fast-tier-2'],
  sellSpree: ['sell-spree-1', 'sell-spree-2', 'sell-spree-3'],
  sellGilded: ['sell-gilded-1'],
  spellChain: ['spell-chain-1', 'spell-chain-2'],
  // tier-up-1 ("Tier four. Better stock ahead.") retired 2026-09-28: this plays for tiers 2-5, so it names no tier
  // (R-TEXT-ANNOUNCER-01).
  tierUp: ['tier-up-2', 'tier-up-3', 'tier-up-4', 'tier-up-5'],
  allGolden: ['all-golden-1'],
  bigTurn: ['big-turn-1', 'big-turn-2', 'big-turn-3'],
  boardTotal: ['board-total-1', 'board-total-2'],
  fullBoard: ['full-board-1', 'full-board-2', 'full-board-3'],
  minionHits250: ['minion-hits-250-1', 'minion-hits-250-2'],
  armorUp: ['armor-up-1', 'armor-up-2'],
  finalShowdown: ['final-showdown-1', 'final-showdown-2', 'final-showdown-3', 'final-showdown-4', 'final-showdown-5'],
  armorGone: ['armor-gone-1', 'armor-gone-2'],
  blowoutLoss: ['blowout-loss-1', 'blowout-loss-2', 'blowout-loss-3'],
  oneResolve: ['one-resolve-1', 'one-resolve-2'],
  stalemate: ['stalemate-1', 'stalemate-2'],
  lobbyLast: ['lobby-last-1', 'lobby-last-2'],
  firstOut: ['first-out-1', 'first-out-2', 'first-out-3'],
  leaderboardTop: ['leaderboard-top-1', 'leaderboard-top-2'],
  playersRemain: allKeyedTakes(PLAYERS_REMAIN_TAKES),
  fiveWinStreak: ['five-win-streak-1', 'five-win-streak-2'],
  losingStreak: ['losing-streak-1', 'losing-streak-2', 'losing-streak-3'],
  streakBroken: ['streak-broken-1', 'streak-broken-2', 'streak-broken-3'],
  tribeFullBoard: ['tribe-full-board-1'],
  mixedBoard: ['mixed-board-1'],
  // The moment catalog's second batch (owner 2026-09-25): in-fight moments, one ElevenLabs take each.
  firstBlood: ['first-blood-1', 'first-blood-2', 'first-blood-3'],
  overkill: ['overkill-1', 'overkill-2', 'overkill-3'],
  wardBreak: ['ward-break-1', 'ward-break-2'],
  rebirth: ['rebirth-1', 'rebirth-2'],
  riseBack: ['rise-back-1', 'rise-back-2'],
  avengeBig: ['avenge-big-1'],
  echoChain: ['echo-chain-1'],
  summonSwarm: ['summon-swarm-1'],
  tauntWall: ['taunt-wall-1'],
  flurry: ['flurry-1'],
  pummel: ['pummel-1'],
  lastStand: ['last-stand-1', 'last-stand-2'],
  executeKill: ['execute-kill-1'],
  executeKing: ['execute-king-1'],
  sameCardDuel: ['same-card-duel-1'],
  clutchWin: ['clutch-win-1', 'clutch-win-2', 'clutch-win-3'],
  narrowLoss: ['narrow-loss-1', 'narrow-loss-2', 'narrow-loss-3'],
  // The owner's own moment (2026-09-25): written in the tracker. Spoken by BOB BLART himself (owner 2026-09-29: the
  // Gorex voice, faster and more excited), not the announcer: two takes of the owner's line.
  blartChronos: ['blart-chronos-3', 'blart-chronos-4'],
  // ── The moment catalog's third batch (owner 2026-09-25, group C): one approved ElevenLabs take each ──
  goldRush: ['gold-rush-1', 'gold-rush-2'],
  refreshStreak: ['refresh-streak-1', 'refresh-streak-2'],
  discoverOpen: ['discover-open-1', 'discover-open-2', 'discover-open-3', 'discover-open-4'],
  firstFreeze: ['first-freeze-1', 'first-freeze-2', 'first-freeze-3'],
  tribeBuyLines: ['tribe-buy-lines-1'],
  runePayout: ['rune-payout-1'],
  runeReroll: ['rune-reroll-1', 'rune-reroll-2', 'rune-reroll-3'],
  runeSkip: ['rune-skip-1', 'rune-skip-2'],
  runePick: ['rune-pick-1', 'rune-pick-2', 'rune-pick-3'],
  runeSlotsFull: ['rune-slots-full-1'],
  equipmentUsed: ['equipment-used-1'],
  heroPowerBig: ['hero-power-big-1'],
  questComplete: ['quest-complete-1', 'quest-complete-2', 'quest-complete-3'],
  questOffered: ['quest-offered-1', 'quest-offered-2', 'quest-offered-3'],
  bothEffects: ['both-effects-1'],
  chooseOnePlay: ['choose-one-play-1', 'choose-one-play-2'],
  bigBuffMoment: ['big-buff-moment-1', 'big-buff-moment-2'],
  fastTurn: ['fast-turn-1', 'fast-turn-2'],
  idle: ['idle-1', 'idle-2'],
  timeUp: ['time-up-1', 'time-up-2', 'time-up-3'],
  ghostFight: ['ghost-fight-1'],
  mirrorMatch: ['mirror-match-1'],
  outgunned: ['outgunned-1'],
  rematch: ['rematch-1'],
  streakStopper: ['streak-stopper-1'],
  resumeGame: ['resume-game-1'],
  darkRuby: ['dark-ruby-1'],
  discoDanChain: ['disco-dan-chain-1'],
  floRida: ['flo-rida-1'],
  goldilox: ['goldilox-1'],
  gemheartGolem: ['gemheart-golem-1'],
  greatPot: ['great-pot-1'],
  rippleResonance: ['ripple-resonance-1'],
  starformCollapse: ['starform-collapse-1'],
  yazzusDouble: ['yazzus-double-1'],
  seasonalRune: ['seasonal-rune-1'],
  // ── end of the third batch ──
  // ── The moment catalog's group D (owner 2026-09-25): keyed takes, built from the maps above. ──
  heroPick: allKeyedTakes(HERO_PICK_TAKES),
  opponentHero: allKeyedTakes(OPPONENT_HERO_TAKES),
  tribeTakeover: allKeyedTakes(TRIBE_TAKEOVER_TAKES),
  tribeSurge: allKeyedTakes(TRIBE_SURGE_TAKES),
  rankUp: ['rank-up-1'], // "Promoted!": generic, any promotion
  // The post-game lines (owner 2026-11-27), one pool a place (`placeEvent`).
  thirdPlace: ['third-place-1', 'third-place-2', 'third-place-3', 'third-place-4', 'third-place-5'],
  fourthPlace: ['fourth-place-1', 'fourth-place-2', 'fourth-place-3', 'fourth-place-4', 'fourth-place-5'],
  midPlace: ['mid-place-1', 'mid-place-2', 'mid-place-3', 'mid-place-4', 'mid-place-5'],
  seventhPlace: ['seventh-place-1', 'seventh-place-2', 'seventh-place-3', 'seventh-place-4', 'seventh-place-5'],
  lastPlace: ['last-place-1', 'last-place-2', 'last-place-3', 'last-place-4', 'last-place-5'],
  // The fight specials (owner 2026-09-25): one ElevenLabs take each (the catalog's example line).
  grimPayout: ['grim-payout-1'],
  hanGover: ['han-gover-1'],
  kurseGolem: ['kurse-golem-1'],
  wolvieRise: ['wolvie-rise-1'],
  // The Gauntlet's round call (owner 2026-09-30: "have the announcer say "Round 1" when round 1 starts, "Round 2"
  // when round 2 starts, and so on"): take N is "Round N", and only round N's own take may play (`gauntletRoundTakes`).
  gauntletRound: Array.from({ length: ANNOUNCER_GAUNTLET_ROUNDS }, (_, i) => `gauntlet-round-${i + 1}`),
};

/** The moment catalog's first batch (owner 2026-09-25), in ANNOUNCER_LINES order. */
export const CATALOG_BATCH_1_EVENTS: readonly AnnouncerEvent[] = [
  'lateGame', 'roundMilestone', 'secondPlace', 'brokeTurn', 'fastTier', 'sellSpree', 'sellGilded', 'spellChain', 'tierUp',
  'allGolden', 'bigTurn', 'boardTotal', 'fullBoard', 'minionHits250', 'armorUp', 'finalShowdown',
  'armorGone', 'blowoutLoss', 'oneResolve', 'stalemate', 'lobbyLast', 'firstOut', 'leaderboardTop',
  'playersRemain', 'fiveWinStreak', 'losingStreak', 'streakBroken', 'tribeFullBoard', 'mixedBoard',
];
/** The moment catalog's second batch (owner 2026-09-25): the in-fight moments (`announcerCombat.ts`) plus the two
 *  final-frame verdicts, in ANNOUNCER_LINES order. */
export const CATALOG_BATCH_2_EVENTS: readonly AnnouncerEvent[] = [
  ...COMBAT_MOMENT_EVENTS, 'clutchWin', 'narrowLoss',
];
/** The fight specials (owner 2026-09-25), in ANNOUNCER_LINES order. */
export const FIGHT_SPECIAL_EVENTS: readonly AnnouncerEvent[] = COMBAT_SPECIAL_EVENTS;

/** The moment catalog's third batch (owner 2026-09-25, group C: moments that needed new tallies / signals), in
 *  ANNOUNCER_LINES order. */
export const CATALOG_BATCH_3_EVENTS: readonly AnnouncerEvent[] = [
  'goldRush', 'refreshStreak', 'discoverOpen', 'firstFreeze', 'tribeBuyLines', 'runePayout', 'runeReroll', 'runeSkip',
  'runePick', 'runeSlotsFull', 'equipmentUsed', 'heroPowerBig', 'questComplete', 'questOffered', 'bothEffects',
  'chooseOnePlay', 'bigBuffMoment', 'fastTurn', 'idle', 'timeUp', 'ghostFight', 'mirrorMatch', 'outgunned', 'rematch',
  'streakStopper', 'resumeGame', 'darkRuby', 'discoDanChain', 'floRida', 'goldilox', 'gemheartGolem', 'greatPot',
  'rippleResonance', 'starformCollapse', 'yazzusDouble', 'seasonalRune',
];
/** The moment catalog's group D (owner 2026-09-25): the per-hero / per-tribe moments, in ANNOUNCER_LINES order. */
export const CATALOG_BATCH_4_EVENTS: readonly AnnouncerEvent[] = ['heroPick', 'opponentHero', 'tribeTakeover', 'tribeSurge', 'rankUp'];

/** TAKES CUT FOR THEIR LANGUAGE (owner 2026-11-15: "there are ones that curse or use very odd language",
 *  R-TEXT-ANNOUNCER-03). A cut take is never listed in `ANNOUNCER_LINES` again and its clip is deleted from the default
 *  voice and every pack; `announcer.test.ts` fails if one comes back. Add a take here when it is cut for this reason. */
export const ANNOUNCER_CUT_TAKES: readonly string[] = [
    'game-start-18', 'entering-combat-4', 'knockout-4', 'time-running-out-14', 'time-running-out-15',
    'cast-ale-2', 'game-start-10', 'game-start-11', 'game-start-20', 'game-start-21',
    'game-start-24', 'time-running-out-4', 'time-running-out-5', 'time-running-out-19',
    'time-running-out-21',
];

/** Higher speaks first when several are pending at once. */
export const ANNOUNCER_PRIORITY: Record<AnnouncerEvent, number> = {
  gameWon: 100,
  gameLoss: 100,
  topTwo: 90,
  knockout: 88,
  topFour: 85,
  surviveUnder10hp: 80,
  losingLowOddsFight: 70,
  winningLowOddsFight: 70,
  comebackWin: 66,
  threeWinStreak: 65,
  startCombatUnder10hp: 60,
  flawlessVictory: 58,
  bigHit: 57,
  enteringCombatAfterLoss: 55,
  minionHits100Stats: 50,
  goldenArmy: 48,
  shopBigBuff: 46,
  tierSix: 45,
  epicRuneforge: 40,
  runeforge: 35,
  triple: 30,
  tribeFour: 28,
  equipment: 25,
  bigSpender: 24,
  richTurn: 22,
  enteringCombat: 20,
  pair: 18,
  gameStart: 15,
  round7: 14,
  randomSpellBuy: 12,
  randomCardBuy: 12,
  randomBeastBuy: 12,
  randomDwarfBuy: 12,
  backToShop: 10,
  timeRunningOut: 5,
  buyDrakko: 36,
  buySylus: 36,
  castAle: 16,
  // The moment catalog's first batch (owner 2026-09-25). PROPOSED by Claude, each slotted beside the live moment it
  // most resembles; the owner tunes. Ties with an existing moment are deliberate (same weight, first queued wins).
  secondPlace: 100,
  thirdPlace: 100,
  fourthPlace: 100,
  midPlace: 100,
  seventhPlace: 100,
  lastPlace: 100,
  playersRemain: 84,
  firstOut: 82,
  oneResolve: 78,
  finalShowdown: 75,
  fiveWinStreak: 67,
  blowoutLoss: 64,
  streakBroken: 63,
  stalemate: 62,
  allGolden: 56,
  minionHits250: 53,
  boardTotal: 49,
  fastTier: 44, // below TierSix (45): tier 6 by round 9 says "Tier six", which cannot recur
  armorGone: 41,
  leaderboardTop: 43,
  lobbyLast: 42,
  losingStreak: 40,
  tribeFullBoard: 38,
  mixedBoard: 34,
  armorUp: 31,
  spellChain: 29,
  sellGilded: 27,
  bigTurn: 26,
  lateGame: 26,
  sellSpree: 23,
  tierUp: 19,
  fullBoard: 17,
  roundMilestone: 13,
  brokeTurn: 8,
  // The second batch (owner 2026-09-25), proposed the same way. In-fight lines sit mid-table: a verdict or a
  // standings line still outranks them when they land together.
  clutchWin: 69,
  narrowLoss: 61,
  lastStand: 59,
  executeKing: 54,
  wardBreak: 51,
  overkill: 39,
  sameCardDuel: 37,
  flurry: 33,
  executeKill: 33,
  echoChain: 31,
  avengeBig: 30,
  summonSwarm: 29,
  rebirth: 27,
  tauntWall: 25,
  pummel: 24,
  riseBack: 21,
  firstBlood: 15,
  blartChronos: 36, // a named-card specialty, like BuyDrakko / BuySylus
  // ── The moment catalog's third batch (owner 2026-09-25, group C). PROPOSED by Claude, each beside the live moment
  // it most resembles; the owner tunes. Checked against the common co-pending cases (see the devlog). ──
  questComplete: 47, // beside GoldenArmy / ShopBigBuff: a rare, big Shop payoff
  bigBuffMoment: 47,
  streakStopper: 64, // a verdict win line, beside BlowoutLoss / StreakBroken
  outgunned: 50, // a Face Omen "you are behind" read (tiers only: never the fight's odds, R-TEXT-ANNOUNCER-02)
  runeSlotsFull: 38,
  seasonalRune: 39, // the specialty rune pick outranks the generic socket line
  darkRuby: 36, // the card specials sit with the specialty buy lines (Drakko / Sylus 36)
  discoDanChain: 36,
  floRida: 36,
  goldilox: 36,
  gemheartGolem: 36,
  rippleResonance: 36,
  starformCollapse: 36,
  yazzusDouble: 36,
  questOffered: 34, // below Runeforge (35): a forge opening with it wins
  rematch: 33, // Face Omen
  runePick: 33,
  bothEffects: 31, // outranks ChooseOnePlay, so a both-effects first play says the special line
  heroPowerBig: 29,
  runePayout: 27,
  equipmentUsed: 24, // below Equipment (25): gaining Equipment says its own line first
  goldRush: 23, // beside SellSpree / BigSpender
  ghostFight: 21, // Face Omen, just above EnteringCombat (20); a ghost needs a knockout, so never waves 1-3
  runeSkip: 21,
  runeReroll: 20,
  mirrorMatch: 19, // BELOW EnteringCombat (20): a turn-1 Kobold mirror must not take "the first Face Omen"
  chooseOnePlay: 18, // beside Pair
  greatPot: 16, // a cast, beside CastAle
  resumeGame: 15, // beside GameStart
  firstFreeze: 12,
  tribeBuyLines: 12, // the generic buy family (12); enqueued before RandomCardBuy, so the tribe line wins a tie
  refreshStreak: 11,
  discoverOpen: 9, // BELOW BackToShop (10): a Start-of-Turn Discover must not silence the return line
  fastTurn: 9, // Face Omen, just above BrokeTurn (8)
  idle: 7,
  timeUp: 6, // just above TimeRunningOut (5), which it replaces at 0
  // ── end of the third batch ──
  // ── The moment catalog's group D (owner 2026-09-25). PROPOSED by Claude, beside the nearest live moment. ──
  rankUp: 95, // under the end lines: GameWon / SecondPlace / GameLoss speak first, then "Promoted!"
  tribeTakeover: 29, // between Triple (30) and TribeFour (28)
  opponentHero: 21, // just over EnteringCombat (20), under every Face Omen warning
  heroPick: 16, // over GameStart (15): a picked hero with its own line replaces the generic welcome
  tribeSurge: 14, // with Round7, over BackToShop (10), which stays unfired and may speak on a later return
  // The fight specials, with the named-card specialties (36); a verdict or standings line still wins.
  grimPayout: 37,
  hanGover: 36,
  kurseGolem: 36,
  wolvieRise: 36,
  // The Gauntlet's round call: the only line a Gauntlet speaks, so its rank only matters against nothing; beside
  // GameStart, the other "the turn is starting" line.
  gauntletRound: 15,
};

/** When a pending line goes stale: 'shop' lines when combat starts, 'combat' lines when the next shop opens. */
export type AnnouncerShelf = 'shop' | 'combat' | 'never';

// ── The store slice the detectors read (structural, so tests hand-build states) ─────────────────────────────
export interface AnnouncerRunLike {
  seed: number;
  mode?: string | undefined;
  sandbox?: boolean | undefined;
  wave: number;
  phase: string;
  resolve: number;
  tier: number;
  history: readonly string[];
  board: readonly { attack: number; health: number; golden: boolean; cardId?: string; uid?: string; buffs?: readonly AnnouncerBuffLike[] | undefined }[];
  hand: readonly { golden: boolean; cardId?: string; uid?: string; attack?: number; health?: number; buffs?: readonly AnnouncerBuffLike[] | undefined }[];
  /** Spells cast this run (the reducer's tally): CastAle keys on it rising while an Ale leaves the hand. */
  spellsCast?: number | undefined;
  /** Gold in hand (RichTurn, BigSpender). */
  embers?: number | undefined;
  goldSpentThisTurn?: number | undefined;
  /** Bumped by every buy (the reducer's post-action tally): the buy detectors key on it. */
  cardsBoughtThisTurn?: number | undefined;
  /** The Shop row and the spell slot: the bought offer is the one that left them (a buy's card id), and the row's
   *  Attack is read for ShopBigBuff. */
  shop?: readonly { uid: string; cardId: string; atk?: number | undefined }[] | undefined;
  spell?: { uid: string; cardId: string } | null | undefined;
  equipment?: { available: readonly unknown[] } | undefined;
  runeforgeOffer?: readonly string[] | undefined;
  runeforgeEpic?: boolean | undefined;
  combatSettled: boolean;
  /** Armor (ArmorUp, ArmorGone, and the loss damage BlowoutLoss reads with Resolve). */
  armor?: number | undefined;
  /** The Shop turn's tallies (the reducer's): SellSpree / SellGilded, SpellChain, BigTurn. */
  soldThisTurn?: readonly string[] | undefined;
  spellsThisTurn?: number | undefined;
  playedThisTurn?: readonly string[] | undefined;
  lastCombat?: { result: string; enemyDamage?: number | undefined; playerDeaths?: number | undefined } | undefined;
  /** The player's hero (HeroPick). */
  heroId?: string | undefined;
  /** The Practice setup (TribeSurge reads its surge). */
  practiceConfig?: { tribes?: readonly string[] | undefined } | undefined;
  lobby?: {
    round?: number | undefined;
    /** The table's rules: the loss-cap reads (BigHit, BlowoutLoss) take its own `lossCaps` when it has one. */
    rules?: { lossCaps?: (number | null)[]; capLift?: CapLiftRule } | undefined;
    seats: readonly {
      id?: string | undefined; alive: boolean; placement?: number | undefined; eliminatedRound?: number | undefined;
      /** LobbyLast / LeaderboardTop compare it across the standing seats. */
      resolve?: number | undefined;
      /** OpponentHero reads the foe seat's hero. */
      heroId?: string | undefined;
    }[];
    /** A Versus table's opponent this round (the Duos team detector reads who we were fighting). */
    forcedOpponent?: { round: number; seatId: string } | undefined;
    encounters?: readonly {
      round: number; a: string; b: string; damageToA: number; damageToB: number; bye?: string | undefined;
      /** Written from A's side (StreakStopper reads the foe's streak). */
      outcome?: string | undefined; fought?: boolean | undefined;
    }[] | undefined;
  } | undefined;
  // ── The third batch's reads (owner 2026-09-25, group C) ──
  frozen?: boolean | undefined;
  /** The open Discover (DiscoverOpen), what is queued behind it and Disco Dan's lock tier (DiscoDanChain). */
  discover?: readonly string[] | undefined;
  discoverQueue?: readonly unknown[] | undefined;
  discoverLockTier?: number | undefined;
  ownedRunes?: readonly string[] | undefined;
  /** Per rune id, how many times it went off (RunePayout). */
  runeProcs?: Readonly<Record<string, number>> | undefined;
  questOffer?: readonly string[] | undefined;
  activeQuests?: readonly { questId: string; completed: boolean; completionCount?: number | undefined }[] | undefined;
  equipmentActivationsThisTurn?: number | undefined;
  /** An open Choose One prompt (BothEffects: a card that resolved without one resolved both branches). */
  chooseOne?: { uid: string } | undefined;
  /** The per-action FX payloads (reset every action; the seq bumps when one lands): BigBuffMoment, DarkRuby /
   *  RippleResonance, StarformCollapse. */
  recruitFxSeq?: number | undefined;
  recruitBuffFx?: readonly { attack: number; health: number }[] | undefined;
  rubyRiderFxSeq?: number | undefined;
  rubyRiderFx?: readonly { rider: string }[] | undefined;
  starformFxSeq?: number | undefined;
  starformFx?: readonly { kind: string; fromUid: string }[] | undefined;
}
/** A buff entry on a card (the source label is the buffing card's NAME: Flo Rida's buffs read `'Flo Rida'`). */
export interface AnnouncerBuffLike { source: string; attack: number; health: number }
/** One logged action (the store's `replayActions`): only the fields the third batch reads. */
export interface AnnouncerActionLike { type: string; uid?: string | undefined; targetUid?: string | undefined }
/** Who the player faces this fight (Ghost / Outgunned / Mirror / Rematch / StreakStopper). */
export interface AnnouncerFoe { seatId: string; ghost: boolean; tier: number; topTribe?: string | undefined }
export interface AnnouncerStateLike extends MusicStateLike {
  run: AnnouncerRunLike;
  announced: AnnouncedSlice;
  /** The rail's real pre-combat odds for `wave`, once the deferred probe has run (see `stampReplayOdds`). */
  combatOdds: { wave: number; odds: { win: number; draw: number; lose: number } } | null;
  markAnnounced: (event: AnnouncerEvent, wave: number, take?: string, reshuffle?: boolean) => void;
  /** The run's state-changing action log (appended in the same store update as the run). The third batch reads the
   *  actions an update added: a Refresh, a rune pick / skip / re-roll, a hero power, a card played. */
  replayActions?: readonly AnnouncerActionLike[] | undefined;
  /** The confirmed medal-rank result of the run just finished (RankUp), null until the server settles it. */
  rankResult?: { runId: string; promoted: boolean } | null | undefined;
}

/** The pure gate: the music's (lobby / practice / Gauntlet on screen, no sandbox, no replay, no title), and never the
 *  WATCH SCREEN (a spectator, owner 2026-10-15): the lines speak to the player as "you" and key on this screen's own
 *  run history, so a watcher hears the music and every sound effect but no announcer. A Gauntlet
 *  speaks ONLY its round call (owner 2026-09-30, on top of the 2026-09-29 ruling that kept every other line out:
 *  several key on seat counts and would misfire on its 2-seat table); `isGauntletAnnouncer` + `enqueue` hold it to
 *  `GAUNTLET_ANNOUNCER_EVENTS`. */
export const isAnnouncerWanted = (s: MusicStateLike): boolean => isMusicWanted(s) && !isWatchScreen(s);
/** A Gauntlet on screen: the announcer speaks only `GAUNTLET_ANNOUNCER_EVENTS`. */
export const isGauntletAnnouncer = (s: MusicStateLike): boolean => s.run.mode === 'gauntlet';

// ── Injected seams (the real browser APIs by default; tests replace them) ───────────────────────────────────
export interface AnnouncerHandle {
  /** Fade out over `fadeMs` and stop. The ended callback must NOT fire after this. */
  stop(fadeMs: number): void;
}
export interface AnnouncerDeps {
  now: () => number;
  setTimeout: (cb: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
  /** Start `url` playing; `onEnded` fires once when it finishes on its own. Null = could not play. `gain` is the
   *  event's tuned multiplier (the Announcer dev tuner, 1 = as recorded), applied on top of the channel level with
   *  the final gain clamped at 1 (`announcerLineGain`). */
  play: (url: string, onEnded: () => void, gain: number) => Promise<AnnouncerHandle | null>;
  /** A uniform roll in [0, 1) for picking which take of a line plays (owner 2026-09-25: "random pick every time, no
   *  seeds"). Tests replace it to pin a take. */
  random: () => number;
  /** THE DECK's storage (announcerDeck.ts): which takes were dealt in earlier games, kept on the device. */
  deck: { load: () => AnnouncerDeck; save: (deck: AnnouncerDeck) => void };
  /** Who the player faces this fight, read once at the Face Omen (null = no lobby / unknown). The default asks the
   *  lobby (`playerOpponent`, the same read the combat HUD makes); tests hand one in. */
  foe: (run: AnnouncerRunLike) => AnnouncerFoe | null;
}

// ── Level (the Settings slider + mute), persisted ────────────────────────────────────────────────────────────
let volume = (() => {
  try {
    const v = parseFloat(localStorage.getItem(ANNOUNCER_VOLUME_KEY) ?? '');
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_SLIDER;
  } catch {
    return DEFAULT_SLIDER;
  }
})();
let muted = (() => {
  try {
    return localStorage.getItem('ascent.announcermuted') === '1';
  } catch {
    return false;
  }
})();
/** The ONE place the Announcer slider becomes a gain (the default-mix curve: 50 plays the owner's 0.7, 100 plays 1). */
const level = (): number => (muted ? 0 : sliderToGain('announcer', volume));

export function getAnnouncerVolume(): number {
  return volume;
}
export function setAnnouncerVolume(v: number): void {
  volume = Math.min(1, Math.max(0, v));
  try { localStorage.setItem(ANNOUNCER_VOLUME_KEY, String(volume)); } catch { /* ignore */ }
  applyLevel();
}
export function isAnnouncerMuted(): boolean {
  return muted;
}
export function toggleAnnouncerMute(): boolean {
  muted = !muted;
  try { localStorage.setItem('ascent.announcermuted', muted ? '1' : '0'); } catch { /* ignore */ }
  applyLevel();
  return muted;
}

// ── Default playback: a decoded buffer through the announcer gain, else an element per line ────────────────
let ctxProvider: () => AudioContext | null = () => null;
/** sfx.ts hands its (lazily created) AudioContext in through here, so this module never builds a second one. */
export function setAnnouncerAudioContextProvider(provider: () => AudioContext | null): void {
  ctxProvider = provider;
}
let graph: { ctx: AudioContext; level: GainNode } | null = null;
/** Decoded lines: held while loading or sounding, then only a few recent ones (R-AUDIO-MEMORY-01, audio/lineCache.ts).
 *  Was a Map that kept every line it ever decoded, for the page's life. */
let lineCtx: AudioContext | null = null;
const lines = createLineCache<AudioBuffer>(
  (url) => {
    const ctx = lineCtx;
    if (!ctx) return Promise.resolve(null);
    return fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((bytes) => ctx.decodeAudioData(bytes));
  },
  audioBufferBytes,
);
/** Decoded announcer audio held right now, in MB (the measuring scripts read it). */
export function announcerDecodedMB(): number {
  return lines.bytes() / 1048576;
}
/** Elements on the no-context path that are currently sounding, each with its event multiplier (their `volume`
 *  follows the level). */
const liveElements = new Map<HTMLAudioElement, number>();

/** The announcer channel's own input (its Settings slider and mute, then the master), for a line that is laid on the audio
 *  clock by someone else (the location reveal's). Null without Web Audio. */
export function announcerOutput(): AudioNode | null {
  const ctx = ctxProvider();
  return ctx ? ensureGraph(ctx) : null;
}
function ensureGraph(ctx: AudioContext): GainNode {
  if (graph && graph.ctx === ctx) return graph.level;
  const lvl = ctx.createGain();
  lvl.gain.value = level();
  lvl.connect(masterOutput(ctx)); // → the Settings MASTER volume (audio/master.ts) → destination
  graph = { ctx, level: lvl };
  return lvl;
}

function applyLevel(): void {
  if (graph) {
    const now = graph.ctx.currentTime;
    graph.level.gain.cancelScheduledValues(now);
    graph.level.gain.setTargetAtTime(level(), now, 0.01);
  }
  applyElementVolumes();
}
/** No-context path: each sounding element's volume is its line gain × the MASTER (audio/master.ts). */
function applyElementVolumes(): void {
  for (const [el, gain] of liveElements) el.volume = announcerLineGain(level(), gain) * masterLevel();
}
onMasterChange(applyElementVolumes);

async function playDefault(url: string, onEnded: () => void, gain = 1): Promise<AnnouncerHandle | null> {
  const ctx = ctxProvider();
  if (ctx) {
    const out = ensureGraph(ctx);
    lineCtx = ctx;
    const buf = await lines.acquire(url);
    if (!buf) { lines.release(url); return null; }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    // The event's tuned multiplier rides on the line's own gain, capped so line x channel never passes 1.
    const lvl = level();
    g.gain.value = lvl > 0 ? announcerLineGain(lvl, gain) / lvl : Math.max(0, gain);
    src.connect(g);
    g.connect(out);
    let live = true;
    let held = true;
    /** The line is done with its buffer: it joins the recent set (or is dropped). Once, however it ends. */
    const letGo = (): void => { if (held) { held = false; lines.release(url); } };
    src.onended = () => { letGo(); if (live) { live = false; try { src.disconnect(); g.disconnect(); } catch { /* ignore */ } onEnded(); } };
    try { src.start(); } catch (e) { letGo(); throw e; }
    return {
      stop(fadeMs) {
        if (!live) return;
        live = false;
        const t = ctx.currentTime;
        try {
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(g.gain.value, t);
          g.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
          src.stop(t + fadeMs / 1000 + 0.01);
        } catch { /* already stopped */ }
      },
    };
  }
  // No Web Audio: one element per line, its own volume carrying the level.
  try {
    if (typeof Audio === 'undefined') return null;
    const el = new Audio(url);
    el.volume = announcerLineGain(level(), gain) * masterLevel();
    let live = true;
    const done = (): void => { if (live) { live = false; liveElements.delete(el); onEnded(); } };
    el.addEventListener('ended', done);
    el.addEventListener('error', done);
    liveElements.set(el, gain);
    await el.play();
    return {
      stop(fadeMs) {
        if (!live) return;
        live = false;
        liveElements.delete(el);
        const from = el.volume;
        const started = Date.now();
        const id = window.setInterval(() => {
          const t = Math.min(1, (Date.now() - started) / Math.max(1, fadeMs));
          el.volume = from * (1 - t);
          if (t >= 1) { window.clearInterval(id); try { el.pause(); } catch { /* ignore */ } }
        }, 25);
      },
    };
  } catch {
    return null;
  }
}

const defaultDeps: AnnouncerDeps = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  setTimeout: (cb, ms) => window.setTimeout(cb, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  play: playDefault,
  random: () => Math.random(), // presentation only: the announcer never feeds the sim, so the seeded-RNG ban doesn't apply
  foe: lobbyFoe,
  deck: {
    load: () => { try { return parseDeck(localStorage.getItem(ANNOUNCER_DECK_KEY)); } catch { return {}; } },
    save: (deck) => { try { localStorage.setItem(ANNOUNCER_DECK_KEY, JSON.stringify(deck)); } catch { /* ignore */ } },
  },
};
let deps: AnnouncerDeps = defaultDeps;
/** The deck in memory (read from storage once, written through on every deal). */
let deckCache: AnnouncerDeck | null = null;
/** Tests only: swap the seams. Resets the machine. */
export function __setAnnouncerDepsForTests(patch: Partial<AnnouncerDeps> | null): void {
  resetAnnouncerForTests();
  deps = patch ? { ...defaultDeps, ...patch } : defaultDeps;
}

// ── The queue ───────────────────────────────────────────────────────────────────────────────────────────────
interface PendingLine {
  event: AnnouncerEvent;
  shelf: AnnouncerShelf;
  notBefore: number;
  wave: number;
  /** Speaks inside the cooldown (never over a playing line: it waits for that to end). SurviveUnder10hp after
   *  this round's StartCombatUnder10hp (the round's only line), the two forge lines (see `detectForge`) and
   *  TimeRunningOut (see `observeTurnClock`). */
  bypassCooldown?: boolean;
  /** The chance roll's index (a buy's count this turn); 0 when absent. */
  rollIndex?: number;
  /** Skip the chance roll (a tier 6 Discover always speaks), unless the event's chance is 0 (muted). */
  certain?: boolean;
  /** A KEYED moment (group D): only these of the event's takes may play (the hero's / the tribe's). */
  takes?: readonly string[];
  /** Raised by a Ranked Duos TEAM detector: it may speak a `RANKED_DUOS_TABLE_EVENTS` line a Versus table mutes. */
  duosTable?: true;
}
export type AnnouncerLogKind = 'queue' | 'play' | 'drop' | 'expire' | 'cancel' | 'end';
export interface AnnouncerLogEntry { t: number; kind: AnnouncerLogKind; event: AnnouncerEvent; file?: string; why?: string }

let active = false;
/** A Gauntlet is on screen: the queue takes only `GAUNTLET_ANNOUNCER_EVENTS` (see `enqueue`). */
let gauntletOnly = false;
/** A Versus match is on screen: the queue refuses `VERSUS_SILENT_EVENTS` (see `enqueue`). */
let versusMode = false;
/** That Versus match is a RANKED DUOS game (told by the Versus session, `setAnnouncerDuosTable`): the team detectors
 *  run and their `RANKED_DUOS_TABLE_EVENTS` lines speak. */
let duosTable = false;
/** The Versus session says whether the match on screen is a Ranked Duos game (versus/duosSignals.tsx). The announcer
 *  reads only the run, and a run does not say which Versus mode it is. */
export function setAnnouncerDuosTable(on: boolean): void { duosTable = on; }
/** The team's result line, spoken outside the queue (`announceTeamResult`). */
let teamResult: { timer: number | null; handle: AnnouncerHandle | null; token: number; lines: AnnouncerEvent[] } | null = null;
let teamResultToken = 0;
let runKey: number | null = null;
let slice: AnnouncedSlice | null = null;
let mark: ((event: AnnouncerEvent, wave: number, take?: string, reshuffle?: boolean) => void) | null = null;
let pending: PendingLine[] = [];
let playing: { event: AnnouncerEvent; token: number; handle: AnnouncerHandle | null } | null = null;
let playToken = 0;
let pumpTimer: number | null = null;
/** When the previous line ended (or was cut). The cooldown counts from here. */
let lastLineEndedAt = -Infinity;
/** The event + wave of the line that spoke last (the SurviveUnder10hp exception reads it). */
let lastLine: { event: AnnouncerEvent; wave: number } | null = null;
/** The run landed on screen at this time (the turn-1 quiet window counts from here). */
let runEnteredAt = 0;
let enteredAtWaveOne = false;
/** The current combat resolution began at this time (null outside combat). */
let combatStartedAt: number | null = null;
/** MinionHits100Stats in combat is checked per frame; report it once per fight. */
let bigStatSeenThisCombat = false;
/** MinionHits250 in combat, the same way. */
let hugeStatSeenThisCombat = false;
/** The in-fight fold (`announcerCombat.ts`) for the fight on screen, keyed by that fight's identity. */
let combatScan: { key: object; scan: CombatScan } | null = null;
/** A Skip mid-fight silences the rest of that fight's in-fight lines (the skipped replay jumps to the end, and
 *  the lines it passed must not all queue at once). Reset by the next Face Omen. */
let combatSilenced = false;
/** The fight whose final frame was already weighed for ClutchWin / NarrowLoss. */
let finalChecked: object | null = null;
/** TimeRunningOut: the wave whose clock already crossed ANNOUNCER_TIME_WARNING_SECONDS (once per Shop turn). */
let timeWarningWave = -1;
/** SPECIALTY lines: detections so far this game (a dropped one retries, at most its take count). In memory, like
 *  TribeFour's count: a Save & Continue restarts the tries (a spoken one stays spoken, it is in the slice). */
let specialtyTries = new Map<AnnouncerEvent, number>();
/** TribeFour: this Shop turn's minion buys per tribe (dual tribes count for both, an All-tribe minion for every
 *  tribe). In memory only, reset each wave: a Save & Continue mid-turn starts the count again. */
let tribeBuys: { wave: number; byTribe: Map<Tribe, number>; all: number } = { wave: -1, byTribe: new Map(), all: 0 };
// ── The third batch's in-memory tallies (owner 2026-09-25, group C). Like TribeFour's, a Save & Continue mid-turn
// restarts them; a spoken line stays spoken (it is in the slice). ──
/** RefreshStreak: this Shop turn's Refreshes. GoldRush: this Shop turn's Gold from effects. */
let refreshes = { wave: -1, n: 0 };
let goldGained = { wave: -1, n: 0 };
/** DiscoverOpen: Discovers seen this game (the chance roll's index). */
let discoversSeen = 0;
/** THE SHOP CLOCK as Recruit last reported it (`observeTurnClock`): FastTurn reads the seconds left at End Turn,
 *  Idle counts down from `idleFrom` (the clock at the last action), TimeUp hears it reach 0. */
let clock = { wave: -1, seconds: 0, idleFrom: 0 };
/** This fight's foe, read at the Face Omen (StreakStopper needs its streak at the verdict). */
let combatFoe: { wave: number; seatId: string; streak: number } | null = null;
/** GemheartGolem in combat is checked per frame; report it once per fight. */
let golemsSeenThisCombat = false;
const freshBatch3Tallies = (): void => {
  refreshes = { wave: -1, n: 0 };
  goldGained = { wave: -1, n: 0 };
  discoversSeen = 0;
  clock = { wave: -1, seconds: 0, idleFrom: 0 };
  combatFoe = null;
  golemsSeenThisCombat = false;
};
/** RankUp: when the end-of-game line was queued to speak (RankUp never goes before it); null before the end. */
let endLineAt: number | null = null;
/** The end line of a game whose results are still behind the journey (`isPostGameHeld`), spoken as the wave brings them in. */
let pendingEnd: { event: AnnouncerEvent; wave: number; seed: number; rankUp?: boolean } | null = null;
onPostGameRelease(() => {
  const p = pendingEnd;
  pendingEnd = null;
  if (!p || !active || runKey !== p.seed) return;
  const at = deps.now() + ANNOUNCER_END_DELAY_MS;
  enqueue({ event: p.event, shelf: 'never', notBefore: at, wave: p.wave });
  endLineAt = at;
  if (p.rankUp) enqueue({ event: 'rankUp', shelf: 'never', notBefore: at, wave: p.wave, bypassCooldown: true });
});
const log: AnnouncerLogEntry[] = [];

function note(kind: AnnouncerLogKind, event: AnnouncerEvent, extra: { file?: string; why?: string } = {}): void {
  log.push({ t: deps.now(), kind, event, ...extra });
  if (log.length > 200) log.splice(0, log.length - 200);
}

function clearPump(): void {
  if (pumpTimer !== null) {
    deps.clearTimeout(pumpTimer);
    pumpTimer = null;
  }
}
/** The queue is evaluated on its own task, never inside the store update that fed it: a burst of events from one
 *  moment (the three Face Omen lines, a verdict's Survive + LowOdds) must be weighed TOGETHER, or the first one
 *  enqueued would speak before the higher-priority one arrived. */
function schedulePump(ms: number): void {
  clearPump();
  pumpTimer = deps.setTimeout(() => { pumpTimer = null; pump(); }, Math.max(0, ms));
}

/** Which take of a line plays: a fresh uniform pick every time (owner 2026-09-25: "random pick every time, no
 *  seeds"), so the same moment can sound different on a replay or a reload. */
export function announcerPick(variants: number, roll: number = deps.random()): number {
  if (variants <= 1) return 0;
  return Math.min(variants - 1, Math.floor(roll * variants));
}

/** A deterministic roll in [0, 1) for the RARE lines, from the run seed, the event, the wave and an index (the
 *  buy's count this turn; 0 for Round 7). A replay of the same run rolls the same way. */
export function announcerRoll(seed: number, event: AnnouncerEvent, wave: number, index: number): number {
  const events = Object.keys(ANNOUNCER_LINES) as AnnouncerEvent[];
  let h = (seed ^ 0x5bd1e995) >>> 0;
  h = Math.imul(h ^ (events.indexOf(event) + 1), 0xcc9e2d51) >>> 0;
  h = Math.imul(h ^ (wave + 1), 0x1b873593) >>> 0;
  h = Math.imul(h ^ (index + 1), 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 0x1_0000_0000;
}

// ── ANNOUNCER VOICES (owner 2026-10-11: "i want to create a new announcer voice - the current one is the default. this
// will be offered as a reward in collections"). An equipped announcer cosmetic names a PACK: a folder of clips with
// the SAME file names as the default voice (`announcer/<pack>/<name>.mp3`). The take picked, the no-repeat bag and
// every rule above are unchanged: only the folder the clip is fetched from differs, so the bag stays keyed by take.
let packProvider: () => string | null = () => null;
/** Game.tsx hands in "the pack of the announcer the local player has equipped" (null = the default voice), so this
 *  module never imports the progression store. Read at the moment a line speaks: an equip takes effect on the next line. */
export function setAnnouncerPackProvider(provider: () => string | null): void {
  packProvider = provider;
}
const PACK_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const safePack = (pack: string | null | undefined): string | null => (pack && pack.length <= 32 && PACK_ID.test(pack) ? pack : null);

/** A clip's URL: the default voice's, or `pack`'s copy of the same line. */
export function announcerClipUrl(file: string, pack: string | null = null): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  const dir = safePack(pack);
  return `${base}announcer/${dir ? `${dir}/` : ''}${file}.mp3`;
}

/** Play `file` in `pack` (default: the equipped one). A pack that lacks the clip (a line added to the default voice
 *  before the pack was re-recorded, a failed fetch) FALLS BACK to the default voice's, so a moment is never silent
 *  just because of the voice worn. */
function playClip(file: string, onEnded: () => void, gain: number, pack: string | null = safePack(packProvider())): Promise<AnnouncerHandle | null> {
  if (!pack) return deps.play(announcerClipUrl(file), onEnded, gain);
  return deps.play(announcerClipUrl(file, pack), onEnded, gain).then((h) => h ?? deps.play(announcerClipUrl(file), onEnded, gain));
}

const isTerminal = (e: AnnouncerEvent): boolean => UNCAPPED_EVENTS.includes(e);

/** The takes of `event` not yet heard this game (the no-repeat bag). */
function unheardTakes(s: AnnouncedSlice, event: AnnouncerEvent, only?: readonly string[]): readonly string[] {
  const heard = new Set(heardTakes(s, event));
  return (only ?? ANNOUNCER_LINES[event]).filter((t) => !heard.has(t));
}
/** Every take heard, and the event does not reshuffle: silent for the rest of the game. */
export function announcerExhausted(s: AnnouncedSlice, event: AnnouncerEvent): boolean {
  return !REUSABLE_BAG_EVENTS.includes(event) && unheardTakes(s, event).length === 0;
}
/** The chance table: does this moment speak? 1 always, 0 never, else the seeded roll. */
function chanceAllows(s: AnnouncedSlice, event: AnnouncerEvent, wave: number, index: number, certain = false): boolean {
  const c = announcerEventChance(event);
  if (c <= 0) return false;
  if (c >= 1 || certain) return true;
  return announcerRoll(s.seed, event, wave, index) < c;
}

function enqueue(line: PendingLine): void {
  if (!active) return;
  // A Gauntlet speaks only its round call: every detector (and the combat / clock observers) may still see its moment,
  // but nothing else reaches the queue.
  if (gauntletOnly && !GAUNTLET_ANNOUNCER_EVENTS.includes(line.event)) return;
  if (versusMode && VERSUS_SILENT_EVENTS.includes(line.event)
    && !(duosTable && line.duosTable && RANKED_DUOS_TABLE_EVENTS.includes(line.event))) return;
  if (pending.some((p) => p.event === line.event)) return;
  if (slice && announcerExhausted(slice, line.event)) return; // the no-repeat rule: nothing left to say
  // A keyed moment (group D): nothing left to say for THIS hero / tribe.
  if (line.takes && (!line.takes.length || (slice && unheardTakes(slice, line.event, line.takes).length === 0))) return;
  if (slice && !chanceAllows(slice, line.event, line.wave, line.rollIndex ?? 0, line.certain)) return;
  // The Announcer dev tuner's per-event TIMING OFFSET (owner 2026-09-24; 0 in prod unless baked). Added to the
  // event's built-in delay; a negative one fires earlier but never before the moment was detected (now). Only
  // `notBefore` moves: the cooldown (from the previous line's real end), the cap and the shelf life are untouched.
  line.notBefore = Math.max(deps.now(), line.notBefore + announcerEventOffset(line.event));
  // The turn-1 quiet window: nothing over the music's fade-in.
  if (enteredAtWaveOne) line.notBefore = Math.max(line.notBefore, runEnteredAt + ANNOUNCER_TURN_ONE_QUIET_MS);
  pending.push(line);
  note('queue', line.event);
  schedulePump(0);
}

function expire(shelf: AnnouncerShelf): void {
  if (!pending.length) return;
  const keep: PendingLine[] = [];
  for (const p of pending) {
    if (p.shelf === shelf) note('expire', p.event);
    else keep.push(p);
  }
  pending = keep;
}

/** The gap this moment must leave after the previous line ended: short for a big moment, the full one for the rest. */
export function announcerCooldownFor(event: AnnouncerEvent): number {
  return ANNOUNCER_PRIORITY[event] >= ANNOUNCER_BIG_MOMENT_PRIORITY ? ANNOUNCER_BIG_COOLDOWN_MS : ANNOUNCER_COOLDOWN_MS;
}

function pump(): void {
  clearPump();
  // Behind the desktop launcher no line plays before the player clicks Enter Ascent (entered.ts). A line queued before
  // then is dropped, never left waiting to speak late about a moment long gone.
  if (!isEntered()) { pending = []; return; }
  if (!active || playing || !pending.length) return;
  const now = deps.now();
  const ready = pending.filter((p) => p.notBefore <= now);
  if (!ready.length) {
    schedulePump(Math.min(...pending.map((p) => p.notBefore)) - now);
    return;
  }
  ready.sort((a, b) => ANNOUNCER_PRIORITY[b.event] - ANNOUNCER_PRIORITY[a.event]);
  // Each line is held to ITS OWN gap (short for a big moment). The highest ready line that is past its gap, or that
  // BYPASSES it, speaks; every other ready line is DROPPED (not delayed into the wrong moment). A terminal line
  // (GameWon / GameLoss) waits its gap out instead: it never expires.
  const gapEnds = (p: PendingLine): number => lastLineEndedAt + announcerCooldownFor(p.event);
  const clear = (p: PendingLine): boolean => !!p.bypassCooldown || now >= gapEnds(p);
  const top = ready.find(clear);
  if (!top) {
    for (const p of ready) {
      if (isTerminal(p.event)) continue;
      note('drop', p.event, { why: 'cooldown' });
    }
    pending = pending.filter((p) => !ready.includes(p) || isTerminal(p.event));
    if (pending.length) schedulePump(Math.min(...pending.map((p) => (p.notBefore > now ? p.notBefore : gapEnds(p)))) - now);
    return;
  }
  // The top line speaks; the other READY lines are dropped (outranked, or still inside the cooldown); a terminal
  // line keeps waiting. Lines whose time has not come stay pending and meet the cooldown when it does.
  for (const p of ready) {
    if (p === top || isTerminal(p.event)) continue;
    note('drop', p.event, { why: clear(p) ? `outranked by ${top.event}` : 'cooldown' });
  }
  pending = pending.filter((p) => !ready.includes(p) || (isTerminal(p.event) && p !== top));
  speak(top);
  if (pending.length) schedulePump(Math.min(...pending.map((p) => p.notBefore)) - now);
}

function speak(line: PendingLine): void {
  const s = slice;
  if (!s || !mark) return;
  // THE NO-REPEAT BAG: a random take from those not heard this game; a reusable bag reshuffles when empty.
  const fresh = unheardTakes(s, line.event, line.takes);
  const reshuffle = fresh.length === 0;
  if (reshuffle && !REUSABLE_BAG_EVENTS.includes(line.event)) { note('drop', line.event, { why: 'every take heard' }); return; }
  const bag = reshuffle ? line.takes ?? ANNOUNCER_LINES[line.event] : fresh;
  // THE DECK: of those, a take not dealt in earlier games either, until the moment's whole deck has been dealt.
  const dealt = dealTake(deckCache ??= deps.deck.load(), line.event, bag, ANNOUNCER_LINES[line.event], deps.random());
  deckCache = dealt.deck;
  deps.deck.save(dealt.deck);
  const file = dealt.take;
  const token = ++playToken;
  playing = { event: line.event, token, handle: null };
  lastLine = { event: line.event, wave: line.wave };
  note('play', line.event, { file });
  mark(line.event, line.wave, file, reshuffle);
  // Mirror the store's write locally, so a second line before the next store update already sees this take heard.
  slice = withAnnounced(s, line.event, line.wave, file, reshuffle);
  const ended = (): void => {
    if (!playing || playing.token !== token) return;
    playing = null;
    lastLineEndedAt = deps.now();
    note('end', line.event);
    pump();
  };
  let p: Promise<AnnouncerHandle | null>;
  try {
    p = playClip(file, ended, announcerEventVolume(line.event));
  } catch {
    p = Promise.resolve(null);
  }
  p.then(
    (handle) => {
      if (!playing || playing.token !== token) { handle?.stop(0); return; }
      if (!handle) { ended(); return; }
      playing.handle = handle;
    },
    () => ended(),
  );
}

/** Cancel the queue and the playing line at once (a Skip, leaving the run). */
export function cancelAnnouncer(why = 'cancel'): void {
  clearPump();
  if (why === 'skip' && combatStartedAt !== null) combatSilenced = true;
  for (const p of pending) note('cancel', p.event, { why });
  pending = [];
  if (playing) {
    note('cancel', playing.event, { why });
    playing.handle?.stop(ANNOUNCER_STOP_FADE_MS);
    playing = null;
    lastLineEndedAt = deps.now();
  }
}

// ── The detectors ───────────────────────────────────────────────────────────────────────────────────────────
const countGolden = (r: AnnouncerRunLike): number => r.board.filter((c) => c.golden).length + r.hand.filter((c) => c.golden).length;
const equipmentCount = (r: AnnouncerRunLike): number => r.equipment?.available.length ?? 0;
const hasBigStat = (units: readonly { attack: number; health: number }[]): boolean =>
  units.some((u) => u.attack >= ANNOUNCER_BIG_STAT || u.health >= ANNOUNCER_BIG_STAT);
const aliveSeats = (r: AnnouncerRunLike): number => r.lobby?.seats.filter((x) => x.alive).length ?? 0;
const playerAlive = (r: AnnouncerRunLike): boolean => r.lobby?.seats[0]?.alive ?? r.resolve > 0;
/** Every solo end line: one of them speaks per game. */
const END_EVENTS: readonly AnnouncerEvent[] = ['gameWon', 'secondPlace', 'thirdPlace', 'fourthPlace', 'midPlace', 'seventhPlace', 'lastPlace', 'gameLoss'];
/**
 * THE POST-GAME LINE for a place (owner 2026-11-27: "Add announcer lines here like nice try, etc with enough variations that make end
 * games slightly unique each time"): its own pool for 1st, 2nd, 3rd, 4th, 5th or 6th, 7th, and last of the table.
 */
export function placeEvent(placement: number, seats: number): AnnouncerEvent {
  if (placement <= 1) return 'gameWon';
  if (placement >= seats) return 'lastPlace';
  if (placement === 2) return 'secondPlace';
  if (placement === 3) return 'thirdPlace';
  if (placement === 4) return 'fourthPlace';
  return placement <= 6 ? 'midPlace' : 'seventhPlace';
}

/** Placement at the end: the seat's stamped placement, else how many were still standing (EndScreen's rule). */
export function finalPlacement(r: AnnouncerRunLike): number {
  const me = r.lobby?.seats[0];
  if (me?.placement) return me.placement;
  if (r.phase === 'victory') return 1;
  return r.lobby ? aliveSeats(r) : 2;
}
const tail = (h: readonly string[], n: number): readonly string[] => h.slice(Math.max(0, h.length - n));

/** A repeatable event (BackToShop, Triple, Knockout) may speak again `gap` waves after its last line, up to `max`. */
function repeatAllowed(s: AnnouncedSlice, event: AnnouncerEvent, wave: number, max: number, gap = ANNOUNCER_REPEAT_GAP_WAVES): boolean {
  const waves = firedWaves(s, event);
  if (waves.length >= max) return false;
  const last = waves[waves.length - 1];
  return last === undefined || wave - last >= gap;
}

// ── The second batch's detectors (owner 2026-09-24) ─────────────────────────────────────────────────────────
/** A minion (not a spell or a Ruby). An id the card index does not know counts as a minion (hand-built states). */
const isMinionId = (cardId: string | undefined): boolean => {
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  return !def || (!def.spell && !def.ruby);
};
const boardGolden = (r: AnnouncerRunLike): number => r.board.filter((c) => c.golden).length;
/** Pair: two copies of one non-golden minion across the board and the hand. */
export function hasPair(r: AnnouncerRunLike): boolean {
  const seen = new Set<string>();
  for (const c of [...r.board, ...r.hand]) {
    if (c.golden || !c.cardId || !isMinionId(c.cardId)) continue;
    if (seen.has(c.cardId)) return true;
    seen.add(c.cardId);
  }
  return false;
}
const isBigSpender = (r: AnnouncerRunLike): boolean =>
  (r.goldSpentThisTurn ?? 0) >= ANNOUNCER_BIG_SPENDER_SPENT && (r.embers ?? 0) >= ANNOUNCER_BIG_SPENDER_LEFT;
/** A Shop offer's Attack as it would buy in (`offerBuyStats`, the sim's single source of truth for an offer). */
function offerAttack(r: AnnouncerRunLike, offer: { cardId: string; atk?: number | undefined }): number {
  try {
    return offerBuyStats(r as unknown as RunState, offer as unknown as ShopCard).attack;
  } catch {
    return (CARD_INDEX[offer.cardId]?.attack ?? 0) + (offer.atk ?? 0); // a partial (test) run: base + the offer's own buffs
  }
}
const shopHasBigAttack = (r: AnnouncerRunLike): boolean =>
  (r.shop ?? []).some((o) => isMinionId(o.cardId) && offerAttack(r, o) > ANNOUNCER_SHOP_BIG_ATTACK);
/** The card a buy took: the offer that left the Shop row or the spell slot on the update the buy count rose. */
function boughtCardId(p: AnnouncerRunLike, run: AnnouncerRunLike): string | null {
  const now = new Set<string>((run.shop ?? []).map((o) => o.uid));
  if (run.spell) now.add(run.spell.uid);
  const before = [...(p.shop ?? []), ...(p.spell ? [p.spell] : [])];
  return before.find((o) => !now.has(o.uid))?.cardId ?? null;
}
/** Knockout: the round the player just fought knocked their foe out. The lobby settles on `resolveCombat` (the
 *  return to the shop), so this reads the return update: the round's encounter with seat 0, where seat 0 dealt
 *  damage and the foe went from standing to out. A ghost (the bye's foe) was already out, so it never counts. */
function knockedOutFoe(p: AnnouncerRunLike, run: AnnouncerRunLike): boolean {
  const lobby = run.lobby;
  const round = p.lobby?.round;
  if (!lobby?.encounters || round === undefined) return false;
  for (const e of lobby.encounters) {
    if (e.round !== round || e.bye) continue;
    const foe = e.a === 's0' ? e.b : e.b === 's0' ? e.a : null;
    if (!foe) continue;
    const dealt = e.a === 's0' ? e.damageToB : e.damageToA;
    const seat = lobby.seats.find((x) => x.id === foe);
    const wasAlive = p.lobby?.seats.find((x) => x.id === foe)?.alive ?? true;
    if (dealt > 0 && seat && !seat.alive && wasAlive) return true;
  }
  return false;
}

/** The buy lines: TribeFour and the four RARE lines, on the update a buy landed. */
function detectBuy(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, now: number): void {
  const bought = run.cardsBoughtThisTurn ?? 0;
  if (bought <= (p.cardsBoughtThisTurn ?? 0)) return;
  const cardId = boughtCardId(p, run);
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  const isSpell = !!def && (!!def.spell || !!def.ruby);
  if (tribeBuys.wave !== run.wave) tribeBuys = { wave: run.wave, byTribe: new Map(), all: 0 };
  if (def && !isSpell) {
    if (def.universalTribe) tribeBuys.all++;
    for (const t of [def.tribe, def.tribe2]) {
      if (t && t !== 'neutral') tribeBuys.byTribe.set(t, (tribeBuys.byTribe.get(t) ?? 0) + 1);
    }
    const best = Math.max(0, ...tribeBuys.byTribe.values()) + tribeBuys.all;
    if (best >= ANNOUNCER_TRIBE_BUYS && !hasFired(s, 'tribeFour')) {
      enqueue({ event: 'tribeFour', shelf: 'shop', notBefore: now, wave: run.wave });
    }
  }
  // The rare lines: each qualifying event rolls its own seeded chance. The specific ones enqueue first, so when two
  // pass on one buy (the same priority) the more specific line is the one that speaks.
  const candidates: AnnouncerEvent[] = [];
  if (isSpell) candidates.push('randomSpellBuy');
  if (def && !isSpell && defIsTribe(def, 'beast')) candidates.push('randomBeastBuy');
  if (def && !isSpell && defIsTribe(def, 'dwarf')) candidates.push('randomDwarfBuy');
  // TribeBuyLines (the third batch): the one take names Kobolds. Once a game (one take), same 6% roll.
  if (def && !isSpell && defIsTribe(def, ANNOUNCER_TAKE_TRIBE) && !hasFired(s, 'tribeBuyLines')) candidates.push('tribeBuyLines');
  candidates.push('randomCardBuy');
  for (const event of candidates) {
    // The one exception to once-per-game: up to ANNOUNCER_RANDOM_BUY_MAX, ANNOUNCER_RANDOM_BUY_GAP_WAVES apart.
    if (!repeatAllowed(s, event, run.wave, ANNOUNCER_RANDOM_BUY_MAX, ANNOUNCER_RANDOM_BUY_GAP_WAVES)) continue;
    enqueue({ event, shelf: 'shop', notBefore: now, wave: run.wave, rollIndex: bought }); // the chance table rolls
  }
  // The SPECIALTY buy lines: a named card bought from the Shop.
  const named = cardId ? ANNOUNCER_NAMED_BUYS[cardId] : undefined;
  if (named) trySpecialty(s, named, run.wave, now);
}

/** A SPECIALTY line's moment happened: speak unless it already has; a dropped one retries, up to its take count. */
function trySpecialty(s: AnnouncedSlice, event: AnnouncerEvent, wave: number, now: number): void {
  if (hasFired(s, event)) return;
  const tries = specialtyTries.get(event) ?? 0;
  if (tries >= ANNOUNCER_LINES[event].length) return;
  specialtyTries.set(event, tries + 1);
  enqueue({ event, shelf: 'shop', notBefore: now, wave });
}

const aleCount = (r: AnnouncerRunLike): number => r.hand.filter((c) => !!c.cardId && ALE_IDS.includes(c.cardId)).length;

/** THE FORGE OPENING: `runeforgeOffer` appeared (`runeforgeEpic` picks the Epic line). The scheduled forges (turn
 *  6 Basic / turn 9 Epic for every hero, a Runesmith's turn 5, a Guardian's turn 8, a booked Clock forge) open
 *  INSIDE the reducer step that returns the run to the shop (`resolveCombat` → `advanceCombat` → the turn-start
 *  sequence → `openNextStartOfTurnModal`), so the store's ONE update carries the phase flip AND the offer. The
 *  return branch of `syncAnnouncer` returned before this check ever ran, so those forges were never detected at
 *  all (owner report 2026-09-23: "i dont think the runeforge voicelines are playing?"). Both the return branch
 *  and the within-turn branch (a forge behind a quest offer or a Discover arrives on its own update) call this.
 *  The forge lines BYPASS the cooldown (never a playing line): the forge is a scheduled, once-per-run moment
 *  that takes the whole screen, and a Face Omen or verdict line followed by a short fight (or an early End
 *  Combat) would otherwise land the opening inside the previous line's 12 s and drop it for good. */
function detectForge(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, notBefore: number): void {
  if (p.runeforgeOffer || !run.runeforgeOffer) return;
  const event: AnnouncerEvent = run.runeforgeEpic ? 'epicRuneforge' : 'runeforge';
  if (!hasFired(s, event)) enqueue({ event, shelf: 'shop', notBefore, wave: run.wave, bypassCooldown: true });
}

// ── The moment catalog's first batch's detectors (owner 2026-09-25) ──────────────────────────────────────────
const hasHugeStat = (units: readonly { attack: number; health: number }[]): boolean =>
  units.some((u) => u.attack >= ANNOUNCER_HUGE_STAT || u.health >= ANNOUNCER_HUGE_STAT);
const boardTotal = (r: AnnouncerRunLike): number => r.board.reduce((n, c) => n + c.attack + c.health, 0);
const fullBoard = (r: AnnouncerRunLike): boolean => r.board.length >= ANNOUNCER_BOARD_SLOTS;
/** Every board slot holds a gilded minion. */
const allGolden = (r: AnnouncerRunLike): boolean => fullBoard(r) && r.board.every((c) => c.golden);
/** The tribes a board minion counts as (its own one or two; an All-tribe minion is every tribe, `'all'`). */
function tribesOf(cardId: string | undefined): readonly (Tribe | 'all')[] {
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  if (!def || def.spell || def.ruby) return [];
  if (def.universalTribe) return ['all'];
  return [def.tribe, def.tribe2].filter((t): t is Tribe => !!t && t !== 'neutral');
}
/** TribeFullBoard: a full board whose every minion shares one tribe (an All-tribe minion fits any). */
export function isTribeFullBoard(r: AnnouncerRunLike): boolean {
  if (!fullBoard(r)) return false;
  const each = r.board.map((c) => tribesOf(c.cardId));
  if (each.some((t) => t.length === 0)) return false;
  const named = each.filter((t) => !t.includes('all'));
  if (!named.length) return true;
  return named[0]!.some((tribe) => named.every((t) => t.includes(tribe)));
}
/** MixedBoard: a full board spanning ANNOUNCER_MIXED_TRIBES+ different tribes (an All-tribe minion adds none). */
export function isMixedBoard(r: AnnouncerRunLike): boolean {
  if (!fullBoard(r)) return false;
  const seen = new Set<Tribe>();
  for (const c of r.board) for (const t of tribesOf(c.cardId)) if (t !== 'all') seen.add(t);
  return seen.size >= ANNOUNCER_MIXED_TRIBES;
}
const knockedOutCount = (r: AnnouncerRunLike): number => r.lobby?.seats.filter((x) => !x.alive).length ?? 0;

// ── RANKED DUOS: the table as TEAMS ────────────────────────────────────────────────────────────────────
/**
 * How many OTHER teams still stand at a Duos table, read off the lobby the match is shown through (seat 0 is me, seat
 * 1 my teammate, then the other teams' members): a team stands while either of its two seats does. Null when the
 * lobby is not a Duos table's shape. Those seats flip when the screen shows the round's result, never mid-fight.
 */
export function duosFoeTeamsAlive(r: AnnouncerRunLike): number | null {
  const seats = r.lobby?.seats;
  if (!seats || seats.length < 4) return null;
  return Math.ceil(seats.slice(2).filter((x) => x.alive).length / 2);
}
/** How many other teams sat down (alive or not). */
const duosFoeTeams = (r: AnnouncerRunLike): number => Math.ceil(Math.max(0, (r.lobby?.seats.length ?? 0) - 2) / 2);

/**
 * RANKED DUOS: another team just went out (the lobby on screen lost a team between two updates). FirstOut when it is
 * the table's first, Knockout when it is the team we were fighting, TopTwo when one other team is left. They share one
 * time, after the return wipe, so the queue weighs them together by priority.
 */
function detectDuosTable(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, now: number): void {
  const before = duosFoeTeamsAlive(p);
  const after = duosFoeTeamsAlive(run);
  if (before === null || after === null || after >= before || after < 1) return;
  const at = now + ANNOUNCER_BACK_TO_SHOP_DELAY_MS;
  const w = run.wave;
  if (before === duosFoeTeams(p) && !hasFired(s, 'firstOut')) enqueue({ event: 'firstOut', shelf: 'shop', notBefore: at, wave: w, duosTable: true });
  const foe = p.lobby?.forcedOpponent?.seatId;
  const wasIn = !!foe && (p.lobby?.seats.find((x) => x.id === foe)?.alive ?? false);
  const isOut = !!foe && run.lobby?.seats.find((x) => x.id === foe)?.alive === false;
  if (wasIn && isOut && repeatAllowed(s, 'knockout', w, ANNOUNCER_KNOCKOUT_MAX, ANNOUNCER_KNOCKOUT_GAP_WAVES)) {
    enqueue({ event: 'knockout', shelf: 'shop', notBefore: at, wave: w, duosTable: true });
  }
  if (after === 1 && !hasFired(s, 'topTwo')) enqueue({ event: 'topTwo', shelf: 'shop', notBefore: at, wave: w, duosTable: true });
}
/** LobbyLast / LeaderboardTop: the player's Resolve against every other standing seat's (strictly lowest / highest). */
function standing(r: AnnouncerRunLike): 'last' | 'top' | null {
  const others = (r.lobby?.seats ?? []).slice(1).filter((x) => x.alive && typeof x.resolve === 'number');
  if (!others.length || !playerAlive(r)) return null;
  if (others.every((x) => r.resolve < x.resolve!)) return 'last';
  if (others.every((x) => r.resolve > x.resolve!)) return 'top';
  return null;
}
/** The run of identical results at the end of `h` (how many, and which). */
function trailingRun(h: readonly string[]): { result: string | null; length: number } {
  const last = h[h.length - 1];
  if (last === undefined) return { result: null, length: 0 };
  let n = 0;
  for (let i = h.length - 1; i >= 0 && h[i] === last; i--) n++;
  return { result: last, length: n };
}

function enterRun(s: AnnouncerStateLike, prev: AnnouncerStateLike | null): void {
  cancelAnnouncer('run change');
  cancelTeamResultLine(); // a new game: the last one's result line stops
  active = true;
  gauntletOnly = isGauntletAnnouncer(s);
  versusMode = s.run.mode === 'versus';
  runKey = s.run.seed;
  lastLineEndedAt = -Infinity;
  lastLine = null;
  runEnteredAt = deps.now();
  enteredAtWaveOne = s.run.wave === 1 && s.run.phase === 'recruit';
  combatStartedAt = s.run.phase === 'combat' ? runEnteredAt : null;
  bigStatSeenThisCombat = false;
  hugeStatSeenThisCombat = false;
  combatScan = null;
  combatSilenced = false;
  finalChecked = null;
  timeWarningWave = -1;
  specialtyTries = new Map();
  tribeBuys = { wave: -1, byTribe: new Map(), all: 0 };
  freshBatch3Tallies();
  endLineAt = null;
  pendingEnd = null;
  if (gauntletOnly) {
    // A Gauntlet (owner 2026-09-30): the round call is its only line. Round 1 speaks when GameStart would (after the
    // Good Luck intro, past the music's fade-in); a Continue into a Shop turn whose call never spoke hears it then.
    enqueueGauntletRound(s.run, runEnteredAt + ANNOUNCER_GAME_START_DELAY_MS);
    return;
  }
  if (enteredAtWaveOne && !hasFired(slice!, 'gameStart')) {
    enqueue({ event: 'gameStart', shelf: 'shop', notBefore: runEnteredAt + ANNOUNCER_GAME_START_DELAY_MS, wave: 1 });
  }
  // ResumeGame (the third batch): the title's Continue puts the SAME run object back on screen (`continueRun` never
  // touches `run`); every new-run path replaces it. Waits out the music's start like GameStart.
  if (prev && prev.showTitle && prev.run === s.run && !hasFired(slice!, 'resumeGame')) {
    enqueue({
      event: 'resumeGame', shelf: s.run.phase === 'combat' ? 'combat' : 'shop', notBefore: runEnteredAt + ANNOUNCER_GAME_START_DELAY_MS,
      wave: s.run.wave,
    });
  }
  // HERO PICK (group D): the pick screen is gated off (the hero picker is pre-run), and the pick is what puts the run
  // on screen, so the run LANDING at wave 1 is the pick. Queued with GameStart at the same time and above it: a hero
  // with its own line replaces the generic welcome (GameStart is dropped, outranked); any other hero hears GameStart.
  const pickTakes = keyedTakes(HERO_PICK_TAKES, s.run.heroId);
  if (enteredAtWaveOne && pickTakes.length && !hasFired(slice!, 'heroPick')) {
    enqueue({ event: 'heroPick', shelf: 'shop', notBefore: runEnteredAt + ANNOUNCER_GAME_START_DELAY_MS, wave: 1, takes: pickTakes });
  }
}

/** The end line a team place (1 to 4) speaks: 1st wins, exactly 2nd has its own line, 3rd and 4th lose. Pure. */
export const teamResultEvent = (placement: number): AnnouncerEvent => (placement === 1 ? 'gameWon' : placement === 2 ? 'secondPlace' : 'gameLoss');

/** Stop the team result line (Continue off the result, a new game starting). */
export function cancelTeamResultLine(): void {
  const t = teamResult;
  teamResult = null;
  if (!t) return;
  if (t.timer !== null) deps.clearTimeout(t.timer);
  t.handle?.stop(ANNOUNCER_STOP_FADE_MS);
}

/**
 * RANKED DUOS: THE TEAM'S RESULT. The solo end line is queued when the run reaches its end
 * screen; a Ranked Duos run has already LEFT the screen when its result opens (or when the team is knocked out to the
 * stands), so the queue is gone with it. This speaks the same line by itself: any run line still talking is cut and
 * the end line plays after the usual end delay (a random take; the queue's no-repeat bag belongs to the run that
 * left). The event's chance and volume and the Announcer level still apply. Returns the line it will speak, or null
 * when the event is switched off.
 */
export function announceTeamResult(placement: number): AnnouncerEvent | null {
  const event = teamResultEvent(placement);
  cancelTeamResultLine();
  if (announcerEventChance(event) <= 0) return null;
  cancelAnnouncer('team result');
  startTeamLines([event], ANNOUNCER_END_DELAY_MS);
  return event;
}

/**
 * THE SIMULATED ENDING's line (DEV, postGame/simEnding.ts): a sandbox run keeps the run queue silent, so the Scene Builder's "Play
 * ending" speaks the place's own end line (`placeEvent`) the same way the Duos result does, after the usual end delay.
 */
export function announceEndLine(placement: number, seats: number): AnnouncerEvent | null {
  const event = placeEvent(placement, seats);
  cancelTeamResultLine();
  if (announcerEventChance(event) <= 0) return null;
  cancelAnnouncer('simulated ending');
  startTeamLines([event], ANNOUNCER_END_DELAY_MS);
  return event;
}

/**
 * RANKED DUOS: the team was PROMOTED (the server's result landed, after the result screen opened). RankUp follows the
 * end line when that is still waiting or talking, as on the solo screen; else it speaks now.
 */
export function announceTeamRankUp(): boolean {
  if (announcerEventChance('rankUp') <= 0) return false;
  if (teamResult) { if (!teamResult.lines.includes('rankUp')) teamResult.lines.push('rankUp'); return true; }
  startTeamLines(['rankUp'], 0);
  return true;
}

/** Speak `lines` one after another, outside the queue, starting after `delayMs`. */
function startTeamLines(lines: AnnouncerEvent[], delayMs: number): void {
  const token = ++teamResultToken;
  const mine = (): boolean => teamResult !== null && teamResult.token === token;
  const next = (): void => {
    if (!mine()) return;
    const ev = teamResult!.lines.shift();
    if (!ev) { teamResult = null; return; }
    const takes = ANNOUNCER_LINES[ev];
    const file = takes[announcerPick(takes.length)];
    if (!file) { next(); return; }
    note('play', ev, { file });
    const ended = (): void => {
      if (!mine()) return;
      note('end', ev);
      teamResult!.handle = null;
      next();
    };
    let pr: Promise<AnnouncerHandle | null>;
    try { pr = playClip(file, ended, announcerEventVolume(ev)); } catch { pr = Promise.resolve(null); }
    pr.then((h) => {
      if (!mine()) { h?.stop(0); return; }
      if (!h) { ended(); return; }
      teamResult!.handle = h;
    }, () => ended());
  };
  teamResult = { token, handle: null, lines, timer: null };
  teamResult.timer = deps.setTimeout(() => { if (!mine()) return; teamResult!.timer = null; next(); }, Math.max(0, delayMs));
}

function leaveRun(): void {
  cancelAnnouncer('left the run');
  active = false;
  gauntletOnly = false;
  versusMode = false;
  runKey = null;
  slice = null;
  mark = null;
  combatStartedAt = null;
}

/** Drive the announcer from a store update. Cheap: a few reads when the run object did not change. */
export function syncAnnouncer(s: AnnouncerStateLike, prev: AnnouncerStateLike | null): void {
  const want = isAnnouncerWanted(s);
  if (!want) {
    if (active) leaveRun();
    return;
  }
  const run = s.run;
  slice = announcedFor(s.announced, run.seed);
  mark = s.markAnnounced;
  if (!active || runKey !== run.seed || gauntletOnly !== isGauntletAnnouncer(s)) {
    enterRun(s, prev);
    return;
  }
  if (gauntletOnly) {
    syncGauntlet(run, prev?.run);
    return;
  }
  // NO PRE-FIGHT ODDS LINE (owner 2026-11-15, R-TEXT-ANNOUNCER-02): nothing spoken before or during a fight may
  // read `combatOdds` or the fight's result. The odds are only weighed at the verdict (the low-odds lines below).
  // RANK UP (group D): the rank screen sits inside the run's gate (the run is over, still on screen), and the server's
  // confirmed result lands on its own store update, after the end line was queued. A promotion speaks after that
  // line (never before it: `endLineAt`), bypassing the cooldown so it follows straight on; it never expires but a
  // Continue off the screen (leaving the run) cancels it.
  if ((run.phase === 'gameover' || run.phase === 'victory') && s.rankResult?.promoted && s.rankResult !== prev?.rankResult
    && !hasFired(slice, 'rankUp')) {
    if (pendingEnd) pendingEnd.rankUp = true; // the end line is still on its way: "Promoted!" follows it
    else enqueue({ event: 'rankUp', shelf: 'never', notBefore: Math.max(deps.now(), endLineAt ?? 0), wave: run.wave, bypassCooldown: true });
  }
  const p = prev?.run;
  if (!p || p === run || p.seed !== run.seed) return;
  const now = deps.now();
  const acts = newActions(s, prev);
  // RANKED DUOS: a team leaving the table, read as teams, on whichever update the lobby on screen shows it.
  if (versusMode && duosTable && p.lobby !== run.lobby) detectDuosTable(slice, p, run, now);

  // ── Phase flips ──
  if (p.phase !== 'combat' && run.phase === 'combat') {
    // FACE OMEN: the shop's lines are stale now; combat's silence window starts.
    expire('shop');
    combatStartedAt = now;
    bigStatSeenThisCombat = false;
    const at = now + ANNOUNCER_FACE_OMEN_DELAY_MS;
    if (run.resolve <= ANNOUNCER_LOW_RESOLVE && !hasFired(slice, 'startCombatUnder10hp')) {
      enqueue({ event: 'startCombatUnder10hp', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    const last2 = tail(run.history, 2);
    if (last2.length === 2 && last2.every((r) => r === 'lose') && !hasFired(slice, 'enteringCombatAfterLoss')) {
      enqueue({ event: 'enteringCombatAfterLoss', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    if (run.wave <= ANNOUNCER_ENTERING_COMBAT_MAX_WAVE && !hasFired(slice, 'enteringCombat')) {
      enqueue({ event: 'enteringCombat', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    hugeStatSeenThisCombat = false;
    combatScan = null;
    combatSilenced = false;
    finalChecked = null;
    // FinalShowdown: the last fight of the game, two players standing (the player one of them).
    if (run.lobby && playerAlive(run) && aliveSeats(run) === 2 && !hasFired(slice, 'finalShowdown')) {
      enqueue({ event: 'finalShowdown', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    // RANKED DUOS: the same line when ONE other team is left (four seats, two teams: the last fight of the game).
    if (versusMode && duosTable && duosFoeTeamsAlive(run) === 1 && !hasFired(slice, 'finalShowdown')) {
      enqueue({ event: 'finalShowdown', shelf: 'combat', notBefore: at, wave: run.wave, duosTable: true });
    }
    // BrokeTurn: the Shop turn that just ended spent every Gold and bought nothing, past the opening rounds.
    // Both tallies must be KNOWN (absent = unknown, never assumed 0).
    if (p.wave > ANNOUNCER_BROKE_AFTER_WAVE && p.embers === 0 && p.cardsBoughtThisTurn === 0 && !hasFired(slice, 'brokeTurn')) {
      enqueue({ event: 'brokeTurn', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    detectFaceOmenBatch3(slice, p, run, at);
    detectOpponentHero(run, at);
    return;
  }
  if (p.phase === 'combat' && run.phase === 'combat' && !p.combatSettled && run.combatSettled) {
    // THE VERDICT landed (the replay finished, or a draw settled): the outcome lines.
    const at = Math.max(now, (combatStartedAt ?? now) + ANNOUNCER_COMBAT_SILENCE_MS);
    const enteredLow = p.resolve <= ANNOUNCER_LOW_RESOLVE;
    if (enteredLow && run.resolve > 0 && !hasFired(slice, 'surviveUnder10hp')) {
      const afterOwnWarning = lastLine?.event === 'startCombatUnder10hp' && lastLine.wave === run.wave;
      enqueue({ event: 'surviveUnder10hp', shelf: 'combat', notBefore: at, wave: run.wave, bypassCooldown: afterOwnWarning });
    }
    const result = run.lastCombat?.result;
    const odds = s.combatOdds && s.combatOdds.wave === run.wave ? s.combatOdds.odds : null;
    if (odds && result === 'lose' && odds.win >= ANNOUNCER_HIGH_ODDS && !hasFired(slice, 'losingLowOddsFight')) {
      enqueue({ event: 'losingLowOddsFight', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    if (odds && result === 'win' && odds.win <= ANNOUNCER_LOW_ODDS && !hasFired(slice, 'winningLowOddsFight')) {
      enqueue({ event: 'winningLowOddsFight', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    const last3 = tail(run.history, 3);
    if (last3.length === 3 && last3.every((r) => r === 'win') && !hasFired(slice, 'threeWinStreak')) {
      enqueue({ event: 'threeWinStreak', shelf: 'combat', notBefore: at, wave: run.wave });
    }
    if (result === 'win') {
      // ComebackWin: this win ends a run of ANNOUNCER_COMEBACK_LOSSES+ losses in a row (a draw breaks the run).
      const before = run.history.slice(0, -1);
      let losses = 0;
      for (let i = before.length - 1; i >= 0 && before[i] === 'lose'; i--) losses++;
      if (losses >= ANNOUNCER_COMEBACK_LOSSES && !hasFired(slice, 'comebackWin')) {
        enqueue({ event: 'comebackWin', shelf: 'combat', notBefore: at, wave: run.wave });
      }
      // FlawlessVictory: no friendly minion died (the sim's raw death count; absent = unknown, never assumed 0).
      if (run.wave >= ANNOUNCER_FLAWLESS_MIN_WAVE && run.lastCombat?.playerDeaths === 0 && !hasFired(slice, 'flawlessVictory')) {
        enqueue({ event: 'flawlessVictory', shelf: 'combat', notBefore: at, wave: run.wave });
      }
      // BigHit: the damage the opposing hero takes, round-capped exactly as the lobby charges it and the fight's
      // damage readout shows it (`roundLossCap`).
      const dealt = Math.min(run.lastCombat?.enemyDamage ?? 0, roundLossCap(run.lobby?.rules, run.wave, seatsAliveOf(run.lobby)));
      if (dealt >= ANNOUNCER_BIG_HIT && !hasFired(slice, 'bigHit')) {
        enqueue({ event: 'bigHit', shelf: 'combat', notBefore: at, wave: run.wave });
      }
    }
    detectVerdict(slice, p, run, result, at);
    detectVerdictBatch3(slice, p, run, result, at);
    return;
  }
  if (p.phase === 'combat' && run.phase === 'recruit') {
    // BACK TO THE SHOP: the fight's lines are stale; the rail shows the round's eliminations now. Every line of
    // this moment shares one `at`, so they are weighed TOGETHER by priority after the return wipe.
    expire('combat');
    combatStartedAt = null;
    const at = now + ANNOUNCER_BACK_TO_SHOP_DELAY_MS;
    const alive = aliveSeats(run);
    if (run.lobby && playerAlive(run)) {
      if (alive <= 2 && !hasFired(slice, 'topTwo')) enqueue({ event: 'topTwo', shelf: 'shop', notBefore: at, wave: run.wave });
      // Exactly four: its lines say "four" ("Only four left"), so a round that drops the table from 5 to 3 skips it.
      else if (alive === 4 && !hasFired(slice, 'topFour')) enqueue({ event: 'topFour', shelf: 'shop', notBefore: at, wave: run.wave });
      // KNOCKOUT: the round the player just fought knocked their foe out. The table settles HERE (resolveCombat), not
      // at the verdict, so the line lands with the rail's elimination instead of announcing it mid-fight.
      if (knockedOutFoe(p, run) && repeatAllowed(slice, 'knockout', run.wave, ANNOUNCER_KNOCKOUT_MAX, ANNOUNCER_KNOCKOUT_GAP_WAVES)) {
        enqueue({ event: 'knockout', shelf: 'shop', notBefore: at, wave: run.wave });
      }
    }
    if ((run.embers ?? 0) >= ANNOUNCER_RICH_GOLD && !hasFired(slice, 'richTurn')) {
      enqueue({ event: 'richTurn', shelf: 'shop', notBefore: at, wave: run.wave });
    }
    if (run.wave === ANNOUNCER_ROUND_SEVEN && !hasFired(slice, 'round7')) { // the chance table rolls (10%)
      enqueue({ event: 'round7', shelf: 'shop', notBefore: at, wave: run.wave });
    }
    detectReturn(slice, p, run, at);
    detectReturnBatch3(slice, p, run, at);
    // A forge that opens WITH the return (the turn-6 / turn-9 forges, a hero's turn-5 / turn-8 one, a booked
    // Clock forge) arrives in this same update: it outranks BackToShop, which is then dropped as outranked
    // (and stays unfired, so a later return may still hear it).
    detectForge(slice, p, run, at);
    if (run.wave >= ANNOUNCER_BACK_TO_SHOP_MIN_WAVE && repeatAllowed(slice, 'backToShop', run.wave, ANNOUNCER_BACK_TO_SHOP_MAX)) {
      enqueue({ event: 'backToShop', shelf: 'shop', notBefore: at, wave: run.wave });
    }
    return;
  }
  if (p.phase !== run.phase && (run.phase === 'gameover' || run.phase === 'victory')) {
    // THE END: the lines that never expire. Exactly 2nd has its own line (SecondPlace) in place of GameLoss.
    expire('combat');
    expire('shop');
    combatStartedAt = null;
    const placement = finalPlacement(run);
    const event = placeEvent(placement, run.lobby?.seats.length ?? 8);
    const said = slice;
    if (!END_EVENTS.some((e) => hasFired(said, e))) {
      // THE JOURNEY (postGame.tsx): the game ended behind the gate's doors; the line waits for the wave to bring the results in.
      if (isPostGameHeld()) { pendingEnd = { event, wave: run.wave, seed: run.seed }; endLineAt = null; return; }
      enqueue({ event, shelf: 'never', notBefore: now + ANNOUNCER_END_DELAY_MS, wave: run.wave });
    }
    endLineAt = now + ANNOUNCER_END_DELAY_MS;
    return;
  }

  // ── Within a shop turn ──
  if (run.phase === 'recruit') {
    if (equipmentCount(run) > equipmentCount(p) && !hasFired(slice, 'equipment')) {
      enqueue({ event: 'equipment', shelf: 'shop', notBefore: now + ANNOUNCER_EQUIPMENT_DELAY_MS, wave: run.wave });
    }
    if (countGolden(run) > countGolden(p) && repeatAllowed(slice, 'triple', run.wave, ANNOUNCER_TRIPLE_MAX)) {
      enqueue({ event: 'triple', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    if (p.tier < 6 && run.tier >= 6 && !hasFired(slice, 'tierSix')) {
      enqueue({ event: 'tierSix', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    detectForge(slice, p, run, now);
    if (!hasBigStat(p.board) && hasBigStat(run.board) && !hasFired(slice, 'minionHits100Stats')) {
      enqueue({ event: 'minionHits100Stats', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    if (p.board !== run.board && boardGolden(p) < ANNOUNCER_GOLDEN_ARMY && boardGolden(run) >= ANNOUNCER_GOLDEN_ARMY && !hasFired(slice, 'goldenArmy')) {
      enqueue({ event: 'goldenArmy', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    if (!hasFired(slice, 'bigSpender') && !isBigSpender(p) && isBigSpender(run)) {
      enqueue({ event: 'bigSpender', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    if (!hasFired(slice, 'shopBigBuff') && p.shop !== run.shop && !shopHasBigAttack(p) && shopHasBigAttack(run)) {
      enqueue({ event: 'shopBigBuff', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    if (!hasFired(slice, 'pair') && (p.board !== run.board || p.hand !== run.hand) && !hasPair(p) && hasPair(run)) {
      enqueue({ event: 'pair', shelf: 'shop', notBefore: now, wave: run.wave });
    }
    detectBuy(slice, p, run, now);
    // CastAle: a spell was cast and an Ale left the hand (an Ale cast from hand, not one a minion or rune casts).
    if ((run.spellsCast ?? 0) > (p.spellsCast ?? 0) && aleCount(run) < aleCount(p)) trySpecialty(slice, 'castAle', run.wave, now);
    detectShopTurn(slice, p, run, now);
    detectShopBatch3(slice, p, run, now, acts, s.replayActions);
  }
}

/** THE GAUNTLET'S ROUND CALL (owner 2026-09-30: *"have the announcer say "Round 1" when round 1 starts, "Round 2"
 *  when round 2 starts, and so on"*): "Round N" once per Shop turn N, round N's own take only. Once per round per
 *  run: the round is recorded in the persisted slice (`fired`), so a Save & Continue or a re-render never repeats
 *  it. Bypasses the cooldown (it is the Gauntlet's only line, nothing else can crowd it); a Shop line, so a Shop
 *  turn ended before it spoke drops it. The channel's volume / mute and the tuner's Vol / Offset / Chance apply. */
function enqueueGauntletRound(run: AnnouncerRunLike, at: number): void {
  if (!slice || run.phase !== 'recruit' || firedWaves(slice, 'gauntletRound').includes(run.wave)) return;
  const takes = gauntletRoundTakes(run.wave);
  if (!takes.length) return;
  enqueue({ event: 'gauntletRound', shelf: 'shop', notBefore: at, wave: run.wave, takes, bypassCooldown: true });
}

/** A Gauntlet's store update: only the phase flips matter (the round call on each return to the Shop). */
function syncGauntlet(run: AnnouncerRunLike, p: AnnouncerRunLike | undefined): void {
  if (!p || p === run || p.seed !== run.seed || p.phase === run.phase) return;
  if (run.phase === 'combat') {
    expire('shop');
    combatStartedAt = deps.now();
    return;
  }
  combatStartedAt = null;
  if (run.phase === 'recruit') {
    expire('combat');
    // Rounds 2 to 10: the Shop reopens after the fight, on the return lines' beat (1000 ms after the wipe).
    enqueueGauntletRound(run, deps.now() + ANNOUNCER_BACK_TO_SHOP_DELAY_MS);
    return;
  }
  // The stage is over (cleared or defeated): nothing left to call.
  expire('shop');
  expire('combat');
}

/** The fight's verdict: the catalog's result and streak lines. `at` is the verdict lines' shared time. */
function detectVerdict(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, result: string | undefined, at: number): void {
  const w = run.wave;
  // Stalemate: the first draw of the game.
  if (result === 'draw' && !hasFired(s, 'stalemate')) enqueue({ event: 'stalemate', shelf: 'combat', notBefore: at, wave: w });
  // OneResolve: the fight leaves the player on exactly 1 Resolve.
  if (run.resolve === 1 && p.resolve !== 1 && !hasFired(s, 'oneResolve')) enqueue({ event: 'oneResolve', shelf: 'combat', notBefore: at, wave: w });
  // ArmorGone: Armor hits 0 for the first time.
  if ((p.armor ?? 0) > 0 && (run.armor ?? 0) === 0 && !hasFired(s, 'armorGone')) enqueue({ event: 'armorGone', shelf: 'combat', notBefore: at, wave: w });
  // BlowoutLoss: a loss that cost the round's full damage cap (Armor + Resolve taken; rounds past the cap never qualify).
  const cap = roundLossCap(run.lobby?.rules, w, seatsAliveOf(p.lobby ?? run.lobby)); // seats alive going INTO the fight (R-LOSS-CAP-LIFT-01)
  const taken = (p.resolve + (p.armor ?? 0)) - (run.resolve + (run.armor ?? 0));
  if (result === 'lose' && Number.isFinite(cap) && taken >= cap && !hasFired(s, 'blowoutLoss')) {
    enqueue({ event: 'blowoutLoss', shelf: 'combat', notBefore: at, wave: w });
  }
  const streak = trailingRun(run.history);
  if (streak.result === 'win' && streak.length === ANNOUNCER_FIVE_STREAK && !hasFired(s, 'fiveWinStreak')) {
    enqueue({ event: 'fiveWinStreak', shelf: 'combat', notBefore: at, wave: w });
  }
  if (result === 'lose' && streak.length === ANNOUNCER_LOSING_STREAK && !hasFired(s, 'losingStreak')) {
    enqueue({ event: 'losingStreak', shelf: 'combat', notBefore: at, wave: w });
  }
  // StreakBroken: this loss ends a win streak of ANNOUNCER_STREAK_BROKEN+.
  if (result === 'lose' && trailingRun(run.history.slice(0, -1)).result === 'win'
    && trailingRun(run.history.slice(0, -1)).length >= ANNOUNCER_STREAK_BROKEN && !hasFired(s, 'streakBroken')) {
    enqueue({ event: 'streakBroken', shelf: 'combat', notBefore: at, wave: w });
  }
}

/** Back in the Shop: the catalog's lobby and round lines. `at` is the return lines' shared time. */
function detectReturn(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number): void {
  const w = run.wave;
  if (run.lobby && playerAlive(run)) {
    const outNow = knockedOutCount(run);
    // FirstOut: the lobby's first knockout (someone else: the player is still standing).
    if (knockedOutCount(p) === 0 && outNow > 0 && !hasFired(s, 'firstOut')) enqueue({ event: 'firstOut', shelf: 'shop', notBefore: at, wave: w });
    // PlayersRemain: someone else went out and 5 or 3 are left. Only THAT count's takes may play.
    if (outNow > knockedOutCount(p) && ANNOUNCER_PLAYERS_REMAIN.includes(aliveSeats(run))
      && repeatAllowed(s, 'playersRemain', w, ANNOUNCER_PLAYERS_REMAIN.length, 1)) {
      enqueue({ event: 'playersRemain', shelf: 'shop', notBefore: at, wave: w, takes: keyedTakes(PLAYERS_REMAIN_TAKES, String(aliveSeats(run))) });
    }
    // LobbyLast / LeaderboardTop: the lowest / highest Resolve at the table, past the opening rounds.
    if (w > ANNOUNCER_STANDINGS_AFTER_WAVE) {
      const where = standing(run);
      if (where === 'last' && !hasFired(s, 'lobbyLast')) enqueue({ event: 'lobbyLast', shelf: 'shop', notBefore: at, wave: w });
      if (where === 'top' && !hasFired(s, 'leaderboardTop')) enqueue({ event: 'leaderboardTop', shelf: 'shop', notBefore: at, wave: w });
    }
  }
  if (w > ANNOUNCER_LATE_GAME_ROUND && !hasFired(s, 'lateGame')) enqueue({ event: 'lateGame', shelf: 'shop', notBefore: at, wave: w });
  if (ANNOUNCER_ROUND_MILESTONES.includes(w) && repeatAllowed(s, 'roundMilestone', w, ANNOUNCER_ROUND_MILESTONES.length, 1)) {
    enqueue({ event: 'roundMilestone', shelf: 'shop', notBefore: at, wave: w });
  }
  detectArmorUp(s, p, run, at);
  detectTribeSurge(s, run, at);
}

function detectArmorUp(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number): void {
  if ((p.armor ?? 0) < ANNOUNCER_ARMOR_UP && (run.armor ?? 0) >= ANNOUNCER_ARMOR_UP && !hasFired(s, 'armorUp')) {
    enqueue({ event: 'armorUp', shelf: 'shop', notBefore: at, wave: run.wave });
  }
}

/** BlartChronos (the owner's own moment, 2026-09-25: "When bob blart and chronos are both on the player's warband for
 *  the first time"): Bob Blart (`dm_gourmand`) and Chronos on the board together. */
export const ANNOUNCER_BLART_CHRONOS: readonly string[] = ['dm_gourmand', 'chronos'];
const hasAll = (r: AnnouncerRunLike, ids: readonly string[]): boolean => ids.every((id) => r.board.some((c) => forkBaseId(c.cardId ?? '') === id)); // a Season 1 fork counts as its base

/** Within a Shop turn: the catalog's economy, tier and board lines. */
function detectShopTurn(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, now: number): void {
  const w = run.wave;
  const q = (event: AnnouncerEvent): void => enqueue({ event, shelf: 'shop', notBefore: now, wave: w });
  if (p.board !== run.board && !hasAll(p, ANNOUNCER_BLART_CHRONOS) && hasAll(run, ANNOUNCER_BLART_CHRONOS) && !hasFired(s, 'blartChronos')) q('blartChronos');
  // TierUp: an upgrade to tier 2-5 (TierSix has its own line). FastTier: tier 4 by round 5 / tier 6 by round 9.
  if (run.tier > p.tier) {
    if (run.tier >= 2 && run.tier <= 5 && repeatAllowed(s, 'tierUp', w, 4, 0)) q('tierUp');
    if (ANNOUNCER_FAST_TIERS.some((f) => p.tier < f.tier && run.tier >= f.tier && w <= f.byWave) && repeatAllowed(s, 'fastTier', w, ANNOUNCER_FAST_TIERS.length, 0)) q('fastTier');
  }
  const soldBefore = p.soldThisTurn?.length ?? 0;
  const soldNow = run.soldThisTurn?.length ?? 0;
  if (soldBefore < ANNOUNCER_SELL_SPREE && soldNow >= ANNOUNCER_SELL_SPREE && !hasFired(s, 'sellSpree')) q('sellSpree');
  // SellGilded: a sale on the update a gilded minion left the board / hand.
  if (soldNow > soldBefore && countGolden(run) < countGolden(p) && !hasFired(s, 'sellGilded')) q('sellGilded');
  if ((p.spellsThisTurn ?? 0) < ANNOUNCER_SPELL_CHAIN && (run.spellsThisTurn ?? 0) >= ANNOUNCER_SPELL_CHAIN && !hasFired(s, 'spellChain')) q('spellChain');
  if ((p.playedThisTurn?.length ?? 0) < ANNOUNCER_BIG_TURN && (run.playedThisTurn?.length ?? 0) >= ANNOUNCER_BIG_TURN && !hasFired(s, 'bigTurn')) q('bigTurn');
  if (p.board !== run.board) {
    if (!allGolden(p) && allGolden(run) && !hasFired(s, 'allGolden')) q('allGolden');
    if (!fullBoard(p) && fullBoard(run) && !hasFired(s, 'fullBoard')) q('fullBoard');
    if (!hasHugeStat(p.board) && hasHugeStat(run.board) && !hasFired(s, 'minionHits250')) q('minionHits250');
    const before = boardTotal(p), after = boardTotal(run);
    if (ANNOUNCER_BOARD_TOTALS.some((t) => before < t && after >= t) && repeatAllowed(s, 'boardTotal', w, ANNOUNCER_BOARD_TOTALS.length, 0)) q('boardTotal');
    if (!isTribeFullBoard(p) && isTribeFullBoard(run) && !hasFired(s, 'tribeFullBoard')) q('tribeFullBoard');
    if (!isMixedBoard(p) && isMixedBoard(run) && !hasFired(s, 'mixedBoard')) q('mixedBoard');
    detectTribeTakeover(p, run, now);
  }
  detectArmorUp(s, p, run, now);
}

// ── The moment catalog's third batch's detectors (owner 2026-09-25, group C) ─────────────────────────────────
// Every read here is a cheap diff of fields the update already carries (or of the actions it appended); the only
// walk of the whole action log is HeroPowerBig's count, and only on an update that used the hero power.

/** The actions this store update appended to the run's log (none when the log was replaced: a new run, a load). */
function newActions(s: AnnouncerStateLike, prev: AnnouncerStateLike | null): readonly AnnouncerActionLike[] {
  const now = s.replayActions;
  const before = prev?.replayActions;
  if (!now || !before || now === before || now.length <= before.length) return [];
  return now.slice(before.length);
}
/** The default foe read: the lobby's own pairing for this round (a ghost when the player holds the bye). */
function lobbyFoe(run: AnnouncerRunLike): AnnouncerFoe | null {
  if (!run.lobby) return null;
  try {
    const o = playerOpponent(run.lobby as unknown as RunLobby);
    if (!o) return null;
    return { seatId: o.seat.id, ghost: !!o.ghost, tier: o.board.tier, topTribe: boardIntel(o.board, run.lobby.round ?? run.wave).topTribe };
  } catch {
    return null; // a partial (hand-built) lobby
  }
}
/** The player's board's main tribe, by the same count the scout card uses for a foe's (`boardIntel`). */
function playerTopTribe(run: AnnouncerRunLike): string | undefined {
  const minions = run.board.filter((c) => !!c.cardId).map((c) => ({ cardId: c.cardId! }));
  return boardIntel({ minions } as unknown as PreparedBoard, run.wave).topTribe;
}
/** A seat's win streak going into this round: its newest FOUGHT results, counted while they are wins. */
function winStreakOf(run: AnnouncerRunLike, seatId: string): number {
  const encounters = run.lobby?.encounters ?? [];
  const round = run.lobby?.round ?? Infinity;
  let n = 0;
  for (let i = encounters.length - 1; i >= 0; i--) {
    const e = encounters[i]!;
    if (e.round >= round || e.fought === false || e.bye || (e.a !== seatId && e.b !== seatId)) continue;
    const won = e.a === seatId ? e.outcome === 'win' : e.outcome === 'lose';
    if (!won) break;
    n++;
  }
  return n;
}
/** Rematch: the seat(s) that dealt the player's single biggest hit so far (none before the player is first hit). */
function hardestHitters(run: AnnouncerRunLike): readonly string[] {
  let best = 0;
  let who: string[] = [];
  for (const e of run.lobby?.encounters ?? []) {
    if (e.bye || (e.a !== 's0' && e.b !== 's0')) continue;
    const taken = e.a === 's0' ? e.damageToA : e.damageToB;
    const foe = e.a === 's0' ? e.b : e.a;
    if (taken > best) { best = taken; who = [foe]; } else if (taken === best && taken > 0 && !who.includes(foe)) who.push(foe);
  }
  return who;
}
const golemCount = (units: readonly { cardId?: string | undefined }[]): number =>
  units.filter((u) => u.cardId === ANNOUNCER_BATCH_3_CARDS.golem).length;
/** Flo Rida's buff on the board and hand, summed (addBuff labels each gain with the buffing card's name). */
const FLO_RIDA_SOURCE = CARD_INDEX[ANNOUNCER_BATCH_3_CARDS.floRida]?.name ?? 'Vicious';
function floRidaBuffs(r: AnnouncerRunLike): number {
  let n = 0;
  for (const c of [...r.board, ...r.hand]) for (const b of c.buffs ?? []) if (b.source === FLO_RIDA_SOURCE) n += b.attack + b.health;
  return n;
}
/** Goldilox in hand grown PAST +20/+20 over its printed stats (gilded prints double). */
function goldiloxGrown(r: AnnouncerRunLike): boolean {
  const def = CARD_INDEX[ANNOUNCER_BATCH_3_CARDS.goldilox];
  if (!def) return false;
  return r.hand.some((c) => {
    if (c.cardId !== def.id || c.attack === undefined || c.health === undefined) return false;
    const k = c.golden ? 2 : 1;
    return c.attack - def.attack * k > ANNOUNCER_GOLDILOX_GROWTH && c.health - def.health * k > ANNOUNCER_GOLDILOX_GROWTH;
  });
}
/** RunePayout: a COUNTER rune (it has a live `x/N` tally, `runeTally`) reached its ANNOUNCER_RUNE_PAYOUTS-th payout. */
function runeHitThirdPayout(p: AnnouncerRunLike, run: AnnouncerRunLike): boolean {
  if (!run.runeProcs || run.runeProcs === p.runeProcs) return false;
  for (const [id, n] of Object.entries(run.runeProcs)) {
    if (n < ANNOUNCER_RUNE_PAYOUTS || (p.runeProcs?.[id] ?? 0) >= ANNOUNCER_RUNE_PAYOUTS) continue;
    try {
      if (runeTally(run as unknown as RunState, id) !== null) return true;
    } catch { /* a partial (test) run */ }
  }
  return false;
}
function questCompleted(p: AnnouncerRunLike, run: AnnouncerRunLike): boolean {
  return (run.activeQuests ?? []).some((q) => {
    const before = p.activeQuests?.find((x) => x.questId === q.questId);
    return (q.completed && !before?.completed) || (q.completionCount ?? 0) > (before?.completionCount ?? 0);
  });
}
/** A Discover opened (or the next queued one did): 10% (the chance table), a tier 6 minion Discover always. */
function detectDiscover(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number): void {
  const d = run.discover;
  if (!d?.length || (p.discover && p.discover.join() === d.join()) || hasFired(s, 'discoverOpen')) return;
  discoversSeen++;
  const tierSix = d.every((id) => { const def = CARD_INDEX[id]; return !!def && !def.spell && !def.ruby && def.tier === ANNOUNCER_DISCOVER_ALWAYS_TIER; });
  enqueue({ event: 'discoverOpen', shelf: 'shop', notBefore: at, wave: run.wave, rollIndex: discoversSeen, certain: tierSix });
}
/** The lines a state change can carry in ANY phase (a payout at settle, a Start-of-Turn quest, …). */
function detectAnyPhaseBatch3(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number, shelf: AnnouncerShelf): void {
  const q = (event: AnnouncerEvent): void => enqueue({ event, shelf, notBefore: at, wave: run.wave });
  if (!hasFired(s, 'runePayout') && runeHitThirdPayout(p, run)) q('runePayout');
  if (!hasFired(s, 'questComplete') && questCompleted(p, run)) q('questComplete');
  if (!hasFired(s, 'goldilox') && !goldiloxGrown(p) && goldiloxGrown(run)) q('goldilox');
}

/** Face Omen: the fight's pairing lines (Ghost, Outgunned, Mirror, Rematch) and FastTurn for the turn just ended. */
function detectFaceOmenBatch3(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number): void {
  const q = (event: AnnouncerEvent): void => enqueue({ event, shelf: 'combat', notBefore: at, wave: run.wave });
  golemsSeenThisCombat = false;
  // FastTurn: the Shop clock still had 40+ s when End Turn landed, after 3+ buys (an unknown clock never counts).
  if ((p.cardsBoughtThisTurn ?? 0) >= ANNOUNCER_FAST_TURN_BUYS && clock.wave === p.wave && clock.seconds >= ANNOUNCER_FAST_TURN_SECONDS
    && !hasFired(s, 'fastTurn')) q('fastTurn');
  combatFoe = null;
  const foe = run.lobby ? deps.foe(run) : null;
  if (!foe) return;
  combatFoe = { wave: run.wave, seatId: foe.seatId, streak: foe.ghost ? 0 : winStreakOf(run, foe.seatId) };
  if (foe.ghost && !hasFired(s, 'ghostFight')) q('ghostFight');
  if (foe.tier - run.tier >= ANNOUNCER_OUTGUNNED_TIERS && !hasFired(s, 'outgunned')) q('outgunned');
  if (foe.topTribe === ANNOUNCER_TAKE_TRIBE && !hasFired(s, 'mirrorMatch') && playerTopTribe(run) === ANNOUNCER_TAKE_TRIBE) q('mirrorMatch');
  if (!hasFired(s, 'rematch') && hardestHitters(run).includes(foe.seatId)) q('rematch');
}

/** The verdict: StreakStopper, and the any-phase lines a settle can carry. */
function detectVerdictBatch3(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, result: string | undefined, at: number): void {
  if (result === 'win' && combatFoe?.wave === run.wave && combatFoe.streak >= ANNOUNCER_STREAK_STOPPER && !hasFired(s, 'streakStopper')) {
    enqueue({ event: 'streakStopper', shelf: 'combat', notBefore: at, wave: run.wave });
  }
  detectAnyPhaseBatch3(s, p, run, at, 'combat');
}

/** Back in the Shop: a quest offer or a Discover that opens with the turn, and the any-phase lines. */
function detectReturnBatch3(s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, at: number): void {
  combatFoe = null;
  if (!p.questOffer?.length && run.questOffer?.length && !hasFired(s, 'questOffered')) {
    enqueue({ event: 'questOffered', shelf: 'shop', notBefore: at, wave: run.wave });
  }
  detectDiscover(s, p, run, at);
  detectAnyPhaseBatch3(s, p, run, at, 'shop');
}

/** Within a Shop turn: the third batch's economy, rune, card and special lines. */
function detectShopBatch3(
  s: AnnouncedSlice, p: AnnouncerRunLike, run: AnnouncerRunLike, now: number,
  acts: readonly AnnouncerActionLike[], log: readonly AnnouncerActionLike[] | undefined,
): void {
  const w = run.wave;
  const q = (event: AnnouncerEvent, delay = 0): void => enqueue({ event, shelf: 'shop', notBefore: now + delay, wave: w });
  const once = (event: AnnouncerEvent): boolean => !hasFired(s, event);
  const did = (type: string): boolean => acts.some((a) => a.type === type);
  // Idle: any player action restarts the count (the clock's own window expiry is not the player acting).
  if (clock.wave === w && (!acts.length || acts.some((a) => a.type !== 'sellWindowExpired'))) clock.idleFrom = clock.seconds;
  // FirstFreeze: the player froze the Shop (the flag flipping on; an unfreeze is the same action).
  if (!p.frozen && run.frozen && once('firstFreeze')) q('firstFreeze');
  // RefreshStreak: the 5th Refresh this turn.
  if (refreshes.wave !== w) refreshes = { wave: w, n: 0 };
  const rolls = acts.filter((a) => a.type === 'roll').length;
  if (rolls) {
    refreshes.n += rolls;
    if (refreshes.n >= ANNOUNCER_REFRESH_STREAK && once('refreshStreak')) q('refreshStreak');
  }
  // GoldRush: Gold GAINED this turn (the Gold change plus the Gold spent on the same update), less a sale's base
  // value (selling is not an effect). Both known tallies only.
  if (goldGained.wave !== w) goldGained = { wave: w, n: 0 };
  if (p.embers !== undefined && run.embers !== undefined) {
    const sold = Math.max(0, (run.soldThisTurn?.length ?? 0) - (p.soldThisTurn?.length ?? 0));
    const gained = (run.embers - p.embers) + ((run.goldSpentThisTurn ?? 0) - (p.goldSpentThisTurn ?? 0)) - sold * CONFIG.sellValue;
    if (gained > 0) goldGained.n += gained;
    if (goldGained.n >= ANNOUNCER_GOLD_RUSH && once('goldRush')) q('goldRush');
  }
  detectDiscover(s, p, run, now);
  // DiscoDanChain: the Setlist's last locked Discover resolved on turn 1 (nothing left open or queued).
  if (w === 1 && p.discover?.length && p.discoverLockTier !== undefined && !run.discover?.length && !run.discoverQueue?.length
    && once('discoDanChain')) q('discoDanChain');
  if (!p.questOffer?.length && run.questOffer?.length && once('questOffered')) q('questOffered');
  // The Runeforge: the pick, the skip, the re-roll; three sockets full; the seasonal rune.
  if (did('buyRune') && once('runePick')) q('runePick');
  if (did('skipRuneforge') && once('runeSkip')) q('runeSkip');
  if (did('rerollRuneforge') && once('runeReroll')) q('runeReroll');
  const runesBefore = p.ownedRunes?.length ?? 0;
  const runesNow = run.ownedRunes?.length ?? 0;
  if (runesBefore < ANNOUNCER_RUNE_SOCKETS && runesNow >= ANNOUNCER_RUNE_SOCKETS && once('runeSlotsFull')) q('runeSlotsFull');
  if (runesNow > runesBefore && run.ownedRunes?.includes(ANNOUNCER_BATCH_3_RUNES.happyBirthday)
    && !p.ownedRunes?.includes(ANNOUNCER_BATCH_3_RUNES.happyBirthday) && once('seasonalRune')) q('seasonalRune');
  // EquipmentUsed: the first activation (the per-turn count rising). Lets the Equipment SFX land first.
  if ((run.equipmentActivationsThisTurn ?? 0) > (p.equipmentActivationsThisTurn ?? 0) && once('equipmentUsed')) {
    q('equipmentUsed', ANNOUNCER_EQUIPMENT_DELAY_MS);
  }
  // HeroPowerBig: the 10th hero power this game (the whole log's count, read only when one was just used).
  if (did('heroPower') && once('heroPowerBig') && (log ?? []).filter((a) => a.type === 'heroPower').length >= ANNOUNCER_HERO_POWER_BIG) {
    q('heroPowerBig');
  }
  // BigBuffMoment: one buff event of +20/+20 or more on one minion.
  if ((run.recruitFxSeq ?? 0) > (p.recruitFxSeq ?? 0) && once('bigBuffMoment')
    && (run.recruitBuffFx ?? []).some((b) => b.attack >= ANNOUNCER_BIG_BUFF && b.health >= ANNOUNCER_BIG_BUFF)) q('bigBuffMoment');
  // The special Rubies' riders (a per-action payload): Dark Ruby's devour (only stamped when it ate a Shop minion),
  // and a Ripple that landed 4+ times (each 'ripple' stamp is one cast that lands twice) under Rune of Resonance.
  if ((run.rubyRiderFxSeq ?? 0) > (p.rubyRiderFxSeq ?? 0)) {
    const riders = run.rubyRiderFx ?? [];
    if (riders.some((r) => r.rider === 'devour') && once('darkRuby')) q('darkRuby');
    if (riders.filter((r) => r.rider === 'ripple').length * 2 >= ANNOUNCER_RIPPLE_LANDINGS
      && run.ownedRunes?.includes(ANNOUNCER_BATCH_3_RUNES.resonance) && once('rippleResonance')) q('rippleResonance');
  }
  // StarformCollapse: a collapse whose Starform (a Shop offer) stood over 30 Attack.
  if ((run.starformFxSeq ?? 0) > (p.starformFxSeq ?? 0) && once('starformCollapse')) {
    const big = (run.starformFx ?? []).some((f) => {
      if (f.kind !== 'collapse') return false;
      const offer = p.shop?.find((o) => o.uid === f.fromUid);
      return !!offer && offerAttack(p, offer) > ANNOUNCER_STARFORM_ATTACK;
    });
    if (big) q('starformCollapse');
  }
  if (once('floRida') && floRidaBuffs(run) > floRidaBuffs(p)) q('floRida');
  if (once('gemheartGolem') && golemCount(p.board) < ANNOUNCER_GOLEM_ARMY && golemCount(run.board) >= ANNOUNCER_GOLEM_ARMY) q('gemheartGolem');
  // The cards that left the hand on a play: ChooseOnePlay / BothEffects, YazzusDouble, GreatPot.
  if (acts.some((a) => a.type === 'play' || a.type === 'chooseOne' || a.type === 'battlecryTarget')) {
    for (const card of p.hand) {
      if (!card.uid || !card.cardId || run.hand.some((c) => c.uid === card.uid)) continue;
      const def = CARD_INDEX[card.cardId];
      if (!def) continue;
      const play = acts.find((a) => a.uid === card.uid);
      if (def.chooseOne?.length) {
        if (once('chooseOnePlay')) q('chooseOnePlay');
        // Both branches resolved: the Choose One never asked (no prompt was open for it) because both were active.
        const asked = !!p.chooseOne;
        if (!asked && once('bothEffects') && chooseBothActive(chooseBothStateOf(p as unknown as RunState), card, def)) q('bothEffects');
      }
      if ((def.spell || def.ruby || def.giftMulticast) && def.target && !def.singleCast && play?.targetUid
        && p.board.some((c) => c.cardId === ANNOUNCER_BATCH_3_CARDS.yazzus) && once('yazzusDouble')) q('yazzusDouble');
      if ((def.id === ANNOUNCER_BATCH_3_CARDS.greatPot || def.id === ANNOUNCER_BATCH_3_CARDS.picnic) && p.board.length >= ANNOUNCER_BOARD_SLOTS
        && once('greatPot')) q('greatPot');
    }
  }
  detectAnyPhaseBatch3(s, p, run, now, 'shop');
}
// ── end of the third batch's detectors ──
// ── The moment catalog's group D's detectors (owner 2026-09-25): keyed takes ─────────────────────────────────
/** TribeTakeover: minions of each tribe on the board (a dual-tribe minion counts for both, an All-tribe minion for
 *  every tribe). */
export function boardTribeCounts(r: AnnouncerRunLike): Map<Tribe, number> {
  const counts = new Map<Tribe, number>();
  let all = 0;
  for (const c of r.board) {
    for (const t of tribesOf(c.cardId)) {
      if (t === 'all') all++;
      else counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  if (all) for (const t of TRIBES) if (t !== 'neutral') counts.set(t, (counts.get(t) ?? 0) + all);
  return counts;
}
/** TribeTakeover: a tribe reaches ANNOUNCER_TRIBE_TAKEOVER on the board (it was under it before this update) and has a
 *  take not heard yet. Once per tribe (the keyed no-repeat bag), so a second tribe's takeover may speak later. */
function detectTribeTakeover(p: AnnouncerRunLike, run: AnnouncerRunLike, now: number): void {
  const before = boardTribeCounts(p);
  for (const [tribe, n] of boardTribeCounts(run)) {
    if (n < ANNOUNCER_TRIBE_TAKEOVER || (before.get(tribe) ?? 0) >= ANNOUNCER_TRIBE_TAKEOVER) continue;
    const takes = keyedTakes(TRIBE_TAKEOVER_TAKES, tribe);
    if (!takes.length || (slice && unheardTakes(slice, 'tribeTakeover', takes).length === 0)) continue;
    enqueue({ event: 'tribeTakeover', shelf: 'shop', notBefore: now, wave: run.wave, takes });
    return;
  }
}
/** OpponentHero: the hero of the seat the player is about to fight, from the round's pairing (the same pairing the
 *  NOW FACING wipe reads, without preparing the foe's board). Null for the bye (a ghost fight), outside a lobby, or
 *  on a lobby the pairing cannot read. */
export function foeHeroId(r: AnnouncerRunLike): string | null {
  if (!r.lobby) return null;
  try {
    const { pairs } = pairRunLobby(r.lobby as unknown as RunLobby);
    const pair = pairs.find(([a, b]) => a.id === 's0' || b.id === 's0');
    if (!pair) return null;
    return (pair[0].id === 's0' ? pair[1] : pair[0]).heroId ?? null;
  } catch {
    return null;
  }
}
/** OpponentHero at the Face Omen: once per foe hero with a take (the keyed no-repeat bag). */
function detectOpponentHero(run: AnnouncerRunLike, at: number): void {
  // No generic take and no standing foe with a take of its own: skip the pairing entirely (the common case).
  if (!OPPONENT_HERO_TAKES.generic.length
    && !run.lobby?.seats.some((x) => x.id !== 's0' && x.alive && !!x.heroId && !!OPPONENT_HERO_TAKES.byKey[x.heroId]?.length)) return;
  const takes = keyedTakes(OPPONENT_HERO_TAKES, foeHeroId(run));
  if (takes.length) enqueue({ event: 'opponentHero', shelf: 'combat', notBefore: at, wave: run.wave, takes });
}
/** TribeSurge: a Practice game played with picked tribes (the Practice "Tribes" row, 2026-09-27), on the return
 *  to the ANNOUNCER_TRIBE_SURGE_WAVE Shop. Several picked: the first (in set order) that has a take of its own
 *  speaks; Normal (none picked) stays silent. */
function detectTribeSurge(s: AnnouncedSlice, run: AnnouncerRunLike, at: number): void {
  const picked = (run.practiceConfig?.tribes ?? []) as readonly Tribe[];
  if (run.wave !== ANNOUNCER_TRIBE_SURGE_WAVE || picked.length === 0 || hasFired(s, 'tribeSurge')) return;
  const takes = keyedTakes(TRIBE_SURGE_TAKES, picked.find((t) => TRIBE_SURGE_TAKES.byKey[t]?.length) ?? picked[0]);
  if (takes.length) enqueue({ event: 'tribeSurge', shelf: 'shop', notBefore: at, wave: run.wave, takes });
}

/** The combat replay's PLAYER units at the current beat (Recruit hands them in per frame): MinionHits100Stats and
 *  MinionHits250 during a fight. Ghost / enemy boards are never passed. Each once per fight, only while the fight is on. */
export function observeCombatBoard(units: readonly { attack: number; health: number; cardId?: string | undefined }[], wave: number): void {
  if (!active || !slice || combatStartedAt === null) return;
  const at = Math.max(deps.now(), combatStartedAt + ANNOUNCER_COMBAT_SILENCE_MS);
  // GemheartGolem (the third batch): 3+ Golems on the player's side mid-fight (Gemheart Carver's Echo summons them).
  if (!golemsSeenThisCombat && !hasFired(slice, 'gemheartGolem') && golemCount(units) >= ANNOUNCER_GOLEM_ARMY) {
    golemsSeenThisCombat = true;
    enqueue({ event: 'gemheartGolem', shelf: 'combat', notBefore: at, wave });
  }
  if (!bigStatSeenThisCombat && !hasFired(slice, 'minionHits100Stats') && hasBigStat(units)) {
    bigStatSeenThisCombat = true;
    enqueue({ event: 'minionHits100Stats', shelf: 'combat', notBefore: at, wave });
  }
  if (!hugeStatSeenThisCombat && !hasFired(slice, 'minionHits250') && hasHugeStat(units)) {
    hugeStatSeenThisCombat = true;
    enqueue({ event: 'minionHits250', shelf: 'combat', notBefore: at, wave });
  }
}

/** What the combat replay hands in as it advances (Recruit, on every beat): the fight's identity, its opening
 *  boards, the replay's event order and cursor (`processedEnd`: everything before it is on screen), the live frame
 *  and, for WardBreak, the frame at any event index. */
export interface CombatReplayView {
  combat: object | null | undefined;
  initial: { player: readonly MinionSnapshot[]; enemy: readonly MinionSnapshot[] } | null | undefined;
  events: readonly CombatEvent[];
  end: number;
  done: boolean;
  result: string | null | undefined;
  frame: { player: readonly UnitStats[]; enemy: readonly UnitStats[] };
  frameAt?: FrameAt;
}

/** THE IN-FIGHT MOMENTS (the moment catalog's second batch, owner 2026-09-25: "At the moment"): each line queues
 *  when the replay SHOWS its moment, on the combat shelf, never inside the first ANNOUNCER_COMBAT_SILENCE_MS of the
 *  fight. The fold is cumulative through the cursor, so a re-seek back rebuilds it (the moments this fight already
 *  reached stay reached) and nothing counts twice. After a Skip the fight's remaining in-fight lines stay silent;
 *  the final-frame verdicts (ClutchWin / NarrowLoss) still speak, like the other verdict lines. */
export function observeCombatMoments(v: CombatReplayView, wave: number): void {
  if (!active || !slice || combatStartedAt === null || !v.combat || !v.initial) return;
  if (!combatScan || combatScan.key !== v.combat || v.end < combatScan.scan.cursor) {
    const reached = combatScan?.key === v.combat ? combatScan.scan.fired : null;
    combatScan = { key: v.combat, scan: newCombatScan(v.initial) };
    if (reached) for (const m of reached) combatScan.scan.fired.add(m);
  }
  const found = scanCombat(combatScan.scan, v.events, v.end, v.frameAt);
  const at = Math.max(deps.now(), combatStartedAt + ANNOUNCER_COMBAT_SILENCE_MS);
  if (!combatSilenced) {
    for (const event of found) if (!hasFired(slice, event)) enqueue({ event, shelf: 'combat', notBefore: at, wave });
  }
  if (v.done && finalChecked !== v.combat) {
    finalChecked = v.combat;
    for (const event of finalMoments(v.result, v.frame)) if (!hasFired(slice, event)) enqueue({ event, shelf: 'combat', notBefore: at, wave });
  }
}

/** THE SHOP CLOCK (owner 2026-09-25, the "Low on time" lines): Recruit's countdown hands in every tick of a REAL
 *  timer (never the tutorial's or the God-rules sandbox's effectively infinite one; the gate already keeps the
 *  announcer out of both). EVERY Shop turn whose clock ticks down to ANNOUNCER_TIME_WARNING_SECONDS (15 s; owner:
 *  "the running out of time can play everytime theres 15 seconds left"), TimeRunningOut queues: exempt from
 *  once-per-game, priority 5, shop shelf (End Turn expires it), and it BYPASSES the 12 s cooldown because it is a
 *  warning, but never talks over a playing line: it waits for that line to end, and is dropped if the clock
 *  reaches 0 first. Its no-repeat bag reshuffles once all its takes are heard. Presentation-only: the engine is
 *  untimed. */
export function observeTurnClock(seconds: number, wave: number): void {
  if (!active || !slice) return;
  // The third batch (owner 2026-09-25) remembers the clock: FastTurn reads it at End Turn, Idle counts from the
  // last action's reading (a paused clock, a Discover or an aim, never counts as idle), TimeUp hears it reach 0.
  const before = clock.wave === wave ? clock.seconds : null;
  if (clock.wave !== wave) clock = { wave, seconds, idleFrom: seconds + 1 };
  else clock.seconds = seconds;
  if (seconds <= 0) {
    // Out of time: a warning still waiting behind a playing line has nothing left to warn about.
    if (pending.some((p) => p.event === 'timeRunningOut')) {
      pending = pending.filter((p) => p.event !== 'timeRunningOut');
      note('drop', 'timeRunningOut', { why: 'time up' });
    }
    // TimeUp: the clock ran out and locked the Shop (the game has no auto-End-Turn: the player still presses it).
    if ((before === null || before > 0) && combatStartedAt === null && !hasFired(slice, 'timeUp')) {
      enqueue({ event: 'timeUp', shelf: 'shop', notBefore: deps.now(), wave });
    }
    return;
  }
  if (combatStartedAt === null && clock.idleFrom - seconds >= ANNOUNCER_IDLE_SECONDS && !hasFired(slice, 'idle')) {
    clock.idleFrom = seconds; // one try per idle stretch
    enqueue({ event: 'idle', shelf: 'shop', notBefore: deps.now(), wave });
  }
  if (seconds !== ANNOUNCER_TIME_WARNING_SECONDS || timeWarningWave === wave || combatStartedAt !== null) return;
  timeWarningWave = wave;
  enqueue({ event: 'timeRunningOut', shelf: 'shop', notBefore: deps.now(), wave, bypassCooldown: true });
}

// ── The Announcer dev tuner's ▶ (owner 2026-09-24) ──────────────────────────────────────────────────────────
let previewHandle: AnnouncerHandle | null = null;
let previewToken = 0;
const previewNext = new Map<AnnouncerEvent, number>();
/** Play one of `event`'s lines NOW at its tuned volume, outside the queue (no cooldown, no cap, nothing marked).
 *  Each press moves to the next variant; a new press cuts the previous preview. Through the Announcer channel, so
 *  the Settings slider and mute apply. Returns the file it played (for the panel and the tests). */
export function previewAnnouncerEvent(event: AnnouncerEvent): string {
  const variants = ANNOUNCER_LINES[event];
  const i = (previewNext.get(event) ?? 0) % variants.length;
  previewNext.set(event, i + 1);
  const file = variants[i]!;
  previewHandle?.stop(ANNOUNCER_STOP_FADE_MS);
  previewHandle = null;
  const token = ++previewToken;
  const done = (): void => { if (token === previewToken) previewHandle = null; };
  let p: Promise<AnnouncerHandle | null>;
  try {
    p = playClip(file, done, announcerEventVolume(event));
  } catch {
    p = Promise.resolve(null);
  }
  p.then((h) => { if (token === previewToken) previewHandle = h; else h?.stop(0); }, () => {});
  return file;
}

/** The lines the Collection's announcer preview cycles through: short, clean, and present in every pack. */
export const ANNOUNCER_SAMPLE_LINES: readonly string[] = ['game-start-3', 'triple-3', 'knockout-3', 'game-won-2', 'back-to-shop-4'];
let sampleNext = 0;
/** THE COLLECTION'S PREVIEW: play one sample line in `pack` (null = the default voice) NOW, outside the queue (nothing
 *  marked, no cooldown). Each press moves to the next sample; a new press cuts the previous one. Through the Announcer
 *  channel, so the Settings slider and mute apply. Returns the file it played. */
export function previewAnnouncerPack(pack: string | null): string {
  const file = ANNOUNCER_SAMPLE_LINES[sampleNext++ % ANNOUNCER_SAMPLE_LINES.length]!;
  previewHandle?.stop(ANNOUNCER_STOP_FADE_MS);
  previewHandle = null;
  const token = ++previewToken;
  const done = (): void => { if (token === previewToken) previewHandle = null; };
  let p: Promise<AnnouncerHandle | null>;
  try {
    p = playClip(file, done, 1, safePack(pack));
  } catch {
    p = Promise.resolve(null);
  }
  p.then((h) => { if (token === previewToken) previewHandle = h; else h?.stop(0); }, () => {});
  return file;
}
/** Cut the Collection's preview (leaving the tab or the screen). */
export function stopAnnouncerPreview(): void {
  previewToken++;
  previewHandle?.stop(ANNOUNCER_STOP_FADE_MS);
  previewHandle = null;
}

/** Read-only view for the DEV surface (`window.__announcer`) and the tests. */
export function announcerDebug(): {
  active: boolean; playing: AnnouncerEvent | null; pending: readonly { event: AnnouncerEvent; shelf: AnnouncerShelf; notBefore: number }[];
  lastLineEndedAt: number; level: number; log: readonly AnnouncerLogEntry[]; slice: AnnouncedSlice | null;
} {
  return {
    active, playing: playing?.event ?? null, pending: pending.map((p) => ({ event: p.event, shelf: p.shelf, notBefore: p.notBefore })),
    lastLineEndedAt, level: level(), log, slice,
  };
}

/** Tests only: back to a cold module (queue cleared, timers cleared, level untouched). */
export function resetAnnouncerForTests(): void {
  clearPump();
  playing?.handle?.stop(0);
  playing = null;
  pending = [];
  active = false;
  gauntletOnly = false;
  versusMode = false;
  duosTable = false;
  if (teamResult?.timer != null) deps.clearTimeout(teamResult.timer);
  teamResult = null;
  runKey = null;
  slice = null;
  mark = null;
  lastLineEndedAt = -Infinity;
  lastLine = null;
  runEnteredAt = 0;
  enteredAtWaveOne = false;
  combatStartedAt = null;
  bigStatSeenThisCombat = false;
  hugeStatSeenThisCombat = false;
  combatScan = null;
  combatSilenced = false;
  finalChecked = null;
  timeWarningWave = -1;
  specialtyTries = new Map();
  tribeBuys = { wave: -1, byTribe: new Map(), all: 0 };
  freshBatch3Tallies();
  endLineAt = null;
  pendingEnd = null;
  deckCache = null;
  log.length = 0;
}

if (typeof window !== 'undefined' && import.meta.env?.DEV) {
  (window as unknown as { __announcer?: { log: readonly AnnouncerLogEntry[]; debug: typeof announcerDebug } }).__announcer = { log, debug: announcerDebug };
}
