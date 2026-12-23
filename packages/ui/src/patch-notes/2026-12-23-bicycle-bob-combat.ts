import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-23',
  category: 'Balance',
  text: 'Stats from Bicycle Bob in combat now last for that fight only, as its text says. Stats it gives in the Shop still stay.',
  details: [
    'Engraved minions still keep what Bicycle Bob gives them in combat.',
    'Permanent stats gained in combat now show the name of the card or rune that gave them. Before, many of them said "Flowing Monk".',
  ],
});
