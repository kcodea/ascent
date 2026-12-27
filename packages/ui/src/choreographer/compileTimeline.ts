/**
 * BEAT CHOREOGRAPHER PR 2 — the shared timeline compiler (blueprint §11).
 *
 * ONE compiler, consumed by BOTH the live player and the tool. That is not a tidiness preference: two
 * compilers is exactly how the current Beat Lab ended up previewing a sequence the game never plays. If this
 * file is the only thing that turns events into milliseconds, the tool cannot lie about the game.
 *
 * Hard requirement: PURE and DETERMINISTIC. No DOM measurement, no clock, no random, no React state. Same
 * input + same config ⇒ byte-identical output (asserted in the tests).
 *
 * The two behaviours that fix what the owner actually saw on screen:
 *
 *   - **Nested reactions do not advance the root cursor** (§11 pass 6). A folded cue used to consume a full
 *     sequential slot, so every King-Oona-style modifier inserted a fake pause. Now a reaction is placed
 *     INSIDE its parent's envelope, and only EXTENDS the parent if it genuinely overruns.
 *   - **Consequences land at a delivery marker** (§11 pass 7), not at `start + windup`. This is the mechanism
 *     that stops a buff appearing before the source that caused it has visibly acted.
 */
import type { BeatConfigSnapshot } from './resolveTiming';
import { EMPTY_CONFIG, clampTiming, resolveTiming, timingViolations } from './resolveTiming';
import type { ConsequenceEvent } from '@game/core';
import { SHARD } from '../shardStream/shardTiming';
import { SHOP_REFRESH } from './shopRefillRow';
import { CLANG_READ_MS, THANE_ID } from '../thaneClang/clangTiming';
import { giftsOutMs } from '../overflow/payoff';
import { OVERFLOW } from '../overflow/overflowTiming';
import { ECHO_BURST_MS, isGrim, SKULL_AGAIN_MS, SKULL_EMPTY_MS, SKULL_READ_MS } from '../grimSkull/skullTiming';
import { CAPTAIN_ID, hornReadMs } from '../captainHorn/hornTiming';
import { isDawnclaw, WRAP } from '../dawnclawWrap/wrapTiming';
import { REPEAT_PACING, isLongChain, repeatChainCapMs, repeatChainSchedule, type RepeatTickPace } from './repeatPacing';
import type {
  AuthoredBeatConfig,
  CompiledBeat,
  CompiledConsequenceDelivery,
  CompiledTimeline,
  NormalizedTimelineInput,
  PresentationMode,
  ResolvedBeatConfig,
  TimelineDiagnostic,
  TimelineSourceNode,
} from './timelineTypes';
import type { ShopStrikeConsequence, StatsChangedConsequence, TriggerSourceRef } from '@game/core';
import { planShopStrikes, STRIKE, type StrikePlan } from '../shopStrike/strikePlan';
import { strikeTravelMs } from '../shopStrike/strikeTravel';
import { DESTROY_BEAT, destroyWindowMs } from './destroyBeat';
import { BEAT, BEAT_AFTER_MS, beatSqueeze } from '../drakkoBeat/beatTiming';
import { ECHO_AGAIN, ECHO_AGAIN_AFTER_MS } from '../sylusEcho/echoTiming';

export interface CompileOptions {
  config?: BeatConfigSnapshot;
  /** Unsaved session edits from the tool — always win over the committed file. */
  draft?: Record<string, AuthoredBeatConfig>;
  /** Unsaved reclassifications (folded ↔ own beat). */
  modeDraft?: Record<string, PresentationMode>;
  /**
   * Runtime-supplied absolute anchor times (attack contact, death completion, summon appearance). Combat
   * owns these — the compiler never invents them. Missing anchor ⇒ diagnostic + fall back to sequential.
   */
  anchors?: Record<string, number>;
}

/** Topological order over dependency edges, stable and cycle-tolerant (a cycle is reported, not thrown). */
function orderRoots(roots: TimelineSourceNode[], diagnostics: TimelineDiagnostic[]): TimelineSourceNode[] {
  // Authoritative baseline: step, then emission sequence. Dependencies can only ever DELAY a node, never
  // promote one ahead of gameplay order.
  const base = [...roots].sort((a, b) => a.step - b.step || a.sequence - b.sequence);
  const byId = new Map(base.map((n) => [n.id, n]));
  const state = new Map<string, 'visiting' | 'done'>();
  const out: TimelineSourceNode[] = [];

  const visit = (node: TimelineSourceNode): void => {
    const s = state.get(node.id);
    if (s === 'done') return;
    if (s === 'visiting') {
      diagnostics.push({ severity: 'error', code: 'dependencyCycle', message: `Dependency cycle involving '${node.id}' — presentation order falls back to gameplay order.`, nodeId: node.id });
      return;
    }
    state.set(node.id, 'visiting');
    for (const dep of node.dependencyIds) {
      const d = byId.get(dep);
      if (d) visit(d);
    }
    state.set(node.id, 'done');
    out.push(node);
  };
  for (const n of base) visit(n);
  return out;
}

