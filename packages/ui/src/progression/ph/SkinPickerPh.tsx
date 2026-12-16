/**
 * THE MINION / HERO PICKER (the Collection's Minions and Heroes tabs). Owner, in order:
 *   2026-11-30  "a dropdown with search bar where you can actually search all skins related to a single minion, both owned
 *               and not owned"
 *   2026-12-01  the minion's art in each row, "where it fades in on the right side" (the Compendium's tribe rows);
 *               the same dropdown on Heroes; "SORT BY" to its left; the owned count "outside of the hero pill and to the
 *               right of it"; "a clear button"; then "a filter by tribe and by tier option ... checkboxes so they can select
 *               multiple ... click a checkbox on a tribe or tier to select all in that section"; then "in the tribe section,
 *               have each tribe sorted by tier as well with a check mark option for that select as well".
 *
 * So: a dropdown that stays open while you tick. Every row has a checkbox; the album lists the skins of everything ticked
 * (nothing ticked = everything, the "All" row). On Minions a switch lists them A to Z, under tribe headings, or under tier
 * headings, and a heading's checkbox ticks or unticks everything listed under it. Under a tribe the minions are listed by
 * tier, each tier with its own heading and checkbox (that tribe's minions of that tier). Typing matches a name or one of
 * its skins' names.
 *   2026-12-01  "Under tribe can we have pills that select one more multiple tribes?": under Tribe a pill per tribe sits above
 *               the list. A pill is that tribe's heading checkbox in reach without scrolling (gold = all of it ticked, a gold
 *               ring = some), and pressing it brings that tribe to the top of the list.
 *   2026-12-01  "can we clean up that navigation? it feels clunky": the switch is one track (a way of listing, not three more
 *               pills), the tribe pills sit three to a row at one width, and every line of the list starts at the same edge:
 *               one column of checkboxes, one of counts. A heading is told by its lettering, not by stepping its rows in.
 *
 * PERFORMANCE. The list is long (about 150 minions), so a row's art mounts only when the row nears the list's window (one
 * IntersectionObserver, no layout read, nothing per frame; the browser's own lazy loading fetched every picture at once
 * here). The list is placed from ONE measure, on open. Rows are memoized on primitives. All paint is static.
 */
import { isPhone } from '../../deviceClass';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PhSearch, PhSegmented, PhToggleChip } from '../../partyHome/kit';
import { usePhLayer } from '../../partyHome/shell/usePhLayer';
import { rectToStage, stageHost } from '../../stage';
import { artFor, heroArt } from '../../art';
import { groupSkinTargets, type SkinGroupBy, type SkinTarget } from '../collectionModel';

const GROUPINGS: readonly { value: SkinGroupBy; label: string }[] = [
  { value: 'name', label: 'A to Z' },
  { value: 'tribe', label: 'Tribe' },
  { value: 'tier', label: 'Tier' },
];

/** One line of the open list, top to bottom: the All row, a section heading (a tribe or tier; `sub` = a tier inside a tribe),
 *  or a minion / hero. */
type Entry =
  | { kind: 'all' }
  | { kind: 'head'; key: string; label: string; say: string; sub: boolean; ids: readonly string[]; owned: number; total: number }
  | { kind: 'row'; key: string; target: SkinTarget };

const headOf = (key: string, label: string, say: string, sub: boolean, ts: readonly SkinTarget[]): Entry => ({
  kind: 'head', key, label, say, sub, ids: ts.map((t) => t.id), owned: ts.reduce((n, t) => n + t.owned, 0), total: ts.reduce((n, t) => n + t.total, 0),
});

/** The checkbox a row or heading wears: ticked, a dash (some of a section), or empty. Drawn, never a native input. */
function Box({ state }: { state: 'on' | 'some' | 'off' }): JSX.Element {
  return <span className={`phc-pkbox ${state}`} aria-hidden>{state === 'on' ? '✓' : state === 'some' ? '-' : ''}</span>;
}

interface RowProps {
  index: number; id: string; name: string; art: string | undefined; aside: string; on: boolean; hi: boolean; optId: string;
  onToggle: (id: string) => void; onHi: (index: number) => void;
}

