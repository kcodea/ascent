"""Round 7 sound candidates for the five cues the owner rejected twice (quest-burst and the four evolve cues), built
FROM SOUNDS THE GAME ALREADY SHIPS (known-good production style) instead of new generations:
  existing   one shipped / owner-master clip, trimmed to the cue's window and levelled
  composite  two or three such clips layered and timed
  generated  (generated.mjs) at most two ElevenLabs takes per cue, prompted after the best existing match
plus EVOLVE AS ONE CLIP: the whole evolve as a single composite timed to its landmarks, so four clips cannot step on
each other.
  python scripts/quest-fx/existing.py
Never touches the owner's masters (C:/Game Assets/Ascent Art/SFX): every source read here is the copy the game already
ships under packages/ui/src/audio (the masters it names are byte-for-byte what shipped). Writes the candidates to
packages/ui/src/questFx/sfxCandidates/ and the round 7 section of sfxReport.json; audition.py builds the page."""
import json, shutil, subprocess
from pathlib import Path
from measure import FF, SR, measure
from process import level

ROOT = Path(__file__).resolve().parents[2]
A = ROOT / 'packages' / 'ui' / 'src' / 'audio'
CAND = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxCandidates'
REPORT = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxReport.json'

# Where each source lives, what the owner's master is, and where the game already uses it (grep of packages/ui/src).
SRC = {
    'rebornshatter': ('rebornshatter.mp3', None, 'Blades, Frost and Quake hero attacks'),
    'glass-shatter': ('fx/glass-shatter.mp3', None, 'Glass hero attack, pack opening'),
    'achievement': ('achievement.mp3', None, 'achievement unlocked'),
    'glass-pop': ('fx/glass-pop.mp3', None, 'Glass hero attack'),
    'prismaticpick': ('prismaticpick.mp3', 'Equipment/prismaticpick.mp3', 'Arcana, Bullet Time and Frost hero attacks, Prismatic Pick'),
    'equipmentsheen': ('equipmentsheen.mp3', 'Equipment/equipmentsheen.mp3', 'Arcana and Blades hero attacks, Ancients'),
    'oona-powerup': ('fx/oona-powerup.mp3', None, 'Arcana hero attack charge, Oona'),
    'combo-charge': ('fx/combo-charge.mp3', None, 'Combo hero attack'),
    'windup': ('windup.mp3', None, 'Backstab and Baseball hero attacks'),
    'woosh1': ('ceremony/woosh1.mp3', 'ceremony sfx/woosh1.mp3', 'hero select ceremony'),
    'woosh2': ('ceremony/woosh2.mp3', 'ceremony sfx/woosh2.mp3', 'hero select ceremony'),
    'pack-card-flip': ('fx/pack-card-flip.mp3', None, 'pack opening'),
    'metal-woosh': ('fx/metal-woosh.mp3', None, 'Frost hero attack launch'),
    'ceremonyreveal': ('ceremony/ceremonyrevealsound.mp3', 'ceremony sfx/ceremonyrevealsound.mp3', 'hero select ceremony reveal (same audio as runeselect: Rank screen, rune select)'),
    'tavernupgrade': ('tavernupgrade.mp3', None, 'Tavern tier up'),
    'reveal-shimmer': ('fx/reveal-shimmer.mp3', None, 'lobby reveal, pack opening'),
    'cardlanding': ('cardlanding.mp3', 'CardLanding.mp3', 'Duos, Boomerang and Cards hero attacks, card landing'),
    'smack2': ('smack2.mp3', None, 'Arcana hero attack thump, Banana, attack formation'),
    'duos-land': ('fx/duos-land.mp3', None, 'Duos tag-in landing'),
}

