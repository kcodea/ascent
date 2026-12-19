export interface ShipRelease { tagName: string; isDraft: boolean; publishedAt: string | null }
export interface ShipState { sha: string; version: string; workerUrl: string; hubUrl: string; contentRevision: string; prevTag?: string }
export interface ShipNote { date: string; label?: string; changes: { category: string; text: string; details?: string[] }[] }
export function latestPublished(releases: ShipRelease[]): ShipRelease | null;
export function nextVersion(latestTag: string | null, bump: 'patch' | 'minor' | 'major'): string;
export function previousReleaseDate(releases: ShipRelease[]): string | null;
export const PATCH_NOTES_DIR: string;
export function addedPatchNoteFiles(nameStatus: string | null | undefined): string[] | null;
export function notesFromFiles(
  modules: Readonly<Record<string, { default?: { date?: string; category?: string; text?: string; details?: string[] } }>> | null | undefined,
  files: readonly string[],
): ShipNote[];
export function releaseNotesMarkdown(notes: ShipNote[]): string;
export function resumeState(saved: unknown, now: Date): ShipState;
export function expectedRunName(version: string, sha: string): string;
export const RELEASE_ASSETS: string[];
export function verifyDraft(release: { isDraft?: boolean; targetCommitish?: string; assets?: { name: string }[] } | null, o: { sha: string }): { ok: boolean; reason: string };
export function packFeedProblem(text: string | null | undefined, version: string): string | null;
export function packZipProblem(assets: ReadonlyArray<{ name?: string; size?: number }> | null | undefined, packText: string | null | undefined): string | null;
export function phoneFeedProblem(text: string | null | undefined, version: string): string | null;
export function phoneZipProblem(assets: ReadonlyArray<{ name?: string; size?: number }> | null | undefined, phoneText: string | null | undefined): string | null;
export function parseArgs(argv: string[]): { bump: 'patch' | 'minor' | 'major'; dry: boolean; resume: boolean; rescore: boolean; keepArt: boolean; error: string | null };
export const COMBAT_DIRS: string[];
export const COMBAT_FILES: string[];
export function combatFilesChanged(files: readonly string[] | null | undefined): string[];
export function rescorePlan(o: { enabled: boolean; prevTag: string | null | undefined; changed: readonly string[] | null | undefined }): { run: boolean; why: string };
export function rescoreFile(version: string): string;
export function parseEnvText(text: string | null | undefined): Record<string, string>;
export function rescoreEnv(webEnvText: string | null | undefined, rootEnvText: string | null | undefined): Record<string, string>;
export function installEnv(env: Record<string, string | undefined>, existingFile: string): Record<string, string | undefined>;
export const USAGE: string;
export const LAUNCHER_ART_FILE: string;
export function launcherArtProblem(o: { keep: boolean; prevTag: string | null | undefined; changed: readonly string[] | null | undefined }): string | null;
export const DESKTOP_ORIGIN: string;
export function allowedOriginsProblem(value: string | undefined | null): string | null;
export function pickNewRun(runs: { databaseId: number; displayTitle: string }[], title: string, excludeIds: number[]): number | null;
