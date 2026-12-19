// @vitest-environment jsdom
/**
 * R-RUNE-RACK-HOVER-01 (owner report 2026-12-02: "a spectator mousing over runes for the player not getting proper
 * tooltips").
 *
 * The tip's TEXT was never the problem: the watch screen's run is the watched player's (their projection, JSON over the
 * wire), and the rune tip reads it exactly as the player's own rack does. Pinned below so it stays that way.
 *
 * What broke was REACHING the tip. Since the Shop took the combat z-order (2026-12-02), the warband row (z1, the whole
 * board wide) sat over the hero cluster (z0) and its empty box swallowed the pointer over the rune nodes and the top of
 * the power button: a spectator's hover (and the player's) opened nothing. And the watched player's own hover, mirrored
 * onto the spectator's screen as `.tt-on` (spectatorHover.ts), never lifted the bar the way a real `:hover` does, so
 * that tip opened UNDER the shop and the warband. jsdom does not lay out or stack, so the CSS contract is pinned here;
 * the live check (elementFromPoint on each rune node, computed z-index with a mirrored hover) is in the PR notes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRun, type RunState } from '@game/sim';
import { runeTipLines } from '../runeTipBody';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const sp = await import('./spectate');
const sv = await import('./spectatorView');
const hover = await import('./spectatorHover');
const { useGame } = await import('../store');

const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');
/** The declarations of the rule whose selector is exactly `selector` (all of them, joined). */
const decls = (selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...css.matchAll(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, 'gm'))].map((m) => m[1]).join(';');
};

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 0; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  sp.installSpectateIo({ latestFrames: vi.fn(async () => []), requestKey: vi.fn(), loadRounds: vi.fn(), lobbyFor: vi.fn(() => undefined) });
});
afterEach(() => {
  hover.setSpectatorHover(null);
  sp.liveSync(null);
  sp.resetSpectate();
  sp.installSpectateIo(null);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('R-RUNE-RACK-HOVER-01: a spectator reads the watched player\'s rune tips', () => {
  it('the Shop warband row lets the pointer through its empty box to the rune nodes; its minions still take it', () => {
    expect(decls('.app:not(.combat) .row.warband')).toMatch(/pointer-events:\s*none/);
    // The children come back at zero weight, so a child's own pointer-events rule still decides for it.
    expect(decls(':where(.app:not(.combat) .row.warband) > *')).toMatch(/pointer-events:\s*auto/);
  });

  it('a rune node or power lit by the mirrored hover (`.tt-on`) lifts the bar and the rack like a real hover', () => {
    const lift = ':has(.heropanel:hover, .heropanel.tt-on, .questbadge:hover, .questbadge.tt-on, .buffsopen)';
    expect(decls(`.statusbar:where(${lift})`)).toMatch(/z-index:\s*41/);
    expect(decls(`:where(body:has(.app.combat.staged)) .statusbar:where(${lift})`)).toMatch(/z-index:\s*41/);
    expect(decls('.questbadges:has(.questbadge:hover, .questbadge.tt-on)')).toMatch(/z-index:\s*62/);
    expect(decls('.questbadges .questbadge:hover, .questbadges .questbadge.tt-on')).toMatch(/z-index:\s*10/);
  });

  it('the watch screen\'s run prints each rune tip exactly as the player\'s own rack does, current values included', () => {
    const r0 = createRun(7, 'indy');
    const player: RunState = {
      ...r0, phase: 'recruit', wave: 5, ownedRunes: ['rune_wild_hunt', 'rune_baller'],
      questFlags: { ...(r0.questFlags ?? {}), runeWildHunt: 2 }, runeWildHuntGrown: 6, runeBaller: { sales: 3, step: 1 },
    } as RunState;
    sp.liveSync('g-rune');
    const view = JSON.parse(JSON.stringify(sv.projectSpectatorView(player))) as ReturnType<typeof sv.projectSpectatorView>;
    sp.receiveSpectate({ kind: 'key', seat: 'p1', seq: 10, round: 5, view, m: 'g-rune' });
    const watched = useGame.getState().run;
    expect(watched.runId).toBe('spectate:g-rune:p1');
    for (const id of ['rune_wild_hunt', 'rune_baller']) expect(runeTipLines(id, { run: watched })).toEqual(runeTipLines(id, { run: player }));
    expect(runeTipLines('rune_wild_hunt', { run: watched })!.text).toContain('+8 Attack'); // the grown value, not the base +2
  });

  it('the player hovering a rune lights that rune node on the spectator\'s screen (the class the lift rules read)', () => {
    const badge = document.createElement('div');
    badge.className = 'questbadge runebadge';
    badge.setAttribute('data-spec', 'rune:0:rune_wild_hunt');
    document.body.appendChild(badge);
    hover.setSpectatorHover('s:rune:0:rune_wild_hunt');
    expect(badge.classList.contains('tt-on')).toBe(true);
  });
});
