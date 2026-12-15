import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import gsap from 'gsap';
import { Boot, Game, confirmShellBoot, installEgressMeter, installErrorReporting, installLagLog, installMusic, installStage } from '@game/ui';

// Error + crash reports on every client (packages/ui/src/errorReport.ts): the global error / rejection listeners and the
// crashed-session sentinel go in first, so a boot error is caught too. Nothing is sent until the game has mounted.
installErrorReporting();
// In the iOS / Android app (apps/mobile): tell the shell this pack started, before anything slow. A pack that never
// says so is rolled back to the one before it. A no-op everywhere else.
confirmShellBoot();
// Slow frames this session, for bug reports (packages/ui/src/lagLog.ts). No rAF loop and no timer: the browser tells it
// only about a frame of 50 ms or more.
installLagLog();

// DEV / measurement builds only (VITE_EGRESS_METER=1): count every byte the Supabase backend sends this tab, before
// any client connects (`window.__egress`, packages/ui/src/net/egressMeter.ts). A no-op in a player build.
installEgressMeter();

// A main-thread frame hitch (a Pixi FX burst, GC, a heavy render) makes GSAP apply the whole missed
// delta on its next tick — JUMPING an in-flight lunge past its motion, so the swing snaps home unseen
// while its contact-anchored callbacks (the beat advance + impact FX) still fire ("the lunge doesn't
// show but its effect does"). GSAP's default lagSmoothing only clamps stalls > 500ms; ours are ~50-80ms,
// so they sail through and jump. Clamp anything over ~3 frames to a single frame's worth so a spike can't
// skip the visible lunge — the advance stays welded to the contact the player actually sees. This does NOT
// touch the beat clock (real-time setTimeout) or the deterministic log; it only bounds GSAP's catch-up.
gsap.ticker.lagSmoothing(50, 33);

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

// The scaled stage (packages/ui/src/stage.ts): wrap #root in #stage and apply the first fit BEFORE the first
// render, so a phone never paints a frame of the unscaled layout.
installStage();

// The music (packages/ui/src/musicBoot.ts): in the desktop shell the menu theme starts here, before the first render and
// the loading gate; in a browser it waits for the first click or key press. The store drives it from then on.
installMusic();


// Disable the browser context menu — right-click does nothing in-game.
window.addEventListener('contextmenu', (e) => e.preventDefault());

createRoot(root).render(
  <StrictMode>
    <Boot>
      <Game />
    </Boot>
  </StrictMode>,
);
