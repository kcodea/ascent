import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-21',
  category: 'Systems',
  text: 'Cards that can only target your own minions now say "friendly". Before, some said "a minion", as if they could also target the Shop. None of them work any differently.',
  details: [
    'Eyes of Aresmar: "Make a friendly Tier 4 or lower minion Golden."',
    'Last Stand, Executioner\'s Edge, Field Maneuvers and Flutter: "Give a friendly minion …"',
    'Warding, Splintered and Dark Rubies: "Give a friendly minion …"',
  ],
});
