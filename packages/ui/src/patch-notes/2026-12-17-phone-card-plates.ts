import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'Phone app: card plates no longer disappear, and picking a target no longer opens the card.',
  details: [
    'The phone app uses much less memory through a whole game, which should stop late-round crashes. Sounds have no echo on a phone, and the trip back to the Shop is simpler.',
    'The Ancient awakening uses far less memory on a phone, which should stop it sending you back to the main menu.',
    'Hero select has no Back button, and the hero thumbnails line up with the hero card.',
    'At hero select, the tribes are now navy cards with the tribe name in its color.',
    'Looking at the Beach, Coral Reef or Simple Glass plate used to hide the plate on every card until you restarted.',
    'In the Collection, the Preview button no longer covers the close button.',
    'Tapping a minion to target it with a Shout, Equipment or hero power used to enlarge it as well.',
  ],
});
