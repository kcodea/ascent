import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type UpdateState = 'off' | 'checking' | 'current' | 'downloading' | 'ready' | 'error';
interface LauncherInput {
  now: number;
  startedAt: number;
  load: { done: number; total: number; loaded: boolean; failed: boolean; lastProgressAt: number };
  update: { state: UpdateState; version: string | null; percent: number; percentMovedAt: number };
  installing: boolean;
  installFailed: boolean;
  justInstalled: string | null;
  resumable: boolean;
  enterLatched: boolean;
}
interface LauncherView {
  load: { label: string; percent: number; tryAgain: boolean };
  update: null | { label: string; percent: number | null };
  install: 'hidden' | 'dim' | 'lit';
  enter: 'dim' | 'lit';
}
const { launcherView } = createRequire(import.meta.url)('./launcherView.cjs') as {
  launcherView: (i: LauncherInput) => LauncherView;
};

type Patch = {
  [K in keyof LauncherInput]?: LauncherInput[K] extends object | null
    ? Partial<NonNullable<LauncherInput[K]>> | LauncherInput[K]
    : LauncherInput[K];
};

function input(patch: Patch = {}): LauncherInput {
  const base: LauncherInput = {
    now: 100000,
    startedAt: 0,
    load: { done: 100, total: 100, loaded: true, failed: false, lastProgressAt: 100000 },
    update: { state: 'off', version: null, percent: 0, percentMovedAt: 100000 },
    installing: false,
    installFailed: false,
    justInstalled: null,
    resumable: false,
    enterLatched: false,
  };
  return {
    ...base,
    ...(patch as Partial<LauncherInput>),
    load: { ...base.load, ...(patch.load as object) },
    update: { ...base.update, ...(patch.update as object) },
  };
}

const notLoaded = { done: 0, total: 0, loaded: false };

describe('launcherView load row', () => {
  it('shows Loading at 0 before anything is reported', () => {
    const v = launcherView(input({ load: notLoaded }));
    expect(v.load).toEqual({ label: 'Loading', percent: 0, tryAgain: false });
    expect(v.update).toBeNull();
    expect(v.install).toBe('hidden');
    expect(v.enter).toBe('dim');
  });

  it('floors the percent while loading', () => {
    const v = launcherView(input({ load: { done: 30, total: 120, loaded: false } }));
    expect(v.load).toEqual({ label: 'Loading', percent: 25, tryAgain: false });
    expect(v.update).toBeNull();
    expect(v.install).toBe('hidden');
    expect(v.enter).toBe('dim');
  });

  it('keeps the percent an integer 0 to 100 for odd numbers', () => {
    for (const [done, total] of [[500, 120], [-5, 100], [NaN, 100], [5, NaN], [1, -3], [Infinity, 10]]) {
      const v = launcherView(input({ load: { done, total, loaded: false } }));
      expect(Number.isInteger(v.load.percent)).toBe(true);
      expect(v.load.percent).toBeGreaterThanOrEqual(0);
      expect(v.load.percent).toBeLessThanOrEqual(100);
    }
    expect(launcherView(input({ load: { done: 500, total: 120, loaded: false } })).load.percent).toBe(100);
    expect(launcherView(input({ load: { done: -5, total: 100, loaded: false } })).load.percent).toBe(0);
  });
});

