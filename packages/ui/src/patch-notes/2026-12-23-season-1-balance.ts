import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-23',
  category: 'Balance',
  text: 'Season 1 balance: ten minions changed.',
  details: [
    'Soulminer: you now pick the minion. Shout: cast 2 Rubies on a friendly minion, and transfer Rubies from adjacent minions to it.',
    'Demon Horse is now a Demon and a Beast.',
    'Gangplank: 3/5 to 4/5. A card added to your hand now gives a random friendly Dwarf +3/+2 (was +2/+2).',
    'Coinfire: 3/5 to 3/6. Every 6 Gold spent now gives your Dwarves +2/+2 (was +3/+1).',
    'Doubletap Brewer: 4/2 to 4/3.',
    'Recruiter: 4/4 to 4/6.',
    'Young Thane: 5/4 to 5/5.',
    'Pourman: 2/4 to 3/4.',
    'Sailsey: 1/4 to 2/5.',
    'Piggy: 1/3 to 2/3.',
  ],
});
