import { createRoot, type Root } from 'react-dom/client';
import { CARD_INDEX } from '@game/content';
import { Card, type CardView } from './Card';
import { REBIRTH } from './rebirthReturn/rebirthDraw';
import { burnRebirth, gatherRebirth, landRebirth } from './rebirthReturn/rebirthFx';
import { rectToStage, stageHost, stageViewport } from './stage';

/**
 * DEV preview rig for the 🔥 Rebirth tuner: a sample Rebirth card floated beside the tuner panel (the idle crown
 * can be judged without a Rebirth minion in play), and its whole death and return on it. Mounted with its own React root in a fixed host; toggled off by the same button.
 * Layout is read once per click, never per frame.
 */
const SAMPLE_ID = 'dw_exgalloper';
let host: HTMLDivElement | null = null;
let root: Root | null = null;

function sampleView(): CardView {
  const d = CARD_INDEX[SAMPLE_ID];
  return {
    name: d?.name ?? 'Exgalloper', cardId: SAMPLE_ID, tribe: d?.tribe ?? 'beast',
    attack: d?.attack ?? 6, health: d?.health ?? 6, keywords: ['RB'], text: d?.text ?? '**Rebirth.**', tier: d?.tier ?? 5,
  };
}

export function isRebirthPreviewShown(): boolean { return host !== null; }

/** Show (or hide) the sample Rebirth card to the LEFT of the tuner panel. */
export function toggleRebirthPreview(panelEl: HTMLElement | null): void {
  if (host) { root?.unmount(); host.remove(); host = null; root = null; return; }
  const sr = panelEl?.getBoundingClientRect();
  const r = sr && rectToStage(sr); // stage px (stage.ts): the host is placed with CSS left/top
  const vp = stageViewport();
  host = document.createElement('div');
  host.className = 'rbpreview';
  const left = r ? Math.max(12, r.left - 300) : vp.w / 2 - 130;
  const top = r ? Math.max(90, r.top + 110) : vp.h / 2 - 160;
  host.style.cssText = `position:fixed;left:${left}px;top:${top}px;z-index:900;pointer-events:none;`;
  stageHost().appendChild(host);
  root = createRoot(host);
  root.render(<div className="unit rbpreview-unit"><Card card={sampleView()} uid="rbpreview" /></div>);
}

/** The whole death and return on the preview card, at a fight's own pace. */
export function playRebirthPreview(panelEl: HTMLElement | null = null): void {
  if (!host) toggleRebirthPreview(panelEl);
  const unit = host?.querySelector<HTMLElement>('.unit') ?? null;
  if (!unit || !burnRebirth('rbpreview', unit, { returns: true, back: { attack: 6, health: 6 }, up: 1 })) return;
  window.setTimeout(() => gatherRebirth('rbpreview', REBIRTH.gather), 460);
  window.setTimeout(() => landRebirth(host?.querySelector<HTMLElement>('.unit') ?? null, { died: 'rbpreview' }), 460 + REBIRTH.gather);
}
