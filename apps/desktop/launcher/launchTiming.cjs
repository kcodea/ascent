'use strict';

// Timing and limits for the desktop launcher. The one place these numbers live.
module.exports = {
  CHARGE_MS: 500, RIPPLE_MS: 500, RECEDE_MS: 500, REDUCED_FADE_MS: 300,
  LIGHT: '#fff3cf',
  LIGHT_FULL_GRACE_MS: 1000, // shell proceeds if the page never says the light is full
  LIGHT_ON_GRACE_MS: 300,    // shell proceeds if the game never says it is covered
  TOP_HOLD_MS: 1000,         // the revealed game window stays above the taskbar this long, then is a normal window
  CHECK_HOLD_MS: 8000, STALL_MS: 45000, LOAD_STALL_MS: 60000,
  WIDTH: 1280, HEIGHT: 720, BACKGROUND: '#03060e',
};