export function compileTimeline(input: NormalizedTimelineInput, options: CompileOptions = {}): CompiledTimeline {
  const config = options.config ?? EMPTY_CONFIG;
  const diagnostics: TimelineDiagnostic[] = [...input.diagnostics];
  const anchors = options.anchors ?? {};

  // ── Pass 1–2: validate + resolve config ──────────────────────────────────────────────────────────────
  const byId = new Map(input.nodes.map((n) => [n.id, n]));
  const resolved = new Map<string, ReturnType<typeof resolveTiming>>();
  for (const node of input.nodes) {
    if (node.phase !== input.phase) {
      diagnostics.push({ severity: 'error', code: 'phaseMismatch', message: `'${node.id}' is phase '${node.phase}' inside a '${input.phase}' timeline.`, nodeId: node.id });
    }
    const r = resolveTiming(node, config, options.draft, options.modeDraft);
    const bad = timingViolations(r.value);
    if (bad.length) {
      diagnostics.push({ severity: 'error', code: 'invalidTiming', message: `${node.source.label ?? node.source.id}: ${bad.join(', ')} — clamped.`, nodeId: node.id });
      r.value = clampTiming(r.value);
    }
    resolved.set(node.id, r);
  }

  // ── Pass 3: causal groups. Parent relation beats policy guesswork (§11 pass 3): a node with a real parent
  // is a reaction even if its mode says ownBeat — gameplay's causality is not overridable by config.
  const childrenOf = new Map<string, TimelineSourceNode[]>();
  const roots: TimelineSourceNode[] = [];
  for (const node of input.nodes) {
    // Guard against a parent chain that loops back on itself before we recurse over it.
    let hops = 0;
    let cur: TimelineSourceNode | undefined = node;
    const chain = new Set<string>();
    while (cur?.parentId && hops++ < 64) {
      if (chain.has(cur.id)) break;
      chain.add(cur.id);
      cur = byId.get(cur.parentId);
    }
    if (hops >= 64 || (cur && chain.has(cur.id) && cur.parentId)) {
      diagnostics.push({ severity: 'error', code: 'parentCycle', message: `Parent chain from '${node.id}' does not terminate; treating it as a root.`, nodeId: node.id });
      roots.push(node);
      continue;
    }
    if (node.parentId && byId.has(node.parentId)) {
      (childrenOf.get(node.parentId) ?? childrenOf.set(node.parentId, []).get(node.parentId)!).push(node);
    } else {
      roots.push(node);
    }
  }
  for (const list of childrenOf.values()) list.sort((a, b) => a.step - b.step || a.sequence - b.sequence);

  const beats: CompiledBeat[] = [];
  const deliveries: CompiledConsequenceDelivery[] = [];
  const beatById = new Map<string, CompiledBeat>();

  const makeBeat = (
    node: TimelineSourceNode,
    startMs: number,
    lane: 'source' | 'reaction',
    parentBeatId?: string,
    pace?: { scale: number; accent: boolean; sharesSlot: boolean },
    chainLink?: { index: number; count: number; from: TriggerSourceRef },
  ): CompiledBeat => {
    const { value: authored, provenance } = resolved.get(node.id)!;
    // A chain link (R-SHRIEKER-BEATS-01) takes the chain's slot shape first: its delivery waits for the link cue
    // to land, and its hold and recovery are trimmed so a wide board stays snappy.
    // A repeat has its own shape. Drakko's (R-DRAKKO-BEAT-01): his heart beats at once, and the Shout goes off as the ring closes. Sylus's
    // (R-SYLUS-ECHO-AGAIN-01): he stirs at once, and the Echo pays as the ring closes.
    // Dawnclaw's links land as its call's rings close (R-DAWNCLAW-WRAP-01).
    const linkedValue = node.trigger === SHOUT_AGAIN_TRIGGER ? shoutAgainTiming(authored) : node.trigger === ECHO_AGAIN_TRIGGER ? echoAgainTiming(authored) : chainLink ? chainLinkTiming(authored, isDawnclaw(chainLink.from.id) ? WRAP.hit : undefined) : authored;
    // A paced repeat tick (R-REPEAT-04) plays the same beat SHAPE, scaled: every offset shrinks by one factor,
    // so the delivery still lands inside the beat and the stagger still reads as a wave.
    const value = pace && pace.scale !== 1 ? scaleTiming(linkedValue, pace.scale) : linkedValue;
    const beat: CompiledBeat = {
      id: `beat:${node.id}`,
      nodeId: node.id,
      parentBeatId,
      mode: value.mode,
      lane,
      startMs,
      deliveryMs: startMs + value.deliveryOffsetMs,
      completionMs: startMs + value.completionOffsetMs,
      recoveryEndMs: startMs + value.completionOffsetMs + value.recoveryMs,
      source: node.source,
      trigger: node.trigger,
      family: node.family,
      policyKey: node.policyKey,
      repeat: node.repeat ? { ...node.repeat, mode: value.repeatMode } : undefined,
      ...(node.chronos ? { chronos: node.chronos } : {}),
      config: value,
      provenance,
      runtimeRef: node.runtimeRef,
      ...(pace ? { pace: { scale: pace.scale, accent: pace.accent, sharesSlot: pace.sharesSlot } } : {}),
      ...(chainLink ? { chainLink } : {}),
    };
    beats.push(beat);
    beatById.set(node.id, beat);
    return beat;
  };

  /** Resolve a start time from an anchor (§8.2). Unknown runtime anchors degrade to sequential + report. */
  const resolveAnchorStart = (node: TimelineSourceNode, cursorMs: number, parent?: CompiledBeat): number => {
    const { value } = resolved.get(node.id)!;
    const off = value.anchor.offsetMs ?? 0;
    switch (value.anchor.kind) {
      case 'phaseStart': return off;
      case 'afterPreviousBeat': return cursorMs + off;
      case 'withParentActivation': return (parent?.startMs ?? cursorMs) + off;
      case 'atParentDelivery': return (parent?.deliveryMs ?? cursorMs) + off;
      case 'atAttackContact':
      case 'afterDeathCompletes':
      case 'whenSummonAppears':
      case 'afterAllStartOfCombat': {
        // Runtime markers the ENGINE owns. The compiler displays them symbolically and refuses to fabricate
        // one — an invented contact time would desync presentation from the attack it belongs to.
        const at = anchors[value.anchor.kind];
        if (at === undefined) {
          diagnostics.push({ severity: 'warn', code: 'unknownAnchor', message: `'${value.anchor.kind}' is not supplied for this scenario; '${node.id}' falls back to sequential placement.`, nodeId: node.id });
          return cursorMs + off;
        }
        return at + off;
      }
    }
  };

  /** Drakko's repeats share one budget, however many there are (`BEATS_MAX_MS`). */
  const shoutAgainScale = beatSqueeze(input.nodes.filter(opensShoutAgain).length * (BEAT_AFTER_MS + BEAT.payout));

  /** Per beat id: the DESTROY window it reserved (R-SHOP-DESTROY-FX-01), which its nested reactions wait out. */
  const destroyHoldOf = new Map<string, number>();

  /** The minions whose Echo goes off in this batch: a volley of theirs follows a skull. */
  const echoedUids = new Set(input.nodes.flatMap((n) => n.consequences.flatMap((c) => (c.kind === 'echoFired' ? c.targetRefs.flatMap((t) => (t.uid ? [t.uid] : [])) : []))));

  /** Pass 7 — place one beat's consequences at their delivery markers, staggered per target group. */
  const placeConsequences = (node: TimelineSourceNode, beat: CompiledBeat): void => {
    const value = beat.config; // the beat's own (possibly repeat-paced) timing
    // THE DESTROY BEAT (owner 2026-12-04, `destroyBeat.ts`): a friendly board body destroyed by this beat dies FIRST,
    // at the delivery marker (several stagger by `DESTROY_BEAT.staggerMs`), and everything else this beat delivers
    // waits out the window: the summon into the freed slot, a Rise, a buff, a card to hand. Regardless of emission
    // order, because the departure diff emits the destroy AFTER the Echo it fired. A silent beat takes no time.
    const scale = beat.pace?.scale ?? 1;
    const destroys = beat.mode === 'silent' ? [] : node.consequences.filter(isBoardDestroy);
    const hold = destroyWindowMs(destroys.length) * scale;
    if (hold > 0) {
      destroyHoldOf.set(beat.id, hold);
      beat.completionMs += hold;
      beat.recoveryEndMs += hold;
    }
    // SHOP DAMAGE (R-FX-SHOP-STRIKE-01): each volley leaves after its source's skull, and what it took (`struck`: the Health, the bodies)
    // lands with it. The skull shows as its body dies, not after. Everything else this beat delivers, and every reaction to it, waits for the last one.
    const strikes = beat.mode === 'silent' ? null : planBeatStrikes(node, echoedUids);
    const after = strikes ? Math.max(hold, (strikes.landedAt + STRIKE.read) * scale, ...[...strikes.struckAt.values()].map((at) => (at + destroyWindowMs(1)) * scale)) : hold;
    if (after > hold) {
      destroyHoldOf.set(beat.id, after);
      beat.completionMs += after - hold;
      beat.recoveryEndMs += after - hold;
    }
    let destroyIndex = 0;
    // Stagger counts PER MARKER: two effects delivering at different markers should not stagger each other.
    const seenPerMarker = new Map<string, number>();
    for (const c of node.consequences) {
      const strikeAt = strikes ? strikeDeliveryMs(strikes, node, c) : undefined;
      if (strikeAt !== undefined) {
        deliveries.push({ id: `deliver:${c.id}`, beatId: beat.id, atMs: beat.deliveryMs + strikeAt * scale, staggerIndex: 0, consequence: c });
        continue;
      }
      if (hold > 0 && isBoardDestroy(c)) {
        const k = destroyIndex++;
        deliveries.push({ id: `deliver:${c.id}`, beatId: beat.id, atMs: beat.deliveryMs + k * DESTROY_BEAT.staggerMs * scale, staggerIndex: k, consequence: c });
        continue;
      }
      const markerOffset = c.deliveryKey === 'primary' ? value.deliveryOffsetMs : value.deliveryMarkers[c.deliveryKey];
      if (markerOffset === undefined && c.deliveryKey !== 'primary') {
        // A named marker with no authored offset falls back to primary delivery — correct and truthful, but
        // worth surfacing so a typo'd deliveryKey doesn't silently behave like `primary` forever.
        diagnostics.push({ severity: 'info', code: 'unknownAnchor', message: `Delivery marker '${c.deliveryKey}' is not defined for ${node.source.label ?? node.source.id}; using primary delivery.`, nodeId: node.id });
      }
      const staggerIndex = seenPerMarker.get(c.deliveryKey) ?? 0;
      seenPerMarker.set(c.deliveryKey, staggerIndex + 1);
      const base = beat.startMs + (markerOffset ?? value.deliveryOffsetMs) + (strikes && c.kind === 'echoFired' ? (strikes.deathAt.get(c.targetRefs[0]?.uid ?? '') ?? 0) * scale : after);
      deliveries.push({
        id: `deliver:${c.id}`,
        beatId: beat.id,
        atMs: base + staggerIndex * value.targetStaggerMs,
        staggerIndex,
        consequence: c,
      });
      // A CONSUME HOLDS ITS BEAT UNTIL IT HAS LANDED (R-FX-CONSUME-SHARDS-01): the meal shatters, streams in and lands its
      // hit, then a short breath, before the next beat starts. Whatever the beat's own pacing says.
      if (c.kind === 'fodderEaten' && beat.mode !== 'silent') {
        beat.completionMs = Math.max(beat.completionMs, base + staggerIndex * value.targetStaggerMs + SHARD.hit);
        beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + Math.max(value.recoveryMs, CONSUME_BREATH_MS));
      }
      // A REFRESHED SHOP HOLDS ITS BEAT until the row has dealt in, and the ice has grown over it (R-SHOP-EOT-REFRESH-01).
      const shop = c.kind === 'shopChanged' && beat.mode !== 'silent' ? (c.payload as ConsequenceEvent) : null;
      if (shop?.type === 'shopChanged' && (shop.change === 'refreshed' || shop.change === 'frozen')) {
        beat.completionMs = Math.max(beat.completionMs, base + (shop.change === 'frozen' ? SHOP_REFRESH.freezeReadMs : SHOP_REFRESH.dealReadMs));
        beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + value.recoveryMs);
      }
      // LIEUTENANT THANE'S SWING HOLDS ITS BEAT UNTIL ITS WAVE HAS LANDED (R-THANE-CLANG-01). A long repeat chain keeps its pace.
      if (c.kind === 'statsChanged' && node.source.id === THANE_ID && beat.mode !== 'silent' && !beat.pace) {
        beat.completionMs = Math.max(beat.completionMs, base + staggerIndex * value.targetStaggerMs + CLANG_READ_MS);
        beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + value.recoveryMs);
      }
      // …AND GRIM'S ECHO UNTIL HIS MASK HAS BROKEN and its shards have landed (R-GRIM-SKULL-01).
      if (isGrim(node.source.id) && (c.kind === 'statsChanged' || c.kind === 'echoFired') && beat.mode !== 'silent' && !beat.pace) {
        beat.completionMs = Math.max(beat.completionMs, base + ECHO_BURST_MS + (c.kind === 'statsChanged' ? SKULL_READ_MS : SKULL_EMPTY_MS));
        beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + value.recoveryMs);
      }
      // …AND AN OVERFLOW until its waves have rolled out, or its ribbons have landed (R-SQUATIMUS-WRAITHS-01), whatever set it off.
      const waves = beat.mode !== 'silent' && !beat.pace ? wraithBeatMs(c) : 0;
      if (waves > 0) {
        beat.completionMs = Math.max(beat.completionMs, base + (node.trigger === ECHO_AGAIN_TRIGGER ? 0 : ECHO_BURST_MS) + waves);
        beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + value.recoveryMs);
      }
      // WARHORN CAPTAIN'S SHOUT HOLDS ITS BEAT UNTIL EVERY HORN HAS SOUNDED (R-CAPTAIN-HORN-01), whatever set it off.
      if (c.kind === 'statsChanged' && beat.mode !== 'silent' && !beat.pace) {
        const fires = ((c.runtimeRef as Partial<StatsChangedConsequence> | null)?.shouts ?? []).reduce((n, s) => (s.cardId === CAPTAIN_ID ? Math.max(n, s.fires) : n), 0);
        if (fires > 0) {
          beat.completionMs = Math.max(beat.completionMs, beat.startMs + (markerOffset ?? value.deliveryOffsetMs) + hold + hornReadMs(fires));
          beat.recoveryEndMs = Math.max(beat.recoveryEndMs, beat.completionMs + value.recoveryMs);
        }
      }
    }
  };

  /**
   * Pass 6 — nested reactions. Placed inside the parent, and they NEVER advance the root cursor. If a child
   * genuinely runs past its parent, the parent's completion (and recovery) stretch to cover it, and the
   * extension propagates up the ancestry — the readable behaviour, without a fake sequential pause.
   */
  const placeChildren = (parentNode: TimelineSourceNode, parentBeat: CompiledBeat): void => {
    const children = childrenOf.get(parentNode.id) ?? [];
    // A SEQUENTIAL parent (registry `children: 'sequential'`, R-SHRIEKER-BEATS-01) plays its nested triggers one
    // beat at a time, in gameplay order: each starts once the previous one has completed AND recovered, so its
    // consequences land on their own beat instead of all at the parent's delivery. Silent children still deliver
    // but take no slot. The parent stretches over the whole chain (below), which is what advances the root cursor.
    const sequential = parentNode.childOrder === 'sequential';
    const linked = sequential ? children.filter((c) => resolved.get(c.id)!.value.mode !== 'silent') : [];
    // A reaction to a beat that destroyed something waits for the death to land (`destroyBeat.ts`).
    const destroyHold = destroyHoldOf.get(parentBeat.id) ?? 0;
    let siblingCursor = parentBeat.deliveryMs + destroyHold;
    // DRAKKO'S REPEATS (R-DRAKKO-BEAT-01) go off one after another, his heart beating while the fire before still plays. A Shout with
    // several parts records one node for each part of each repeat: the parts of one repeat share its beat.
    const shoutAgainAt = new Map<number, number>();
    let landedMs = siblingCursor;
    for (const d of deliveries) if (d.beatId === parentBeat.id && !isBoardDestroy(d.consequence)) landedMs = Math.max(landedMs, d.atMs);
    // SYLUS'S REPEATS (R-SYLUS-ECHO-AGAIN-01) play one after another, each once what came before it has landed and read, and
    // whatever the Echo's own trigger does after them waits for the last one.
    const ownFrom = deliveries.length, parentScale = parentBeat.pace?.scale ?? 1;
    let repeatEnd = 0;
    // DAWNCLAW CALLS BOTH NEIGHBOURS AT ONCE (R-DAWNCLAW-WRAP-01): its k-th fire on the left and its k-th on the right are one call
    // and start together; a Gilded one's second call starts `WRAP.again` after the first. A destroyed Dawnclaw calls once its Echo
    // skull has burst.
    const wrapCall = sequential && isDawnclaw(parentNode.source.id) ? dawnclawCallOfChild(linked) : null;
    const grand = parentBeat.parentBeatId ? beats.find((b) => b.id === parentBeat.parentBeatId) : undefined;
    const wrapFrom = wrapCall ? Math.max(siblingCursor, grand && (destroyHoldOf.get(grand.id) ?? 0) > 0 ? grand.deliveryMs + ECHO_BURST_MS * parentScale : 0) : 0;
    for (const child of children) {
      const { value } = resolved.get(child.id)!;
      const link = sequential && value.mode !== 'silent' ? linked.indexOf(child) : -1;
      const call = link >= 0 ? wrapCall?.get(child) : undefined;
      const anchored = call !== undefined ? wrapFrom + call * WRAP.again * parentScale : link >= 0 ? siblingCursor : resolveAnchorStart(child, parentBeat.deliveryMs, parentBeat) + destroyHold;
      const shoutRepeat = child.trigger === SHOUT_AGAIN_TRIGGER && value.mode !== 'silent', echoRepeat = child.trigger === ECHO_AGAIN_TRIGGER && value.mode !== 'silent';
      let start = Math.max(anchored, repeatEnd);
      if (shoutRepeat) {
        const index = child.repeat?.index ?? 0, scale = parentScale * shoutAgainScale;
        const at = opensShoutAgain(child) ? undefined : shoutAgainAt.get(index);
        start = at ?? Math.max(landedMs + BEAT_AFTER_MS * scale, repeatEnd);
        if (at === undefined) { shoutAgainAt.set(index, start); landedMs = start + BEAT.payout * scale; }
      } else if (echoRepeat) {
        for (let k = 0; k < deliveries.length; k++) {
          const d = deliveries[k]!;
          if (k < ownFrom && (d.beatId !== parentBeat.id || d.consequence.sequence > child.sequence)) continue;
          if (d.beatId === parentBeat.id || repeatEnd === 0) start = Math.max(start, d.atMs + echoReadMs(d.consequence) * parentScale);
        }
      }
      // What a repeat's own Shout or Echo triggers goes off with it, as the ring closes.
      else if ((parentNode.trigger === SHOUT_AGAIN_TRIGGER || parentNode.trigger === ECHO_AGAIN_TRIGGER) && link < 0) start = Math.max(parentBeat.startMs, start - value.deliveryOffsetMs * parentScale);
      // A silent reaction still delivers its consequences (the projection must update) but occupies no time.
      // A reaction inside a PACED repeat tick is paced with it, or it would stretch the tick back out.
      const pace = shoutRepeat && shoutAgainScale < 1 ? { accent: true, sharesSlot: false, ...parentBeat.pace, scale: parentScale * shoutAgainScale } : parentBeat.pace;
      const beat = makeBeat(child, start, 'reaction', parentBeat.id, pace, link >= 0 ? { index: link, count: linked.length, from: parentNode.source } : undefined);
      placeConsequences(child, beat);
      placeChildren(child, beat);
      if (link >= 0) siblingCursor = Math.max(siblingCursor, beat.recoveryEndMs);
      if (echoRepeat) {
        repeatEnd = beat.recoveryEndMs;
        // GRIM'S MASK BREAKS AGAIN with the repeat (R-GRIM-SKULL-01). The next repeat overlaps it; the beat itself ends once it has landed.
        if (!parentBeat.pace && child.consequences.some((c) => c.kind === 'echoAgain' && isGrim((c.payload as { cardId?: string }).cardId))) {
          parentBeat.completionMs = Math.max(parentBeat.completionMs, beat.deliveryMs + (child.consequences.some((c) => c.kind === 'statsChanged') ? SKULL_READ_MS : SKULL_EMPTY_MS));
          parentBeat.recoveryEndMs = Math.max(parentBeat.recoveryEndMs, parentBeat.completionMs + parentBeat.config.recoveryMs);
        }
        for (const d of deliveries) if (d.beatId === parentBeat.id && d.consequence.sequence > child.sequence && !isBoardDestroy(d.consequence)) d.atMs = Math.max(d.atMs, repeatEnd);
      }
      if (value.mode !== 'silent' && beat.completionMs > parentBeat.completionMs) {
        parentBeat.completionMs = beat.completionMs;
        parentBeat.recoveryEndMs = beat.completionMs + parentBeat.config.recoveryMs;
      }
    }
    // The chain's last link has a recovery of its own before the next root may start.
    if (sequential && siblingCursor > parentBeat.recoveryEndMs) parentBeat.recoveryEndMs = siblingCursor;
  };

  // ── Pass 4–5: root order + placement ─────────────────────────────────────────────────────────────────
  let cursorMs = 0;
  const ordered = orderRoots(roots, diagnostics);
  // REPEAT CHAIN PACING (owner 2026-09-27, R-REPEAT-04): End of Turn only. The previous paced tick, so a batched
  // tick can share its slot's start.
  const schedules = new Map<string, RepeatTickPace[]>();
  // SEVERAL LONG CHAINS SHARE ONE BUDGET (R-REPEAT-05): count this End of Turn's long chains first, so four Kringles
  // split the phase's repeat budget instead of each taking the full single-chain cap.
  const longChains = new Set<string>();
  if (input.phase === 'endOfTurn') {
    for (const node of ordered) {
      if (node.simultaneousGroupId) continue;
      const key = repeatPaceKeyOf(node, resolved.get(node.id)!.value);
      if (key && isLongChain(node.repeat!.count)) longChains.add(key);
    }
  }
  const longCapMs = repeatChainCapMs(longChains.size);
  let prevPaced: { key: string; index: number; startMs: number } | null = null;
  let i = 0;
  while (i < ordered.length) {
    const node = ordered[i];
    const groupId = node.simultaneousGroupId;
    const pace = input.phase === 'endOfTurn' && !groupId ? repeatPaceOf(node, resolved.get(node.id)!.value, schedules, longCapMs) : null;
    if (pace) {
      const prev: { key: string; index: number; startMs: number } | null = prevPaced;
      const shares: boolean = pace.tick.sharesSlot && prev !== null && prev.key === pace.key && prev.index === pace.index - 1;
      const start: number = shares && prev ? prev.startMs : resolveAnchorStart(node, cursorMs);
      const beat = makeBeat(node, start, 'source', undefined, { scale: pace.scale, accent: pace.tick.accent, sharesSlot: shares });
      placeConsequences(node, beat);
      placeChildren(node, beat);
      cursorMs = Math.max(cursorMs, beat.recoveryEndMs);
      prevPaced = { key: pace.key, index: pace.index, startMs: start };
      i += 1;
      continue;
    }
    prevPaced = null;
    // Simultaneous roots share a start and advance the cursor to the LATEST recovery end (§11 pass 5).
    const group = [node];
    if (groupId) {
      while (i + group.length < ordered.length && ordered[i + group.length].simultaneousGroupId === groupId) {
        group.push(ordered[i + group.length]);
      }
    }
    const start = resolveAnchorStart(node, cursorMs);
    let groupEnd = cursorMs;
    for (const member of group) {
      const beat = makeBeat(member, start, 'source');
      placeConsequences(member, beat);
      placeChildren(member, beat);
      // A silent root contributes its consequences but consumes no timeline — that is what `silent` means.
      if (beat.mode !== 'silent') groupEnd = Math.max(groupEnd, beat.recoveryEndMs);
    }
    cursorMs = Math.max(cursorMs, groupEnd);
    i += group.length;
  }

  // Deterministic output ordering — never rely on insertion order surviving a refactor. Ties break on the TIMELINE
  // position before the id, so the ticks of one batched repeat slot (same start) stay in tick order.
  const placedOrder = new Map(beats.map((b, k) => [b.id, k]));
  beats.sort((a, b) => a.startMs - b.startMs || (a.pace && b.pace ? placedOrder.get(a.id)! - placedOrder.get(b.id)! : 0) || a.nodeId.localeCompare(b.nodeId));
  deliveries.sort((a, b) => a.atMs - b.atMs || a.id.localeCompare(b.id));

  const durationMs = Math.max(
    0,
    ...beats.map((b) => b.recoveryEndMs),
    ...deliveries.map((d) => d.atMs),
  );

  return {
    id: input.id,
    phase: input.phase,
    durationMs,
    beats,
    consequenceDeliveries: deliveries,
    diagnostics,
    configRevision: config.revision ?? 'default',
  };
}

