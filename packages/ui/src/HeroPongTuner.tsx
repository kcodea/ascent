import {
  HERO_PONG_DEFAULTS, HERO_PONG_RANGES, PONG_LEVELS, PONG_TIER_SUFFIXES, getHeroPongConfig, heroPongStore, pongPlan,
  type PongTierSuffix,
} from './heroPong/heroPongConfig';
import { playHeroPong } from './heroPong/heroPong';
import { previewLeadIn } from './heroAttack/attackDemo';
import { rareTunerSpec, type RareGlobalSpec, type RareLevelSpec } from './heroAttack/rareTuner';
import { TunerPanel } from './TunerPanel';

/**
 * DEV tuner for the PING PONG hero attack (a meme; rarity not decided yet, built with four looks). Four groups of per-tier
 * dials (Tier 1 the serve, Tier 2 the drop shot, Tier 3 the smash, Tier 4 match point), the rally and the hero's
 * shuffle round the board, the drop shot, the smash and the lob, the words and the scoreboard, the colours, and one
 * clip / gain / pitch row per sound cue (paddle, table, smash, whoosh, boom, snap, crowd ooh, crowd roar). The Play
 * buttons run the real runner between the two real portraits.
 */
const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage tier 2 (6): the drop shot.', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage tier 3 (12): the smash.', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage tier 4 (20): match point (a knockout always plays it).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the hero.', 'Ready'],
  ballSize: ['Ball size', '×', 'The ball\'s diameter, in striker radii.', 'Ball and paddles'],
  paddleSize: ['Paddle size', '×', 'The paddle head\'s diameter, in portrait radii.', 'Ball and paddles'],
  reach: ['Reach', '×', 'How far from the portrait\'s centre the paddle meets the ball (radii).', 'Ball and paddles'],
  hold: ['Hold height', '×', 'How high above the board the ball is met (striker radii).', 'Ball and paddles'],
  arc: ['Rally arc', '×', 'How high a rally shot rises over the net (striker radii; fast shots fly flatter).', 'Ball and paddles'],
  tossHeight: ['Serve toss', '×', 'How high the serve is tossed (striker radii).', 'Ball and paddles'],
  trailMs: ['Trail gap', 'ms', 'How often a ghost of the ball is left behind on a fast shot (the MEGA SMASH\'s fire is denser).', 'Ball and paddles'],
  minShotMs: ['Fastest shot', 'ms', 'A rally never speeds up past this.', 'The rally and the shuffle'],
  roam: ['Roam', '×', 'How far the hero moves round the board between hits (0 = it stays in its slot).', 'The rally and the shuffle'],
  hop: ['Hop', '×', 'How high the portrait hops as it shuffles to a new spot (striker radii).', 'The rally and the shuffle'],
  tilt: ['Tilt', '°', 'How far the portrait leans into a shuffle.', 'The rally and the shuffle'],
  minMoveMs: ['Shuffle gap', 'ms', 'Hits closer together than this are played from the same spot (no shuffle).', 'The rally and the shuffle'],
  netSize: ['Net', '×', 'Tiers 2 to 4: the net that pops up across the middle of the board.', 'The rally and the shuffle'],
  dropFloatMs: ['Drop float', 'ms', 'Tier 2: the soft floater over the net, until it lands.', 'Tier 2: the drop shot'],
  dropDribbleMs: ['Drop dribble', 'ms', 'Tier 2: the shrinking dribble from the landing into the target\'s face.', 'Tier 2: the drop shot'],
  dropHeight: ['Drop height', '×', 'Tier 2: how high the floater goes (striker radii); the dribble\'s hops scale with it.', 'Tier 2: the drop shot'],
  smashMs: ['Smash flight', 'ms', 'Tiers 3 and 4: the smash into the portrait.', 'Tiers 3 and 4: the smash'],
  stickMs: ['Stuck', 'ms', 'Tiers 3 and 4: how long the ball stays stuck in the portrait before it pops out.', 'Tiers 3 and 4: the smash'],
  popMs: ['Pop out', 'ms', 'Tiers 3 and 4: the ball popping out and away.', 'Tiers 3 and 4: the smash'],
  lobMs: ['Lob', 'ms', 'Tier 4: the target\'s slow lob (the board dims while it hangs).', 'Tier 4: match point'],
  lobHeight: ['Lob height', '×', 'Tier 4: how high the lob goes (striker radii).', 'Tier 4: match point'],
  smashLift: ['Smash height', '×', 'Tier 4: how high the giant paddle meets the lob (striker radii above the usual).', 'Tier 4: match point'],
  giantPaddle: ['Giant paddle', '×', 'Tier 4: how big the hero\'s paddle grows for the MEGA SMASH.', 'Tier 4: match point'],
  fireSize: ['Fire', '×', 'Tier 4: the MEGA SMASH\'s fire trail and the fire burst on the hit (0 = none).', 'Tier 4: match point'],
  gameDelayMs: ['GAME! delay', 'ms', 'Tier 4: the stamp slams down this long after the hit (never before the shock rings fade).', 'Tier 4: match point'],
  wordSize: ['Word size', '×', 'The sound words (POK!, tik, BONK!, boop., SMASH!) and the GAME! stamp (0 = none).', 'Words and scoreboard'],
  scoreSize: ['Scoreboard', '×', 'Tier 4: the 10 : 10 scoreboard beside the net (0 = none).', 'Words and scoreboard'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is knocked when the ball hits it.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the hit.', 'Camera and portraits'],
  shakeMs: ['Shake length', 'ms', 'How long the impact shake takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxPaddleGain: ['paddle: gain', undefined, 'Every paddle hit (the pok), the serve, the drop shot\'s tap, the BONK and the pop out.', 'Sound: paddle'],
  sfxPaddleRate: ['paddle: pitch', '×', 'Pitch of the paddle.', 'Sound: paddle'],
  sfxTableGain: ['table: gain', undefined, 'Every bounce on the board (the tik), the drop shot\'s plinks and the boop.', 'Sound: table'],
  sfxTableRate: ['table: pitch', '×', 'Pitch of the table.', 'Sound: table'],
  sfxSmashGain: ['smash: gain', undefined, 'Tiers 3 and 4: the smash.', 'Sound: smash'],
  sfxSmashRate: ['smash: pitch', '×', 'Pitch of the smash.', 'Sound: smash'],
  sfxWhooshGain: ['whoosh: gain', undefined, 'The net popping up, the lunge, the lob, the paddle growing and the smash.', 'Sound: whoosh'],
  sfxWhooshRate: ['whoosh: pitch', '×', 'Pitch of the whoosh.', 'Sound: whoosh'],
  sfxBoomGain: ['boom: gain', undefined, 'Tiers 3 and 4: the hit; Tier 4: the GAME! stamp.', 'Sound: boom'],
  sfxBoomRate: ['boom: pitch', '×', 'Pitch of the boom.', 'Sound: boom'],
  sfxSnapGain: ['snap: gain', undefined, 'Tier 4: the target\'s paddle snapping in half.', 'Sound: snap'],
  sfxSnapRate: ['snap: pitch', '×', 'Pitch of the snap.', 'Sound: snap'],
  sfxOohGain: ['ooh: gain', undefined, 'The crowd: a soft "ooh" on the BONK and the boop, the smash, and rising as the Tier 4 lob hangs.', 'Sound: crowd ooh'],
  sfxOohRate: ['ooh: pitch', '×', 'Pitch of the crowd.', 'Sound: crowd ooh'],
  sfxRoarGain: ['roar: gain', undefined, 'Tier 4: the crowd roaring on the MEGA SMASH.', 'Sound: crowd roar'],
  sfxRoarRate: ['roar: pitch', '×', 'Pitch of the roar.', 'Sound: crowd roar'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the attack plays (1 = no duck).', 'Sound: mix'],
};

const LEVEL_SPECS: Record<PongTierSuffix, RareLevelSpec> = {
  ReadyMs: ['Serve toss', 'ms', 'From the start to the serve (the toss, while the hero shuffles to its first spot).'],
  Shots: ['Shots', undefined, 'The rally\'s shots (Tier 1 always one serve, Tier 2 always two; Tier 3 rounds to even, Tier 4 to odd).'],
  ShotMs: ['First shot', 'ms', 'How long the first shot of the rally flies.'],
  Speedup: ['Speed up', '×', 'Each shot flies this times as long as the last (smaller = the rally speeds up faster).'],
  HoldMs: ['Hold', 'ms', 'After the hit before the hero heads home.'],
  ReturnMs: ['Return', 'ms', 'The shuffle back to its slot.'],
  Zoom: ['Push in', '×', 'How far the view pushes in on the target.'],
  Punch: ['Impact punch', '×', 'Extra push on the impact.'],
  Shake: ['Shake', 'px', 'How hard the view shakes on the impact (Tier 4 rumbles the whole board).'],
  Burst: ['Burst', '×', 'The size of the hit (flash, rings, stars).'],
  Rings: ['Rings', undefined, 'The rings off the target on the hit.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims (Tier 4: while the lob hangs).'],
};

const built = rareTunerSpec({
  id: 'heropong', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Ping Pong (meme)',
  store: heroPongStore,
  defaults: HERO_PONG_DEFAULTS,
  ranges: HERO_PONG_RANGES,
  globals: GLOBALS,
  levels: PONG_LEVELS,
  levelNames: { t1: 'Tier 1 (the serve)', t2: 'Tier 2 (the drop shot)', t3: 'Tier 3 (the smash)', t4: 'Tier 4 (match point)' },
  suffixes: PONG_TIER_SUFFIXES,
  levelSpecs: LEVEL_SPECS,
  colors: [
    ['colorBall', 'Ball', 'The ball (and its trail).'],
    ['colorFlash', 'Flash', 'The paddle hits, the bounces and the impact flash.'],
    ['colorFire', 'Fire', 'Tier 4: the MEGA SMASH\'s fire.'],
    ['colorWord', 'Words', 'POK!, PIK!, TOK!, tap, plink.'],
    ['colorTik', 'Soft words', 'tik and "drop shot...".'],
    ['colorBig', 'Big words', 'BONK!, boop., SMASH!, MEGA SMASH!.'],
    ['colorGame', 'GAME! stamp', 'Tier 4: the stamp.'],
    ['colorPlayer', 'Your side', 'Your glow, rings and total colour when YOU strike.'],
    ['colorFoe', 'Foe side', 'Their glow, rings and total colour when THEY strike.'],
  ],
  clipOf: {
    'Sound: paddle': 'sfxPaddleClip', 'Sound: table': 'sfxTableClip', 'Sound: smash': 'sfxSmashClip', 'Sound: whoosh': 'sfxWhooshClip',
    'Sound: boom': 'sfxBoomClip', 'Sound: snap': 'sfxSnapClip', 'Sound: crowd ooh': 'sfxOohClip', 'Sound: crowd roar': 'sfxRoarClip',
  },
  note: () => {
    const c = getHeroPongConfig();
    const p = pongPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage }, c);
    return `dev · tier ${p.tier} · ${p.kind} · ${p.shots.length} shots · impact ${Math.round(p.impactAt - p.chargeAt)} · end ${Math.round(p.endAt - p.chargeAt)} ms after the formation`;
  },
  play: (o) => playHeroPong(o),
  verb: 'plays ping pong against',
  smallHint: 'the serve, one bounce and a BONK.',
  bigHint: 'the smash.',
  tierHints: [
    'the serve, one bounce on the board and a BONK on the face.',
    'the drop shot: a net, one return, a soft floater over the net, a lunge that misses, a dribble into the face. boop.',
    'the smash: a fast rally that speeds up, then a SMASH that sticks the ball in the portrait.',
    'match point: 10 : 10, a long rally, a slow lob, a giant paddle, a flaming MEGA SMASH, their paddle snaps, 11 : 10, GAME!',
  ],
});

export const SPEC = built.spec;

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroPong?: unknown }).__heroPong = { demo: built.demo };
}

export function HeroPongTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
