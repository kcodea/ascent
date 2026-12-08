/**
 * Utility-process entry: download and unpack one pack off the main process.
 *
 * Receives one message `{ dir, pack, zipUrl }` over `process.parentPort`, runs `installPack`, posts
 * `{ type: 'progress', percent }` (only when the whole percent changes) and finally `{ type: 'done', ok, why?, detail? }`.
 * It exits a moment after `done` (not at once, so that last message is never lost); the parent treats an exit before
 * `done` as a failed install.
 * Wiring only: the logic and its tests live in packInstall.cjs.
 */
const fs = require('node:fs');
const { installPack, fetchToFile, freeBytesOf } = require('./packInstall.cjs');

const port = process.parentPort;
/** How long the worker stays after posting `done`, so the message is delivered before the process goes. */
const EXIT_DELAY_MS = 250;

port.once('message', async (event) => {
  let result;
  try {
    const { dir, pack, zipUrl } = event.data;
    let lastPercent = -1;
    result = await installPack({
      fs,
      dir,
      pack,
      zipUrl,
      fetchTo: (url, file, onBytes, signal) => fetchToFile(url, file, onBytes, signal, { fs }),
      freeBytes: (d) => freeBytesOf(d, { fs }),
      onProgress: (percent) => {
        if (percent === lastPercent) return;
        lastPercent = percent;
        port.postMessage({ type: 'progress', percent });
      },
    });
  } catch (e) {
    result = { ok: false, why: 'io', detail: String(e?.message ?? e) };
  }
  port.postMessage({ type: 'done', ok: result.ok, ...(result.ok ? {} : { why: result.why, ...(result.detail ? { detail: result.detail } : {}) }) });
  setTimeout(() => process.exit(0), EXIT_DELAY_MS);
});
