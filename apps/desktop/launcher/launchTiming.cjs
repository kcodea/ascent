'use strict';

// Timing and limits for the desktop launcher. The one place these numbers live.
module.exports = {
  // Enter Ascent: the WHOLE SCREEN fades to black (FADE_MS): the game window, covered in black, is raised over
  // everything and its window opacity goes 0 to 1. Then the game fades its cover away onto the main menu (RECEDE_MS).
  // LIGHT is that cover's colour (the name is from the first design).
  FADE_MS: 1200, RECEDE_MS: 1200, REDUCED_FADE_MS: 300,
  BLACK_HOLD_MS: 400,        // the screen rests on full black this long before the game starts fading in
  FADE_STEP_MS: 16,          // how often the shell steps the window opacity during the fade
  LIGHT: '#000000',
  LIGHT_ON_GRACE_MS: 300,    // the fade starts anyway if the game never says it is covered
  LAUNCHER_LINGER_MS: 4000,  // the hidden launcher window lives this long after the hand-off, so its Enter sound rings out
  TOP_HOLD_MS: 1000,         // the revealed game window stays above the taskbar this long, then is a normal window
  CHECK_HOLD_MS: 8000, STALL_MS: 45000, LOAD_STALL_MS: 60000,
  WIDTH: 1280, HEIGHT: 720, BACKGROUND: '#03060e',
};
