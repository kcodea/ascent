/**
 * BUILD THE PHONE PACK in CI (R-MOBILE-PACK-01): the game the iOS + Android shell downloads (apps/mobile/README.md).
 * The phone twin of apps/desktop/packBuild.cjs, run by .github/workflows/desktop-release.yml on the SAME web build
 * the desktop release uses, before that build is packed into game.pak.
 *
 *   node apps/mobile/pack/phonePackBuild.mjs stage <dist> <stageDir>
 *       Copies the web build into <stageDir> (which must not exist), leaving out every full-size original that has a
 *       phone copy. <dist> is not changed. Prints a Markdown size report.
 *
 *   (the workflow zips <stageDir>'s CONTENTS, so index.html is at the zip's root)
 *
 *   node apps/mobile/pack/phonePackBuild.mjs manifest <stageDir> <zip> <version>
 *       Checks the zip is exactly the staged files, then writes phone.json beside the zip.
 *
 * WHY ORIGINALS ARE LEFT OUT: a production build writes a downscaled copy beside each big image
 * (apps/web/phoneArtPlugin.ts): `assets/x.webp` -> `assets/m1/x.webp`, `frames/y.webp` -> `m1/frames/y.webp`. Inside
 * the shell the game always asks for the copy (packages/ui/src/phoneArt.ts), so the original is about 190 MB of dead
 * weight. An image with no phone copy is kept.
 */
import { createHash } from 'node:crypto';
import nodeFs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

export const PHONE_ZIP = 'ASCENT-phone.zip';
export const PHONE_MANIFEST = 'phone.json';
/** Mirrors MAX_PACK_BYTES in apps/mobile/src/phonePack.ts (phonePackBuild.test.ts keeps the two in step). */
export const MAX_PACK_BYTES = 2 * 1024 * 1024 * 1024;
const PLAIN_SEMVER = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

/** The original a phone copy replaces, or null when `rel` is not a phone copy. */
export function originalOf(rel) {
  if (rel.startsWith('assets/m1/')) return `assets/${rel.slice('assets/m1/'.length)}`;
  if (rel.startsWith('m1/')) return rel.slice('m1/'.length);
  return null;
}

/**
 * Split a build's files (posix paths relative to dist) into what the phone pack keeps and the originals it drops.
 * Only an original whose phone copy is IN the build is dropped. Throws when the build cannot be a phone pack.
 */
export function phoneFiles(rels) {
  const all = new Set(rels);
  if (!all.has('index.html')) throw new Error('the web build has no index.html');
  if (all.has('game.pak')) throw new Error('the web build is already packed into game.pak: the phone pack needs the loose files (stage it BEFORE gamePak.cjs)');
  const drop = new Set();
  for (const rel of all) {
    const o = originalOf(rel);
    if (o && all.has(o)) drop.add(o);
  }
  if (drop.has('index.html')) throw new Error('index.html would be dropped');
  if (drop.size === 0) throw new Error('the web build has no phone art copies (assets/m1, m1/): it is not a production build');
  return { keep: [...all].filter((r) => !drop.has(r)).sort(), dropped: [...drop].sort() };
}

/** Is this value exactly a phone manifest? The same rules as validPhoneJson (apps/mobile/src/phonePack.ts). */
export function validPhoneManifest(o) {
  return !!o && typeof o === 'object' && !Array.isArray(o)
    && typeof o.version === 'string' && PLAIN_SEMVER.test(o.version)
    && Number.isInteger(o.runtime) && o.runtime >= 1
    && o.file === PHONE_ZIP
    && Number.isInteger(o.size) && o.size >= 1 && o.size <= MAX_PACK_BYTES
    && typeof o.sha256 === 'string' && /^[0-9a-f]{64}$/.test(o.sha256);
}

/** MOBILE_RUNTIME, read from the shell's own source so the pack can never name a runtime the shell does not have. */
export function readMobileRuntime(fs = nodeFs) {
  const src = fs.readFileSync(fileURLToPath(new URL('../mobileRuntime.ts', import.meta.url)), 'utf8');
  const n = Number(/^export const MOBILE_RUNTIME = (\d+);$/m.exec(src)?.[1]);
  if (!Number.isInteger(n) || n < 1) throw new Error('could not read MOBILE_RUNTIME from apps/mobile/mobileRuntime.ts');
  return n;
}

/** Every file under `root`, as posix paths relative to it. Anything that is not a plain file or folder is refused. */
export function walk(fs, root, rel = '', out = []) {
  for (const ent of fs.readdirSync(path.join(root, ...rel.split('/').filter(Boolean)), { withFileTypes: true })) {
    const child = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) walk(fs, root, child, out);
    else if (ent.isFile()) out.push(child);
    else throw new Error(`${child} is not a plain file or folder`);
  }
  return out;
}

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

