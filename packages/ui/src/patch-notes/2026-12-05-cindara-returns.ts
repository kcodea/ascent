import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-05',
  category: 'Balance',
  text: 'Cindara is back, with her own Ancients. You can pick her again in Play and Practice.',
  details: [
    'Hoard: every 4 friendly deaths, summon a Whelp that attacks right away, then improve your Whelps +2/+2.',
    'Death: your first Whelp that dies each combat rises at full size and attacks right away.',
    'Fortune: whenever you summon a Whelp, gain 1 Gold next turn.',
    "War: Hoard's +2/+2 goes to all your Dragons, not just Whelps.",
    'Genesis: the first time Hoard triggers each combat, get a Cindara Whelp in your hand. It keeps growing with Hoard.',
    'Time: Start of Combat, trigger Hoard.',
    "Bonds: Hoard's buff is +4/+4.",
  ],
  launcher: { about: { type: 'hero', id: 'cindara' } },
});
