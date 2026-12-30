/**
 * Pure helpers for `npm run ship` (scripts/ship.mjs): versioning, release notes, resume state. No I/O here, so
 * shipLib.test.ts covers them without touching GitHub or Cloudflare.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

// The pack.json shape check the app itself uses (apps/desktop/packs.cjs is CommonJS and pure).
const { validPackJson } = createRequire(import.meta.url)('../packs.cjs');

/** The newest non-draft release (gh `release list --json tagName,isDraft,publishedAt`), or null. */
export function latestPublished(releases) {
  const live = (releases ?? []).filter((r) => !r.isDraft && r.publishedAt);
  live.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  return live[0] ?? null;
}

/** The next version (no leading v) after `latestTag` ('v0.2.0'); null means nothing shipped yet, so the first is 0.2.0. */
export function nextVersion(latestTag, bump) {
  if (latestTag == null) return '0.2.0';
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(latestTag).trim());
  if (!m) throw new Error(`cannot parse release tag "${latestTag}" as vMAJOR.MINOR.PATCH`);
  let [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (bump === 'major') { major += 1; minor = 0; patch = 0; }
  else if (bump === 'minor') { minor += 1; patch = 0; }
  else if (bump === 'patch') patch += 1;
  else throw new Error(`unknown bump "${bump}" (patch | minor | major)`);
  return `${major}.${minor}.${patch}`;
}

/** YYYY-MM-DD of the newest non-draft release's publish time, or null when there is none (notesSince then returns the latest entry). */
export function previousReleaseDate(releases) {
  const r = latestPublished(releases);
  return r ? String(r.publishedAt).slice(0, 10) : null;
}

/** Where the one-note-per-file patch notes live (packages/ui/src/patchNoteFiles.ts collects them). */
export const PATCH_NOTES_DIR = 'packages/ui/src/patch-notes';

/**
 * The note files a release brings (R-SHIP-NOTES-02): the `.ts` files `git diff --name-status <previous tag> <sha>`
 * reports as ADDED under PATCH_NOTES_DIR, by file name, sorted. A note that was already in the previous release is
 * never in this list, whatever its date, so two releases on one day do not repeat each other. null when the diff is
 * unknown (no previous release, or git could not read the tag): the caller then falls back to the dated pick.
 */
export function addedPatchNoteFiles(nameStatus) {
  if (typeof nameStatus !== 'string') return null;
  const out = [];
  for (const line of nameStatus.split(/\r?\n/)) {
    const [status, file] = line.split('\t');
    if (status !== 'A' || !file) continue;
    const m = new RegExp(`^${PATCH_NOTES_DIR}/([^/]+\\.ts)$`).exec(file.replaceAll('\\', '/'));
    if (m) out.push(m[1]);
  }
  return out.sort();
}

/**
 * Those files as the notes `releaseNotesMarkdown` takes, in the Patch Notes screen's order: newest date first, file name
 * order inside a date. `modules` is the game's own PATCH_NOTE_MODULES (`./patch-notes/<file>` -> `{ default }`). A file
 * that is not a note (no default export with a text) is left out.
 */
export function notesFromFiles(modules, files) {
  const picked = [];
  for (const file of files) {
    const n = modules?.[`./patch-notes/${file}`]?.default;
    if (!n || typeof n.text !== 'string' || typeof n.date !== 'string') continue;
    picked.push({ file, date: n.date, changes: [{ category: n.category, text: n.text, ...(n.details?.length ? { details: n.details } : {}) }] });
  }
  picked.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return picked.map(({ date, changes }) => ({ date, changes }));
}

/** GitHub release body from already-filtered patch notes: Game (the Balance bucket) then Systems; details become sub-bullets. */
export function releaseNotesMarkdown(notes) {
  const groups = [['Balance', 'Game'], ['Systems', 'Systems']];
  const sections = [];
  for (const [category, title] of groups) {
    const lines = [];
    for (const note of notes) {
      for (const c of note.changes) {
        if (c.category !== category) continue;
        lines.push(`- ${c.text}`);
        for (const d of c.details ?? []) lines.push(`  - ${d}`);
      }
    }
    if (lines.length) sections.push([`## ${title}`, ...lines].join('\n'));
  }
  if (!sections.length) return 'ASCENT update.\n';
  return `${sections.join('\n\n')}\n`;
}

