import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'Balance: Culling Knife, Time Capsule and four more changes.',
  details: [
    'Culling Knife: destroy a friendly non-Beast and give its stats to a random Beast. It was Umbra that took them.',
    'Time Capsule: Quest: survive a turn. Reward: Discover a minion from the tier above you.',
    'Mercenary is now Tier 3. It was Tier 4.',
    'Pocket Watch: sell 4 minions. It was 6.',
    'Triple Seeker: play 5 minions of its type. It was 6.',
    'Paragon has clearer text. It works the same.',
  ],
});
