// One routine per capture slot. Each drives a fresh guest player to its moment and returns
// { start, end, crop?, still? } in seconds of recording (crop in 1920x1080 source pixels).
import { careerChart } from './captureCareer.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Start a Practice run from the store (skips the setup screens), pick the first hero, wait for the shop. */
async function startPractice(p) {
  await p.ev(() => {
    const g = window.useGame.getState();
    g.setPracticeDraft({ timeMult: 1 });
    g.startPractice();
    window.useGame.getState().confirmPracticeSetup();
  });
  await p.page.waitForFunction(() => !!window.useGame.getState().heroChoices, null, { timeout: 30000 });
  await p.ev(() => { const g = window.useGame.getState(); g.pickHero(g.heroChoices[0]); });
  await p.page.waitForFunction(() => { const g = window.useGame.getState(); return !g.showTitle && !g.heroChoices && g.run.phase === 'recruit'; }, null, { timeout: 60000 });
  await sleep(6000); // the opening banner
}

const rectOf = (p, sel, nth = 0) => p.ev(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, [sel, nth]);
const byText = (p, re, scope = 'body') => p.ev(([r0, sc]) => { const r = new RegExp(r0, 'i'); const b = [...document.querySelectorAll(`${sc} button, ${sc} [role=button]`)].filter((x) => x.getBoundingClientRect().width > 0 && getComputedStyle(x).visibility !== 'hidden').find((x) => r.test(`${x.getAttribute('aria-label') || ''} ${x.textContent.trim()}`)); if (!b) return null; const q = b.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, [re, scope]);
const gold = (p, n) => p.ev((v) => window.useGame.setState((s) => ({ run: { ...s.run, embers: v } })), n);
const run = (p) => p.ev(() => { const r = window.useGame.getState().run; return { board: r.board.length, hand: r.hand.length, spent: r.goldSpentThisTurn, embers: r.embers, expired: !!r.shopClockExpired, phase: r.phase }; });

async function moveTo(p, at, steps = 14) { await p.page.mouse.move(at.x, at.y, { steps }); }
async function click(p, at) { await moveTo(p, at); await sleep(220); await p.page.mouse.down(); await sleep(70); await p.page.mouse.up(); }
async function drag(p, from, to, steps = 22) {
  await moveTo(p, from);
  await sleep(150);
  await p.page.mouse.down();
  await p.page.mouse.move(to.x, to.y, { steps });
  await sleep(160);
  await p.page.mouse.up();
}

const SHOP = '[data-zone="tavern"] .card[data-uid]';
const HAND = '[data-zone="hand"] .card[data-uid]';
const BOARD = '[data-zone="warband"] .card[data-uid]';

/** Buy up to `n` shop minions by dragging them onto the board, as a player does. */
async function buy(p, n, gap = 650) {
  for (let i = 0; i < n; i++) {
    const b = await run(p);
    const c = await rectOf(p, SHOP);
    if (!c) break;
    await drag(p, c, { x: 860 + i * 110, y: 900 });
    await sleep(gap);
    const a = await run(p);
    if (a.board + a.hand === b.board + b.hand) { console.log('BUY-MISS', JSON.stringify(a)); break; }
  }
}

/** Play every minion in hand onto the board. */
async function playHand(p, gap = 600) {
  for (let i = 0; i < 7; i++) {
    const b = await run(p);
    const c = await rectOf(p, HAND);
    if (!c) break;
    await drag(p, c, { x: 700 + i * 170, y: 610 });
    await sleep(gap);
    if ((await run(p)).board === b.board) { console.log('PLAY-MISS', JSON.stringify(await run(p))); break; }
  }
}

/** Spend Gold until the Gold Fuse breaks and the turn timer starts. */
async function breakFuse(p) {
  await gold(p, 20);
  await buy(p, 3);
  for (let i = 0; i < 6 && (await run(p)).spent < 10; i++) {
    const r = await byText(p, '^\\s*refresh');
    if (!r) break;
    await click(p, r);
    await sleep(700);
  }
  if ((await run(p)).spent < 10) throw new Error(`fuse not broken: ${JSON.stringify(await run(p))}`);
}

/** The sample room's name is a dev label ("Sample Versus 1v1"): keep it out of the still. */
const hideSample = (p) => p.ev(() => { for (const e of document.querySelectorAll('.ph-stage *')) if (!e.children.length && /^Sample /.test(e.textContent.trim())) e.style.visibility = 'hidden'; });

/** Where the Legendary pack lies on the Pack Shop's counter, at 1920 x 1080. */
const PACK_ON_COUNTER = { x: 1278, y: 925 };

const SHOPVIEW = { x: 320, y: 24, w: 1296, h: 729 };
const HOME = { x: 128, y: 84, w: 1770, h: 996 };
const WIDE = { x: 240, y: 24, w: 1440, h: 810 };

export const ROUTINES = {
  'gold-fuse': {
    async run(p) {
      await startPractice(p);
      await gold(p, 20);
      await moveTo(p, { x: 1300, y: 640 });
      const start = p.now();
      await sleep(900);
      await buy(p, 3, 800);
      for (let i = 0; i < 6 && (await run(p)).spent < 10; i++) { await click(p, await byText(p, '^\\s*refresh')); await sleep(800); }
      await sleep(3200);
      return { start, end: Math.min(p.now(), start + 8), still: start + 4.4, crop: SHOPVIEW };
    },
  },
  'discover-timer': {
    async run(p) {
      await startPractice(p);
      await breakFuse(p);
      await sleep(2500);
      const start = p.now();
      await sleep(2200); // the clock is seen ticking first
      await p.ev(() => { const pool = [...new Set(window.useGame.getState().run.shop.map((x) => x.cardId))]; const more = ['d2_cinderchef', 'k_chipwick', 'dm_leech', 'dw_orin', 'dm_knocked'].filter((x) => !pool.includes(x)); const ids = [...pool, ...more].slice(0, 3); window.useGame.setState((s) => ({ run: { ...s.run, discover: ids } })); });
      await sleep(5300);
      return { start, end: start + 7.5, still: start + 5, crop: WIDE };
    },
  },
  rearrange: {
    async run(p) {
      await startPractice(p);
      await breakFuse(p);
      await playHand(p);
      await p.page.waitForFunction(() => !!window.useGame.getState().run.shopClockExpired, null, { timeout: 60000, polling: 250 });
      await sleep(1200);
      const start = p.now();
      await sleep(600);
      for (let i = 0; i < 2; i++) {
        const a = await rectOf(p, BOARD, 0);
        const b = await rectOf(p, BOARD, 2);
        if (!a || !b) throw new Error('board not ready');
        await drag(p, a, { x: b.x + b.w * 0.45, y: b.y }, 26);
        await sleep(1300);
      }
      await sleep(500);
      return { start, end: Math.min(p.now(), start + 8), still: start + 1.6, crop: WIDE };
    },
  },
  'save-continue': {
    async run(p) {
      await startPractice(p);
      await breakFuse(p);
      await playHand(p);
      await sleep(1200);
      const start = p.now();
      await sleep(500);
      await p.ev(() => window.useGame.getState().openGameMenu());
      await p.page.waitForSelector('.msb-leave', { timeout: 10000 });
      await sleep(900);
      await click(p, await rectOf(p, '.msb-leave'));
      await sleep(700);
      await click(p, await rectOf(p, '.msb-leave'));
      await p.page.waitForFunction(() => !!window.useGame.getState().savedRun && window.useGame.getState().showTitle, null, { timeout: 20000 });
      await sleep(1800);
      const homeAt = p.now() - 0.4;
      const c = await byText(p, '^\\s*continue');
      if (!c) throw new Error('no Continue button');
      await click(p, c);
      await p.page.waitForFunction(() => !window.useGame.getState().showTitle, null, { timeout: 30000 });
      await sleep(2200);
      return { start, end: Math.min(p.now(), start + 8), still: homeAt };
    },
  },
  runeforge: {
    async run(p) {
      await startPractice(p);
      await gold(p, 20);
      await buy(p, 2);
      await playHand(p);
      await gold(p, 12);
      await moveTo(p, { x: 1500, y: 880 });
      await sleep(600);
      const start = p.now();
      await sleep(300);
      await p.ev(() => window.useGame.getState().dispatch({ type: 'devOpenRuneforge', epic: false }));
      await p.page.waitForSelector('.forge-cards button.runecard', { timeout: 15000 });
      await sleep(3600);
      await p.debugShot('forge');
      const cards = await p.ev(() => [...document.querySelectorAll('.forge-cards button.runecard')].map((b) => ({ label: b.getAttribute('aria-label'), no: b.classList.contains('cantafford') })));
      console.log('RUNES', JSON.stringify(cards));
      const pick = Math.max(0, cards.findIndex((c, i) => !c.no && i >= 1));
      await click(p, await rectOf(p, '.forge-cards button.runecard', pick));
      const clicked = p.now();
      await sleep(500);
      await moveTo(p, { x: 1560, y: 900 });
      await sleep(2600);
      // The whole forge, its own frame and buttons included (3:2), so nothing is cut off. It ends as the rune locks in.
      return { start: start + 1.6, end: clicked + 1.15, still: start + 3.5, crop: { x: 294, y: 112, w: 1332, h: 888 } };
    },
  },
  'ancient-select': {
    async run(p) {
      await startPractice(p);
      await gold(p, 20);
      await buy(p, 3);
      await playHand(p);
      await moveTo(p, { x: 1500, y: 900 });
      await sleep(600);
      const start = p.now();
      await sleep(300);
      await p.ev(() => window.useGame.getState().dispatch({ type: 'ancientSetMeter', points: 16 }));
      await p.page.waitForSelector('.anc-offer .anc-choose.in', { timeout: 20000 });
      await sleep(1600);
      await click(p, await rectOf(p, '.anc-cards .anc-slot button.anc-card', 1));
      const picked = p.now();
      await moveTo(p, { x: 1500, y: 900 });
      await sleep(3200);
      // The whole sequence: the meter fills, the six Ancients slam in and three step forward, the offer, the pick, and
      // the chosen Ancient's power flying to the hero. The still is the six of them side by side.
      return { start: start + 0.8, end: picked + 2.1, still: start + 3.3, share: true, squeeze: 7 };
    },
  },
  'pack-opening': {
    async run(p) {
      await sleep(1500);
      const tab = await p.ev(() => { const t = [...document.querySelectorAll('.ph-navhost .ph-navtab')].find((x) => /shop/i.test(x.textContent)); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      if (!tab) throw new Error('no Shop tab');
      await click(p, tab);
      await p.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /Pack, Open/.test(b.getAttribute('aria-label') || b.textContent || '')), null, { timeout: 30000 });
      await sleep(4500); // the walk through the shop door
      const start = p.now();
      await sleep(900);
      // A pack lying on the counter (the hand is drawn on a canvas, so it is clicked where it lies).
      await click(p, PACK_ON_COUNTER);
      // Each button appears when its step is ready; a beat after it shows, it is pressed.
      const press = async (label) => {
        for (let i = 0; i < 40; i++) {
          const b = await byText(p, `^\\s*${label}`);
          if (b) { await sleep(450); await click(p, b); return; }
          await sleep(150);
        }
        throw new Error(`no ${label} button`);
      };
      await press('quick open');
      await press('reveal all');
      await moveTo(p, { x: 1500, y: 900 });
      // The end screen: its heading, or (after a big pull's hold) a Continue button to press first.
      for (let i = 0; i < 60; i++) {
        if (await p.ev(() => !!document.querySelector('.pkop-sumhead, .pkop-summary'))) break;
        const go = await byText(p, '^\\s*continue');
        if (go) { await click(p, go); await moveTo(p, { x: 1500, y: 900 }); }
        await sleep(400);
      }
      if (!(await p.ev(() => !!document.querySelector('.pkop-sumhead, .pkop-summary')))) throw new Error('no end screen');
      const summary = p.now();
      await sleep(1600);
      console.log('PACK', JSON.stringify({ summaryAt: +(summary - start).toFixed(1), cards: await p.ev(() => [...document.querySelectorAll('.pkop-sumhead *, .pkop-summary *')].filter((e) => !e.children.length && e.textContent.trim()).map((e) => e.textContent.trim()).slice(0, 30)) }));
      return { start: start + 0.3, end: Math.min(summary + 1.3, start + 12), still: summary - 0.9 };
    },
  },
  'mode-versus': {
    query: '?partyroom=1',
    async run(p) {
      await sleep(2500);
      await hideSample(p);
      await sleep(600);
      const png = await p.shot('room');
      console.log('TABS', JSON.stringify(await p.ev(() => [...document.querySelectorAll('.phk-tab')].map((b) => b.textContent.trim()))));
      return { png, width: 640, crop: HOME };
    },
  },
  'mode-duos': {
    query: '?partyroom=1',
    async run(p) {
      await sleep(2500);
      const d = await byText(p, '^\\s*duos\\s*$');
      if (!d) throw new Error('no Duos tab');
      await click(p, d);
      await moveTo(p, { x: 1700, y: 760 });
      await hideSample(p);
      await sleep(1500);
      const png = await p.shot('duos');
      return { png, width: 640, crop: HOME };
    },
  },
  'mode-gauntlet': {
    async run(p) {
      const t = await byText(p, 'gauntlet', '.ph-modes');
      if (t) await click(p, t);
      await moveTo(p, { x: 1700, y: 760 });
      await sleep(2500);
      const png = await p.shot('gauntlet');
      return { png, width: 640, crop: HOME };
    },
  },
  'career-chart': careerChart,
};
