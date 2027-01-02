import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Balance',
  text: 'The Shard Weaver has a ninth Awakening: the Boundless Core.',
  details: [
    "Boundless Core: The Core's Echo and Rally reach all friendly and summoned minions.",
    'Boundless Shard (2 Gold): Give the Core "Echo and Rally: give friendly and summoned minions +2/+2". It is +3/+3, +4/+4 and +5/+5 at Shop Tiers 4, 5 and 6.',
    'A minion summoned later in the fight gets the Echo and every Rally so far.',
  ],
});
