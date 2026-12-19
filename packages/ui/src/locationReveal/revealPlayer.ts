/**
 * THE LOCATION REVEAL (owner 2026-11-24): the gate's crystal shatters and its magic carries you to where the game is
 * played. The gate asks for it (`warmLocationReveal` as its doors shut, `playLocationReveal` on the press) and gives it a
 * place in its own layer; hero select, over the same painting blurred, is already behind.
 *
 * TWO VERSIONS of one sequence:
 *  - the full one (revealGl.ts): from the press to the end it IS the picture, doors and crystal included;
 *  - the light one, for phones and machines that cannot draw it: the gate opens its own doors as always, on the painting,
 *    then the name, the line and the parchments fade in. Same words, same sound from the name on.
 * Plain DOM, one rAF loop, no React state: nothing here re-renders the game.
 */
import { locationArt, locationName, POSTER_NAME, posterArt, type LocationDef, type Poster } from './locations';
import { prepareReveal, stageHeight, type PreparedReveal, type RevealGl } from './revealGl';
import { lightCues, loadRevealSound, type RevealSound } from './revealSound';
import { dropAtmosphere, setAtmosphereCovered, syncAtmosphere, warmAtmosphere } from './atmosphereGl';
import { arriveHeroSelect, type ArriveFrom } from './heroArrive';
export type { ArriveFrom } from './heroArrive';
import { A, fitOf, HOLD, L, NAME, outCubic, outroAt, POST, POST_GAP, posterName, posterRest, POSTER_H, POSTER_W, realOf, seg, simEnd, simOf, smoother, START, washAt, washReach } from './revealTimeline';
import './locationReveal.css';



export interface LocationRevealRequest {
  location: LocationDef;
  /** The parchments, in order (`postersFor`). None: a JOURNEY (`JOURNEY_REST`), the travel and the place's name alone. */
  tribes: readonly Poster[];
  /** The screen the leaving wave washes in (default: hero select). Called once, as the wave starts. */
  arrive?: (from: ArriveFrom) => void;
  /** THE LAST FRAME (the post-game screen, postGame.tsx): handed a copy of the place as it was drawn just before it softens for the
   *  wash, with the size it was shown at (css px, centred on the screen), so the screen behind can stand on EXACTLY that picture (the
   *  near pieces sit off their painted places at rest: no flat copy of the painting lines up). Once, in the full version only. */
  keepFrame?: (frame: HTMLCanvasElement, w: number, h: number) => void;
}

interface Warm { id: LocationDef['id']; loc: LocationDef; gl: PreparedReveal | null; sound: RevealSound; art: HTMLImageElement[] }
let warm: Warm | null = null;

const loadLight = (id: LocationDef['id']): RevealSound => loadRevealSound(id, (n) => lightCues(id, n, { name: LIGHT.name, posters: LIGHT.posters, step: LIGHT.step, leave: lightSeconds(n) - LIGHT.fade }));

/** Get a reveal ready (idempotent). `lightOnly`: this one plays the light version whatever the machine can do. Called as the gate's doors meet, so it is whole before the crystal can be pressed. */
export function warmLocationReveal(loc: LocationDef, lightOnly = false): void {
  if (typeof window === 'undefined') return;
  if (warm?.loc === loc) return; // the def itself: Terys Gate's result colours share one id
  dropLocationReveal();
  const light = lightOnly || typeof createImageBitmap !== 'function';
  // The light version's pictures; the full one needs only the blur hero select shows.
  const files = light ? ['flat', 'blur', ...loc.posters.map((t) => `poster-${t}`)] : ['blur'];
  const art = files.map((f) => { const i = new Image(); i.decoding = 'async'; i.src = f.startsWith('poster-') ? posterArt(loc, f) : locationArt(loc.id, f); return i; });
  const w: Warm = { id: loc.id, loc, gl: light ? null : prepareReveal(loc), sound: light ? loadLight(loc.id) : loadRevealSound(loc.id), art };
  warm = w;
  // Hero select's living ground, once the reveal itself is whole (not for a gate that has gone meanwhile).
  void w.gl?.ready.then(() => { if (warm === w) warmAtmosphere(loc); });
}

