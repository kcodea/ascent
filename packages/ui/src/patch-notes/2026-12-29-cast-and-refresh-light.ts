import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Systems',
  text: 'New effects for casting spells and for refreshing the Shop.',
  details: [
    'A spell with no target, like Gold Pouch, shrinks where you let it go, turns to light and drifts away.',
    'A Choose One spell with no target, like Apples, does the same with the option you pick.',
    'A spell aimed at a minion, Choose One spells included, lands on it as a puff of blue sparks.',
    'Pressing Refresh sweeps a bar of light across the button, and glowing motes fly off its far end.',
    'None of them ripples the table any more.',
  ],
});
