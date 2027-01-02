// @vitest-environment jsdom
/**
 * EVERY MODE ON THE DOCKED RAIL (owner 2026-10-31: "I think we should move all modes to this rail type. 1v1, even 3 and 4
 * player group games"; R-RAIL-DOCKED-ALLMODES-01). The rendered half, with the board's anchors fixed (jsdom has no
 * layout, so the measuring hook is replaced by the pure layout over a 1080p board):
 *  - Versus 1v1: two slices (you and the opponent), no separate opponent block, the opponent's state on its slice;
 *  - Versus Group: one slice per player with their state;
 *  - Versus Duos: the slices grouped per team (one plate each), the team's Health on BOTH its slices, ONE placement box
 *    per team spanning the pair, the teammate's slice distinct and a click on it opens their board; a seat's fight log
 *    names the TEAM it fought (R-DUOS-RAIL-TEAM-02).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createLobbyRun, VERSUS_CAP_LIFT, type RunState } from '@game/sim';
import { hoverHeld } from './lobbyScoutHover.testkit';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

vi.mock('./useDockedRail', async () => {
  const { dockedLayout, DOCK_DEFAULTS } = await import('./lobbyRailDockedLayout');
  const A = {
    refresh: { left: 1437, top: 134, right: 1700, bottom: 246 },
    gem: { left: 1517, top: 382, right: 1669, bottom: 548 },
    gold: { left: 1535, top: 662, right: 1648, bottom: 775 },
    view: { left: 0, top: 0, right: 1920, bottom: 1080 },
  };
  return {
    useDockedRail: (on: boolean, _ref: unknown, live: string[], dead: string[], _cfg: unknown, _paused: boolean, teamOf?: number[], teamLead?: boolean) =>
      (on ? dockedLayout(A, live, dead, DOCK_DEFAULTS, teamOf, teamLead) : null),
  };
});
const enterTeammateView = vi.fn();
vi.mock('./versus/teammateView', async (orig) => ({ ...(await orig<typeof import('./versus/teammateView')>()), enterTeammateView: () => enterTeammateView() }));

const { mount } = await import('./renderedText.mount');
const { LobbyPanel } = await import('./LobbyPanel');
const { useGame } = await import('./store');
const { useVersus } = await import('./versus/versusStore');
const { setIdentity } = await import('./identity');
const { setSliceLabel } = await import('./lobbyRailVariant');
const { railHeroName } = await import('./railHeroName');
type Mounted = Awaited<ReturnType<typeof mount>>;

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; useVersus.setState({ match: null }); setIdentity(null); enterTeammateView.mockClear(); });

const versusRun = (n: number): RunState => {
  const base = createLobbyRun(4242, 'warden');
  // A Versus view's rules carry the Versus cap lift (round 12), as `versusLobby` / `versusGroupLobby` build them (R-LOSS-CAP-LIFT-01).
  return { ...base, mode: 'versus', wave: 3, lobby: { ...base.lobby!, round: 3, rules: { ...base.lobby!.rules, capLift: VERSUS_CAP_LIFT }, seats: base.lobby!.seats.slice(0, n) } } as RunState;
};
const seat = (seat: string, p: Record<string, unknown> = {}) => ({ seat, userId: seat === 'p1' ? 'me' : seat, name: seat, health: 30, armor: 0, hero: null, locked: false, ready: false, intro: false, auto: false, missed: 0, eliminatedRound: null, outReason: null, placement: null, ...p });
const show = (run: RunState, match: unknown): HTMLElement => {
  setIdentity({ userId: 'me' } as never);
  act(() => { useGame.setState({ run }); useVersus.setState({ match: match as never }); });
  ui = mount(<LobbyPanel lobby={run.lobby!} />);
  return ui.container;
};
const slices = (c: HTMLElement): HTMLElement[] => [...c.querySelectorAll<HTMLElement>('.lobbyrail.lrv-docked .lobbyseat[data-seat]')];

describe('the Docked rail in every mode', () => {
  it('Versus 1v1: you and the opponent as two slices on the rail, no opponent block; their state on their slice', () => {
    const c = show(versusRun(2), {
      phase: 'shop', round: 3, p1_user: 'me', p2_user: 'them', paused_seat: null,
      p1_locked: false, p2_locked: true, p1_ready: false, p2_ready: false, p1_auto: false, p2_auto: false,
    });
    expect(document.querySelector('.vsfoe')).toBeNull();
    const s = slices(c);
    expect(s.map((x) => x.dataset.seat)).toEqual(expect.arrayContaining(['s0', 's1']));
    expect(s).toHaveLength(2);
    expect(c.querySelector('.lobbyseat.you[data-seat="s0"]')).not.toBeNull();
    expect(c.querySelector('[data-seat="s1"] .lrv-status')?.textContent).toBe('Locked in');
    expect(c.querySelector('[data-seat="s0"] .lrv-status')).toBeNull(); // yours is on your gem
    // The round slice ties into Refresh like a lobby game's: the round and the max damage.
    expect(c.querySelector('.lobbyrailhead.lrv-docked .lobbyround')?.textContent).toBe('Round 3');
    expect(c.querySelector('.lobbyrailhead.lrv-docked .lobbymax')?.textContent).toBe('Max dmg 5');
    // Each slice has its own Health bar.
    expect(c.querySelectorAll('.lobbyseat .lrv-bar')).toHaveLength(2);
    // THE SHIPPED LOOK (owner 2026-10-31, "this is perfect"): each slice carries its hero's name.
    expect(c.querySelectorAll('.lrv-name')).toHaveLength(2);
    expect(c.querySelectorAll('.lrv-tileart .lobbyface')).toHaveLength(2);
    // The next foe's chip wears the white VS, and nothing else (owner 2027-01-01).
    expect(c.querySelector('[data-seat="s1"] .lrv-vs > img')?.getAttribute('src')).toContain('medallions/mode-versus-white.webp');
    expect(c.querySelector('[data-seat="s1"] .lrv-vs svg')).toBeNull();
  });

  it.each([3, 4])('Versus Group of %i: one slice per player, each with their state', (n) => {
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'group' }, seats: Array.from({ length: n }, (_, i) => seat(`p${i + 1}`, { locked: i === n - 1 })) };
    const c = show(versusRun(n), { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw } });
    expect(document.querySelector('.vsfoe')).toBeNull();
    expect(slices(c)).toHaveLength(n);
    expect(c.querySelector(`[data-seat="s${n - 1}"] .lrv-status`)?.textContent).toBe('Locked in');
    expect(c.querySelectorAll('.lrv-team')).toHaveLength(0);
  });

  it('a fallen seat wears the painted Echo medallion over its portrait, not the flat skull glyph (owner 2026-11-03)', () => {
    const seats = [seat('p1'), seat('p2'), seat('p3', { health: 0, eliminatedRound: 2, placement: 3 })];
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'group' }, seats };
    const run = versusRun(3);
    const lobby = { ...run.lobby!, seats: run.lobby!.seats.map((s, i) => (i === 2 ? { ...s, alive: false, resolve: 0, placement: 3, eliminatedRound: 2 } : s)) };
    const c = show({ ...run, lobby } as RunState, { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw } });
    const marks = [...c.querySelectorAll<HTMLElement>('.lobbyseat.dead .lrv-skull')];
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) {
      expect(m.querySelector('img')?.getAttribute('src')).toMatch(/medallions\/echo\.webp$/);
      expect(m.querySelector('svg')).toBeNull();
    }
  });

  it('a seat with Armor wears the painted silver shield medallion beside its number, not the flat shield glyph (owner 2026-11-03)', () => {
    const seats = [seat('p1'), seat('p2'), seat('p3')];
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'group' }, seats };
    const run = versusRun(3);
    const lobby = { ...run.lobby!, seats: run.lobby!.seats.map((s, i) => (i === 1 ? { ...s, armor: 5 } : s)) };
    const c = show({ ...run, lobby } as RunState, { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw } });
    const arm = c.querySelector('[data-seat="s1"] .lrv-hpn-arm');
    expect(arm?.textContent).toBe('5');
    expect(arm?.querySelector('img.armormedal')?.getAttribute('src')).toMatch(/medallions\/armor\.webp$/);
    expect(arm?.querySelector('svg')).toBeNull();
    // Health wears the painted red heart medallion, on the slice and on the Max dmg chip (owner 2026-11-03).
    const hp = c.querySelector('[data-seat="s1"] .lrv-hpn-hp');
    expect(hp?.querySelector('img.healthmedal')?.getAttribute('src')).toMatch(/medallions\/health\.webp$/);
    expect(hp?.querySelector('svg')).toBeNull();
    expect(c.querySelector('.lobbymax img.healthmedal')).not.toBeNull();
  });

  it('Versus Duos: slices grouped per team, Health on both teammates, one place per team, the teammate distinct; clicking them opens their board', () => {
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'duos' }, seats: ['p1', 'p2', 'p3', 'p4'].map((x) => seat(x)) };
    const c = show(versusRun(4), { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw, duos: { team: 'a', mate: 'p2', first: { a: 'p1', b: 'p3' } } } });
    expect(slices(c)).toHaveLength(4);
    const teams = [...c.querySelectorAll<HTMLElement>('.lrv-team')];
    expect(teams).toHaveLength(2);
    expect(teams.filter((t) => t.classList.contains('you'))).toHaveLength(1);
    // The shared pool on BOTH teammates (owner 2026-11-01: "health should show on both heroes in the rail").
    expect(c.querySelectorAll('.lobbyseat .lrv-bar')).toHaveLength(4);
    expect(slices(c).map((x) => !!x.querySelector('.lrv-hpnum'))).toEqual([true, true, true, true]);
    // The placement column is per TEAM: no seat box, one team box per pair, spanning both slices, 1 then 2.
    expect(c.querySelectorAll('.lobbyseat .lrv-rank')).toHaveLength(0);
    const ranks = [...c.querySelectorAll<HTMLElement>('.lrv-teamrank')];
    expect(ranks.map((r) => r.dataset.place)).toEqual(['1', '2']);
    teams.forEach((t, i) => {
      expect(ranks[i]!.style.top).toBe(t.style.top);
      expect(ranks[i]!.style.height).toBe(t.style.height);
    });
    // Teammates sit next to each other, team by team (the stronger team first).
    expect(slices(c).map((x) => Math.floor(Number(x.dataset.seat!.slice(1)) / 2))).toEqual(expect.arrayContaining([0, 1]));
    const order = slices(c).map((x) => Math.floor(Number(x.dataset.seat!.slice(1)) / 2));
    expect(order[0]).toBe(order[1]);
    expect(order[2]).toBe(order[3]);
    const mate = c.querySelector<HTMLElement>('.lobbyseat.mate[data-seat="s1"]')!;
    expect(mate).not.toBeNull();
    act(() => { mate.click(); });
    expect(enterTeammateView).toHaveBeenCalledTimes(1);
    // No old team slots on the Docked rail.
    expect(c.querySelector('.lobbyteamslot')).toBeNull();
  });

  it('Versus Duos: the seat that fights first this round sits on top of its team, you included (R-DUOS-ORDER-01)', () => {
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'duos' }, seats: ['p1', 'p2', 'p3', 'p4'].map((x) => seat(x)) };
    const run = versusRun(4);
    const match = { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw, duos: { team: 'a', mate: 'p2', first: { a: 'p2', b: 'p4' } } } };
    const c = show({ ...run, lobby: { ...run.lobby!, duosFirstIds: ['s1', 's3'] } }, match);
    const ids = slices(c).map((x) => x.dataset.seat!);
    expect(ids.indexOf('s1')).toBeLessThan(ids.indexOf('s0'));
    expect(ids.indexOf('s3')).toBeLessThan(ids.indexOf('s2'));
    expect(Math.abs(ids.indexOf('s1') - ids.indexOf('s0'))).toBe(1); // still side by side
    expect(c.querySelectorAll('.lrv-team')).toHaveLength(2);
    // Your own slice and the teammate's keep their marks wherever the turn puts them.
    expect(c.querySelector('.lobbyseat.you[data-seat="s0"]')).not.toBeNull();
    expect(c.querySelector('.lobbyseat.mate[data-seat="s1"]')).not.toBeNull();
  });

  it("Versus Duos: a seat's fight log names the TEAM it fought, both faces, for the teammate who did not go first too", () => {
    const raw = { phase: 'shop', paused_at: null, paused_seat: null, options: { mode: 'duos' }, seats: ['p1', 'p2', 'p3', 'p4'].map((x) => seat(x)) };
    const run = versusRun(4);
    // Round 2's one team fight: you (s0) went first against s2, and won for 4.
    const lobby = { ...run.lobby!, encounters: [{ round: 2, a: 's0', b: 's2', outcome: 'win' as const, fought: true, damageToA: 0, damageToB: 4 }] };
    const c = show({ ...run, lobby }, { phase: 'shop', round: 3, p1_user: 'me', group: { me: 'p1', raw, duos: { team: 'a', mate: 'p2', first: { a: 'p1', b: 'p3' } } } });
    const [l2, l3] = [lobby.seats[2]!.label, lobby.seats[3]!.label];
    hoverHeld(c.querySelector('.lobbyseat[data-seat="s1"]')!);
    const row = document.body.querySelector('.lobbyscout .lrv-sc-fight')!;
    expect(row).not.toBeNull();
    expect(row.classList.contains('team')).toBe(true);
    expect(row.querySelector('.lrv-sc-vs')?.textContent).toBe(`vs ${l2} + ${l3}`);
    expect(row.querySelectorAll('.lrv-sc-foes .lrv-sc-foe')).toHaveLength(2);
    expect(row.querySelector('.lrv-sc-out')?.textContent).toBe('W');
    expect(row.querySelector('.lrv-sc-dmg')?.textContent).toBe('+4');
  });

  it('an open scout card closes when the pointer moves onto another slice\'s overhang or onto the placement boxes (R-RAIL-DOCKED-HITBOX-01)', () => {
    const c = show(versusRun(4), { phase: 'shop', round: 3, p1_user: 'me', p2_user: 'them', paused_seat: null });
    for (const s of slices(c)) expect(s.querySelectorAll('.lrv-hit')).toHaveLength(1);
    // Slices x 100..300 with their hit layers from 160, 50px a row; the card stands left of them, beside row 1.
    const order = slices(c).map((s) => s.dataset.seat!);
    const at = (el: Element): DOMRect => {
      const row = order.indexOf(el.closest<HTMLElement>('.lobbyseat')?.dataset.seat ?? '');
      if (el.matches('.lobbyscout')) return new DOMRect(-200, 50, 280, 50);
      if (row < 0) return new DOMRect(0, 0, 0, 0);
      return el.matches('.lrv-hit') ? new DOMRect(160, row * 50, 140, 50) : new DOMRect(100, row * 50, 200, 50);
    };
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return at(this); });
    try {
      const move = (x: number, y: number): void => { act(() => { document.body.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y })); }); };
      const open = (): void => { hoverHeld(slices(c)[1]!); expect(document.querySelector('.lobbyscout')).not.toBeNull(); };
      open();
      move(200, 125); // over the rows
      move(120, 75); // its own overhang: the way across to the card
      expect(document.querySelector('.lobbyscout')).not.toBeNull();
      move(120, 175); // another slice's overhang
      expect(document.querySelector('.lobbyscout')).toBeNull();
      open();
      move(310, 75); // the placement boxes
      expect(document.querySelector('.lobbyscout')).toBeNull();
    } finally { spy.mockRestore(); }
  });

  it('the slice label follows Tuner 2 "Slice label" in every mode: player name, hero name, or none', () => {
    const run = versusRun(2);
    const match = { phase: 'shop', round: 3, p1_user: 'me', p2_user: 'them', paused_seat: null };
    try {
      setSliceLabel('hero');
      const c = show(run, match);
      const labels = [...c.querySelectorAll('.lrv-name-t')].map((e) => e.getAttribute('aria-label'));
      expect(labels).toEqual(expect.arrayContaining(run.lobby!.seats.map((x) => railHeroName(x.heroId))));
      // Your slice: the teal edge and YOU under your hero's name (owner 2026-10-31).
      expect(c.querySelector('.lobbyseat.you > .lrv-you')?.textContent).toBe('You');
      expect(c.querySelectorAll('.lrv-you')).toHaveLength(1);
      // The placement box carries its place, so places 1-3 take the podium colours (owner 2026-10-31).
      expect([...c.querySelectorAll('.lrv-rank')].map((e) => e.getAttribute('data-place')).sort()).toEqual(['1', '2']);
      act(() => { setSliceLabel('none'); });
      // No label on any slice; your own keeps its YOU chip (owner 2026-10-31).
      expect(c.querySelectorAll('.lrv-name')).toHaveLength(0);
      expect(c.querySelectorAll('.lobbyseat.you > .lrv-you')).toHaveLength(1);
      act(() => { setSliceLabel('player'); });
      expect([...c.querySelectorAll('.lrv-name-t')].map((e) => e.getAttribute('aria-label'))).toEqual(expect.arrayContaining(run.lobby!.seats.map((x) => x.label)));
    } finally { setSliceLabel('hero'); }
  });

  it('the rail prints each hero\'s SHORT rail name (Keshi, Risen); the scout card keeps the full name (owner 2026-11-02, R-RAIL-HERO-SHORTNAME-01)', () => {
    const base = versusRun(2);
    const seats = base.lobby!.seats.map((x, i) => ({ ...x, heroId: i === 0 ? 'keshi' : 'risen' }));
    const run = { ...base, heroId: 'keshi', lobby: { ...base.lobby!, seats } } as RunState;
    const c = show(run, { phase: 'shop', round: 3, p1_user: 'me', p2_user: 'them', paused_seat: null });
    const labels = [...c.querySelectorAll('.lrv-name-t')].map((e) => e.getAttribute('aria-label'));
    expect(labels).toEqual(expect.arrayContaining(['Keshi', 'Risen']));
    expect(labels).not.toContain('Keshi the Protector');
    expect(labels).not.toContain('Lord of the Risen');
    hoverHeld(c.querySelector('.lobbyseat[data-seat="s1"]')!);
    expect(document.body.querySelector('.lobbyscout')?.textContent).toContain('Lord of the Risen');
  });
});