describe('launcherView enter gate', () => {
  it.each(['off', 'current', 'error'] as const)('lights Enter when loaded and update is %s', (state) => {
    const v = launcherView(input({ update: { state } }));
    expect(v.load).toEqual({ label: 'Ready', percent: 100, tryAgain: false });
    expect(v.update).toBeNull();
    expect(v.install).toBe('hidden');
    expect(v.enter).toBe('lit');
  });

  it('holds Enter while checking, until CHECK_HOLD_MS', () => {
    const early = launcherView(input({ update: { state: 'checking' }, now: 7999, startedAt: 0 }));
    expect(early.load).toEqual({ label: 'Ready', percent: 100, tryAgain: false });
    expect(early.update).toBeNull();
    expect(early.install).toBe('hidden');
    expect(early.enter).toBe('dim');
    const late = launcherView(input({ update: { state: 'checking' }, now: 8000, startedAt: 0 }));
    expect(late.load.label).toBe('Ready');
    expect(late.update).toBeNull();
    expect(late.install).toBe('hidden');
    expect(late.enter).toBe('lit');
  });

  it('shows the download row and holds Enter until the download stalls', () => {
    const update = { state: 'downloading' as const, percent: 40, version: '0.3.0' };
    const moving = launcherView(input({ update: { ...update, percentMovedAt: 100000 - 44999 } }));
    expect(moving.load.label).toBe('Ready');
    expect(moving.update).toEqual({ label: 'Downloading V0.3.0', percent: 40 });
    expect(moving.install).toBe('dim');
    expect(moving.enter).toBe('dim');
    const stalled = launcherView(input({ update: { ...update, percentMovedAt: 100000 - 45000 } }));
    expect(stalled.update).toEqual({ label: 'Downloading V0.3.0', percent: 40 });
    expect(stalled.install).toBe('dim');
    expect(stalled.enter).toBe('lit');
  });

  it('lights Install and holds Enter when an update is downloaded', () => {
    const v = launcherView(input({ update: { state: 'ready', version: '0.3.0' } }));
    expect(v.load.label).toBe('Ready');
    expect(v.update).toEqual({ label: 'V0.3.0 downloaded', percent: 100 });
    expect(v.install).toBe('lit');
    expect(v.enter).toBe('dim');
  });

  it('lights Install while the game is still loading', () => {
    const v = launcherView(input({ load: notLoaded, update: { state: 'ready', version: '0.3.0' } }));
    expect(v.load.label).toBe('Loading');
    expect(v.update).toEqual({ label: 'V0.3.0 downloaded', percent: 100 });
    expect(v.install).toBe('lit');
    expect(v.enter).toBe('dim');
  });

  it('lights Enter and warns when a match is waiting to be resumed', () => {
    const v = launcherView(input({ update: { state: 'ready', version: '0.3.0' }, resumable: true }));
    expect(v.load.label).toBe('Ready');
    expect(v.update).toEqual({ label: 'Match in progress. Update after your match.', percent: 100 });
    expect(v.install).toBe('lit');
    expect(v.enter).toBe('lit');
  });

  it('keeps Enter lit once latched', () => {
    const v = launcherView(input({ update: { state: 'ready', version: '0.3.0' }, enterLatched: true }));
    expect(v.load.label).toBe('Ready');
    expect(v.update).toEqual({ label: 'V0.3.0 downloaded', percent: 100 });
    expect(v.install).toBe('lit');
    expect(v.enter).toBe('lit');
  });
});

