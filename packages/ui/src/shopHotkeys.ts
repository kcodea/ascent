/**
 * THE SHOP KEYS (owner 2026-12-16; R-SHOP-KEYS-01): one key refreshes the Shop, one upgrades it. R and T by default,
 * rebindable in Settings like every other key (keybinds.ts, R-SETTINGS-KEYBINDS-01).
 *
 * A KEY PRESS IS A PRESS OF THE BUTTON. It clicks the board's own Refresh / Upgrade button, and only when a pointer click
 * on that button could land: the button is enabled, and it is the topmost thing somewhere on its own face. So the
 * cost, the turn clock, the Refresh cooldown, the press effect, the Tutorial's gate and the viewer guard are the
 * button's own, and anything laid over the Shop (Settings, the Compendium, a Discover, the curtain, the veil of a card
 * being dragged) stops the key exactly as it stops the mouse. Never dispatch `roll` / `upgrade` from here.
 *
 * It also stands down while typing, while a Settings key button waits for a key, and while the player is aiming (a hero
 * power, an Equipment or a card's target): there the next input belongs to the aim. A held key presses once.
 */
import { typingTarget } from './compendiumHotkey';
import { keyCaptureActive, matchesAction, type KeyActionId } from './keybinds/keybinds';
import { elementAtPoint, readRect } from './layoutRead';
import { useGame } from './store';

/** Each shop key and the board button it presses. */
const SHOP_KEYS: readonly { id: KeyActionId; button: string }[] = [
  { id: 'shopRefresh', button: '.rfbwrap' },
  { id: 'shopUpgrade', button: '.tvbwrap' },
];

/** Where on the button's box to test, centre first. Nine points, so a small panel over its middle (the chat, the dev
 *  perf HUD) does not stop the key, while anything that covers the Shop covers them all. */
const PROBES: readonly (readonly [number, number])[] = [
  [0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85],
];

/** Could a pointer click reach the button? Runs once per key press. */
function clickLands(btn: HTMLButtonElement): boolean {
  if (btn.disabled) return false;
  const r = readRect(btn);
  return PROBES.some(([x, y]) => btn.contains(elementAtPoint(r.left + r.width * x, r.top + r.height * y)));
}

export function onShopKey(e: KeyboardEvent): void {
  const hit = SHOP_KEYS.find((k) => matchesAction(k.id, e));
  if (!hit || e.defaultPrevented || keyCaptureActive()) return;
  if (typingTarget(e.target) || typingTarget(document.activeElement)) return;
  const btn = document.querySelector<HTMLButtonElement>(hit.button);
  if (!btn) return;
  const st = useGame.getState();
  if (st.heroArmed || st.equipArmed || st.run.pendingTarget) return;
  if (!clickLands(btn)) return;
  e.preventDefault();
  if (!e.repeat) btn.click();
}

export function installShopHotkeys(): () => void {
  window.addEventListener('keydown', onShopKey);
  return () => window.removeEventListener('keydown', onShopKey);
}
