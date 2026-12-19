/** Types for the plain-node launcher picture script, so `packages/tools/src/launcherArt.test.ts` typechecks. */
export interface LauncherArtPanel { art: string; focus?: string; zoom?: string }
export interface LauncherArtMinion { art: string; frame: string; focus?: string }
export interface LauncherArtTileSpec {
  /** The patch note the tile reads from: a file name in packages/ui/src/patch-notes without ".ts". */
  note?: string;
  layout: 'image' | 'panels' | 'minions';
  image?: string;
  focus?: string;
  panels?: LauncherArtPanel[];
  packs?: string[];
  minions?: LauncherArtMinion[];
  backdrop?: string;
}
export interface LauncherArtSpec { label: string; patchNotes: LauncherArtTileSpec; cosmetics: LauncherArtTileSpec }
export interface LauncherArtTileSize { kind: 'gameplay' | 'cosmetics'; file: string; width: number; height: number }

export const TILES: { patchNotes: LauncherArtTileSize; cosmetics: LauncherArtTileSize };
export const SCALE: number;
export function specProblems(spec: unknown, has?: (p: string) => boolean): string[];
export function tileHtml(t: LauncherArtTileSpec, size: { width: number; height: number }): string;
export function wiredSource(spec: LauncherArtSpec): string;
