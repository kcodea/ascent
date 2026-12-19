'use strict';

const { CHECK_HOLD_MS, STALL_MS, LOAD_STALL_MS } = require('./launchTiming.cjs');

/**
 * @typedef {'off' | 'checking' | 'current' | 'downloading' | 'ready' | 'error'} UpdateState
 * @typedef {{
 *   load: { label: string, percent: number, tryAgain: boolean },
 *   update: null | { label: string, percent: number | null },
 *   install: 'hidden' | 'dim' | 'lit',
 *   enter: 'dim' | 'lit',
 * }} LauncherView
 */

/** Integer 0..100 from any number-ish value; anything unusable is 0. */
function clampPercent(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, Math.floor(value)));
}

function loadPercent(done, total) {
  if (typeof done !== 'number' || typeof total !== 'number') return 0;
  if (!(total > 0) || Number.isNaN(done)) return 0;
  return clampPercent((100 * done) / total);
}

function withVersion(prefix, version) {
  return version ? `${prefix} V${version}` : prefix;
}

/**
 * What the launcher shows, from loading numbers, updater state and elapsed times.
 * Pure: the caller supplies `now`.
 * @param {object} input
 * @returns {LauncherView}
 */
function launcherView(input) {
  const { now, startedAt, load, update, installing, installFailed, justInstalled, resumable, enterLatched } = input;

  const stalledLoad = !load.loaded && !(now - load.lastProgressAt < LOAD_STALL_MS);
  const loadFailed = load.failed || stalledLoad;

  let loadRow;
  if (loadFailed) loadRow = { label: 'The game did not load.', percent: 0, tryAgain: true };
  else if (load.loaded) loadRow = { label: 'Ready', percent: 100, tryAgain: false };
  else loadRow = { label: 'Loading', percent: loadPercent(load.done, load.total), tryAgain: false };

  let updateRow = null;
  let install = 'hidden';
  let gate = false;

  if (installing) {
    updateRow = { label: withVersion('Installing', update.version), percent: null };
  } else if (installFailed) {
    updateRow = { label: 'The update could not start. You can play now.', percent: null };
    gate = true;
  } else if (update.state === 'ready') {
    updateRow = {
      label: resumable ? 'Match in progress. Update after your match.' : update.version ? `V${update.version} downloaded` : 'Update downloaded',
      percent: 100,
    };
    install = 'lit';
    gate = resumable;
  } else if (update.state === 'downloading') {
    updateRow = { label: withVersion('Downloading', update.version), percent: clampPercent(update.percent) };
    install = 'dim';
    gate = now - update.percentMovedAt >= STALL_MS;
  } else {
    if (justInstalled) updateRow = { label: `V${justInstalled} complete`, percent: 100 };
    gate = update.state === 'checking' ? now - startedAt >= CHECK_HOLD_MS : true;
  }

  const enterLit = load.loaded && !loadFailed && !installing && (enterLatched || gate);

  return { load: loadRow, update: updateRow, install, enter: enterLit ? 'lit' : 'dim' };
}

module.exports = { launcherView };
