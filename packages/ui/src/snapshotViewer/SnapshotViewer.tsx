import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getHero, runeLiveStateOfSnapshot, type BoardSnapshot } from '@game/sim';
import { CARD_INDEX, RUNE_INDEX } from '@game/content';
import type { BoardMinion } from '@game/core';
import { Card } from '../Card';
import { storedCardView } from '../storedBoardView';
import { LbHeroFrame, LbRunes } from '../LadderBits';
import { SeatPower } from '../matchDetails/SeatPower';
import { heroArt } from '../art';
import { supabaseClient } from '../remoteBoards';
import { useGame } from '../store';
import { fetchAllRows } from '../supabaseRows';
import { PhButton, PhChip, PhSearch, PhSelect, PhToggleChip } from '../partyHome/kit';
import {
  DEFAULT_FILTER, RUN_COLUMNS, STRENGTH_BANDS, STRENGTH_COLUMNS, buildEditsFile, describeEdit, dropEdit, editCountByRun, editKey, minionEditOf, parseDraft,
  parseStat, putEdit, runKeyOf, runRefOf, sortedEdits, visibleRuns,
  type BoardRef, type EditMap, type StrengthKind, type PoolRunRow, type RunFilter, type RunSort, type SnapEdit,
} from './snapshotViewerModel';
import '../partyHome/pages/gamesPages.css'; // .rgp-power + .rgp-runes (the post-game power and rune plates)
import './snapshotViewer.css';

/**
 * SNAPSHOT VIEWER (DEV MENU → Snapshot Viewer, owner ask 2026-12-06). Every recorded run in the lobby's snapshot
 * pool, browsable, each round's board drawn with the REAL `Card`. The owner marks edits (remove a run / a round /
 * a minion, set a minion's stats, notes) and "Send to Claude" writes them to `.local/snapshot-edits/edits.json`.
 * The viewer itself never writes to the database. See `snapshotViewerModel.ts` for the rules.
 *
 * Perf: the run list renders at most `LIST_PAGE` rows at a time; one run's boards are fetched on select and cached;
 * cards are only drawn for the open run. Nothing animates in a loop.
 */

const DRAFT_KEY = 'ascent.snapshotViewer.draft.v1';
const SORT_OPTIONS: { value: RunSort; label: string }[] = [
  { value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'strongest', label: 'Strongest' },
  { value: 'weakest', label: 'Weakest' }, { value: 'strongEarly', label: 'Strongest early' }, { value: 'weakEarly', label: 'Weakest early' },
  { value: 'strongLate', label: 'Strongest late' }, { value: 'weakLate', label: 'Weakest late' },
  { value: 'longest', label: 'Most rounds' }, { value: 'edited', label: 'Most edits' },
];
const LIST_PAGE = 250;

interface BoardRow { id: string; wave: number; patch: string | null; captured_at: string | null; created_at: string; snapshot: BoardSnapshot }

const heroName = (id: string): string => {
  try { return getHero(id).name; } catch { return id; }
};
const cardName = (id: string): string => CARD_INDEX[id]?.name ?? id;

/** What the two "has" searches look for: a card on the board, or a rune the seat owned. */
type HasKind = 'card' | 'rune';
const HAS: Record<HasKind, { noun: string; placeholder: string; aria: string; listAria: string; verb: string; url: string }> = {
  card: { noun: 'card', placeholder: 'Has card… (type a card name)', aria: 'Find runs that played a card', listAria: 'Card names', verb: 'played', url: '/__snapedits/card-search' },
  rune: { noun: 'rune', placeholder: 'Has rune… (type a rune name)', aria: 'Find runs that owned a rune', listAria: 'Rune names', verb: 'owned', url: '/__snapedits/rune-search' },
};
/** Name (lower case) → every id that prints it (a name can exist in more than one set), and the display names. */
const hasIndex: Partial<Record<HasKind, { byName: Map<string, string[]>; names: string[]; nameOf: (id: string) => string }>> = {};
function hasIndexOf(kind: HasKind) {
  const hit = hasIndex[kind];
  if (hit) return hit;
  const defs: Record<string, { name?: string } | undefined> = kind === 'card' ? CARD_INDEX : RUNE_INDEX;
  const byName = new Map<string, string[]>();
  const names = new Set<string>();
  for (const [id, def] of Object.entries(defs)) {
    if (!def?.name) continue;
    names.add(def.name);
    const k = def.name.toLowerCase();
    byName.set(k, [...(byName.get(k) ?? []), id]);
  }
  return (hasIndex[kind] = { byName, names: [...names].sort(), nameOf: (id) => defs[id]?.name ?? id });
}

interface HasResult { name: string; ids: string[]; hits: Record<string, number> | null; error: string | null }

