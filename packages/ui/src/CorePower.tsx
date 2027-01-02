/**
 * THE SHARD WEAVER'S POWER HOLDS THE CORE'S VALUES: the two looks the owner is choosing between (`corePowerLook.ts`, dev builds only).
 * 'number': the power wears the Shard that is up next with its number; a click turns to the next. 'fan': the Shard count, and on mouseover
 * every kind fans out with what it gives. A bought Shard goes into the Core; the power shows the new number as it lands, with a light pulse.
 */
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT } from '@game/content';
import { artFor } from './art';
import { coreChange } from './coreFace';
import { type CoreLine, coreLines, coreNext, coreNow, coreTotal, fanSpots } from './corePowerValues';
import type { CoreLook } from './corePowerLook';
import { PAIR_GAP, SHARD } from './coreShard/coreShardDraw';
import './corePower.css';

const LIVE_OF: Record<string, string> = { shard_pulse: 'endTurn', shard_battle: 'rally', shard_ember: 'echo', shard_tampered: 'own', shard_hungry: 'own' };
/** How long the bought Shard's number stays before the one that matters now comes back, ms. */
const SHOW_BOUGHT = 1500;

/** The Core as the power may show it: a bought Shard counts from the moment it lands in the Core. `beat` goes up with each landing. */
export function useLandedCore(core: CoreState | undefined): { core: CoreState | undefined; beat: number; bought: string | null } {
  const [shown, setShown] = useState<{ core: CoreState | undefined; beat: number; bought: string | null }>({ core, beat: 0, bought: null });
  const last = useRef(core), end = useRef(0);
  useEffect(() => {
    const change = coreChange(last.current, core);
    last.current = core;
    if (!change || !('shards' in change)) { if (performance.now() >= end.current) setShown((s) => (s.core === core ? s : { ...s, core })); return undefined; }
    const ids = change.shards, wait = SHARD.land + (ids.length - 1) * PAIR_GAP;
    end.current = performance.now() + wait;
    // The last one in shows the Core as it is by then, so two quick purchases never step back.
    const land = setTimeout(() => setShown((s) => ({ core: last.current, beat: s.beat + 1, bought: LIVE_OF[ids[ids.length - 1]!] ?? null })), wait);
    setTimeout(() => setShown((s) => ({ ...s, bought: null })), wait + SHOW_BOUGHT);
    void land;
    return undefined;
  }, [core]);
  return shown;
}

function Gem({ id, n }: { id: string; n: number }): JSX.Element {
  return <i className="cpgem"><img decoding="sync" src={artFor(id)} alt="" draggable={false} />{n > 1 && <span className="cpgem-n">{n}</span>}</i>;
}
const ARC = Array.from({ length: CORE_AWAKEN_AT }, (_, i) => {
  const at = (deg: number): string => { const a = (deg * Math.PI) / 180; return `${(Math.cos(a) * 71.5).toFixed(2)} ${(Math.sin(a) * 71.5).toFixed(2)}`; };
  return `M${at(-85 + i * 60)}A71.5 71.5 0 0 1 ${at(-35 + i * 60)}`;
});

/** On the medallion. `fighting`: a fight is on; `dead`: the Core is down in it; `fired`: goes up each time its Rally or Echo goes off. */
export function CorePowerFace({ core: given, look, name, fighting, dead, fired }: { core: CoreState; look: CoreLook; name: string; fighting: boolean; dead: boolean; fired: number }): JSX.Element {
  const landed = useLandedCore(given), core = landed.core ?? given, { beat, bought } = landed;
  const lines = coreLines(core), total = coreTotal(core), awake = core.awake.length > 0;
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [fighting, dead, beat]);
  const light = `${beat}:${fired}`;
  const pulse = light !== '0:0' && <span key={light} className="cpbeat" aria-hidden="true" />;
  if (look === 'fan') {
    const spots = fanSpots(lines);
    return (
      <>
        <span className="hpb-face"><span key={total} className="hpb-face-xy" role="img" aria-label={`${name}: ${total} Shards`}>{awake ? total : `${Math.min(total, CORE_AWAKEN_AT)}/${CORE_AWAKEN_AT}`}</span></span>
        {pulse}
        <div className="cpfan" role="group" aria-label={name}>
          {lines.map((l, i) => (
            <span key={l.key} className="cpfan-one" style={{ '--x': spots[i]!.x.toFixed(1), '--y': spots[i]!.y.toFixed(1), '--i': i } as CSSProperties}>
              <span className={`cpfan-gems${l.gems.length > 1 ? ' two' : ''}`}>{l.gems.map((g) => <Gem key={g.id} {...g} />)}</span>
              <span className="cpfan-say"><em>{l.label}</em><strong>{l.value}</strong></span>
            </span>
          ))}
        </div>
      </>
    );
  }
  const live = lines.filter((l) => l.live), find = (k: string | null): CoreLine | undefined => live.find((l) => l.key === k);
  const on = find(picked) ?? find(bought) ?? coreNow(live, fighting, dead);
  return (
    <>
      <button
        type="button" className="cpnum" aria-label={`${name}: ${on.label} ${on.value}`}
        onClick={() => { if (live.length < 2) return; setPicked(live[(live.indexOf(on) + 1) % live.length]!.key); }}
      >
        <span key={on.key} className="cpnum-in">
          <img decoding="sync" src={artFor(on.gems[0]!.id)} alt="" draggable={false} />
          <strong key={on.value} className={on.value.length > 5 ? 'long' : on.value.length > 3 ? 'mid' : undefined}>{on.value}</strong>
        </span>
      </button>
      {!awake && (
        <svg className="cpring" viewBox="-80 -80 160 160" aria-hidden="true">{ARC.map((d, i) => <path key={d} className={i < total ? 'on' : undefined} d={d} />)}</svg>
      )}
      {live.length > 1 && <span className="cpdots" aria-hidden="true">{live.map((l) => <i key={l.key} className={l === on ? 'on' : undefined} />)}</span>}
      {pulse}
    </>
  );
}

/** The 'number' look's mouseover: every line, in the power's own tooltip. */
export function CorePowerRows({ core }: { core: CoreState }): JSX.Element {
  return (
    <span className="cprows">
      {coreLines(core).map((l) => (
        <span key={l.key} className="cprow"><span className="cprow-gems">{l.gems.map((g) => <Gem key={g.id} {...g} />)}</span><span>{l.label}</span><strong>{l.value}</strong></span>
      ))}
    </span>
  );
}
export function CorePowerFoot({ core }: { core: CoreState }): JSX.Element {
  const n = coreTotal(core);
  return <span className="hptip-foot"><span className="hptip-state">{n} {n === 1 ? 'Shard' : 'Shards'}</span><span className="hptip-right"><span className="hptip-state">{coreNext(core)}</span></span></span>;
}