/** What `--resume` continues with: exactly the saved plan. It never re-reads origin/main (that may have moved since the Worker deployed). */
export function resumeState(saved, _now) {
  if (!saved || typeof saved !== 'object') throw new Error('no saved ship state to resume');
  const out = {};
  for (const k of ['sha', 'version', 'workerUrl', 'hubUrl', 'contentRevision']) {
    if (typeof saved[k] !== 'string' || !saved[k]) throw new Error(`saved ship state is missing "${k}"`);
    out[k] = saved[k];
  }
  // The release this ship is compared with for the pool re-score. Absent in a state saved by an older ship: unknown.
  if (typeof saved.prevTag === 'string' && saved.prevTag) out.prevTag = saved.prevTag;
  // The installer build already started for this ship, and whether the servers still wait for green tests.
  if (Number.isInteger(saved.runId)) out.runId = saved.runId;
  if (saved.serversPending === true) out.serversPending = true;
  if (Array.isArray(saved.sql) && saved.sql.length) out.sql = saved.sql; // SQL lines not shown to anyone yet
  return out;
}

/** The workflow run-name for one ship dispatch; the run lookup matches the run's displayTitle against this exactly. */
export function expectedRunName(version, sha) {
  return `desktop-release v${version} ${sha}`;
}

/**
 * The installer, its blockmap and update feed, release.json, the game pack with its manifest (launcher self-update),
 * and the phone pack with its manifest (what the iOS + Android app downloads, R-MOBILE-PACK-01).
 */
export const RELEASE_ASSETS = ['ASCENT-Setup.exe', 'ASCENT-Setup.exe.blockmap', 'latest.yml', 'release.json', 'ASCENT-pack.zip', 'pack.json', 'ASCENT-phone.zip', 'phone.json'];

/** Is this `gh release view --json isDraft,targetCommitish,assets` output the draft we expect to publish? Returns { ok, reason }. */
export function verifyDraft(release, { sha }) {
  if (!release) return { ok: false, reason: 'the draft release was not found' };
  if (release.isDraft !== true) return { ok: false, reason: 'the release is not a draft (already published?)' };
  if (release.targetCommitish !== sha) return { ok: false, reason: `the draft targets ${release.targetCommitish}, not ${sha}` };
  const have = (release.assets ?? []).map((a) => a.name).sort();
  const want = [...RELEASE_ASSETS].sort();
  const missing = want.filter((n) => !have.includes(n));
  const extra = have.filter((n) => !want.includes(n));
  if (missing.length || extra.length || have.length !== want.length) {
    return { ok: false, reason: `draft assets are not exactly the expected eight (missing: ${missing.join(', ') || 'none'}; unexpected/duplicate: ${extra.join(', ') || (have.length !== want.length ? 'duplicates' : 'none')})` };
  }
  return { ok: true, reason: '' };
}

/**
 * null when `text` (the published releases/latest/download/pack.json) is a valid pack manifest for `version`; else what
 * is wrong with it. Installed copies read this file to find a game pack, so a ship is not done until it is right.
 */
export function packFeedProblem(text, version) {
  let pack;
  try { pack = JSON.parse(String(text ?? '')); } catch { return 'pack.json is not JSON'; }
  if (!validPackJson(pack)) return 'pack.json is not a valid pack manifest';
  if (pack.version !== version) return `pack.json reports ${pack.version}, not ${version}`;
  return null;
}

/**
 * null when the published release's `ASCENT-pack.zip` asset (`assets`, from `gh release view --json assets`) has
 * exactly the size the published pack.json (`packText`) names; else what is wrong. A size mismatch means every
 * installed copy's pack download fails its check, so a ship is not done until they agree.
 */
export function packZipProblem(assets, packText) {
  let pack;
  try { pack = JSON.parse(String(packText ?? '')); } catch { return 'pack.json is not JSON'; }
  if (!pack || typeof pack !== 'object' || typeof pack.size !== 'number') return 'pack.json has no size';
  const zips = (Array.isArray(assets) ? assets : []).filter((a) => a?.name === 'ASCENT-pack.zip');
  if (zips.length !== 1) return `the release has ${zips.length} ASCENT-pack.zip assets, not 1`;
  const size = Number(zips[0].size);
  if (size !== pack.size) return `ASCENT-pack.zip is ${Number.isFinite(size) ? size : 'of unknown size'} bytes, but pack.json says ${pack.size}`;
  return null;
}

