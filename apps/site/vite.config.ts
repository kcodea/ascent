import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { fillLegalPage } from './scripts/legal.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Fills terms/index.html and privacy/index.html from legal/<name>.md, in dev and in the build (R-LEGAL-PAGES-01). */
function legalPages(): Plugin {
  return {
    name: 'ascent-legal-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const doc = /<main[^>]*\bdata-legal="(terms|privacy)"/.exec(html)?.[1];
        return doc ? fillLegalPage(html, readFileSync(resolve(ROOT, 'legal', `${doc}.md`), 'utf8')) : html;
      },
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [legalPages()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(ROOT, 'index.html'),
        terms: resolve(ROOT, 'terms/index.html'),
        privacy: resolve(ROOT, 'privacy/index.html'),
        // The support page the App Store listing links to, served at /support.
        support: resolve(ROOT, 'support/index.html'),
        // The AI Use page, served at /ai.
        ai: resolve(ROOT, 'ai.html'),
      },
    },
  },
});
