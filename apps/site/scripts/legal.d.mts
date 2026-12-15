export function escapeHtml(s: string): string;
export function slug(s: string): string;
export function placeholdersIn(md: string): string[];
export function inline(text: string): string;
export function renderLegal(md: string): { title: string; html: string };
export const DRAFT_BANNER: string;
export const NOINDEX: string;
export function fillLegalPage(shell: string, md: string): string;
