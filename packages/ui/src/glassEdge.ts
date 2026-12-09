import { stageHost } from './stage';

/**
 * GLASS EDGE (spike 2026-12-09, owner's Figma Glass settings: Refraction 78, Depth 66, Dispersion 100, Frost 0,
 * Splay 82). The oval minion's art is drawn a second time, only in the band inside the ring (`.artwarp` in
 * styles.css), and that copy is run through this filter, which bends it toward the rim.
 *
 *   refraction  the picture in the band is pulled in toward the ring, more the closer it gets (the pull is read from
 *               /frames/minion/refract.png, built by scripts/build-glass-map.mjs)
 *   dispersion  red, green and blue are bent by slightly different amounts, so edges in the art split into faint
 *               colour fringes near the ring
 *   frost       none: nothing is blurred
 *
 * ONE shared filter for every minion. It is sized in fractions of the element it is applied to, so it fits a card of
 * any size. Static: the copy never changes, so the browser draws it once per card and reuses it.
 */
export const GLASS_EDGE = {
  /** How far the picture is pulled at the ring, as a share of the art window. */
  refraction: 0.16,
  /** How much further blue bends than green, and green than red (0 = no colour fringe). */
  dispersion: 0.3,
} as const;

const ID = 'glass-edge';

/** The filter's SVG markup. Pure, so it can be tested directly. */
export function glassEdgeMarkup(): string {
  const { refraction: s, dispersion: d } = GLASS_EDGE;
  const pass = (scale: number, keep: string, name: string): string =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale.toFixed(4)}" xChannelSelector="R" yChannelSelector="G"/>`
    + `<feColorMatrix type="matrix" values="${keep}" result="${name}"/>`;
  return `<filter id="${ID}" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">`
    + `<feImage href="/frames/minion/refract.png" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>`
    + pass(s * (1 - d), '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'r')
    + pass(s, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'g')
    + pass(s * (1 + d), '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'b')
    + `<feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>`
    + `<feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>`
    + `</filter>`;
}

let svg: SVGSVGElement | null = null;

/** The `filter` value for the glass-edge copy of a minion's art, building the shared filter on first use. */
export function glassEdgeFilter(): string {
  if (typeof document !== 'undefined' && (svg === null || !svg.isConnected)) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    // pinned to the corner so a 0x0 svg at the end of the stage can never lengthen the page (see cardNameFilter.ts)
    svg.style.position = 'fixed';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.overflow = 'hidden';
    svg.style.pointerEvents = 'none';
    svg.innerHTML = `<defs>${glassEdgeMarkup()}</defs>`;
    stageHost().appendChild(svg);
  }
  return `url(#${ID})`;
}
