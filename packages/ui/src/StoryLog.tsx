/**
 * FABLE'S ADVENTURE ON THE STORYTELLER'S POWER (owner 2026-12-27: "have the hero power show the current quest/objective as well or something? or
 * maybe the completed rewards show there?"; R-HERO-STORY-LOG-01). Once the adventure is picked, the power's hover shows all three Quests: the ones
 * done with a tick, the one he is on with its live count, and what is still to come. Static paint.
 */
import { Fragment } from 'react';
import { storyQuest, type RunState } from '@game/sim';
import { CARD_INDEX, STORY_ADVENTURE_INDEX } from '@game/content';
import { rewardLine, storyGoalPlain } from './heroMinionText';
import { MdText } from './MdText';

export interface StoryLogRow { step: 1 | 2 | 3; state: 'done' | 'now' | 'later'; goal: string; reward: string; count?: string }
/** Undefined before the pick, for any other hero, and once Fable is gone. */
export function storyLog(run: Pick<RunState, 'story' | 'board' | 'hand' | 'phase'>): { name: string; rows: StoryLogRow[] } | undefined {
  const offer = run.story?.picked === undefined ? undefined : run.story.offers[run.story.picked];
  const a = offer && STORY_ADVENTURE_INDEX[offer.adventure];
  if (!offer || !a) return undefined;
  const own = [...run.board, ...run.hand], grown = own.find((c) => c.cardId === a.legend);
  const stepOf = (c: (typeof own)[number]): number => { const r = c.minionQuestRolled?.reward; return r?.kind === 'story' ? r.step : 3; };
  const fable = grown ?? own.filter((c) => c.cardId === 'pip' && c.minionQuestRolled).sort((p, q) => stepOf(q) - stepOf(p))[0];
  if (!fable) return undefined;
  const at = grown ? 4 : stepOf(fable) + (fable.minionQuestDone ? 1 : 0);
  return { name: a.name, rows: ([1, 2, 3] as const).map((step) => {
    const g = storyQuest(offer, step).goal, now = step === at && !fable.minionQuestDone;
    const pay = step === 3 ? `become the **${CARD_INDEX[a.legend]!.name}**` : step === 1 ? (fable.golden ? a.r1Gild : a.r1) : fable.golden ? a.r2Gild : a.r2;
    return {
      step, state: step < at ? 'done' : now ? 'now' : 'later', goal: rewardLine(storyGoalPlain(g)), reward: rewardLine(pay),
      // in a fight the count under Fable is the live one, and this would lag behind it
      ...(now && run.phase === 'recruit' ? { count: `${Math.min(g.count, fable.minionQuestProgress ?? 0)}/${g.count}` } : {}),
    };
  }) };
}
export function StoryLog({ log }: { log: NonNullable<ReturnType<typeof storyLog>> }): JSX.Element {
  return (
    <span className="storylog">
      {log.rows.map((r) => (
        <Fragment key={r.step}>
          <span className={`sl-mark ${r.state}`} aria-label={r.state === 'done' ? 'Complete' : undefined}>{r.state === 'done' ? '\u2713' : r.step}</span>
          <span className={`sl-row ${r.state}`}>
            <span className="sl-goal"><span><MdText text={r.goal} /></span>{r.count && <span className="sl-count">{r.count}</span>}</span>
            <span className="sl-pay"><MdText text={r.reward} /></span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}