/** Ends the reveal on screen, if there is one. */
let endNow: (() => void) | null = null;

/** Cut the reveal on screen short: it fades off what is behind it (a live match that ended under it). */
export function stopLocationReveal(): void {
  endNow?.();
}

/** Let go of a reveal that was made ready and will not play (the gate opened quietly). */
export function dropLocationReveal(): void {
  const w = warm;
  warm = null;
  dropAtmosphere();
  if (!w) return;
  w.gl?.drop();
  w.sound.stop();
}

/** The full version once it is ready, or null (the light one) when it is not going to be, or not within `waitMs`. */
export async function readyReveal(loc: LocationDef, lightOnly = false, waitMs = 900): Promise<RevealGl | null> {
  warmLocationReveal(loc, lightOnly);
  const gl = warm?.gl;
  if (!gl) return null;
  return Promise.race([gl.ready, new Promise<null>((res) => { window.setTimeout(() => res(null), waitMs); })]);
}

const el = (tag: string, cls: string, parent: HTMLElement): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};


/** The words over the picture: the name, and the parchments' names. They are placed once and only ever fade. */
function buildWords(root: HTMLElement, r: LocationRevealRequest): { title: HTMLElement; letters: HTMLElement[]; names: HTMLElement[]; layout: (stageH: number, fit: number) => void } {
  const words = el('div', 'lrev-words', root);
  words.setAttribute('aria-hidden', 'true');
  const title = el('div', 'lrev-title', words);
  const letters = [...locationName(r.location)].map((ch) => { const i = el('i', '', title); i.textContent = ch; return i; });
  const n = r.tribes.length;
  const names = r.tribes.map((t) => {
    const e = el('span', 'lrev-tribe', words);
    e.textContent = POSTER_NAME[t] ?? t;
    e.style.setProperty('--c', `var(--t-${t})`);
    return e;
  });
  const layout = (stageH: number, fit: number): void => {
    const u = stageH * fit;
    words.style.setProperty('--lru', `${u}px`);
    names.forEach((e, i) => {
      const p = posterRest(i, n);
      e.style.left = `calc(50% + ${((p.x - Math.sin(p.angle) * 0.2) * u).toFixed(1)}px)`;
      e.style.top = `calc(50% + ${((p.y + (POSTER_H / 2) * 0.985) * u).toFixed(1)}px)`;
      e.style.transform = `translate(-50%, -12%) rotate(${(p.angle * 57.3).toFixed(2)}deg)`;
    });
  };
  // For a screen reader: the place, said once.
  const say = el('div', 'lrev-say', root);
  say.setAttribute('role', 'status');
  say.textContent = r.location.line;
  return { title, letters, names, layout };
}

/** Write the words at sim second `s`. Styles are written only while something of theirs is moving. */
function makeWordsWriter(w: ReturnType<typeof buildWords>, n: number): (s: number) => void {
  const { title, letters, names } = w;
  const mid = (letters.length - 1) / 2;
  const out = outroAt(n);
  let calm = -1;
  const at = names.map((_, i) => posterRest(i, n).at);
  return (s) => {
    const moving = (s > NAME - 0.1 && s < NAME + 1.9) || (s > POST && s < at[n - 1]! + 1.2) || s > out - 0.1;
    const phase = s < NAME ? 0 : s < POST ? 1 : 2;
    if (!moving && calm === phase) return;
    calm = moving ? -1 : phase;
    const u = s - NAME;
    title.style.opacity = u >= 0 ? '1' : '0';
    title.style.transform = `scale(${(1 + 0.16 * (1 - outCubic(seg(u, 0, 0.75)))).toFixed(4)})`;
    letters.forEach((e, i) => {
      const from = Math.abs(i - mid) * 0.022;
      const k = seg(u, from, from + 0.48);
      const eased = outCubic(k);
      const hop = Math.sin(Math.PI * seg(u, 0.62 + i * 0.035, 1.02 + i * 0.035)) ** 2;
      const hot = (k > 0 ? Math.exp(-Math.max(0, u - from) * 3.6) : 0) + 0.35 * hop;
      // It lifts off, letter by letter, as it came. A JOURNEY's name stays: the screen it washes into shows it in the same place.
      const away = n === 0 ? 0 : smoother(seg(s, out + 0.16 + from, out + 0.52 + from));
      e.style.opacity = String(smoother(Math.min(1, k * 1.6)) * (1 - away));
      e.style.transform = `translate(${((i - mid) * ((1 - eased) * 9 + away * 5)).toFixed(2)}%, ${(14 * (1 - eased) - 5 * hop - 22 * away).toFixed(2)}%)`;
      e.style.filter = hot > 0.02 ? `brightness(${(1 + hot * 1.5).toFixed(3)})` : 'none';
    });
    names.forEach((e, i) => { e.style.opacity = posterName(i, n, s).toFixed(3); });
  };
}