/** The trigger gameplay stamps on each part of each repeat a Drakko adds to a Shout (`recordShoutAgain`, recruit.ts). */
const SHOUT_AGAIN_TRIGGER = 'shoutAgain';
/** The first part of a repeat: the one his heart beats on. */
const opensShoutAgain = (n: TimelineSourceNode): boolean => n.trigger === SHOUT_AGAIN_TRIGGER && n.consequences.some((c) => c.kind === 'shoutAgain');
function shoutAgainTiming(v: ResolvedBeatConfig): ResolvedBeatConfig {
  const markers: Record<string, number> = {};
  for (const [key, ms] of Object.entries(v.deliveryMarkers)) markers[key] = ms + BEAT.payout - v.deliveryOffsetMs;
  return { ...v, deliveryOffsetMs: BEAT.payout, completionOffsetMs: BEAT.payout + 120, recoveryMs: 60, deliveryMarkers: { ...markers, 'shoutAgain.start': 0 } };
}

/** The trigger gameplay stamps on each Echo repeat a Sylus adds (`fireEchoAgain`, recruit.ts). */
const ECHO_AGAIN_TRIGGER = 'echoAgain';
/** An Echo's skull has popped, held and burst. */
const ECHO_SKULL_READ_MS = 480;
/** From the leap, how long a gain an Overflow card gave needs (0: it is not one, or its card has no effect of its own). */
const wraithBeatMs = (c: TimelineSourceNode['consequences'][number]): number =>
  c.kind === 'statsChanged' ? giftsOutMs((c.runtimeRef as Partial<StatsChangedConsequence> | null)?.overflows ?? []) : 0;
