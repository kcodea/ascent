"""Measure game sound clips the way the Quest FX cues are judged: length, sounding length, loudness (integrated LUFS
and short-term max), true-ish peak, attack (ms to 70% of the loudest 5 ms window), where it peaks, and brightness
(spectral centroid and the share of energy above 4 kHz).
  python scripts/quest-fx/measure.py file1.mp3 file2.wav ...       prints one JSON line per file
Imported by process.py. Needs numpy and the repo's ffmpeg-static."""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FF = str(ROOT / 'node_modules' / 'ffmpeg-static' / 'ffmpeg.exe')
SR = 44100


def pcm(path, af=None):
    cmd = [FF, '-v', 'error', '-i', str(path)] + (['-af', af] if af else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32)


def lufs(path):
    r = subprocess.run([FF, '-v', 'info', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    txt = r.stderr
    i = re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', txt)
    m = [float(x) for x in re.findall(r'\bS:\s*(-?[\d.]+)', txt) if x != '-inf']
    mm = [float(x) for x in re.findall(r'\bM:\s*(-?[\d.]+)', txt) if x != '-inf']
    tp = re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', txt)
    def f(v):
        try:
            return float(v)
        except ValueError:
            return -120.0
    return {'lufsI': f(i[-1]) if i else -120.0, 'lufsMmax': max(mm) if mm else -120.0, 'truePeak': f(tp[-1]) if tp else -120.0}


def measure(path):
    x = pcm(path)
    if x.size == 0:
        return {'file': str(path), 'empty': True}
    w = int(SR * 0.005)
    n = x.size // w
    env = np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(axis=1)) if n else np.array([0.0])
    emax = float(env.max()) if env.size else 0.0
    onset = int(np.argmax(env >= emax * 0.7)) * 5 if emax > 0 else 0
    peak_at = int(np.argmax(env)) * 5
    above = np.nonzero(env >= emax * 0.03)[0]
    sounding = int((above[-1] + 1) * 5 - above[0] * 5) if above.size else 0
    spec = np.abs(np.fft.rfft(x * np.hanning(x.size))) ** 2
    freqs = np.fft.rfftfreq(x.size, 1 / SR)
    tot = spec.sum() or 1.0
    centroid = float((spec * freqs).sum() / tot)
    high = float(spec[freqs >= 4000].sum() / tot)
    low = float(spec[freqs < 250].sum() / tot)
    # SHORT-TERM LEVEL for clips too short for EBU momentary loudness (400 ms): the loudest 100 ms RMS, A-ish weighted
    # (a 150 Hz high-pass and a gentle 2-4 kHz lift, so a sub-heavy thump does not read as loud as it measures).
    k = np.fft.rfft(x)
    fr = np.fft.rfftfreq(x.size, 1 / SR)
    wgt = (fr / np.sqrt(fr ** 2 + 150 ** 2)) * (1 + 0.4 * np.exp(-((fr - 3000) / 2000) ** 2))
    xw = np.fft.irfft(k * wgt, n=x.size)
    hw = int(SR * 0.1)
    if xw.size >= hw:
        c = np.cumsum(np.concatenate([[0.0], xw.astype(np.float64) ** 2]))
        r100 = float(np.sqrt(((c[hw:] - c[:-hw]) / hw).max()))
    else:
        r100 = float(np.sqrt((xw ** 2).mean()))
    out = {'file': Path(path).name, 'lvl': round(20 * np.log10(max(1e-6, r100)), 1), 'ms': round(x.size / SR * 1000), 'soundingMs': sounding, 'attackMs': onset, 'peakAtMs': peak_at,
           'peakDb': round(20 * np.log10(max(1e-6, float(np.abs(x).max()))), 1), 'centroidHz': round(centroid), 'above4k': round(high, 3), 'below250': round(low, 3)}
    out.update(lufs(path))
    return out


if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(json.dumps(measure(p)))