/** The sizes of the layer the reveal is drawn in (layout px, read on mount and on a resize, never per frame). */
function watchSize(root: HTMLElement, apply: (stageH: number, fit: number, w: number, h: number) => void): () => void {
  const measure = (): void => {
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    const stageH = stageHeight(w, h);
    apply(stageH, fitOf(w / stageH, h / stageH), w, h);
  };
  measure();
  window.addEventListener('resize', measure);
  return () => window.removeEventListener('resize', measure);
}

/**
 * THE FULL VERSION, in `host` (the gate's layer). `onCovered`: its first frames are up, so the gate may hide its own doors.
 * Resolves when it is over. It rejects only if it could not start at all (the gate then just opens).
 */
export function playFullReveal(host: HTMLElement, r: LocationRevealRequest, gl: RevealGl, onCovered: () => void): Promise<void> {
  const w = warm;
  warm = null; // this play owns it now
  const n = r.tribes.length;
  gl.tribes = r.tribes;
  return new Promise<void>((resolve) => {
    const root = el('div', 'lrev', host);
    gl.canvas.className = 'lrev-canvas';
    root.appendChild(gl.canvas);
    // A JOURNEY writes no name (owner 2026-11-27: "remove the terys gate text entirely"): the place speaks for itself.
    const words = n > 0 ? buildWords(root, r) : null;
    const write = words ? makeWordsWriter(words, n) : (): void => undefined;
    // THE ARRIVAL (a journey: Terys Gate, owner 2026-11-27: "make the gate look and feel more exciting"): at the landing the portal
    // flares, a shock ring runs out, rays turn slowly behind it and motes rise, in the place's own colour. CSS one-shots (transform /
    // opacity), started once (`on`), placed on the landing point.
    const arrive = n === 0 ? buildArrival(root, r.location) : null;
    let fit = 1;
    let stagePx = 0;
    const unwatch = watchSize(root, (stageH, f, w, h) => {
      gl.resize(w, h);
      fit = f;
      stagePx = stageH;
      gl.canvas.style.width = `${stageH * A}px`;
      if (arrive) { arrive.style.left = `calc(50% + ${((gl.vp[0] - 0.5) * A * stageH).toFixed(1)}px)`; arrive.style.top = `calc(50% + ${((gl.vp[1] - 0.5) * stageH).toFixed(1)}px)`; arrive.style.setProperty('--u', `${stageH}px`); }
      gl.canvas.style.height = `${stageH}px`;
      words?.layout(stageH, f);
    });
    let raf = 0;
    let over = false;
    let cut = false;
    const finish = (): void => {
      if (over) return;
      over = true;
      endNow = null;
      setAtmosphereCovered(false);
      cancelAnimationFrame(raf);
      window.clearTimeout(guard);
      unwatch();
      w?.sound.stop(120, !cut);
      gl.destroy();
      root.remove();
      resolve();
    };
    const from = realOf(START);
    const end = simEnd(n);
    const total = realOf(end) - from;
    const guard = window.setTimeout(finish, (total + 4) * 1000); // whatever happens, hero select is reached
    let t0 = 0;
    let covered = false;
    let arrived = false;
    let kept = false;
    const tick = (now: number): void => {
      if (over) return;
      if (!t0) { t0 = now; w?.sound.play(n); }
      const real = (now - t0) / 1000;
      if (gl.lost || real >= total) { finish(); return; }
      const s = simOf(from + real);
      try { gl.draw(s, fit); write(s); } catch (err) { console.warn('[locationReveal] stopped', err); finish(); return; }
      if (arrive && s >= L - 0.02 && !arrive.classList.contains('on')) arrive.classList.add('on');
      if (arrive && s >= outroAt(n) && !arrive.classList.contains('off')) arrive.classList.add('off');
      // The frame just drawn, copied in the same task (the drawing buffer is not kept past it): once, before the outro softens it.
      if (r.keepFrame && !kept && s >= outroAt(n) - 0.02) {
        kept = true;
        try {
          const c = document.createElement('canvas');
          c.width = gl.canvas.width;
          c.height = gl.canvas.height;
          c.getContext('2d')?.drawImage(gl.canvas, 0, 0);
          r.keepFrame(c, gl.canvas.clientWidth, gl.canvas.clientHeight);
        } catch (err) { console.warn('[locationReveal] no frame kept', err); }
      }
      // It fades up over the gate's own doors, which it matches, then they can go.
      root.style.opacity = real < 0.1 ? String(real / 0.1) : '1';
      // The wave that washes the world away brings hero select in behind it.
      if (!arrived && s >= washAt(n)) { arrived = true; setAtmosphereCovered(false); syncAtmosphere(s); (r.arrive ?? arriveHeroSelect)(waveFrom(root, gl, stagePx, n)); }
      if (!covered && real > 0.14) { covered = true; setAtmosphereCovered(!arrived); onCovered(); }
      raf = requestAnimationFrame(tick);
    };
    root.style.opacity = '0';
    endNow = () => {
      endNow = null;
      cut = true;
      setAtmosphereCovered(false);
      window.setTimeout(finish, STOP_MS);
      w?.sound.stop();
      root.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: STOP_MS, fill: 'forwards' });
    };
    raf = requestAnimationFrame(tick);
  });
}

