/**
 * THE TRIBE BUFFS, what each looks like (R-TRIBE-BUFF-01). Ported line for line from Mike's LOCKED concepts (2026-12-20):
 * Dwarf "Polish", Demon "Smoke Pact", Spirit "Ribbon on Still Water", Mech "Signal Out", Neutral "From Below", Paragon "Aurora
 * Braid"; and (2026-12-21) Dragon "Uncoil" with "Soft Breath" to spare, Beast "Pack Run", and Armadiyo's "Green Lights". The looks are
 * approved: change nothing here without him. (2026-12-22) Undead "Soul Dive". Who plays which is `tribeTiming.ts`.
 *
 * Pure functions of `t` (ms at 1x, 0 = the buff happens), a whole row at a time. `draw` is the light on the table under the cards;
 * `ally` / `giver` the light on one card; `pose` / `src` how that card swells (sampled once into a compositor-only move).
 */
import { dwarf } from './looks/dwarf';
import { demon } from './looks/demon';
import { spirit } from './looks/spirit';
import { mech } from './looks/mech';
import { neutral } from './looks/neutral';
import { paragon } from './looks/paragon';
import { uncoil } from './looks/uncoil';
import { softBreath } from './looks/softBreath';
import { packRun } from './looks/packRun';
import { greenLights } from './looks/greenLights';
import { emerge } from './looks/emerge';
import { soulDive } from './looks/soulDive';
import { coreBorn, coreEcho, coreGiant, coreGlass, coreMirror, coreRally, coreWave } from './looks/core';
import type { TribeArt } from './tribeArt';
import type { TribeLook } from './tribeTiming';

export const TRIBE_ART: Readonly<Record<TribeLook, TribeArt>> = {
  dwarf,
  demon,
  spirit,
  mech,
  neutral,
  paragon,
  uncoil,
  softBreath,
  packRun,
  greenLights,
  emerge,
  soulDive,
  coreWave,
  coreRally,
  coreEcho,
  coreGlass,
  coreMirror,
  coreGiant,
  coreBorn,
};
