import { useMemo, useState } from 'react';
import type { BoardMinion, Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { settleMinionQuests, syncMinionQuests, type BoardCard, type RunState } from '@game/sim';
import { stagedBoard } from './sandboxEdit';
import { artFor } from './art';
import { ensureDefsReady } from './fx/playDef';
import { evolveCardElement, playEvolve, playQuestComplete, setQuestSfxOverride, type QuestFxBox } from './questFx/questFx';
import { QUEST_SFX_CUES, type QuestSfxCue } from './questFx/questFxConfig';
import sfxReport from './questFx/sfxReport.json';

/** Every take of every sound cue (`scripts/quest-fx/process.py` wrote them), by `<cue>-<a..f>`. DEV only. */
const SFX_TAKES = import.meta.glob('./questFx/sfxCandidates/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const takeUrl = (cue: QuestSfxCue, v: string): string | undefined => SFX_TAKES[`./questFx/sfxCandidates/${cue}-${v}.mp3`];
/** Every candidate this cue has. */
const takeLetters = (cue: QuestSfxCue): string[] => ['a', 'b', 'c', 'd', 'e', 'f', 'g'].filter((v) => !!takeUrl(cue, v));
/** Round 7 (owner 2026-11-30): shimmer and arrive are LOCKED ("the quest shimmer and arrive is fine"); the other five were
 *  rebuilt from sounds the game already ships (existing / composite) plus two generated takes each. */
const LOCKED: readonly QuestSfxCue[] = ['quest-shimmer', 'quest-arrive'];
type R7 = { cues: Record<string, { takes: Record<string, { kind: string; label: string }> }>; evolveFull: Record<string, { label: string }> };
const r7 = (sfxReport as unknown as { round7?: R7 }).round7;
const takeInfo = (cue: QuestSfxCue, v: string): { kind: string; label: string } | undefined => r7?.cues[cue]?.takes[v];
/** EVOLVE AS ONE CLIP: one file covering the whole evolve, played on the evolve's first cue; the other three are muted. */
const FULL_TAKES = Object.keys(r7?.evolveFull ?? {});
const fullUrl = (v: string): string | undefined => SFX_TAKES[`./questFx/sfxCandidates/evolve-full-${v}.mp3`];
function chooseFull(v: string | null): void {
  const rest: QuestSfxCue[] = ['evolve-whoosh', 'evolve-reveal', 'evolve-land'];
  if (!v) { setQuestSfxOverride('evolve-charge', null); for (const c of rest) setQuestSfxOverride(c, null); return; }
  const url = fullUrl(v);
  if (!url) return;
  let el = takeEls.get(url);
  if (!el) { el = new Audio(url); el.preload = 'auto'; takeEls.set(url, el); }
  setQuestSfxOverride('evolve-charge', el);
  for (const c of rest) setQuestSfxOverride(c, 'mute');
  try { el.currentTime = 0; el.volume = 0.7; void el.play(); } catch { /* not ready yet */ }
}
const defaultTake = (cue: QuestSfxCue): string => (sfxReport as { cues: Record<string, { pick: string }> }).cues[cue]?.pick ?? 'a';
const takeEls = new Map<string, HTMLAudioElement>();
/** Audition a take: the effects play it for this cue until another is picked. The default take clears the override. */
function chooseTake(cue: QuestSfxCue, v: string): void {
  const url = takeUrl(cue, v);
  if (!url) return;
  let el = takeEls.get(url);
  if (!el) { el = new Audio(url); el.preload = 'auto'; takeEls.set(url, el); }
  setQuestSfxOverride(cue, v === defaultTake(cue) ? null : el);
  try { el.currentTime = 0; el.volume = 0.7; void el.play(); } catch { /* not ready yet */ }
}
import { useGame } from './store';
import { useDraggablePanel } from './useDraggablePanel';

/**
 * DEV-only: replay the QUEST (minion keyword) presentation on demand, through the REAL paths, without playing a game.
 *
 *  - Put a Quest minion on the board, one short of its goal (its tally shows under the card).
 *  - +1: one more count, so the tally ticks.
 *  - Complete in the Shop: fills the counter and runs the sim's own `settleMinionQuests`, so the Shop plays exactly
 *    what a real completion plays (Quest complete, then the reward: an evolve chains its evolve).
 *  - Fight: stages a fight against sandbags with the minion one hit short, so the Quest completes (and evolves) on
 *    its own beats mid-combat. "Enemy side" puts the same minion on the foe's board instead (the sides are symmetric).
 *    Only a Quest that counts in combat can finish there; a "deals damage" Quest always does.
 * Use it in a SCENE BUILDER run (Dev menu): it edits the live run, and a staged fight pins the foe board the way
 * the Scene Builder does (`sandboxFoeWave`).
 */
const QUEST_CARDS = (): { id: string; name: string; label: string }[] =>
  Object.values(CARD_INDEX)
    .filter((c) => !!c.quest)
    .map((c) => ({ id: c.id, name: c.name, label: `${c.name} (${c.quest!.goal.kind} ${c.quest!.goal.count}, ${c.quest!.reward.kind})` }))
    .sort((a, b) => a.name.localeCompare(b.name));

let nextUid = 1;
const LAB_UID = 'questlab';

const labCard = (run: RunState): BoardCard | undefined => run.board.find((c) => c.uid.startsWith(LAB_UID) && !!CARD_INDEX[c.cardId]?.quest);

function putOnBoard(cardId: string, short: number): string | null {
  const run = useGame.getState().run;
  const def = CARD_INDEX[cardId];
  if (!run || !def?.quest) return 'Start a Scene Builder run first.';
  if (run.phase !== 'recruit') return 'Wait for the Shop.';
  const board = run.board.filter((c) => !c.uid.startsWith(LAB_UID));
  if (board.length >= 7) return 'The board is full. Sell a minion first.';
  const uid = `${LAB_UID}${nextUid++}`;
  const card = {
    uid, cardId, tribe: def.tribe, attack: def.attack, health: Math.max(def.health, 30), keywords: [...def.keywords] as Keyword[], golden: false,
    minionQuestOwner: uid, minionQuestProgress: Math.max(0, def.quest.goal.count - short),
  } as BoardCard;
  useGame.setState({ run: { ...run, board: [...board, card] } });
  return null;
}

function tick(): string | null {
  const run = useGame.getState().run;
  const card = run && labCard(run);
  if (!run || !card) return 'Put a Quest minion on the board first.';
  const goal = CARD_INDEX[card.cardId]!.quest!.goal.count;
  const next = Math.min(goal - 1, (card.minionQuestProgress ?? 0) + 1);
  useGame.setState({ run: { ...run, board: run.board.map((c) => (c === card ? { ...c, minionQuestProgress: next } : c)) } });
  return null;
}

function completeInShop(): string | null {
  const run = useGame.getState().run;
  const card = run && labCard(run);
  if (!run || !card) return 'Put a Quest minion on the board first.';
  if (run.phase !== 'recruit') return 'Wait for the Shop.';
  const next = structuredClone(run) as RunState;
  const mine = next.board.find((c) => c.uid === card.uid)!;
  mine.minionQuestProgress = CARD_INDEX[mine.cardId]!.quest!.goal.count;
  settleMinionQuests(next, { shop: true, tripleReward: () => undefined }); // the sim's own payout + `minionQuestFx` stamp
  syncMinionQuests(next);
  useGame.setState({ run: next });
  return null;
}

function fight(side: 'mine' | 'enemy', short = 1): string | null {
  const run = useGame.getState().run;
  const card = run && labCard(run);
  if (!run || !card) return 'Put a Quest minion on the board first.';
  if (run.discover || run.chooseOne || run.questOffer || run.runeforgeOffer) return 'Close the open choice first.';
  const def = CARD_INDEX[card.cardId]!;
  const goal = def.quest!.goal.count;
  const bag = { cardId: 'sandbag', attack: 0, health: 400, keywords: [] as Keyword[] };
  const foe = side === 'enemy'
    ? [{ cardId: card.cardId, attack: Math.max(1, card.attack), health: 400, keywords: [...def.keywords] as Keyword[], minionQuestProgress: Math.max(0, goal - short) } as BoardMinion]
    : [bag, bag];
  const board = side === 'enemy'
    ? run.board.filter((c) => c.uid !== card.uid)
    : run.board.map((c) => (c.uid === card.uid ? { ...c, minionQuestProgress: Math.max(0, goal - short), minionQuestDone: undefined } : c));
  if (board.length === 0) return 'Enemy side needs another minion on your board to fight it.';
  useGame.setState({
    run: { ...run, board, phase: 'recruit', resolve: run.maxResolve, servedBoards: { ...(run.servedBoards ?? {}), [run.wave]: stagedBoard(run.wave, foe) }, sandboxFoeWave: run.wave },
  });
  useGame.getState().dispatch({ type: 'faceOmen' });
  return null;
}

/** The lab minion's element and box on screen (Shop board or combat unit). */
function labTarget(): { uid: string; el: HTMLElement; box: QuestFxBox } | null {
  // On the Shop board the lab minion keeps its own uid; in a fight the unit has a combat uid, so find it by its card.
  const run = useGame.getState().run;
  const card = run ? run.board.find((c) => c.uid.startsWith(LAB_UID)) : undefined;
  const el = document.querySelector<HTMLElement>(`[data-zone="warband"] [data-uid^="${LAB_UID}"]`)
    ?? (card ? document.querySelector<HTMLElement>(`.unit[data-card="${card.cardId}"]`) : null);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 ? { uid: el.dataset.uid ?? LAB_UID, el, box: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height } } : null;
}

/** Put ANY minion on the board as the lab minion (an arted one, to judge the flip with real art on both faces). */
function putAny(cardId: string): string | null {
  const run = useGame.getState().run;
  const def = CARD_INDEX[cardId];
  if (!run || !def) return 'Start a Scene Builder run first.';
  if (run.phase !== 'recruit') return 'Wait for the Shop.';
  const board = run.board.filter((c) => !c.uid.startsWith(LAB_UID));
  if (board.length >= 7) return 'The board is full. Sell a minion first.';
  const uid = `${LAB_UID}${nextUid++}`;
  useGame.setState({ run: { ...run, board: [...board, { uid, cardId, tribe: def.tribe, attack: def.attack, health: Math.max(def.health, 30), keywords: [...def.keywords] as Keyword[], golden: false } as BoardCard] } });
  return null;
}

const anyLabCard = (run: RunState): BoardCard | undefined => run.board.find((c) => c.uid.startsWith(LAB_UID));

/** LOOK ONLY: the exclamation point and its burst on the lab minion. Changes nothing in the run. */
function replayComplete(): string | null {
  const t = labTarget();
  if (!t) return 'Put a minion on the board first.';
  const run = useGame.getState().run;
  const mine = run ? anyLabCard(run) : undefined;
  playQuestComplete(t.uid, t.box, { card: evolveCardElement(t.el), ...(mine ? { cardId: mine.cardId } : {}) });
  return null;
}

/**
 * The flip on the lab minion. With `into`, the lab minion really becomes that card at the edge-on instant (Shop
 * only), so the flip can be judged with real art on both faces; without it, it comes back round as the same card.
 */
function replayEvolve(into?: string): string | null {
  const t = labTarget();
  if (!t) return 'Put a minion on the board first.';
  const def = into ? CARD_INDEX[into] : undefined;
  const swap = (): void => {
    const run = useGame.getState().run;
    const mine = run && anyLabCard(run);
    if (!run || !mine || !def || run.phase !== 'recruit') return;
    useGame.setState({ run: { ...run, board: run.board.map((c) => (c === mine ? { ...c, cardId: def.id, tribe: def.tribe, minionQuestOwner: undefined, minionQuestProgress: undefined } : c)) } });
  };
  const run = useGame.getState().run;
  const tribe = def?.tribe ?? (run && anyLabCard(run)?.tribe) ?? undefined;
  const fromId = run ? anyLabCard(run)?.cardId : undefined;
  playEvolve(t.uid, evolveCardElement(t.el), t.box, { into: def?.id ?? fromId, ...(fromId ? { from: fromId } : {}), ...(tribe ? { tribe } : {}), onEdge: swap });
  return null;
}

/** DEV: every minion that has art (for the "real art on both faces" flip). */
export const artedMinions = (): { id: string; name: string }[] =>
  Object.values(CARD_INDEX).filter((c) => !c.spell && !c.ruby && !c.token && !!artFor(c.id)).map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));

