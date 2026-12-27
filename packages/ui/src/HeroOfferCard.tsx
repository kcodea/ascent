import type { CSSProperties } from 'react';
import type { RunState } from '@game/sim';
import { heroOfferOf, storyPaceName, storyQuest } from '@game/sim';
import { CARD_INDEX, CORE_AWAKENING_INDEX, EQUIPMENT_INDEX, STORY_ADVENTURE_INDEX, STORY_GROWTH } from '@game/content';
import { artFor, equipmentArtFor, questArt } from './art';
import { awakeningText, goalLine, rewardLine } from './heroMinionText';
import { MdText } from './MdText';

/** The words above the three cards, by what is offered. */
export function heroOfferTitle(id: string | undefined): { title: string; sub: string; back: string } | undefined {
  switch (id === undefined ? undefined : heroOfferOf(id)?.kind) {
    case 'story': return { title: 'Choose an Adventure', sub: 'Three Quests for Fable. The last one makes him a legend.', back: 'Return to Adventures' };
    case 'core': return { title: 'The Core Awakens', sub: 'Choose what it becomes', back: 'Return to Awakenings' };
    case 'equip': return { title: 'Discover an Equipment', sub: 'Free this turn, and you can use it twice', back: 'Return to Equipment' };
    default: return undefined;
  }
}

/** One of the three: an adventure, an Awakening or an Equipment, on the Quest Shop's own card. */
export function HeroOfferCard({ id, run, onBuy, pingKey }: { id: string; run: Pick<RunState, 'story' | 'board' | 'hand'>; onBuy: () => void; pingKey?: string }) {
  const o = heroOfferOf(id)!;
  const offer = o.kind === 'story' ? run.story?.offers.find((x) => x.adventure === o.id) : undefined;
  const a = STORY_ADVENTURE_INDEX[o.id];
  const legend = a && CARD_INDEX[a.legend];
  const awake = CORE_AWAKENING_INDEX[o.id];
  const eq = EQUIPMENT_INDEX[o.id];
  const pulse = [...run.board, ...run.hand].find((c) => c.core)?.core?.pulse ?? 1;
  const name = o.kind === 'story' ? a?.name : o.kind === 'core' ? awake?.name : eq?.name;
  const art = o.kind === 'story' ? legend && artFor(legend.id) : o.kind === 'core' ? questArt(`core_${o.id}`) : equipmentArtFor(o.id);
  const kicker = offer ? `${storyPaceName(offer)} adventure` : o.kind === 'core' ? 'Awakening' : 'Equipment';
  return (
    <button className={`questcard hero-offer hero-offer-${o.kind}${art ? ' has-art' : ''}`} data-ping={pingKey} data-spec={`quest:${id}`} style={{ '--c': o.kind === 'core' ? '#35c987' : 'var(--gold)' } as CSSProperties} onClick={onBuy} aria-label={`Choose ${name}`}>
      {art && <img decoding="sync" className="questcard-art" src={art} alt="" aria-hidden />}
      <div className="questcard-head">
        <div className="questcard-tier">{kicker}</div>
        <div className="questcard-name">{name}</div>
      </div>
      <div className="questcard-body">
        {offer && a && legend ? (
          <>
            {([1, 2] as const).map((step) => (
              <div className="questcard-sect" key={step}>
                <div className="questcard-lbl">{goalLine(storyQuest(offer, step).goal).replace(/\*\*/g, '')}</div>
                <div className="questcard-txt"><MdText text={rewardLine(`Fable gains **+${STORY_GROWTH[step - 1]}/+${STORY_GROWTH[step - 1]}**. ${rewardLine(step === 1 ? a.r1 : a.r2).slice(0, -1)}`)} /></div>
              </div>
            ))}
            <div className="questcard-sect reward">
              <div className="questcard-lbl">{goalLine(storyQuest(offer, 3).goal).replace(/\*\*/g, '')}</div>
              <div className="questcard-txt"><b>{legend.name}.</b> <MdText text={legend.keywords.includes('R') ? `**Rise.** ${legend.text}` : legend.text} /></div>
            </div>
          </>
        ) : (
          <div className="questcard-sect reward"><div className="questcard-txt"><MdText text={o.kind === 'core' ? awakeningText(o.id, pulse) : eq?.text ?? ''} /></div></div>
        )}
      </div>
      <span className="questcard-gem" aria-hidden />
    </button>
  );
}
