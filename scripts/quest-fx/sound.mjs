// The Quest complete and evolve sound cues (ElevenLabs sound generation), three candidates each.
// The key is read at run time from .env.secrets (the main checkout's by default) and is never printed.
//   node scripts/quest-fx/sound.mjs [cue...]        writes raw takes to OUT (default .local/quest-fx/sfx-raw/)
// Then: node scripts/quest-fx/process.mjs            trims, measures, normalises, and reports each take.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const DIR = process.env.OUT ?? '.local/quest-fx/sfx-raw/'; mkdirSync(DIR, { recursive: true });
const key = readFileSync(process.env.SECRETS ?? 'C:/Users/kevin/the ascent/.env.secrets', 'utf8').match(/^ELEVENLABS_API_KEY\s*=\s*"?([^"\r\n]+)/m)[1].trim();
const only = process.argv.slice(2);
// cue: [seconds asked for, prompt influence, prompt]
export const CUES = {
  'quest-shimmer': [0.6, 0.5, 'Very short rising magical shimmer, bright glassy chimes gathering quickly upward into a point, starts instantly, fantasy game interface, clean, no impact at the end, no music'],
  'quest-arrive': [0.9, 0.5, 'One bright weighty magical bell ding with a solid golden metal emblem stamp underneath, instant attack, warm short ring tail, fantasy game quest reward, clean, single hit, no music'],
  'quest-burst': [1.1, 0.5, 'A sparkling magical burst, glittering chimes scattering outward with a soft airy puff of dust, instant attack, short shimmering tail, fantasy game, clean, no music'],
  'evolve-charge': [0.9, 0.5, 'Magical energy charging up fast, a low rumble that grows with rising crackling energy and a rattling shake, accelerating to a peak, starts instantly, no impact at the end, no music'],
  'evolve-whoosh': [0.6, 0.5, 'A fast clean airy whoosh of a heavy card lifting and flipping through the air, one single swoosh, starts instantly, no impact, no music'],
  'evolve-reveal': [1.3, 0.5, 'A bright powerful magical transformation hit, a radiant shimmering chord burst with a punchy low impact and a sparkling tail, instant attack, fantasy game evolution, clean, no voice, no music loop'],
  'evolve-land': [0.7, 0.5, 'A solid heavy thud of a stone tablet landing on a wooden table with a few small pebbles scattering, instant attack, dry, short, no reverb, no music'],
};
let chars = 0;
for (const [n, [dur, infl, text]] of Object.entries(CUES)) {
  if (only.length && !only.includes(n)) continue;
  for (const v of ['a', 'b', 'c']) {
    const out = `${DIR}${n}-${v}.mp3`;
    if (existsSync(out)) continue;
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, duration_seconds: dur, prompt_influence: infl }) });
    if (!r.ok) { console.log(n, v, 'FAILED', r.status, (await r.text()).slice(0, 200)); if (r.status === 401 || r.status === 403) process.exit(1); continue; }
    const b = Buffer.from(await r.arrayBuffer()); writeFileSync(out, b); chars += Number(r.headers.get('character-cost') ?? 0);
    console.log(n, v, 'ok', (b.length / 1024).toFixed(0) + ' KB');
  }
}
console.log('credits used this run (character-cost header):', chars);
