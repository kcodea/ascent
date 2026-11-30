"""Write the owner's audition page for the Quest FX sounds: one row per cue, every candidate a big button, the current
pick highlighted, and one button per effect that plays the picked cues on the animation's own timing.
  python scripts/quest-fx/audition.py
Writes <main checkout>/.local/quest-fx/sounds/audition.html beside the candidate files (relative paths, no server)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path('C:/Users/kevin/the ascent/.local/quest-fx/sounds')
report = json.loads((ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxReport.json').read_text(encoding='utf8'))
# Landmarks (ms at 1x) from questFxConfig.ts: QUEST_SFX_AT.
EFFECTS = [
    ('Quest complete', [('quest-shimmer', 0), ('quest-arrive', 240), ('quest-burst', 660)], 1000),
    ('Evolve', [('evolve-charge', 0), ('evolve-whoosh', 410), ('evolve-reveal', 882), ('evolve-land', 1304)], 1471),
]
WHAT = {
    'quest-shimmer': 'Quest complete, 1 of 3: sparks drawn in, before the mark lands (0.24 s)',
    'quest-arrive': 'Quest complete, 2 of 3: the exclamation point lands',
    'quest-burst': 'Quest complete, 3 of 3: it shatters',
    'evolve-charge': 'Evolve, 1 of 4: the card shakes and charges (0.4 s)',
    'evolve-whoosh': 'Evolve, 2 of 4: it lifts and turns',
    'evolve-reveal': 'Evolve, 3 of 4: the new card is revealed',
    'evolve-land': 'Evolve, 4 of 4: it lands',
}
cues = {c: {'pick': d['pick'], 'takes': sorted(d['takes'].keys())} for c, d in report['cues'].items()}
html = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quest sounds</title>
<style>
body{margin:0;background:#101624;color:#eef2ff;font:16px/1.4 system-ui,sans-serif}
main{max-width:1000px;margin:0 auto;padding:24px 16px}
h1{font-size:24px;margin:0 0 4px}p.lead{color:#aab4d4;margin:0 0 20px}
.fx{background:#1a2338;border-radius:12px;padding:14px 16px;margin:0 0 18px}
.fx h2{margin:0 0 10px;font-size:19px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.row{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #26314d;flex-wrap:wrap}
.row .what{flex:1 1 260px;color:#cfd7f2}
button{font:700 18px system-ui;border:2px solid #3a4870;background:#24304d;color:#fff;border-radius:10px;min-width:56px;height:48px;padding:0 14px}
button.on{background:#d9a82a;border-color:#ffd66b;color:#1a1200}
button.play{background:#2e7d4f;border-color:#55c287;min-width:220px}
#picks{background:#0b0f19;border-radius:10px;padding:12px;font:15px ui-monospace,monospace;white-space:pre-wrap}
</style></head><body><main>
<h1>Quest sounds: pick one per row</h1>
<p class="lead">Click a letter to hear it; the last one you click in a row is that row's pick (gold). Then press the green button to hear the whole effect with your picks on the animation's timing. Gold on load = my pick by measurement; yours wins. F is two takes layered.</p>
<div id="app"></div>
<h2>Your picks</h2><div id="picks"></div>
</main><script>
const CUES = __CUES__, EFFECTS = __EFFECTS__, WHAT = __WHAT__;
// HTMLAudioElement, not fetch + Web Audio: this page is opened straight from disk (file://), where fetch is refused.
const els = {};
function el(c, v) { const k = c + '-' + v; if (!els[k]) { const a = new Audio(k + '.mp3'); a.preload = 'auto'; els[k] = a; } return els[k]; }
function play(c, v) { const a = el(c, v); try { a.pause(); a.currentTime = 0; } catch (e) {} a.play().catch(() => {}); }
const pick = Object.fromEntries(Object.entries(CUES).map(([c, d]) => [c, d.pick]));
function draw() {
  const app = document.getElementById('app'); app.textContent = '';
  for (const [name, seq, len] of EFFECTS) {
    const box = document.createElement('section'); box.className = 'fx';
    const h = document.createElement('h2'); h.textContent = name;
    const all = document.createElement('button'); all.className = 'play'; all.textContent = '\u25B6 Play ' + name + ' with picks';
    all.onclick = () => { const t0 = performance.now() + 60; for (const [c, ms] of seq) { const a = el(c, pick[c]); setTimeout(() => play(c, pick[c]), Math.max(0, t0 + ms - performance.now())); } };
    h.appendChild(all); box.appendChild(h);
    for (const [c] of seq) {
      const row = document.createElement('div'); row.className = 'row';
      const w = document.createElement('div'); w.className = 'what'; w.textContent = WHAT[c]; row.appendChild(w);
      for (const v of CUES[c].takes) {
        const b = document.createElement('button'); b.textContent = v.toUpperCase(); if (pick[c] === v) b.className = 'on';
        b.onclick = () => { pick[c] = v; play(c, v); draw(); };
        row.appendChild(b);
      }
      box.appendChild(row);
    }
    app.appendChild(box);
  }
  document.getElementById('picks').textContent = Object.entries(pick).map(([c, v]) => c + ': ' + v.toUpperCase()).join('\\n');
}
draw();
for (const [c, d] of Object.entries(CUES)) for (const v of d.takes) el(c, v).load();
</script></body></html>
"""
html = html.replace('__CUES__', json.dumps(cues)).replace('__EFFECTS__', json.dumps(EFFECTS)).replace('__WHAT__', json.dumps(WHAT))
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'audition.html').write_text(html, encoding='utf8')
print(OUT / 'audition.html', {c: d['pick'] for c, d in cues.items()})
