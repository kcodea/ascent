import { useMemo } from 'react';
import { detectCardKeywords, type DetectableCard } from './detectCardKeywords';
import { Icon } from './Icon';
import type { CoreState } from '@game/core';
import { coreSheet } from './heroMinionText';
import { artFor } from './art';
import { MdText } from './MdText';
import { mechMedallionSrc } from './mechMedallion';
import type { Mechanic } from './mechanics';

/**
 * The keyword definition panel — a column of boxes shown beside the enlarged card (hover reveal + right-click
 * Inspect), one per glossary term the card's text uses. Word-led: the term's name on its own line, definition
 * below. Renders nothing when the card references no glossary terms. Static DOM — no per-frame work.
 *
 * `mech` is the card's resolved medallion mechanic (from `resolveMech`), passed only by the card surfaces that
 * have one (not runes/equipment). When it maps to one of the listed terms (`KeywordDef.mechanic === mech.id`),
 * that term is HOISTED to the top of the column and its title wears the same medallion icon the gem shows, so the
 * keyword on the unit's gem reads first and is unmistakably the one pictured (owner ask 2026-09-22).
 */
/** One extra box: a title and its words, with a picture beside the title when `art` is set. */
export interface SideBox { id: string; name: string; text: string; art?: string }

/** The Core's own panel, in the same boxes as every keyword (owner 2026-12-28): the Awakening on top, then each thing it gives, its number on the right. */
function CoreSheet({ core, keywords }: { core: CoreState; keywords: readonly string[] }): JSX.Element {
  const { wake, rows, keywords: has } = coreSheet(core, keywords);
  return (
    <div className="kwdefs coresheet" aria-label="What the Core does">
      {wake.map((w) => (
        <div className="kwbox" key={w.id}>
          <div className="kwbox-name cs-head"><span>{w.title}</span>{w.left && <span className="cs-left">{w.left}</span>}</div>
          {w.text && <div className="kwbox-def"><MdText text={w.text} /></div>}
          {w.pips && <div className="cs-pips" aria-hidden="true">{Array.from({ length: w.pips[1] }, (_, i) => <u key={i} className={i < w.pips![0] ? 'on' : ''} />)}</div>}
        </div>
      ))}
      <div className="kwbox cs-gives">
        {rows.map((r) => (
          <div className="cs-row" key={r.id}>
            <img className={r.art ? 'cs-ico gem' : 'cs-ico'} decoding="sync" src={(r.art ? artFor(r.art) : mechMedallionSrc(r.mech!)) ?? ''} alt="" />
            <span className="cs-what"><b>{r.title}</b><small>{r.sub}</small></span>
            <strong className="cs-big">{r.big}</strong>
          </div>
        ))}
        {has.length > 0 && <div className="cs-kws">{has.map((w) => <span key={w}>{w}</span>)}</div>}
      </div>
    </div>
  );
}

export function KeywordDefs({ card, mech }: { card: DetectableCard & { core?: CoreState; sideBoxes?: readonly SideBox[] }; mech?: Mechanic | null }): JSX.Element | null {
  const defs = useMemo(() => {
    const list = detectCardKeywords(card);
    if (!mech) return list;
    const i = list.findIndex((d) => d.mechanic === mech.id);
    if (i <= 0) return list; // absent, or already first — nothing to reorder
    return [list[i]!, ...list.slice(0, i), ...list.slice(i + 1)];
  }, [card.keywords, card.text, mech?.id]);
  const extra: readonly SideBox[] = card.sideBoxes ?? [];
  // THE CORE (Nexus, owner 2026-12-27): one sheet of what it does now, in place of the glossary.
  if (card.core) {
    return <CoreSheet core={card.core} keywords={card.keywords} />;
  }
  if (defs.length === 0 && extra.length === 0) return null;
  const medSrc = mech ? mechMedallionSrc(mech.id) : null;
  return (
    <div className="kwdefs" aria-label="Keyword definitions">
      {extra.map((r) => (
        <div className="kwbox kwbox-quest" key={r.id}>
          <div className="kwbox-name">{r.art && <span className="kwbox-ico"><img decoding="sync" src={r.art} alt="" /></span>}{r.name}</div>
          <div className="kwbox-def"><MdText text={r.text} /></div>
        </div>
      ))}
      {defs.map((d) => {
        const isMech = !!mech && d.mechanic === mech.id;
        return (
          <div className="kwbox" key={d.id} data-kw={d.id}>
            <div className="kwbox-name">
              {isMech && (
                <span className="kwbox-ico" aria-hidden="true">
                  {medSrc ? <img decoding="sync" src={medSrc} alt="" /> : <Icon name={mech!.glyph} />}
                </span>
              )}
              {d.name}
            </div>
            <div className="kwbox-def">{d.def}</div>
          </div>
        );
      })}
    </div>
  );
}