/** Is this exactly a phone manifest? The same rules as validPhoneJson (apps/mobile/src/phonePack.ts); shipLib.test.ts keeps them in step. */
function validPhoneJson(o) {
  return !!o && typeof o === 'object' && !Array.isArray(o)
    && typeof o.version === 'string' && /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(o.version)
    && Number.isInteger(o.runtime) && o.runtime >= 1
    && o.file === 'ASCENT-phone.zip'
    && Number.isInteger(o.size) && o.size >= 1
    && typeof o.sha256 === 'string' && /^[0-9a-f]{64}$/.test(o.sha256);
}

/**
 * null when `text` (the published releases/latest/download/phone.json) is a valid phone manifest for `version`; else
 * what is wrong with it. The phone apps read this file to find the game, so a ship is not done until it is right.
 */
export function phoneFeedProblem(text, version) {
  let pack;
  try { pack = JSON.parse(String(text ?? '')); } catch { return 'phone.json is not JSON'; }
  if (!validPhoneJson(pack)) return 'phone.json is not a valid phone manifest';
  if (pack.version !== version) return `phone.json reports ${pack.version}, not ${version}`;
  return null;
}

/** null when the published release's `ASCENT-phone.zip` asset is exactly the size the published phone.json names; else what is wrong. */
export function phoneZipProblem(assets, phoneText) {
  let pack;
  try { pack = JSON.parse(String(phoneText ?? '')); } catch { return 'phone.json is not JSON'; }
  if (!pack || typeof pack !== 'object' || typeof pack.size !== 'number') return 'phone.json has no size';
  const zips = (Array.isArray(assets) ? assets : []).filter((a) => a?.name === 'ASCENT-phone.zip');
  if (zips.length !== 1) return `the release has ${zips.length} ASCENT-phone.zip assets, not 1`;
  const size = Number(zips[0].size);
  if (size !== pack.size) return `ASCENT-phone.zip is ${Number.isFinite(size) ? size : 'of unknown size'} bytes, but phone.json says ${pack.size}`;
  return null;
}

/** Parse ship's argv. Patch unless --minor / --major; anything unknown is an error, never silently ignored. */
export function parseArgs(argv) {
  const out = { bump: 'patch', dry: false, resume: false, rescore: true, keepArt: false, green: false, commit: null, error: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dry = true;
    else if (a === '--resume') out.resume = true;
    else if (a === '--no-rescore') out.rescore = false;
    else if (a === '--keep-launcher-art') out.keepArt = true;
    else if (a === '--green') out.green = true;
    else if (a === '--commit') { out.commit = argv[++i] ?? ''; if (!/^[0-9a-f]{7,40}$/.test(out.commit)) { out.error = '--commit needs a commit id'; break; } }
    else if (a === '--minor') { if (out.bump === 'major') out.error = 'use only one of --minor / --major'; else out.bump = 'minor'; }
    else if (a === '--major') { if (out.bump === 'minor') out.error = 'use only one of --minor / --major'; else out.bump = 'major'; }
    else { out.error = `unknown argument "${a}"`; break; }
  }
  if (out.resume && out.bump !== 'patch') out.error = out.error ?? '--resume continues the saved plan; --minor / --major do not apply';
  if (out.green && out.commit) out.error = out.error ?? 'use only one of --green / --commit';
  if (out.resume && (out.green || out.commit)) out.error = out.error ?? '--resume continues the saved plan; --green / --commit do not apply';
  return out;
}

/** The desktop app's origin: a `VERSUS_ALLOWED_ORIGINS` override that omits it would lock the installed exe out of Versus. */
export const DESKTOP_ORIGIN = 'app://ascent';

/** null when fine; else the reason an explicit `VERSUS_ALLOWED_ORIGINS` (comma list) drops the desktop origin. */
export function allowedOriginsProblem(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const origins = String(value).split(',').map((o) => o.trim());
  return origins.includes(DESKTOP_ORIGIN) ? null : `VERSUS_ALLOWED_ORIGINS is set but does not include ${DESKTOP_ORIGIN}; the installed desktop app would be refused by the Versus Worker. Add it, or unset the variable.`;
}

