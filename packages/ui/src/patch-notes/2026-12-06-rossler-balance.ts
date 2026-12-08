import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-06',
  category: 'Balance',
  text: "Rossler's faces and two of his Ancients are reworked.",
  details: [
    'Handsome: now heals up to 4 times per combat (was 2).',
    'Intelligent: End of Turn, get a copy of the first Shop spell you cast this turn (was the last).',
    'Charming: when one of your minions is attacked, it gains Ward. 2 times per combat. (Was: Start of Combat, give 2 friendly minions Ward.)',
    'Ancient of Death: now 3 times per combat (was 2).',
    'Ancient of Fortune: the first 2 minions you buy each turn give a Shop spell of their Tier (was the first 1).',
  ],
  launcher: { about: { type: 'hero', id: 'rossler' } },
});
