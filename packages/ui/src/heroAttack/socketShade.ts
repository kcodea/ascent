/**
 * THE EMPTY SOCKET (moved out of Top Rope, 2026-12-30, when the painted attacks joined it). The board's backdrop paints a
 * pitch-black soft disc under each resting portrait, pinned to the resting spot by design. With the portrait away that disc
 * reads as a hole in the board, so an attack that moves a portrait far switches its disc off until it is home.
 */
/**
 * The backdrop's shades under the two portraits (see the header). The shades are custom properties read by `.boardbg-shade`'s gradients, so an
 * inline override on those elements turns one circle off without touching the others (the hero power's stays). Two style
 * writes per portrait per attack (off, back on), never per frame; every prior inline value is restored exactly.
 */
const SHADE_PROPS = { player: [['--psh-a', '0'], ['--bd-shade-r', '0px']], opp: [['--bd-oshade-r', '0px']] } as const;
export class SocketShade {
  private els: HTMLElement[] | null = null;
  private saved: Map<HTMLElement, Record<string, string>> = new Map();
  private readonly off = { player: false, opp: false };

  constructor(private readonly doc: Document | null) {}

  /** Whether `who`'s shade is switched off right now. */
  hidden(who: 'player' | 'opp'): boolean { return this.off[who]; }

  set(who: 'player' | 'opp', hide: boolean): void {
    if (!this.doc || this.off[who] === hide) return;
    this.off[who] = hide;
    try {
      this.els ??= [...this.doc.querySelectorAll<HTMLElement>('.boardbg-shade')];
      for (const el of this.els) {
        let was = this.saved.get(el);
        if (!was) { was = {}; this.saved.set(el, was); }
        for (const [k, v] of SHADE_PROPS[who]) {
          if (hide) { if (!(k in was)) was[k] = el.style.getPropertyValue(k); el.style.setProperty(k, v); }
          else if (was[k]) el.style.setProperty(k, was[k]!); else el.style.removeProperty(k);
        }
      }
    } catch { /* no DOM here: nothing to hide */ }
  }

  /** Put both shades back exactly (every exit). */
  restore(): void { this.set('player', false); this.set('opp', false); }
}
