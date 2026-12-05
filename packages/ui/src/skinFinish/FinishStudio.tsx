import { useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DevPanelContext } from '../useDraggablePanel';
import { InlinePlateCard } from '../progression/SkinCardPreview';
import { stageHost } from '../stage';
import { finishableSkins, getFinishBook, setFinishBook, setFinishPreview, writeBook, type FinishBook } from './finishStore';
import { SF_AREAS, SF_BASE_LOOK, SF_CHOICES, SF_RANGES, type FinishLook, type LookKey } from './skinFinishConfig';
import { ALL_HOLOS, HoloContext } from './holoScope';
import './finishStudio.css';

/**
 * THE FINISH STUDIO (owner 2026-12-04: "build the finish studio. my initial goal will be to create a couple of finishes
 * and apply 1 of each minion cosmetic"; and before it, "how can we make this more user friendly than the current
 * limitations of the dev tuner"). A full-screen DEV page with three columns:
 *
 *   SKINS     every minion skin, searchable, each showing the finish it wears
 *   THE CARD  the picked skin on the game's real card, large and at board size, turning toward the pointer
 *   FINISHES  the finishes (make, copy, rename, delete), the picked one's few main sliders, and the rest under More
 *
 * Everything is live on the card as it changes. SAVE writes the whole book to the repo (dev server /__finishes/save ->
 * skinFinish/finishes.json); it ships once that file is committed. Nothing here runs in a production build's game:
 * the page is only reachable from the dev menu.
 */
const DEV_KEY = 'finishstudio';
const TILT_DEG = 14;

/** The few sliders that make a finish; everything else lives under More. */
const MAIN: readonly { key: LookKey; label: string; hint: string }[] = [
  { key: 'pk', label: 'Rainbow foil', hint: 'Rainbow bars that run across the art as the card tilts.' },
  { key: 'glitter', label: 'Glitter', hint: 'Flecks that change colour as the card tilts. Past 1 they also get brighter.' },
  { key: 'glitterColor', label: 'Glitter colour', hint: 'Rainbow flecks, or one colour family.' },
  { key: 'glare', label: 'Glare', hint: 'The white hot spot under the pointer.' },
  { key: 'gloss', label: 'Gloss band', hint: 'A band of light that follows the pointer across the card.' },
  { key: 'edge', label: 'Edge catch', hint: 'The art\'s edges light up where the gloss band is.' },
  { key: 'emboss', label: 'Emboss', hint: 'A pressed, raised look to the print.' },
  { key: 'sparkle', label: 'Sparkles', hint: 'Small glints that twinkle on their own.' },
  { key: 'holo', label: 'Soft foil wash', hint: 'A gentler sheen over the art: banded pearl, gold, opal or rainbow, or drifting aurora wisps.' },
  { key: 'holoStyle', label: 'Wash foil style', hint: 'Aurora is soft cloud wisps whose colours shift as the card tilts.' },
];
const MORE_LABELS: Readonly<Partial<Record<LookKey, string>>> = {
  pkBlend: 'Rainbow blend', pkTravel: 'Rainbow travel', pkBand: 'Rainbow bar width', pkAngle: 'Rainbow bar angle', pkContrast: 'Rainbow punch',
  glitterSize: 'Glitter fleck size', glareBlend: 'Glare blend', glareSize: 'Glare size',
  holoBlend: 'Wash blend', holoArea: 'Wash shows on', holoMotion: 'Wash motion', holoSpeed: 'Wash drift time', holoAngle: 'Wash band angle', holoBand: 'Wash band width (Aurora: wisp size)', holoShift: 'Aurora colour shift',
  glossMotion: 'Gloss motion', glossBlend: 'Gloss blend', glossCycle: 'Gloss sweep cycle', glossWidth: 'Gloss width',
  embossBlend: 'Emboss blend', sparkleCount: 'Sparkle count', sparkleShape: 'Sparkle shape', sparkleSize: 'Sparkle size', sparkleSpeed: 'Sparkle twinkle time',
};
const MORE_KEYS = Object.keys(MORE_LABELS) as LookKey[];
const AREA_LABEL: Record<(typeof SF_AREAS)[number], string> = { all: 'Everything', highlights: 'Bright paint', subject: 'Subject', background: 'Background' };

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'finish';
function freeId(book: FinishBook, name: string): string {
  const base = slug(name);
  let id = base;
  for (let n = 2; book.finishes[id]; n++) id = `${base.slice(0, 36)}-${n}`;
  return id;
}
const sameBook = (a: FinishBook, b: FinishBook): boolean => JSON.stringify(writeBook(a)) === JSON.stringify(writeBook(b));