const Row = memo(function Row({ index, id, name, art, aside, on, hi, optId, onToggle, onHi }: RowProps): JSX.Element {
  return (
    <button
      type="button" id={optId} role="option" aria-selected={on} tabIndex={-1} data-i={index} data-id={id}
      className={`phc-pkrow${on ? ' on' : ''}${hi ? ' hi' : ''}`}
      onPointerEnter={() => onHi(index)} onClick={() => onToggle(id)}
    >
      <Box state={on ? 'on' : 'off'} />
      <span className="phc-pkpill">
        {art && <img className="phc-pkart" src={art} alt="" draggable={false} decoding="sync" />}
        <span className="phc-pkname">{name}</span>
      </span>
      <span className="phc-pkn">{aside}</span>
    </button>
  );
});

export const SkinPicker = memo(function SkinPicker({ heroes, targets, picked, onPick }: {
  /** The Heroes tab: its own words, and no tribe / tier switch. */
  heroes: boolean; targets: readonly SkinTarget[];
  /** The ids ticked; empty = every one. */
  picked: ReadonlySet<string>; onPick: (next: ReadonlySet<string>) => void;
}): JSX.Element {
  const noun = heroes ? 'heroes' : 'minions';
  const allLabel = heroes ? 'All heroes' : 'All minions';
  const [open, setOpen] = useState<{ left: number; top: number; width: number } | null>(null);
  const [query, setQuery] = useState('');
  const [by, setBy] = useState<SkinGroupBy>('name');
  const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const isOpen = !!open;
  const grouping: SkinGroupBy = heroes ? 'name' : by;

  // What is listed: the search keeps the minions whose name, or one of whose skins' names, contains it.
  const q = query.trim().toLowerCase();
  const entries = useMemo<Entry[]>(() => {
    const listed = q ? targets.filter((t) => `${t.name} ${t.skins.join(' ')}`.toLowerCase().includes(q)) : targets;
    const out: Entry[] = q ? [] : [{ kind: 'all' }];
    for (const g of groupSkinTargets(listed, grouping)) {
      if (g.key) out.push(headOf(g.key, g.label, g.label, false, g.targets));
      // A TRIBE is listed by tier (owner 2026-12-01: "have each tribe sorted by tier as well with a check mark option for that"):
      // a tier heading inside the tribe, whose checkbox ticks that tribe's minions of that tier.
      if (grouping === 'tribe') {
        for (const s of groupSkinTargets(g.targets, 'tier')) {
          out.push(headOf(`${g.key}/${s.key}`, s.label, `${g.label}, ${s.label}`, true, s.targets));
          for (const t of s.targets) out.push({ kind: 'row', key: `${g.key}/${s.key}:${t.id}`, target: t });
        }
      } else for (const t of g.targets) out.push({ kind: 'row', key: `${g.key}:${t.id}`, target: t });
    }
    return out;
  }, [targets, q, grouping]);

  // The latest picks and entries, for the stable callbacks the memoized rows hold.
  const live = useRef({ picked, onPick, entries, hi });
  live.current = { picked, onPick, entries, hi };

  const toggle = useCallback((id: string) => {
    const next = new Set(live.current.picked);
    if (!next.delete(id)) next.add(id);
    live.current.onPick(next);
  }, []);
  /** A heading: everything listed under it ticked already -> untick them; otherwise tick them all. */
  const toggleMany = useCallback((ids: readonly string[]) => {
    const next = new Set(live.current.picked);
    if (ids.every((id) => next.has(id))) for (const id of ids) next.delete(id); else for (const id of ids) next.add(id);
    live.current.onPick(next);
  }, []);
  const clear = useCallback(() => { if (live.current.picked.size) live.current.onPick(new Set()); }, []);
  const act = useCallback((e: Entry | undefined) => {
    if (!e) return;
    if (e.kind === 'all') clear(); else if (e.kind === 'head') toggleMany(e.ids); else toggle(e.target.id);
  }, [clear, toggle, toggleMany]);

  /** A tribe's pill: its heading's checkbox, and the list moves to that tribe (one layout read, on the press). */
  const pickTribe = (index: number, e: Entry): void => {
    if (e.kind !== 'head') return;
    toggleMany(e.ids);
    const root = panel.current?.querySelector<HTMLElement>('.phc-pkscroll');
    const at = root?.querySelector<HTMLElement>(`[data-i="${index}"]`);
    if (root && at) root.scrollTop = at.offsetTop - root.offsetTop;
    setHi(index);
  };

  const close = useCallback((focus = true) => { setOpen(null); if (focus) btn.current?.focus(); }, []);
  usePhLayer(isOpen, () => close());
  const openList = (): void => {
    const b = btn.current?.getBoundingClientRect();
    if (!b) return;
    const r = rectToStage(b); // screen -> stage space (the layer lives in the stage); the one measure, on open
    setQuery(''); setHi(0);
    setOpen({ left: r.left, top: r.bottom + 4, width: r.width });
  };

  // The search box takes the keyboard as the list opens. Not on a phone: the on-screen keyboard would cover the list (R-PHONE-MENUS-05).
  useEffect(() => { if (isOpen && !isPhone()) searchRef.current?.focus({ preventScroll: true }); }, [isOpen]);
  // The keyboard while it is open: Up / Down move, Enter ticks, Esc closes; every other key is typing in the search box (and
  // never a game hotkey: C opens the Compendium).
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      const n = live.current.entries.length;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      // A tribe pill that holds the keyboard (Tab reaches it) presses itself on Enter / Space; still never a game hotkey.
      if ((e.target as HTMLElement | null)?.closest?.('.phc-pktribes')) { if (e.key !== 'Tab') e.stopPropagation(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(n - 1, h + 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); return; }
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); act(live.current.entries[live.current.hi]); return; }
      if (e.key !== 'Tab') e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, close, act]);
  // A new search or grouping starts the highlight at the top; the highlighted line is kept in view.
  useEffect(() => { setHi(0); }, [q, grouping]);
  useEffect(() => { if (isOpen) panel.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView?.({ block: 'nearest' }); }, [hi, isOpen]);

  // ROW ART, as its row nears the window. A row that has shown its art keeps it. No IntersectionObserver (tests): all shown.
  const artSeen = useRef(new Set<string>());
  const [, bumpArt] = useState(0);
  const lazyArt = typeof IntersectionObserver !== 'undefined';
  useEffect(() => {
    const root = panel.current?.querySelector<HTMLElement>('.phc-pkscroll');
    if (!isOpen || !lazyArt || !root) return undefined;
    const io = new IntersectionObserver((seen) => {
      let grew = false;
      for (const s of seen) {
        if (!s.isIntersecting) continue;
        io.unobserve(s.target);
        const id = (s.target as HTMLElement).dataset.id;
        if (id && !artSeen.current.has(id)) { artSeen.current.add(id); grew = true; }
      }
      if (grew) bumpArt((x) => x + 1);
    }, { root, rootMargin: '50% 0px' });
    root.querySelectorAll<HTMLElement>('.phc-pkrow[data-id]').forEach((el) => { if (!artSeen.current.has(el.dataset.id!)) io.observe(el); });
    return () => io.disconnect();
  }, [isOpen, lazyArt, entries]);

  const n = picked.size;
  const one = n === 1 ? targets.find((t) => picked.has(t.id)) : undefined;
  const summary = n === 0 ? allLabel : one ? one.name : `${n} ${noun}`;
  const activeId = entries[hi] ? `${listId}-${hi}` : undefined;

  return (
    // SORT BY, left of the dropdown (owner 2026-12-01, his words for the label).
    <span className="phc-pickwrap">
      <span className="phc-sublbl phc-picklbl">Sort by</span>
      <span className="phc-pickbox">
        <button
          ref={btn} type="button" className={`phk-select phc-pick${n ? ' hasclear' : ''}`} aria-haspopup="listbox" aria-expanded={isOpen} aria-controls={isOpen ? listId : undefined}
          aria-label={`${heroes ? 'Heroes' : 'Minions'}: ${summary}`} onClick={() => { if (isOpen) close(false); else openList(); }}
          onKeyDown={(e) => { if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(); } }}
        >
          <span className="phk-selectval">{summary}</span><span className="phk-selectcaret" aria-hidden="true">▾</span>
        </button>
        {/* CLEAR (owner 2026-12-01): an X inside the dropdown, left of its arrow, while anything is ticked. A sibling laid over
            the dropdown (a button cannot sit inside a button); the keyboard goes back to the dropdown as it leaves. */}
        {n > 0 && (
          <button type="button" className="phc-pickclear" aria-label={`Clear, show all ${noun}`} onClick={() => { btn.current?.focus(); clear(); }}>✕</button>
        )}
      </span>
      {open && createPortal(
        <div className="phk-selectlayer" onPointerDown={() => close(false)}>
          <div ref={panel} className="phk-selectlist phc-pk" style={{ left: open.left, top: open.top, minWidth: open.width }} onPointerDown={(e) => e.stopPropagation()}>
            <PhSearch
              ref={searchRef} className="phc-pksearch" placeholder={`Search ${noun}`} value={query} onChange={(e) => setQuery(e.target.value)}
              role="combobox" aria-expanded aria-autocomplete="list" aria-controls={listId} aria-activedescendant={activeId} aria-label={`Search ${noun}`}
            />
            {!heroes && <div className="phc-pkby"><PhSegmented value={by} options={GROUPINGS} onPick={setBy} /></div>}
            {grouping === 'tribe' && entries.some((e) => e.kind === 'head') && (
              <div className="phc-pktribes" role="group" aria-label="Tribes">
                {entries.map((e, i) => {
                  if (e.kind !== 'head' || e.sub) return null;
                  const has = e.ids.filter((id) => picked.has(id)).length;
                  return (
                    <PhToggleChip key={e.key} className={`phc-pkchip${has > 0 && has < e.ids.length ? ' some' : ''}`} pressed={has === e.ids.length} onToggle={() => pickTribe(i, e)}>
                      {e.label}
                    </PhToggleChip>
                  );
                })}
              </div>
            )}
            <div id={listId} className="phc-pkscroll" role="listbox" aria-multiselectable aria-label={heroes ? 'Heroes' : 'Minions'}>
              {entries.map((e, i) => {
                if (e.kind === 'row') {
                  const t = e.target;
                  return (
                    <Row
                      key={e.key} index={i} id={t.id} name={t.name} aside={`${t.owned}/${t.total}`} on={picked.has(t.id)} hi={i === hi} optId={`${listId}-${i}`}
                      art={!lazyArt || artSeen.current.has(t.id) ? (heroes ? heroArt(t.id) : artFor(t.id)) : undefined}
                      onToggle={toggle} onHi={setHi}
                    />
                  );
                }
                if (e.kind === 'all') {
                  return (
                    <button
                      key="all" type="button" id={`${listId}-${i}`} role="option" aria-selected={n === 0} tabIndex={-1} data-i={i}
                      className={`phc-pkrow phc-pkall${n === 0 ? ' on' : ''}${i === hi ? ' hi' : ''}`} onPointerEnter={() => setHi(i)} onClick={clear}
                    >
                      <Box state={n === 0 ? 'on' : 'off'} /><span className="phc-pkname">{allLabel}</span>
                    </button>
                  );
                }
                const has = e.ids.filter((id) => picked.has(id)).length;
                const state = has === 0 ? 'off' : has === e.ids.length ? 'on' : 'some';
                return (
                  <button
                    key={`h:${e.key}`} type="button" id={`${listId}-${i}`} role="option" aria-selected={state === 'on'} tabIndex={-1} data-i={i} data-head={e.key}
                    aria-label={`All ${e.say}, ${has} of ${e.ids.length} ticked`}
                    className={`phc-pkrow phc-pkhead${e.sub ? ' phc-pksub' : ''}${state === 'on' ? ' on' : ''}${i === hi ? ' hi' : ''}`} onPointerEnter={() => setHi(i)} onClick={() => toggleMany(e.ids)}
                  >
                    <Box state={state} /><span className="phc-pkname">{e.label}</span><span className="phc-pkn">{e.owned}/{e.total}</span>
                  </button>
                );
              })}
              {entries.length === 0 && <span className="phc-pknone" role="status">No matches</span>}
            </div>
          </div>
        </div>,
        stageHost(),
      )}
    </span>
  );
});
