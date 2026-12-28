/**
 * THE PARTY HOME's IN-PLACE MODE OPTIONS (prototype, owner 2026-11-02: "build this screen into the new ui flow as well, it
 * all needs to flow beautifully and seamlessly"). A mode with options shows them in ONE panel beside the party's cards,
 * never on a separate page; START reads them. Every option and rule of the old screens is kept:
 *  - PRACTICE (PracticeOptions.tsx): Sandbox | God Mode, then Locations (DEV), Heroes, Health, Time (the hint reads the run's
 *    real Gold Fuse threshold, `fuseGoldOf`), Opponent Rank (greyed, with the reason, for a dev set), Tribes. God Mode
 *    greys the Sandbox rows and lists what it gives you. Writes the same store draft (`setPracticeDraft`, persisted).
 *  - GAUNTLET (gauntlet/StageSelect.tsx): the ten stages with their state; pick one, START opens its hero picker.
 *  - VERSUS 1v1 / GROUP / DUOS: `RoomRulesPanel` in versusRoomHome.tsx.
 *  - UNRANKED (owner 2026-12-02): the current Location Trial, its place's painting, its rift and what is different.
 * Built from the shell kit only. Static paint.
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { activeSet, gauntletStage, liveSets, type SetId } from '@game/content';
import {
  normalizePracticeRank, normalizePracticeTribes, PRACTICE_RANKS, practicePlaceChoices, playerPracticeSetOf, practiceSetOf, practiceSetOptions, practiceTribeOptions,
  togglePracticeTribe, RIFTS, type PracticeConfig, type PracticeRank, type PracticeTribe, type UnrankedTrial,
} from '@game/sim';
import { locationArt, locationName, locationOfSet, type LocationDef } from '../locationReveal/locations';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { fuseGoldOf } from '../goldClock';
import { warmRankedGate } from '../rankedGate/RankedGate';
import { foePortrait } from '../gauntlet/foePortrait';
import { clearedStages, GAUNTLET_STAGE_COUNT, gauntletAccountMode, gauntletProgressVersion, stageSlotState, subscribeGauntletProgress, type StageSlotState } from '../gauntlet/gauntletProgress';
import { PhChip, PhRow, PhSelect, PhTabs, phNum, useSlideMarker } from './kit';

// ── PRACTICE ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const HERO_MODES = [{ value: 'beginner' as const, label: 'Beginner' }, { value: 'all' as const, label: 'All' }];
const HEALTH: { value: PracticeConfig['health']; label: string }[] = [{ value: 'unlimited', label: 'Unlimited' }, { value: 'normal', label: 'Normal' }];
const TIMES: { value: PracticeConfig['timeMult']; label: ReactNode }[] = [
  { value: 1, label: phNum('1x') }, { value: 2, label: phNum('2x') }, { value: 3, label: phNum('3x') }, { value: 4, label: phNum('4x') }, { value: 0, label: 'Unlimited' },
];
const RANK_LABEL: Record<PracticeRank, string> = { all: 'All Ranks', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };
const RANKS = PRACTICE_RANKS.map((value) => ({ value, label: RANK_LABEL[value] }));
const GOD_FEATURES: [string, string][] = [
  ['999 Gold', 'Buy, roll and level up as much as you like.'],
  ['No timer', 'Every turn waits for you.'],
  ['Any card', 'Put any minion or spell straight into your shop.'],
  ['Any rune', 'Take any rune at any time.'],
  ['Pick the opponent', 'Choose which round your next opponent comes from.'],
  ['Nothing is saved', 'No rating, no history. Experiment freely.'],
];
/** Sandbox | God Mode wear a medallion before their name, like the mode tabs (owner 2026-11-06: "select two medallions for
 *  Sandbox and Godmode to use for now. i can provide new ones later"). Placeholders: Choose One and Power. */
