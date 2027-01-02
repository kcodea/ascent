import { roomWithSeatMove } from './seatDrag';
import { currentUserId } from '../identity';
import type { VersusRoom } from './versusRemote';
import { useVersus } from './versusStore';

/** The room as it is shown: the server's, with this player's own seat move already applied while its answer is on the way. */
export const liveRoomView = (): VersusRoom | null => { const s = useVersus.getState(); return roomWithSeatMove(s.room, s.seatMove, currentUserId()); };
