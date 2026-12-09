/**
 * A WAIT WITH A DEADLINE THAT LEAVES NO TIMER BEHIND (R-CF-HIBERNATE-01).
 *
 * A Durable Object cannot hibernate while a `setTimeout` callback is still scheduled, and it is billed for wall-clock
 * time for as long as it cannot. `Promise.race([work, new Promise((r) => setTimeout(r, ms))])` leaves that timer
 * pending for the full `ms` even when `work` settles in a few milliseconds, so every such race kept its object awake
 * (and billed) for the whole deadline. This clears the timer the moment the work settles.
 *
 * Resolves with the work's value, or with `fallback` when the deadline passes first. A rejection of `work` rejects, as
 * with a bare race.
 */
export function raceTimeout<T, F>(
  work: Promise<T>,
  ms: number,
  fallback: F,
  timers: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void } = {
    set: (fn, t) => setTimeout(fn, t),
    clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  },
): Promise<T | F> {
  return new Promise<T | F>((resolve, reject) => {
    const h = timers.set(() => resolve(fallback), ms);
    work.then(
      (v) => { timers.clear(h); resolve(v); },
      (e: unknown) => { timers.clear(h); reject(e); },
    );
  });
}
