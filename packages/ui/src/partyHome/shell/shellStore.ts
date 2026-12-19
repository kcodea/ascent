/**
 * THE APP SHELL's small shared state (party home prototype, DEV only): the ONE friends list's drawer, a one-shot "look
 * here" pulse for it, what an Invite does right now (the party home registers it; menu pages have none), and the nav's
 * intent for the Collection page (the Crates tab opens it on the crate shop). No persistence, nothing ticks.
 */
import type { ComponentType } from 'react';
import { create } from 'zustand';
import type { Friend } from '../../friends/friendsRemote';

export interface PhInvite {
  /** Invites are offered (a mode that takes a party, and an account). */
  can: boolean;
  /** Why not, when `can` is false and a reason helps (shown under the list). */
  reason: string | null;
  /** User ids already in your party: their row says "In party" instead of Invite. */
  members: readonly string[];
  /** The mode an invite is for (the button's label). */
  modeLabel: string;
  send: ((f: Friend) => void) | null;
  /** The party's other members, for the Friends drawer's party strip (R-PH-RAIL-02). */
  party?: readonly PhPartyMember[];
  /** The seats the current mode has (1 = solo): the strip's empty "+" slots. */
  slots?: number;
  /** Open the home's own invite picker (an empty "+" slot's press). */
  pick?: (() => void) | null;
}

export interface PhPartyMember { id: string; name: string; art?: string }

/** THE COMMAND RAIL's drawers (R-PH-RAIL-01): the mode's options, friends, chats, alerts. */
export type RailId = 'mode' | 'friends' | 'chat' | 'alerts';

/** Where the Collection page should land: its crate shop, or its emotes on the New tab (the pack end screen's
 *  "Assign emote", owner 2026-11-29). */
export type CollectionIntent = 'shop' | 'newEmotes';

export interface PhShellState {
  friendsOpen: boolean;
  /** Bumped to replay the friends list's one-shot highlight (an open seat pressed). */
  friendsPulse: number;
  invite: PhInvite;
  /** The Collection page should open on the crate shop, or on its emotes with the New tab (read once by the page). */
  collectionIntent: CollectionIntent | null;
  /** THE COMPENDIUM PAGE under the shell: a content component the Compendium builder registers (`setCompendiumPage`).
   *  While one is registered, the shell mounts it under the nav in place of the book's modal (nav tab lit). */
  compendiumPage: ComponentType | null;
  /** The nav's Crates tab is the current page (the Collection page on its crate shop). */
  crates: boolean;
  /** Bumped by each Crates press, so a Collection page already open can switch to its shop. */
  cratesSeq: number;
  /** The open drawer shows the mode's tab (opened from the mode pill), so the nav's Friends is not lit. */
  drawerIsMode: boolean;
  /** The sample party's sent invites (DEV, no backend): their ids show "Invited" and a pending seat. */
  sampleInvites: readonly string[];
  /** The Aether the nav shows instead of the account's, while a screen owns the count (the pack shop rolls it as a pack is paid for). */
  aetherShown: number | null;
  /** The pack shop's door (PackShopEntry.tsx, dev builds): 0 = shut; each press of the nav's Shop tab bumps it, which plays the trip in. */
  packShopDoor: number;
  /** THE COMMAND RAIL (desktop, R-PH-RAIL-01): the drawer it shows. On a page it overlays (null = closed); on the home's
   *  docked layout null means the home's default drawer (the mode's options, else Friends). */
  rail: RailId | null;
  /** The home's docked drawer is on screen (desktop, home not covered by a page), and whether the mode has options. */
  homeDock: { mode: boolean } | null;
}

const NO_INVITE: PhInvite = { can: false, reason: null, members: [], modeLabel: '', send: null };

export const usePhShell = create<PhShellState>(() => ({ friendsOpen: false, friendsPulse: 0, invite: NO_INVITE, collectionIntent: null, compendiumPage: null, crates: false, drawerIsMode: false, cratesSeq: 0, sampleInvites: [], aetherShown: null, packShopDoor: 0, rail: null, homeDock: null }));
/** Show this Aether in the nav (null: the account's own again). */
let doorSeq = 0;
/** Open the pack shop through its door (a press while it is open does nothing). */
export const openPackShopDoor = (): void => { if (usePhShell.getState().packShopDoor === 0) usePhShell.setState({ packShopDoor: ++doorSeq }); };
export const closePackShopDoor = (): void => { if (usePhShell.getState().packShopDoor !== 0) usePhShell.setState({ packShopDoor: 0 }); };
export const setNavAether = (n: number | null): void => { if (usePhShell.getState().aetherShown !== n) usePhShell.setState({ aetherShown: n }); };
/** Register the Compendium's page content (call once at module load; null removes it). */
export const setCompendiumPage = (c: ComponentType | null): void => usePhShell.setState({ compendiumPage: c });

