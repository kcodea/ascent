import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Systems',
  text: 'The Summary after a fight has a new look. It pours out of the gem, shows your chance to win and to lose on one bar, and shows what you keep under it.',
  details: [
    'It now also shows what a fight gave your Shop, your Rubies, cards in your hand and more, which it used to leave out.',
    'Gains for the next Shop only, like Gold and free rerolls, are blue.',
    'Your Procs and the fight log are behind the Log button.',
  ],
});