/** How long one of these reads before Sylus stirs. A Grim's skull is followed by his mask (R-GRIM-SKULL-01). */
const echoReadMs = (c: TimelineSourceNode['consequences'][number]): number => {
  if ((c.kind === 'echoFired' || c.kind === 'cardDestroyed') && isGrim((c.payload as { cardId?: string }).cardId)) return SKULL_AGAIN_MS;
  const waves = wraithBeatMs(c);
  if (waves > 0) return ECHO_BURST_MS + waves + OVERFLOW.readAgain;
  return c.kind === 'echoFired' ? ECHO_SKULL_READ_MS : ECHO_AGAIN_AFTER_MS;
};
function echoAgainTiming(v: ResolvedBeatConfig): ResolvedBeatConfig {
  const markers: Record<string, number> = {};
  for (const [key, ms] of Object.entries(v.deliveryMarkers)) markers[key] = ms + ECHO_AGAIN.payout - v.deliveryOffsetMs;
  return { ...v, deliveryOffsetMs: ECHO_AGAIN.payout, completionOffsetMs: ECHO_AGAIN.payout + ECHO_AGAIN_AFTER_MS, recoveryMs: 60, deliveryMarkers: { ...markers, 'echoAgain.start': 0 } };
}

/** The quiet after one bite lands before the next one starts (the approved page's own gap). */
export const CONSUME_BREATH_MS = 200;

