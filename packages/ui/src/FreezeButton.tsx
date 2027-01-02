import { memo, useEffect, useRef } from 'react';
import { viewerPress } from './viewerGuard';
import { shopWaits } from './shopWaits';
import { onPressCue } from './pressCue';
import { playDef } from './fx/playDef';
import { playLook, warmLight } from './moveFx/moveFx';
import { publicArt } from './phoneArt';
import { useGemFeel } from './gemFeel/useGemFeel';

const NEXT = ['shop', 'off'] as const;

// Public-folder assets must carry the BASE_URL — itch serves the game from a CDN sub-path, where a
// root-absolute '/frames/…' 404s and the button renders as a broken image. Vite rewrites CSS `url(/…)` to
// relative at build time but CANNOT rewrite JS string literals, so each has to prefix the base itself.
// `publicArt()` (phoneArt.ts) adds it, and on a phone picks the build's smaller copy.

/**
 * The standalone FREEZE toggle — pinned to the board's top-centre (position/scale from the ❄️ dev tuner,
 * `freezeConfig.ts` → `--frz-*`). Layered like the Tavern Up stone so effects can target the GEM alone:
 *   - `.frz-base` (z1) — the bronze diamond with an EMPTY socket — the button's body.
 *   - `.frz-gembox` / `.frz-gem` (z2) — the gem, a small canvas: it slides out under the pointer, sinks on a press, and stays
 *     sunk with its light out while the Shop is frozen (`gemFeel/`, R-GEM-TACTILE-01).
 * `--frz-gem-x/y/s` seat it in the socket.
 *
 * Reducer wiring is unchanged (`{type:'freeze'}` — a toggle); `frozen` just adds `.on` for the frozen tint.
 *
 * Mounted through BOTH phases (owner ask 2026-08-17), like the Tavern Up stone: in combat it's a passive
 * FROZEN INDICATOR — inert, art at full strength, and the tip reads the state instead of offering the action.
 * Leaving it on screen keeps the board's furniture from popping in and out at the phase change, and the frozen
 * state is worth seeing while the fight plays out, since it's what the next shop will open with.
 */
export const FreezeButton = memo(function FreezeButton({
  frozen,
  disabled,
  combat,
  onFreeze,
}: {
  frozen: boolean;
  disabled: boolean;
  /** Combat phase — renders the button inert (a state readout), not a control. */
  combat?: boolean;
  onFreeze: () => void;
}) {
  const wrapRef = useRef<HTMLButtonElement>(null);
  const look = frozen ? 'off' : 'shop';
  const gem = useGemFeel(wrapRef, { look, next: NEXT, enabled: !disabled && !combat, refused: shopWaits });
  /** The press visual: on a click, and on a spectator's replay of one (`pressCue.ts`). */
  const playPress = (): void => {
    gem.tap();
    // Fire the authored 'freeze-blast' FX (built in the FX workbench) from the gem's centre on press (owner
    // ask 2026-08-14 — replaces the earlier impactPulse ring). The gem sits at the button's centre, so the
    // wrap rect gives the origin; both layers anchor to `source`.
    const r = wrapRef.current?.getBoundingClientRect();
    if (r) {
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      playDef('freeze-blast', { source: { x: cx, y: cy }, target: { x: cx, y: cy } });
    }
    // UNFREEZING: the authored 'freeze-break' FX explodes off each iced shop card (owner ask 2026-10-27). The
    // press fires BEFORE the toggle lands, so `frozen` is still true here and the tavern still carries `.frozen`.
    // One play for the whole row, each part on its own card.
    if (frozen) {
      const cards = [...document.querySelectorAll<HTMLElement>('[data-zone="tavern"].frozen .card')];
      playLook('freeze-break', { to: cards.map((card) => ({ x: 0, y: 0, card })) });
    }
  };
  useEffect(() => onPressCue('freeze', playPress));
  const click = (): void => {
    if (viewerPress(wrapRef.current)) return; // a viewer's press does nothing (R-SPECTATE-INERT-01)
    if (!shopWaits()) playPress(); // refused while a choice waits: no ice (R-SHOP-REFUSED-FX-01)
    onFreeze();
  };
  return (
    <button
      ref={wrapRef}
      data-spec="freeze"
      className={`frzwrap${frozen ? ' on' : ''}${combat ? ' combat' : ''}`}
      disabled={disabled || combat}
      onClick={click}
      aria-label={combat
        ? (frozen ? 'Tavern frozen' : 'Tavern not frozen')
        : (frozen ? 'Unfreeze the tavern' : 'Freeze the tavern')}
    >
      <span ref={gem.house} className="gemhouse">
        <img decoding="sync" className="frz-base" src={publicArt(`frames/freeze_base.webp`)} alt="" draggable={false} onLoad={(e) => warmLight(e.currentTarget, 'ice')} />
        <span className="frz-gembox" aria-hidden="true"><canvas ref={gem.canvas} className="frz-gem gemcanvas" data-look={look} /></span>
      </span>
      {/* "Freeze" label pill (owner ask 2026-08-14) — same cream/gold plaque as the Tavern Up tier pill,
          seated near the gem; position/size from the ❄️ tuner via --frz-pill-x/y/s. */}
      <span className="frz-pill hudpill-name" aria-hidden="true">Freeze</span>
      <span className="sbtip frz-tip">
        {combat ? (frozen ? 'Tavern frozen' : 'Tavern not frozen')
          : frozen ? 'Frozen. Click to unfreeze.' : 'Freeze the tavern'}
      </span>
    </button>
  );
});
