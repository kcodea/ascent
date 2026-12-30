/**
 * MERRIN'S CHARGES (owner balance 2026-12-29: "hero power gains a charge every 10 friendly deaths. (counts progress through
 * combats)"). One running count of friendly deaths across fights and the Shop, kept while Pocket Magic is held. Every
 * 10th banks a CHARGE: one more use of Pocket Magic, at its normal price, kept until used (Darah's Swap charge shape).
 */
import { hasPower } from './heroes';
import type { RunState } from './state';

/** Friendly deaths per Pocket Magic charge. */
export const POCKET_CHARGE_DEATHS = 10;

type PocketRun = Pick<RunState, 'pocketCharges' | 'pocketDeaths'>;

export const pocketCharges = (run: PocketRun): number => Math.max(0, run.pocketCharges ?? 0);

/** `n` friendly minions died (a Shop death as it happens; a fight's total at settle). A no-op without Pocket Magic. */
export function pocketDeaths(state: RunState, n: number): void {
  if (n <= 0 || !hasPower(state, 'pocketMagic')) return;
  const total = (state.pocketDeaths ?? 0) + n;
  state.pocketDeaths = total % POCKET_CHARGE_DEATHS;
  const gained = Math.floor(total / POCKET_CHARGE_DEATHS);
  if (gained > 0) state.pocketCharges = pocketCharges(state) + gained;
}

export function spendPocketCharge(state: RunState): void {
  state.pocketCharges = Math.max(0, pocketCharges(state) - 1);
}

/** The count and the bank as they stand right now; `live` = friendly deaths so far in the fight on screen. */
export function pocketChargeView(run: PocketRun, live = 0): { deaths: number; charges: number } {
  const total = (run.pocketDeaths ?? 0) + Math.max(0, live);
  return { deaths: total % POCKET_CHARGE_DEATHS, charges: pocketCharges(run) + Math.floor(total / POCKET_CHARGE_DEATHS) };
}

/** Pocket Magic uses available now (`own` = the turn's own uses left, plus the charges). Null under 2: no badge. */
export function pocketUsesBadge(run: PocketRun, own: number, live = 0): number | null {
  const uses = own + pocketChargeView(run, live).charges;
  return uses >= 2 ? uses : null;
}

export function pocketChargeText(run: PocketRun, live = 0): string {
  const v = pocketChargeView(run, live);
  return `Every **${POCKET_CHARGE_DEATHS}** friendly deaths, gain a charge (**${POCKET_CHARGE_DEATHS - v.deaths}** more to go, **${v.charges}** banked).`;
}
