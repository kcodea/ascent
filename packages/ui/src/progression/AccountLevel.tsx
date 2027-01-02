import { useEffect, useState } from 'react';
import { type ProgressionProfile } from '@game/progression';
import { fetchPublicProgression } from './progressionRemote';
import { mirrorFor, useProgression } from './progressionStore';

/**
 * ACCOUNT LEVEL on the Career page (2026-09-27): Level + XP bar + equipped title, public for every player, plus
 * a small "save your progress" reminder on an ANONYMOUS owner's own page. Hidden entirely until the feature is
 * on (the capability probe), so the page is unchanged before the owner runs the SQL.
 *
 * CRATES (2026-09-28): on your OWN page, once the crates migration is live, a Collection button (with the count
 * of sealed crates) opens the Collection screen (`CollectionScreen.tsx`, its own page since 2026-09-28): open
 * crates, see and equip your titles. Back from it returns here.
 */

/** The progression a Career page shows: your own mirror, or a viewed player's public row (read once per id).
 *  Null while unknown / off / not found. */
export function useCareerProgression(userId: string | null, own: boolean): ProgressionProfile | null {
  const capability = useProgression((s) => s.capability);
  const mirror = useProgression((s) => s.mirror);
  const [viewed, setViewed] = useState<{ userId: string; profile: ProgressionProfile | null } | null>(null);
  useEffect(() => {
    if (own || capability !== 'on' || !userId || viewed?.userId === userId) return;
    let live = true;
    void fetchPublicProgression(userId).then((p) => { if (live) setViewed({ userId, profile: p ?? null }); });
    return () => { live = false; };
  }, [own, capability, userId, viewed?.userId]);
  if (capability !== 'on' || !userId) return null;
  if (own) return mirrorFor(userId, mirror) ?? { accountXp: 0, accountLevel: 1, revision: 0, equippedTitleId: null, titles: [] };
  return viewed?.userId === userId ? viewed.profile : null;
}

