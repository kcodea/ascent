// Build identity injected by apps/web's Vite config (`define`) — present in the bundled app + dev server.
// Declared here so the UI typechecks. Only reference these in app-only code (not in headless/test paths).
declare const __APP_VERSION__: string;
declare const __BUILD_SHA__: string;
/** True when the build ran on a tree with uncommitted/untracked changes — the bundle is not `__BUILD_SHA__`. */
declare const __BUILD_DIRTY__: boolean;
/** ISO timestamp of the build. */
declare const __BUILD_DATE__: string;
/** Public images the UI references (BASE_URL-relative), baked by apps/web/vite.config.ts — see preloadPlan.ts. */
declare const __PUBLIC_ART__: string[];

// Vite env vars (apps/web/.env*) — the optional Supabase board backend (see remoteBoards.ts). Absent → the
// remote sync no-ops and the game runs fully offline off the committed pool.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** THE VERSUS CUTOVER: this build's own Versus Worker (set by the release build); absent = the Worker named after the build's engine. */
  readonly VITE_VERSUS_CF_URL?: string;
  /** The friends hub (`ascent-hub`), baked by the release build (R-DM-01). */
  readonly VITE_FRIENDS_HUB_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
