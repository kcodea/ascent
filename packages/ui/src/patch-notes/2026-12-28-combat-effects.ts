import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-28',
  category: 'Systems',
  text: 'New effects for triggers, keywords and buffs on minions.',
  details: [
    'A Shout and other triggers now play on the medallion of the minion.',
    'A keyword gained, a Rebirth and a buff now show in the color of the tribe.',
    'Flurry, Critical Strike and Blade Mastery have new effects in front of the minion.',
    'A minion that is Immune while attacking now wears a clear dome.',
    'You can now see a minion lose a keyword in the middle of an attack.',
  ],
});
