/**
 * Build a game pack's manifest (pack.json) in CI, from the staged folders and the zip made of them.
 *
 *   node apps/desktop/packBuild.cjs <stageDir> <zip> <version>
 *     <stageDir>/dist/**, <stageDir>/shell/**   the staged pack (the zip holds exactly these two folders)
 *     writes pack.json beside <zip>, prints one summary line
 *
 * pack.json is NOT inside the zip (it carries the zip's own hash); the updater downloads it from the release feed and
 * installPack writes it into the unpacked pack folder. The manifest is checked against the zip before it is written:
 * every zip file entry must be a listed file at its listed size, and every listed file must be in the zip (installPack
 * refuses anything else on a player's machine, so a mismatch caught here is a broken release caught before it ships).
 *
 * About 9,600 files and 450 MB: every file and the zip are hashed as streams, one at a time.
 */
const crypto = require('node:crypto');
const nodeFs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl');
const { validPackJson } = require('./packs.cjs');
const { RUNTIME } = require('./runtime.cjs');

const PACK_ZIP = 'ASCENT-pack.zip';
const TOP_DIRS = ['dist', 'shell'];
/** The running shell starts from main.cjs and forks packWorker.cjs from its own folder: a pack without either cannot run. */
const REQUIRED = ['shell/main.cjs', 'shell/packWorker.cjs'];
const PLAIN_SEMVER = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

async function hashFile(fs, file, algorithm, encoding) {
  const hash = crypto.createHash(algorithm);
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest(encoding);
}

/** Every file under `root/<top>`, as posix paths relative to `root`. Symlinks and other oddities are refused. */
function walk(fs, root, rel, out) {
  for (const ent of fs.readdirSync(path.join(root, ...rel.split('/')), { withFileTypes: true })) {
    const child = `${rel}/${ent.name}`;
    if (ent.isDirectory()) walk(fs, root, child, out);
    else if (ent.isFile()) out.push(child);
    else throw new Error(`pack stage: ${child} is not a plain file or folder`);
  }
  return out;
}

/** The zip's file entries: name -> uncompressed size (folder entries skipped). Duplicate names are refused. */
function zipEntries(zipFile) {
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

/**
 * The pack.json for the staged pack at `root` and its zip. Rejects (with the offending path in the message) when the
 * shell is incomplete, the zip and the stage disagree, or the result is not a valid pack.json.
 * @param {{ version: string, runtime: number, root: string, zipFile: string, fs?: typeof import('node:fs') }} o
 */
async function packManifest({ version, runtime, root, zipFile, fs = nodeFs }) {
  if (!PLAIN_SEMVER.test(String(version))) throw new Error(`pack version "${version}" is not a plain semver`);
  for (const top of TOP_DIRS) {
    if (!fs.existsSync(path.join(root, top))) throw new Error(`pack stage has no ${top}/ folder (${path.join(root, top)})`);
  }
  const paths = TOP_DIRS.flatMap((top) => walk(fs, root, top, [])).sort();
  for (const need of REQUIRED) {
    if (!paths.includes(need)) throw new Error(`pack stage is missing ${need}: the shell cannot run without it`);
  }
  const files = [];
  for (const p of paths) {
    const abs = path.join(root, ...p.split('/'));
    files.push({ path: p, size: fs.statSync(abs).size, sha256: await hashFile(fs, abs, 'sha256', 'hex') });
  }

  const inZip = await zipEntries(zipFile);
  const listed = new Map(files.map((f) => [f.path, f.size]));
  for (const [name, size] of inZip) {
    if (!listed.has(name)) throw new Error(`the zip holds ${name}, which the stage does not (the zip must be exactly dist/ and shell/)`);
    if (listed.get(name) !== size) throw new Error(`the zip holds ${name} at ${size} bytes, the stage at ${listed.get(name)}`);
  }
  for (const f of files) if (!inZip.has(f.path)) throw new Error(`the zip is missing ${f.path}`);

  const manifest = {
    version, runtime, file: PACK_ZIP,
    size: fs.statSync(zipFile).size,
    sha512: await hashFile(fs, zipFile, 'sha512', 'base64'),
    files,
  };
  if (!validPackJson(manifest)) throw new Error('the built pack.json is not valid (validPackJson)');
  return manifest;
}

async function main(argv) {
  const [stageDir, zipFile, version] = argv;
  if (!stageDir || !zipFile || !version) throw new Error('usage: node packBuild.cjs <stageDir> <zip> <version>');
  if (path.basename(zipFile) !== PACK_ZIP) throw new Error(`the zip must be named ${PACK_ZIP}`);
  const manifest = await packManifest({ version, runtime: RUNTIME, root: stageDir, zipFile });
  const out = path.join(path.dirname(zipFile), 'pack.json');
  nodeFs.writeFileSync(out, `${JSON.stringify(manifest)}\n`);
  const mb = (manifest.size / 1024 / 1024).toFixed(1);
  console.log(`pack.json: v${manifest.version}, runtime ${manifest.runtime}, ${manifest.files.length} files, ${mb} MB zip -> ${out}`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`packBuild: ${e?.message ?? e}`);
    process.exit(1);
  });
}

module.exports = { packManifest };