/** The Shop damage of one beat, planned as a Shop action's is; null when it has none. Times are from the beat's delivery. */
function planBeatStrikes(node: TimelineSourceNode, echoed: ReadonlySet<string>): StrikePlan | null {
  const volleys = node.consequences.filter((c) => c.kind === 'shopStrike').map((c) => c.runtimeRef as ShopStrikeConsequence);
  if (volleys.length === 0) return null;
  return planShopStrikes({
    hits: volleys.flatMap((v, volley) => v.hits.map((uid) => ({ volley, ...(v.sourceUid ? { sourceUid: v.sourceUid } : {}), cardId: v.cardId ?? '', uid, damage: 0 }))),
    deaths: node.consequences.filter(isBoardDestroy).flatMap((c) => c.targetRefs.flatMap((t) => (t.uid ? [t.uid] : []))),
    echoed, travelOf: strikeTravelMs,
  });
}
/** When a volley, or something one took, is delivered (from the beat's delivery). Undefined for everything else. */
function strikeDeliveryMs(plan: StrikePlan, node: TimelineSourceNode, c: TimelineSourceNode['consequences'][number]): number | undefined {
  const volleys = node.consequences.filter((x) => x.kind === 'shopStrike');
  if (c.kind === 'shopStrike') return plan.volleys[volleys.indexOf(c)]?.launchAt;
  const uid = c.targetRefs[0]?.uid, taken = (c.runtimeRef as { struck?: number } | null)?.struck;
  if (uid === undefined) return undefined;
  if (isBoardDestroy(c)) return plan.struckAt.get(uid);
  if (c.kind !== 'statsChanged' || taken === undefined) return undefined;
  return plan.volleys.filter((v, i) => volleys[i]!.sequence < c.sequence && v.hits.some((h) => h.uid === uid)).at(-1)?.contactAt;
}