/**
 * The environment for the ship's package install. `ffmpeg-static` (a dev tool the build never uses) downloads its program
 * from GitHub while installing, and a refused download failed the whole ship (2026-11-30). Its installer skips the download
 * when FFMPEG_BIN names a file that exists, so any existing file does. Set for the install only.
 */
export function installEnv(env, existingFile) {
  return { ...env, FFMPEG_BIN: existingFile };
}

export const USAGE = 'usage: npm run ship -- [--minor | --major] [--green | --commit <id>] [--dry-run] [--resume] [--no-rescore] [--keep-launcher-art]';

// ── THE LAUNCHER'S UPDATE PICTURES (owner 2026-12-09: "whenever we ship ascent, this should be baked in going
//    forward"; R-LAUNCHER-11) ─────────────────────────────────────────────────────────────────────────────────
//
// Every release brings a new picture for the launcher's patch notes tile and one for its cosmetics tile.
// `npm run launcher:art` draws them and rewrites LAUNCHER_ART_FILE, so that file differing from the previous release
// is the proof this release has its own. Ship refuses a commit where it does not.

/** The generated file that names the release's two launcher pictures (scripts/launcher-art.mjs writes it). */
export const LAUNCHER_ART_FILE = 'packages/ui/src/launcherArt.ts';

/**
 * Why this commit must not ship as it is (a sentence), or null. `changed` is the files that differ from the previous
 * release, or null when git could not say: unknown never blocks a ship, and neither does a first release.
 */
export function launcherArtProblem({ keep, prevTag, changed }) {
  if (keep || !prevTag || !Array.isArray(changed)) return null;
  if (changed.includes(LAUNCHER_ART_FILE)) return null;
  return `the launcher's two update pictures have not changed since ${prevTag}. Make this release's pictures `
    + '(npm run launcher:art, see CLAUDE.md "Releasing: Ship Ascent"), merge them, wait for verify, and ship again. '
    + 'To ship with the previous pictures on purpose, pass --keep-launcher-art.';
}

// ── BUILDING WHILE THE TESTS RUN (owner 2026-12-28; R-SHIP-PARALLEL-01) ─────────────────────────────────────────
//
// The installer is built beside main's tests instead of after them. What players use still waits: no server they are on
// is replaced, and nothing is published, before the tests of that exact commit are green.

/** 'green' | 'red' | 'waiting' for a commit's check-runs: the NEWEST `verify` decides (a re-run replaces the first). */
export function verifyState(checkRuns) {
  const v = (checkRuns ?? []).filter((c) => c.name === 'verify').sort((a, b) => b.id - a.id)[0];
  if (!v || v.status !== 'completed') return 'waiting';
  return v.conclusion === 'success' ? 'green' : 'red';
}

/**
 * What may start before the tests are green, from `server-plan.ts`:
 *   'deploy'  a new Versus Worker no player can be on, beside an unchanged hub: deploy it and build now
 *   'build'   the Worker is live, so players may be on it: build now, update it once the tests are green
 *   'wait'    the hub changes too (a new Worker needs the new hub first), or something could not be checked: nothing early
 */
export function earlyStart(serverPlan) {
  if (!serverPlan || serverPlan.hubCurrent !== true || !serverPlan.workerUrl || !serverPlan.contentRevision) return 'wait';
  return { false: 'deploy', true: 'build' }[String(serverPlan.workerLive)] ?? 'wait';
}

/** 'passed' | 'failed' | 'running' for one GitHub Actions run ({ status, conclusion }). */
export function runState(run) {
  if (run?.status !== 'completed') return 'running';
  return run.conclusion === 'success' ? 'passed' : 'failed';
}

/** The next move while the tests and the build run. 'publish' only ever comes from green tests, updated servers and a passed build. */
export function shipGate({ verify, build, serversPending }) {
  if (verify === 'red') return 'tests-failed';
  if (build === 'failed') return 'build-failed';
  if (verify === 'green' && serversPending) return 'update-servers';
  return verify === 'green' && build === 'passed' ? 'publish' : 'wait';
}

// ── THE STANDING VERSUS KEY (R-SHIP-KEY-01) ─────────────────────────────────────────────────────────────────────