# A layer: (source, start in the source ms, length ms, delay in the cue ms, gain dB).
# kind: existing | composite. fit: the cue's window (ms); m: its level target (process.py's family measure).
CUES = {
    'quest-burst': {'fit': 600, 'm': -14, 'takes': [
        ('a', 'existing', 'Reborn shatter', [('rebornshatter', 30, 600, 0, 0)]),
        ('b', 'existing', 'Glass shatter', [('glass-shatter', 0, 600, 0, 0)]),
        ('c', 'existing', 'Achievement chime', [('achievement', 0, 600, 0, 0)]),
        ('d', 'composite', 'Glass pop + Prismatic Pick sparkle', [('glass-pop', 0, 320, 0, 0), ('prismaticpick', 160, 560, 0, -3)]),
        ('e', 'composite', 'Reborn shatter + equipment sheen tail', [('rebornshatter', 30, 520, 0, 0), ('equipmentsheen', 40, 600, 40, -6)]),
    ]},
    'evolve-charge': {'fit': 480, 'm': -17, 'takes': [
        ('a', 'existing', 'Arcana charge (Oona power-up)', [('oona-powerup', 30, 480, 0, 0)]),
        ('b', 'existing', 'Combo charge', [('combo-charge', 0, 480, 0, 0)]),
        ('c', 'existing', 'Wind-up', [('windup', 0, 540, 0, 0)]),
        ('d', 'composite', 'Wind-up + equipment sheen', [('windup', 0, 540, 0, 0), ('equipmentsheen', 0, 340, 200, -8)]),
        ('e', 'composite', 'Arcana charge + wind-up', [('oona-powerup', 30, 480, 0, 0), ('windup', 60, 480, 0, -6)]),
    ]},
    'evolve-whoosh': {'fit': 450, 'm': -18, 'takes': [
        ('a', 'existing', 'Ceremony woosh 2', [('woosh2', 0, 450, 0, 0)]),
        ('b', 'existing', 'Ceremony woosh 1', [('woosh1', 220, 450, 0, 0)]),
        ('c', 'existing', 'Pack card flip', [('pack-card-flip', 40, 300, 0, 0)]),
        ('d', 'composite', 'Ceremony woosh 2 + card flip', [('woosh2', 0, 450, 0, 0), ('pack-card-flip', 40, 300, 140, -4)]),
        ('e', 'existing', 'Frost launch woosh (metal)', [('metal-woosh', 60, 450, 0, 0)]),
    ]},
    'evolve-reveal': {'fit': 700, 'm': -12, 'takes': [
        ('a', 'existing', 'Hero select ceremony reveal', [('ceremonyreveal', 240, 700, 0, 0)]),
        ('b', 'existing', 'Tavern tier up', [('tavernupgrade', 200, 700, 0, 0)]),
        ('c', 'existing', 'Achievement chime', [('achievement', 0, 700, 0, 0)]),
        ('d', 'composite', 'Ceremony reveal + reveal shimmer tail', [('ceremonyreveal', 240, 700, 0, 0), ('reveal-shimmer', 620, 700, 40, 14)]),
        ('e', 'composite', 'Tavern tier up + Prismatic Pick sparkle', [('tavernupgrade', 200, 700, 0, 0), ('prismaticpick', 160, 600, 20, -4)]),
    ]},
    'evolve-land': {'fit': 420, 'm': -13, 'takes': [
        ('a', 'existing', 'Card landing', [('cardlanding', 80, 420, 0, 0)]),
        ('b', 'existing', 'Arcana thump (smack 2)', [('smack2', 80, 420, 0, 0)]),
        ('c', 'existing', 'Duos landing', [('duos-land', 0, 300, 0, 0)]),
        ('d', 'composite', 'Card landing + soft low thump', [('cardlanding', 80, 420, 0, 0), ('smack2', 80, 380, 0, -9)]),
        ('e', 'composite', 'Card landing + Duos landing', [('cardlanding', 80, 420, 0, 0), ('duos-land', 0, 300, 0, -3)]),
    ]},
}
# EVOLVE AS ONE CLIP: one file played at the evolve's start, covering all four landmarks (questFxConfig EVOLVE_AT:
# lift 480 -> whoosh at 410, reveal 882, land 1304). Built from the round 7 candidates above (already levelled).
FULL = [
    ('s1', 'Arcana charge, woosh 2, ceremony reveal, card landing', [('evolve-charge-a', 0), ('evolve-whoosh-a', 410), ('evolve-reveal-a', 882), ('evolve-land-a', 1304)]),
    ('s2', 'Wind-up, card flip, tier up, card landing + thump', [('evolve-charge-c', 0), ('evolve-whoosh-c', 410), ('evolve-reveal-b', 882), ('evolve-land-d', 1304)]),
    ('s3', 'Sparse: Arcana charge, ceremony reveal, card landing (no woosh)', [('evolve-charge-a', 0), ('evolve-reveal-a', 882), ('evolve-land-a', 1304)]),
]


