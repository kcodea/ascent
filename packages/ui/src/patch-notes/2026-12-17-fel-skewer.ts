import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-17',
  category: 'Systems',
  text: 'Fel Spikes has a new attack: a fel crystal goes right through each minion it hits, then shatters.',
  details: [
    'The damage number now appears as the crystal hits, also when Fel Spikes dies on its own attack.',
    'Fel Spikes no longer shows an extra volley when another minion triggers its Echo.',
    'When Echohorn triggers an Echo, it now shows one clear signal, and the damage waits for the crystals to land.',
  ],
});