/** The lab's actions, for scripted checks (the buttons below call exactly these). */
export const questLab = { putOnBoard, putAny, tick, completeInShop, fight, replayComplete, replayEvolve, artedMinions };

export function QuestFxLab(): JSX.Element {
  const cards = useMemo(QUEST_CARDS, []);
  const [cardId, setCardId] = useState(() => cards.find((c) => CARD_INDEX[c.id]?.quest?.reward.kind === 'evolve' && CARD_INDEX[c.id]?.quest?.goal.kind === 'damageDealt')?.id ?? cards[0]?.id ?? '');
  const [note, setNote] = useState<string | null>(null);
  const [takes, setTakes] = useState<Record<string, string>>({});
  const [full, setFull] = useState<string | null>(null);
  const [into, setInto] = useState('');
  const arted = useMemo(artedMinions, []);
  // The floating, draggable DEV panel frame every tuner uses (the key MUST match DevMenu's, so its close button works).
  const { panelRef, headerPointerDown, panelStyle } = useDraggablePanel('questfx');
  const run = (fn: () => string | null) => (): void => { void ensureDefsReady(); setNote(fn()); };
  return (
    <div className="sfxmix tunerpanel" ref={panelRef} style={{ minWidth: 420, ...panelStyle }}>
      <div className="sfxmix-h drag" onPointerDown={headerPointerDown}>Quest FX</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8, fontSize: 13 }}>
        <div style={{ opacity: 0.8 }}>Replays the Quest tally, Quest complete and evolve through the real Shop and combat paths. Open a Scene Builder run first.</div>
        <select value={cardId} onChange={(e) => setCardId(e.target.value)} data-questlab="card">
          {cards.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn" data-questlab="put" onClick={run(() => putOnBoard(cardId, 1))}>Put on board (1 short)</button>
          <button type="button" className="btn" data-questlab="put3" onClick={run(() => putOnBoard(cardId, 4))}>Put on board (4 short)</button>
          <button type="button" className="btn" data-questlab="tick" onClick={run(tick)}>+1</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn" data-questlab="complete" onClick={run(completeInShop)}>Complete in the Shop</button>
          <button type="button" className="btn" data-questlab="fight" onClick={run(() => fight('mine'))}>Fight (completes in combat)</button>
          <button type="button" className="btn" data-questlab="fight-enemy" onClick={run(() => fight('enemy'))}>Fight, enemy side</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn" data-questlab="replay-complete" onClick={run(replayComplete)}>Replay Quest complete (look only)</button>
          <button type="button" className="btn" data-questlab="replay-evolve" onClick={run(() => replayEvolve(into || undefined))}>Replay evolve flip</button>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Real art:</span>
          <select value={cardId} onChange={(e) => { setCardId(e.target.value); setNote(putAny(e.target.value)); }} data-questlab="art-from">
            <option value="">put an arted minion on the board</option>
            {arted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={into} onChange={(e) => setInto(e.target.value)} data-questlab="art-into">
            <option value="">flip into: itself</option>
            {arted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div style={{ fontWeight: 700 }}>Sounds (click a take to hear it; the effects then use it)</div>
        {QUEST_SFX_CUES.map((cue) => (
          <div key={cue} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: '1 0 120px' }}>{cue}</span>
            {LOCKED.includes(cue) ? <span style={{ opacity: 0.8 }}>locked: {defaultTake(cue).toUpperCase()}</span> : takeLetters(cue).map((v) => {
              const on = !full && (takes[cue] ?? defaultTake(cue)) === v;
              const info = takeInfo(cue, v);
              return (
                <button key={v} type="button" className="btn" data-questlab={`sfx-${cue}-${v}`} style={on ? { outline: '2px solid var(--acc)' } : undefined}
                  aria-label={info ? `${info.kind}: ${info.label}` : undefined}
                  onClick={() => { if (full) { chooseFull(null); setFull(null); } chooseTake(cue, v); setTakes((t) => ({ ...t, [cue]: v })); }}>
                  {v.toUpperCase()} {info?.kind ?? ''}
                </button>
              );
            })}
          </div>
        ))}
        {FULL_TAKES.length > 0 && (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: '1 0 120px' }}>evolve as ONE clip</span>
            <button type="button" className="btn" data-questlab="sfx-evolve-full-off" style={!full ? { outline: '2px solid var(--acc)' } : undefined} onClick={() => { chooseFull(null); setFull(null); }}>Off (four clips)</button>
            {FULL_TAKES.map((v) => (
              <button key={v} type="button" className="btn" data-questlab={`sfx-evolve-full-${v}`} style={full === v ? { outline: '2px solid var(--acc)' } : undefined}
                aria-label={r7?.evolveFull[v]?.label} onClick={() => { chooseFull(v); setFull(v); }}>
                {v.toUpperCase()} composite
              </button>
            ))}
          </div>
        )}
        {note && <div style={{ fontWeight: 700 }}>{note}</div>}
      </div>
    </div>
  );
}
