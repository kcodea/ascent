/**
 * Utility-process entry: download and unpack one pack off the main process.
 *
 * Receives one message `{ dir, pack, zipUrl }` over `process.parentPort`, runs `installPack`, posts
 * `{ type: 'progress', percent }` (only when the whole percent changes) and finally `{ type: 'done', ok, why? }`, then exits.
 * Wiring only: the logic and its tests live in packInstall.cjs.
 */
const fs = require('node:fs');
const { installPack, fetchToFile, freeBytesOf } = require('./packInstall.cjs');

const port = process.parentPort;

port.once('message', async (event) => {
  const { dir, pack, zipUrl } = event.data;
  let lastPercent = -1;
  const result = await installPack({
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
  port.postMessage({ type: 'done', ok: result.ok, ...(result.ok ? {} : { why: result.why }) });
  process.exit(0);
});
