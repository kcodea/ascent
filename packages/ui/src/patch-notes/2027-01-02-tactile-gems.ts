import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2027-01-02',
  category: 'Systems',
  text: 'The Freeze and End Turn gems now feel like real buttons: they slide out of their sockets and sink in with a knock when you press them.',
  details: [
    'The Freeze gem stays sunk, with its light out, while the Shop is frozen.',
    'In a fight, a raised and glowing gem can be pressed. A sunk, grey one cannot.',
  ],
});
