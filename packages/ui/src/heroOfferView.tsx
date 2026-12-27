/**
 * THE TWO HEROES' CHOICES ON THE DISCOVER SCREEN (owner 2026-12-26: "the adventure select aesthetic needs to match our
 * discover aesthetic ... mouseover should show the evolved minion reward you get"). Fable's adventures, the Core's
 * Awakenings and the Inventor's Equipment are each three ordinary Discover options: the tile is the real card you end up
 * with, its caption says what the pick is (an adventure: all three goals, each with its reward), and hovering opens that card.
 */
import type { ReactNode } from 'react';
import { heroOfferOf, storyPaceName, storyQuest, type RunState } from '@game/sim';
import { CARD_INDEX, shardCardText, CORE_AWAKENING_INDEX, EQUIPMENT_INDEX, STORY_ADVENTURE_INDEX } from '@game/content';
import type { CardView } from './Card';
import { equipmentArtFor } from './art';
import { coreAwakeningArt } from './coreFace';
import { awakeningText, rewardLine, storyGoalLine } from './heroMinionText';
import { liveBoardView } from './instView';
import { MdText } from './MdText';

export interface HeroOfferView { title: string; noun: string; cards: CardView[]; captions: ReactNode[]; occasion: string; /** Fable's adventures: drawn as scrolls (`StoryScrolls`). */ adventures?: string[] }

/** The open choice as Discover options; undefined for an ordinary quest offer. */
export function heroOfferView(run: RunState): HeroOfferView | undefined {
  const ids = run.questOffer;
  const kind = ids?.[0] === undefined ? undefined : heroOfferOf(ids[0])?.kind;
  if (!ids || !kind) return undefined;
  const own = [...run.board, ...run.hand];
  const cards: CardView[] = [], captions: ReactNode[] = [];
  for (const offerId of ids) {
    const id = heroOfferOf(offerId)!.id;
    if (kind === 'story') {
      const offer = run.story!.offers.find((o) => o.adventure === id)!;
      const a = STORY_ADVENTURE_INDEX[id]!, legend = CARD_INDEX[a.legend]!;
      // Fable keeps his stats, so the legend shows them.
      const fable = own.find((c) => c.cardId === 'pip');
      const goals = ([1, 2, 3] as const).map((q) => storyGoalLine(storyQuest(offer, q).goal, id, q));
      cards.push({
        name: legend.name, cardId: legend.id, tribe: legend.tribe, tier: legend.tier, keywords: legend.keywords, text: legend.text,
        attack: fable?.attack ?? 2, health: fable?.health ?? 1, baseAttack: legend.attack, baseHealth: legend.health,
      });
      captions.push(
        <>
          <span className="ho-name sc-ink">{a.name}</span>
          <span className="ho-kind sc-ink">{storyPaceName(offer)} adventure</span>
          <ol className="ho-steps">
            {([1, 2, 3] as const).map((q) => (
              <li key={q} className="sc-ink">
                <div className="ho-goal"><MdText text={goals[q - 1]!} /></div>
                <div className="ho-reward">
                  {q === 3 ? <><b>Becomes the {legend.name}</b><span><MdText text={legend.text} /></span></>
                    : <span><MdText text={rewardLine(q === 1 ? a.r1 : a.r2)} /></span>}
                </div>
              </li>
            ))}
          </ol>
        </>,
      );
    } else if (kind === 'core') {
      const core = own.find((c) => c.core)!;
      // The Core as it will stand once awakened: its own card, stats and Shards, with this Awakening on it.
      const as = { ...core, core: { ...core.core!, awake: [id, ...core.core!.awake] } };
      const view = liveBoardView(as, run);
      cards.push({ ...view, name: CORE_AWAKENING_INDEX[id]!.name, artUrl: coreAwakeningArt(id) });
      captions.push(<><span className="ho-name">{CORE_AWAKENING_INDEX[id]!.name}</span><span className="ho-text"><MdText text={awakeningText(id, core.core!.pulse)} /></span></>);
    } else if (kind === 'shard') {
      const shard = CARD_INDEX[id]!, text = shardCardText(id, own.find((c) => c.core)?.core!.pulse ?? 1);
      cards.push({ name: shard.name, cardId: id, tribe: 'neutral', attack: 0, health: 0, keywords: [], text, spell: true, tier: shard.tier });
      captions.push(<><span className="ho-name">{shard.name}</span><span className="ho-text"><MdText text={text} /></span></>);
    } else {
      const eq = EQUIPMENT_INDEX[id]!;
      cards.push({ name: eq.name, cardId: `equipment:${id}`, artUrl: equipmentArtFor(id), tribe: 'neutral', attack: 0, health: 0, keywords: [], text: eq.text, spell: true, tier: 1 });
      captions.push(<><span className="ho-name">{eq.name}</span><span className="ho-kind">Free this turn, two uses</span><span className="ho-text"><MdText text={eq.text} /></span></>);
    }
  }
  const words = { story: ['Choose an Adventure', 'Adventures'], core: ['The Core Awakens', 'Awakenings'], equip: ['Discover', 'Equipment'], shard: ['Discover a Shard', 'Shards'] }[kind]!;
  return { title: words[0]!, noun: words[1]!, cards, captions, occasion: `hero:${run.seed}:${run.wave}:${ids.join(',')}`, adventures: kind === 'story' ? ids.map((i) => heroOfferOf(i)!.id) : undefined };
}
