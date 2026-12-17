import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'Fel Spikes has a new attack: a fel crystal goes right through each minion it hits, then shatters.',
  details: [
    'Hellfire, Wildfire, Pitchforks, Imp Legion and Mirror Sheen use it too. Damage is unchanged.',
    'The damage number now appears as the crystal hits, also when Fel Spikes dies on its own attack.',
  ],
});