/** Its name in the untracked root .env (`npm run versus:key` writes it). */
export const WRITER_KEY_ENV = 'ASCENT_VERSUS_WRITER_KEY';
export const writerKeyHash = (key) => createHash('sha256').update(key).digest('hex');
/** The one line that lets the database accept a key. It holds the hash, never the key. */
export const writerKeySql = (key) => `insert into public.versus_cf_writer_keys (key_hash, note) values ('${writerKeyHash(key)}', 'ship standing key') on conflict (key_hash) do nothing;`;

// ── THE POOL RE-SCORE (owner 2026-12-01: "build the re-score into ship ascent"; R-STRENGTH-RESCORE-01) ──────────
//
// A recorded board's strength score is saved when its game is uploaded and never recomputed, so a release that
// changes how a fight resolves leaves the opponent pool with scores the shipped rules no longer produce. After a
// ship publishes, it re-scores the live pool when a file that can change a fight's result differs from the previous
// release, and writes the changed scores as one SQL file for an owner to apply.

/** Directories whose every source file can change the result of a board's test fights. */
export const COMBAT_DIRS = ['packages/core/src/', 'packages/content/src/'];
/** The other files a test fight runs through: how a recorded board becomes a combat side, the scorer and its reference boards. */
export const COMBAT_FILES = [
  'packages/sim/src/boardSide.ts', 'packages/sim/src/opponents.ts', 'packages/sim/src/snapshot.ts',
  'packages/sim/src/lobby/boardStrength.ts', 'packages/sim/src/lobby/strengthSets.ts',
];
/** Every location's frozen reference boards and round sets (R-LOBBY-23, R-SEASON-05): new boards mean new scores. */
export const STRENGTH_REFERENCE_FILE = /^packages\/sim\/src\/lobby\/strengthReference\.[\w.]+\.json$/;

/** Of the files changed between two releases (`git diff --name-only`), the ones that can change a fight's result. Tests and docs never do. */
export function combatFilesChanged(files) {
  return (files ?? []).map((f) => String(f).trim().split('\\').join('/')).filter((f) => {
    if (!f || /[.]test[.][cm]?[jt]sx?$/.test(f) || f.endsWith('.md')) return false;
    return COMBAT_DIRS.some((d) => f.startsWith(d)) || COMBAT_FILES.includes(f) || STRENGTH_REFERENCE_FILE.test(f);
  });
}

/**
 * Should this ship re-score the pool? `changed` is the file list between the previous release and this commit, or
 * null when it could not be read. Unknown always means yes: a skipped re-score leaves wrong numbers in place silently,
 * a needless one only costs time. Returns { run, why }.
 */
export function rescorePlan({ enabled, prevTag, changed }) {
  if (!enabled) return { run: false, why: '--no-rescore was passed' };
  if (!prevTag) return { run: true, why: 'there is no previous release to compare with' };
  if (!Array.isArray(changed)) return { run: true, why: `the changes since ${prevTag} could not be read` };
  const hits = combatFilesChanged(changed);
  if (!hits.length) return { run: false, why: `no file that can change a fight differs from ${prevTag}` };
  const shown = hits.slice(0, 3).join(', ');
  return { run: true, why: `${hits.length} combat file${hits.length === 1 ? '' : 's'} changed since ${prevTag} (${shown}${hits.length > 3 ? ', ...' : ''})` };
}

/**
 * The re-score still owed once `plan` is out (`.claude/ship-rescore.json`), or null. One an earlier release left undone is
 * carried on to this commit even when this release changed no combat, or that release's boards would keep old scores.
 */
export function owedRescore(before, decision, { version, sha }) {
  if (decision.run) return { version, sha, why: decision.why };
  return before ? { version, sha, why: `still owed from v${before.version}: ${before.why}` } : null;
}

/** Where a ship writes its re-score, relative to the repository root. Under supabase/ so `npm run db:apply` takes it. */
export function rescoreFile(version) {
  if (!/^[0-9]+[.][0-9]+[.][0-9]+$/.test(String(version))) throw new Error(`cannot name a re-score file for version "${version}"`);
  return `supabase/backfill/rescore-v${version}.sql`;
}

