// @vitest-environment jsdom
/**
 * THE LIST OF SYNCED SETTINGS (R-SETTINGS-SYNC-01), checked against the real setting modules on a fresh install (an
 * empty localStorage): a wrong `def` would make a first sync read a default as a deliberate choice, and an id is for ever.
 */
import { describe, expect, it } from 'vitest';
import { syncedSettings } from './syncedSettings';

const KEY = /^[a-z][A-Za-z0-9_.]{0,47}$/; // the SQL's own rule for a setting id

describe('the synced settings list', () => {
  const list = syncedSettings();

  it('every id is unique and one the server accepts', () => {
    const ids = list.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEY);
  });

  it('these ids are saved on accounts: a rename or a removal here is a decision, not a refactor', () => {
    expect(list.map((s) => s.id).sort()).toEqual([
      'audio.announcer', 'audio.announcerMuted', 'audio.game', 'audio.gameMuted', 'audio.hoverSounds', 'audio.master',
      'audio.masterMuted', 'audio.music', 'audio.musicMuted', 'cosmetics.hidden', 'cosmetics.reactiveCursor',
      'game.achievementPopups', 'game.lobbyReveal', 'social.dmDnd', 'social.dmInGame', 'social.filterMessages',
      'social.lobbyChat', 'social.showActivity', 'social.spectatorEmotes', 'social.spectatorMessages', 'spectating',
    ]);
  });

  it.each(list.map((s) => [s.id, s] as const))('%s: its default is what a fresh install has, and survives the round trip', (_id, s) => {
    expect(JSON.stringify(s.get())).toBe(JSON.stringify(s.def));
    const viaServer = s.parse(JSON.parse(JSON.stringify(s.def)));
    expect(JSON.stringify(viaServer)).toBe(JSON.stringify(s.def));
  });

  it('a value set from the account reads back the same, so it is never seen as a new local change', () => {
    const samples: Record<string, unknown> = {
      'audio.music': 0.25, 'audio.masterMuted': true, 'social.spectatorMessages': true, 'social.lobbyChat': false,
      'cosmetics.hidden': ['title', 'emote'], 'game.lobbyReveal': false,
    };
    for (const s of list) {
      if (!(s.id in samples)) continue;
      const v = s.parse(samples[s.id]);
      expect(v, s.id).not.toBeUndefined();
      s.set(v);
      expect(JSON.stringify(s.get()), s.id).toBe(JSON.stringify(v));
      s.set(s.def);
    }
  });

  it('a spectating value from the account is cleaned and applied without the rail', () => {
    const s = list.find((x) => x.id === 'spectating')!;
    const v = s.parse({ autoFollow: true, events: { final2: true, bogus: true }, railOpen: false, director: { phase: 'fight' } }) as Record<string, unknown>;
    expect(v.autoFollow).toBe(true);
    expect('railOpen' in v).toBe(false);
    s.set(v);
    expect(JSON.stringify(s.get())).toBe(JSON.stringify(v));
    s.set(s.def);
    expect(s.parse('nope')).toBeUndefined();
  });

  it('refuses values of the wrong shape', () => {
    const by = (id: string) => list.find((x) => x.id === id)!;
    expect(by('audio.music').parse(1.5)).toBeUndefined();
    expect(by('audio.music').parse('0.5')).toBeUndefined();
    expect(by('social.lobbyChat').parse('true')).toBeUndefined();
    expect(by('cosmetics.hidden').parse({})).toBeUndefined();
    expect(by('cosmetics.hidden').parse(['title', 'not_a_category'])).toEqual(['title']);
  });
});
