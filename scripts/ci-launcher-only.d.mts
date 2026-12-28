/** Types for the plain-node CI script, so `packages/tools/src/ciLauncherOnly.test.ts` typechecks. */
import type { LauncherArtSpec } from './launcher-art.mjs';

export interface LauncherOnlyInput {
  event: string;
  heavyLabel?: boolean;
  before?: string | null;
  parent?: string | null;
  files: string[];
  problems: string[];
  parentVerify?: string | null;
}
export function isLauncherFile(f: string): boolean;
export function pictureProblems(spec: LauncherArtSpec, wired: string, has?: (p: string) => boolean): string[];
export function decide(input: LauncherOnlyInput): { skip: boolean; why: string; waitFor?: string };
