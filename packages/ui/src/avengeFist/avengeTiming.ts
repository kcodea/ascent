/** WHEN AN AVENGE'S FIST TURNS GOLD, SLAMS AND LIGHTS THE FRAME (R-FX-AVENGE-FIST-01). ms at 1x, from the death that fills the tally. Pure. */
export const AVENGE = {
  /** The fallen friend's light leaves, and is all in the fist. */
  leave: 40, arrive: 270,
  /** Nobody is being avenged on screen: it starts with the fist about to take the light. */
  alone: 180,
  /** The fist is gold; it is at its largest; it lands. */
  gold: 290, high: 350, slam: 410,
  /** The two lights meet at the top of the frame and the whole rim flares. */
  flare: 600,
  /** The tally's plate empties. */
  empty: 670,
  /** Nearly all of it is gone: a fight that is over waits no longer than this, which is no longer than it waits anyway. */
  read: 900,
  /** Silver again. */
  end: 1175,
} as const;
/** Above this playback speed (a Skip) nothing is drawn. */
export const AVENGE_MAX_SPEED = 8;
/** An Avenge set off again this long after the last one began plays again; sooner, the one on screen stands for both. */
export const AVENGE_AGAIN = AVENGE.flare;
