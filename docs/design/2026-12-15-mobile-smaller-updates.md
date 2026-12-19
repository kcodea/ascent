# Smaller phone updates: findings and a decision for the owner

**Status: NOT built. This needs an owner decision about hosting first.** Written 2026-12-15 while working through the
mobile list; item 2 was "download only the files that changed, not the full 270 MB each time".

## What an update costs today

Every game release, a phone downloads the whole phone pack again: one 270 MB zip (R-MOBILE-PACK-01,
R-MOBILE-UPDATE-01). The app asks first and shows the size.

## How much actually changes

Measured on a real production build (the phone pack, 7,048 files, 291 MB):

| Part | Files | Size | Changes in a typical release? |
|---|---|---|---|
| Images | 4,713 | 188 MB | Only the art that was added or repainted |
| Sound | 2,243 | 80 MB | Only new or re-cut clips |
| Code (JS, CSS, HTML, JSON) | 89 | 24 MB | Nearly all of it, every release |

So a typical balance or bug-fix release changes about **24 MB** (roughly 6 MB compressed), not 270 MB. A content
release (a new card set) adds its new art on top. Per-file updates would cut a typical update by about 90%.

## Why this is not a quick change

I read the update library's source (`@capgo/capacitor-updater` 9.1.2, `DownloadService.java`). Its per-file mode works
like this:

1. The feed gives a list: every file's path, hash and its own download address.
2. For each file the library looks in two places before downloading: the app's built-in files, and a download cache
   it keeps in the phone's cache folder. It does **not** look at the game that is currently installed.
3. Anything not found is downloaded from that file's own address.

Three consequences:

- **Every file needs its own web address.** GitHub Releases, where the pack lives now, holds a handful of files per
  release, not 7,000. Per-file updates need somewhere new to host the loose files.
- **The first install has to be per-file too** (about 7,000 small downloads in parallel instead of one zip), or the
  cache starts empty and the first update re-downloads everything anyway.
- **The cache is a second copy.** The phone holds the installed game (291 MB) and the cache (up to another 291 MB),
  and iOS and Android may empty a cache folder when storage is tight, after which the next update is a full one again.

## Options

| | What | Typical update | Cost |
|---|---|---|---|
| **A. Leave it** | Whole pack each time, asks first | 270 MB | Nothing. Fine for a closed beta |
| **B. Per-file, hosted on Cloudflare** | Each release also uploads the loose files to Cloudflare (R2 storage, or a Pages project), named by content hash so unchanged files are uploaded once and shared by every release. `phone.json` gains the file list. The zip stays as the fallback | About 6 MB | A new Cloudflare bucket or project (R2: free up to 10 GB stored and with no download fees; the game would use well under 1 GB). Release pipeline and ship get another step. Roughly double the storage on the phone |
| **C. Two packs** | Split the pack into "code" (24 MB, every release) and "art and sound" (267 MB, only when it changes), each its own zip on GitHub | 24 MB most releases, 270+ on content releases | No new hosting. But the update library installs one bundle, not two, so this needs a small native plugin of our own to assemble them, which is a new app version in the stores and new native code to maintain |

## Recommendation

**A for the beta, then B before public launch.** B reuses a mechanism the library already has and tests (no native
code of ours), and Cloudflare already hosts the Versus and friends servers. It needs your go-ahead because it creates
a new public storage location on your Cloudflare account and adds a step to Ship Ascent.

If you approve B, the work is: the file list in `phonePackBuild.mjs`; an upload step that skips files already there;
`phone.json` gaining `files` and a base address; the boot page and `mobileUpdate.ts` using the list when present and
the zip otherwise; an emulator case that updates by files. About two to three days, and all of it provable in the
emulator except the real upload.

## Smaller things that help now, with no decision needed

- The download already asks first and shows the size.
- Voice lines (46 MB of the sound) could load on demand instead of living in the pack. That is a game change, not an
  update-system change, and helps every platform.
