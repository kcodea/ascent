'use strict';

const path = require('node:path');

const MAX_TOTAL = 100000;
const MAX_NEWS = 3;
const MAX_TEXT = 240;
const MAX_TAG = 40;
const CATEGORIES = ['Balance', 'Systems'];
const PICTURE_EXT = /\.(webp|png|jpg|jpeg)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PICTURE_CHARS = /^[A-Za-z0-9._/-]+$/;

/**
 * Clean the loading numbers the game page sends. Null when unusable.
 * @param {unknown} done
 * @param {unknown} total
 * @returns {{ done: number, total: number } | null}
 */
function cleanProgress(done, total) {
  if (typeof done !== 'number' || typeof total !== 'number') return null;
  if (!Number.isFinite(done) || !Number.isFinite(total)) return null;
  if (done < 0 || total < 0 || total > MAX_TOTAL) return null;
  const t = Math.floor(total);
  return { done: Math.min(Math.floor(done), t), total: t };
}

/**
 * An app:// url for a picture inside the game bundle, or null.
 * @param {unknown} picture
 * @param {string} distDir
 * @param {{ existsSync(p: string): boolean }} fs
 * @returns {string | null}
 */
function pictureUrl(picture, distDir, fs) {
  if (typeof picture !== 'string' || picture === '') return null;
  if (!PICTURE_CHARS.test(picture) || picture.startsWith('/')) return null;
  if (!PICTURE_EXT.test(picture)) return null;
  if (picture.split('/').some((part) => part === '..' || part === '.' || part === '')) return null;
  const root = path.resolve(distDir);
  const full = path.resolve(root, picture);
  const rel = path.relative(root, full);
  if (rel === '' || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return null;
  if (!fs.existsSync(full)) return null;
  return `app://ascent/${picture}`;
}

/**
 * Clean the news the game page sends: at most 3 valid tiles, in input order.
 * @param {unknown} raw
 * @param {string} distDir
 * @param {{ existsSync(p: string): boolean }} fs
 * @returns {{ date: string, tag: string, text: string, category: 'Balance' | 'Systems', pictureUrl: string | null }[]}
 */
function cleanNews(raw, distDir, fs) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (out.length >= MAX_NEWS) break;
    if (!entry || typeof entry !== 'object') continue;
    const { date, tag, text, category, picture } = entry;
    if (typeof text !== 'string' || text === '') continue;
    if (typeof tag !== 'string') continue;
    if (typeof date !== 'string' || !DATE_RE.test(date)) continue;
    if (!CATEGORIES.includes(category)) continue;
    out.push({
      date,
      tag: tag.slice(0, MAX_TAG),
      text: text.slice(0, MAX_TEXT),
      category,
      pictureUrl: pictureUrl(picture, distDir, fs),
    });
  }
  return out;
}

module.exports = { cleanProgress, cleanNews };
