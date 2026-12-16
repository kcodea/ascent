import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-12',
  category: 'Systems',
  text: 'The menus have a new look for the section you are on, and the mode panel now slides away and back when you change mode.',
  details: [
    'The section you are on glows blue over a gold line, with motes rising from it. Play has turning rays of light.',
    'The mode row is one bar with every option the same width, and the picked option is a raised blue plate.',
    'Changing mode slides the side panel off and brings the new one in, with a soft sound, a glow on its edge and a burst of motes as it lands.',
    'The player card in the middle now fades out and in on a mode change. It no longer slides.',
    'The side panel header shows the emblem of the mode you picked.',
    'Shop now lights up in the top bar while the Pack Shop is open.',
    'The Mode button leaves the side rail whenever another screen covers the home.',
    'The Settings button on the side rail sits in a coin like the others.',
    'Fixed cramped spacing at the top of the Room Name and Modifier boxes in a Versus room.',
  ],
});