/**
 * One "has" search box (a card, or a rune): type a name, pick a suggestion or press Enter, and the server answers
 * which runs hold it in any round. The result goes up through `onResult`; the parent filters the run list by it.
 */
function HasSearch({ kind, onResult }: { kind: HasKind; onResult: (r: HasResult | null) => void }): JSX.Element {
  const cfg = HAS[kind];
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<HasResult | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { onResult(result); }, [result, onResult]);
  // Our own suggestion list (game buttons), not a native <datalist>: the browser's popup paints the OS cursor.
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const names = hasIndexOf(kind).names;
    const starts = names.filter((n) => n.toLowerCase().startsWith(q));
    const contains = names.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 8);
  }, [query, kind]);

  // One server search per picked name: which runs hold it in any round.
  const run = useCallback(async (raw: string) => {
    const name = raw.trim();
    if (!name) { setResult(null); return; }
    const q = name.toLowerCase();
    const index = hasIndexOf(kind).byName;
    // An exact name first; else every name that contains the text (capped at 20 ids, the server's limit).
    const exact = index.get(q);
    const ids = exact ?? [...index.entries()].filter(([n]) => n.includes(q)).flatMap(([, v]) => v).slice(0, 20);
    if (ids.length === 0) { setResult({ name, ids: [], hits: {}, error: `No ${cfg.noun} name contains "${name}".` }); return; }
    setResult({ name, ids, hits: null, error: null });
    try {
      const res = await fetch(`${cfg.url}?ids=${encodeURIComponent(ids.slice(0, 20).join(','))}`);
      const body = await res.json() as { hits?: Record<string, number>; hint?: string; error?: string; detail?: string };
      if (!res.ok || !body.hits) throw new Error(body.hint ?? body.detail ?? body.error ?? `HTTP ${res.status}`);
      setResult((c) => (c && c.name === name ? { ...c, hits: body.hits! } : c));
    } catch (e) {
      setResult((c) => (c && c.name === name ? { ...c, error: (e as Error).message } : c));
    }
  }, [kind, cfg]);

  return (
    <div className="sv-cardsearch">
      <PhSearch className="sv-search" placeholder={cfg.placeholder} value={query} aria-label={cfg.aria}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          setOpen(true);
          if (!v.trim()) setResult(null);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { setOpen(false); void run(query); }
          if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
        }} />
      {open && suggestions.length > 0 && (
        <div className="sv-suggest" role="listbox" aria-label={cfg.listAria}>
          {suggestions.map((n) => (
            <button key={n} type="button" role="option" aria-selected={false} className="sv-suggest-opt"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => { setQuery(n); setOpen(false); void run(n); }}>{n}</button>
          ))}
        </div>
      )}
      {result && (
        <div className={`sv-cardsearch-state${result.error ? ' bad' : ''}`}>
          <span>{result.error
            ?? (result.hits
              ? `${Object.keys(result.hits).length} runs ${cfg.verb} ${result.ids.length === 1 ? hasIndexOf(kind).nameOf(result.ids[0]!) : `a ${cfg.noun} matching "${result.name}"`}`
              : `Searching every board for "${result.name}"…`)}</span>
          <PhButton variant="ghost" size="s" onClick={() => { setQuery(''); setResult(null); }}>Clear</PhButton>
        </div>
      )}
    </div>
  );
}

function loadDraft(): EditMap {
  try { return parseDraft(localStorage.getItem(DRAFT_KEY)); } catch { return {}; }
}