/** A friendly BOARD body leaving play (a Shop / End of Turn destroy), as opposed to a Shop offer eaten. */
function isBoardDestroy(c: { kind: string; targetRefs: readonly { zone: string }[] }): boolean {
  return c.kind === 'cardDestroyed' && c.targetRefs.some((t) => t.zone === 'board');
}

/**
 * SEQUENTIAL CHAIN PACING (owner 2026-10-10, R-SHRIEKER-BEATS-01: "every shout minion that triggers an effect gets
 * their own beat from left to right"). One link = one triggered Shout: the parent's link tendril leaves as the link
 * starts and lands at `linkLeadMs` (the authored `tendril-trail-dragon` ribbon is 210 ms, its target burst at 210),
 * the link's consequences deliver just after it lands, then a short hold and recovery before the next link.
 *
 * The slot is ~480 ms (230 delivery, 420 completion, 60 recovery) against a plain own beat's 710 (120 / 540 / 170):
 * a 6-Shout board reads in ~2.9 s, a gilded double pass in ~5.8 s. The delivery is a FLOOR (a slower authored beat
 * keeps its delivery) and the hold / recovery are CEILINGS (a snappier authored beat keeps its own), so tuning a
 * Shout's beat in the Lab still applies inside the chain. Every named marker moves with the delivery.
 */
