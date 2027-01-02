/**
 * THE PACK SHOP, LOADED EARLY (R-PROG-PACK-47, owner 2027-01-01: "Wait, and load early"). While the player is on the menu, on
 * idle time, this asks the server for the packs on offer and fetches the pictures the trip and the shop draw, so pressing Shop
 * seldom has anything left to wait for. Once per account and page load; the press itself still reads the shop afresh.
 *
 * The pictures are fetched one at a time and never decoded or kept here (the browser's own cache holds the files), so this
 * costs a phone no picture memory.
 */
import { publicArt } from '../../phoneArt';
import { PHONE_GPU } from '../../phoneDiag';
import { AETHER_ICON_SRC } from '../AetherIcon';
import { packArtFor } from '../packOpening/packArt';
import { refreshPackShop, useProgression } from '../progressionStore';
import { SHOP_ART } from './shopBackdrop';
import { SHOP_GROMMET_SRC, SHOP_TAG_SRC } from './shopDressing';

/** The menu settles first (its own pictures and page chunks come before ours). */
const SETTLE_MS = 1500;

/** The trip's own land: the parallax layers, or a phone's one flat picture. */
const VISTA = PHONE_GPU ? ['vista-flat.webp', 'vista-doorfill.webp']
  : ['vista-sky.webp', 'vista-far.webp', 'vista-mid.webp', 'vista-shop.webp', 'vista-fore.webp', 'vista-doorfill.webp'];

/** Fetch one picture (a failure is fine: the shop asks for it again). */
const fetchPicture = (src: string): Promise<void> => new Promise((done) => {
  if (typeof Image === 'undefined') { done(); return; }
  const img = new Image();
  img.onload = img.onerror = () => done();
  img.src = src;
});

/** Accounts warmed this page load. */
const warmed = new Set<string>();
export const resetPackShopWarmForTests = (): void => warmed.clear();

async function warm(userId: string, off: () => boolean): Promise<void> {
  const cur = useProgression.getState().packShop;
  if (!cur || cur.userId !== userId) await refreshPackShop();
  const shop = useProgression.getState().packShop?.shop;
  const packs = [...(shop?.offers ?? []), ...(shop?.packs ?? [])].map((p) => packArtFor(p.look)).filter((s): s is string => !!s);
  const room = [...Object.values(SHOP_ART), SHOP_TAG_SRC, SHOP_GROMMET_SRC, AETHER_ICON_SRC];
  for (const src of new Set([...VISTA.map(publicArt), ...room, ...packs])) {
    if (off()) return;
    await fetchPicture(src);
  }
}

/** Load the shop on idle time, once the menu has settled. Returns the cancel (leaving the menu stops it; it starts again next time). */
export function warmPackShopSoon(userId: string): (() => void) | undefined {
  if (warmed.has(userId)) return undefined;
  let off = false, idle = 0;
  const go = (): void => { if (!off) void warm(userId, () => off).then(() => { if (!off) warmed.add(userId); }); };
  const timer = window.setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(go, { timeout: 3000 }); else go();
  }, SETTLE_MS);
  return () => { off = true; window.clearTimeout(timer); if (idle) window.cancelIdleCallback?.(idle); };
}