/** How long a reveal that is cut short takes to fade. */
const STOP_MS = 260;

/** The arrival's layer (see `playFullReveal`): a flare, a shock ring, rays and motes, centred on the landing point. */
function buildArrival(root: HTMLElement, loc: LocationDef): HTMLElement {
  const a = el('div', 'lrev-arrive', root);
  a.setAttribute('aria-hidden', 'true');
  const c = loc.second.map((v) => Math.round(Math.min(1, v) * 255)).join(', ');
  a.style.setProperty('--ac', c);
  el('i', 'lra-rays', a);
  el('i', 'lra-bloom', a);
  el('i', 'lra-ring', a);
  el('i', 'lra-ring lra-ring2', a);
  el('i', 'lra-flash', a);
  for (let k = 0; k < 26; k++) {
    const m = el('b', 'lra-mote', a);
    const h = (Math.sin(k * 91.7) * 43758.5453) % 1;
    const r = Math.abs(h);
    m.style.setProperty('--x', `${((k * 0.6180339) % 1 - 0.5) * 1.5}`);
    m.style.setProperty('--y', `${0.15 + r * 0.45}`);
    m.style.setProperty('--d', `${(0.2 + ((k * 0.37) % 1) * 1.6).toFixed(2)}s`);
    m.style.setProperty('--s', `${(0.5 + r).toFixed(2)}`);
  }
  return a;
}

