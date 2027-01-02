import { memo, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { SYM_KINDS } from './choreo/channels/float';
import { useCombatFx, useShake, type CombatFxStore } from './combatFxStore';
import { splashImgSrc, splashTilt } from './floatConfig';
import { stageHost, toStage, xToStage, yToStage } from './stage';

/**
 * The combat damage numbers, portalled to the stage. They read `combatFxStore` themselves, so a number coming or going
 * re-renders this and never the screen (R-PERF-COMBAT-RENDERS-01). Why they are portalled: the note where `Recruit` mounts it.
 */
export const CombatFloats = memo(function CombatFloats({ fx }: { fx: CombatFxStore }) {
  const floats = useCombatFx(fx, 'floats');
  const deathFloats = useCombatFx(fx, 'deathFloats');
  return createPortal(
    <>
      {floats.map((f) => {
        const sym = SYM_KINDS.has(f.kind);
        const tilt = f.kind === 'dmg' ? splashTilt(String(f.id)) : undefined;
        const splashStyle = tilt ? ({ '--dmg-splash-rot': tilt } as CSSProperties) : undefined;
        return (
          <div
            key={`float-${f.id}`}
            className={`floatanchor${sym ? ' symanchor' : ''}`}
            style={{ ...f.sv, left: xToStage(f.x), top: yToStage(f.y), width: toStage(f.w), height: toStage(f.h) } as CSSProperties}
            aria-hidden="true"
          >
            <span className={`float ${f.kind}${sym ? ' sym' : ''}${f.climb ? ' climb' : ''}`} style={splashStyle}>
              {/* `.dmgbody`: the number + its burst on ONE static box that carries the drop-shadow, so the float's
                  pop / rise / fade (on the span above) moves a rastered shadow instead of re-blurring it every
                  frame (R-PERF-DMG-SHADOW-01). */}
              {f.kind === 'dmg'
                ? <span className="dmgbody"><img className="dmgsplash" src={splashImgSrc(f.atkTier)} alt="" aria-hidden draggable={false} decoding="sync" />{f.text}</span>
                : f.text}
            </span>
          </div>
        );
      })}
      {/* Killing-blow numbers for units that died this beat — never inside the unit (which collapses +
          is removed), so the number reads + lingers at the spot the minion fell. */}
      {deathFloats.map((f) => (
        <div key={`death-${f.id}`} className="deathfloat" style={{ ...f.sv, left: xToStage(f.x), top: yToStage(f.y) } as CSSProperties} aria-hidden="true">
          <span className={`float ${f.kind}`}>
            {f.kind === 'dmg'
              ? <span className="dmgbody"><img className="dmgsplash" src={splashImgSrc(f.atkTier)} alt="" aria-hidden draggable={false} decoding="sync" />{f.text}</span>
              : f.text}
          </span>
        </div>
      ))}
    </>,
    stageHost(),
  );
});

/** The board shake, and the beat mark that runs a beat's effects before its paint (`CombatFxStore.beat`). Draws nothing. */
export const CombatShake = memo(function CombatShake({ fx, app }: { fx: CombatFxStore; app: { readonly current: Element | null } }) {
  useCombatFx(fx, 'beats');
  useShake(fx, 'kill', app);
  useShake(fx, 'crit', app);
  return null;
});
