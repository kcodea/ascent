/** The replay frame open or hidden (Tab), kept on this device. */
import { create } from 'zustand';

const KEY = 'ascent.replay.frame';
const read = (): boolean => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const useReplayFrame = create<{ open: boolean }>(() => ({ open: read() }));
export function setReplayFrameOpen(open: boolean): void {
  try { localStorage.setItem(KEY, open ? '1' : '0'); } catch { /* a convenience only */ }
  useReplayFrame.setState({ open });
}
