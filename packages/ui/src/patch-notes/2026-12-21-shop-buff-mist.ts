import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-21',
  category: 'Systems',
  text: 'Buffs to minions in the Shop have a new look. Purple mist swirls from your spell or your minion to each Shop minion, and its stats go up as the mist lands.',
  details: [
    'In combat, a minion that buffs the Shop now shows it right above itself: the word Shop, and the Attack and Health gained. A purple light runs along the Shop\'s side of the board.',
    'One glowing circle means one Shop minion gets the buff, and three mean the whole Shop does.',
    'Right Hand Hank\'s Echo now shows in combat. Before, you only saw it back in the Shop.',
  ],
});
