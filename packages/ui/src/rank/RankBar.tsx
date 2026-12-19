import type { CSSProperties, RefObject } from 'react';
import { rankArt } from '../art';
import { Icon } from '../Icon';
import { FadeImg } from '../FadeImg';
import { barFraction, pointsText, rankLabel, standingGateText } from './rankFormat';
import { isPromotionReady, medalOf, type RankPosition } from './types';

/**
 * THE SHARED RANK PRESENTATION (blueprint §8: one component so the end screen, the Title's Play card, the
 * Rankings rows and the Career card cannot disagree). Two pieces:
 *
 *  • `RankCrest` — the medal itself, a shaped cutout shown whole with NO ring around it (owner 2026-11-19:
 *    "Drop the ring"; the tier rings of 2026-10-12 are gone from the crest), keeping the `.portring` box for its
 *    size and the in-run `.hero > .f > img.heroimg` markup, plus a small division PLATE (I to IV) on its
 *    bottom edge (owner decision 2026-09-20: the marker is composited, not one painting per division).
 *  • `RankBar` — crest + label + the division progress bar + points, with the (retired, never shown on the MMR ladder) gate line when the
 *    player sits on the gate. `size` picks the footprint; `anim` hands the end screen the refs GSAP drives.
 *
 * The fill is a `scaleX` transform (compositor-only) so the end screen can animate it without a repaint;
 * nothing here loops.
 */

export type RankSize = 'mini' | 'row' | 'big' | 'xl';
/** `row` = crest beside the text (Rankings, Title plate); `stack` = crest above a full-width bar with the name
 *  under it (the Career card, owner 2026-09-20); `screen` = the end screen's column (crest → label → bar). */
export type RankLayout = 'row' | 'stack' | 'screen';

export function RankCrest({ divisionIndex, size = 'row', className = '', style, crestRef }: {
  divisionIndex: number;
  size?: RankSize;
  className?: string;
  style?: CSSProperties;
  crestRef?: RefObject<HTMLDivElement>;
}): JSX.Element {
  const medal = medalOf(divisionIndex);
  const art = rankArt(medal);
  // `.portring` only sizes the box here: the crest's ring and dark disc are switched off in CSS (`.rankcrest`).
  return (
    <div className={`rankcrest portring rankcrest-${size} rankcrest-${medal.toLowerCase()} ${className}`.trim()} style={style} ref={crestRef} aria-hidden="true">
      <div className="hero">
        <div className="f">
          {art ? <FadeImg className="heroimg" src={art} alt="" draggable={false} /> : <Icon name="crown" />}
        </div>
      </div>
    </div>
  );
}

export interface RankBarAnimRefs {
  crest: RefObject<HTMLDivElement>;
  crestNext: RefObject<HTMLDivElement>;
  label: RefObject<HTMLDivElement>;
  track: RefObject<HTMLDivElement>;
  fill: RefObject<HTMLDivElement>;
  tip: RefObject<HTMLSpanElement>;
  points: RefObject<HTMLDivElement>;
}

export function RankBar({ position, size = 'row', layout = 'row', showGate = true, demotionReady = false, caption, anim, nextDivisionIndex, lock, className = '' }: {
  position: RankPosition;
  size?: RankSize;
  layout?: RankLayout;
  /** Print the "Promotion game ready — …" / "Demotion game — …" line when on a gate. */
  showGate?: boolean;
  /** The standing's STORED demotion-ready flag (`standingDemotionReady(profile.rank)` — never derived from the
   *  position: the rules own the flag; a bare 0 at a medal floor says nothing on its own). */
  demotionReady?: boolean;
  /** An optional small caption under the points (the Career card's scalar). */
  caption?: string;
  /** End screen only: the refs GSAP animates. Without them the bar is static. */
  anim?: RankBarAnimRefs;
  /** End screen only: a second crest (the division a transition lands on), hidden until the timeline shows it. */
  nextDivisionIndex?: number;
  /** LOCKED on a set-up (the post-game screen, owner 2026-11-27): the fill in gold (a promotion game) or red (a demotion game), a
   *  lit outline around the track. The animated sequence adds the same classes as it lands, and `locking`, which grows the outline
   *  out once (`lockClasses`, rankTimeline.ts). */
  lock?: 'gold' | 'red';
  className?: string;
}): JSX.Element {
  const frac = barFraction(position);
  const onGate = isPromotionReady(position);                              // the endpoint glow lights on every surface
  const gateLine = showGate ? standingGateText(position, demotionReady) : null; // the gate line is opt-in per surface
  const medal = medalOf(position.divisionIndex).toLowerCase();
  const label = <div className="rankbar-label" ref={anim?.label}>{rankLabel(position)}</div>;
  const track = (
    <div className="rankbar-track" ref={anim?.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)} aria-label="Division progress">
      <div className="rankbar-fill" ref={anim?.fill} style={{ transform: `scaleX(${frac})` }}><i className="rankbar-locktint" aria-hidden="true" /></div>
      <span className="rankbar-tip" ref={anim?.tip} />
    </div>
  );
  const points = <div className="rankbar-points" ref={anim?.points}>{pointsText(position)}</div>;
  return (
    <div className={`rankbar rankbar-${size} rankbar-${layout} rankbar-${medal}${onGate ? ' on-gate' : ''}${lock ? ` locked lock-${lock}` : ''} ${className}`.trim()} aria-label={`${rankLabel(position)}, ${pointsText(position)}`}>
      <div className="rankbar-crests">
        <RankCrest divisionIndex={position.divisionIndex} size={size} crestRef={anim?.crest} />
        {nextDivisionIndex !== undefined && (
          <RankCrest divisionIndex={nextDivisionIndex} size={size} className="rankcrest-next" crestRef={anim?.crestNext} />
        )}
      </div>
      <div className="rankbar-body">
        {/* stack: bar → points → NAME → caption (the name reads under the bar, owner 2026-09-20). */}
        {layout === 'stack' ? <>{track}{points}{label}</> : <>{label}{track}{points}</>}
        {caption && <div className="rankbar-caption">{caption}</div>}
        {gateLine && <div className={`rankbar-gate${!onGate ? ' demo' : ''}`}>{gateLine}</div>}
      </div>
    </div>
  );
}
