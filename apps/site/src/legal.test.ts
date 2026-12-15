/**
 * THE TERMS AND PRIVACY PAGES (R-LEGAL-PAGES-01, owner 2026-12-14: "build the terms and privacy pages on the website").
 * Pins:
 *  - the small Markdown reader: headings, paragraphs, lists with continuation lines, tables, links, emphasis, and that
 *    source text can never inject markup;
 *  - a [bracketed] blank is found, highlighted, and makes the page a draft: banner + noindex; a finished document has
 *    neither;
 *  - both documents exist, render with one title and real sections, and name the support address;
 *  - both page shells carry the three markers once, their own canonical address, and are build entries;
 *  - THE GATE: the game's "I agree" notice (LEGAL.version in the game's legal.ts) stays off while either document
 *    still has a blank, and the game links to exactly these two addresses.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DRAFT_BANNER, NOINDEX, fillLegalPage, inline, placeholdersIn, renderLegal, slug } from '../scripts/legal.mjs';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const read = (...p: string[]): string => readFileSync(resolve(SITE, ...p), 'utf8');
const DOCS = ['terms', 'privacy'] as const;
const SHELL = '<head><!--legal:robots--></head><main data-legal="terms"><!--legal:banner--><!--legal:body--></main>';

describe('the Markdown reader', () => {
  it('reads headings, paragraphs, lists and rules', () => {
    const { title, html } = renderLegal('# The Title\n\nOne line\nsame paragraph.\n\n## 1. Who can play\n\n- first\n  continues\n- second\n\n1. one\n2. two\n\n---\n### Small');
    expect(title).toBe('The Title');
    expect(html).toContain('<h1>The Title</h1>');
    expect(html).toContain('<p>One line same paragraph.</p>');
    expect(html).toContain('<h2 id="1-who-can-play">1. Who can play</h2>');
    expect(html).toContain('<ul><li>first continues</li><li>second</li></ul>');
    expect(html).toContain('<ol><li>one</li><li>two</li></ol>');
    expect(html).toContain('<hr />');
    expect(html).toContain('<h3 id="small">Small</h3>');
  });

  it('reads a table, skipping the divider row', () => {
    const { html } = renderLegal('| A | B |\n|---|---|\n| 1 | **2** |');
    expect(html).toContain('<th scope="col">A</th><th scope="col">B</th>');
    expect(html).toContain('<tr><td>1</td><td><strong>2</strong></td></tr>');
    expect(html).not.toContain('---');
  });

  it('reads emphasis, code, links and email addresses', () => {
    expect(inline('**bold** and *soft* and `code`')).toBe('<strong>bold</strong> and <em>soft</em> and <code>code</code>');
    expect(inline('see [the site](https://projectascent.app/terms)')).toBe('see <a href="https://projectascent.app/terms">the site</a>');
    expect(inline('Mail **support@projectascent.app** today')).toBe('Mail <strong><a href="mailto:support@projectascent.app">support@projectascent.app</a></strong> today');
    expect(slug('What we collect!')).toBe('what-we-collect');
  });

  it('escapes everything: the text can never add markup or a script link', () => {
    expect(inline('<script>alert(1)</script> & "x"')).toBe('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;');
    expect(inline('[click](javascript:alert(1))')).not.toContain('<a ');
    expect(renderLegal('## <img src=x onerror=1>').html).not.toContain('<img');
  });
});

describe('blanks make a draft', () => {
  it('finds bracketed blanks but not links', () => {
    expect(placeholdersIn('by **[your legal name]** at [the site](https://x.test) aged [13]')).toEqual(['your legal name', '13']);
    expect(placeholdersIn('nothing here')).toEqual([]);
  });

  it('highlights a blank', () => {
    expect(inline('aged **[13]** or [older]')).toBe('aged <mark class="legal__todo">[13]</mark> or <mark class="legal__todo">[older]</mark>');
  });

  it('a document with a blank gets the banner and noindex; a finished one gets neither', () => {
    const draft = fillLegalPage(SHELL, '# T\n\nBy **[name]**.');
    expect(draft).toContain(NOINDEX);
    expect(draft).toContain(DRAFT_BANNER);
    const done = fillLegalPage(SHELL, '# T\n\nBy Someone.');
    expect(done).not.toContain('noindex');
    expect(done).not.toContain('legal__draft');
    expect(done).toContain('<h1>T</h1>');
    expect(done).not.toContain('<!--legal:');
  });

  it('refuses a shell that is missing a marker', () => {
    expect(() => fillLegalPage('<main><!--legal:body--></main>', '# T')).toThrow(/legal:robots/);
  });
});

describe('the two documents and their pages', () => {
  for (const doc of DOCS) {
    it(`${doc}: the text renders with one title, sections and the support address`, () => {
      const md = read('legal', `${doc}.md`);
      const { title, html } = renderLegal(md);
      expect(title).toMatch(/^ASCENT (Terms of Service|Privacy Policy)$/);
      expect(html.split('<h1>').length - 1).toBe(1);
      expect(html.split('<h2 ').length - 1).toBeGreaterThan(8);
      expect(html).toContain('mailto:support@projectascent.app');
      // Notes meant for the owner never reach the page.
      expect(md).not.toMatch(/Before publishing|Not legal advice|^> /m);
      // Nothing is left as raw Markdown.
      expect(html).not.toMatch(/\*\*|^#|^\|/m);
    });

    it(`${doc}: the page shell has its markers, its address, and is a build entry`, () => {
      const shell = read(doc, 'index.html');
      for (const mark of ['<!--legal:robots-->', '<!--legal:banner-->', '<!--legal:body-->']) expect(shell.split(mark).length - 1).toBe(1);
      expect(shell).toContain(`<link rel="canonical" href="https://projectascent.app/${doc}" />`);
      expect(shell).toContain(`data-legal="${doc}"`);
      expect(shell).toContain('href="/terms"');
      expect(shell).toContain('href="/privacy"');
      expect(shell).not.toMatch(/\btitle="/);
      expect(shell).not.toMatch(/googleapis|gstatic/);
      expect(read('vite.config.ts')).toContain(`${doc}: resolve(ROOT, '${doc}/index.html')`);
      expect(() => fillLegalPage(shell, read('legal', `${doc}.md`))).not.toThrow();
    });
  }

  it('the stylesheet holds no literal colour (tokens only)', () => {
    const css = read('src', 'styles', 'legal.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i);
  });
});

describe('the support page', () => {
  it('shows the support address, has its own address, and is a build entry', () => {
    const page = read('support', 'index.html');
    const main = /<main[\s\S]*?<\/main>/.exec(page)?.[0] ?? '';
    expect(main).toContain('<a href="mailto:support@projectascent.app">support@projectascent.app</a>');
    expect(page).toContain('<link rel="canonical" href="https://projectascent.app/support" />');
    expect(page).not.toMatch(/\btitle="|googleapis|gstatic|<!--legal:/);
    expect(read('vite.config.ts')).toContain("support: resolve(ROOT, 'support/index.html')");
    // The deletion link must land on a real heading of the privacy page.
    expect(main).toContain('/privacy#deleting-your-account');
    expect(renderLegal(read('legal', 'privacy.md')).html).toContain('id="deleting-your-account"');
  });

  it('is linked from every footer', () => {
    for (const f of ['index.html', 'terms/index.html', 'privacy/index.html', 'support/index.html']) {
      expect(read(f), f).toContain('<a href="/support">Support</a>');
    }
  });
});

describe('the home page', () => {
  it('links both pages from its footer', () => {
    const footer = /<footer id="get"[\s\S]*?<\/footer>/.exec(read('index.html'))?.[0] ?? '';
    expect(footer).toContain('<a href="/terms">Terms of Service</a>');
    expect(footer).toContain('<a href="/privacy">Privacy Policy</a>');
    // Owner 2026-12-14: the AI Use page sits in the same footer row (the page itself arrives with kcodea/ascent#3160).
    expect(footer).toContain('<a href="/ai">AI Use: Our Promise</a>');
  });
});

describe('the gate between the site and the game', () => {
  // Read as text: the site never imports game code (boundary.test.ts).
  const gameLegal = resolve(SITE, '..', '..', ['packages', 'ui', 'src', 'legal', 'legal.ts'].join('/'));

  it('the game links to exactly these two pages', () => {
    expect(existsSync(gameLegal)).toBe(true);
    const src = readFileSync(gameLegal, 'utf8');
    expect(src).toContain("termsUrl: 'https://projectascent.app/terms'");
    expect(src).toContain("privacyUrl: 'https://projectascent.app/privacy'");
  });

  it('the "I agree" notice stays off while either document still has a blank', () => {
    const blanks = DOCS.flatMap((d) => placeholdersIn(read('legal', `${d}.md`)));
    const version = /^\s*version:\s*(null|'[^']*')\s*,/m.exec(readFileSync(gameLegal, 'utf8'))?.[1];
    expect(version).toBeDefined();
    if (blanks.length > 0) expect(version, `documents still have blanks: ${blanks.slice(0, 3).join(' | ')}`).toBe('null');
  });
});
