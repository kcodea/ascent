// THE TERMS AND PRIVACY PAGES (R-LEGAL-PAGES-01). apps/site/legal/<name>.md is the text; this turns it into the HTML
// that vite.config.ts drops into the page shells at terms/index.html and privacy/index.html.
//
// It reads a SMALL, fixed Markdown: # ## ### headings, paragraphs, - and 1. lists (a line indented two spaces
// continues the item), | tables |, --- rules, **bold**, *italic*, `code`, [text](https://link). Anything else is text.
// All text is HTML-escaped first, so the source can never inject markup.
//
// A [square-bracket] item is a blank still to be filled in. While a document has one, its page says it is a draft and
// asks search engines not to list it, and the game's own notice must stay off (legal.test.ts checks both).

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The blanks still in a document: every [bracketed] item that is not a link. */
export function placeholdersIn(md) {
  return [...String(md).matchAll(/\[([^\]\n]+)\](?!\()/g)].map((m) => m[1]);
}

/** One line of text to HTML. */
export function inline(text) {
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\[([^\]\n]+)\]\((https:\/\/[^)\s]+|\/[^)\s]*|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  // One pass, so a blank written **[like this]** is not highlighted twice.
  s = s.replace(/(?:\*\*)?\[([^\]\n]+)\](?!\()(?:\*\*)?/g, '<mark class="legal__todo">[$1]</mark>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(>])([a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi, '$1<a href="mailto:$2">$2</a>');
  return s;
}

const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** A whole document to HTML. Answers the page title (its one # heading) and the body. */
export function renderLegal(md) {
  const lines = String(md).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let title = '';
  let para = [];
  let list = null; // { tag, items: string[] }
  let table = null; // string[][]
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const flushList = () => {
    if (!list) return;
    out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  const flushTable = () => {
    if (!table) return;
    const [head, ...rows] = table;
    out.push(`<div class="legal__table"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>`
      + `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    table = null;
  };
  const flush = () => { flushPara(); flushList(); flushTable(); };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = h[1].length;
      if (level === 1) { title = h[2]; out.push(`<h1>${inline(h[2])}</h1>`); }
      else out.push(`<h${level} id="${slug(h[2])}">${inline(h[2])}</h${level}>`);
      continue;
    }
    if (/^---+$/.test(line)) { flush(); out.push('<hr />'); continue; }
    if (line.startsWith('|')) {
      flushPara(); flushList();
      if (/^\|[\s:|-]+\|$/.test(line)) continue; // the |---|---| row
      (table ??= []).push(cells(line));
      continue;
    }
    const item = /^(-|\d+\.)\s+(.*)$/.exec(line);
    if (item) {
      flushPara(); flushTable();
      const tag = item[1] === '-' ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      (list ??= { tag, items: [] }).items.push(item[2]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
    flushList(); flushTable();
    para.push(line.trim());
  }
  flush();
  return { title, html: out.join('\n') };
}

export const DRAFT_BANNER =
  '<p class="legal__draft" role="note"><strong>Draft.</strong> This document is not final and is not in effect yet. Items in [square brackets] are still to be completed.</p>';
export const NOINDEX = '<meta name="robots" content="noindex" />';

/** Fill a page shell (terms/index.html or privacy/index.html) with its document. */
export function fillLegalPage(shell, md) {
  for (const mark of ['<!--legal:robots-->', '<!--legal:banner-->', '<!--legal:body-->']) {
    if (shell.split(mark).length !== 2) throw new Error(`legal page shell must hold ${mark} exactly once`);
  }
  const draft = placeholdersIn(md).length > 0;
  const { html } = renderLegal(md);
  return shell
    .replace('<!--legal:robots-->', () => (draft ? NOINDEX : ''))
    .replace('<!--legal:banner-->', () => (draft ? DRAFT_BANNER : ''))
    .replace('<!--legal:body-->', () => html);
}