/** Where the leaving wave starts on screen, and when it reaches a point. */
function waveFrom(root: HTMLElement, gl: RevealGl, stagePx: number, n: number): ArriveFrom {
  const box = root.getBoundingClientRect();
  const scale = root.clientWidth ? box.width / root.clientWidth : 1; // the game's stage may be scaled
  const unit = Math.max(1, stagePx * scale);
  return {
    x: box.left + box.width / 2 + (gl.vp[0] - 0.5) * A * unit,
    y: box.top + box.height / 2 + (gl.vp[1] - 0.5) * unit,
    delayMs: (px) => washReach(px / unit, n, gl.far) * 1000,
  };
}

/** The light version's own moments (s from when the doors start to part). */
export const LIGHT = { name: 1.1, posters: 2.6, step: POST_GAP, hold: HOLD, fade: 0.55 } as const;
export const lightSeconds = (n: number): number => (n === 0 ? LIGHT.name + 2 + LIGHT.fade : LIGHT.posters + Math.max(0, n - 1) * LIGHT.step + 0.5 + LIGHT.hold + LIGHT.fade);

/**
 * THE LIGHT VERSION, in `under` (behind the gate's doors, which the gate opens itself). `partAt` (ms): when they start to
 * part. Resolves when it has faded away. CSS fades only. It rejects only if it could not start at all.
 */
export function playLightReveal(under: HTMLElement, r: LocationRevealRequest, partAt: number): Promise<void> {
  const w = warm;
  warm = null;
  w?.gl?.drop();
  const n = r.tribes.length;
  return new Promise<void>((resolve) => {
    const root = el('div', 'lrev lrev-light', under);
    const pic = el('div', 'lrev-pic', root);
    pic.style.backgroundImage = `url(${locationArt(r.location.id, 'flat')})`;
    const sheets = el('div', 'lrev-words', root);
    const posters = r.tribes.map((t) => {
      const e = el('div', 'lrev-sheet', sheets);
      e.style.backgroundImage = `url(${posterArt(r.location, `poster-${t}`)})`;
      return e;
    });
    const words = n > 0 ? buildWords(root, r) : null;
    words?.letters.forEach((e) => { e.style.opacity = '1'; });
    const unwatch = watchSize(root, (stageH, fit) => {
      const u = stageH * fit;
      words?.layout(stageH, fit);
      sheets.style.setProperty('--lru', `${u}px`);
      posters.forEach((e, i) => {
        const p = posterRest(i, n);
        e.style.left = `calc(50% + ${((p.x - POSTER_W / 2) * u).toFixed(1)}px)`;
        e.style.top = `calc(50% + ${((p.y - POSTER_H / 2) * u).toFixed(1)}px)`;
        e.style.width = `${(POSTER_W * u).toFixed(1)}px`;
        e.style.height = `${(POSTER_H * u).toFixed(1)}px`;
        e.style.rotate = `${(p.angle * 57.3).toFixed(2)}deg`;
      });
    });
    const timers: number[] = [];
    if (w && !w.gl) w.sound.play(n, partAt / 1000); // a machine that turned out too slow has the full version's clips: it stays quiet
    const later = (sec: number, fn: () => void): void => { timers.push(window.setTimeout(fn, partAt + sec * 1000)); };
    if (words) later(LIGHT.name, () => { words.title.classList.add('on'); });
    posters.forEach((e, i) => later(LIGHT.posters + i * LIGHT.step, () => { e.classList.add('on'); words?.names[i]!.classList.add('on'); }));
    const total = lightSeconds(n);
    const finish = (): void => { endNow = null; timers.forEach((t) => window.clearTimeout(t)); unwatch(); w?.sound.stop(); root.remove(); resolve(); };
    endNow = () => { endNow = null; timers.forEach((t) => window.clearTimeout(t)); root.classList.add('off'); timers.push(window.setTimeout(finish, LIGHT.fade * 1000)); };
    later(total - LIGHT.fade, () => {
      root.classList.add('off');
      const box = root.getBoundingClientRect();
      (r.arrive ?? arriveHeroSelect)({ x: box.left + box.width / 2, y: box.top + box.height / 2, delayMs: (px) => 120 + (px / Math.max(1, box.height)) * 380 });
    });
    later(total, finish);
  });
}
