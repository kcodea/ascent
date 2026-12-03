/**
 * THE PARTY HOME's MODES (prototype, owner 2026-11-02). Every mode the current menus reach. The top row shows the mode
 * FAMILIES (Ranked, Unranked, Versus, Gauntlet, Learn; Practice lives inside Learn since 2026-12-02); a family's sub-modes (Solo / Duos, 1v1 / Group / Duos) are picked in
 * the side panel (owner 2026-11-04: "consolidating ranked, and versus into one mode with the sub modifiers somewhere else").
 * The Valorant pattern: pick the mode, the party slots follow, START does the rest.
 *
 * `slots` is how many banner cards the mode shows (you plus the open seats); `party` says whether the other seats are
 * TEAMMATES (Ranked Duos) or RIVALS (the Versus rooms) or there are none (solo modes). Pure data, so it is testable.
 */
export type PartyModeId = 'ranked' | 'duos' | 'unranked' | 'versus' | 'group' | 'vduos' | 'practice' | 'gauntlet' | 'learn' | 'learnancients';

export interface PartyMode {
  id: PartyModeId;
  label: string;
  /** One short line under the tabs (plain words, no em dashes). */
  desc: string;
  slots: number;
  party: 'solo' | 'team' | 'rivals';
  /** Rated: START asks the ranked confirmation first (R-RANK-06). */
  ranked: boolean;
  /** Needs the Versus build flag. */
  versus?: boolean;
  /** DEV builds only. */
  dev?: boolean;
  /** Has in-place options (ModeOptions.tsx), shown in a panel beside the cards. */
  options?: boolean;
}

export const PARTY_MODES: readonly PartyMode[] = [
  // No line under the tabs for Ranked (owner 2026-12-02: "you can remove the 'ranked 8 seat lobby' text as that is not important";
  // that space is kept for the weekly leaderboard panel).
  { id: 'ranked', label: 'Ranked', desc: '', slots: 1, party: 'solo', ranked: true },
  { id: 'duos', label: 'Ranked Duos', desc: 'You and a teammate against three teams.', slots: 2, party: 'team', ranked: true, versus: true },
  // UNRANKED (owner 2026-12-02, R-UNRANKED-01): Location Trials and limited-time modes, no rank on the line. The side panel
  // shows the current trial (`UnrankedPanel`); START launches it.
  { id: 'unranked', label: 'Unranked', desc: 'Location Trials and limited-time modes. No rank on the line.', slots: 1, party: 'solo', ranked: false, options: true },
  { id: 'versus', label: 'Versus 1v1', desc: 'Real-time 1v1 against a friend. Unranked.', slots: 2, party: 'rivals', ranked: false, versus: true, options: true },
  { id: 'group', label: 'Versus Group', desc: 'Three or four players, last one standing. Unranked.', slots: 4, party: 'rivals', ranked: false, versus: true, options: true },
  { id: 'vduos', label: 'Versus Duos', desc: 'Two teams of two, shared hearts. Unranked.', slots: 4, party: 'rivals', ranked: false, versus: true, options: true },
  { id: 'practice', label: 'Practice', desc: 'Practice your way. Nothing here is rated.', slots: 1, party: 'solo', ranked: false, options: true },
  { id: 'gauntlet', label: 'Gauntlet', desc: 'Survive 10 rounds against a hand-built foe.', slots: 1, party: 'solo', ranked: false, options: true },
  { id: 'learn', label: 'Ascent Tutorial', desc: 'A coached first game that teaches you everything.', slots: 1, party: 'solo', ranked: false },
  // LEARN ANCIENTS (owner 2026-11-16): the two minute Ancients lesson, picked in Learn's side panel beside the Ascent one.
  { id: 'learnancients', label: 'Ancients Tutorial', desc: 'A two minute lesson. Awaken an Ancient mid game and use it.', slots: 1, party: 'solo', ranked: false },
];

/** A top-row tab: one mode, or several sub-modes picked in the side panel. */
export type ModeFamilyId = 'ranked' | 'unranked' | 'versus' | 'gauntlet' | 'learn';
export interface ModeFamily { id: ModeFamilyId; label: string; subs: readonly { id: PartyModeId; label: string }[] }
export const MODE_FAMILIES: readonly ModeFamily[] = [
  { id: 'ranked', label: 'Ranked', subs: [{ id: 'ranked', label: 'Solo' }, { id: 'duos', label: 'Duos' }] },
  { id: 'unranked', label: 'Unranked', subs: [{ id: 'unranked', label: 'Unranked' }] },
  { id: 'versus', label: 'Versus', subs: [{ id: 'versus', label: '1v1' }, { id: 'group', label: 'Group' }, { id: 'vduos', label: 'Duos' }] },
  { id: 'gauntlet', label: 'Gauntlet', subs: [{ id: 'gauntlet', label: 'Gauntlet' }] },
  // Learn's two lessons are its sub-modes (owner 2026-11-16: "the ancient tutorial and 'ascent tutorial' should be options on
  // the right panel, like how the other modes have options"), so either can be replayed any time.
  // PRACTICE LIVES IN LEARN (owner 2026-12-02: "move the current practice mode & settings into the learn category so players
  // can do their testing there"): the same Practice mode, its options panel and its start path, as Learn's third sub-mode.
  { id: 'learn', label: 'Learn', subs: [{ id: 'learn', label: 'Ascent' }, { id: 'learnancients', label: 'Ancients' }, { id: 'practice', label: 'Practice' }] }, // short: the full names overflow the segmented pill
];
/** The families this build shows, each with only the sub-modes it has. */
export function partyFamilies(modes: readonly PartyMode[]): ModeFamily[] {
  return MODE_FAMILIES.map((f) => ({ ...f, subs: f.subs.filter((s) => modes.some((m) => m.id === s.id)) })).filter((f) => f.subs.length > 0);
}
export const familyOf = (id: PartyModeId): ModeFamily => MODE_FAMILIES.find((f) => f.subs.some((s) => s.id === id)) ?? MODE_FAMILIES[0]!;
/** Does this mode have a settings tab in the side panel (its own options, or a sub-mode choice)? */
export const modeHasSettings = (id: PartyModeId): boolean => !!partyModeOf(id).options || familyOf(id).subs.length > 1;

const SUB_KEY = 'ascent.partyHome.sub.';
/** The sub-mode last picked in a family (a convenience, this machine). */
export function readFamilySub(family: ModeFamilyId): PartyModeId | null {
  try {
    const v = localStorage.getItem(SUB_KEY + family);
    if (v && PARTY_MODES.some((m) => m.id === v)) return v as PartyModeId;
  } catch { /* a convenience only */ }
  return null;
}

/** The tabs this build shows. */
export function partyModes(opts: { versus: boolean; dev: boolean }): PartyMode[] {
  return PARTY_MODES.filter((m) => (!m.versus || opts.versus) && (!m.dev || opts.dev));
}

export const partyModeOf = (id: PartyModeId): PartyMode => PARTY_MODES.find((m) => m.id === id) ?? PARTY_MODES[0]!;

const MODE_KEY = 'ascent.partyHome.mode';
export function readPartyMode(): PartyModeId {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v && PARTY_MODES.some((m) => m.id === v)) return v as PartyModeId;
  } catch { /* a convenience only */ }
  return 'ranked';
}
export function rememberPartyMode(id: PartyModeId): void {
  try { localStorage.setItem(MODE_KEY, id); localStorage.setItem(SUB_KEY + familyOf(id).id, id); } catch { /* a convenience only */ }
}
