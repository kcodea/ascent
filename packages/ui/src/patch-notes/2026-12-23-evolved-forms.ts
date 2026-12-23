import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-23',
  category: 'Balance',
  text: 'Season 1 balance: three evolved minions changed.',
  details: [
    "Vault Lord: now has Taunt and Resilient Ward. When this is attacked, give the enemy's Attack to adjacent minions. (Was Ward, and +5/+5 for every 10 Gold spent.)",
    'Kong: its Rally now gives all your Beasts +8/+8 (was only your right-most Beast).',
    'Pit Lord: 5/6 to 5/7.',
  ],
});
