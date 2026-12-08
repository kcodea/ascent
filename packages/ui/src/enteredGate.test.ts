// @vitest-environment jsdom
/**
 * NOTHING HAPPENS IN THE GAME UNTIL ENTER (desktop launcher design, "The game is not 'in' until Enter").
 *
 * Behind the desktop launcher the title is mounted long before the player clicks Enter Ascent. Until then nothing
 * another player could notice, nothing audible and no "seen" mark may happen. Each site is held behind the entered
 * signal (`entered.ts`); without a launcher the signal is true from the start, so nothing changes there.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const holder = globalThis as { ascentDesktop?: unknown };
const src = (file: string): string => readFileSync(resolve(__dirname, file), 'utf8');

/* A minimal fake Web Audio graph that counts the voices started (clips and synth tones). */
let voices = 0;
function node(kind: string): Record<string, unknown> {
  const store: Record<string, unknown> = {};
  const param = (): Record<string, unknown> => {
    const p: Record<string, unknown> = { value: 1 };
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues', 'setValueCurveAtTime']) p[k] = () => p;
    return p;
  };
  return new Proxy({ kind } as Record<string, unknown>, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k in store) return store[k];
      if (k === 'connect') return (d: unknown) => d;
      if (k === 'disconnect' || k === 'stop') return () => undefined;
      if (k === 'start') return () => { voices++; };
      if (k === 'getFloatTimeDomainData' || k === 'getByteTimeDomainData') return () => undefined;
      if (k === 'then') return undefined;
      store[k] = param();
      return store[k];
    },
    set(_t, k: string, v) { store[k] = v; return true; },
  });
}
class FakeAudioContext {
  state = 'running';
  currentTime = 1;
  sampleRate = 48000;
  destination = node('destination');
  resume() { return Promise.resolve(); }
  createGain() { return node('gain'); }
  createDynamicsCompressor() { return node('comp'); }
  createAnalyser() { return node('analyser'); }
  createBufferSource() { return node('source'); }
  createOscillator() { return node('osc'); }
  createBiquadFilter() { return node('filter'); }
  createConvolver() { return node('convolver'); }
  createWaveShaper() { return node('shaper'); }
  createStereoPanner() { return node('panner'); }
  createBuffer(_ch: number, len: number) { return { duration: len / 48000, length: len, numberOfChannels: 1, getChannelData: () => new Float32Array(len) }; }
}

describe('nothing happens until the player enters', () => {
  beforeEach(() => {
    vi.resetModules();
    voices = 0;
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
    vi.stubGlobal('fetch', () => new Promise(() => { /* never: the sample bank is not under test */ }));
  });
  afterEach(() => { delete holder.ascentDesktop; vi.unstubAllGlobals(); });

  it('no sound plays before entering, and sounds play after', async () => {
    holder.ascentDesktop = { isDesktop: true, launcher: true };
    const entered = await import('./entered');
    const { sfx } = await import('./sfx');
    expect(entered.isEntered()).toBe(false);
    sfx.clickThock();
    sfx.pulse();
    expect(voices).toBe(0);
    entered.markEntered();
    sfx.clickThock();
    expect(voices).toBeGreaterThan(0);
  }, 60_000);

  it('without a launcher sounds play from the start', async () => {
    const { sfx } = await import('./sfx');
    sfx.clickThock();
    expect(voices).toBeGreaterThan(0);
  }, 60_000);

  it('hasResumableVersusMatch is false with no stored match and true with one, and does not resume it', async () => {
    const store = await import('./versus/versusStore');
    const { setIdentity } = await import('./identity');
    const net = vi.fn(() => new Promise(() => { /* never */ }));
    vi.stubGlobal('fetch', net);
    setIdentity({ userId: 'me', displayName: 'Me', anonymous: false } as unknown as Parameters<typeof setIdentity>[0]);
    expect(store.hasResumableVersusMatch()).toBe(false);
    const room = {
      id: 'r1', status: 'in_game', current_match_id: 'm1',
      members: [{ userId: 'me', role: 'p1' }, { userId: 'them', role: 'p2' }],
    } as unknown as NonNullable<ReturnType<typeof store.useVersus.getState>['room']>;
    const before = store.useVersus.getState();
    store.useVersus.setState({ room });
    expect(store.hasResumableVersusMatch()).toBe(true);
    // Read-only: nothing else in the store moved and nothing went over the network.
    expect(store.useVersus.getState().screen).toBe(before.screen);
    expect(store.useVersus.getState().match).toBe(before.match);
    expect(net).not.toHaveBeenCalled();
    // A spectator seat, or an open room, is nothing to resume.
    store.useVersus.setState({ room: { ...room, members: [{ userId: 'me', role: 'spectator' }] } as typeof room });
    expect(store.hasResumableVersusMatch()).toBe(false);
    store.useVersus.setState({ room: { ...room, status: 'open' } as typeof room });
    expect(store.hasResumableVersusMatch()).toBe(false);
    store.useVersus.setState({ room: null });
    setIdentity(null);
  }, 60_000);
});

// Source tripwires, in the style of updatedPanel.test.tsx: each site must stay behind the signal.
describe('each site holds its side effect until Enter', () => {
  it.each([
    ['Game.tsx', /whenEntered\(\(\) => \{[\s\S]{0,80}startFriendsPresence\(\)/],
    ['Game.tsx', /whenEntered\([\s\S]{0,40}startDirectMessages\(\)/],
    ['Game.tsx', /whenEntered\([\s\S]{0,40}installLivePublisher\(\)/],
    ['Game.tsx', /whenEntered\([\s\S]{0,40}installGameSession\(\)/],
    ['Title.tsx', /whenEntered\([\s\S]{0,80}resumeVersusMatch\(/],
    ['UpdatedPanel.tsx', /whenEntered\([\s\S]{0,80}writeUpdateSeen\(/],
    ['tutorial/AncientsPrompt.tsx', /useEffect\(\(\) => whenEntered\(\(\) => \{ markAncientsPromptSeen\(userId\); \}\), \[userId\]\)/],
    ['progression/PackShopIntroPopup.tsx', /useEffect\(\(\) => whenEntered\(\(\) => \{ markPackShopIntroSeen\(userId\); \}\), \[userId\]\)/],
    ['partyHome/PartyHome.tsx', /entered && mode\.party === 'rivals'[^\n]*openVersus\('versus'\)[^\n]*\[entered, /],
  ])('%s holds its side effect until Enter', (file, re) => {
    expect(src(file)).toMatch(re);
  });

  it('Boot reports whether a Versus match is waiting, on both hand-off paths', () => {
    const s = src('Boot.tsx');
    expect(s).toMatch(/const resumableMatch = \(\): boolean => versusEnabled\(\) && hasResumableVersusMatch\(\);/);
    expect(s.match(/runLauncherHandOff\([^)]*\{ resumable: resumableMatch\(\) \}\)/g)?.length).toBe(2);
  });

  it('every sound play path in sfx.ts and the announcer is held', () => {
    const s = src('sfx.ts');
    expect(s).toMatch(/const silentNow = \(\): boolean => [^\n]*!isEntered\(\)/);
    // No play guard is left on the old, launcher-blind check.
    expect(s).not.toMatch(/isHidden\(\)/);
    // Lines queued before Enter are dropped, never left in `pending` to speak stale later.
    expect(src('announcer.ts')).toMatch(/function pump\(\): void \{[\s\S]{0,400}if \(!isEntered\(\)\) \{ pending = \[\]; return; \}/);
  });

  it('music is NOT held', () => {
    expect(src('musicBoot.ts')).not.toMatch(/entered/);
  });
});
