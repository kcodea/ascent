import { RosslerRuleText } from '../rossler/RosslerFaces'; // Rossler's face words are hover terms (owner 2026-12-03)
import { memo, type CSSProperties } from 'react';
import { PowerTipFoot, powerKindLabel } from '../PowerTipFoot';
import { ANCIENTS, getHero, type MatchAncient } from '@game/sim';
import { heroPowerArt } from '../art';
import { AncientFace } from '../ancients/AncientFace';
import { AncientSplitStatic } from '../ancients/AncientMeter';
import { FoeAncientLine, heldPowerHeroId } from '../ancients/FoeAncientLine';
import { ancientTextColor, ancientVars } from '../ancients/ancientsConfig';

/**
 * A FINISHED GAME'S HERO POWER, WITH ITS ANCIENT (R-RESULTS-ANCIENT-01, owner 2026-11-18: "we need results to now show
 * the hero power w/ the ancient selected as well so players can see what ancient was selected").
 *
 * The in-game look, still: the round power art (`.heropowerbtn` + `.hpb-art`), cracked open with the picked Ancient's
 * half (`AncientSplitStatic`, the face the live button settles on), then the power's name and the Ancient's name in its
 * colour. Hover / focus shows the hero-power tip (`.herotip`): the power's name with the Ancient tag, the base power text
 * and the Ancient's pairing text (`FoeAncientLine`, the line a foe's power tip and the scout card already print).
 *
 * Static on purpose, as every other player's power is shown: a record is a still picture of a finished run, so there is
 * no live number to fold in. No Ancient (a game from before Ancients, or one that ended before the pick) = the plain power.
 * An unknown hero id renders nothing, so an old or odd record never breaks the page.
 */
export const SeatPower = memo(function SeatPower({ heroId, ancient, who }: { heroId: string | undefined; ancient?: MatchAncient | null; who: string }) {
  if (!heroId) return null;
  // The power the seat HELD at the end (a Power Shifter's adopted power), the one its Ancient line describes.
  const powerId = heldPowerHeroId(heroId, ancient);
  const power = getHero(powerId)?.power;
  if (!power) return null;
  const art = heroPowerArt(powerId);
  const def = ancient ? ANCIENTS[ancient.id] : undefined;
  const anc = def ? ancient! : undefined;
  const label = `${who}'s hero power: ${power.name}${def ? `, with the ${def.name}` : ''}`;
  return (
    // A focusable plate (not a button: it does nothing), so the tip opens from the keyboard too. No title= tooltip.
    <span className="rgp-power" tabIndex={0} aria-label={label} data-refs={`hero:${powerId}${anc ? ` ancient:${powerId}:${anc.id}` : ''}`}>
      <span className="heropowerbtn rgp-power-disc" aria-hidden="true">
        <span className="hpb-artwrap">{art && <img decoding="sync" className="hpb-art" src={art} alt="" draggable={false} />}</span>
        {anc && <AncientSplitStatic id={anc.id} />}
      </span>
      <span className="rgp-power-txt" aria-hidden="true">
        <span className="rgp-power-name">{power.name}</span>
        {/* The Ancient's name lives in the tip's title row now (owner 2026-12-03: "remove the ancient of x pill"). */}
      </span>
      <span className="herotip rgp-power-pop" role="tooltip">
        <span className="herotip-head">
          <b>{power.name}</b>
          {anc && def && <span className="herotip-anc" style={{ color: ancientTextColor(anc.id) }}>{def.name}</span>}
        </span>
        <RosslerRuleText className="herotip-rule" text={power.text} />
        <FoeAncientLine ancient={anc} />
        <PowerTipFoot kind={powerKindLabel(power)} />
      </span>
    </span>
  );
});

/**
 * A lobby tile's ANCIENT (owner 2026-11-19, R-LOBBY-TILE-ANCIENT-01: "put the ancient's face in the top right instead of
 * eclipsing the hero art, and make it the same size as the hero art. put it in the hero power frame so it's wrapped").
 * The Ancient's round power face inside the hero power disc (`.heropowerbtn` + `.hpb-artwrap`, the frame the results
 * pill and the rail scout card use), at the tile head's right end, the hero portrait's size. Static. Nothing without a
 * pick.
 */
export const SeatAncientBadge = memo(function SeatAncientBadge({ ancient }: { ancient?: MatchAncient | null }) {
  if (!ancient || !ANCIENTS[ancient.id]) return null;
  return (
    <span className="heropowerbtn lp-tile-anc" style={ancientVars(ancient.id) as CSSProperties} aria-hidden="true">
      <span className="hpb-artwrap"><AncientFace id={ancient.id} variant="power" className="hpb-art" /></span>
    </span>
  );
});