def run(args):
    subprocess.run([FF, '-v', 'error', '-y'] + args, check=True)


def build(layers, fit, out: Path, target):
    ins, chains = [], []
    for i, (src, start, length, delay, gain) in enumerate(layers):
        ins += ['-i', str(A / SRC[src][0])]
        chains.append(f'[{i}:a]aformat=channel_layouts=mono,aresample={SR},atrim=start={start / 1000:.3f}:duration={length / 1000:.3f},asetpts=PTS-STARTPTS,'
                      f'afade=t=out:st={max(0, length - 60) / 1000:.3f}:d=0.06,volume={gain}dB,adelay={delay}|{delay}[l{i}]')
    mix = ''.join(f'[l{i}]' for i in range(len(layers)))
    total = max(d + l for (_, _, l, d, _) in layers)
    fc = ';'.join(chains) + f';{mix}amix=inputs={len(layers)}:normalize=0:duration=longest,atrim=0:{total / 1000:.3f},afade=t=in:st=0:d=0.004[o]'
    tmp = out.with_suffix('.mix.wav')
    run(ins + ['-filter_complex', fc, '-map', '[o]', '-ac', '1', '-ar', str(SR), str(tmp)])
    level(tmp, out, target)
    tmp.unlink()


def build_full(parts, out: Path):
    ins, chains = [], []
    for i, (name, at) in enumerate(parts):
        ins += ['-i', str(CAND / f'{name}.mp3')]
        chains.append(f'[{i}:a]aformat=channel_layouts=mono,aresample={SR},adelay={at}|{at}[l{i}]')
    mix = ''.join(f'[l{i}]' for i in range(len(parts)))
    run(ins + ['-filter_complex', ';'.join(chains) + f';{mix}amix=inputs={len(parts)}:normalize=0:duration=longest[o]', '-map', '[o]', '-ac', '1', '-ar', str(SR), '-b:a', '160k', str(out)])


def main():
    report = json.loads(REPORT.read_text(encoding='utf8'))
    r7 = {}
    for cue, spec in CUES.items():
        for f in CAND.glob(f'{cue}-?.mp3'):
            f.unlink()
        takes = {}
        for v, kind, label, layers in spec['takes']:
            out = CAND / f'{cue}-{v}.mp3'
            build(layers, spec['fit'], out, spec['m'])
            srcs = [{'clip': 'audio/' + SRC[s][0], 'master': SRC[s][1], 'usedBy': SRC[s][2]} for (s, *_rest) in layers]
            takes[v] = {'kind': kind, 'label': label, 'sources': srcs, **{k: measure(out)[k] for k in ('ms', 'lvl', 'centroidHz', 'attackMs')}}
        r7[cue] = {'pick': 'a', 'takes': takes}
        print(cue, {v: (t['kind'], t['label'], t['ms'], t['lvl']) for v, t in takes.items()})
    full = {}
    for v, label, parts in FULL:
        out = CAND / f'evolve-full-{v}.mp3'
        build_full(parts, out)
        full[v] = {'kind': 'composite', 'label': label, 'parts': parts, **{k: measure(out)[k] for k in ('ms', 'lvl')}}
    report['round7'] = {'note': 'quest-shimmer (E) and quest-arrive (B) locked; the other five rebuilt from shipped sounds. Defaults are candidate A, not a quality claim: the owner picks.', 'cues': r7, 'evolveFull': full}
    for cue in r7:
        report['cues'][cue]['pick'] = 'a'
        shutil.copyfile(CAND / f'{cue}-a.mp3', ROOT / 'packages' / 'ui' / 'src' / 'audio' / 'fx' / f'{cue}.mp3')
    REPORT.write_text(json.dumps(report, indent=1) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
