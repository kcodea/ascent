'use strict';

const path = require('node:path');

const MAX_TOTAL = 100000;
const KINDS = ['gameplay', 'cosmetics'];
const MAX_DETAILS = 8;
const MAX_DETAIL = 400;
const MAX_FRIENDS = 9999;
const MAX_TEXT = 240;
const MAX_TAG = 40;
const CATEGORIES = ['Balance', 'Systems'];
const PICTURE_EXT = /\.(webp|png|jpg|jpeg)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PICTURE_CHARS = /^[A-Za-z0-9_./-]+$/; // (bundled art has a hash in its name, which can hold an underscore)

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
 * Clean the news the game page sends: at most one tile per kind (the first valid one), gameplay before cosmetics.
 * @param {unknown} raw
 * @param {string} distDir
 * @param {{ existsSync(p: string): boolean }} fs
 * @returns {{ kind: 'gameplay' | 'cosmetics', date: string, tag: string, text: string, category: 'Balance' | 'Systems',
 *             pictureUrl: string | null }[]}
 */
function cleanNews(raw, distDir, fs) {
  if (!Array.isArray(raw)) return [];
  const byKind = {};
  for (const entry of raw.slice(0, 20)) {
    if (!entry || typeof entry !== 'object') continue;
    const { kind, date, tag, text, category, picture } = entry;
    if (!KINDS.includes(kind) || byKind[kind]) continue;
    if (typeof text !== 'string' || text === '') continue;
    if (typeof tag !== 'string') continue;
    if (typeof date !== 'string' || !DATE_RE.test(date)) continue;
    if (!CATEGORIES.includes(category)) continue;
    byKind[kind] = {
      kind,
      date,
      tag: tag.slice(0, MAX_TAG),
      text: text.slice(0, MAX_TEXT),
      category,
      pictureUrl: pictureUrl(picture, distDir, fs),
    };
  }
  return KINDS.map((k) => byKind[k]).filter(Boolean);
}

const MAX_DAYS = 14;
const MAX_CHANGES = 40;
const MAX_NOTE = 400;

/**
 * Clean the full patch notes the game page sends: days in the order sent, each with its valid changes.
 * @param {unknown} raw
 * @returns {{ date: string, changes: { category: 'Balance' | 'Systems', text: string, details: string[] }[] }[]}
 */
function cleanNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const days = [];
  for (const day of raw.slice(0, 60)) {
    if (days.length >= MAX_DAYS) break;
    if (!day || typeof day !== 'object' || typeof day.date !== 'string' || !DATE_RE.test(day.date)) continue;
    const changes = [];
    for (const c of Array.isArray(day.changes) ? day.changes.slice(0, 200) : []) {
      if (changes.length >= MAX_CHANGES) break;
      if (!c || typeof c !== 'object' || typeof c.text !== 'string' || c.text === '' || !CATEGORIES.includes(c.category)) continue;
      changes.push({
        category: c.category,
        text: c.text.slice(0, MAX_NOTE),
        details: (Array.isArray(c.details) ? c.details : [])
          .filter((d) => typeof d === 'string' && d !== '')
          .slice(0, MAX_DETAILS)
          .map((d) => d.slice(0, MAX_DETAIL)),
      });
    }
    if (changes.length > 0) days.push({ date: day.date, changes });
  }
  return days;
}

const count = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(MAX_FRIENDS, Math.floor(v))) : null);

const STATUSES = ['online', 'in_game', 'offline'];
const MAX_SHOWN = 2;
const MAX_NAME = 32;
const MAX_DOING = 60;

/**
 * Clean the friends tile the game page sends. Null when unusable (the tile is then not shown).
 * @param {unknown} raw
 * @param {string} distDir
 * @param {{ existsSync(p: string): boolean }} fs
 * @returns {{ state: 'signedOut' } | { state: 'ok', friends: number, online: number, playing: number,
 *            top: { name: string, doing: string, status: 'online' | 'in_game' | 'offline', pictureUrl: string | null }[] } | null}
 */
function cleanFriends(raw, distDir, fs) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.state === 'signedOut') return { state: 'signedOut' };
  if (raw.state !== 'ok') return null;
  const friends = count(raw.friends);
  const online = count(raw.online);
  const playing = count(raw.playing);
  if (friends === null || online === null || playing === null) return null;
  // Never more online than friends, never more playing than online.
  const on = Math.min(online, friends);
  const top = [];
  for (const f of Array.isArray(raw.top) ? raw.top.slice(0, 10) : []) {
    if (top.length >= Math.min(MAX_SHOWN, friends)) break;
    if (!f || typeof f !== 'object') continue;
    if (typeof f.name !== 'string' || f.name === '' || typeof f.doing !== 'string' || !STATUSES.includes(f.status)) continue;
    top.push({ name: f.name.slice(0, MAX_NAME), doing: f.doing.slice(0, MAX_DOING), status: f.status, pictureUrl: pictureUrl(f.picture, distDir, fs) });
  }
  return { state: 'ok', friends, online: on, playing: Math.min(playing, on), top };
}

module.exports = { cleanProgress, cleanNews, cleanNotes, cleanFriends };
