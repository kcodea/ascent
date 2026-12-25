// Runs inside the page: plays a Practice game and tells run.mjs when to measure.
(async () => {
  const q = new URLSearchParams(PROBE_ARGS), ROUNDS = +(q.get('rounds') || (q.get('mode') === 'ab' ? 2 : 12)), MODE = q.get('mode') || 'full';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const info = () => {
    const r = window.G?.getState().run;
    let imgs = 0, mb = 0; const urls = new Set();
    for (const i of document.images) if (i.complete && i.naturalWidth) { imgs++; if (!urls.has(i.currentSrc)) { urls.add(i.currentSrc); mb += i.naturalWidth * i.naturalHeight * 4 / 1048576; } }
    return { w: r?.wave, ph: r?.phase, b: r?.board?.length, d: !!r?.discover, rf: Object.keys(r || {}).filter((k) => /offer|forge|omen|ancient/i.test(k) && r[k]).join('+'), n: document.querySelectorAll('*').length, imgs, u: urls.size, mb: Math.round(mb), an: document.getAnimations().length, cv: [...document.querySelectorAll('canvas')].map((c) => `${c.width}x${c.height}`).join(','), vv: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, scale: +(visualViewport?.scale || 1).toFixed(3) };
  };
  const mark = (name, deep) => (stage = name, fetch(`/__mark?name=${encodeURIComponent(name)}&deep=${+deep || 0}&info=${encodeURIComponent(JSON.stringify(info()))}`).then((r) => r.text()).catch(() => 0));
  addEventListener('error', (e) => fetch('/__log?m=' + encodeURIComponent('ERR ' + String(e.message).slice(0, 200))));
  addEventListener('unhandledrejection', (e) => fetch('/__log?m=' + encodeURIComponent('REJ ' + String(e.reason?.message || e.reason).slice(0, 200))));
  // Frames per second over `ms`, and the longest gap: the scene's cost with one thing switched off at a time.
  const fps = (ms) => new Promise((done) => { const t0 = performance.now(); let n = 0, last = t0, worst = 0; const f = (t) => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; n++; if (now - t0 > ms) done({ fps: +(n * 1000 / (now - t0)).toFixed(1), worst: Math.round(worst) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const OFF = { base: '', noanim: '*,*::before,*::after{animation:none!important;transition:none!important}', nofilter: '*,*::before,*::after{filter:none!important;-webkit-backdrop-filter:none!important}', nomask: '*,*::before,*::after{mask:none!important;-webkit-mask:none!important}', noblend: '*,*::before,*::after{mix-blend-mode:normal!important}', nowc: '*,*::before,*::after{will-change:auto!important}', noshadow: '*,*::before,*::after{box-shadow:none!important;text-shadow:none!important}', nocanvas: 'canvas{display:none!important}' };
  const toggles = async (scene, extra = {}) => { for (const [k, css] of [...Object.entries({ ...OFF, ...extra }), ['base again', '']]) { const el = document.createElement('style'); el.textContent = css; document.head.append(el); await wait(700); const r = await fps(3000); el.remove(); await fetch('/__log?m=' + encodeURIComponent(`FPS ${scene} | ${k} | ${r.fps} | worst ${r.worst}`)); await wait(300); } };
  let beatN = 0, beatT = performance.now(), stage = 'boot'; (function b() { beatN++; const n = performance.now(); if (n - beatT > 10000) { fetch('/__log?m=' + encodeURIComponent(`BEAT ${stage} ${(beatN * 1000 / (n - beatT)).toFixed(1)} fps an${document.getAnimations().length}`)); beatN = 0; beatT = n; } requestAnimationFrame(b); })();
  try {
    for (let i = 0; i < 240 && !(window.__bench && document.querySelector('.phsn-tab,.ph-start')); i++) { await wait(500); [...document.querySelectorAll('button')].find((b) => /i agree|^skip$/i.test(b.textContent.trim()))?.click(); }
    for (let i = 0; i < 20; i++) { const b = [...document.querySelectorAll('button')].find((x) => /^skip$/i.test(x.textContent.trim())); if (!b) break; b.click(); await wait(500); }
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
    if (MODE === 'ab') {
      const f0 = await fps(4000); await fetch('/__log?m=' + encodeURIComponent('FPS shop ' + JSON.stringify(f0)));
      G.setState((s) => ({ run: { ...s.run, embers: 30, runeforgeOffer: ['rune_first_round', 'rune_gem_crypt', 'rune_brood'] } })); await wait(6000);
      await mark('forge', 1);
      const f1 = await fps(4000); await fetch('/__log?m=' + encodeURIComponent('FPS forge ' + JSON.stringify(f1)));
      G.setState((s) => ({ run: { ...s.run, runeforgeOffer: null } })); await wait(3000); await mark('forge closed', 0);
    }
    if (MODE === 'stacks' || MODE === 'short') { await fetch('/__done'); return; }
    if (MODE === 'forge') {
      await toggles('shop');
      G.setState((s) => ({ run: { ...s.run, embers: 30, runeforgeOffer: ['rune_first_round', 'rune_gem_crypt', 'rune_brood'] } })); await wait(5000);
      await mark('forge', 2);
      await toggles('forge', { nomotes: '.rf-motes{display:none!important}', stillmotes: '.rf-mote{animation:none!important;will-change:auto!important}', nocards: '.forge-cards{display:none!important}', nobg: '.forge-ov,.forge-panel::before{background:none!important}', noforge: '.forge-ov{display:none!important}' });
      await mark('forge end', 2); await fetch('/__done'); return;
    }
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
      await wait(0); await wait(2500); await mark(`r${R} shop +2.5s`, 0); await wait(3000); await mark(`r${R} shop +6s`, R % 3 === 0);
    }
    await mark('done', 1); await fetch('/__done');
  } catch (e) { await fetch('/__log?m=' + encodeURIComponent('FAIL ' + (e.stack || e))); await mark('failed', 1); await fetch('/__done'); }
})();
