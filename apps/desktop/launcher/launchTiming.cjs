'use strict';

// Timing and limits for the desktop launcher. The one place these numbers live.
module.exports = {
  // Enter Ascent: the launcher fades to black (FADE_MS), the game is shown under the same black, then the game fades
  // its cover away onto the main menu (RECEDE_MS). LIGHT is that cover's colour (the name is from the first design).
  FADE_MS: 500, RECEDE_MS: 600, REDUCED_FADE_MS: 300,
  LIGHT: '#000000',
  LIGHT_FULL_GRACE_MS: 1000, // shell proceeds if the page never says the light is full
  LIGHT_ON_GRACE_MS: 300,    // shell proceeds if the game never says it is covered
  TOP_HOLD_MS: 1000,         // the revealed game window stays above the taskbar this long, then is a normal window
  CHECK_HOLD_MS: 8000, STALL_MS: 45000, LOAD_STALL_MS: 60000,
  WIDTH: 1280, HEIGHT: 720, BACKGROUND: '#03060e',
};
