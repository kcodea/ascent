# 2026-12-13 — The installed game is one file (`game.pak`), and an update writes one file

Follows `2026-12-13-desktop-async-reads.md`. Steps 3 and 4 of the hard disk plan, which turned out to be one job. Rule
**R-DESKTOP-PAK-01** (foundation). Branch `perf/desktop-game-archive`.

## Why

A player's 2013 hard disk sat at 100% while the game ran. The web build is about 9,600 files and 490 MB
(`packInstall.cjs`). As loose files each is its own open, its own antivirus scan and, on a hard disk, its own seek. And
since 0.2.30 every update unzipped all 9,600 again and hashed each one. That fits the player's "started a few patches
ago". The cause was read from the code and the graph; no hard disk was available to measure.

## The design, and why it needs no new installer

`apps/desktop/gamePak.cjs`: `game.pak` = an 8 byte magic, the index length, a JSON index (`path -> [offset, size]`), then
every file's bytes end to end (the page and its scripts first, then by path). `openPak` keeps ONE file handle open and
answers each request with one positioned read; a broken pak is "no pak".

- **Where it is made.** The release workflow packs `apps/web/dist` IN PLACE after `release.json` is written. The
  installer (`extraResources`) and the game pack (`cp -R apps/web/dist`) both take that folder, so both get the pak with
  no change to `electron-builder.json`. `release.json` also stays loose, for the artifact upload.
- **No boot change, no RUNTIME bump.** The installed boot only needs `<pack>/dist` and a `pack.json` that lists the
  files. The pak is one more listed file, hashed at install like any other. A player's CURRENT shell installs a pak pack
  correctly (`installPack` is generic), and the pak pack's own shell knows how to serve it.
- **Serving.** `appProtocol.cjs` asks the pak first, then the folder (a file beside the pak, a dev run, the zip exe).
  Headers are untouched.
- **The launcher** only asked "does this picture exist?" with `fs.existsSync`; `main.cjs` hands it `distFs`, which also
  asks the pak.
- **Updates.** Nothing in the updater changed. A pak pack is about 25 files, so the unzip writes one large file and the
  verify hashes one. The download and its hash are as before.

## Proof it runs

The desktop release workflow runs on a pull request that touches `apps/desktop/**`: it builds the installer and the
pack, and smoke-tests the built app three ways (built-in, behind the launcher, from a game pack). The smoke report now
carries `pakFiles` and `fromPak`, and each of those steps FAILS unless the pak answered requests. The broken-pack
fallback smoke still runs.

## Measured

2,632 art files (171 MB), 8 requests at a time, warm cache, SSD:

| | loose folder | game.pak |
|---|---|---|
| files opened | 2,632 | 0 (one handle, opened once) |
| time to serve all | 368 to 507 ms | 277 to 339 ms |

Packing them took 1.9 s. Not measured: a hard disk, a cold cache, the full 9,600 file build, update time.

## Not done

- The update download is still the whole game (about 490 MB). A patch that sends only what changed is a separate job.
- The files inside the pak are in path order, not the exact order a launch asks for them.
- `scripts/package-desktop.mjs` (the local zip exe) still copies loose files; the shell serves those as before.
