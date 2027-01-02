import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Systems',
  text: 'The hero attack at the end of a fight now always plays in full, win or lose.',
  details: [
    'You can still skip the minions\' fight. Returning to the Shop and the Summary open once the hit has landed.',
    'The gem beside the board now shows what it does: yellow fast forwards the fight, grey cannot be pressed, and bright blue takes you back to the Shop.',
  ],
});
