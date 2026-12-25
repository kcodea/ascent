import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-24',
  category: 'Balance',
  text: 'The Undead Aura now counts once when you triple an Undead. Aura from some cards was counted three times.',
  details: ['A 2 Attack minion with a +10 Aura triples into 14 Attack.', 'Inspecting an Undead now shows an Undead Aura line with the full amount.'],
});
