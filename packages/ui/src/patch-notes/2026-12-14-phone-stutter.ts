import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-14',
  category: 'Systems',
  text: 'Fixed a stutter on phones where a game could run choppy from start to finish, with the screen pulsing slightly in and out.',
  details: [
    'It struck some launches and not others. When it did, the shop, drags and fights all ran at a fraction of their normal speed.',
  ],
});
