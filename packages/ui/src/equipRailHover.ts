import { useEffect, type RefObject } from 'react';

/**
 * THE EQUIPMENT RAIL'S HOVER INTENT (owner report 2026-12-02: "equipment's mouseover to swap between them is weirdly
 * hard to do, it loses its tracking really easily"). R-EQUIP-RAIL-HOVER-01.
 *
 * Why CSS `:hover` alone fails: since the shaped hit layers (R-HIT-SHAPE-01) the slot's box is click-through and only the
 * round art takes the pointer, so the strip between the art and the rail is dead space. The pointer "left" the slot on
 * every trip across, the grace timer ran, and the rail closed under it.
 *
 * So the rail opens the moment the pointer is over ANY live part of the slot (art or rail), and then stays open while the
 * pointer is anywhere inside ONE generous box: the slot and the rail together, plus a margin. That box is measured ONCE
 * when the rail opens (never per frame, CLAUDE.md), in screen space against `clientX/Y` (both screen space, so the scaled
 * stage needs no conversion). Leaving the box closes it after a short grace; coming back inside cancels the close.
 * A press outside closes it at once (touch has no pointer-move after the lift). The open state is a class on the slot,
 * toggled on the element itself, so crossing the rail costs no React render.
 */
export const EQUIP_RAIL_OPEN = 'eqr-open';
const MARGIN = 28; // px of slack around the slot + rail box
const GRACE = 260; // ms outside the box before it closes

export function railKeepsOpen(
  box: { left: number; top: number; right: number; bottom: number },
  x: number,
  y: number,
  margin = MARGIN,
): boolean {
  return x >= box.left - margin && x <= box.right + margin && y >= box.top - margin && y <= box.bottom + margin;
}

export function useEquipRailHover(slotRef: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || !enabled) return;
    let box: { left: number; top: number; right: number; bottom: number } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const close = () => {
      clear();
      box = null;
      slot.classList.remove(EQUIP_RAIL_OPEN);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown, true);
    };
    const onMove = (e: PointerEvent) => {
      if (!box) return;
      if (railKeepsOpen(box, e.clientX, e.clientY)) clear();
      else if (!timer) timer = setTimeout(close, GRACE);
    };
    const onDown = (e: PointerEvent) => { if (!slot.contains(e.target as Node)) close(); };
    const open = () => {
      clear();
      if (box) return;
      if (document.body.classList.contains('dragging')) return;
      slot.classList.add(EQUIP_RAIL_OPEN);
      const s = slot.getBoundingClientRect();
      const rail = slot.querySelector('.equiprail')?.getBoundingClientRect();
      box = rail
        ? { left: Math.min(s.left, rail.left), top: Math.min(s.top, rail.top), right: Math.max(s.right, rail.right + 14), bottom: Math.max(s.bottom, rail.bottom) }
        : { left: s.left, top: s.top, right: s.right, bottom: s.bottom };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerdown', onDown, true);
    };
    slot.addEventListener('pointerover', open);
    return () => {
      slot.removeEventListener('pointerover', open);
      close();
    };
  }, [slotRef, enabled]);
}
