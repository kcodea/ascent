import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  text: 'The Shard Weaver has two Shop spells of her own, and only her Shop offers them: Matching Cut and Shardfall.',
  details: [
    'Matching Cut (Tier 3, 1 Gold): Add 2 copies of the last Shard you bought to the Shop.',
    'Shardfall (Tier 5, 2 Gold): Refresh the Shop with 4 different Shards.',
    'Cast in combat or at End of Turn, the Shards are in your next Shop.',
  ],
});
