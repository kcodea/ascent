"""Trim, tone and level the round 7 generated takes (generated.mjs) into the candidates as F and G, the same way
process.py shapes every take, and record them in sfxReport.json's round 7 section.
  python scripts/quest-fx/generated.py"""
import json
from pathlib import Path
from measure import measure
from process import shape

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / '.local' / 'quest-fx' / 'sfx-raw7'
CAND = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxCandidates'
REPORT = ROOT / 'packages' / 'ui' / 'src' / 'questFx' / 'sfxReport.json'
LIKE = {'quest-burst': 'Reborn shatter', 'evolve-charge': 'the Arcana charge', 'evolve-whoosh': 'the ceremony woosh 2',
        'evolve-reveal': 'the hero select ceremony reveal', 'evolve-land': 'the card landing'}

report = json.loads(REPORT.read_text(encoding='utf8'))
for cue, like in LIKE.items():
    for v in 'fg':
        raw = RAW / f'{cue}-{v}.mp3'
        if not raw.exists():
            continue
        m = shape(raw, CAND / f'{cue}-{v}.mp3', cue)
        report['round7']['cues'][cue]['takes'][v] = {'kind': 'generated', 'label': f'Generated, prompted after {like}', 'sources': [{'clip': f'ElevenLabs (scripts/quest-fx/generated.mjs, take {v})', 'master': None, 'usedBy': None}],
                                                     **{k: m[k] for k in ('ms', 'lvl', 'centroidHz', 'attackMs')}}
        print(cue, v, m['ms'], m['lvl'], m['centroidHz'])
REPORT.write_text(json.dumps(report, indent=1) + '\n', encoding='utf8')