/** A cell that turns its card toward the pointer. Its rect is read once per hover. */
function TiltCell({ small, children }: { small?: boolean; children: ReactNode }): JSX.Element {
  const st = useRef<{ rect: DOMRect | null; raf: number; x: number; y: number }>({ rect: null, raf: 0, x: 0, y: 0 });
  const move = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const el = e.currentTarget, s = st.current;
    s.rect ??= el.getBoundingClientRect();
    s.x = e.clientX; s.y = e.clientY;
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => {
      s.raf = 0;
      const r = s.rect;
      if (!r || !r.width || !r.height) return;
      el.style.setProperty('--tx', String(Math.min(1, Math.max(0, (s.x - r.left) / r.width))));
      el.style.setProperty('--ty', String(Math.min(1, Math.max(0, (s.y - r.top) / r.height))));
    });
  };
  const leave = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const s = st.current;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    s.rect = null;
    e.currentTarget.style.removeProperty('--tx');
    e.currentTarget.style.removeProperty('--ty');
  };
  return (
    <div className={small ? 'fs-cell fs-cell-small' : 'fs-cell'} style={{ '--fs-tilt': TILT_DEG } as React.CSSProperties} onPointerMove={move} onPointerLeave={leave}>
      <div className="fs-tilt">{children}</div>
    </div>
  );
}

