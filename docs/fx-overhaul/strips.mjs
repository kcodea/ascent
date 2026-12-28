// Plays looks slowly on a real minion and saves a picture at each moment, for look.mjs. `IDS=self-buff-burst,lasso`: which. `FROM=1`: sent by the
// minion next to it. `AT=60,200,400`: the moments, in ms at normal speed. Then join them: node docs/fx-overhaul/sheet.mjs <out> 300 <ids>.
import fs from 'node:fs';
const SPEED = 0.12, at = (process.env.AT || '60,180,320,480,700').split(',').map(Number);
const card = (n) => `document.querySelectorAll('[data-zone=warband] .card[data-uid]')[${n}]`;
export default async (page, { ev, sleep, out }) => {
  const ids = (process.env.IDS || '').split(',').filter(Boolean);
  fs.mkdirSync(out, { recursive: true });
  const a = await ev(`(() => { const r = ${card(1)}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const clip = { x: Math.max(0, a.x - 380), y: Math.max(0, a.y - 210), width: 640, height: 420 };
  for (const id of ids) {
    const from = process.env.FROM ? `, from: { x: 0, y: 0, card: ${card(0)} }` : '';
    if (!(await ev(`(() => { window.__t0 = performance.now(); window.__end = window.__playLook('${id}', { to: [{ x: 0, y: 0, card: ${card(1)} }]${from}, speed: ${SPEED} }); return !!window.__end; })()`))) { console.log('NOT DRAWN', id); continue; }
    for (const [n, t] of at.entries()) {
      const wait = t / SPEED - (await ev('performance.now() - window.__t0')) - 40;
      if (wait > 0) await sleep(wait);
      await page.screenshot({ path: `${out}/${id}_${n}.jpg`, clip, type: 'jpeg', quality: 88 });
    }
    await ev('window.__end()');
    await sleep(80);
  }
  console.log('still playing:', await ev('window.__looksLive()'));
};
