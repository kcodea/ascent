import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Systems',
  text: 'Extra copies of an Equip minion now add charges to its Equipment.',
  details: [
    'Play a second Alchemist Frank and your Bloodpot has 2 charges. A Gilded copy adds 1 too.',
    'Each turn you start with 1 charge for every copy on your board.',
    'Leash can no longer return a Houndmaster that gave you the Leash.',
  ],
});