/** Copy the phone's files from `dist` into a new `stageDir`. Returns the counts and sizes for the report. */
export function stagePhonePack({ dist, stageDir, fs = nodeFs }) {
  if (fs.existsSync(stageDir)) throw new Error(`${stageDir} already exists: stage into a new folder`);
  const { keep, dropped } = phoneFiles(walk(fs, dist));
  const size = (rel) => fs.statSync(path.join(dist, ...rel.split('/'))).size;
  let keptBytes = 0;
  for (const rel of keep) {
    const to = path.join(stageDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(dist, ...rel.split('/')), to);
    keptBytes += size(rel);
  }
  return { files: keep.length, bytes: keptBytes, droppedFiles: dropped.length, droppedBytes: dropped.reduce((s, r) => s + size(r), 0) };
}

/** The zip's file entries: name -> uncompressed size (folder entries skipped). Duplicate names are refused. */
export function zipEntries(zipFile) {
  const yauzl = createRequire(import.meta.url)('yauzl');
  return new Promise((resolve, reject) => {
    yauzl.open(zipFile, { lazyEntries: true, autoClose: true }, (err, zip) => {
      if (err || !zip) return reject(err ?? new Error(`cannot open ${zipFile}`));
      const sizes = new Map();
      zip.on('error', reject);
      zip.on('end', () => resolve(sizes));
      zip.on('entry', (entry) => {
        const name = entry.fileName;
        if (!name.endsWith('/')) {
          if (sizes.has(name)) { zip.close(); return reject(new Error(`the zip holds ${name} twice`)); }
          sizes.set(name, entry.uncompressedSize);
        }
        zip.readEntry();
      });
      zip.readEntry();
    });
  });
}

async function sha256Of(fs, file) {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

/**
 * The phone.json for a staged pack and the zip made of it. Rejects (naming the path) unless the zip is exactly the
 * staged files with index.html at its root, nothing full-size slipped back in, and the result is a valid manifest.
 * `entries` is injectable for tests; by default it is read from the zip.
 */
export async function phoneManifest({ version, runtime, stageDir, zipFile, fs = nodeFs, entries }) {
  if (!PLAIN_SEMVER.test(String(version))) throw new Error(`pack version "${version}" is not a plain semver`);
  const staged = new Map(walk(fs, stageDir).map((rel) => [rel, fs.statSync(path.join(stageDir, ...rel.split('/'))).size]));
  if (!staged.has('index.html')) throw new Error('the stage has no index.html at its root');
  for (const rel of staged.keys()) {
    const o = originalOf(rel);
    if (o && staged.has(o)) throw new Error(`the stage holds ${o} AND its phone copy ${rel}: originals must be left out`);
  }
  const inZip = entries ?? await zipEntries(zipFile);
  for (const [name, size] of inZip) {
    if (!staged.has(name)) throw new Error(`the zip holds ${name}, which the stage does not (zip the stage's CONTENTS, so index.html is at the root)`);
    if (staged.get(name) !== size) throw new Error(`the zip holds ${name} at ${size} bytes, the stage at ${staged.get(name)}`);
  }
  for (const rel of staged.keys()) if (!inZip.has(rel)) throw new Error(`the zip is missing ${rel}`);
  const manifest = { version, runtime, file: PHONE_ZIP, size: fs.statSync(zipFile).size, sha256: await sha256Of(fs, zipFile) };
  if (!validPhoneManifest(manifest)) throw new Error('the built phone.json is not valid');
  return manifest;
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === 'stage') {
    const [dist, stageDir] = rest;
    if (!dist || !stageDir) throw new Error('usage: phonePackBuild.mjs stage <dist> <stageDir>');
    const r = stagePhonePack({ dist: path.resolve(dist), stageDir: path.resolve(stageDir) });
    console.log('### Phone pack');
    console.log('');
    console.log('| | Files | Size |');
    console.log('|---|---|---|');
    console.log(`| Full web build | ${r.files + r.droppedFiles} | ${mb(r.bytes + r.droppedBytes)} |`);
    console.log(`| Full-size originals left out | ${r.droppedFiles} | ${mb(r.droppedBytes)} |`);
    console.log(`| **Phone pack** | ${r.files} | **${mb(r.bytes)}** |`);
    return;
  }
  if (cmd === 'manifest') {
    const [stageDir, zipFile, version] = rest;
    if (!stageDir || !zipFile || !version) throw new Error('usage: phonePackBuild.mjs manifest <stageDir> <zip> <version>');
    if (path.basename(zipFile) !== PHONE_ZIP) throw new Error(`the zip must be named ${PHONE_ZIP}`);
    const manifest = await phoneManifest({ version, runtime: readMobileRuntime(), stageDir: path.resolve(stageDir), zipFile: path.resolve(zipFile) });
    const out = path.join(path.dirname(path.resolve(zipFile)), PHONE_MANIFEST);
    nodeFs.writeFileSync(out, `${JSON.stringify(manifest)}\n`);
    console.log(`phone.json: v${manifest.version}, runtime ${manifest.runtime}, ${mb(manifest.size)} zip -> ${out}`);
    return;
  }
  throw new Error('usage: phonePackBuild.mjs stage <dist> <stageDir> | manifest <stageDir> <zip> <version>');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`phonePackBuild: ${e?.message ?? e}`);
    process.exit(1);
  });
}
