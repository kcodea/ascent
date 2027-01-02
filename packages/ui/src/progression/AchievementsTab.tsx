import { useMemo, useRef, useState } from 'react';
import { loadSocial, peekSocial, useSocial } from '../socialCache';
import { activeSet } from '@game/content';
import { ACHIEVEMENT_CATEGORIES, type AchievementCategory } from '@game/progression';
import { Icon } from '../Icon';
import { sfx } from '../sfx';
import { remoteEnabled } from '../remoteBoards';
import {
  achievementView,
  type AchievementFilter, type AchievementView,
} from './achievementsModel';
import { fetchAchievementCompletions, fetchOwnAchievementProgress, fetchRetiredAchievementIds, type AchievementCompletionRow } from './progressionRemote';
import { AchievementsPh, AchievementsPhGhost } from './ph/AchievementsPh';
import './achievements.css';

/**
 * THE CAREER "ACHIEVEMENTS" TAB (achievements batch 1, owner 2026-09-28: "we'll need an achievements tab in career
 * next to practice. most should show, with their reward, but the hidden ones will be blurred or say "Hidden"").
 *
 * The Collection's visual language (the gold-rimmed panel, a category strip with done / total, filter chips, a
 * tile album): categories Career, Ranked, Heroes, Economy and Build, Mechanics, Runes, Set 2 (grouped by tribe),
 * Combat and Milestones (the 2026-10-03 150);
 * filters All / Completed / In progress. A tile shows the name, the exact requirement, the reward ("+150 XP"), a
 * progress bar on the owner's own page for a counting achievement, and the completion date once done. A hidden one
 * is a blurred "Hidden" tile. Visible on anyone's Career: completions are public, progress values are the owner's.
 *
 * Read once per page owner the first time the tab is shown (like the Practice tab). Static tiles: no looping
 * animation, the list only re-renders on a tab or filter change. Only the CURRENT category's
 * tiles mount (Heroes, the largest, is 222 after the 2026-10-03 150), and each group skips layout and paint while
 * it is off screen (`content-visibility: auto` in achievements.css), so the 446-entry registry stays cheap.
 */
export interface AchievementsTabProps {
  userId: string;
  /** Your own Career: progress bars show. */
  own: boolean;
  /** The page owner's display name (empty-state copy). */
  ownerName: string;
}

type Loaded = { userId: string; completions: AchievementCompletionRow[] | null; progress: Record<string, number> | null; retired: string[] };

const TAB_KEY = 'ascent.career.achievements.cat';
function loadCat(): AchievementCategory {
  try {
    const v = localStorage.getItem(TAB_KEY);
    return (ACHIEVEMENT_CATEGORIES as readonly string[]).includes(v ?? '') ? v as AchievementCategory : 'career';
  } catch { return 'career'; }
}

/** The memory of a player's achievements (socialCache): seen data paints at once, refreshes quietly. */
const achKey = (userId: string, own: boolean): string => `career:ach:${userId}:${own ? 'own' : 'view'}`;
async function readAchievements(userId: string, own: boolean): Promise<Loaded> {
  const [completions, progress, retired] = await Promise.all([
    fetchAchievementCompletions(userId),
    own ? fetchOwnAchievementProgress() : Promise.resolve(undefined),
    fetchRetiredAchievementIds(),
  ]);
  const prev = peekSocial<Loaded>(achKey(userId, own))?.data;
  if (!completions && prev) return prev; // a failed refresh never blanks what is on screen
  return { userId, completions: completions ?? null, progress: progress ?? null, retired: retired ?? [] };
}
/** Read them ahead of the tab (the Career page does, on open). */
export function warmAchievements(userId: string, own: boolean): void { void loadSocial(achKey(userId, own), () => readAchievements(userId, own)); }

/** Are they in hand already (the page holds its arrival for them)? */
export const achievementsSeen = (userId: string, own: boolean): boolean => !!peekSocial<Loaded>(achKey(userId, own));

export function AchievementsTab({ userId, own, ownerName }: AchievementsTabProps): JSX.Element {
  const seen = useSocial<Loaded>(remoteEnabled() ? achKey(userId, own) : null, () => readAchievements(userId, own));
  const [cat, setCat] = useState<AchievementCategory>(loadCat);
  const [filter, setFilter] = useState<AchievementFilter>('all');

  const mine = seen ?? null;
  // Fades in only after a wait: seen data paints as it is.
  const waited = useRef(!mine);

  const view: AchievementView | null = useMemo(() => (mine && mine.completions
    ? achievementView({ completions: mine.completions, progress: own ? mine.progress ?? {} : null, retired: mine.retired, activeSetId: activeSet().id })
    : null), [mine, own]);

  if (!mine) return <AchievementsPhGhost />;
  if (!view) {
    return (
      <div className="cv2-panel cv2-none">
        <div className="cv2-state-ico"><Icon name="mute" /></div>
        <div className="cv2-state-title">Couldn’t reach the server</div>
        <div className="cv2-state-body">Check your connection and try again.</div>
        <button type="button" className="cv2-btn pressable" onClick={() => { sfx.pulse(); void loadSocial(achKey(userId, own), () => readAchievements(userId, own), { force: true }); }}>Retry</button>
      </div>
    );
  }

  const current = view.categories.find((c) => c.id === cat) ?? view.categories[0]!;
  const pickCat = (c: AchievementCategory): void => {
    if (c === cat) return;
    sfx.pulse();
    setCat(c);
    try { localStorage.setItem(TAB_KEY, c); } catch { /* ignore */ }
  };
  const pickFilter = (f: AchievementFilter): void => { if (f !== filter) setFilter(f); };
  return (
    <AchievementsPh
      view={view} own={own} ownerName={ownerName} category={current} pickCategory={pickCat}
      filter={filter} setFilter={pickFilter} fadeIn={waited.current}
    />
  );
}