/** KEY=value lines of a .env file as an object (comments and blank lines skipped, surrounding quotes dropped). */
export function parseEnvText(text) {
  const out = {};
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (!line || line.trimStart().startsWith('#') || !line.includes('=')) continue;
    const k = line.slice(0, line.indexOf('=')).trim();
    if (k) out[k] = line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

/** The backend settings the re-score tool needs, from the developer's two .env files (the ship worktree is clean and
 *  has neither). Only these three names are ever passed on. */
export function rescoreEnv(webEnvText, rootEnvText) {
  const web = parseEnvText(webEnvText);
  const root = parseEnvText(rootEnvText);
  const out = {};
  for (const k of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) if (web[k]) out[k] = web[k];
  if (root.SUPABASE_SERVICE_ROLE_KEY) out.SUPABASE_SERVICE_ROLE_KEY = root.SUPABASE_SERVICE_ROLE_KEY;
  return out;
}

/** The newly dispatched run: newest run titled `title` whose id was not already present before the dispatch, else null. */
export function pickNewRun(runs, title, excludeIds) {
  const skip = new Set(excludeIds ?? []);
  const fresh = (runs ?? []).filter((r) => r.displayTitle === title && !skip.has(r.databaseId));
  fresh.sort((a, b) => b.databaseId - a.databaseId);
  return fresh[0]?.databaseId ?? null;
}

/** The file in packages/ui/src that collects ./patch-notes/*.ts with Vite's import.meta.glob. */
export const PATCH_NOTE_GLOB_FILE = 'patchNoteFiles.ts';
const PATCH_NOTE_GLOB_CALL = /import\.meta\.glob<[^>]*>\('\.\/patch-notes\/\*\.ts', \{ eager: true \}\)/;

/** That file's source with the glob call swapped for static imports of `files`; null when the call is not there. */
export function staticPatchNoteGlob(src, files) {
  if (!PATCH_NOTE_GLOB_CALL.test(src)) return null;
  const imports = files.map((f, i) => `import * as __pn${i} from './patch-notes/${f}';`).join('\n');
  const obj = `{ ${files.map((f, i) => `'./patch-notes/${f}': __pn${i}`).join(', ')} }`;
  return `${imports}\n${src.replace(PATCH_NOTE_GLOB_CALL, obj)}`;
}

/** The file in packages/ui/src that collects each note's before/after cards (JSON). The release notes print no cards. */
export const PATCH_CARDS_GLOB_FILE = 'patchCards.ts';
const PATCH_CARDS_GLOB_CALL = /import\.meta\.glob<[^>]*>\('\.\/patch-notes\/cards\/\*\.json', \{ eager: true, import: 'default' \}\)/;

/** That file's source with its glob call answering "no cards"; null when the call is not there. */
export const withoutPatchCards = (src) => (PATCH_CARDS_GLOB_CALL.test(src) ? src.replace(PATCH_CARDS_GLOB_CALL, '{}') : null);

/**
 * esbuild does not know import.meta.glob: this plugin swaps the notes' call for static imports of the same files, so the
 * release notes match the game exactly, and empties the cards' call. It fails the build when a call moved or changed,
 * instead of writing release notes with the new notes missing or a bundle that only breaks when it is run.
 */
export function patchNoteGlobPlugin({ readdirSync, readFileSync, path }) {
  return {
    name: 'patch-note-glob',
    setup(b) {
      let swapped = false;
      b.onLoad({ filter: /[\\/]patchNoteFiles\.ts$/ }, (args) => {
        const dir = path.join(path.dirname(args.path), 'patch-notes');
        const files = readdirSync(dir).filter((f) => f.endsWith('.ts')).sort();
        const contents = staticPatchNoteGlob(readFileSync(args.path, 'utf8'), files);
        if (contents === null) throw new Error(`${PATCH_NOTE_GLOB_FILE}: the patch-notes glob call changed; update shipLib.mjs`);
        swapped = true;
        return { contents, loader: 'ts' };
      });
      b.onLoad({ filter: /[\\/]patchCards\.ts$/ }, (args) => {
        const contents = withoutPatchCards(readFileSync(args.path, 'utf8'));
        if (contents === null) throw new Error(`${PATCH_CARDS_GLOB_FILE}: the cards glob call changed; update shipLib.mjs`);
        return { contents, loader: 'ts' };
      });
      b.onEnd(() => {
        if (!swapped) return { errors: [{ text: `the bundle never loaded ${PATCH_NOTE_GLOB_FILE}: the patch-notes glob call moved; update shipLib.mjs` }] };
        return undefined;
      });
    },
  };
}
