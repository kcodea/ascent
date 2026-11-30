"""Round 6 sound processing for the Quest FX cues: trim, shape, tone and level every raw take so it sits in the game's
own family, add a layered take where two takes complement each other, measure, and pick a default per cue.
  python scripts/quest-fx/process.py
Reads .local/quest-fx/sfx-raw6/<cue>-<a..e>.mp3. Writes:
  packages/ui/src/questFx/sfxCandidates/<cue>-<v>.mp3   every candidate (the Quest FX lab auditions these)
  packages/ui/src/audio/fx/<cue>.mp3                     the default (what the game loads); the owner's pick replaces it
  packages/ui/src/questFx/sfxReport.json                 the family measured, every candidate measured, and the pick
  <main checkout>/.local/quest-fx/sounds/                every candidate + audition.html (built by audition.py)

THE FAMILY (measure.py over the sounds of the owner-approved effects: Arcana and Frost's clips, the pack opening, the
reveal, achievement, triple reward, discover, card landing): short (most sound for 0.4 to 1.3 s), close and dry, a
momentary loudness peak (M max) of about -17 to -10 LUFS, and brightness held to a 2 to 6 kHz centroid even on the
sparkly ones, with real low body under every impact. Round 5's takes were levelled by PEAK only and several sat at a
9 to 11 kHz centroid (all hiss), which is most of why they read cheap. So each take here is levelled by its momentary
loudness to its cue's target, and a take brighter than the family gets a high shelf down before it is levelled."""
import json, shutil, subprocess
from pathlib import Path
import numpy as np
from measure import FF, measure, pcm, SR

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / '.local' / 'quest-fx' / 'sfx-raw6'
CAND = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxCandidates'
FX = ROOT / 'packages' / 'ui' / 'src' / 'audio' / 'fx'
OUTSIDE = Path('C:/Users/kevin/the ascent/.local/quest-fx/sounds')

# kind: hit (instant attack, decays) | rise (swells INTO its landmark and stops there) | swell (rises and falls)
# fit: the visual window (ms) it plays over; m: target momentary loudness max (LUFS); cen: the brightness band (Hz);
# body: the least share of energy below 250 Hz an impact of this cue should carry.
WANT = {
    'quest-shimmer': {'kind': 'rise', 'fit': 240, 'm': -19, 'cen': (2500, 6000), 'body': 0.0},
    'quest-arrive': {'kind': 'hit', 'fit': 600, 'm': -13, 'cen': (700, 3500), 'body': 0.25},
    'quest-burst': {'kind': 'hit', 'fit': 650, 'm': -14, 'cen': (1800, 5500), 'body': 0.05},
    'evolve-charge': {'kind': 'rise', 'fit': 400, 'm': -17, 'cen': (900, 5000), 'body': 0.0},
    'evolve-whoosh': {'kind': 'swell', 'fit': 380, 'm': -19, 'cen': (500, 3500), 'body': 0.0},
    'evolve-reveal': {'kind': 'hit', 'fit': 900, 'm': -12, 'cen': (500, 3500), 'body': 0.35},
    'evolve-land': {'kind': 'hit', 'fit': 380, 'm': -13, 'cen': (80, 900), 'body': 0.55},
}
# Layered takes: a body take under a bright take (the house effects stack a low hit under a bright one).
LAYERS = {
    'quest-arrive': ('a', 'b', 0.0),       # the gold medallion thunk + the clear bell strike
    'quest-burst': ('b', 'c', 0.0),        # the golden pop with body + the metal plate breaking into shards
    'evolve-reveal': ('c', 'd', 0.0),      # the empowered impact + the struck chime cluster
    'evolve-land': ('a', 'e', 0.0),        # the wooden thump + the paper slap
}


def run(args):
    subprocess.run([FF, '-v', 'error', '-y'] + args, check=True)


def shape(raw: Path, out: Path, cue: str) -> dict:
    w = WANT[cue]
    # Peak-normalise first (a few takes came back 20 to 40 dB quiet), then cut the lead-in silence.
    pk = measure(raw)['peakDb']
    trim = f'volume={-3 - pk:.2f}dB,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.004'
    tmp = out.with_suffix('.tmp.wav')
    run(['-i', str(raw), '-af', trim, '-ac', '1', '-ar', str(SR), str(tmp)])
    m = measure(tmp)
    chain = []
    if m['centroidHz'] > w['cen'][1]:
        chain.append('highshelf=f=5000:g=-9')  # toward the family's brightness, not hiss
        if m['centroidHz'] > 7000:
            chain.append('lowpass=f=10000')
    if m['centroidHz'] < w['cen'][0] and w['kind'] != 'hit':
        chain.append('highpass=f=120')
    fit = w['fit'] / 1000
    if w['kind'] == 'rise':
        # It must END on its landmark at its loudest: keep the window before (and just past) its loudest point.
        end = max(fit, m['peakAtMs'] / 1000 + 0.03)
        start = max(0.0, end - fit)
        chain += [f'atrim={start:.3f}:{end:.3f}', 'asetpts=PTS-STARTPTS', 'afade=t=in:st=0:d=0.06', f'afade=t=out:st={max(0.0, end - start - 0.02):.3f}:d=0.02']
    else:
        keep = min(max(fit, m['soundingMs'] / 1000 + 0.05), fit * 1.6)
        chain += [f'atrim=0:{keep:.3f}', f'afade=t=out:st={max(0.0, keep - 0.08):.3f}:d=0.08']
    pre = out.with_suffix('.pre.wav')
    run(['-i', str(tmp), '-af', ','.join(chain), str(pre)])
    level(pre, out, w['m'])
    tmp.unlink(); pre.unlink()
    return measure(out)


