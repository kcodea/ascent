// The stand-in pack's script for the emulator test (fakeFeed.mjs): the REAL game-side update code
// (packages/ui/src/mobileUpdate.ts + mobileShell.ts), driven with nobody to tap. Bundled by bundleUpdater.mjs.
import { confirmShellBoot } from '../../../packages/ui/src/mobileShell';
import { applyMobileUpdate, checkMobileUpdate, downloadMobileUpdate, onMobileUpdate } from '../../../packages/ui/src/mobileUpdate';

declare const __PACK_VERSION__: string;
const log = (m: string): void => { console.log(`[fake-pack] ${m}`); };

confirmShellBoot();
log(`ready ${__PACK_VERSION__} ${location.origin}`);
onMobileUpdate((s) => log(`update ${s.state} ${s.version ?? '-'}`));
void checkMobileUpdate(true).then(async (s) => {
  log(`checked ${s.state} ${s.version ?? '-'}`);
  if (s.state !== 'available') return;
  const d = await downloadMobileUpdate();
  if (d.state === 'ready') { log(`applying ${d.version}`); applyMobileUpdate(); }
});
