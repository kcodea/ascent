/**
 * THE SAMPLE PARTY (DEV only, the "Party home: sample party" switch): a sample teammate and sample friends, so the party
 * home and its friends list can be reviewed without a backend or a second account. Bundled hero portraits only.
 */
import { AVATAR_ART } from '../art';
import type { Friend, FriendCard } from '../friends/friendsRemote';

/** Bundled hero ids for the sample faces. */
export function sampleHeroes(): string[] {
  return AVATAR_ART.filter((a) => a.kind === 'hero').slice(3, 9).map((a) => a.key);
}

/** The sample teammate's id (also a sample friend, so the list can show "In party"). */
export const SAMPLE_MATE_ID = 'sample-1';

export function sampleFriends(): Friend[] {
  const heroes = sampleHeroes();
  const mk = (i: number, name: string, status: Friend['status'], mode: string | null = null): Friend => ({
    userId: `sample-${i}`, author: name, discriminator: String(1000 + i * 37), avatar: null, favoriteHero: heroes[(i - 1) % heroes.length] ?? null,
    frame: null, skin: null, status, mode, lastSeen: status === 'offline' ? new Date(Date.now() - 3_600_000 * (i + 1)).toISOString() : null,
  });
  const brisbane = mk(2, 'Brisbane', 'in_game', 'ranked');
  brisbane.watchKind = 'live'; brisbane.watchId = 'sample-game';
  brisbane.game = { v: 1, mode: 'ranked', hero: heroes[1] ?? null, round: 7, phase: 'shop', health: 22, armor: 4, tier: 4, place: { rank: 3, left: 6 }, vs: null };
  const tamby = mk(4, 'Tamby', 'in_game', 'versus_1v1');
  tamby.game = { v: 1, mode: 'versus_1v1', hero: heroes[3] ?? null, round: 4, phase: 'shop', health: 30, armor: 0, tier: 3, place: null, vs: 'Tamby vs Rook' };
  const coran = mk(3, 'Coran', 'online');
  coran.activity = { v: 1, act: 'menu' };
  return [mk(1, 'Mike', 'online'), brisbane, coran, tamby, mk(5, 'Fibbsy', 'offline'), mk(6, 'Neptus', 'offline')];
}

/** The sample inbox (DEV, no backend): two friend requests waiting, for the Alerts drawer and the Requests tab. */
export function sampleRequests(): FriendCard[] {
  const heroes = sampleHeroes();
  return [
    { userId: 'sample-r1', author: 'Quill', discriminator: '2210', avatar: null, favoriteHero: heroes[4] ?? null, frame: null, skin: null },
    { userId: 'sample-r2', author: 'Ondine', discriminator: '7781', avatar: null, favoriteHero: heroes[5] ?? null, frame: null, skin: null },
  ];
}

/** The sample conversations (DEV, no backend): Mike with two unread, then Coran. Newest first. */
export function sampleChats(): { id: string; unread: number; last: string }[] {
  return [{ id: 'sample-1', unread: 2, last: 'Queue up? I am ready.' }, { id: 'sample-3', unread: 0, last: 'gg, that triple was wild' }];
}
