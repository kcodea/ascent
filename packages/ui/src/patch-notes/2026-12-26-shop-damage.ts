import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-26',
  category: 'Systems',
  text: 'Damage your minions take in the Shop now plays its animation and shows damage numbers, as it does in combat.',
  details: ['Gilded Fel Spikes deals its damage twice in the Shop, as it does in combat, instead of once for double.', 'Fel Spikes and Gasket play their attacks in the Shop and at End of Turn.', 'Health, deaths and reactions wait for the hit to land.'],
});
