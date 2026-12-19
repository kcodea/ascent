import { useEffect, useState } from 'react';
import { isPhone } from '../../deviceClass';

/** COMPACT (phones, short windows): the same test Title.tsx uses for `html[data-ph-compact]`. Re-read on resize and when
 *  the attribute changes (the shell sets it as it mounts). */
export function phCompactNow(): boolean {
  return document.documentElement.hasAttribute('data-ph-compact') || isPhone();
}

export function usePhCompact(): boolean {
  const [c, setC] = useState(phCompactNow);
  useEffect(() => {
    const on = (): void => setC(phCompactNow());
    window.addEventListener('resize', on);
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(on) : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ph-compact'] });
    on();
    return () => { window.removeEventListener('resize', on); mo?.disconnect(); };
  }, []);
  return c;
}