export function SnapshotViewer({ onClose }: { onClose: () => void }): JSX.Element {
  const [runs, setRuns] = useState<PoolRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<RunFilter>(DEFAULT_FILTER);
  const [sort, setSort] = useState<RunSort>('newest');
  const [shown, setShown] = useState(LIST_PAGE);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [edits, setEdits] = useState<EditMap>(loadDraft);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [cardSearch, setCardSearch] = useState<HasResult | null>(null);
  const [runeSearch, setRuneSearch] = useState<HasResult | null>(null);
  // A new answer from either search starts the list from the top again.
  useEffect(() => { setShown(LIST_PAGE); }, [cardSearch?.hits, runeSearch?.hits]);

  // The draft survives a reload or a closed viewer: a half-reviewed pool is hours of clicks.
  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(edits)); } catch { /* storage off: the draft lives in memory */ }
  }, [edits]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const c = supabaseClient();
      if (!c) { setError('No backend configured (apps/web/.env needs VITE_SUPABASE_URL and the anon key).'); setLoading(false); return; }
      const res = await fetchAllRows<PoolRunRow>((from, to) => c.from('pool_runs').select(RUN_COLUMNS.join(',')).order('id', { ascending: true }).range(from, to));
      if (!alive) return;
      if (res.error || !res.data) setError(`Could not load runs: ${res.error?.message ?? 'no data'}`);
      else setRuns(res.data.map((r) => ({ ...r, seed: Number(r.seed) })));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  const counts = useMemo(() => editCountByRun(edits), [edits]);
  const visible = useMemo(() => {
    // Both searches narrow the list together: a run must hold the card AND have owned the rune.
    const cards = cardSearch?.hits, runes = runeSearch?.hits;
    const pool = cards || runes ? runs.filter((r) => (!cards || cards[runKeyOf(r)]) && (!runes || runes[runKeyOf(r)])) : runs;
    return visibleRuns(pool, filter, sort, counts, heroName);
  }, [runs, filter, sort, counts, cardSearch, runeSearch]);
  // Card ids and rune ids share one set: the ids never collide (every rune id starts with `rune_`).
  const highlight = useMemo(() => new Set([...(cardSearch?.hits ? cardSearch.ids : []), ...(runeSearch?.hits ? runeSearch.ids : [])]), [cardSearch, runeSearch]);
  const heroes = useMemo(() => [...new Set(runs.map((r) => r.hero_id))].sort((a, b) => heroName(a).localeCompare(heroName(b))), [runs]);
  const sets = useMemo(() => [...new Set(runs.map((r) => r.set_id))].sort(), [runs]);
  const patches = useMemo(() => [...new Set(runs.map((r) => r.patch_prefix))].sort().reverse(), [runs]);
  const totalBoards = useMemo(() => runs.reduce((n, r) => n + r.boards, 0), [runs]);
  const selected = useMemo(() => runs.find((r) => runKeyOf(r) === selectedKey) ?? null, [runs, selectedKey]);
  const editCount = Object.keys(edits).length;

  const setF = (patch: Partial<RunFilter>): void => { setFilter((f) => ({ ...f, ...patch })); setShown(LIST_PAGE); };
  const put = useCallback((e: SnapEdit) => setEdits((m) => putEdit(m, e)), []);
  const drop = useCallback((key: string) => setEdits((m) => dropEdit(m, key)), []);

  // ↑ / ↓ walk the visible list when focus is not in a text box; Esc closes the review drawer, then the viewer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
      // An open card inspect owns Esc (it closes itself); the viewer stays.
      if (e.key === 'Escape') { if (useGame.getState().inspect) return; if (reviewOpen) setReviewOpen(false); else if (!typing) onClose(); return; }
      if (typing || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      e.preventDefault();
      const i = visible.findIndex((r) => runKeyOf(r) === selectedKey);
      const next = visible[Math.max(0, Math.min(visible.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) setSelectedKey(runKeyOf(next));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, selectedKey, reviewOpen, onClose]);

  const sendToClaude = async (): Promise<void> => {
    setSent(null);
    const file = buildEditsFile(edits, new Date(), heroName, cardName);
    try {
      const res = await fetch('/__snapedits/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(file) });
      const body = await res.json() as { ok?: boolean; path?: string; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setSent(`Saved ${file.count} edit${file.count === 1 ? '' : 's'} to ${body.path}. Tell Claude: "apply my snapshot edits". Nothing changes in the game until then.`);
    } catch (e) {
      // No dev server endpoint (a prod build, or an old server): hand the JSON over the clipboard instead.
      try {
        await navigator.clipboard.writeText(JSON.stringify(file, null, 2));
        setSent(`Could not save the file (${(e as Error).message}). The edits are on your clipboard instead: paste them to Claude.`);
      } catch {
        setSent(`Could not save the file (${(e as Error).message}) or copy it. Restart the dev server and try again.`);
      }
    }
  };

  const copyJson = async (): Promise<void> => {
    const file = buildEditsFile(edits, new Date(), heroName, cardName);
    try { await navigator.clipboard.writeText(JSON.stringify(file, null, 2)); setSent('Copied the edits as JSON.'); } catch { setSent('Copy failed.'); }
  };

  return (
    <div className="sv-root ph-tokens"><div className="sv-window" role="dialog" aria-label="Snapshot Viewer">
      <header className="sv-top">
        <strong className="sv-title">Snapshot Viewer</strong>
        <span className="sv-sub">
          {loading ? 'Loading runs…' : `${runs.length} runs · ${totalBoards} boards · ${visible.length} shown`}
        </span>
        <span className="sv-spacer" />
        <PhButton size="s" onClick={() => setReviewOpen((o) => !o)} disabled={editCount === 0 && !reviewOpen}>Review edits ({editCount})</PhButton>
        <PhButton variant="primary" size="s" onClick={() => void sendToClaude()} disabled={editCount === 0}>Send to Claude</PhButton>
        <button type="button" className="sv-close" onClick={onClose} aria-label="Close the Snapshot Viewer">✕</button>
      </header>
      {sent && <div className="sv-banner" role="status"><span>{sent}</span><PhButton variant="ghost" size="s" onClick={() => setSent(null)}>Dismiss</PhButton></div>}
      {error && <div className="sv-banner bad" role="alert">{error}</div>}

      <div className="sv-main">
        <aside className="sv-list">
          <div className="sv-filters">
            <PhSearch className="sv-search" placeholder="Search player, hero or seed" value={filter.text} onChange={(e) => setF({ text: e.target.value })} aria-label="Search runs" />
            <HasSearch kind="card" onResult={setCardSearch} />
            <HasSearch kind="rune" onResult={setRuneSearch} />
            <div className="sv-row">
              <PhSelect<string> label="Hero" value={filter.hero} onChange={(v) => setF({ hero: v })}
                options={[{ value: 'all', label: 'All heroes' }, ...heroes.map((h) => ({ value: h, label: heroName(h), thumb: heroArt(h) }))]} />
              <PhSelect<RunSort> label="Sort" value={sort} onChange={setSort} options={SORT_OPTIONS} />
            </div>
            <div className="sv-row">
              <PhSelect<string> label="Card set" value={filter.set} onChange={(v) => setF({ set: v })}
                options={[{ value: 'all', label: 'All sets' }, ...sets.map((x) => ({ value: x, label: x }))]} />
              <PhSelect<string> label="Patch" value={filter.patch} onChange={(v) => setF({ patch: v })}
                options={[{ value: 'all', label: 'All patches' }, ...patches.map((x) => ({ value: x, label: x }))]} />
            </div>
            <div className="sv-strength-box">
              <div className="sv-row sv-strength-head">
                <span className="sv-label">Strength</span>
                <PhSelect<StrengthKind> label="Which strength" value={filter.strengthKind} onChange={(v) => setF({ strengthKind: v })}
                  options={[{ value: 'strength', label: 'Game (all rounds)' }, { value: 'strength_early', label: 'Early (R1-9)' }, { value: 'strength_late', label: 'Late (R10+)' }]} />
              </div>
              <div className="sv-row sv-chiprow">
                {STRENGTH_BANDS.map((b) => {
                  const on = filter.strengthMin === b.min && filter.strengthMax === b.max;
                  return (
                    <PhToggleChip key={b.label} pressed={on}
                      onToggle={() => setF(on ? { strengthMin: null, strengthMax: null } : { strengthMin: b.min, strengthMax: b.max })}>{b.label}</PhToggleChip>
                  );
                })}
              </div>
              <div className="sv-row sv-range">
                <RangeBox label="From" value={filter.strengthMin} onChange={(v) => setF({ strengthMin: v })} />
                <span className="sv-dim">to</span>
                <RangeBox label="To" value={filter.strengthMax} onChange={(v) => setF({ strengthMax: v })} />
                {(filter.strengthMin != null || filter.strengthMax != null) && (
                  <PhButton variant="ghost" size="s" onClick={() => setF({ strengthMin: null, strengthMax: null })}>Clear</PhButton>
                )}
              </div>
            </div>
            <div className="sv-row sv-chiprow">
              <PhToggleChip pressed={filter.eligibility === 'eligible'} onToggle={() => setF({ eligibility: filter.eligibility === 'eligible' ? 'all' : 'eligible' })}>Active</PhToggleChip>
              <PhToggleChip pressed={filter.eligibility === 'ineligible'} onToggle={() => setF({ eligibility: filter.eligibility === 'ineligible' ? 'all' : 'ineligible' })}>Inactive</PhToggleChip>
              <PhToggleChip pressed={filter.editedOnly} onToggle={() => setF({ editedOnly: !filter.editedOnly })}>Edited by me</PhToggleChip>
            </div>
          </div>
          <div className="sv-colhead">
            <span className="sv-colhead-run">Run</span>
            {STRENGTH_COLUMNS.map((c) => {
              const on = sort === c.high ? 'high' : sort === c.low ? 'low' : null;
              return (
                <button key={c.kind} className={`sv-colbtn${on ? ' on' : ''}`} onClick={() => setSort(on === 'high' ? c.low : c.high)}
                  aria-label={`${c.title} strength (${c.sub}), sort ${on === 'high' ? 'weakest' : 'strongest'} first`}>
                  <b>{c.title}{on ? (on === 'high' ? ' ▼' : ' ▲') : ''}</b><i>{c.sub}</i>
                </button>
              );
            })}
          </div>
          <div className="sv-strength-key">Strength is 1 to 100, the run's rank among active runs.</div>
          <div className="sv-runs" role="listbox" aria-label="Runs">
            {visible.slice(0, shown).map((r) => (
              <RunListRow key={r.id} run={r} active={runKeyOf(r) === selectedKey} edits={counts.get(runKeyOf(r)) ?? 0}
                removed={!!edits[`run:${runKeyOf(r)}`]} onPick={setSelectedKey} cardHits={cardSearch?.hits?.[runKeyOf(r)]} runeHits={runeSearch?.hits?.[runKeyOf(r)]} />
            ))}
            {visible.length > shown && (
              <PhButton className="sv-more" size="s" onClick={() => setShown((n) => n + LIST_PAGE)}>Show {Math.min(LIST_PAGE, visible.length - shown)} more</PhButton>
            )}
            {!loading && visible.length === 0 && <div className="sv-empty">No runs match.</div>}
          </div>
        </aside>

        <section className="sv-detail">
          {selected
            ? <RunDetail key={runKeyOf(selected)} run={selected} edits={edits} put={put} drop={drop} highlight={highlight} />
            : <div className="sv-empty big">Pick a run on the left. ↑ and ↓ move through the list.</div>}
        </section>

        {reviewOpen && (
          <aside className="sv-review" aria-label="Pending edits">
            <div className="sv-review-head">
              <strong>{editCount} pending edit{editCount === 1 ? '' : 's'}</strong>
              <PhButton variant="ghost" size="s" onClick={() => void copyJson()} disabled={editCount === 0}>Copy JSON</PhButton>
              <PhButton variant="ghost" size="s" className="sv-danger" onClick={() => setEdits({})} disabled={editCount === 0}>Clear all</PhButton>
            </div>
            <ol className="sv-review-list">
              {sortedEdits(edits).map((e) => (
                <li key={editKey(e)} className={`sv-review-item k-${e.kind}`}>
                  <button type="button" className="sv-review-text" onClick={() => setSelectedKey(runKeyOf(e.run))}>{describeEdit(e, heroName, cardName)}</button>
                  <button type="button" className="sv-x" onClick={() => drop(editKey(e))} aria-label="Undo this edit">✕</button>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div></div>
  );
}

function RunListRow({ run, active, edits, removed, onPick, cardHits, runeHits }: {
  run: PoolRunRow; active: boolean; edits: number; removed: boolean; onPick: (key: string) => void; cardHits?: number; runeHits?: number;
}): JSX.Element {
  const art = heroArt(run.hero_id);
  return (
    <button role="option" aria-selected={active} className={`sv-run${active ? ' on' : ''}${removed ? ' removed' : ''}${run.eligible ? '' : ' ineligible'}`}
      onClick={() => onPick(runKeyOf(run))}>
      {art ? <img className="sv-run-art" decoding="sync" src={art} alt="" draggable={false} /> : <span className="sv-run-art" />}
      <span className="sv-run-main">
        <span className="sv-run-hero">{heroName(run.hero_id)}</span>
        <span className="sv-run-meta">{run.author} · seed {run.seed}</span>
        <span className="sv-run-meta">R{run.first_wave} to R{run.last_wave} · {run.wave_count} rounds{run.max_gap > 0 ? ` · gap ${run.max_gap}` : ''}</span>
        {(cardHits || runeHits || !run.eligible || edits > 0) ? (
          <span className="sv-run-tags">
            {cardHits ? <PhChip tone="teal" className="sv-chip">{runeHits ? 'Card ' : ''}{cardHits} round{cardHits === 1 ? '' : 's'}</PhChip> : null}
            {runeHits ? <PhChip tone="teal" className="sv-chip">Rune {runeHits} round{runeHits === 1 ? '' : 's'}</PhChip> : null}
            {!run.eligible && <PhChip tone="foe" className="sv-chip">Inactive</PhChip>}
            {edits > 0 && <PhChip tone="gold" className="sv-chip">{removed ? 'Remove' : `${edits} edit${edits === 1 ? '' : 's'}`}</PhChip>}
          </span>
        ) : null}
      </span>
      {STRENGTH_COLUMNS.map((c) => {
        const v = run[c.kind];
        return <span key={c.kind} className={`sv-strength${c.kind === 'strength' ? ' game' : ''}${v == null ? ' none' : ''}`}>{v == null ? '-' : Math.round(v)}</span>;
      })}
    </button>
  );
}

const boardCache = new Map<string, BoardRow[]>();

function RunDetail({ run, edits, put, drop, highlight }: {
  run: PoolRunRow; edits: EditMap; put: (e: SnapEdit) => void; drop: (key: string) => void; highlight: Set<string>;
}): JSX.Element {
  const key = runKeyOf(run);
  const ref = runRefOf(run);
  const [boards, setBoards] = useState<BoardRow[] | null>(boardCache.get(key) ?? null);
  const [err, setErr] = useState<string | null>(null);
  // One round at a time (owner 2026-12-06): the final round by default, any other from the round strip.
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    if (boardCache.has(key)) return;
    let alive = true;
    void (async () => {
      const c = supabaseClient();
      if (!c) return;
      // rows: one run's boards, at most one per round (a run has under 60 rounds); .limit(500) below caps it anyway.
      let q = c.from('boards').select('id, wave, patch, captured_at, created_at, snapshot').eq('hero_id', run.hero_id).eq('seed', run.seed);
      // `pool_runs.author` is `coalesce(boards.author, 'anon')`, so an anon run's boards have a NULL author.
      q = run.author === 'anon' ? q.or('author.is.null,author.eq.anon') : q.eq('author', run.author);
      const res = await q.order('wave', { ascending: true }).order('created_at', { ascending: true }).limit(500);
      if (!alive) return;
      if (res.error) { setErr(res.error.message); return; }
      const rows = (res.data ?? []) as BoardRow[];
      boardCache.set(key, rows);
      setBoards(rows);
    })();
    return () => { alive = false; };
  }, [key, run.author, run.hero_id, run.seed]);

  const runRemoved = !!edits[`run:${key}`];
  const runNote = edits[`note:${key}`];
  const strength = (v: number | null): string => (v == null ? 'n/a' : String(Math.round(v)));

  return (
    <div className={`sv-run-detail${runRemoved ? ' removed' : ''}`}>
      <div className="sv-run-head">
        <LbHeroFrame heroId={run.hero_id} size="big" />
        <div className="sv-run-head-text">
          <h2>{heroName(run.hero_id)} <span className="sv-dim">by {run.author}</span></h2>
          <div className="sv-facts">
            <span>Seed {run.seed}</span>
            <span>Pool run #{run.id}</span>
            <span>{run.set_id} · patch {run.patch_prefix}</span>
            <span>Rounds {run.first_wave} to {run.last_wave} ({run.wave_count}){run.max_gap > 0 ? `, gap of ${run.max_gap}` : ''}</span>
            <span>Strength: Game {strength(run.strength)} · Early {strength(run.strength_early)} · Late {strength(run.strength_late)}</span>
            <span className={run.eligible ? 'ok' : 'warn'}>{run.eligible ? 'Active' : 'Inactive'}{run.tiers_ok ? '' : ' · tier check failed'}</span>
            <span>Updated {run.updated_at.slice(0, 10)}</span>
          </div>
          <div className="sv-actions">
            <PhButton size="s" className={runRemoved ? 'sv-undo' : 'sv-danger'}
              onClick={() => (runRemoved ? drop(`run:${key}`) : put({ kind: 'removeRun', run: ref }))}>
              {runRemoved ? 'Keep this run' : 'Remove whole run'}
            </PhButton>
            <NoteBox value={runNote?.kind === 'note' ? runNote.text : ''} placeholder="Note on this run"
              onSave={(text) => put({ kind: 'note', run: ref, text })} />
          </div>
        </div>
      </div>
      {runRemoved && <div className="sv-banner bad">This whole run is marked for removal.</div>}
      {err && <div className="sv-banner bad">Could not load boards: {err}</div>}
      {!boards && !err && <div className="sv-empty">Loading boards…</div>}
      {boards && boards.length === 0 && <div className="sv-empty">This run has no stored boards.</div>}
      {boards && boards.length > 0 && (() => {
        const row = boards.find((b) => b.id === pick) ?? boards[boards.length - 1]!;
        return (
          <>
            <RoundStrip boards={boards} current={row.id} edits={edits} highlight={highlight} onPick={setPick} />
            <RoundRow key={row.id} row={row} heroId={run.hero_id} runRef={ref} edits={edits} put={put} drop={drop} highlight={highlight} />
          </>
        );
      })()}
    </div>
  );
}

/** The spectator's round pips (green win, red loss, grey draw), one per stored board; click to show that round. A pip
 *  is marked when its round has edits or holds the searched card. (Rounds are never removed one by one: the owner only
 *  ever unlists a whole run, 2026-12-06.) */
function RoundStrip({ boards, current, edits, highlight, onPick }: {
  boards: BoardRow[]; current: string; edits: EditMap; highlight: Set<string>; onPick: (id: string) => void;
}): JSX.Element {
  return (
    <div className="sv-pips" role="tablist" aria-label="Rounds">
      {boards.map((b) => {
        const r = b.snapshot?.result;
        const edited = Object.keys(edits).some((k) => k.startsWith(`minion:${b.id}:`) || k === `note:${b.id}`);
        const hit = highlight.size > 0 && ((b.snapshot?.minions ?? []).some((m) => highlight.has(m.cardId)) || (b.snapshot?.runes ?? []).some((id) => highlight.has(id)));
        const label = `Round ${b.wave}${r ? `, ${r === 'win' ? 'won' : r === 'lose' ? 'lost' : 'draw'}` : ''}${edited ? ', edited' : ''}`;
        return (
          <button key={b.id} role="tab" aria-selected={b.id === current} aria-label={label} onClick={() => onPick(b.id)}
            className={`sv-pip ${r ?? 'none'}${b.id === current ? ' on' : ''}${edited ? ' edited' : ''}${hit ? ' hit' : ''}`}>
            <i>R{b.wave}</i><b>{r === 'win' ? 'W' : r === 'lose' ? 'L' : r === 'draw' ? 'T' : '?'}</b>
          </button>
        );
      })}
    </div>
  );
}

function RoundRow({ row, heroId, runRef, edits, put, drop, highlight }: {
  row: BoardRow; heroId: string; runRef: ReturnType<typeof runRefOf>; edits: EditMap; put: (e: SnapEdit) => void; drop: (key: string) => void; highlight: Set<string>;
}): JSX.Element {
  const s = row.snapshot;
  const board: BoardRef = { boardId: row.id, wave: row.wave };
  const note = edits[`note:${row.id}`];
  const [open, setOpen] = useState<number | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const minions = s?.minions ?? [];
  const teamRef = useFitTiles();

  return (
    <div className="sv-round">
      <div className="sv-round-meta">
        <span className="sv-round-n">Round {row.wave}{s?.result && <span className={`sv-result r-${s.result}`}>{s.result}</span>}</span>
        <span>Tier {s?.tier ?? '?'}</span>
        <span>Power {s?.power ?? '?'}</span>
        <span>{s?.resolve ?? '?'} Resolve{s?.armor ? ` + ${s.armor} Armor` : ''}</span>
        {s?.wins != null && <span>{s.wins} win{s.wins === 1 ? '' : 's'} before</span>}
        <span className="sv-dim">{(row.patch ?? s?.patch ?? '').split('+')[0]} · {row.captured_at ?? row.created_at.slice(0, 10)}</span>
      </div>
      <div className="sv-round-body">
        <div className="lb-team sv-team" ref={teamRef}>
          {Array.from({ length: 7 }, (_, i) => {
            const m = minions[i];
            if (!m) return <div className="lb-tile empty" key={i} aria-hidden="true" />;
            const ed = minionEditOf(edits, row.id, i);
            const shown: BoardMinion = ed?.kind === 'setStats' ? { ...m, attack: ed.to.attack, health: ed.to.health } : m;
            return (
              <button key={i} className={`lb-tile sv-tile${open === i ? ' on' : ''}${ed?.kind === 'removeMinion' ? ' gone' : ''}${ed?.kind === 'setStats' ? ' edited' : ''}${highlight.has(m.cardId) ? ' hit' : ''}`}
                onClick={() => setOpen((o) => (o === i ? null : i))} aria-label={`Edit ${cardName(m.cardId)}`}>
                <div className="lb-tile-scale"><Card card={storedCardView(shown)} suppressPop onBoard /></div>
                {ed?.kind === 'setStats' && <span className="sv-tile-tag">was {ed.from.attack}/{ed.from.health}</span>}
                {ed?.kind === 'removeMinion' && <span className="sv-tile-tag bad">removed</span>}
              </button>
            );
          })}
        </div>
        <div className="sv-kit">
          <SeatPower heroId={s?.heroId ?? heroId} ancient={s?.ancient ?? null} who={runRef.author} />
          <div className="rgp-runes sv-runes"><LbRunes runes={s?.runes ?? []} live={runeLiveStateOfSnapshot(s)} empty="No runes taken" /></div>
        </div>
        {minions.length > 7 && <div className="sv-dim">+{minions.length - 7} more minions stored (not drawn)</div>}
        {open != null && minions[open] && (
          <MinionEditor key={`${row.id}:${open}`} m={minions[open]!} slot={open} runRef={runRef} board={board} edits={edits} put={put} drop={drop}
            onDone={() => setOpen(null)} />
        )}
        {note?.kind === 'note' || noteOpen
          ? <NoteBox value={note?.kind === 'note' ? note.text : ''} placeholder={`Note on round ${row.wave}`} autoFocus={noteOpen && !note}
            onSave={(text) => { put({ kind: 'note', run: runRef, board, text }); if (!text) setNoteOpen(false); }} />
          : <PhButton variant="ghost" size="s" className="sv-addnote" onClick={() => setNoteOpen(true)}>Add note</PhButton>}
      </div>
    </div>
  );
}

function MinionEditor({ m, slot, runRef, board, edits, put, drop, onDone }: {
  m: BoardMinion; slot: number; runRef: ReturnType<typeof runRefOf>; board: BoardRef; edits: EditMap;
  put: (e: SnapEdit) => void; drop: (key: string) => void; onDone: () => void;
}): JSX.Element {
  const key = `minion:${board.boardId}:${slot}`;
  const ed = edits[key];
  const from = { attack: m.attack, health: m.health };
  const start = ed?.kind === 'setStats' ? ed.to : from;
  const [atk, setAtk] = useState(String(start.attack));
  const [hp, setHp] = useState(String(start.health));
  const [note, setNote] = useState(ed && ed.kind !== 'note' ? ed.note ?? '' : '');
  const a = parseStat(atk);
  const h = parseStat(hp);
  const firstBox = useRef<HTMLInputElement>(null);
  useEffect(() => { firstBox.current?.select(); }, []);

  const apply = (): void => {
    if (a == null || h == null) return;
    put({ kind: 'setStats', run: runRef, board, slot, cardId: m.cardId, from, to: { attack: a, health: h }, ...(note.trim() ? { note: note.trim() } : {}) });
    onDone();
  };

  return (
    <div className="sv-editor" onKeyDown={(e) => { if (e.key === 'Enter') apply(); }}>
      <strong>{cardName(m.cardId)}{m.golden ? ' (Golden)' : ''}</strong>
      <span className="sv-dim">slot {slot + 1} · stored {m.attack}/{m.health}</span>
      <label>Attack <input ref={firstBox} className={`phk-search sv-num${a == null ? ' bad' : ''}`} value={atk} onChange={(e) => setAtk(e.target.value)} inputMode="numeric" /></label>
      <label>Health <input className={`phk-search sv-num${h == null ? ' bad' : ''}`} value={hp} onChange={(e) => setHp(e.target.value)} inputMode="numeric" /></label>
      <input className="phk-search sv-why" placeholder="Why (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <PhButton variant="primary" size="s" onClick={apply} disabled={a == null || h == null}>Set stats</PhButton>
      <PhButton size="s" className="sv-danger" onClick={() => { put({ kind: 'removeMinion', run: runRef, board, slot, cardId: m.cardId, ...(note.trim() ? { note: note.trim() } : {}) }); onDone(); }}>
        Remove minion
      </PhButton>
      {ed && <PhButton size="s" onClick={() => { drop(key); onDone(); }}>Undo edit</PhButton>}
      <PhButton variant="ghost" size="s" onClick={onDone}>Close</PhButton>
    </div>
  );
}

/** THE BOARD ALWAYS FITS ON ONE LINE (owner 2026-12-06): the seven tiles scale to the width they have. Measured by a
 *  ResizeObserver (only when the window or panel resizes, never per frame) and written as the tiles' `--tile-s`. */
const TILE_CW = 132; // .lb-team's --tile-cw
const TILE_GAP = 12;
const TILE_MAX = 0.9;
function useFitTiles(): (el: HTMLDivElement | null) => void {
  const obs = useRef<ResizeObserver | null>(null); // the ref callback with null (unmount) disconnects it
  return useCallback((el: HTMLDivElement | null) => {
    obs.current?.disconnect();
    obs.current = null;
    if (!el) return;
    const fit = (w: number): void => {
      const s = Math.min(TILE_MAX, Math.max(0.3, (w - TILE_GAP * 6) / (TILE_CW * 7)));
      el.style.setProperty('--tile-s', s.toFixed(3));
    };
    fit(el.clientWidth);
    obs.current = new ResizeObserver((es) => { const w = es[0]?.contentRect.width; if (w) fit(w); });
    obs.current.observe(el);
  }, []);
}

/** A note box that saves on blur or Enter (an empty note removes the note edit). */
function NoteBox({ value, placeholder, onSave, autoFocus }: { value: string; placeholder: string; onSave: (text: string) => void; autoFocus?: boolean }): JSX.Element {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = (): void => { if (text.trim() !== value.trim()) onSave(text.trim()); };
  return (
    <input className="phk-search sv-note" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} autoFocus={autoFocus}
      onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

/** A 1-100 strength bound. Empty = open. Commits on every valid keystroke; anything else leaves the bound unset. */
function RangeBox({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }): JSX.Element {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => setText(value == null ? '' : String(value)), [value]);
  const bad = text.trim() !== '' && (parseStat(text) == null || parseStat(text)! > 100);
  return (
    <input className={`phk-search sv-num${bad ? ' bad' : ''}`} placeholder={label} aria-label={`Strength ${label.toLowerCase()}`} value={text} inputMode="numeric"
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        const n = parseStat(t);
        if (t.trim() === '') onChange(null);
        else if (n != null && n <= 100) onChange(n);
      }} />
  );
}