export const CHAIN_LINK_PACING = {
  /** When the link cue (Shrieker's tendril) reaches the link's source: the ribbon's travel time. */
  linkLeadMs: 210,
  deliveryMs: 230,
  completionMs: 420,
  recoveryMs: 60,
} as const;

/** Which of Dawnclaw's calls each linked child is (R-DAWNCLAW-WRAP-01): the k-th fire on one neighbour and the k-th on the other
 *  share call k. One fire of a Shout with several parts records a node for each part: a fire ends when a part repeats. */
function dawnclawCallOfChild(linked: readonly TimelineSourceNode[]): Map<TimelineSourceNode, number> {
  const out = new Map<TimelineSourceNode, number>(), fires = new Map<string, number>();
  let uid: string | undefined, parts = new Set<string>();
  for (const n of linked) {
    const key = n.source.uid ?? n.source.id;
    if (key !== uid || parts.has(n.policyKey ?? n.id)) {
      fires.set(key, (fires.get(key) ?? -1) + 1);
      parts = new Set();
      uid = key;
    }
    parts.add(n.policyKey ?? n.id);
    out.set(n, fires.get(key)!);
  }
  return out;
}

function chainLinkTiming(v: ResolvedBeatConfig, deliveryMs: number = CHAIN_LINK_PACING.deliveryMs): ResolvedBeatConfig {
  const deliveryOffsetMs = Math.max(v.deliveryOffsetMs, deliveryMs);
  const shift = deliveryOffsetMs - v.deliveryOffsetMs;
  const markers: Record<string, number> = {};
  for (const [key, ms] of Object.entries(v.deliveryMarkers)) markers[key] = ms + shift;
  return {
    ...v,
    deliveryOffsetMs,
    completionOffsetMs: Math.max(deliveryOffsetMs, Math.min(v.completionOffsetMs + shift, CHAIN_LINK_PACING.completionMs)),
    recoveryMs: Math.min(v.recoveryMs, CHAIN_LINK_PACING.recoveryMs),
    deliveryMarkers: markers,
  };
}

