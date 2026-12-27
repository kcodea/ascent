/**
 * FABLE'S ADVENTURE ON THE STORYTELLER'S POWER (owner 2026-12-27: "have the hero power show the current quest/objective as well or something?";
 * R-HERO-STORY-LOG-01). Once the adventure is picked, the power's hover shows its Quest with the live count and what Fable becomes; a tick once he
 * has. Static paint.
 */
import { storyQuest, type RunState } from '@game/sim';
import { CARD_INDEX, STORY_ADVENTURE_INDEX } from '@game/content';
import { rewardLine, storyGoalPlain } from './heroMinionText';
import { MdText } from './MdText';

export interface StoryLogView { name: string; done: boolean; goal: string; reward: string; count?: string }
/** Undefined before the pick, for any other hero, and once Fable is gone. */
export function storyLog(run: Pick<RunState, 'story' | 'board' | 'hand' | 'phase'>): StoryLogView | undefined {
  const offer = run.story?.picked === undefined ? undefined : run.story.offers[run.story.picked];
  const a = offer && STORY_ADVENTURE_INDEX[offer.adventure];
  if (!offer || !a) return undefined;
  const own = [...run.board, ...run.hand], done = own.some((c) => c.cardId === a.legend);
  const n = Math.max(-1, ...own.filter((c) => c.cardId === 'pip').map((c) => c.minionQuestProgress ?? 0)); // the Fable furthest along
  if (!done && n < 0) return undefined;
  const g = storyQuest(offer).goal;
  return {
    name: a.name, done, goal: rewardLine(storyGoalPlain(g)), reward: `Become the **${CARD_INDEX[a.legend]!.name}**.`,
    // in a fight the count under Fable is the live one, and this would lag behind it
    ...(!done && run.phase === 'recruit' ? { count: `${Math.min(g.count, n)}/${g.count}` } : {}),
  };
}
export function StoryLog({ log }: { log: StoryLogView }): JSX.Element {
  return (
    <span className={`storylog${log.done ? ' done' : ''}`}>
      <span className="sl-goal">
        <span><MdText text={log.goal} /></span>
        {log.done ? <span className="sl-mark" aria-label="Complete">{'\u2713'}</span> : log.count && <span className="sl-count">{log.count}</span>}
      </span>
      <span className="sl-pay"><MdText text={log.reward} /></span>
    </span>
  );
}