export function FinishStudio(): JSX.Element {
  const { close } = useContext(DevPanelContext);
  const skins = useMemo(finishableSkins, []);
  const [saved, setSaved] = useState<FinishBook>(getFinishBook);
  const [book, setBook] = useState<FinishBook>(getFinishBook);
  const [skinId, setSkinId] = useState<string>(() => Object.keys(getFinishBook().skins)[0] ?? skins[0]?.def.id ?? '');
  const [finishId, setFinishId] = useState<string>(() => { const b = getFinishBook(); return b.skins[Object.keys(b.skins)[0] ?? ''] ?? Object.keys(b.finishes)[0] ?? ''; });
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<'all' | 'with' | 'without'>('all');
  const [rarity, setRarity] = useState('');
  const rarities = useMemo(() => [...new Set(skins.map((s) => s.def.rarity))], [skins]);
  const [renaming, setRenaming] = useState(false);
  const [status, setStatus] = useState<{ kind: 'idle' | 'saving' | 'ok' | 'error'; text: string }>({ kind: 'idle', text: '' });

  const skin = skins.find((s) => s.def.id === skinId);
  const finish = book.finishes[finishId];
  const dirty = !sameBook(book, saved);

  // THE CARD SHOWS THE PICKED FINISH on the picked skin, whether or not that skin wears it yet; every other card on
  // screen follows the working book. Leaving the Studio puts the saved book back.
  useEffect(() => { setFinishBook(book); }, [book]);
  useEffect(() => {
    setFinishPreview(skinId ? { skinId, look: finish ? finish.look : null } : null);
  }, [skinId, finish]);
  useEffect(() => () => { setFinishPreview(null); setFinishBook(savedRef.current); }, []);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  const patchLook = (key: LookKey, value: number | string): void => {
    if (!finish) return;
    setBook((b) => ({ ...b, finishes: { ...b.finishes, [finishId]: { ...finish, look: { ...finish.look, [key]: value } as FinishLook } } }));
  };
  const newFinish = (from?: string): void => {
    const src = from ? book.finishes[from] : undefined;
    const name = src ? `${src.name} copy` : 'New finish';
    const id = freeId(book, name);
    setBook((b) => ({ ...b, finishes: { ...b.finishes, [id]: { name, look: { ...(src?.look ?? SF_BASE_LOOK) } } } }));
    setFinishId(id);
    setRenaming(true);
  };
  const rename = (name: string): void => {
    const clean = name.trim().slice(0, 40);
    if (finish && clean) setBook((b) => ({ ...b, finishes: { ...b.finishes, [finishId]: { ...finish, name: clean } } }));
    setRenaming(false);
  };
  const remove = (): void => {
    if (!finish) return;
    setBook((b) => {
      const finishes = { ...b.finishes };
      delete finishes[finishId];
      return { finishes, skins: Object.fromEntries(Object.entries(b.skins).filter(([, f]) => f !== finishId)) };
    });
    setFinishId(Object.keys(book.finishes).find((k) => k !== finishId) ?? '');
  };
  const wear = (fid: string | null): void => {
    if (!skinId) return;
    setBook((b) => {
      const next = { ...b.skins };
      if (fid) next[skinId] = fid; else delete next[skinId];
      return { ...b, skins: next };
    });
  };
  const save = async (): Promise<void> => {
    setStatus({ kind: 'saving', text: 'Saving' });
    try {
      const res = await fetch('/__finishes/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(writeBook(book)) });
      const out = await res.json().catch(() => ({})) as { ok?: boolean; error?: string };
      if (!res.ok || !out.ok) { setStatus({ kind: 'error', text: out.error ?? `Save failed (${res.status}).` }); return; }
      setSaved(book);
      setStatus({ kind: 'ok', text: 'Saved to the repo. Commit finishes.json to ship it.' });
    } catch (e) {
      setStatus({ kind: 'error', text: `Save failed: ${(e as Error).message}. Is this the dev server?` });
    }
  };

  const wearing = book.skins[skinId];
  const wornBy = useMemo(() => {
    const n: Record<string, number> = {};
    for (const f of Object.values(book.skins)) n[f] = (n[f] ?? 0) + 1;
    return n;
  }, [book.skins]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skins.filter((s) => (!q || s.def.name.toLowerCase().includes(q))
      && (!rarity || s.def.rarity === rarity)
      && (show === 'all' || (show === 'with') === Boolean(book.skins[s.def.id])));
  }, [skins, query, rarity, show, book.skins]);
  /** MANY AT ONCE: put the picked finish on (or take any finish off) every skin the list is showing. */
  const wearShown = (fid: string | null): void => {
    const ids = shown.map((s) => s.def.id);
    setBook((b) => {
      const next = { ...b.skins };
      for (const id of ids) { if (fid) next[id] = fid; else delete next[id]; }
      return { ...b, skins: next };
    });
  };
  const shownWith = shown.filter((s) => book.skins[s.def.id]).length;

  const control = (key: LookKey, label: string, hint?: string): JSX.Element | null => {
    if (!finish) return null;
    const choices = SF_CHOICES[key], range = SF_RANGES[key];
    const value = finish.look[key];
    if (choices) {
      return (
        <label className="fs-ctl" key={key}>
          <span className="fs-ctl-l">{label}</span>
          <select className="fs-select" value={String(value)} onChange={(e) => patchLook(key, e.target.value)}>
            {choices.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      );
    }
    if (!range) return null;
    return (
      <label className="fs-ctl" key={key} aria-description={hint}>
        <span className="fs-ctl-l">{label}</span>
        <input className="fs-range" type="range" min={range[0]} max={range[1]} step={range[2]} value={Number(value)} onChange={(e) => patchLook(key, Number(e.target.value))} />
        <span className="fs-ctl-v">{Number(value)}</span>
      </label>
    );
  };

  return createPortal(
    <div className="fs-root" data-devpanel={DEV_KEY} role="dialog" aria-label="Finish Studio">
      <header className="fs-head">
        <h1 className="fs-title">Finish Studio</h1>
        <span className={`fs-status fs-status-${status.kind}`} role="status">{status.text || (dirty ? 'Unsaved changes' : 'Everything is saved')}</span>
        <button type="button" className="fs-btn fs-btn-gold" disabled={!dirty || status.kind === 'saving'} onClick={() => void save()}>Save</button>
        <button type="button" className="fs-btn" disabled={!dirty} onClick={() => { setBook(saved); setStatus({ kind: 'idle', text: '' }); }}>Discard changes</button>
        <button type="button" className="fs-btn" onClick={() => close(DEV_KEY)}>Close</button>
      </header>

      <div className="fs-cols">
        <aside className="fs-col fs-skins" aria-label="Minion skins">
          <h2 className="fs-h">Minion skins <span className="fs-count">{Object.keys(book.skins).length} of {skins.length} finished</span></h2>
          <input className="fs-search" type="search" placeholder="Search skins" aria-label="Search skins" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="fs-filters">
            <select className="fs-select" aria-label="Show skins" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
              <option value="all">All skins</option>
              <option value="without">No finish yet</option>
              <option value="with">Has a finish</option>
            </select>
            <select className="fs-select" aria-label="Rarity" value={rarity} onChange={(e) => setRarity(e.target.value)}>
              <option value="">Any rarity</option>
              {rarities.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="fs-row">
            <button type="button" className="fs-btn fs-btn-gold" disabled={!finish || shown.length === 0} onClick={() => wearShown(finishId)}>
              {finish ? `Put ${finish.name} on these ${shown.length}` : 'Pick a finish'}
            </button>
            <button type="button" className="fs-btn" disabled={shownWith === 0} onClick={() => wearShown(null)}>Clear these {shownWith}</button>
          </div>
          <div className="fs-list">
            {shown.map((s) => {
              const fid = book.skins[s.def.id];
              return (
                <button type="button" key={s.def.id} className={s.def.id === skinId ? 'fs-skin on' : 'fs-skin'} onClick={() => setSkinId(s.def.id)}>
                  <img className="fs-thumb" src={s.art} alt="" loading="lazy" decoding="async" draggable={false} />
                  <span className="fs-skin-n">{s.def.name}</span>
                  <span className={`fs-rar fs-rar-${s.def.rarity}`}>{s.def.rarity}</span>
                  {fid && <span className="fs-chip">{book.finishes[fid]?.name}</span>}
                </button>
              );
            })}
            {shown.length === 0 && <p className="fs-empty">No skin matches.</p>}
          </div>
        </aside>

        <main className="fs-col fs-stage">
          {skin?.def.target ? (
            <>
              <HoloContext.Provider value={ALL_HOLOS}>
              <div className="fs-cards">
                <TiltCell><InlinePlateCard cardId={skin.def.target.id} plate={null} art={skin.art} /></TiltCell>
                <TiltCell small><InlinePlateCard cardId={skin.def.target.id} plate={null} art={skin.art} /></TiltCell>
              </div>
              </HoloContext.Provider>
              <p className="fs-hint">Move the pointer over a card to tilt it. Left is Collection size, right is about board size.</p>
              <div className="fs-wear">
                <div className="fs-wear-t">
                  <strong>{skin.def.name}</strong>
                  <span>{wearing ? `wears ${book.finishes[wearing]?.name}` : 'has no finish'}{finish && wearing !== finishId ? `. Previewing ${finish.name}.` : '.'}</span>
                </div>
                <button type="button" className="fs-btn fs-btn-gold" disabled={!finish || wearing === finishId} onClick={() => wear(finishId)}>
                  {finish ? `Put ${finish.name} on this skin` : 'Pick a finish'}
                </button>
                <button type="button" className="fs-btn" disabled={!wearing} onClick={() => wear(null)}>Remove its finish</button>
              </div>
            </>
          ) : <p className="fs-empty">Pick a skin on the left.</p>}
        </main>

        <aside className="fs-col fs-finishes" aria-label="Finishes">
          <h2 className="fs-h">Finishes</h2>
          <div className="fs-tiles">
            {Object.entries(book.finishes).map(([id, f]) => (
              <button type="button" key={id} className={id === finishId ? 'fs-tile on' : 'fs-tile'} onClick={() => { setFinishId(id); setRenaming(false); }}>
                <span className="fs-tile-n">{f.name}</span>
                <span className="fs-tile-c">{wornBy[id] ? `${wornBy[id]} skin${wornBy[id] === 1 ? '' : 's'}` : 'unused'}</span>
              </button>
            ))}
          </div>
          <div className="fs-row">
            <button type="button" className="fs-btn" onClick={() => newFinish()}>New</button>
            <button type="button" className="fs-btn" disabled={!finish} onClick={() => newFinish(finishId)}>Copy</button>
            <button type="button" className="fs-btn" disabled={!finish} onClick={() => setRenaming(true)}>Rename</button>
            <button type="button" className="fs-btn fs-btn-danger" disabled={!finish} onClick={remove}>Delete</button>
          </div>

          {finish && (
            <div className="fs-tune">
              {renaming
                ? <input className="fs-search" autoFocus defaultValue={finish.name} maxLength={40} aria-label="Finish name"
                    onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') setRenaming(false); }} />
                : <h3 className="fs-h fs-h-sub">{finish.name}</h3>}

              <div className="fs-ctl fs-ctl-seg">
                <span className="fs-ctl-l">Foil shows on</span>
                <div className="poseg" role="group" aria-label="Foil shows on">
                  {SF_AREAS.map((a) => (
                    <button type="button" key={a} className={finish.look.pkArea === a ? 'poseg-btn on' : 'poseg-btn'} onClick={() => patchLook('pkArea', a)}>{AREA_LABEL[a]}</button>
                  ))}
                </div>
              </div>
              {MAIN.map((m) => control(m.key, m.label, m.hint))}

              <details className="fs-more">
                <summary>More controls</summary>
                {MORE_KEYS.map((k) => control(k, MORE_LABELS[k] ?? k))}
              </details>
            </div>
          )}
        </aside>
      </div>
    </div>,
    stageHost(),
  );
}
