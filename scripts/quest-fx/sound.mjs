// The Quest complete and evolve sound cues (ElevenLabs sound generation), FIVE candidates per cue, each a different
// approach (round 6: the owner rated round 5's seven cues "pretty terrible"; its prompts were generic and every take
// was one prompt three times).
// The key is read at run time from .env.secrets (the main checkout's by default) and is never printed or written.
//   node scripts/quest-fx/sound.mjs [cue...]        writes raw takes to OUT (default .local/quest-fx/sfx-raw6/)
// Then: python scripts/quest-fx/process.py           trims, levels to the game's measured family, picks a default.
//
// What every prompt carries (the game's own approved sounds, measured with measure.py, are short, close, dry and
// have a real low body under their brightness): the material, the character, the layers, the length, "close", and
// what it must not have (music, voices, cartoon, 8-bit, a long reverb tail, a whoosh where none belongs).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const DIR = process.env.OUT ?? '.local/quest-fx/sfx-raw6/'; mkdirSync(DIR, { recursive: true });
const key = readFileSync(process.env.SECRETS ?? 'C:/Users/kevin/the ascent/.env.secrets', 'utf8').match(/^ELEVENLABS_API_KEY\s*=\s*"?([^"\r\n]+)/m)[1].trim();
const only = process.argv.slice(2);
const NO = 'No music, no melody, no voice, not cartoon, not 8-bit, no long reverb tail.';
// cue -> five takes: [seconds asked for, prompt influence, prompt]
export const CUES = {
  'quest-shimmer': [
    [0.6, 0.6, `Quick rising sparkle of tiny crystal glints swelling upward for half a second, getting louder until it stops cleanly at its brightest point. Close and dry, polished card game interface. ${NO}`],
    [0.6, 0.5, `Soft magical inhale: a breathy upward swell of warm air layered with delicate glass chimes, growing louder and stopping abruptly. Short and close. ${NO}`],
    [0.6, 0.6, `Fast ascending glissando of soft plucked metal tines, a few notes rising quickly, clean and warm, ending on the top note. ${NO}`],
    [0.6, 0.5, `Small golden bells and coins shimmering, shaken faster and faster and rising in pitch for half a second, crisp and close. ${NO}`],
    [0.6, 0.5, `Very short reverse cymbal swell, bright but soft, building into a sudden stop, modern fantasy card game. ${NO}`],
  ],
  'quest-arrive': [
    [0.8, 0.6, `A solid gold medallion slammed down onto a wooden table: a short weighty thunk with a bright metallic ring on top, crisp transient, tiny warm ring-out, close microphone. ${NO}`],
    [0.8, 0.5, `Satisfying fantasy card game reward hit: a punchy low thump plus one clear high bell strike, tight and polished, under one second. ${NO}`],
    [0.8, 0.6, `A heavy brass seal stamped into a table with a resonant metallic clang, dry, close, short and satisfying. ${NO}`],
    [0.7, 0.6, `A thick gold coin dropped flat onto stone, one clean clank with a warm resonant body, no bounce, short. ${NO}`],
    [0.9, 0.5, `A bright magical chime chord struck once with a soft deep boom underneath, warm and celebratory, very short decay, polished game interface. ${NO}`],
  ],
  'quest-burst': [
    [1.0, 0.6, `A gold glass ornament shattering into sparkling fragments: a bright crystalline crunch with a soft whoomph of air, shimmering tinkles falling away quickly. Close and polished. ${NO}`],
    [1.0, 0.5, `Magical burst of golden light: a soft punchy pop with real body, followed by a short cascade of glittering chimes scattering outward. Satisfying card game reward. ${NO}`],
    [0.9, 0.6, `A thin metal plate cracking and breaking apart into tinkling shards, with a small puff of dust. Crisp and tactile, under a second. ${NO}`],
    [0.9, 0.5, `A small close firework crackle: a quick snap, then fizzing sparkles that fade fast. Warm, not harsh, no boom. ${NO}`],
    [1.0, 0.5, `Crystal shatter combined with a soft magical sparkle sweep and a low thump underneath, a satisfying achievement-unlocked sound, short. ${NO}`],
  ],
  'evolve-charge': [
    [0.8, 0.6, `Magic energy charging up: a low hum that swells quickly with crackling arcane sparks and a faint rattle of a wooden card, rising in pitch, ending at its peak. Close. No impact. ${NO}`],
    [0.8, 0.5, `A playing card trembling and rattling on a wooden table faster and faster, with a warm magical drone building under it, getting louder, cut at the top. ${NO}`],
    [0.8, 0.5, `A swelling, glowing power-up riser, soft and warm, pitch climbing fast with shimmering overtones, under one second. No whoosh, no impact. ${NO}`],
    [0.8, 0.6, `Electric static crackle building tension with a rising tone, small and controlled, a spell charging in the hand. No explosion. ${NO}`],
    [0.8, 0.5, `A reversed magical chime swell over a low rumble, like energy being breathed in, growing to a peak and stopping. Crisp. ${NO}`],
  ],
  'evolve-whoosh': [
    [0.6, 0.6, `A single stiff card flicked and flipped through the air close to the microphone: a soft papery whoosh with a light flap. Short. No impact. ${NO}`],
    [0.5, 0.6, `A quick soft cloth swish, like a cape turning, gentle and smooth, under half a second. No impact. ${NO}`],
    [0.6, 0.5, `An airy magical swoosh with a faint shimmer, short and smooth, rising and falling once, a fantasy card turning over. No impact. ${NO}`],
    [0.6, 0.5, `A light wooden tablet spun quickly in the air, a soft whirr and whoosh, close and short. No impact. ${NO}`],
    [0.5, 0.5, `A subtle fast air whoosh passing by, soft and warm, low-mid, not windy, not harsh. No impact. ${NO}`],
  ],
  'evolve-reveal': [
    [1.2, 0.6, `Rich magical transformation hit: a warm deep boom layered with a bright shimmering chord bloom and a sparkling tail. Punchy and satisfying, a polished card game legendary reveal, under 1.2 seconds. ${NO}`],
    [1.2, 0.5, `A golden radiant burst: a soft explosion of light with a shimmering swell and crystalline sparkles, fast attack, short tail. ${NO}`],
    [1.0, 0.6, `A heavy magical impact with a metallic resonance and glittering particles, like a card being empowered. Crisp transient, warm low end. ${NO}`],
    [1.0, 0.5, `A bright cluster of celestial chimes struck all at once over a punchy low thud, then a quick sparkling decay. Polished interface sound. ${NO}`],
    [1.1, 0.5, `An arcane transformation whoomph: a deep soft bass impact that blooms into twinkling magic. Satisfying and short. ${NO}`],
  ],
  'evolve-land': [
    [0.6, 0.6, `A thick card made of wood and gold set down firmly on a wooden table: a solid tactile thump, dry and close, short. ${NO}`],
    [0.6, 0.6, `A heavy stone tile placed down on a stone table: a soft click and a low thud, short, crisp and satisfying. ${NO}`],
    [0.6, 0.5, `A deep soft bass thump with a small puff of dust, like a heavy book dropped on a rug. Short. ${NO}`],
    [0.5, 0.6, `A wooden game piece slammed onto a board: one punchy knock with a short warm body. No rattle. ${NO}`],
    [0.6, 0.5, `A card landing in a polished card game: a low punchy thud with a light paper slap on top, tight and short. ${NO}`],
  ],
};
let chars = 0, made = 0;
for (const [n, takes] of Object.entries(CUES)) {
  if (only.length && !only.includes(n)) continue;
  for (const [i, [dur, infl, text]] of takes.entries()) {
    const v = 'abcde'[i];
    const out = `${DIR}${n}-${v}.mp3`;
    if (existsSync(out)) continue;
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, duration_seconds: dur, prompt_influence: infl }) });
    if (!r.ok) { console.log(n, v, 'FAILED', r.status, (await r.text()).slice(0, 200)); if (r.status === 401 || r.status === 403) process.exit(1); continue; }
    const b = Buffer.from(await r.arrayBuffer()); writeFileSync(out, b); chars += Number(r.headers.get('character-cost') ?? 0); made++;
    console.log(n, v, 'ok', (b.length / 1024).toFixed(0) + ' KB');
  }
}
console.log('takes made', made, '| credits used this run (character-cost header):', chars);