describe('launcherView install states', () => {
  it('shows Installing with an indeterminate bar and no buttons lit', () => {
    const v = launcherView(
      input({ load: notLoaded, installing: true, update: { state: 'ready', version: '0.3.0' }, enterLatched: true }),
    );
    expect(v.load).toEqual({ label: 'Loading', percent: 0, tryAgain: false });
    expect(v.update).toEqual({ label: 'Installing V0.3.0', percent: null });
    expect(v.install).toBe('hidden');
    expect(v.enter).toBe('dim');
  });

  it('lets the player in when the install could not start', () => {
    const v = launcherView(input({ installFailed: true, update: { state: 'ready', version: '0.3.0' } }));
    expect(v.load.label).toBe('Ready');
    expect(v.update).toEqual({ label: 'The update could not start. You can play now.', percent: null });
    expect(v.install).toBe('hidden');
    expect(v.enter).toBe('lit');
  });

  it('confirms a finished install on the first launch', () => {
    for (const state of ['current', 'off', 'error', 'checking'] as const) {
      const v = launcherView(input({ justInstalled: '0.3.0', update: { state } }));
      expect(v.update).toEqual({ label: 'V0.3.0 complete', percent: 100 });
      expect(v.install).toBe('hidden');
    }
    const v = launcherView(input({ justInstalled: '0.3.0', update: { state: 'current' } }));
    expect(v.load.label).toBe('Ready');
    expect(v.enter).toBe('lit');
  });

  it('lets a newer download win over the install confirmation', () => {
    const update = { state: 'downloading' as const, percent: 10, version: '0.3.1' };
    const moving = launcherView(input({ justInstalled: '0.3.0', update: { ...update, percentMovedAt: 100000 } }));
    expect(moving.update).toEqual({ label: 'Downloading V0.3.1', percent: 10 });
    expect(moving.install).toBe('dim');
    expect(moving.enter).toBe('dim');
    const stalled = launcherView(input({ justInstalled: '0.3.0', update: { ...update, percentMovedAt: 100000 - 45000 } }));
    expect(stalled.update?.label).toBe('Downloading V0.3.1');
    expect(stalled.enter).toBe('lit');
  });

  it('renders a missing version without the word null', () => {
    const v = launcherView(input({ update: { state: 'downloading', version: null, percent: 5 } }));
    expect(v.update?.label).toBe('Downloading');
    const r = launcherView(input({ update: { state: 'ready', version: null } }));
    expect(r.update?.label).toBe('Update downloaded');
    const i = launcherView(input({ installing: true, update: { state: 'ready', version: null } }));
    expect(i.update?.label).toBe('Installing');
    const c = launcherView(input({ justInstalled: '', update: { state: 'current' } }));
    expect(c.update?.label ?? '').not.toContain('null');
  });

  it('clamps the download percent to an integer 0 to 100', () => {
    for (const percent of [250, -4, NaN, 33.7]) {
      const v = launcherView(input({ update: { state: 'downloading', version: '0.3.0', percent } }));
      const p = v.update?.percent as number;
      expect(Number.isInteger(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
  });
});

describe('launcherView failures', () => {
  it('reports a failed load with Try again and a dim Enter', () => {
    const v = launcherView(input({ load: { failed: true, loaded: false, done: 50, total: 100 } }));
    expect(v.load).toEqual({ label: 'The game did not load.', percent: 0, tryAgain: true });
    expect(v.enter).toBe('dim');
    expect(v.update).toBeNull();
    expect(v.install).toBe('hidden');
  });

  it('still follows the update state when the load failed', () => {
    const v = launcherView(
      input({ load: { failed: true, loaded: false }, update: { state: 'ready', version: '0.3.0' } }),
    );
    expect(v.load.tryAgain).toBe(true);
    expect(v.update).toEqual({ label: 'V0.3.0 downloaded', percent: 100 });
    expect(v.install).toBe('lit');
    expect(v.enter).toBe('dim');
  });

  it('treats 60000 ms without progress as a failed load', () => {
    const ok = launcherView(input({ load: { ...notLoaded, done: 10, total: 100, lastProgressAt: 100000 - 59999 } }));
    expect(ok.load.tryAgain).toBe(false);
    const v = launcherView(input({ load: { ...notLoaded, done: 10, total: 100, lastProgressAt: 100000 - 60000 } }));
    expect(v.load).toEqual({ label: 'The game did not load.', percent: 0, tryAgain: true });
    expect(v.enter).toBe('dim');
  });

  it('fails safe when lastProgressAt is not a usable number', () => {
    for (const lastProgressAt of [NaN, undefined as unknown as number]) {
      const v = launcherView(input({ load: { ...notLoaded, done: 10, total: 100, lastProgressAt } }));
      expect(v.load).toEqual({ label: 'The game did not load.', percent: 0, tryAgain: true });
      expect(v.enter).toBe('dim');
    }
  });

  it('reports the failure when loaded and failed are both true', () => {
    const v = launcherView(input({ load: { loaded: true, failed: true } }));
    expect(v.load).toEqual({ label: 'The game did not load.', percent: 0, tryAgain: true });
    expect(v.enter).toBe('dim');
  });

  it('keeps Enter dim after a failed load even if latched', () => {
    const v = launcherView(input({ load: { failed: true, loaded: false }, enterLatched: true }));
    expect(v.load.tryAgain).toBe(true);
    expect(v.enter).toBe('dim');
  });
});