function PracticeTypeLabel({ art, name }: { art: string; name: string }): JSX.Element {
  return (
    <span className="pho-typelbl">
      <span className="pho-typeicon" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}medallions/${art}.webp`} alt="" draggable={false} decoding="sync" /></span>
      <span>{name}</span>
    </span>
  );
}

/** Practice's fuse: Practice is never pinned to a medal, so this is the plain threshold (R-TIMER-FUSE-02). */
const PRACTICE_FUSE = fuseGoldOf({ mode: 'practice', medalAtStart: undefined });

export function PracticePanel() {
  const cfg = useGame((s) => s.practiceDraft);
  const setDraft = useGame((s) => s.setPracticeDraft);
  const god = cfg.godMode === true;
  const setId = import.meta.env.DEV ? practiceSetOf(cfg) : playerPracticeSetOf(cfg);
  const devSet = import.meta.env.DEV && !practiceSetOptions().find((o) => o.id === setId)?.live;
  const setOptions = useMemo(() => (import.meta.env.DEV ? practiceSetOptions() : practicePlaceChoices()).map((o) => ({ value: o.id as SetId, label: o.name })), []);
  useEffect(() => { warmRankedGate({ fx: false }); }, []); // START closes the gate: its art and cues are ready first
  // God Mode keeps one pick of its own, the location: the live places only (R-SEASON-03, owner 2026-12-28).
  const godPlaces = useMemo(() => practicePlaceChoices().map((o) => ({ value: o.id, label: o.name })), []);
  const pickPlace = (v: SetId): void => { sfx.tick(); setDraft({ setId: v, tribes: normalizePracticeTribes(cfg.tribes, v) }); };
  const tribes: { value: PracticeTribe | null; label: string }[] = [
    { value: null, label: 'Normal' },
    ...practiceTribeOptions(setId).map((t) => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) })),
  ];
  const rank = normalizePracticeRank(cfg.rank);
  const pick = <K extends keyof PracticeConfig>(k: K) => (v: PracticeConfig[K]): void => { sfx.tick(); setDraft({ [k]: v } as Partial<PracticeConfig>); };
  return (
    <>
      {/* Sandbox | God Mode: the menu's own sliding-glow tabs, not a pair of buttons (owner 2026-11-06: "too buttony"). */}
      <div className="pho-modes">
        <PhTabs label="Practice type" value={god ? 'god' : 'sandbox'} onChange={(v) => { sfx.tick(); setDraft({ godMode: v === 'god' }); }}
          tabs={[{ id: 'sandbox', label: <PracticeTypeLabel art="mode-sandbox" name="Sandbox" /> }, { id: 'god', label: <PracticeTypeLabel art="mode-godmode" name="God Mode" /> }]} />
        <span className="pho-hint">{god ? 'A fixed setup with every tool unlocked.' : 'Set the game up your way.'}</span>
      </div>
      {god && godPlaces.length > 0 && (
        <div className="pho-rows">
          <OptRow label="Locations" multi isOn={(v) => v === playerPracticeSetOf(cfg)} options={godPlaces} hint="Where this game is played." onPick={pickPlace} />
        </div>
      )}
      {god ? (
        <div className="pho-god" aria-label="What God Mode gives you">
          {GOD_FEATURES.map(([t, x]) => <div key={t} className="pho-godrow"><span>{t}</span><span>{x}</span></div>)}
        </div>
      ) : (
        <div className="pho-rows">
          {setOptions.length > 0 && (
            // Five places since Cascades (2026-11-29): one strip cut every name short ("Cascad"), so this row uses the
            // three-a-row grid the Tribes row has, with the one pick lit. A player sees it once several places are live (R-SEASON-03).
            <OptRow label="Locations" multi isOn={(v) => v === setId} options={setOptions}
              hint={devSet ? 'Dev builds only. Your opponents are bots playing here.' : 'Where this game is played.'}
              onPick={pickPlace} />
          )}
          <OptRow label="Heroes" value={cfg.heroes ?? 'beginner'} options={HERO_MODES} onPick={pick('heroes')}
            hint={(cfg.heroes ?? 'beginner') === 'beginner' ? 'Pick from three starter heroes: Indy, Warden and Keshi.' : 'Pick from every hero.'} />
          <OptRow label="Health" value={cfg.health} options={HEALTH} onPick={pick('health')}
            hint={cfg.health === 'unlimited' ? "You can't be eliminated." : 'Real damage. Last one standing wins.'} />
          <OptRow label="Time" value={cfg.timeMult} options={TIMES} onPick={pick('timeMult')}
            hint={cfg.timeMult === 0 ? 'No shop timer. Take as long as you like.' : `Shop timer length. It starts once you spend ${PRACTICE_FUSE} Gold in a turn.`} />
          {/* A dropdown (owner 2026-11-06: "change opponent rank to a dropdown"). */}
          <div className={devSet ? 'pho-opt off' : 'pho-opt'} role="group" aria-label="Opponent rank">
            <span className="pho-optlbl">Opponent rank</span>
            <PhSelect className="pho-select" label="Opponent rank" value={rank} options={RANKS} onChange={pick('rank')} disabled={devSet} />
            <span className="pho-hint">{devSet ? 'Not used. Bots play here.' : rank === 'all' ? 'Recorded players of every rank.' : `The recorded players a ${RANK_LABEL[rank]} player meets in ranked games.`}</span>
          </div>
          <OptRow label="Tribes" multi isOn={(v) => (v === null ? cfg.tribes.length === 0 : cfg.tribes.includes(v))} options={tribes}
            onPick={(v) => { sfx.tick(); setDraft({ tribes: togglePracticeTribe(cfg.tribes, v, setId) }); }}
            hint={`Pick as many as you like. They join the Neutrals. Normal has all ${tribes.length - 1}.`} />
        </div>
      )}
    </>
  );
}

/**
 * ONE PRACTICE OPTION (owner 2026-11-06: "it needs dividers, and elements we've used elsewhere. its too buttony"): its label, a
 * strip of plain text choices split by faint gold hairlines with the menu's sliding glow under the pick, and its hint. A
 * multi-pick row (Tribes) lights every picked choice in place instead, in rows of three. Rows are split by a hairline (CSS).
 */
function OptRow<T extends string | number | null>({ label, options, value, isOn, onPick, hint, disabled, multi }: {
  label: string; options: readonly { value: T; label: ReactNode }[]; value?: T; isOn?: (v: T) => boolean;
  onPick: (v: T) => void; hint: string; disabled?: boolean; multi?: boolean;
}) {
  const lit = (v: T): boolean => (isOn ? isOn(v) : v === value);
  const barRef = useSlideMarker<HTMLDivElement>(multi ? null : value);
  return (
    <div className={disabled ? 'pho-opt off' : 'pho-opt'} role="group" aria-label={label}>
      <span className="pho-optlbl">{label}</span>
      <div ref={multi ? undefined : barRef} className={multi ? 'pho-optbar multi' : 'pho-optbar phk-slides'}>
        {!multi && <i className="phk-slide" aria-hidden="true" />}
        {options.map((o) => (
          <button key={String(o.value)} type="button" className={lit(o.value) ? 'pho-optbtn on' : 'pho-optbtn'} aria-pressed={lit(o.value)} disabled={disabled}
            onClick={() => { if (multi || !lit(o.value)) onPick(o.value); }}>{o.label}</button>
        ))}
      </div>
      <span className="pho-hint">{hint}</span>
    </div>
  );
}

// ── GAUNTLET ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const STAGE_TAG: Record<StageSlotState, string | null> = { available: null, cleared: 'Cleared', locked: 'Locked', soon: 'Coming soon', draft: 'Draft' };
export const stagePlayable = (s: StageSlotState): boolean => s === 'available' || s === 'cleared' || s === 'draft';

export function useGauntletStages() {
  const version = useSyncExternalStore(subscribeGauntletProgress, gauntletProgressVersion);
  const accountKey = useGame((s) => `${s.account.userId ?? ''}:${s.account.anonymous}`);
  return useMemo(() => {
    const cleared = clearedStages();
    return Array.from({ length: GAUNTLET_STAGE_COUNT }, (_, i) => {
      const n = i + 1;
      return { n, stage: gauntletStage(n), state: stageSlotState(n, { dev: import.meta.env.DEV, cleared }) };
    });
  }, [version, accountKey]); // not read inside: they are the re-read signals
}

export function GauntletPanel({ selected, onSelect }: { selected: number | null; onSelect: (n: number) => void }) {
  const stages = useGauntletStages();
  const soon = stages.filter((x) => x.state === 'soon');
  const shown = stages.filter((x) => x.state !== 'soon');
  return (
    <>
      {gauntletAccountMode() === 'local' && (
        <div className="pho-note">
          <span>Not signed in. Progress stays on this device and clears grant no chests.</span>
        </div>
      )}
      <div className="pho-stages" role="list">
        {shown.map(({ n, stage, state }) => {
          const playable = stagePlayable(state);
          return (
            <PhRow key={n} className={`pho-stage${playable ? '' : ' off'}`} selected={selected === n}
              lead={<span className="pho-stagelead"><span className="pho-stagenum">{n}</span><span className="ph-fportrait">{foePortrait(n).art && <img src={foePortrait(n).art} alt="" draggable={false} decoding="sync" />}</span></span>}
              title={stage?.name ?? `Stage ${n}`}
              sub={state === 'locked' ? `Clear Stage ${n - 1} to unlock` : state === 'cleared' ? 'Already cleared. No chest for replays.' : undefined}
              right={STAGE_TAG[state] ? <PhChip tone={state === 'cleared' ? 'teal' : 'neutral'}>{STAGE_TAG[state]}</PhChip> : undefined}
              onClick={playable ? () => { sfx.tick(); onSelect(n); } : undefined} label={`Stage ${n}${stage ? `, ${stage.name}` : ''}`} />
          );
        })}
      </div>
      {soon.length > 0 && <span className="pho-hint">{soon.length === 1 ? `Stage ${soon[0]!.n} is coming soon.` : `Stages ${soon[0]!.n} to ${soon[soon.length - 1]!.n} are coming soon.`}</span>}
    </>
  );
}

// ── UNRANKED ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * THE CURRENT LOCATION TRIAL (owner 2026-12-02, R-UNRANKED-01): its place's painting (the reveal's own flat art, the blurred
 * copy under it while it loads), the rift on a gold chip, the trial's name and line, then what is different, one row each.
 * Motion is one-shot transform / opacity only: the painting settles, a light passes once, the rows rise in turn.
 */
export function UnrankedPanel({ trial }: { trial: UnrankedTrial | null }) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { warmRankedGate({ fx: false }); }, []); // START closes the gate: its art and cues are ready first
  if (!trial) {
    return (
      <div className="pho-note"><span>No trial is open right now. Check back soon.</span></div>
    );
  }
  // The standard game shows the live location. With several live the place is rolled at Start (R-SEASON-02), so it shows them all.
  const places = trial.setId ? [] : liveSets();
  const place = places.length > 1 ? null : locationOfSet(trial.setId ?? activeSet().id);
  const arts = places.length > 1 ? places.map((s) => locationOfSet(s.id)).filter((l): l is LocationDef => !!l) : [];
  const rift = trial.rift ? RIFTS[trial.rift] : null;
  const focus = place ? ({ '--pho-fx': `${Math.round(place.focus[0] * 100)}%`, '--pho-fy': `${Math.round(place.focus[1] * 100)}%` } as CSSProperties) : undefined;
  return (
    <div className="pho-trial">
      <div className={loaded ? 'pho-trialart in' : 'pho-trialart'} style={focus}>
        {place && <img className="pho-trialblur" src={locationArt(place.id, 'blur')} alt="" draggable={false} decoding="sync" />}
        {place && <img className="pho-trialimg" src={locationArt(place.id, 'flat')} alt="" draggable={false} decoding="sync" onLoad={() => setLoaded(true)} />}
        {arts.length > 0 && <div className="pho-trialtrio">{arts.map((l) => <img key={l.id} src={locationArt(l.id, 'flat')} alt="" draggable={false} decoding="sync" />)}</div>}
        <i className="pho-trialsheen" aria-hidden="true" />
        <span className="pho-trialkind">{trial.rankedTable ? 'No rank at stake' : 'Location Trial'}</span>
        {rift && <PhChip tone="gold" className="pho-trialrift"><span>Rift</span><i aria-hidden="true" /><b>{rift.name}</b></PhChip>}
        <span className="pho-trialplace">{place ? locationName(place) : places.length > 1 ? 'A random location' : trial.name}</span>
      </div>
      <div className="pho-trialhead">
        <span className="pho-trialname">{trial.name}</span>
        <span className="pho-hint">{trial.blurb}</span>
      </div>
      <div className="pho-trialrules" role="list" aria-label={trial.rankedTable ? 'How it works' : 'What is different'}>
        {trial.rules.map((r, i) => (
          <div key={r.title} className="pho-trialrule" role="listitem" style={{ '--pho-i': i } as CSSProperties}>
            <span className="pho-triallead" aria-hidden="true">{phNum(r.lead)}</span>
            <span className="pho-trialtext"><b>{r.title}</b><span>{r.text}</span></span>
          </div>
        ))}
      </div>
      <span className="pho-hint pho-trialnote">No rank on the line. Win or lose, your rank stays put.</span>
    </div>
  );
}
