/**
 * SHOP HITS, on screen (R-FX-SHOP-STRIKE-01). A volley of damage on your own minions looks and sounds in the Shop as it does in a
 * fight: the source's own bound `damage` effect (Fel Spikes' skewers, Gasket's burst), or Red Rake when it has none, and the fight's
 * damage number on every minion it hits. WHEN each part shows is `strikePlan.ts`; the callers own the clock and the Health.
 */
import { standingRect } from '../landingSpot';
import { echoNumberMs } from '../echoSkull/echoTiming';
import { CardFollow } from '../cardFollow';
import { bindingFor, bindingPlayedIds } from '../choreo/bindings';
import type { BeatEnd } from '../drakkoBeat/beatFx';
import { gasketInhale, gasketLand, type GasketBodies } from '../felFire/felFireFx';
import { floatDurations, speedVars, splashImgSrc, splashTilt } from '../floatConfig';
import type { RectLike } from '../fx/boardAnchors';
import { combatAnchorsFromRects } from '../fx/combatAnchors';
import { canPlayDefs, playDef } from '../fx/playDef';
import { shopDestroyGhostOf } from '../fx/shopDestroyFx';
import { shopFxLater } from '../fx/shopFxQueue';
import { playRedRake } from '../redRake/rakeFx';
import { sfx } from '../sfx';
import { stageHost, toStage, xToStage, yToStage } from '../stage';
import { STRIKE } from './strikePlan';
import { volleyScale, volleySpeed } from '../useCombatReplay';