def level(src: Path, out: Path, target_m: float):
    mm = measure(src)['lvl']
    gain = max(-30.0, min(30.0, target_m - mm))
    run(['-i', str(src), '-af', f'volume={gain:.2f}dB,alimiter=limit=0.89:attack=1:release=40:level=disabled', '-ar', str(SR), '-b:a', '160k', str(out)])


def layer(cue: str, a: Path, b: Path, out: Path):
    mix = out.with_suffix('.mix.wav')
    run(['-i', str(a), '-i', str(b), '-filter_complex', '[0:a]volume=0.9[x];[1:a]volume=0.8[y];[x][y]amix=inputs=2:normalize=0:duration=longest', '-ac', '1', '-ar', str(SR), str(mix)])
    level(mix, out, WANT[cue]['m'])
    mix.unlink()
    return measure(out)


def score(cue: str, m: dict) -> float:
    w = WANT[cue]
    lo, hi = w['cen']
    s = 0.0
    s += 0 if lo <= m['centroidHz'] <= hi else min(abs(m['centroidHz'] - lo), abs(m['centroidHz'] - hi)) / 25
    s += max(0.0, w['body'] - m['below250']) * 100
    if w['kind'] == 'hit':
        s += m['attackMs'] * 0.25
    elif w['kind'] == 'rise':
        s += (1 - m['peakAtMs'] / max(1, m['ms'])) * 80
    s += abs(min(m['soundingMs'], w['fit'] * 1.6) - w['fit']) * 0.05
    s += abs(m['lvl'] - w['m']) * 3
    return round(s, 1)


def main():
    CAND.mkdir(parents=True, exist_ok=True)
    for f in CAND.glob('*.mp3'):
        f.unlink()
    report = {'family': [], 'cues': {}}
    fam = ['castspell.mp3', 'fx/oona-powerup.mp3', 'prismaticpick.mp3', 'equipmentsheen.mp3', 'divineshieldbreak.mp3', 'fx/blue-impact-hit.mp3', 'rebornshatter.mp3',
           'freezetavern.mp3', 'crit.mp3', 'fx/pack-card-flip.mp3', 'achievement.mp3', 'triplereward.mp3', 'tavernupgrade.mp3', 'cardlanding.mp3', 'discover.mp3', 'smack2.mp3']
    for f in fam:
        report['family'].append(measure(ROOT / 'packages' / 'ui' / 'src' / 'audio' / f))
    for cue in WANT:
        takes = {}
        for raw in sorted(RAW.glob(f'{cue}-?.mp3')):
            v = raw.stem[-1]
            takes[v] = shape(raw, CAND / f'{cue}-{v}.mp3', cue)
        if cue in LAYERS:
            a, b, _ = LAYERS[cue]
            takes['f'] = layer(cue, CAND / f'{cue}-{a}.mp3', CAND / f'{cue}-{b}.mp3', CAND / f'{cue}-f.mp3')
        scored = {v: score(cue, m) for v, m in takes.items()}
        pick = min(scored, key=scored.get)
        shutil.copyfile(CAND / f'{cue}-{pick}.mp3', FX / f'{cue}.mp3')
        report['cues'][cue] = {'want': WANT[cue], 'pick': pick, 'layered': LAYERS.get(cue), 'takes': {v: {**m, 'score': scored[v]} for v, m in takes.items()}}
        print(f"{cue:14} pick {pick} | " + '  '.join(f"{v}: {m['soundingMs']}ms cen {m['centroidHz']} L {m['lvl']} body {m['below250']} s{scored[v]}" for v, m in takes.items()))
    (ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxReport.json').write_text(json.dumps(report, indent=1) + '\n', encoding='utf8')
    OUTSIDE.mkdir(parents=True, exist_ok=True)
    for f in CAND.glob('*.mp3'):
        shutil.copyfile(f, OUTSIDE / f.name)


if __name__ == '__main__':
    main()
