// Round 7: at most TWO new ElevenLabs takes per redone cue, each prompted after the best EXISTING match (the shipped
// sound it should sound like, described concretely from its measured character: length, attack, where it peaks, how
// bright, how much low body). The key is read at run time from .env.secrets and never printed or written.
//   node scripts/quest-fx/generated.mjs        raw takes to .local/quest-fx/sfx-raw7/<cue>-<f|g>.mp3
// Then: python scripts/quest-fx/generated.py   trims and levels them into sfxCandidates as F and G.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const DIR = '.local/quest-fx/sfx-raw7/'; mkdirSync(DIR, { recursive: true });
const key = readFileSync('C:/Users/kevin/the ascent/.env.secrets', 'utf8').match(/^ELEVENLABS_API_KEY\s*=\s*"?([^"\r\n]+)/m)[1].trim();
const NO = 'No music, no melody, no voice, no cartoon, no 8-bit, no long reverb, no hiss.';
const CUES = {
  // like Reborn shatter (Frost / Blades): instant, mid-bright (centroid about 1.4 kHz, not hissy), a crisp break that rings briefly
  'quest-burst': [
    [0.8, 0.7, `A crisp magical shatter, like an enchanted crystal shell breaking: instant sharp crack, mid-bright glassy fragments with a warm body, a short bright ring that dies within half a second. Close and dry. ${NO}`],
    [0.8, 0.7, `A small gold-and-glass charm bursting apart with a soft punchy pop, then a brief sprinkle of fine crystal fragments, tight and polished, under one second. ${NO}`],
  ],
  // like Arcana's charge (Oona power-up): starts at once, a warm mid tone (about 1.2 kHz), rising, under a second
  'evolve-charge': [
    [0.6, 0.7, `A warm magical power-up: a soft rounded tone that starts at once and rises smoothly in pitch, with a faint glowing shimmer, half a second, ends cleanly. ${NO}`],
    [0.6, 0.6, `A short building magical charge: a low warm hum gathering energy and rising, with a quiet rattle of a wooden card, stopping at its peak. ${NO}`],
  ],
  // like the hero select ceremony woosh 2: deep, soft, low air movement swelling to a peak at about a third of a second
  'evolve-whoosh': [
    [0.5, 0.7, `A deep, soft, low whoosh of air, smooth and round, swelling for a third of a second and fading, like a heavy card swept through the air. Not windy, not bright. ${NO}`],
    [0.5, 0.6, `A soft velvet swish of a heavy card turning over in the air, low and gentle, half a second. ${NO}`],
  ],
  // like the hero select ceremony reveal: a deep cinematic boom (centroid about 200 Hz) peaking a third of a second in, big low body
  'evolve-reveal': [
    [0.9, 0.7, `A deep cinematic reveal hit: a rounded low boom that swells in over a third of a second, with a warm resonant body and a soft magical glow on top, decaying quickly. ${NO}`],
    [0.9, 0.6, `A warm magical transformation boom: a deep soft impact with a gentle rising shimmer just before it, rich low end, short. ${NO}`],
  ],
  // like the game's card landing: a soft, deep, sub-heavy thump, about a tenth of a second to its peak
  'evolve-land': [
    [0.5, 0.7, `A soft deep thump of a thick playing card landing flat on a felt table: low, rounded, tactile, a tenth of a second, no rattle. ${NO}`],
    [0.5, 0.6, `A heavy cardboard tile set down firmly: one soft low thud with a faint papery tap, short and dry. ${NO}`],
  ],
};
let chars = 0, made = 0;
for (const [n, takes] of Object.entries(CUES)) {
  for (const [i, [dur, infl, text]] of takes.entries()) {
    const v = 'fg'[i]; const out = `${DIR}${n}-${v}.mp3`;
    if (existsSync(out)) continue;
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, duration_seconds: dur, prompt_influence: infl }) });
    if (!r.ok) { console.log(n, v, 'FAILED', r.status); if (r.status === 401 || r.status === 403) process.exit(1); continue; }
    writeFileSync(out, Buffer.from(await r.arrayBuffer())); chars += Number(r.headers.get('character-cost') ?? 0); made++;
    console.log(n, v, 'ok');
  }
}
console.log('takes made', made, '| credits used (character-cost header):', chars);
