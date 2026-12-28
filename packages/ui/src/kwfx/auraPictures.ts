/**
 * WHICH PICTURE EACH KEYWORD AURA CAN SHOW (R-FX-AURA-SEEN-01).
 *
 * A picture that has loaded is not yet a picture that draws. `onload` only says the file arrived and its header reads. If the browser
 * then cannot decode the frames, the card's background is simply empty: no error, nothing in a log, and the player sees no Rise at all.
 * So each moving picture is decoded and drawn once, very small, and looked at. If nothing is there, the aura shows its still.
 *
 * `decode()` alone is not proof: Chromium resolves it for a file whose frames are damaged, and then draws nothing. And a browser keeps a
 * bad picture under its address, so a new try must use a new address (`?again=N`), and the card must then show that one (`source`).
 *
 * It is looked at again later, because either answer can change: a decode that failed once can work the next time, and one that worked
 * can stop. All of it happens off the play path (idle time, one picture a turn). The browser and the clock come in as `deps`, so the
 * tests need neither.
 */

/** What an aura can show. `live`: its pictures are not usable at all, so it renders its authored markup, as before they load. */
export type AuraPicture = 'live' | 'moving' | 'still';
/** Why a moving picture is not used: the file did not come, its frames did not decode, or they decoded to nothing. */
export type AuraFault = 'load' | 'decode' | 'blank';

export interface PictureDeps<Img> {
  /** Load a picture. Rejects if it cannot be fetched. */
  open(src: string): Promise<Img>;
  /** Does it decode and draw anything? A reason if not. Null too when this browser gives no way to look. */
  fault(img: Img): Promise<'decode' | 'blank' | null>;
  /** Run `fn` in idle time, `ms` from now or later. */
  later(fn: () => void, ms: number): void;
  /** The pictures in use changed. */
  changed(): void;
  /** The first fault of the session. */
  report(id: string, fault: AuraFault, when: 'load' | 'recheck'): void;
}
export const RECHECK = { /** While something is not drawing: doubled each time, up to `good`. */ bad: 30_000, /** While all is well. */ good: 300_000 } as const;

/** `rise-blue` is Rise: the colours of an aura stand or fall together. */
const familyOf = (id: string): string => id.split('-')[0]!;

export class AuraPictures<Img> {
  private readonly shown = new Map<string, AuraPicture>();
  /** Held for the page's life, so the browser keeps them in memory. */
  private readonly moving = new Map<string, Img>();
  private readonly stills = new Map<string, Img>();
  private readonly faults = new Map<string, AuraFault>();
  private readonly from = new Map<string, string>();
  private tries = 0;
  private wait: number = RECHECK.bad;
  private told = false;

  constructor(private readonly ids: readonly string[], private readonly base: string, private readonly deps: PictureDeps<Img>) {}

  of(family: string): AuraPicture { return this.shown.get(family) ?? 'live'; }

  /** The address of a moving picture that only drew from a new one. Undefined: the usual address is fine. */
  source(id: string): string | undefined { return this.from.get(id); }

  /** Load them all, look at each, then show what can be shown. */
  async load(): Promise<void> {
    await Promise.all(this.ids.map(async (id) => {
      await Promise.all([this.openMoving(id), this.openStill(id)]);
    }));
    for (const id of this.ids) await this.look(id, 'load');
    this.settle();
    this.next();
  }

  private async openMoving(id: string, again = ''): Promise<void> {
    const src = `${this.base}${id}.avif${again}`;
    this.moving.delete(id);
    if (again) this.from.set(id, src);
    try { this.moving.set(id, await this.deps.open(src)); } catch { /* `look` sees that it is not there */ }
  }
  private async openStill(id: string): Promise<void> {
    try { this.stills.set(id, await this.deps.open(`${this.base}${id}-still.webp`)); } catch { /* tried again at the next look */ }
  }
  private async faultOf(id: string): Promise<AuraFault | null> {
    const img = this.moving.get(id);
    return img === undefined ? 'load' : this.deps.fault(img);
  }

  /** Look at one picture. One bad answer is not enough: it is fetched from a new address and looked at again first. */
  private async look(id: string, when: 'load' | 'recheck'): Promise<void> {
    let fault = await this.faultOf(id);
    if (fault) { await this.openMoving(id, `?again=${++this.tries}`); fault = await this.faultOf(id); }
    if (!fault) { this.faults.delete(id); return; }
    this.faults.set(id, fault);
    if (this.told) return;
    this.told = true;
    this.deps.report(id, fault, when);
  }

  private settle(): void {
    let changed = false;
    for (const family of new Set(this.ids.map(familyOf))) {
      const own = this.ids.filter((id) => familyOf(id) === family);
      const to: AuraPicture = !own.every((id) => this.stills.has(id)) ? 'live' : own.some((id) => this.faults.has(id)) ? 'still' : 'moving';
      if (this.of(family) !== to) { this.shown.set(family, to); changed = true; }
    }
    if (changed) this.deps.changed();
  }

  private next(): void {
    const ok = this.faults.size === 0 && this.stills.size === this.ids.length;
    this.deps.later(() => this.recheck(0), ok ? RECHECK.good : this.wait);
    this.wait = ok ? RECHECK.bad : Math.min(RECHECK.good, this.wait * 2);
  }
  /** One picture a turn, so no single moment carries them all. */
  private recheck(i: number): void {
    const id = this.ids[i];
    if (id === undefined) { this.settle(); this.next(); return; }
    void (async () => {
      if (!this.stills.has(id)) await this.openStill(id);
      await this.look(id, 'recheck');
      this.deps.later(() => this.recheck(i + 1), 0);
    })();
  }
}

const LOOK_AT = 32;
/** A decoded aura covers a good part of its box. A handful of faint pixels is not a picture. */
const SEEN_ALPHA = 8, SEEN_MIN = 12;
let pad: CanvasRenderingContext2D | null = null;
/** Decode it, draw it `LOOK_AT` px wide and count what shows. */
export async function pictureFault(img: HTMLImageElement): Promise<'decode' | 'blank' | null> {
  try { await img.decode(); } catch { return 'decode'; }
  try {
    pad ??= Object.assign(document.createElement('canvas'), { width: LOOK_AT, height: LOOK_AT }).getContext('2d', { willReadFrequently: true });
    if (!pad) return null;
    pad.clearRect(0, 0, LOOK_AT, LOOK_AT);
    pad.drawImage(img, 0, 0, LOOK_AT, LOOK_AT);
    const { data } = pad.getImageData(0, 0, LOOK_AT, LOOK_AT);
    let seen = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > SEEN_ALPHA) seen++;
    return seen >= SEEN_MIN ? null : 'blank';
  } catch { return null; } // no way to look here: that is not the picture's fault
}
