/**
 * A HERO POWER UNDER GLASS (R-GLASS-TACTILE-01): the power's art is set in a glass dome, and the two rise and sink as one piece. Rendered
 * inside the power's button, before its own art. A passive power is not a button to press, so it has no glass.
 */
import { memo, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { onPressCue } from '../pressCue';
import { paintArc } from './glassDraw';
import { useGlass } from './useGlass';

/** The light turning round a power that is ready. Painted once; the stylesheet turns it. */
const ReadyArc = memo(function ReadyArc() {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { if (ref.current) paintArc(ref.current); }, []);
  return <canvas ref={ref} className="hpb-arc" width={320} height={320} aria-hidden="true" />;
});

export function GlassPower({ button, art, enabled, armed, ready, dull, split, cue, children }: {
  button: RefObject<HTMLButtonElement>;
  art: string;
  enabled: boolean;
  /** Being aimed: it stays pushed in until the aim is over. */
  armed: boolean;
  ready: boolean;
  /** How far the art is turned down, 0 to 1. */
  dull: number;
  /** An Ancient's half (`children`) stands on the art. */
  split: boolean;
  /** It shows a watched player's press of the hero power. */
  cue?: boolean;
  children?: ReactNode;
}) {
  const glass = useGlass(button, { kind: 'hero', art, enabled, held: armed, dull, split });
  const { tap } = glass;
  useEffect(() => (cue ? onPressCue('heroPower', tap) : undefined), [cue, tap]);
  return (
    <>
      {ready && <ReadyArc />}
      <span className="hpb-glass" aria-hidden="true"><canvas ref={glass.canvas} /></span>
      {children && (
        <span className="hpb-ride"><span ref={glass.ride}>{children}<canvas ref={glass.gloss} className="hpb-gloss" aria-hidden="true" /></span></span>
      )}
    </>
  );
}
