/**
 * Smoke-mode console-error classifier (pure, so it can be unit-tested). A console error is a REMOTE NETWORK REFUSAL only when it is
 * a CORS block or a Chromium net::ERR_* AND it names an http(s):// URL (in the message or the console event's sourceId). Anything
 * else, notably a failed app:// load whose "Failed to load resource: net::ERR_*" line carries no URL, stays a plain console error.
 */
function isRemoteNetworkError(message, sourceId) {
  if (!/blocked by CORS policy|net::ERR_/.test(message)) return false;
  return /https?:\/\//i.test(`${message}\n${sourceId ?? ''}`);
}
/**
 * Which files a smoke run started from and the version it ran as, for every smoke report: `boot` is boot.cjs's choice
 * (globalThis.__ascentBoot; null when main.cjs was started without boot), `version` is app.getVersion() (boot sets it to
 * the pack's version on the pack path). The CI pack smokes require these.
 */
function smokeIdentity(boot, version) {
  return { ranFrom: boot && !boot.builtIn ? 'pack' : 'built-in', version };
}
module.exports = { isRemoteNetworkError, smokeIdentity };
