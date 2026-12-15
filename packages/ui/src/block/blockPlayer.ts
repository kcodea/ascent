/**
 * BLOCK ANY PLAYER (owner 2026-12-15: "build the block a stranger feature"; R-PLAYER-BLOCK-01).
 *
 * Blocking was only reachable from the friends list and a friend request. The server never needed a friendship
 * (`friends_block` takes any account), so this is the missing way IN: wherever another player has a card or a menu
 * (their Career page, a party card, a Versus room seat, a lobby opponent's pinned card, and the "report sent" screen)
 * a "Block player" action opens ONE small window, mounted once in Game.tsx (`BlockPlayerHost`).
 *
 * What a block does, both ways, until it is undone (Friends > Blocked):
 *  - no friend requests, invites or messages between the two (server: `friends__blocked`);
 *  - any friendship or pending request between them ends;
 *  - the blocker stops seeing the blocked player's lobby chat, in every game (lobbyChatStore `blocked`).
 * The blocked player is not told. Their recorded boards can still be drawn as opponents: a board is not a
 * conversation, and removing them would let a block thin out matchmaking.
 *
 * Signed-in players only, like reports and every other friends action: a guest is told to sign in.
 */
import { create } from 'zustand';

/** Where in the game the block was started (for the tests and the entry points; nothing is sent). */
export type BlockSource = 'career' | 'party' | 'versus-room' | 'lobby' | 'report';
export interface BlockTarget { userId: string; name: string; source: BlockSource }

export const useBlockPlayer = create<{ target: BlockTarget | null }>(() => ({ target: null }));
export const openBlockPlayer = (target: BlockTarget): void => { useBlockPlayer.setState({ target }); };
export const closeBlockPlayer = (): void => { useBlockPlayer.setState({ target: null }); };

/** Pure: is there somebody to block here? Another player with an account id; never myself. */
export function canBlockPlayer(userId: string | null | undefined, myId: string | null | undefined): userId is string {
  return !!userId && !!myId && userId !== myId;
}

/** Pure: the ids I have blocked, lower-cased, as the lookup the lobby chat reads. */
export function blockedLookup(blocked: readonly { userId: string }[] | null | undefined): Readonly<Record<string, true>> {
  const out: Record<string, true> = {};
  for (const b of blocked ?? []) out[b.userId.toLowerCase()] = true;
  return out;
}

export const BLOCK_EXPLAIN = 'They cannot message you, invite you or send you a friend request, and you will not see their chat. They are not told.';
export const BLOCK_GUEST = 'Sign in to block a player. You can create an account in Settings.';
export const BLOCK_FAILED = 'That did not go through. Check your connection and try again.';
export const BLOCK_DONE = 'You can undo this under Friends, in the Blocked list.';
