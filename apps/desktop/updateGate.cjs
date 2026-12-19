/**
 * The R8 gate: whether this launch may use updates at all. Its own tiny file so boot.cjs can ask without
 * bundling electron-updater (updater.cjs re-exports both).
 */

/** One switch for the whole updater (a Steam build flips it: Steam updates the game itself). */
const UPDATES_ENABLED = true;

function updatesAllowed({ isPackaged, env, hasUpdateConfig }) {
  return UPDATES_ENABLED && !!isPackaged && env.ASCENT_SMOKE !== '1' && env.ASCENT_NO_UPDATE !== '1' && !!hasUpdateConfig;
}

module.exports = { UPDATES_ENABLED, updatesAllowed };