/** Every offset of a resolved beat, scaled by one factor (a paced repeat tick). Mode, anchor and repeat mode stay. */
function scaleTiming(v: ResolvedBeatConfig, k: number): ResolvedBeatConfig {
  const markers: Record<string, number> = {};
  for (const [key, ms] of Object.entries(v.deliveryMarkers)) markers[key] = ms * k;
  return {
    ...v,
    deliveryOffsetMs: v.deliveryOffsetMs * k,
    completionOffsetMs: v.completionOffsetMs * k,
    recoveryMs: v.recoveryMs * k,
    targetStaggerMs: v.targetStaggerMs * k,
    repeatGapMs: v.repeatGapMs * k,
    deliveryMarkers: markers,
  };
}

/**
 * The pace of one root node, or null when it is not a paced repeat tick. A tick is paced when it is an own
 * beat that carries a repeat of 2 or more (a "Repeat for every …" tick, a Chronos repeat, a rune replay), keyed
 * by its source + identity + count so two chains never share a schedule slot.
 */
function repeatPaceKeyOf(node: TimelineSourceNode, value: ResolvedBeatConfig): string | null {
  const rep = node.repeat;
  if (!rep || rep.count < 2 || rep.index < 0 || rep.index >= rep.count) return null;
  if (value.mode !== 'ownBeat') return null;
  // A tick that EATS a minion is never accelerated (R-SHOPMADNESS-REALTIME-01, owner report 2026-11-13). Its eat is a
  // real animation (the meal shatters and streams into the eater, whose stats climb as it lands, and with Shop
  // Madness the fresh minion then takes the slot), so it keeps the full beat. Hydraskus's "every Demon eats" ticks
  // were paced like a Kringle stat tick and seven eats overlapped into the last half second of End of Turn.
  if (node.consequences.some((c) => c.kind === 'fodderEaten')) return null;
  const full = value.completionOffsetMs + value.recoveryMs;
  if (!(full > 0)) return null;
  const s = node.source;
  return `${s.kind}:${s.id}:${s.uid ?? ''}:${node.policyKey ?? node.trigger}:${rep.count}:${full}`;
}

function repeatPaceOf(
  node: TimelineSourceNode,
  value: ResolvedBeatConfig,
  schedules: Map<string, RepeatTickPace[]>,
  /** The cap a LONG chain gets this End of Turn (R-REPEAT-05, `repeatChainCapMs`). */
  longCapMs: number = REPEAT_PACING.capMs,
): { key: string; index: number; scale: number; tick: RepeatTickPace } | null {
  const key = repeatPaceKeyOf(node, value);
  if (!key) return null;
  const rep = node.repeat!;
  const full = value.completionOffsetMs + value.recoveryMs;
  let schedule = schedules.get(key);
  if (!schedule) { schedule = repeatChainSchedule(rep.count, full, REPEAT_PACING, isLongChain(rep.count) ? longCapMs : REPEAT_PACING.capMs); schedules.set(key, schedule); }
  const tick = schedule[rep.index]!;
  return { key, index: rep.index, scale: tick.spanMs / full, tick };
}
