import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Balance',
  text: 'Quests now reset, and Evolve minions are no longer Quests.',
  details: [
    'After a Quest completes, it resets at the start of your next turn. You can complete it again.',
    'Progress you make after a Quest completes and before it resets does not count.',
    'Evolve minions now read "When you do this, Evolve into that." They are not Quests. Bounty Board and Questie ignore them.',
    'Evolve minions: Silverback, Sparky, Earphones, Suulo, Young Thane, Vault Guard, Little Batty and Pocket Watch.',
    'Triple Seeker picks a new type each time its Quest resets. It can pick the same type again.',
    'Time Capsule: survive 2 turns (was 1).',
    'Questie: Discover a Quest minion. It costs 2 Gold (was 3) and no longer gives Again!.',
    'Again! is removed from the game.',
  ],
});
