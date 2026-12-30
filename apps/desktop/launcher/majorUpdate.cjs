'use strict';

/**
 * THE MAJOR UPDATE the launcher's parchment opens (owner 2026-12-30: "add a link to the major update page in like a
 * parchment with a sword stabbed into the updater"). A big update has its own page on projectascent.app
 * (apps/site/updates/<slug>). For the next one: change this, and the picture on the parchment (art/major-update.webp).
 * `null` takes the parchment off the launcher.
 *
 * The page is only ever told the name. The address stays here, in the main process, so the page cannot choose what opens.
 */
const MAJOR_UPDATE = Object.freeze({
  name: 'Shards & Stories',
  url: 'https://projectascent.app/patch-notes/shards-and-stories',
});

module.exports = { MAJOR_UPDATE };