/** Where a minion that already left stood. */
export type LastSlot = (uid: string) => { x: number; y: number; w: number } | undefined;
const live = (uid: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-zone="warband"] [data-uid="${CSS.escape(uid)}"]`);
/** The minion on screen: its card, or the ghost standing in for one that already left the run. */
const bodyOf = (uid: string): HTMLElement | null => live(uid) ?? shopDestroyGhostOf(uid);
function rectOf(uid: string, slot: LastSlot): RectLike | null {
  const el = live(uid) ?? null;
  if (el) return standingRect(el);
  const s = slot(uid); // a ghost mid-pop is shrinking: its slot is where it stood
  if (s) { const h = s.w * 1.3; return { left: s.x - s.w / 2, top: s.y - h / 2, width: s.w, height: h }; }
  return shopDestroyGhostOf(uid)?.getBoundingClientRect() ?? null;
}
const viewport = (): { w: number; h: number } => ({ w: window.innerWidth, h: window.innerHeight });

let passKey = -1;

/** One volley leaves its source now, and lands `travelMs` later. The numbers are not its business (`floatShopDamage`). */
export function playStrikeVolley(v: { sourceUid?: string; cardId: string; hits: readonly string[]; travelMs: number }, slot: LastSlot, speed = 1): void {
  if (v.hits.length === 0) return;
  const s = speed > 0 ? speed : 1, after = (ms: number, fn: () => void): void => { if (ms <= 0) fn(); else shopFxLater(fn, ms / s); };
  const binding = bindingFor(v.cardId, 'damage'), src = v.sourceUid;
  const end = (uid: string): BeatEnd => { const unit = bodyOf(uid), at = slot(uid); return { unit, slot: !unit && at ? { cx: at.x, cy: at.y, w: at.w } : null }; };
  if (!binding) { // no effect of its own: the one effect for damage to your own side (R-FX-RED-RAKE-01)
    if (src !== undefined) playRedRake({ source: { unit: end(src) }, targets: v.hits.map(end), speed: s });
    return;
  }
  if (binding.fanOut === 'pass') { // drawn once, on the source, however many it burns
    if (src === undefined) return;
    const at = rectOf(src, slot), anchors = at && combatAnchorsFromRects({ source: at, target: at, viewport: viewport() });
    if (!anchors) return;
    const play = (b: NonNullable<ReturnType<typeof bindingFor>>): void => { if (canPlayDefs()) for (const id of bindingPlayedIds(b)) playDef(id, anchors, { uids: { source: src, target: src }, gain: b.gain }); };
    const rally = bindingFor(v.cardId, 'rally');
    if (rally) play(rally);
    const key = --passKey, bodies = (): GasketBodies | null => {
      const source = bodyOf(src), hit = new Set(v.hits);
      if (!source) return null;
      const spared = [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] .row .card[data-uid]')].filter((el) => el.dataset.uid !== src && !hit.has(el.dataset.uid!));
      return { source, victims: v.hits.map(bodyOf).filter((el): el is HTMLElement => el !== null), spared };
    };
    if (binding.scene === 'gasket') gasketInhale(key, bodies, v.travelMs / s, s);
    after(v.travelMs, () => { if (binding.scene === 'gasket') gasketLand(key, bodies, s); play(binding); });
    return;
  }
  if (!canPlayDefs()) return;
  if (binding.launchOnDeath) { sfx.felSpikeEcho(); after(v.travelMs, () => sfx.felSpikeEchoLand()); } // one of each per volley, as a fight has it
  const source = src === undefined ? null : rectOf(src, slot);
  v.hits.forEach((uid, index) => {
    const target = rectOf(uid, slot), anchors = target && combatAnchorsFromRects({ source, target, viewport: viewport() });
    if (anchors) playDef(binding.def, anchors, { uids: { source: src ?? null, target: uid }, index, gain: binding.gain, scale: volleyScale(binding.def, v.hits.length), speed: volleySpeed(binding.def, s) });
  });
}

/** The number that killed a minion with an Echo has been read and is gone as its skull takes the card, as in a fight (R-FX-ECHO-SKULL-01). */
export function hurryShopDamage(uid: string): void {
  for (const box of document.querySelectorAll<HTMLElement>('.shopdmg')) {
    if (box.dataset.over === uid) box.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: echoNumberMs(1, false), fill: 'forwards' });
  }
}
let floatId = 0;
/** The fight's damage number, over a minion hit in the Shop. The same element and look as `Recruit`'s combat floats. */
export function floatShopDamage(uid: string, amount: number, slot: LastSlot, speed = 1): void {
  if (amount <= 0 || typeof document === 'undefined') return;
  const r = rectOf(uid, slot);
  if (!r || r.width <= 0) return;
  const box = document.createElement('div'), float = document.createElement('span'), body = document.createElement('span'), splash = document.createElement('img');
  box.className = 'floatanchor shopdmg';
  box.setAttribute('aria-hidden', 'true');
  box.dataset.over = uid;
  for (const [k, val] of Object.entries(speedVars(speed))) box.style.setProperty(k, val);
  Object.assign(box.style, { left: `${xToStage(r.left + r.width / 2)}px`, top: `${yToStage(r.top + r.height / 2)}px`, width: `${toStage(r.width)}px`, height: `${toStage(r.height)}px` });
  float.className = 'float dmg';
  const tilt = splashTilt(`shop${++floatId}`);
  if (tilt) float.style.setProperty('--dmg-splash-rot', tilt);
  body.className = 'dmgbody';
  splash.className = 'dmgsplash';
  splash.src = splashImgSrc();
  splash.alt = '';
  splash.draggable = false;
  splash.decoding = 'sync';
  body.append(splash, `${amount}`);
  float.append(body);
  box.append(float);
  stageHost().append(box);
  // It belongs to its minion: it goes with the card when the row closes up. The follow reads no layout, and one that left keeps its place.
  const follow = CardFollow.of(live(uid)), x0 = follow?.now.x ?? 0, y0 = follow?.now.y ?? 0;
  if (follow) {
    const ride = (): void => {
      if (!box.isConnected || follow.update().gone) return;
      box.style.translate = `${toStage(follow.now.x - x0).toFixed(1)}px ${toStage(follow.now.y - y0).toFixed(1)}px`;
      requestAnimationFrame(ride);
    };
    requestAnimationFrame(ride);
  } else box.animate([{ opacity: 1 }, { opacity: 0 }], { delay: STRIKE.fallen / speed, duration: 140 / speed, fill: 'forwards' }); // its slot is about to be another's
  window.setTimeout(() => box.remove(), floatDurations(speed).floatDur + 60);
}
/** Drop every number at once: the Shop is going away. */
export const clearShopDamage = (): void => { if (typeof document !== 'undefined') document.querySelectorAll('.floatanchor.shopdmg').forEach((n) => n.remove()); };

