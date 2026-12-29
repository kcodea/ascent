import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { fillLegalPage } from './scripts/legal.mjs';
import { renderIndex, renderUpdate, updatesFor } from './scripts/updates.mjs';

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

// Updates that are not live yet are in dev and preview builds only (SITE_DRAFTS=1), never in a production build.
const drafts = process.env.SITE_DRAFTS === '1' || !process.argv.includes('build');
const updates = updatesFor({ drafts });

/** Serves and builds /patch-notes and one page per folder in updates/. The pages exist only here: they are rendered from
 *  each update.json, so a new update adds a folder and nothing else. */
function updatePages(): Plugin {
  const pages = new Map<string, () => string>();
  if (updates.length) pages.set('patch-notes/index.html', () => renderIndex(updatesFor({ drafts })));
  for (const { slug } of updates) pages.set(`patch-notes/${slug}/index.html`, () => renderUpdate(updatesFor({ drafts }).find((u) => u.slug === slug)!));
  const idOf = (path: string): string => resolve(ROOT, path);
  return {
    name: 'ascent-update-pages',
    config: () => ({ build: { rollupOptions: { input: Object.fromEntries([...pages.keys()].map((p) => [p.replace(/\W+/g, '-'), idOf(p)])) } } }),
    resolveId: (id) => ([...pages.keys()].some((p) => idOf(p) === id) ? id : null),
    load: (id) => [...pages].find(([p]) => idOf(p) === id)?.[1]() ?? null,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0].replace(/^\/|\/$/g, '');
        const page = pages.get(`${path}/index.html`);
        if (!page) return next();
        void server.transformIndexHtml(req.url!, page()).then((html) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(html);
        }, next);
      });
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [legalPages(), updatePages()],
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
