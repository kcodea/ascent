/**
 * PACKED CLIPS (R-PHONE-AUDIO-PACKED-01). A decoded AudioBuffer is 32-bit float PCM, and a phone held 73 to 97 MB of
 * them in the sessions that crashed (owner's iPhone reports, 2026-12-21/22): the largest memory the game can measure.
 * A phone now keeps every clip as 16-bit samples, half the bytes at CD depth, and builds the float AudioBuffer when
 * the clip plays. The clips played most recently stay built (`hotBytes`), so a sound that repeats costs nothing.
 *
 * Each channel is scaled by its own peak: an mp3 can decode past +/-1, and a quiet clip keeps its full 16 bits.
 *
 * The same shape as the Map it replaces, so the play paths do not know which one they read. Desktop keeps the Map.
 */
import { audioBufferBytes } from './phoneAudio';

export interface ClipStore {
  get(name: string): AudioBuffer | undefined;
  has(name: string): boolean;
  set(name: string, buf: AudioBuffer): unknown;
  delete(name: string): boolean;
  readonly size: number;
  /** The clip's length in seconds without building it (0 when it is not held). */
  seconds(name: string): number;
  /** Bytes held right now, the built copies included. */
  bytes(): number;
}

/** Built (float) copies a phone keeps ready: about 65 s of mono sound at 48 kHz. */
export const PHONE_AUDIO_HOT_BYTES = 6 * 1024 * 1024;

/** `data` starts `from` samples into the channel; everything outside it is silence (R-PHONE-AUDIO-TRIM-01). */
export interface PackedChannel { data: Int16Array; peak: number; from: number }

/** Quieter than this share of the clip's own peak (-60 dB) at either end of a clip is silence. */
const SILENCE = 0.001;
/** Ends shorter than this many samples together are not worth a second copy of the clip. */
const MIN_TRIM = 2048;

export function packChannel(src: Float32Array): PackedChannel {
  let peak = 0;
  for (let i = 0; i < src.length; i++) { const v = Math.abs(src[i]!); if (v > peak) peak = v; }
  if (peak === 0) return { data: new Int16Array(0), peak, from: 0 };
  let from = 0;
  let to = src.length;
  while (from < to && Math.abs(src[from]!) < peak * SILENCE) from++;
  while (to > from && Math.abs(src[to - 1]!) < peak * SILENCE) to--;
  if (src.length - (to - from) < MIN_TRIM) { from = 0; to = src.length; }
  const data = new Int16Array(to - from);
  const k = 32767 / peak;
  for (let i = 0; i < data.length; i++) data[i] = src[from + i]! * k; // stored whole: at most one step off, and far cheaper than rounding each sample
  return { data, peak, from };
}

export function unpackChannel(p: PackedChannel, out: Float32Array): void {
  const k = p.peak / 32767;
  const { data, from } = p;
  out.fill(0);
  for (let i = 0; i < data.length; i++) out[from + i] = data[i]! * k;
}

interface Packed { channels: PackedChannel[]; length: number; rate: number }

/** The desktop store: decoded buffers as they are. */
export function createPlainClips(): ClipStore {
  const m = new Map<string, AudioBuffer>();
  return {
    get: (n) => m.get(n), has: (n) => m.has(n), set: (n, b) => m.set(n, b), delete: (n) => m.delete(n),
    get size() { return m.size; },
    seconds: (n) => m.get(n)?.duration ?? 0,
    bytes: () => { let b = 0; for (const buf of m.values()) b += audioBufferBytes(buf); return b; },
  };
}

/** The phone store. `make` builds an empty AudioBuffer (the live context's `createBuffer`). */
export function createPackedClips(make: (channels: number, length: number, rate: number) => AudioBuffer, hotBytes = PHONE_AUDIO_HOT_BYTES): ClipStore {
  const packed = new Map<string, Packed>();
  const hot = new Map<string, AudioBuffer>(); // insertion order = least recently played first
  let packedTotal = 0;
  let hotTotal = 0;
  const sizeOf = (p: Packed): number => p.channels.reduce((b, c) => b + c.data.byteLength, 0);
  const cool = (name: string): void => {
    const b = hot.get(name);
    if (b) { hot.delete(name); hotTotal -= audioBufferBytes(b); }
  };
  const drop = (name: string): boolean => {
    cool(name);
    const p = packed.get(name);
    if (!p) return false;
    packedTotal -= sizeOf(p);
    return packed.delete(name);
  };
  return {
    has: (n) => packed.has(n),
    delete: drop,
    get size() { return packed.size; },
    seconds: (n) => { const p = packed.get(n); return p ? p.length / p.rate : 0; },
    bytes: () => packedTotal + hotTotal,
    set(name, buf) {
      drop(name);
      const channels: PackedChannel[] = [];
      for (let c = 0; c < buf.numberOfChannels; c++) channels.push(packChannel(buf.getChannelData(c)));
      const p: Packed = { channels, length: buf.length, rate: buf.sampleRate };
      packed.set(name, p);
      packedTotal += sizeOf(p);
    },
    get(name) {
      const ready = hot.get(name);
      if (ready) { hot.delete(name); hot.set(name, ready); return ready; }
      const p = packed.get(name);
      if (!p) return undefined;
      const buf = make(p.channels.length, p.length, p.rate);
      p.channels.forEach((ch, c) => unpackChannel(ch, buf.getChannelData(c)));
      hot.set(name, buf);
      hotTotal += audioBufferBytes(buf);
      // A source that is still sounding holds its own reference, so letting go of its buffer here never cuts it.
      for (const old of hot.keys()) { if (hotTotal <= hotBytes || old === name) break; cool(old); }
      return buf;
    },
  };
}
