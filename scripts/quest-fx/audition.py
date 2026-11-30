"""Write the owner's audition page for the Quest FX sounds (round 7): the two locked cues shown, not choosable; one row
per rebuilt cue with every candidate labelled by its source (existing game sound / composite / generated); an
"evolve as ONE clip" row; and a "play with picks" button per effect on the animation's own timing.
  python scripts/quest-fx/audition.py
Writes <main checkout>/.local/quest-fx/sounds/audition.html beside copies of the candidates (opens from disk)."""
import json, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAND = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxCandidates'
OUT = Path('C:/Users/kevin/the ascent/.local/quest-fx/sounds')
report = json.loads((ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxReport.json').read_text(encoding='utf8'))
r7 = report['round7']
LOCKED = {'quest-shimmer': report['cues']['quest-shimmer']['pick'], 'quest-arrive': report['cues']['quest-arrive']['pick']}
EFFECTS = [
    ('Quest complete', [('quest-shimmer', 0), ('quest-arrive', 240), ('quest-burst', 660)]),
    ('Evolve', [('evolve-charge', 0), ('evolve-whoosh', 410), ('evolve-reveal', 882), ('evolve-land', 1304)]),
]
WHAT = {
    'quest-shimmer': 'Quest complete 1/3: sparks drawn in (locked)', 'quest-arrive': 'Quest complete 2/3: the exclamation point lands (locked)',
    'quest-burst': 'Quest complete 3/3: it shatters', 'evolve-charge': 'Evolve 1/4: the card shakes and charges',
    'evolve-whoosh': 'Evolve 2/4: it lifts and turns', 'evolve-reveal': 'Evolve 3/4: the new card is revealed', 'evolve-land': 'Evolve 4/4: it lands',
}
KIND = {'existing': 'existing game sound', 'composite': 'composite of game sounds', 'generated': 'generated'}
cues = {}
for c, d in r7['cues'].items():
    cues[c] = {'pick': d['pick'], 'takes': [{'v': v, 'kind': KIND[t['kind']], 'label': t['label'],
               'src': '; '.join((s['clip'] + (f" (owner master: {s['master']})" if s.get('master') else '') + (f", also used by {s['usedBy']}" if s.get('usedBy') else '')) for s in t['sources'])}
               for v, t in sorted(d['takes'].items())]}
full = [{'v': v, 'label': t['label']} for v, t in r7['evolveFull'].items()]

if OUT.exists():
    for f in OUT.glob('*.mp3'):
        f.unlink()
OUT.mkdir(parents=True, exist_ok=True)
for c, v in LOCKED.items():
    shutil.copyfile(CAND / f'{c}-{v}.mp3', OUT / f'{c}-{v}.mp3')
for c, d in cues.items():
    for t in d['takes']:
        shutil.copyfile(CAND / f"{c}-{t['v']}.mp3", OUT / f"{c}-{t['v']}.mp3")
for t in full:
    shutil.copyfile(CAND / f"evolve-full-{t['v']}.mp3", OUT / f"evolve-full-{t['v']}.mp3")

html = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quest sounds</title>
<style>
body{margin:0;background:#101624;color:#eef2ff;font:16px/1.4 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px}
h1{font-size:24px;margin:0 0 4px}p.lead{color:#aab4d4;margin:0 0 20px}
.fx{background:#1a2338;border-radius:12px;padding:14px 16px;margin:0 0 18px}
.fx h2{margin:0 0 10px;font-size:19px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.row{padding:10px 0;border-top:1px solid #26314d}
.row .what{color:#cfd7f2;margin:0 0 8px;font-weight:600}
.opts{display:flex;gap:8px;flex-wrap:wrap}
button{font:600 14px system-ui;border:2px solid #3a4870;background:#24304d;color:#fff;border-radius:10px;min-height:52px;padding:6px 12px;text-align:left;max-width:250px}
button small{display:block;font-weight:400;color:#aab4d4;font-size:12px}
button.on{background:#d9a82a;border-color:#ffd66b;color:#1a1200}button.on small{color:#3a2a00}
button.play{background:#2e7d4f;border-color:#55c287;font-size:17px}
.fixed{color:#aab4d4}
#picks{background:#0b0f19;border-radius:10px;padding:12px;font:15px ui-monospace,monospace;white-space:pre-wrap}
</style></head><body><main>
<h1>Quest sounds, round 7: pick one per row</h1>
<p class="lead">Shimmer and arrive are locked (you said they are fine). The other five were rebuilt from sounds the game already ships: each button says where it came from. Click to hear; the last one you click in a row is its pick (gold). Then press the green button to hear the whole effect on the animation's timing. For the evolve you can also pick ONE clip for the whole thing instead of four.</p>
<div id="app"></div>
<h2>Your picks</h2><div id="picks"></div>
</main><script>
const CUES = __CUES__, LOCKED = __LOCKED__, FULL = __FULL__, EFFECTS = __EFFECTS__, WHAT = __WHAT__;
const els = {};
function el(k) { if (!els[k]) { const a = new Audio(k + '.mp3'); a.preload = 'auto'; els[k] = a; } return els[k]; }
function play(k) { const a = el(k); try { a.pause(); a.currentTime = 0; } catch (e) {} a.play().catch(() => {}); }
const pick = Object.fromEntries(Object.entries(CUES).map(([c, d]) => [c, d.pick]));
let full = null;
const key = (c) => c + '-' + (LOCKED[c] ?? pick[c]);
function btn(label, sub, on, click) { const b = document.createElement('button'); b.textContent = label; const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); if (on) b.className = 'on'; b.onclick = click; return b; }
function draw() {
  const app = document.getElementById('app'); app.textContent = '';
  for (const [name, seq] of EFFECTS) {
    const box = document.createElement('section'); box.className = 'fx';
    const h = document.createElement('h2'); h.textContent = name;
    const all = document.createElement('button'); all.className = 'play'; all.textContent = '\\u25B6 Play ' + name + ' with picks';
    const evolve = name === 'Evolve';
    all.onclick = () => {
      const t0 = performance.now() + 60;
      const plan = evolve && full ? [['evolve-full-' + full, 0]] : seq.map(([c, ms]) => [key(c), ms]);
      for (const [k] of plan) el(k);
      for (const [k, ms] of plan) setTimeout(() => play(k), Math.max(0, t0 + ms - performance.now()));
    };
    h.appendChild(all); box.appendChild(h);
    for (const [c] of seq) {
      const row = document.createElement('div'); row.className = 'row';
      const w = document.createElement('div'); w.className = 'what'; w.textContent = WHAT[c]; row.appendChild(w);
      const opts = document.createElement('div'); opts.className = 'opts';
      if (LOCKED[c]) { const f = document.createElement('div'); f.className = 'fixed'; f.textContent = 'Locked: take ' + LOCKED[c].toUpperCase() + ' '; opts.appendChild(f); opts.appendChild(btn('Hear it', 'locked', false, () => play(key(c)))); }
      else for (const t of CUES[c].takes) opts.appendChild(btn(t.v.toUpperCase() + ': ' + t.label, t.kind + ' \\u2014 ' + t.src, !(evolve && full) && pick[c] === t.v, () => { pick[c] = t.v; if (evolve) full = null; play(c + '-' + t.v); draw(); }));
      row.appendChild(opts); box.appendChild(row);
    }
    if (evolve) {
      const row = document.createElement('div'); row.className = 'row';
      const w = document.createElement('div'); w.className = 'what'; w.textContent = 'OR the whole evolve as ONE clip (replaces the four rows above)'; row.appendChild(w);
      const opts = document.createElement('div'); opts.className = 'opts';
      opts.appendChild(btn('Off', 'use the four rows', !full, () => { full = null; draw(); }));
      for (const t of FULL) opts.appendChild(btn(t.v.toUpperCase(), 'composite of game sounds \\u2014 ' + t.label, full === t.v, () => { full = t.v; play('evolve-full-' + t.v); draw(); }));
      row.appendChild(opts); box.appendChild(row);
    }
    app.appendChild(box);
  }
  const lines = Object.entries(LOCKED).map(([c, v]) => c + ': ' + v.toUpperCase() + ' (locked)');
  for (const c of Object.keys(CUES)) lines.push(c + ': ' + (c.startsWith('evolve') && full ? '(one clip)' : pick[c].toUpperCase()));
  lines.push('evolve as one clip: ' + (full ? full.toUpperCase() : 'off'));
  document.getElementById('picks').textContent = lines.join('\\n');
}
draw();
</script></body></html>
"""
for k, v in {'__CUES__': cues, '__LOCKED__': LOCKED, '__FULL__': full, '__EFFECTS__': EFFECTS, '__WHAT__': WHAT}.items():
    html = html.replace(k, json.dumps(v))
(OUT / 'audition.html').write_text(html, encoding='utf8')
print(OUT / 'audition.html')
