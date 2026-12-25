// Runs inside the page: plays a Practice game and tells run.mjs when to measure.
(async () => {
  const q = new URLSearchParams(PROBE_ARGS), ROUNDS = +(q.get('rounds') || 12);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const info = () => {
    const r = window.G?.getState().run;
    let imgs = 0, mb = 0; const urls = new Set();
    for (const i of document.images) if (i.complete && i.naturalWidth) { imgs++; if (!urls.has(i.currentSrc)) { urls.add(i.currentSrc); mb += i.naturalWidth * i.naturalHeight * 4 / 1048576; } }
    return { w: r?.wave, ph: r?.phase, b: r?.board?.length, d: !!r?.discover, rf: Object.keys(r || {}).filter((k) => /offer|forge|omen|ancient/i.test(k) && r[k]).join('+'), n: document.querySelectorAll('*').length, imgs, u: urls.size, mb: Math.round(mb), an: document.getAnimations().length, cv: [...document.querySelectorAll('canvas')].map((c) => `${c.width}x${c.height}`).join(','), vv: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, scale: +(visualViewport?.scale || 1).toFixed(3) };
  };
  const mark = (name, deep) => fetch(`/__mark?name=${encodeURIComponent(name)}&deep=${deep ? 1 : 0}&info=${encodeURIComponent(JSON.stringify(info()))}`).then((r) => r.text()).catch(() => 0);
  addEventListener('error', (e) => fetch('/__log?m=' + encodeURIComponent('ERR ' + String(e.message).slice(0, 200))));
  addEventListener('unhandledrejection', (e) => fetch('/__log?m=' + encodeURIComponent('REJ ' + String(e.reason?.message || e.reason).slice(0, 200))));
  try {
    for (let i = 0; i < 240 && !(window.__bench && document.querySelector('.phsn-tab,.ph-start')); i++) { await wait(500); [...document.querySelectorAll('button')].find((b) => /i agree/i.test(b.textContent))?.click(); }
    await wait(1500);
    for (const t of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click']) document.body.dispatchEvent(new Event(t, { bubbles: true }));
    const G = (window.G = window.__bench.store), S = () => G.getState();
    await mark('menu', 1);
    S().setPracticeDraft({}); G.setState({ showTitle: false }); S().confirmPracticeSetup(); await wait(4000);
    await mark('heroes', 1);
    S().pickHero(S().heroChoices.includes('warden') ? 'warden' : S().heroChoices[0]); await wait(10000);
    await mark('first shop', 1);
    G.setState((s) => ({ run: { ...s.run, lobby: s.run.lobby ? { ...s.run.lobby, seats: s.run.lobby.seats.map((x) => ({ ...x, invulnerable: true })) } : s.run.lobby } }));
    const sim = await window.__bench.sim();
    for (let R = 1; R <= ROUNDS; R++) {
      await mark(`r${R} offer`, 0);
      for (let n = 0; n < 45; n++) { const run = S().run; if (run.phase !== 'recruit') break; const a = sim.DEFAULT_BOT.act(run); if (!a || a.type === 'faceOmen') break; S().dispatch(a); if (S().run === run) break; await wait(220); }
      await wait(1500); await mark(`r${R} shopped`, 0);
      let ok = false;
      for (let k = 0; k < 14 && !ok; k++) {
        document.querySelector('.etbwrap')?.click();
        for (let j = 0; j < 20 && !ok; j++) { await wait(300); ok = S().run.phase === 'combat'; }
        if (!ok) { const a = sim.DEFAULT_BOT.act(S().run); if (a && a.type !== 'faceOmen') S().dispatch(a); }
      }
      if (!ok) { await mark('STUCK', 1); break; }
      await wait(3000); await mark(`r${R} fight`, 0);
      for (let j = 0; j < 240 && !(document.querySelector('.etbwrap.ready') || S().run.phase !== 'combat'); j++) await wait(400);
      await mark(`r${R} fight end`, 0);
      for (let k = 0; k < 6 && S().run.phase === 'combat'; k++) { (document.querySelector('.etbwrap.ready') || document.querySelector('.etbwrap'))?.click(); for (let j = 0; j < 12 && S().run.phase === 'combat'; j++) await wait(250); }
      mark(`r${R} doors open`, 0); await wait(2500); await mark(`r${R} shop +2.5s`, 0); await wait(3000); await mark(`r${R} shop +6s`, R % 3 === 0);
    }
    await mark('done', 1); await fetch('/__done');
  } catch (e) { await fetch('/__log?m=' + encodeURIComponent('FAIL ' + (e.stack || e))); await mark('failed', 1); await fetch('/__done'); }
})();
