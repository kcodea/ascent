import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-22',
  category: 'Balance',
  text: "Season 1 begins, with three locations: Cascades, The Sunken Archive and The Emberforge.",
  launcher: { picture: 'locations/sunkenarchive/flat.webp' },
  details: [
    "Each game is played at one of the three, picked at random when you press Play. You see it before you choose a hero. In Practice you can choose.",
    "All three share the same cards, but each has its own five types.",
    "Cascades: Beasts, Demons, Dragons, Dwarves and Kobolds.",
    "The Sunken Archive: Beasts, Demons, Dragons, Kobolds and Undead.",
    "The Emberforge: Demons, Dragons, Dwarves, Kobolds and Undead.",
    "Minions, spells and runes only show up where their type does.",
    "Ranked and Ranked Duos start over: everyone is back at Bronze I with 0 MMR.",
    "Your Career page can show one season or one location at a time.",
    "Opponents are generated at first. Real games take their place as people play.",
    "Ranked games played on an older version of the game no longer change your rank. Update to play Season 1.",
  ],
});
