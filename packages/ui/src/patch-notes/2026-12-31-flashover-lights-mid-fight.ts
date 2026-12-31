import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Systems',
  text: 'Flashover now shows its fuse in the same fight it evolves in. Before, a Smolder that evolved during combat gave the Attack without it.',
  details: ['When Flashover itself gains Health in combat, its own fuse lights too.'],
});
