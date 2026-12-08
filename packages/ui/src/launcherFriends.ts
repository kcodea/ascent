/**
 * The desktop launcher's FRIENDS tile (owner 2026-12-08: "i want to show how many friends are online, how many are
 * playing"). Behind the launcher the player is still offline to everyone (R-LAUNCHER-03): their presence is only ever
 * SENT through the friends hub, which does not open until they enter. This module only READS: the same `friends_list`
 * read the Friends dock uses, straight from the network layer, so nothing here touches the friends store, the inbox
 * or an invite before Enter. It stops for good the moment the player enters.
 */
import { avatarSrc } from './art';
import { reportLauncherFriends, type LauncherFriend, type LauncherFriends } from './desktop';
import { isEntered } from './entered';
import { friendsAccount } from './friends/friendsStore';
import { friendsRemote, type Friend, type FriendsList } from './friends/friendsRemote';
import { cardSkins, handleOf, sortFriends, statusText } from './friends/friendBits';
import { distPath } from './launcherNews';
import { heroPortrait } from './skins/skinArt';

/** The account is restored a moment after boot: the first reads come quickly, then one a minute. */
export const FIRST_READS_MS = [0, 3_000, 10_000];
export const REFRESH_MS = 60_000;

/** How many friends the tile shows by name; the rest are counted in its last row. */
export const SHOWN = 2;

/** What a friend is doing, in the game's own words, kept short for the narrow tile: "Playing Ranked", "Browsing Career". */
export function doingText(f: Friend): string {
  if (f.status === 'offline') return 'Offline';
  return statusText(f).replace(/^Online: /, '').replace(/^In a game: /, 'Playing ');
}

type PictureOf = (f: Friend) => string | null;
/** Their chosen picture, else their favourite hero in its skin, as a path inside the shipped files. */
const pictureOf: PictureOf = (f) => distPath(avatarSrc(f.avatar) ?? heroPortrait(f.favoriteHero, cardSkins(f)));

/** The tile's numbers, and its first friends by name: online first, then in a game, then offline. */
export function countFriends(list: Pick<FriendsList, 'friends'>, picture: PictureOf = pictureOf): LauncherFriends {
  const friends = list.friends;
  const top: LauncherFriend[] = sortFriends(friends).slice(0, SHOWN).map((f) => ({
    name: f.author || handleOf(f), doing: doingText(f), status: f.status, picture: picture(f),
  }));
  return {
    state: 'ok',
    friends: friends.length,
    online: friends.filter((f) => f.status !== 'offline').length,
    playing: friends.filter((f) => f.status === 'in_game').length,
    top,
  };
}

interface Deps {
  signedIn: () => boolean;
  read: () => Promise<Pick<FriendsList, 'friends'>>;
  report: (f: LauncherFriends) => void;
  entered: () => boolean;
}

let started = false;

/** Start the reads (once). Returns the stop. */
export function startLauncherFriends(deps: Partial<Deps> = {}): () => void {
  const d: Deps = {
    signedIn: friendsAccount, read: () => friendsRemote.list(), report: reportLauncherFriends, entered: isEntered, ...deps,
  };
  if (started && deps.read === undefined) return () => {};
  if (deps.read === undefined) started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let n = 0;
  let last = '';
  const send = (f: LauncherFriends): void => {
    const key = JSON.stringify(f);
    if (key === last) return;
    last = key;
    d.report(f);
  };
  const tick = async (): Promise<void> => {
    timer = null;
    if (stopped || d.entered()) return;
    if (!d.signedIn()) {
      // The account is restored a moment after boot: say "signed out" only once the quick reads are used up.
      if (n >= FIRST_READS_MS.length - 1) send({ state: 'signedOut' });
    } else {
      try {
        const list = await d.read();
        if (!stopped && !d.entered()) send(countFriends(list));
      } catch {
        // No answer: the tile keeps what it last showed.
      }
    }
    if (stopped || d.entered()) return;
    n += 1;
    const next = n < FIRST_READS_MS.length ? FIRST_READS_MS[n]! - FIRST_READS_MS[n - 1]! : REFRESH_MS;
    timer = setTimeout(() => { void tick(); }, next);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
  };
}
