import type { Plugin } from 'vite';

/**
 * PLAIN ASCII SCRIPTS (R-PERF-ASCII-BUNDLE-01). A JavaScript engine keeps a script's source for as long as the page
 * lives, at one byte a character if every character is plain and at TWO if any one is not. A single curly quote made
 * the 12 MB game script cost 24. `esbuild: { charset: 'ascii' }` escapes the ones in strings; it leaves regular
 * expressions alone, so this escapes what is left (`\uXXXX` means the same character inside a pattern).
 *
 * A raw template (String.raw) is the one place an escape would change the text: write it with `\uXXXX` in the source.
 */
export const toAscii = (code: string): string =>
  code.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function asciiBundlePlugin(): Plugin {
  return {
    name: 'ascent-ascii-bundle',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      for (const f of Object.values(bundle)) if (f.type === 'chunk') f.code = toAscii(f.code);
    },
  };
}
