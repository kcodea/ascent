/** The names a player's own rooms start with. */

/** A new party's room name: "Name's party". */
export function defaultPartyName(playerName: string): string {
  const n = (playerName ?? '').trim();
  return n ? `${n}'s party`.slice(0, 40) : 'Duos party';
}

/** A new Versus room's name: "<name>'s room" (or "Versus room" without a name). */
export function defaultRoomName(playerName: string): string {
  const n = playerName.trim();
  return n ? `${n}'s room`.slice(0, 40) : 'Versus room';
}
