import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-21',
  category: 'Systems',
  text: 'Fixed: a Gilded minion in the Shop now shows the stats you get when you buy it. It was counting its Shop buffs twice.',
  details: [
    'Gilding doubles a minion\'s own stats. Buffs on it count once, in the Shop and after you buy it. What you get has not changed.',
    'With Rune of the Grim Toast, the buff list on a Dwarf in the Shop now includes the Undead Aura.',
  ],
});
