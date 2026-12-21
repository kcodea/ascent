import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-21',
  category: 'Systems',
  text: 'Dwarves, Demons, Spirits, Mechs and Neutral minions each have their own animation when they buff your other minions, in place of the ribbon they all shared. Paragon and Standard Bearer have one too, and it lights each minion in its own tribe\'s color.',
  details: [
    'Each minion\'s stats go up as the effect reaches it.',
    'It shows in the Shop, at the start and end of your turn and in combat, for you and for your opponent.',
    'Minions that already had a buff animation of their own keep it.',
  ],
});
