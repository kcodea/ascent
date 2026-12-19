'use strict';

// Timing and limits for the desktop launcher. The one place these numbers live.
module.exports = {
  // Enter Ascent: the WHOLE SCREEN fades to black (FADE_MS): the game window, covered in black, is raised over
  // everything and its window opacity goes 0 to 1. Then the game fades its cover away onto the main menu (RECEDE_MS).
  // LIGHT is that cover's colour (the name is from the first design).
  FADE_MS: 1200, RECEDE_MS: 1200, REDUCED_FADE_MS: 300,
  BLACK_HOLD_MS: 100,        // a beat of full black before the game shows its emblem (which is now the rest on black)
  // How often the shell steps the window opacity during the fade. It must be well UNDER one screen frame: the app's
  // timers only fire on a ~16.3 ms system beat (measured in the real shell, 2026-12-08), so asking for 16 ms made about
  // one step in twenty arrive 31 ms late, which showed as a pulse in the fade. Asking for 1 ms gets every beat, evenly.
  FADE_STEP_MS: 1,
  LIGHT: '#000000',
  LIGHT_ON_GRACE_MS: 300,    // the fade starts anyway if the game never says it is covered
  LAUNCHER_LINGER_MS: 4000,  // the hidden launcher window lives this long after the hand-off, so its Enter sound rings out
  TOP_HOLD_MS: 1000,         // the revealed game window stays above the taskbar this long, then is a normal window
  CHECK_HOLD_MS: 8000, STALL_MS: 45000, LOAD_STALL_MS: 60000,
  WIDTH: 1280, HEIGHT: 720, BACKGROUND: '#03060e',
};
