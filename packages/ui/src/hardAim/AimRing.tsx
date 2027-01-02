import { useLayoutEffect, useRef } from 'react';
import { attachAimRing } from './index';
import './hardAim.css';

/** The ring on a minion you can target. It lives inside the card, over its frame and under its Attack, Health and medallion
 *  badges (owner 2027-01-01). Empty, and free, where the pointer itself is not drawn. */
export function AimRing(): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => (ref.current ? attachAimRing(ref.current) : undefined), []);
  return <canvas ref={ref} className="aimring" width={1} height={1} aria-hidden="true" />;
}