export const setFriendsOpen = (open: boolean): void => usePhShell.setState({ friendsOpen: open });
export const toggleFriends = (): void => usePhShell.setState((s) => ({ friendsOpen: !s.friendsOpen }));
/** Point at the friends list with a one-shot highlight (`open`: also open it, where it is a drawer). */
export const pulseFriends = (open = false): void => usePhShell.setState((s) => ({ friendsOpen: open || s.friendsOpen, friendsPulse: s.friendsPulse + 1 }));
export const setPhInvite = (invite: PhInvite | null): void => usePhShell.setState({ invite: invite ?? NO_INVITE });
export const setCollectionIntent = (intent: CollectionIntent | null): void => usePhShell.setState({ collectionIntent: intent });
/** The Collection page reads (and clears) the nav's intent when it opens. */
export function takeCollectionIntent(): CollectionIntent | null {
  const i = usePhShell.getState().collectionIntent;
  if (i) usePhShell.setState({ collectionIntent: null });
  return i;
}

/** The nav's Crates press: the Collection page opens on (or switches to) its crate shop; the Crates tab is lit. */
export const openCrates = (): void => usePhShell.setState((s) => ({ crates: true, cratesSeq: s.cratesSeq + 1, collectionIntent: 'shop' }));
export const leaveCrates = (): void => usePhShell.setState({ crates: false, drawerIsMode: false, collectionIntent: null });
/** The Collection page reports when it leaves its crate shop by itself (its own back), so the nav lights Collection again. */
export const setCratesView = (on: boolean): void => usePhShell.setState({ crates: on });
export const addSampleInvite = (id: string): void => usePhShell.setState((s) => ({ sampleInvites: s.sampleInvites.includes(id) ? s.sampleInvites : [...s.sampleInvites, id] }));
export const setDrawerIsMode = (v: boolean): void => usePhShell.setState({ drawerIsMode: v });
export const removeSampleInvite = (id: string): void => usePhShell.setState((s) => ({ sampleInvites: s.sampleInvites.filter((x) => x !== id) }));
export const clearSampleInvites = (): void => usePhShell.setState({ sampleInvites: [] });

/** The drawer the rail shows right now (the home's default when docked and nothing else is picked). */
export function railShown(s: Pick<PhShellState, 'rail' | 'homeDock'>): RailId | null {
  if (!s.homeDock) return s.rail;
  if (s.rail === 'mode' && !s.homeDock.mode) return 'friends';
  return s.rail ?? (s.homeDock.mode ? 'mode' : 'friends');
}
/** A rail button's press: open its drawer, or close it when it is the one open. Docked on the home, closing returns to the
 *  default drawer (the home's side panel never goes away, so the stage never reflows). One drawer at a time. */
export function pressRail(id: RailId): void {
  const s = usePhShell.getState();
  if (s.homeDock) {
    const def: RailId = s.homeDock.mode ? 'mode' : 'friends';
    const next = id === railShown(s) || id === def ? null : id;
    if (next !== s.rail) usePhShell.setState({ rail: next });
    return;
  }
  usePhShell.setState({ rail: s.rail === id ? null : id });
}
export const openRail = (id: RailId): void => { if (usePhShell.getState().rail !== id) usePhShell.setState({ rail: id }); };
export const closeRail = (): void => { if (usePhShell.getState().rail !== null) usePhShell.setState({ rail: null }); };
/** Is the home's side panel on screen, so the rail docks on it (and shows MODE)? Only on a desktop home with nothing over it:
 *  a page, the Compendium and the Pack Shop all cover it (R-PH-RAIL-04). */
export const homeDocked = (v: { phone: boolean; pageOpen: boolean; bookOpen: boolean; shopOpen: boolean }): boolean =>
  !v.phone && !v.pageOpen && !v.bookOpen && !v.shopOpen;
export const setHomeDock = (v: { mode: boolean } | null): void => {
  const cur = usePhShell.getState().homeDock;
  if (cur?.mode === v?.mode && !!cur === !!v) return;
  // Docking or undocking (the home covered by a page, or back) starts clean: the home's pick never opens a page's overlay.
  usePhShell.setState(!!cur !== !!v ? { homeDock: v, rail: null } : { homeDock: v });
};
