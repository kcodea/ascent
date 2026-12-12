// SPIKE ONLY: put a tiny probe at the top of the built page, so the emulator run can say what the app sees.
//   node scripts/mobile-spike-probe.mjs apps/web/dist/index.html
// First launch: logs the facts the phone gates read (phoneArt.ts detectLiteArt, deviceClass.ts isPhone).
// Second launch: forces the phone art path (localStorage ascent.artMode = lite), to see whether it then loads clean.
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
const probe = `<script>
(function () {
  var mm = function (q) { try { return window.matchMedia(q).matches; } catch (e) { return 'err'; } };
  var second = false;
  try { second = localStorage.getItem('spike.second') === '1'; localStorage.setItem('spike.second', '1'); if (second) localStorage.setItem('ascent.artMode', 'lite'); } catch (e) {}
  console.warn('[spike-probe] ' + JSON.stringify({
    launch: second ? 2 : 1,
    ua: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    coarse: mm('(pointer: coarse)'),
    fine: mm('(pointer: fine)'),
    hoverNone: mm('(hover: none)'),
    hoverHover: mm('(hover: hover)'),
    anyCoarse: mm('(any-pointer: coarse)'),
    screen: [screen.width, screen.height],
    inner: [window.innerWidth, window.innerHeight],
    dpr: window.devicePixelRatio,
    origin: location.origin
  }));
})();
</script>`;

const html = readFileSync(file, 'utf8');
if (!html.includes('<head>')) throw new Error('no <head> in ' + file);
writeFileSync(file, html.replace('<head>', '<head>\n' + probe));
console.log('probe injected into ' + file);
