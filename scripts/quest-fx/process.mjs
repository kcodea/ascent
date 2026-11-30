// Trim, measure and level the Quest FX sound takes, pick a default per cue by measurable properties, and write:
//   packages/ui/src/questFx/sfxCandidates/<cue>-<a|b|c>.mp3   every take, trimmed and levelled (the lab auditions these)
//   packages/ui/src/audio/fx/<cue>.mp3                         the default take (what the game loads)
//   packages/ui/src/questFx/sfxReport.json                     the measurements and the pick
//   node scripts/quest-fx/process.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const ff = createRequire(import.meta.url)('ffmpeg-static');
const RAW = process.env.RAW ?? '.local/quest-fx/sfx-raw/';
const CAND = 'packages/ui/src/questFx/sfxCandidates/'; const FX = 'packages/ui/src/audio/fx/';
mkdirSync(CAND, { recursive: true });
const SR = 44100;
/** Mono float PCM of a file (optionally through a filter chain). */
const pcm = (file, af) => { const b = execFileSync(ff, ['-v', 'error', '-i', file, ...(af ? ['-af', af] : []), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2); };
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
function measure(x) {
  let peak = 0, sum = 0, clip = 0; for (const v of x) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (a >= 0.999) clip++; }
  const thr = peak * 0.05; let lead = 0; while (lead < x.length && Math.abs(x[lead]) < thr) lead++;
  // 5 ms RMS envelope: where it first reaches 70% of its maximum (the onset), where it peaks, and where the tail ends.
  const W = Math.round(SR * 0.005); const env = [];
  for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) s += x[j] * x[j]; env.push(Math.sqrt(s / W)); }
  const emax = Math.max(...env); const onset = env.findIndex((e) => e >= emax * 0.7); const epeak = env.indexOf(emax);
  let tail = env.length - 1; while (tail > 0 && env[tail] < emax * 0.03) tail--;
  return { ms: Math.round((x.length / SR) * 1000), leadMs: Math.round((lead / SR) * 1000), onsetMs: onset * 5, peakAtMs: epeak * 5, soundEndsMs: (tail + 1) * 5, peakDb: +db(peak).toFixed(1), rmsDb: +db(Math.sqrt(sum / Math.max(1, x.length))).toFixed(1), clipped: clip };
}
// The level to sit at: the peak of comparable sounds already in the game.
const REFS = ['packages/ui/src/audio/cardlanding.mp3', 'packages/ui/src/audio/achievement.mp3', 'packages/ui/src/audio/fx/reveal-shimmer.mp3', 'packages/ui/src/audio/fx/blue-impact-hit.mp3', 'packages/ui/src/audio/fx/pack-card-flip.mp3'];
const refs = REFS.map((f) => { try { return { f: f.split('/').pop(), ...measure(pcm(f)) }; } catch { return null; } }).filter(Boolean);
const targetPeak = Math.min(-1.5, [...refs.map((r) => r.peakDb)].sort((a, b) => a - b)[Math.floor(refs.length / 2)] ?? -3);
// What each cue is FOR: the visual window it must fit (ms), and whether it is a hit (fast onset wanted) or a swell.
const WANT = {
  'quest-shimmer': { kind: 'rise', fit: 250 }, 'quest-arrive': { kind: 'hit', fit: 700 }, 'quest-burst': { kind: 'hit', fit: 900 },
  'evolve-charge': { kind: 'rise', fit: 500 }, 'evolve-whoosh': { kind: 'swell', fit: 450 }, 'evolve-reveal': { kind: 'hit', fit: 1000 }, 'evolve-land': { kind: 'hit', fit: 500 },
};
const report = { targetPeakDb: targetPeak, refs, cues: {} };
for (const cue of Object.keys(WANT)) {
  const takes = [];
  for (const v of ['a', 'b', 'c']) {
    const raw = `${RAW}${cue}-${v}.mp3`; const out = `${CAND}${cue}-${v}.mp3`;
    const before = measure(pcm(raw));
    // Cut the lead-in silence, fade the last 40 ms so a trimmed tail never clicks, then set the peak.
    const trim = `silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.004`;
    const mid = measure(pcm(raw, trim));
    const gain = (targetPeak - mid.peakDb).toFixed(2);
    const fadeAt = Math.max(0, mid.soundEndsMs / 1000);
    // A RISE must swell INTO its beat and end on it. The takes all hit first and decay (measured: every one peaks in
    // its first 210 ms), so a rise is the take's own decay (from its peak on) played backwards: cut to the window it has to fill, reversed,
    // with a short fade in at its quiet end. It then peaks in its last few ms, exactly where the visual lands.
    const rise = WANT[cue].kind === 'rise';
    const win = (WANT[cue].fit / 1000).toFixed(3);
    const af = rise
      ? `${trim},atrim=${(mid.peakAtMs / 1000).toFixed(3)}:${(mid.peakAtMs / 1000 + Number(win)).toFixed(3)},areverse,afade=t=in:st=0:d=0.05,volume=${gain}dB`
      : `${trim},atrim=0:${(fadeAt + 0.06).toFixed(3)},afade=t=out:st=${fadeAt.toFixed(3)}:d=0.05,volume=${gain}dB`;
    execFileSync(ff, ['-v', 'error', '-y', '-i', raw, '-af', af, '-ar', String(SR), '-b:a', '128k', out]);
    const after = measure(pcm(out));
    const want = WANT[cue];
    // Lower is better. A hit must start at once; a rise should peak late; a swell mid-way. Then: fit the visual window.
    const shape = want.kind === 'hit' ? after.onsetMs * 4 : want.kind === 'rise' ? (1 - after.peakAtMs / after.ms) * 600 : Math.abs(after.peakAtMs / after.ms - 0.45) * 400;
    const score = Math.round(shape + Math.abs(after.ms - want.fit) * 0.5 + after.clipped * 50 + after.leadMs * 5);
    takes.push({ v, before: { ms: before.ms, leadMs: before.leadMs, peakDb: before.peakDb }, after, score });
  }
  const pick = [...takes].sort((a, b) => a.score - b.score)[0].v;
  copyFileSync(`${CAND}${cue}-${pick}.mp3`, `${FX}${cue}.mp3`);
  report.cues[cue] = { want: WANT[cue], pick, takes };
  console.log(cue.padEnd(15), 'pick', pick, '|', takes.map((t) => `${t.v}: ${t.after.ms}ms onset ${t.after.onsetMs} peak@${t.after.peakAtMs} ${t.after.peakDb}dB rms ${t.after.rmsDb} clip ${t.after.clipped} score ${t.score}`).join('  '));
}
writeFileSync('packages/ui/src/questFx/sfxReport.json', JSON.stringify(report, null, 1) + '\n');
console.log('target peak', targetPeak, 'dB | refs', refs.map((r) => `${r.f} ${r.peakDb}dB ${r.ms}ms`).join(', '), '| candidates', readdirSync(CAND).length);
