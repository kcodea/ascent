import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-29',
  category: 'Balance',
  launcher: { about: { type: 'hero', id: 'nexus' } },
  text: 'New hero: The Shard Weaver. She starts the game with The Core, a minion that makes the minions on both sides of it stronger.',
  details: [
    'At the End of Turn, The Core gives Attack to the minions on its left and Health to the minions on its right.',
    'The first Shop of each turn holds a Shard, and a refresh can hold one too. A Shard makes The Core stronger or gives it a Rally or an Echo.',
    'Shards are worth more at higher Shop Tiers.',
    'The 6th Shard awakens The Core: choose 1 of 3 new powers for it.',
    'She has Ancients of her own.',
  ],
});
