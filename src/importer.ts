/**
 * On-device TV Time GDPR import: pick the export ZIP, parse its CSVs, and
 * fill SQLite — the same pipeline the build-time scripts ran, ported to run
 * on the phone. Posters resolve from TMDB during import; deep metadata
 * (episode titles, stills, cast) arrives lazily in later builds.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';

import {
  exportReader,
  isTvTimeExport,
  isV1EpisodeWatch,
  listEntries,
  movieNamesByUuid,
  readCharacterVotes,
  readComments,
  readCommunityExport,
  readEpisodeEmotions,
  readEpisodeRatings,
  readEpisodeWatchedOn,
  readEpisodeWatches,
  readFavorites,
  readFriendIds,
  readMovieEmotions,
  readMovieRatings,
  readMovies,
  readNotifications,
  readProfile,
  readShows,
  tvdbRescueUrl,
  unzipExport,
} from '../packages/tvtime-export/src';
import { bingersRows, bingersTable, bingersTableKind, bingersTmdbOnlyShows, classifyForeignJson, cp1252, detectForeignSource, imdbRows, imdbRemoteHit, imdbTvRows, isImdbCsv, isLetterboxdImportCsv, letterboxdImportRows, letterboxdImportTwinUris, letterboxdLists, letterboxdListRows, letterboxdRows, letterboxdTwinUris, serializdRows, simklRows, sofaTimeItems, sofaTimeRows, traktRows, type BingersTables, type ForeignRows, type ImdbTvHit, type ImdbTvRef, type SerializdLink } from '@/foreign-import';
import { dominantTmdbMovie, listFilmsByUuid, findEpisodeByTitle, importVerdict, isTitleOfFilm, letterboxdFilmUrl, letterboxdTmdbId, pickTmdbMovieResult, pickTmdbMovieResultLoose, tmdbMovieCandidates, pickTmdbSeriesResult, sameTitleLoose, searchableTitle, splitEpisodeTitle, type ImportDiagnosis } from '@/pure';

import db, { relinkMovie, ensureShowTracked, markWatched, dedupeDuplicateMovies, dedupeDuplicateShows, deletedMovieNames, deletedShowIds, getMeta, hasLibrary, libraryOwner, mergeImportedCustomLists, recountShow, setMeta, unmarkedEpisodeKeys, wipeAllData } from '@/db';
import { withImportLock } from '@/import-lock';
import { ratingFromStars, ratingFromTen } from '@/star-rating';
import { notesFromSidecar } from '@/notes-pure';
import { parseHistory, withBackupDays } from '@/puzzle';
import { effectiveEpisodesSeen, episodeKey, foundCsvsMessage, isRawJsonBackup, listPlaceholderName, RAW_JSON_BACKUP, NOTHING_READ, SIMKL_CSV, isSimklCsv, orderImportedLists, parseCsv, shouldBulkFill, tvtimeSignIn, uniqueListName, v1WatchIsStale } from '@/pure';
import { lookupWithRetry, tmdb, pool } from '@/tmdb';
import { fetchToDocuments } from '@/fetch-to-documents';
import { netIsOpen } from '@/net-circuit';


/** One dated film rewatch into the log, once: the same minute is the same rewatch, whichever file said it. */
function logMovieRewatch(name: string, at: string): void {
  db.runSync(
    `INSERT INTO movie_rewatches (name, watchedAt) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM movie_rewatches WHERE name = ? AND replace(substr(watchedAt, 1, 16), 'T', ' ') = replace(substr(?, 1, 16), 'T', ' '))`,
    [name, at, name, at],
  );
}

export type Progress = { phase: string; done: number; total: number; counts?: { shows: number; episodes: number; movies: number } };
/** total = rows in the export; added = new this import; existing = already in
 * the library (skipped, never duplicated); nameOnly = added but with no
 * database match — the item is in the library with its name and your history,
 * artwork/details pending */
export type CategoryStat = { total: number; added: number; existing: number; nameOnly: number };
/**
 * id = the show's TVDB id, so Fix match can target it.
 *
 * `fixable` — offer a FIND button, i.e. there is a real title behind this row
 * that the user can open and match by hand.
 *
 * `matchIssue` — the row's PROBLEM is a missing database match, so "has it been
 * matched since?" is a meaningful question and the row can show FIXED. Rows
 * without it are reports about missing DATA (a counter claiming episodes the
 * export never listed): matching was never the issue, so a FIXED badge there
 * would answer a question nobody asked, and would replace the FIND button with
 * a tick the moment the show turned out to have artwork.
 */
export type NotImportedItem = {
  kind: 'show' | 'movie' | 'episodes' | 'ratings';
  name: string;
  reason: string;
  id?: number;
  fixable?: boolean;
  matchIssue?: boolean;
};
export type ImportResult = {
  shows: number;
  episodes: number;
  movies: number;
  watchlist: number;
  username: string | null;
  /** true when imported on top of an existing library: nothing local was deleted, duplicates were skipped */
  merged: boolean;
  stats: {
    shows: CategoryStat;
    episodes: CategoryStat;
    moviesWatched: CategoryStat;
    watchlist: CategoryStat;
  };
  notImported: NotImportedItem[];
  /** TV Time duplicate placeholders (empty "(YEAR)" entries) merged into their
   *  real show — counted so the summary can explain the Total/In-app gap */
  foldedShows?: number;
  /** Raw export counts vs what reached the library — the only way to tell a
   *  genuine import gap from a user's recollection. The summary's own totals
   *  are derived from what we parsed, so they can never reveal a shortfall. */
  movieAudit?: { rowsInExport: number; titlesInExport: number; imported: number; nameless: number };
  /** what the library holds after this import — import file + everything local */
  library: { shows: number; episodes: number; movies: number; watchlist: number };
};

// ---- CSV ---------------------------------------------------------------------
// The parser itself lives in `@/pure` so it can be unit-tested against the real
// export files; re-exported here because that is where callers already import
// it from.
export { parseCsv } from '@/pure';

/*
 * READING THE TV TIME EXPORT LIVES IN `packages/tvtime-export` (2.0.0 plan item
 * 16): a standalone, MPL-2.0 package with no Expo, React Native or SQLite in it,
 * so another tracker app can import a TV Time export with the same code. What
 * stays in this file is OpenTV's half — what to BELIEVE (stale legacy rows,
 * inflated counters, deleted shows), matching, artwork, and the SQLite writes.
 *
 * A relative import rather than `@/`: the package sits beside `src/`, not in
 * it, and must resolve the same way in Metro, Jest and tsc with no alias.
 */
export { tvdbRescueUrl };

function b64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Pull a show's episode watches straight from the preserved original export and
 * insert any that are missing under the given ids. Targeted repair for when a
 * match reveals a show whose history never made it into the library — e.g. TV
 * Time split it across a "(2021)" placeholder and a watched "(2024)" entry, or
 * the show had been on the deleted list at import time so its rows were skipped.
 *
 * Reads only the two tracking CSVs, filters to the requested ids, and inserts
 * watches that aren't already there — no metadata, no network. Safe/idempotent:
 * re-running inserts nothing new. Returns how many rows it restored.
 */
/**
 * Put back the film uuids an older importer threw away.
 *
 * WHY THIS EXISTS SEPARATELY FROM THE IMPORT. A list entry for a film is a bare
 * uuid, and until the "a list is mostly things you have not watched" fix, one
 * the export could not NAME was dropped outright — with the list's size
 * recorded as what could be drawn. Measured on a real device: a 22-film list
 * stored as `items=8, totalCount=8, unresolved=0`. So the films are not merely
 * nameless on an existing install, they are absent, and `list-repair` has
 * nothing to ask the server about.
 *
 * The obvious fix was a `REIMPORT_REV` bump, and it was wrong: that re-runs the
 * whole import behind a blocking overlay to recover ONE 50 KB csv. This reads
 * that csv and nothing else.
 *
 * IT ONLY ADDS. Names already resolved are kept as they are, a list the user
 * has edited is left alone entirely, and a uuid already present is not
 * duplicated — so running it twice is the same as running it once, and running
 * it on an already-correct library changes nothing.
 *
 * Returns how many uuids it recovered, so the caller can tell "nothing to do"
 * from "no ZIP to read".
 */
/**
 * Put back the TV Time comment uuids an older importer threw away.
 *
 * WHY IT IS ITS OWN FUNCTION, like the lists repair beside it. Everyone who
 * imported before `tvtimeUuid` existed has comments with no uuid, and the
 * partner guide is blunt about what that costs: an id the app generated itself
 * "will not match, and there is no way to recover the mapping after the fact".
 * Without this, the pictures CommsUni holds could only ever come back for
 * people who imported AFTER today — which is nobody who has been here a while.
 *
 * MATCHED ON ENTITY + TEXT + DATE, the same triple the merge-mode import
 * already treats as a comment's identity. It is not a key, and it does not have
 * to be: a wrong match here writes a uuid the archive answers `missing` for,
 * which costs one request and shows the comment without a picture — exactly
 * what happens today.
 *
 * IT ONLY FILLS BLANKS. A comment that already has a uuid is left alone, so
 * running it twice is the same as running it once, and it can never overwrite a
 * good value with a guess. Returns how many it filled, so a caller can tell
 * "nothing to do" from "no ZIP to read".
 */
export function backfillCommentUuidsFromZip(zipBytes?: Uint8Array): number {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: db } = require('@/db') as typeof import('@/db');
  let files: Record<string, Uint8Array>;
  try {
    if (zipBytes) {
      files = unzipSync(zipBytes);
    } else {
      const local = new File(Paths.document, 'tvtime-original.zip');
      if (!local.exists) return 0;
      files = unzipSync(b64ToBytes(local.base64Sync()));
    }
  } catch {
    return 0;
  }
  const rows = exportReader(files).csv('comments-prod-comments.csv');
  if (!rows.length) return 0;

  let filled = 0;
  for (const r of rows) {
    const uuid = (r.comment_uuid || r.uuid || '').trim();
    const entity = (r.movie_name || r.series_name || '').trim();
    const text = (r.text || '').trim();
    const date = r.created_at || '';
    if (!uuid || !entity) continue;
    const res = db.runSync(
      'UPDATE comments SET tvtimeUuid = ? WHERE entity = ? AND text = ? AND date = ? AND tvtimeUuid IS NULL',
      [uuid, entity, text, date],
    );
    filled += res.changes ?? 0;
  }
  return filled;
}

/**
 * TV Time's ids for a comment already in the library, and — for a legacy
 * episode reply, which used to arrive as `comment` — its type. FILLS BLANKS
 * ONLY, matched the way the merge import matches (entity, text, date), so it
 * can run any number of times and never overwrites a value.
 */
function fillCommentThreadIds(c: { entity: string; text: string; date: string; tvtimeId: string | null; tvtimeParentId: string | null }): number {
  if (!c.tvtimeId && !c.tvtimeParentId) return 0;
  return (
    db.runSync(
      `UPDATE comments SET tvtimeId = COALESCE(tvtimeId, ?), tvtimeParentId = COALESCE(tvtimeParentId, ?),
              type = CASE WHEN ? IS NOT NULL THEN 'reply' ELSE type END
        WHERE entity = ? AND text = ? AND date = ? AND tvtimeId IS NULL`,
      [c.tvtimeId, c.tvtimeParentId, c.tvtimeParentId, c.entity, c.text, c.date],
    ).changes ?? 0
  );
}

/**
 * Put back TV Time's comment and parent ids for a library imported before they
 * were kept — out of the preserved export, like `backfillCommentUuidsFromZip`.
 * Without them the re-seed has nothing to tell the server, and every reply in
 * the archive stays a top-level post. Returns how many rows it filled.
 */
export function backfillCommentThreadIdsFromZip(zipBytes?: Uint8Array): number {
  let files: Record<string, Uint8Array>;
  try {
    if (zipBytes) {
      files = unzipSync(zipBytes);
    } else {
      const local = new File(Paths.document, 'tvtime-original.zip');
      if (!local.exists) return 0;
      files = unzipSync(b64ToBytes(local.base64Sync()));
    }
  } catch {
    return 0;
  }
  let filled = 0;
  for (const c of readComments(exportReader(files))) filled += fillCommentThreadIds(c);
  return filled;
}

/** Earned badges for a library imported before they were kept. */
export function rebuildBadgesFromZip(zipBytes: Uint8Array): void {
  const files = unzipSync(zipBytes);
  const key = Object.keys(files).find((k) => k.toLowerCase().endsWith('user_badge.csv') && !k.includes('__MACOSX'));
  if (!key) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('@/badges') as typeof import('@/badges')).saveBadgeRows(parseCsv(strFromU8(files[key])));
}

/**
 * The day of every film rewatch TV Time kept, for a library imported before
 * the importer read them (3 Dec 2026). One CSV out of the preserved export, no
 * network; the log refuses a second copy, so running it twice adds nothing.
 * Returns how many dates it found.
 */
export function rebuildMovieRewatchDatesFromZip(zipBytes: Uint8Array): number {
  // only the one file: unzipping the whole export would hold the JS thread for seconds
  const files = unzipSync(zipBytes, { filter: (f) => /(^|\/)tracking-prod-records\.csv$/i.test(f.name) && !f.name.includes('__MACOSX') });
  const v1 = exportReader(files).csv('tracking-prod-records.csv');
  let found = 0;
  for (const m of readMovies(v1).movies) {
    if (!m.rewatchDates.length) continue;
    found += m.rewatchDates.length;
    for (const at of m.rewatchDates) logMovieRewatch(m.name, at);
    db.runSync("UPDATE movies SET lastRewatchAt = ? WHERE name = ? AND replace(COALESCE(lastRewatchAt, ''), 'T', ' ') < ?", [m.rewatchDates.at(-1)!, m.name, m.rewatchDates.at(-1)!]);
  }
  return found;
}

export function rebuildImportedListsFromZip(zipBytes?: Uint8Array): number {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getCustomLists, saveCustomLists } = require('@/db') as typeof import('@/db');
  let files: Record<string, Uint8Array>;
  try {
    /*
     * THE ZIP IS OFTEN NOT IN Documents. On a phone with iCloud backup on it
     * lives in the iCloud container as "TV Time Original.zip", and a version of
     * this function that only read the local path returned 0 on exactly the
     * devices that most needed it — silently, looking like "nothing to
     * recover". So the caller may hand the bytes in; the local file is only the
     * fallback.
     */
    if (zipBytes) {
      files = unzipSync(zipBytes);
    } else {
      const local = new File(Paths.document, 'tvtime-original.zip');
      if (!local.exists) return 0;
      files = unzipSync(b64ToBytes(local.base64Sync()));
    }
  } catch {
    return 0; // no preserved export, or it could not be read
  }
  const key = Object.keys(files).find(
    (k) => k.toLowerCase().endsWith('lists-prod-lists.csv') && !k.includes('__MACOSX'),
  );
  if (!key) return 0;
  const rows = parseCsv(strFromU8(files[key]));
  if (!rows.length) return 0;

  const lists = getCustomLists();
  let added = 0;
  let changed = false;

  for (const r of rows) {
    if (r.type !== 'list' || r.s_key === 'favorite-movies' || r.s_key === 'favorite-series') continue;
    const name = (r.name || '').trim() || listPlaceholderName(r.created_at || '');
    const list = lists.find((l) => l.name === name);
    // A list the user made or renamed is theirs; a list that is not here at all
    // is a job for a real import, not for this.
    if (!list || list.userCreated) continue;

    const uuids: string[] = [];
    let total = 0;
    for (const mm of (r.objects || '').matchAll(/map\[([^\]]*)\]/g)) {
      const body = mm[1];
      if (!/type:(movie|series)/.test(body)) continue;
      total++;
      /*
       * ONLY FILMS. A SERIES entry carries a `uuid:` field of its own beside
       * its `id:`, so matching the uuid without checking the type collected 26
       * show uuids from one real list and offered them as films with no name.
       * They resolve to nothing — the catalogue holds films — so the damage
       * would have been a banner promising to restore titles it could never
       * find, on a list that was already complete.
       *
       * A series needs nothing from this: the row states its TheTVDB id, and
       * `fillMissingListNames` has always been able to name it from that.
       */
      if (!/type:movie/.test(body)) continue;
      const uuid = /uuid:([0-9a-f-]{36})/.exec(body)?.[1];
      if (uuid) uuids.push(uuid);
    }
    if (!total) continue;

    /*
     * WHICH uuid IS MISSING CANNOT BE ANSWERED, so do not try. A stored item
     * carries no uuid at all, only a name, so there is nothing to match against
     * — and the obvious guess, "take the last n uuids to make up the
     * shortfall", is wrong in the ordinary case: the films that could be named
     * are scattered through the list, not clustered at the front. On one real
     * 22-film list the resolvable 8 sat at positions 1-4, 6, 16, 17 and 19, so
     * the last 14 would have missed three genuinely-missing films and wasted
     * three slots on films already present.
     *
     * So take them ALL, and let the naming step sort it out:
     * `applyResolvedTitles` skips a title the list already holds, and drops
     * every uuid it managed to name. A uuid that resolves to a film already
     * there simply disappears; nothing is duplicated and nothing is lost.
     *
     * HOW MANY IS STILL A REAL TEST, though. Only a list the export says is
     * BIGGER than what this device holds has anything missing — otherwise every
     * complete list would sprout a banner offering to repair nothing.
     */
    if (total <= list.items.length + (list.unresolved?.length ?? 0)) continue;
    const have = new Set(list.unresolved ?? []);
    const recovered = uuids.filter((u) => !have.has(u));
    if (!recovered.length) continue;
    list.unresolved = [...(list.unresolved ?? []), ...recovered];
    list.totalCount = total;
    added += recovered.length;
    changed = true;
  }

  if (changed) saveCustomLists(lists);
  return added;
}

export function restoreWatchesFromExport(tvdbIds: number[]): number {
  const ids = new Set(tvdbIds.filter((n) => Number.isFinite(n) && n > 0));
  if (ids.size === 0) return 0;
  let files: Record<string, Uint8Array>;
  try {
    const local = new File(Paths.document, 'tvtime-original.zip');
    if (!local.exists) return 0;
    files = unzipSync(b64ToBytes(local.base64Sync()));
  } catch {
    return 0; // no preserved export, or it couldn't be read/unzipped
  }
  const { csv } = exportReader(files);
  type W = { showId: number; season: number; episode: number; watchedAt: string; rewatch: number; runtime: number | null };
  const watches: W[] = [];
  const seenKey = new Set<string>();
  for (const r of csv('tracking-prod-records-v2.csv')) {
    if (!r.s_id || !r.episode_number || !r.season_number || !ids.has(Number(r.s_id))) continue;
    const k = `${r.s_id}-${Number(r.season_number)}-${Number(r.episode_number)}`;
    if (seenKey.has(k)) continue;
    seenKey.add(k);
    watches.push({
      showId: Number(r.s_id),
      season: Number(r.season_number),
      episode: Number(r.episode_number),
      watchedAt: r.created_at || '',
      rewatch: Number(r.rewatch_count || 0) > 0 ? 1 : 0,
      runtime: r.runtime ? Number(r.runtime) : null,
    });
  }
  for (const r of csv('tracking-prod-records.csv')) {
    if (!isV1EpisodeWatch(r)) continue;
    if (!ids.has(Number(r.series_id))) continue;
    const k = `${r.series_id}-${Number(r.season_number)}-${Number(r.episode_number)}`;
    if (seenKey.has(k)) continue;
    seenKey.add(k);
    watches.push({
      showId: Number(r.series_id),
      season: Number(r.season_number),
      episode: Number(r.episode_number),
      watchedAt: r.created_at || '',
      rewatch: 0,
      runtime: null,
    });
  }
  if (watches.length === 0) return 0;
  let restored = 0;
  // same rule as the importer: an episode the user un-checked stays un-checked,
  // even when a manual re-match pulls that show's history back out of the export
  const unmarked = unmarkedEpisodeKeys();
  db.withTransactionSync(() => {
    for (const w of watches) {
      if (unmarked.has(episodeKey(w.showId, w.season, w.episode))) continue;
      const has = db.getFirstSync<{ x: number }>(
        'SELECT 1 AS x FROM watches WHERE showId = ? AND season = ? AND episode = ? LIMIT 1',
        [w.showId, w.season, w.episode],
      );
      if (has) continue;
      db.runSync('INSERT INTO watches (showId, season, episode, watchedAt, rewatch, runtime) VALUES (?, ?, ?, ?, ?, ?)', [
        w.showId,
        w.season,
        w.episode,
        w.watchedAt,
        w.rewatch,
        w.runtime,
      ]);
      restored++;
    }
  });
  for (const id of ids) recountShow(id, { neverLower: true });
  return restored;
}

// grab a CDN image into the app's documents -- streamed, see fetch-to-documents.ts

// the original link first, then the TheTVDB rewrite (`tvdbRescueUrl`, in the
// package) now that the original is dead
async function fetchCoverToDocuments(url: string, name: string): Promise<string | null> {
  const direct = await fetchToDocuments(url, name);
  if (direct) return direct;
  const rescue = tvdbRescueUrl(url);
  return rescue ? fetchToDocuments(rescue, name) : null;
}

/**
 * One-shot startup repair for libraries whose import ran after TV Time's CDN
 * died: the cover download failed then, but the rewrite above can still reach
 * it on TheTVDB — grab it onto the device while THAT CDN is still alive.
 * Costs at most one request per launch; bounded so a permanently-gone cover
 * (404 on both hosts) stops being retried.
 */
export async function recoverProfileCover(): Promise<void> {
  if (getMeta('coverFile')) return;
  const url = getMeta('coverUrl');
  if (!url) return;
  const tries = Number(getMeta('coverRescueTries') ?? '0') || 0;
  if (tries >= 5) return;
  setMeta('coverRescueTries', String(tries + 1));
  const saved = await fetchCoverToDocuments(url, `profile-cover-${Date.now()}.jpg`);
  if (saved) setMeta('coverFile', saved);
}

/**
 * CSV text from bytes, in whichever of the two encodings it turned out to be.
 *
 * `strFromU8` is UTF-8 and substitutes U+FFFD for anything that is not valid
 * UTF-8, so the presence of one is proof the file was never UTF-8 to begin
 * with -- a cp1252 `é` is the single byte 0xE9, which is not a legal UTF-8
 * sequence on its own. That makes the test cheap and safe in both directions:
 * a real UTF-8 file cannot contain a substitution, and a cp1252 file with only
 * ASCII in it decodes identically either way.
 */
function decodeCsv(bytes: Uint8Array): string {
  const utf8 = strFromU8(bytes);
  return utf8.includes('\uFFFD') ? cp1252(bytes) : utf8;
}

export async function pickAndImport(
  onProgress: (p: Progress) => void,
  mode: 'merge' | 'replace' = 'merge',
): Promise<ImportResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'public.zip-archive', 'application/octet-stream', 'text/csv', 'application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled || !picked.assets?.[0]) return null;

  onProgress({ phase: 'Reading export…', done: 0, total: 1 });
  const b64 = new File(picked.assets[0].uri).base64Sync();
  const bytes = b64ToBytes(b64);
  const isZip = bytes.length > 1 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  // prove the archive is readable BEFORE any wipe — a corrupt or wrong file
  // must never cost the user their library (unzipSync throws on garbage)
  if (isZip) unzipSync(bytes);
  // Settings → Backup → "Backup as JSON" is not an import format: say so by
  // name rather than "no CSV files" — and here, BEFORE a replace wipes the
  // library for a file that was never going to import (see `isRawJsonBackup`).
  else if (isRawJsonBackup(String.fromCharCode(...bytes.subarray(0, 64)))) throw new Error(RAW_JSON_BACKUP);
  // before a replace can wipe anything: a Simkl CSV cannot rebuild a history
  else if (isSimklCsv(String.fromCharCode(...bytes.subarray(0, 64)))) throw new Error(SIMKL_CSV);

  // Stage the export on disk BEFORE importing, then run under the import lock so
  // a concurrent startup resume can't stomp the same staged file / flag.
  // importZipBytes commits in one final transaction, so an import cut short (iOS
  // suspends a backgrounded app after ~30s, or the user force-quits) writes
  // nothing — with the ZIP already staged and importPending set, the next launch
  // finishes the job itself instead of stranding the user. Staged under a temp
  // name so a wrong-file pick can't clobber a good preserved export from a
  // previous import; it's promoted to the real preserved copy only once the
  // import commits, and the flag clears only after the promote so a disk-full
  // promote leaves the flag + staged file for resume to retry.
  const result = await withImportLock(async () => {
    const staged = new File(Paths.document, 'tvtime-importing.zip');
    let stagedOk = false;
    try {
      if (staged.exists) staged.delete();
      staged.writeSync(bytes);
      stagedOk = true;
    } catch {
      // out of disk — resume won't be possible for this run
    }
    // the replace wipe is destructive: never erase the library if we couldn't
    // even stage the export, or a disk-full pick would wipe it with no recovery
    if (mode === 'replace') {
      if (!stagedOk) throw new Error('Not enough storage to import safely. Free up some space and try again.');
      wipeAllData(); // wipes meta too — flag AFTER it
    }
    if (stagedOk) {
      setMeta('importResumeTries', '0');
      setMeta('importPending', '1');
    }

    const r = await importZipBytes(bytes, onProgress, picked.assets[0].name, true);

    // committed — promote the staged export to the preserved original (the
    // rebuilt backup ZIP loses TV Time's server-side files, and a future
    // backend will want the real thing), THEN clear the flag last: a failed
    // promote keeps the flag + staged file so resume finishes it next launch
    //
    // ONLY A TV TIME EXPORT IS PRESERVED, and that guard is new.
    //
    // This promote was unconditional, so ANY import overwrote the preserved
    // copy — Letterboxd, Trakt, Simkl since August, and IMDb now. Import your
    // TV Time export, then bring your films over from IMDb, and a 40 KB CSV
    // replaced the one file the self-repair re-reads: `lookUpOriginalZip`
    // hands it to `unzipSync`, which cannot open it, and the export itself is
    // gone from the device and from iCloud. Nothing in the library breaks the
    // day it happens, which is what makes it bad — a REPAIR_REV bump months
    // later silently repairs from nothing.
    //
    // A foreign import has nothing TV-Time-shaped to repair from, so there is
    // nothing to preserve and the right move is to leave the existing copy
    // alone. Detected the same way the importer detects everything else: by
    // what is actually inside the file.
    try {
      if (isTvTimeExport(bytes)) {
        // Before the copy: a full disk can fail the write, and the banner that
        // asks for the export again is only for people who had one.
        setMeta('importedTvTimeExport', '1');
        const orig = new File(Paths.document, 'tvtime-original.zip');
        if (orig.exists) orig.delete();
        orig.writeSync(bytes);
      }
      if (staged.exists) staged.delete();
      setMeta('importPending', '');
    } catch {
      // out of disk on the promote — DB import already committed; resume retries
    }
    return r;
  });

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ICloud = (require('../modules/icloud-drive') as typeof import('../modules/icloud-drive')).default;
    // Same guard as the local promote — iCloud holds the OTHER copy of the one
    // file the self-repair reads, and overwriting it with an IMDb CSV loses the
    // export on every device signed into that account, not just this one.
    if (ICloud?.isAvailable() && isTvTimeExport(bytes)) {
      await ICloud.writeFile('TV Time Original.zip', b64);
    }
  } catch {
    // no iCloud in this build/session — the local copy above still stands
  }
  // libraries that predate zip preservation stamped the repair revision with
  // nothing to repair from — now that the original exists, run the one
  // repair that lives outside the importer (it's a no-op when already clean)
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { migrateVoteScale } = require('@/migrations') as typeof import('@/migrations');
    await migrateVoteScale();
  } catch {
    // best-effort — the import itself already succeeded
  }
  // rescue any comment images beyond the in-import batch, in the background —
  // keeps import fast for power users (thousands of comment photos) while still
  // pulling every image local before TV Time's CDN goes dark
  void downloadPendingCommentImages();
  return result;
}

/**
 * Re-link comment images that already exist on the device but lost their DB
 * reference. The erase → re-import path keeps Documents while rebuilding every
 * row, and now that TV Time's CDN is dead the re-download can never refill
 * them — but the files from the earlier import are still right there.
 * In-import files are `comment-img-<stamp>-<i>.<ext>` where i is the row's
 * position among image-bearing comments (stable across imports of the same
 * export); the background fill uses `comment-img-bg-<id>.<ext>`. Match both,
 * preferring the exact id form, then the newest stamp.
 */
export function relinkOrphanedCommentImages(): void {
  try {
    const rows = db.getAllSync<{ id: number; imageUrl: string; image: string | null }>(
      "SELECT id, imageUrl, image FROM comments WHERE imageUrl IS NOT NULL AND imageUrl != '' ORDER BY id",
    );
    if (!rows.some((r) => !r.image)) return;
    const names = new Directory(Paths.document)
      .list()
      .map((e) => e.name)
      .filter((n) => n.startsWith('comment-img-'));
    rows.forEach((row, i) => {
      if (row.image) return;
      const ext = /\.(gif|png|webp)(\?|$)/i.exec(row.imageUrl)?.[1]?.toLowerCase() ?? 'jpg';
      const bg = `comment-img-bg-${row.id}.${ext}`;
      const pick = names.includes(bg)
        ? bg
        : (names.filter((n) => new RegExp(`^comment-img-\\d+-${i}\\.${ext}$`).test(n)).sort().pop() ?? null);
      if (pick) db.runSync('UPDATE comments SET image = ? WHERE id = ?', [pick, row.id]);
    });
  } catch {
    // listing failure must never block the network fill that follows
  }
}

let commentFillRunning = false;
/** How many missing comment pictures one launch (or import) fetches. */
const COMMENT_FILL_PER_PASS = 50;
/** Download comment images not grabbed during import (beyond the in-import
 * batch, or a run cut short) and store them locally. Each image is attempted
 * once — a dead CloudFront link sets imageTried so it's never retried forever.
 * Safe to call on launch and after every import. */
export async function downloadPendingCommentImages(): Promise<void> {
  if (commentFillRunning) return; // never two passes at once
  commentFillRunning = true;
  try {
    // free wins first: images already on the device from an earlier import
    relinkOrphanedCommentImages();
    // A BATCH PER PASS, not the archive. 296 pictures approved at once all
    // became "pending" on the next launch, and the fill went for every one of
    // them while the first screen was still settling. The rest wait for the
    // next launch; each row is still tried exactly once.
    const pending = db.getAllSync<{ id: number; imageUrl: string }>(
      "SELECT id, imageUrl FROM comments WHERE imageUrl IS NOT NULL AND imageUrl != '' AND (image IS NULL OR image = '') AND imageTried = 0 ORDER BY id LIMIT ?",
      [COMMENT_FILL_PER_PASS],
    );
    if (pending.length === 0) return;
    await pool(
      pending,
      async (row) => {
        // keep the real extension — GIFs must stay .gif to animate
        const ext = /\.(gif|png|webp)(\?|$)/i.exec(row.imageUrl)?.[1]?.toLowerCase() ?? 'jpg';
        const saved = await fetchToDocuments(row.imageUrl, `comment-img-bg-${row.id}.${ext}`);
        // mark tried either way so a dead link isn't re-fetched every launch
        db.runSync('UPDATE comments SET image = COALESCE(?, image), imageTried = 1 WHERE id = ?', [saved, row.id]);
        return null;
      },
      3,
    );
  } finally {
    commentFillRunning = false;
  }
}

/**
 * SERIALIZD KNOWS A SHOW BY ITS TMDB ID; this app by its TheTVDB id — the
 * `shows` primary key every watch, rating and comment hangs off. So a
 * Serializd file needs one answer per show before any of its rows can be
 * placed, and this is the one networked step `foreign-import.ts` cannot do
 * for itself.
 *
 * THE BUNDLED REVERSE INDEX FIRST (free, and it works on a plane), then one
 * TMDB call per show: `/tv/{id}` with `external_ids` appended carries the
 * TheTVDB id AND the title in a single trip. The title matters because a
 * context dump names nothing — it is ids and dates — and `shows.name` is NOT
 * NULL.
 *
 * A show neither source can place is reported and dropped, never matched by
 * name — the rule `traktRows` keeps, for the same reason. Nothing is lost by
 * it: re-importing is merge-safe and asks again.
 *
 * Sofa Time (every show) and Bingers (a show with no TheTVDB id) name shows by
 * TMDB id too, so they come through here as well (2.0.3).
 */
async function tmdbShowLinks(
  records: readonly { showId: number; showName: string }[],
  onProgress: (p: Progress) => void,
  report: (item: NotImportedItem) => void,
): Promise<Map<number, SerializdLink>> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { showMeta, tvdbIdForTmdb } = require('@/metadata') as typeof import('@/metadata');
  const ids = [...new Set(records.map((r) => r.showId))];
  const link = new Map<number, SerializdLink>();
  await pool(
    ids,
    async (id) => {
      const known = tvdbIdForTmdb(id);
      if (known) {
        link.set(id, { tvdbId: known, name: showMeta(known)?.name ?? '' });
        return null;
      }
      try {
        const tv = await tmdb<{ name?: string; external_ids?: { tvdb_id?: number | null } }>(`/tv/${id}?append_to_response=external_ids`);
        const tvdbId = Number(tv.external_ids?.tvdb_id);
        if (tvdbId > 0) link.set(id, { tvdbId, name: tv.name ?? '' });
      } catch {
        // Offline, or a show TMDB no longer has: reported below, and a
        // re-import asks again.
      }
      return null;
    },
    10,
    (done) => onProgress({ phase: 'Parsing your history…', done, total: ids.length }),
  );
  for (const id of ids) {
    if (link.has(id)) continue;
    report({
      kind: 'show',
      name: records.find((r) => r.showId === id)?.showName || `TMDB #${id}`,
      reason: 'No TheTVDB id for this TMDB show, so its episodes have nowhere to go — import again online, or add it from Search',
    });
  }
  return link;
}

/**
 * IMDB KNOWS A TITLE BY ITS `tt…` ID; this app keys shows by TheTVDB id. So,
 * like Serializd, the television half of an IMDb file needs one networked
 * answer per row before it means anything (1.7.1, 14 Oct 2026).
 *
 * A series is one call: `/search/remoteid/{tt…}` returns the series with its
 * name. An episode is two: the same search returns the episode's id and its
 * `seriesId` but a NULL season and number, so `/episodes/{id}` is asked for
 * those -- and then the show's name, from the metadata already on the phone
 * where it can, because `shows.name` is NOT NULL and the episode row only
 * names the episode. One name lookup per show, however many of its episodes
 * the file rated.
 *
 * Eight at a time through `pool`, like every other batch here. Offline costs
 * nothing extra: `net-circuit` opens after the first unreachable call, every
 * later one throws at once, and each row lands in not-imported as `failed`
 * rather than hanging the import. Not cached between imports -- a re-import
 * asks again, and the merge makes that harmless.
 */
async function imdbTvLinks(refs: readonly ImdbTvRef[], onProgress: (p: Progress) => void): Promise<Map<string, ImdbTvHit>> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tvdbEpisodeRecord, tvdbRemoteId, tvdbSeries } = require('@/tvdb') as typeof import('@/tvdb');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { showMeta } = require('@/metadata') as typeof import('@/metadata');
  const names = new Map<number, Promise<string>>();
  const nameOf = (id: number): Promise<string> => {
    let p = names.get(id);
    if (!p) {
      const known = showMeta(id)?.name;
      p = known ? Promise.resolve(known) : tvdbSeries(id).then((s) => s?.name ?? '');
      names.set(id, p);
    }
    return p;
  };

  const ids = [...new Set(refs.map((r) => r.imdbId).filter((id) => /^tt\d+$/.test(id)))];
  const link = new Map<string, ImdbTvHit>();
  await pool(
    ids,
    async (tt) => {
      try {
        const hit = imdbRemoteHit(await tvdbRemoteId(tt));
        if (!hit) {
          link.set(tt, 'none');
        } else if (hit.kind === 'series') {
          link.set(tt, { ...hit, name: hit.name || (await nameOf(hit.tvdbId)) });
        } else {
          const ep = await tvdbEpisodeRecord(hit.episodeId);
          const season = Number(ep.seasonNumber);
          const episode = Number(ep.number);
          const name = await nameOf(hit.seriesId);
          // No number, or no name to hang a rating on: TheTVDB holds the
          // episode but cannot place it, which is a "none", not a retry.
          link.set(
            tt,
            Number.isInteger(season) && season >= 0 && episode > 0 && name
              ? { kind: 'episode', tvdbId: hit.seriesId, name, season, episode, episodeId: hit.episodeId }
              : 'none',
          );
        }
      } catch {
        link.set(tt, 'failed');
      }
      return null;
    },
    8,
    (done) => onProgress({ phase: 'Parsing your history…', done, total: ids.length }),
  );
  return link;
}

/**
 * The TMDB id a Letterboxd link points at, or null (2.4.5). A watched.csv link
 * opens the film page, which carries `data-tmdb-id`; a diary link opens a log
 * entry, which does not, so its film page is asked next. Short timeout, any
 * failure is null, and the title search answers instead.
 *
 * EVERY FILM, NOT ONLY A TIE (2.4.8). Asked only when two TMDB films shared a
 * title and year, the link never ran for a film whose twin simply was not on
 * the search's first page. It is the film's own answer, so it is now asked
 * first for every Letterboxd film, and an answer is kept in meta per link:
 * importing the same file again asks Letterboxd nothing.
 */
async function letterboxdFilmTmdbId(uri: string): Promise<number | null> {
  const key = `letterboxdTmdb:${uri}`;
  const known = Number(getMeta(key));
  if (known > 0) return known;
  const get = (u: string) => fetch(u, { signal: AbortSignal.timeout(8000) });
  try {
    const page = await get(uri);
    const html = await page.text();
    const film = letterboxdFilmUrl(page.url || uri);
    const id = letterboxdTmdbId(html) ?? (film && film !== page.url ? letterboxdTmdbId(await (await get(film)).text()) : null);
    if (id) setMeta(key, String(id));
    return id;
  } catch {
    return null;
  }
}

/** The whole import pipeline from raw ZIP bytes — shared by the file picker
 * and the iCloud restore path. Merges when a real library already exists:
 * local rows always win, export rows only fill gaps, nothing is deleted. */
// `byHand`: the user picked this file just now. Only then may a film they once
// deleted come back (see `deadMovies`); a repair or a restore never revives.
export async function importZipBytes(zipBytes: Uint8Array, onProgress: (p: Progress) => void, singleFileName?: string, byHand = false): Promise<ImportResult> {
  // re-importing must never wipe what the user did since the first import;
  // only the bundled demo library gets replaced outright
  const merge = hasLibrary() && libraryOwner() !== 'seed';
  const notImportedRaw: NotImportedItem[] = [];
  // an entry with no title tells the user nothing and can't be searched for —
  // reject it at the source rather than rendering a blank row with a FIND
  // button that looks for an empty string
  const notImported = {
    push(item: NotImportedItem) {
      if ((item.name ?? '').trim() === '') return;
      notImportedRaw.push(item);
    },
    get length() {
      return notImportedRaw.length;
    },
  };
  
  let files: Record<string, Uint8Array>;
  const isZip = zipBytes.length > 1 && zipBytes[0] === 0x50 && zipBytes[1] === 0x4b;
  
  if (isZip) {
    // a double-zipped download is unwrapped here — see `unzipExport`
    files = unzipExport(zipBytes);
  } else if (singleFileName) {
    // raw file upload (e.g., a single csv or json from an alternative export)
    files = { [singleFileName]: zipBytes };
  } else {
    throw new Error("Unrecognized file format");
  }

  // OpenTV sidecar, present in our own backups/exports: database links made
  // in-app. Seeding them skips refetching and keeps the user's Fix match work.
  type Extras = {
    movies?: { name: string; tmdbId: number | null; poster: string | null; year: string | null; watchedOn?: string | null; stars?: number | null; rewatchCount?: number | null; rewatchDates?: string[] }[];
    /** Out of ten when `epScale` is 10 (2.0.0 on); whole stars before it. */
    epStars?: { showId: number; season: number; episode: number; stars: number }[];
    epWatchedOn?: { showId: number; season: number; episode: number; source: string }[];
    epCharVotes?: { showId: number; season: number; episode: number; name: string | null; charId: number | null }[];
    shows?: { tvdbId: number; tmdbId: number | null; posterUrl: string | null; addedAt: string | null; finished?: number; posterOverride?: string | null; backdropOverride?: string | null }[];
    /** Films that are only in a list, named by the uuid the list row carries (2.6.2). */
    listFilms?: { uuid: string; name: string; poster: string | null; tmdbId: number | null }[];
    profile?: { avatarFile?: string | null; coverFile?: string | null };
    commentImages?: { url: string; file: string }[];
    socialImages?: { url: string; file: string }[];
    /** 10 from 2.0.0: `movies[].stars` is out of ten. Absent = whole stars, 1–5. */
    movieScale?: number;
    /** The same for `epStars`, written from the day episodes got half stars.
     *  Its own key: a backup from between the two has `movieScale` and whole
     *  episode stars. */
    epScale?: number;
    /** Private notes, 2.0.0 on. Checked row by row by `notesFromSidecar`. */
    notes?: unknown;
    /** The daily puzzle's days, 2.2.2 on. Re-checked by `parseHistory`. */
    puzzle?: { history?: unknown; archive?: unknown };
  };
  let extras: Extras = {};
  try {
    const raw = files['_opentv_extras.json'];
    if (raw) extras = JSON.parse(strFromU8(raw)) as Extras;
  } catch {
    // corrupt sidecar — proceed as a plain TV Time import
  }
  const extrasMovie = new Map((extras.movies ?? []).map((m) => [m.name, m]));
  // A backup written before half stars says nothing about its scale, and its
  // film stars are whole ones — read as out of ten they would all halve.
  const sidecarTen = (v: number | null | undefined): number | null =>
    extras.movieScale === 10 ? ratingFromTen(v) : ratingFromStars(v);
  // Episode stars, by the sidecar's own `epScale`, for the same reason.
  const sidecarEpTen = (v: number | null | undefined): number | null =>
    extras.epScale === 10 ? ratingFromTen(v) : ratingFromStars(v);

  // images bundled by our own exporter/backups (TV Time's CDN is dead, so
  // these files ARE the pictures now) — restore them to Documents up front so
  // the fetch stages below find them already present instead of re-trying
  // URLs that resolve to nothing
  for (const key of Object.keys(files)) {
    if (!key.startsWith('_opentv_images/')) continue;
    const name = key.slice('_opentv_images/'.length);
    if (!name || name.includes('/') || name.includes('..')) continue;
    try {
      const f = new File(Paths.document, name);
      if (!f.exists) f.writeSync(files[key]);
    } catch {
      // out of disk or an unwritable name — the relink repair just won't find it
    }
  }
  // a bundled file only counts if it actually made it onto disk
  const bundledFile = (name: string | null | undefined): string | null => {
    if (!name) return null;
    try {
      return new File(Paths.document, name).exists ? name : null;
    } catch {
      return null;
    }
  };

  // exact filename first in `csvLoose` — "episode_comment" must never match
  // episode_comment_like.csv; see `exportReader` for all three lookups
  const reader = exportReader(files);
  const { csv, csvLoose } = reader;

  onProgress({ phase: 'Parsing your history…', done: 0, total: 1 });

  // ---- fallback for unofficial third-party exports ---------------------------
  // If the user exported via a browser extension (like Amanda), they won't have
  // the official GDPR files. They have 'tvtime-series.csv', 'tvtime-series-episodes.csv',
  // and 'tvtime-movies.csv'. We intercept these and map them to the GDPR schema
  // so the rest of the importer can process them seamlessly.
  let showRows = csv('user_tv_show_data.csv');
  let v2all = csv('tracking-prod-records-v2.csv');
  let v1 = csv('tracking-prod-records.csv');

  /*
   * WHERE THIS LIBRARY CAME FROM (2.4.0), one word, set by whichever branch
   * below claims the file and stamped as `importSource` with the commit (last
   * import wins). The publisher sends it, members only, for the dashboard's
   * "TV Time or elsewhere" count: where you came from, never what you watch.
   * Our own backup carries the sidecar and is a restore, not a source, so it
   * leaves the stamp alone; so does a file nothing claimed.
   */
  const restore = files['_opentv_extras.json'] != null;
  let source: string | null = !restore && v2all.length + showRows.length + v1.length > 0 ? 'tvtime' : null;

  /*
   * A LIBRARY FROM A TRACKER THAT IS STILL ALIVE — Letterboxd today, and the
   * same door for the others. Detected by CONTENT, so a renamed ZIP still
   * imports as whatever is actually inside it.
   *
   * It maps into these very rows and then stops being special: everything
   * downstream — the merge, the self-repair, the not-imported report — runs
   * exactly as it does for a GDPR export, which is the only way "re-importing
   * is always safe" can stay true of both.
   */
  let foreignMovieRatings: { name: string; ten: number }[] = [];
  // Serializd alone brings these; they join the GDPR-shaped piles further down.
  let foreignEpRatings: { name: string; season: number; episode: number; ten: number }[] = [];
  let foreignComments: { entity: string; text: string; date: string }[] = [];
  let foreignNotes: NonNullable<ReturnType<typeof simklRows>['notes']> = { shows: [], movies: [] };
  let foreignMovieTmdb = new Map<string, number>();
  let foreignMovieLetterboxd = new Map<string, string>();
  // "Banana (2010)" → "Banana": a twin's storage name, and the title to search (2.4.8)
  let foreignMovieTitle = new Map<string, string>();
  // Bingers alone brings these: emotions, favourite characters by name, lists.
  let foreignExtra: Pick<ForeignRows, 'episodeEmotions' | 'movieEmotions' | 'episodeCharacters' | 'movieCharacters' | 'listRows'> = {};
  if (v2all.length === 0 && showRows.length === 0 && detectForeignSource(Object.keys(files)) === 'letterboxd') {
    const parsed: Record<string, Record<string, string>[]> = {};
    for (const k of Object.keys(files)) {
      if (!k.toLowerCase().endsWith('.csv') || k.includes('__MACOSX')) continue;
      parsed[k] = parseCsv(strFromU8(files[k]));
    }
    // Only the names that may be two films are resolved before the split
    // (`letterboxdTwinUris`); every other film's link is asked in the lookup.
    const twinIds = new Map<string, number | null>();
    const twinUris = letterboxdTwinUris(parsed);
    await pool(twinUris, async (u) => twinIds.set(u, await letterboxdFilmTmdbId(u)), 8, (done) =>
      onProgress({ phase: 'Finding movie artwork…', done, total: twinUris.length }),
    );
    const mapped = letterboxdRows(parsed, (u) => twinIds.get(u) ?? null);
    v1 = mapped.movieRows;
    foreignMovieRatings = mapped.movieRatings;
    foreignMovieLetterboxd = new Map((mapped.movieLetterboxd ?? []).map((x) => [x.name, x.uri]));
    foreignMovieTitle = new Map((mapped.movieLetterboxd ?? []).flatMap((x) => (x.title ? [[x.name, x.title] as const] : [])));

    // Custom lists (a `lists/` folder, one two-section CSV per list). Each film
    // is matched by its Letterboxd link, exactly as a watched film is, then the
    // lists become OpenTV custom lists through the same builder TV Time uses.
    const lbxLists = letterboxdLists(
      Object.fromEntries(Object.keys(files).filter((k) => /(^|\/)lists\/[^/]+\.csv$/i.test(k) && !k.includes('__MACOSX')).map((k) => [k, strFromU8(files[k])])),
    );
    if (lbxLists.length) {
      const listIds = new Map(twinIds);
      const uris = [...new Set(lbxLists.flatMap((l) => l.films.map((f) => f.uri)).filter((u) => u && !listIds.has(u)))];
      await pool(uris, async (u) => listIds.set(u, await letterboxdFilmTmdbId(u)), 8, (done) =>
        onProgress({ phase: 'Finding movie artwork…', done, total: uris.length }),
      );
      const built = letterboxdListRows(lbxLists, (u) => listIds.get(u) ?? null);
      foreignExtra.listRows = built.listRows;
      v1 = [...v1, ...built.movieRows];
    }
    source = 'letterboxd';
  }

  /*
   * BINGERS (2.0.3): four CSVs known by their header rows, so a single one
   * picked on its own (just `watches.csv`) reads as well as the ZIP. Ahead of
   * IMDb and the Letterboxd import shape, neither of which would claim them,
   * so that once this has rows those walks are skipped.
   */
  if (v2all.length === 0 && showRows.length === 0 && v1.length === 0) {
    const tables: BingersTables = { library: [], watches: [], ratings: [], lists: [] };
    let isBingers = false;
    for (const k of Object.keys(files)) {
      if (!k.toLowerCase().endsWith('.csv') || k.includes('__MACOSX')) continue;
      const parsed = parseCsv(strFromU8(files[k]));
      const kind = parsed.length > 0 ? bingersTableKind(Object.keys(parsed[0])) : null;
      if (!kind) continue;
      isBingers = true;
      tables[kind].push(...bingersTable(parsed));
    }
    if (isBingers) {
      const tmdbOnly = bingersTmdbOnlyShows(tables);
      const link = tmdbOnly.length ? await tmdbShowLinks(tmdbOnly, onProgress, (item) => notImported.push(item)) : new Map<number, SerializdLink>();
      const mapped = bingersRows(tables, link);
      showRows = mapped.showRows;
      v2all = mapped.episodeRows;
      v1 = mapped.movieRows;
      foreignMovieRatings = mapped.movieRatings;
      foreignEpRatings = mapped.episodeRatings ?? [];
      foreignMovieTmdb = new Map((mapped.movieTmdb ?? []).map((x) => [x.name, x.tmdbId]));
      foreignExtra = mapped;
      source = 'bingers';
    }
  }

  /*
   * IMDB, which is one bare CSV and has no ZIP to look inside.
   *
   * So it cannot be detected the way the others are -- there is no file list,
   * only a header row, which is why `isImdbCsv` reads the columns instead of
   * the name. Every CSV is offered to it, because somebody who exported both
   * their ratings and their watchlist has two files and may well have zipped
   * them together; each one that answers yes is merged into the same pile.
   *
   * WINDOWS-1252, NOT UTF-8, and it matters more than it sounds. IMDb changed
   * the encoding of these files in 2018, so `Amélie` and `Das Boot` come out
   * of a UTF-8 decode as replacement characters -- and a title read wrong is a
   * title that will never match TMDB, which surfaces to the reader as "this
   * film would not import" with no clue why.
   */
  /*
   * AND THE LETTERBOXD *IMPORT* SHAPE alongside it, in the same walk, because
   * both are single CSVs known only by their header. That shape is what the
   * JustWatch browser extension writes -- JustWatch has no export of its own
   * -- and what most "get your list out of X" tools write, so it is one
   * detector for a whole ecosystem rather than one more service.
   *
   * The two detectors are mutually exclusive by construction: an IMDb file
   * carries `Const`, and `isLetterboxdImportCsv` refuses anything that does.
   */
  if (v2all.length === 0 && showRows.length === 0 && v1.length === 0) {
    const imdbTv: ImdbTvRef[] = [];
    for (const k of Object.keys(files)) {
      if (!k.toLowerCase().endsWith('.csv') || k.includes('__MACOSX')) continue;
      const parsed = parseCsv(decodeCsv(files[k]));
      if (parsed.length === 0) continue;
      const header = Object.keys(parsed[0]);
      if (isImdbCsv(header)) {
        const mapped = imdbRows(parsed);
        imdbTv.push(...mapped.imdbTv);
        v1 = [...v1, ...mapped.movieRows];
        foreignMovieRatings = [...foreignMovieRatings, ...mapped.movieRatings];
        source = 'imdb';
        continue;
      }
      if (!isLetterboxdImportCsv(header)) continue;
      // Two films of one title: resolve their links first so the split uses the
      // real TMDB id, as the ZIP path does (2.4.8).
      const twinUris = letterboxdImportTwinUris(parsed);
      const twinIds = new Map<string, number | null>();
      await pool(twinUris, async (u) => twinIds.set(u, await letterboxdFilmTmdbId(u)), 8);
      const mapped = letterboxdImportRows(parsed, (u) => twinIds.get(u) ?? null);
      v1 = [...v1, ...mapped.movieRows];
      foreignMovieRatings = [...foreignMovieRatings, ...mapped.movieRatings];
      for (const x of mapped.movieLetterboxd ?? []) {
        foreignMovieLetterboxd.set(x.name, x.uri);
        if (x.title) foreignMovieTitle.set(x.name, x.title);
      }
      // The import shape is Letterboxd's own; IMDb wins a ZIP holding both.
      source = source ?? 'letterboxd';
    }
    // IMDb's series and episodes, once every file is read so a show rated in
    // one and its episodes in another resolve together -- see `imdbTvLinks`.
    if (imdbTv.length > 0) {
      const { rows, misses } = imdbTvRows(imdbTv, await imdbTvLinks(imdbTv, onProgress));
      showRows = rows.showRows;
      v2all = rows.episodeRows;
      foreignEpRatings = rows.episodeRatings ?? [];
      for (const m of misses) notImported.push(m);
    }
  }

  /*
   * TRAKT AND SIMKL, which export JSON rather than CSV.
   *
   * `foreign-import.ts` has read both since August and nothing ever called it:
   * `detectForeignSource` knew only Letterboxd, and this walk only ever opened
   * `.csv`. Their exports were refused with no reason given — a parser with
   * seventeen passing tests and no door.
   *
   * Trakt is worth having now in particular: since 30 July 2026 a new Trakt API
   * app needs their VIP tier, and free accounts are limited to one connected
   * app — so people are moving, and the export ZIP is the route that needs
   * nothing from us and no token from them.
   */
  // A Simkl CSV (alone or in a ZIP) is refused before the CSV readers below
  // can mistake it for Letterboxd. See `isSimklCsv`.
  if (v2all.length === 0 && showRows.length === 0 && v1.length === 0) {
    for (const k of Object.keys(files)) {
      if (k.toLowerCase().endsWith('.csv') && isSimklCsv(strFromU8(files[k].subarray(0, 64)))) throw new Error(SIMKL_CSV);
    }
  }

  if (v2all.length === 0 && showRows.length === 0 && v1.length === 0) {
    const jsons: Record<string, unknown> = {};
    for (const k of Object.keys(files)) {
      if (!k.toLowerCase().endsWith('.json') || k.includes('__MACOSX')) continue;
      try {
        jsons[k] = JSON.parse(strFromU8(files[k]));
      } catch {
        // One unreadable file must not refuse the export it came in.
      }
    }
    // SOFA TIME first (2.0.3): its items carry `tmdb` and `addedDate`, words
    // none of the other three read, so nothing of theirs is claimed by it.
    // Every show is a TMDB id and goes through the same link as Serializd's.
    const sofa = sofaTimeItems(jsons);
    const found = sofa.length === 0 && Object.keys(jsons).length > 0 ? classifyForeignJson(Object.values(jsons)) : null;
    if (sofa.length > 0) {
      const shows = sofa.filter((i) => i.kind === 'show').map((i) => ({ showId: i.tmdb, showName: i.title }));
      const mapped = sofaTimeRows(sofa, await tmdbShowLinks(shows, onProgress, (item) => notImported.push(item)));
      showRows = mapped.showRows;
      v2all = mapped.episodeRows;
      v1 = mapped.movieRows;
      foreignMovieRatings = mapped.movieRatings;
      foreignEpRatings = mapped.episodeRatings ?? [];
      foreignMovieTmdb = new Map((mapped.movieTmdb ?? []).map((x) => [x.name, x.tmdbId]));
      source = 'sofatime';
    } else if (found) {
      // Serializd's rows are keyed by TMDB id and need the one networked step
      // first — see `serializdLinks`. The other two arrive already on TheTVDB ids.
      const mapped =
        found.source === 'simkl'
          ? simklRows(found.json)
          : found.source === 'serializd'
            ? serializdRows(found.records, await tmdbShowLinks(found.records, onProgress, (item) => notImported.push(item)))
            : traktRows(found.payload);
      showRows = mapped.showRows;
      v2all = mapped.episodeRows;
      v1 = mapped.movieRows;
      foreignMovieRatings = mapped.movieRatings;
      foreignEpRatings = mapped.episodeRatings ?? [];
      foreignComments = mapped.comments ?? [];
      foreignNotes = mapped.notes ?? foreignNotes;
      foreignMovieTmdb = new Map((mapped.movieTmdb ?? []).map((x) => [x.name, x.tmdbId]));
      foreignExtra = mapped;
      source = found.source;
    }
  }

  if (v2all.length === 0 && showRows.length === 0 && v1.length === 0) {
    // the browser-extension export (tvtime-series-<date>.csv and friends),
    // mapped onto the GDPR columns by the package. All three piles are empty on
    // the way in, so taking its empty answer for a missing file changes nothing.
    const community = readCommunityExport(reader);
    showRows = community.showRows;
    v2all = community.episodeRows;
    v1 = community.movieRows;
    if (!restore && showRows.length + v2all.length + v1.length > 0) source = 'extension_csv';
  }

  // ---- shows + follow state --------------------------------------------------
  for (const r of showRows) {
    if (!r.tv_show_id && r.tv_show_name) {
      notImported.push({ kind: 'show', name: r.tv_show_name, reason: 'Export row has no TV Time show id' });
    }
  }
  // shows the user deleted on purpose stay deleted — without this, every
  // silent self-repair re-import would resurrect them from the preserved
  // export (replace mode wipes meta first, so a clean start imports everything)
  // ---- episode watches: v2 events + v1 legacy events ---------------------------
  // v2 has one row per watch event but misses the earliest era; v1 holds the
  // 2021-vintage watches that never made it across. Parsed here (before the
  // deleted-list filter) so a show's real history can veto a stale deletion.
  const dead = deletedShowIds();
  // a show you actually watched (the export still carries episode rows for it)
  // is real data — never let a stale "deleted" flag skip it and silently lose
  // that history. Revive any such id, and persist so it stops being skipped.
  {
    const watchedIds = new Set<number>();
    for (const r of v2all) if (r.s_id && r.episode_number && r.season_number) watchedIds.add(Number(r.s_id));
    for (const r of v1) if (isV1EpisodeWatch(r)) watchedIds.add(Number(r.series_id));
    const revived = [...dead].filter((id) => watchedIds.has(id));
    if (revived.length) {
      for (const id of revived) dead.delete(id);
      setMeta('deletedShows', JSON.stringify([...dead]));
    }
  }
  // GDPR carries archived state in followed_tv_show.csv; the community export
  // carries it inline — `readShows` honours whichever is present
  const shows = readShows(showRows, csv('followed_tv_show.csv')).filter((s) => !dead.has(s.tvdbId));

  const watches = readEpisodeWatches(v2all);
  // rows from the legacy tracking file that TV Time's own migration dropped
  const staleV1: { showId: number; season: number; episode: number; watchedAt: string }[] = [];
  // shows the CURRENT tracking file has episodes for. Needed twice: to ignore
  // stale v1 rows, and to stop the counter-rebuild resurrecting the same show
  // by another route.
  const showsInV2 = new Set(watches.map((w) => w.showId));
  const exportHasV2Episodes = showsInV2.size > 0;
  {
    const inV2 = new Set(watches.map((w) => `${w.showId}-${w.season}-${w.episode}`));
    // which shows the CURRENT tracking file knows about. A show whose only
    // episode evidence is the 2021-era v1 file was dropped by TV Time's own
    // migration — reviving it invents history the user never had. (Guarded on
    // the export as a whole: an export with no v2 episodes at all is simply
    // old, and v1 is then the only record there is.)
    for (const r of v1) {
      if (!isV1EpisodeWatch(r)) continue;
      if (v1WatchIsStale(showsInV2.has(Number(r.series_id)), exportHasV2Episodes)) {
        // an earlier version imported this row; remember it precisely so the
        // merge pass below can take it back out. The generic retraction can't:
        // it keys off the bulk-fill timestamps, and a stale v1 row carries its
        // own 2021 date instead.
        staleV1.push({
          showId: Number(r.series_id),
          season: Number(r.season_number),
          episode: Number(r.episode_number),
          watchedAt: r.created_at || '',
        });
        continue;
      }
      const key = `${r.series_id}-${Number(r.season_number)}-${Number(r.episode_number)}`;
      if (inV2.has(key)) continue;
      inV2.add(key);
      watches.push({
        showId: Number(r.series_id),
        season: Number(r.season_number),
        episode: Number(r.episode_number),
        watchedAt: r.created_at || '',
        rewatch: 0,
        runtime: null,
        episodeId: Number(r.episode_id) || null,
      });
    }
  }
  // explicit-row snapshot BEFORE any rebuild fills — the counter correction
  // and the phantom retraction below both need to know what the export
  // actually contains, not what we synthesized
  const explicitKeys = new Map<number, Set<string>>();
  const firstWatchAt = new Map<number, string>();
  for (const w of watches) {
    if (!explicitKeys.has(w.showId)) explicitKeys.set(w.showId, new Set());
    explicitKeys.get(w.showId)!.add(`${w.season}-${w.episode}`);
    if (!firstWatchAt.has(w.showId) && w.watchedAt) firstWatchAt.set(w.showId, w.watchedAt);
  }
  // the moment each show was bulk-marked, from its v2 series row — also the
  // timestamp the ≤1.1.2 fill stamped on every row it invented
  const seriesDate = new Map<number, string>();
  for (const r of v2all) {
    if (r.s_id && !r.episode_number) seriesDate.set(Number(r.s_id), r.created_at || '');
  }

  // ---- movies: watched + watchlist from v1 tracking ---------------------------
  //
  // Two genuinely different films can share a title ("Ghostbusters" 1984 and
  // 2016), and `movies.name` is the primary key — five films vanished from a
  // real 546-film export that way. `readMovies` splits them only when the
  // source says they ARE different works, and keeps a watched "Dune (2021)"
  // from coming back as an unwatched "Dune" off the export's own to-watch row.
  //
  // `audit` is what the EXPORT contained, before any of our own parsing narrows
  // it. The summary's totals are derived from what we managed to parse, so a
  // dropped row shrinks the numerator AND the denominator and the gap becomes
  // invisible — which is exactly why a tester reporting "far fewer movies than
  // I watched" could not be diagnosed. These counters are the raw truth.
  const { movies: parsedMovies, audit: movieRaw } = readMovies(v1);
  // movies the user deleted on purpose stay deleted (repair does INSERT OR
  // REPLACE, which would otherwise resurrect them); replace mode wipes meta,
  // so a clean start re-imports everything
  const deadMovies = deletedMovieNames();
  // ...unless they hand us the file themselves and it says they WATCHED it.
  // A critic deleted two wrongly matched films, re-imported to get the right
  // ones, and was told for three releases that 90 of his 92 films "share a
  // title". The deleted list is there to stop a silent repair, not its owner.
  if (byHand) {
    const back = parsedMovies.filter((m) => m.watchedAt && deadMovies.has(m.name));
    if (back.length) {
      for (const m of back) deadMovies.delete(m.name);
      setMeta('deletedMovies', JSON.stringify([...deadMovies]));
    }
  }
  const movies = parsedMovies.filter((m) => !deadMovies.has(m.name));

  // ---- episode + movie votes ---------------------------------------------------
  // TV Time's 0..3 and legacy 26..30 scales both arrive as 1–5 stars from the
  // package (`ratingStars`); emotion ids are per-file, see `readEpisodeEmotions`.
  // OUT OF TEN from here on, as `episode_ratings.stars` is since 2.0.0: a TV
  // Time vote is a whole star, two points.
  const epRatings = [
    ...readEpisodeRatings(csv('ratings-3-prod-episode_votes.csv')).map(({ stars, ...r }) => ({ ...r, ten: stars * 2 })),
    // A foreign export's are already out of ten, and carry no TV Time row id.
    ...foreignEpRatings.map((r) => ({ ...r, epId: null })),
  ];
  const epEmotions = [
    ...readEpisodeEmotions(csv('emotions-3-prod-episode_votes.csv')),
    // Already the app's own index (Bingers), with no TV Time row id.
    ...(foreignExtra.episodeEmotions ?? []).map((e) => ({ ...e, epId: null })),
  ];
  // "where did you watch" per episode — source id 3 is TV Time's Computer
  // bucket; anything else lands on Other (see the write below)
  const epWatchedOn = readEpisodeWatchedOn(csv('watched_on_episode.csv'));
  // "who was your favorite?" votes — TV Time stored only its internal
  // character id, so the vote imports as a count (name stays unknown);
  // OpenTV's own backups carry the name in the sidecar instead
  const charVotes = readCharacterVotes(csv('show_character_episode_vote.csv'));

  // OUT OF TEN, as `movies.stars` is since 2.0.0. A foreign export brings its
  // own, already converted; a GDPR one has whole stars in a file of vote keys,
  // and a whole star is two points.
  const movieRatings = foreignMovieRatings.length
    ? foreignMovieRatings
    : readMovieRatings(csv('ratings-live-votes.csv'))
        .map((r) => ({ name: r.name, ten: ratingFromStars(r.stars) }))
        .filter((r): r is typeof r & { ten: number } => r.ten != null);
  const movieEmotions = [...readMovieEmotions(csv('emotions-live-votes.csv')), ...(foreignExtra.movieEmotions ?? [])];

  // ---- favorites: shows also live in the favorite-series list (with order),
  // movies only in favorite-movies as tracking uuids -----------------------------
  // uuid → movie name, from BOTH tracking eras — a list movie whose uuid only
  // appears in v2 would otherwise be dropped from the list
  const uuidToMovie = movieNamesByUuid(v1, v2all);
  // A foreign export's lists and favourites arrive already in this shape (Bingers).
  const listRows = [...csvLoose('lists-prod-lists'), ...(foreignExtra.listRows ?? [])];
  const { showIds: favShowIds, movieNames: favMovieNames } = readFavorites(listRows, uuidToMovie);

  // ---- profile + the TV Time ids that reconnect the social graph later ----------
  const profile = readProfile(reader);
  const username = profile.username;
  const tvtimeUserId = profile.userId;
  /*
   * WHICH BUTTON THE JOIN SCREEN SHOULD POINT AT. The export names the account
   * it came from; the join screen otherwise asks a question this file already
   * answers, and a wrong answer there does not fail — it quietly makes a
   * SECOND, empty profile. Read here rather than on that screen because the
   * screen has no zip, and `auth-prod-login.csv` is only ever in the file.
   */
  const signIn = tvtimeSignIn(csv('auth-prod-login.csv'), csv('user.csv')[0]);
  const friendIds = readFriendIds(csv('friend.csv'));
  const badgeRows = csv('user_badge.csv');
  // votes reference shows by NAME only — match case/space-insensitively and
  // learn alias spellings from the tracking rows, or ratings silently vanish
  const nameKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const byName = new Map(shows.map((s) => [nameKey(s.name), s.tvdbId]));
  for (const r of v2all) {
    if (r.s_id && r.series_name && !byName.has(nameKey(r.series_name))) {
      byName.set(nameKey(r.series_name), Number(r.s_id));
    }
  }

  // TheTVDB episode ids per (show, season, episode). Every row kind in the
  // export carries one, and the exporter writes them back out so a round-trip
  // export stays byte-compatible with TV Time's own.
  const rowIdsByShow = new Map<number, Record<string, number>>();
  const recordRowId = (showId: number | null | undefined, season: number, episode: number, epId: number | null) => {
    if (!showId || !epId) return;
    let ids = rowIdsByShow.get(showId);
    if (!ids) rowIdsByShow.set(showId, (ids = {}));
    ids[`${season}-${episode}`] ??= epId;
  };
  for (const w of watches) recordRowId(w.showId, w.season, w.episode, w.episodeId);
  for (const r of epRatings) recordRowId(byName.get(nameKey(r.name)), r.season, r.episode, r.epId);
  for (const e of epEmotions) recordRowId(byName.get(nameKey(e.name)), e.season, e.episode, e.epId);
  for (const w of epWatchedOn) recordRowId(byName.get(nameKey(w.name)), w.season, w.episode, w.epId);
  for (const v of charVotes) recordRowId(byName.get(nameKey(v.name)), v.season, v.episode, v.epId);

  // ---- personal info + profile photos (download now, before TV Time's CDN
  // goes dark); unique filenames because expo-image caches by uri ------------------
  const { avatarUrl, coverUrl, countryCode, bio, gender, birthYear } = profile;

  // ---- your own comments, from both comment systems -------------------------------
  // see `readComments`. The uuid it keeps
  // is TV TIME'S OWN, kept because nothing else can stand in for it: it is what
  // CommsUni's archive is addressed by, and therefore the only way the pictures
  // that died with TV Time's CDN ever come back.
  const commentRows = [
    ...readComments(reader),
    // Reviews from a foreign export: text on a show or an episode, nothing
    // else — no likes, no picture, no TV Time uuid to find one by.
    ...foreignComments.map((c) => ({
      type: 'comment',
      entity: c.entity,
      text: c.text,
      date: c.date,
      likes: 0,
      replies: 0,
      imageUrl: null,
      ratio: null,
      tvtimeUuid: null,
      tvtimeId: null,
      tvtimeParentId: null,
    })),
  ];

  // ---- social graph: followers + names, mined from your notifications -------------
  // ("X followed you" events carry the name, profile id and avatar; the JSON
  // payload sits in the `data` column, and commenter ids hide in avatar urls)
  /*
   * WHAT THIS IMPORT ACTUALLY DID, recorded here because here is the only place
   * that knows. Counts only — rows in, rows accepted — never a title or a date.
   *
   * An import can filter out every watch row in the file and still report
   * success, and until this existed nothing on the phone could say so. A real
   * user ended up with 428 ratings, 35 comments and no history at all, and the
   * only way to diagnose it would have been to ask for their entire viewing
   * archive: the one thing this app exists not to need.
   *
   * Stamped even on a good import, so the numbers are there the next time
   * somebody asks a question nobody can currently answer.
   */
  try {
    const diagnosis: ImportDiagnosis = {
      episodeRows: v2all.filter((r) => r.s_id || r.season_number || r.episode_number).length,
      episodesAccepted: watches.length,
      showRows: showRows.length,
      ratingRows: epRatings.length,
      commentRows: commentRows.length,
    };
    setMeta('importDiagnosis', JSON.stringify({ ...diagnosis, verdict: importVerdict(diagnosis) }));
  } catch {
    // Diagnostics must never be the reason an import fails.
  }

  const { people: idName, followers, feed } = readNotifications(csvLoose('notifications-prod-notifications'));
  onProgress({ phase: 'Fetching your profile photos…', done: 0, total: 1 });
  const stamp = Date.now();
  // a copy bundled in the ZIP (our own backup/export) beats re-fetching a
  // URL the shutdown killed; a live URL still downloads fresh as before
  const bundledAvatar = bundledFile(extras.profile?.avatarFile);
  const bundledCover = bundledFile(extras.profile?.coverFile);
  const [avatarFile, coverFile] = await Promise.all([
    bundledAvatar
      ? Promise.resolve(bundledAvatar)
      : avatarUrl
        ? fetchToDocuments(avatarUrl, `profile-avatar-${stamp}.jpg`)
        : Promise.resolve(null),
    bundledCover
      ? Promise.resolve(bundledCover)
      : coverUrl
        ? fetchCoverToDocuments(coverUrl, `profile-cover-${stamp}.jpg`)
        : Promise.resolve(null),
  ]);

  // comment photos too — same reasoning, the CDN won't outlive the shutdown.
  // downloaded concurrently (was one-at-a-time — the single biggest import
  // stall); the index rides along so filenames stay unique without a counter
  const withImages = commentRows.filter((c) => c.imageUrl);
  const commentImages = new Map<string, string>();
  for (const m of extras.commentImages ?? []) {
    if (bundledFile(m.file)) commentImages.set(m.url, m.file);
  }
  const commentTargets = withImages
    .filter((c) => !commentImages.has(c.imageUrl!))
    .slice(0, 100)
    .map((c, i) => ({ c, i }));
  await pool(
    commentTargets,
    async ({ c, i }) => {
      // keep the real extension — GIFs must stay .gif to animate
      const ext = /\.(gif|png|webp)(\?|$)/i.exec(c.imageUrl!)?.[1]?.toLowerCase() ?? 'jpg';
      const saved = await fetchToDocuments(c.imageUrl!, `comment-img-${stamp}-${i}.${ext}`);
      if (saved) commentImages.set(c.imageUrl!, saved);
      return null;
    },
    8,
    (done) => onProgress({ phase: 'Saving your comment photos…', done, total: commentTargets.length }),
  );

  // friends' avatars as well — small files, big difference once the CDN dies
  const socialUrls = [
    ...new Set([...followers.map((f) => f.imageUrl), ...[...idName.values()].map((v) => v.imageUrl)].filter((u): u is string => !!u)),
  ];
  const socialImages = new Map<string, string>();
  for (const m of extras.socialImages ?? []) {
    if (bundledFile(m.file)) socialImages.set(m.url, m.file);
  }
  await pool(
    socialUrls
      .filter((url) => !socialImages.has(url))
      .slice(0, 60)
      .map((url, i) => ({ url, i })),
    async ({ url, i }) => {
      const saved = await fetchToDocuments(url, `social-img-${stamp}-${i}.jpg`);
      if (saved) socialImages.set(url, saved);
      return null;
    },
    8,
  );

  // the notification history itself — badge unlocks, follows, likes, comments
  // (newest 100, already sorted by the package; only the picture is ours)
  const notificationFeed = feed.map(({ text, date, imageUrl }) => ({
    text,
    date,
    image: imageUrl ? (socialImages.get(imageUrl) ?? imageUrl) : null,
  }));

  // ---- resolve artwork from TMDB, on the phone -----------------------------------
  let doneCount = 0;
  const report = (phase: string, total: number) => (done: number) =>
    onProgress({ phase, done, total });

  const showPosters = new Map<number, string>();
  const showTmdb = new Map<number, number>();
  // shows TMDB can't find but TheTVDB can (TV Time is TheTVDB-native, so its
  // tvdbId is a direct hit) — resolved here so they don't show as "needs
  // attention"; their episode lists fill from the launch metadata pre-cache
  const showTvdb = new Set<number>();
  // shows recovered by name (TVDB-id lookup failed) get their link persisted as
  // a hint so the runtime metadata fetch doesn't re-run the same failing lookup
  const showTmdbFromName = new Map<number, number>();
  // normalize titles for confident matching — case, accents, Arabic variants
  // and punctuation ignored (same rule the movie matcher uses)
  const normTitle = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f\u064b-\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  await lookupWithRetry(
    shows,
    async (s) => {
      // In a try: a TMDB failure here used to end the whole lookup for the
      // show, skipping the name search and TheTVDB below.
      let hit: { id: number; poster_path?: string } | undefined;
      try {
        const found = await tmdb<{ tv_results: { id: number; poster_path?: string }[] }>(
          `/find/${s.tvdbId}?external_source=tvdb_id`,
        );
        hit = found.tv_results?.[0];
      } catch {
        hit = undefined;
      }
      if (hit?.id) {
        showTmdb.set(s.tvdbId, hit.id);
        if (hit.poster_path) showPosters.set(s.tvdbId, `https://image.tmdb.org/t/p/w342${hit.poster_path}`);
        return null;
      }
      // TV Time's old TheTVDB ids don't always map to TMDB's stored tvdb_id
      // (e.g. Prison Break, Reign) — fall back to a confident name match so
      // mainstream shows still get artwork and episodes instead of nothing.
      // A wrong poster is worse than none, so require an exact title match.
      try {
        // strip only fan-added noise suffixes that never distinguish a real
        // show — TV Time appends these ("Lego Elves webisodes"), TMDB doesn't.
        // Meaningful discriminators like "(US)" or "(2005)" are left intact.
        const query = s.name.replace(/\s+(webisodes?|minisodes?|shorts?|specials?|web series)$/i, '').trim();
        const res = await tmdb<{ results: { id: number; name?: string; original_name?: string; poster_path?: string; vote_count?: number }[] }>(
          `/search/tv?query=${encodeURIComponent(query)}`,
        );
        const want = normTitle(query);
        const exact = (res.results ?? []).filter((x) => normTitle(x.name || '') === want || normTitle(x.original_name || '') === want);
        const pick = exact.sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))[0];
        if (pick) {
          showTmdb.set(s.tvdbId, pick.id);
          showTmdbFromName.set(s.tvdbId, pick.id);
          if (pick.poster_path) showPosters.set(s.tvdbId, `https://image.tmdb.org/t/p/w342${pick.poster_path}`);
        }
      } catch {
        // search failed — the show still imports name-only, Fix Match available
      }
      // still no TMDB match → TheTVDB by tvdbId (a direct, reliable hit). Fills
      // the poster now; episode lists arrive via the launch metadata pre-cache.
      if (!showTmdb.has(s.tvdbId)) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { tvdbSeries } = require('@/tvdb') as typeof import('@/tvdb');
          const tv = await tvdbSeries(s.tvdbId);
          if (tv) {
            showTvdb.add(s.tvdbId);
            if (tv.image && !tv.image.includes('/images/missing/')) showPosters.set(s.tvdbId, tv.image);
          }
        } catch {
          // TheTVDB unreachable / no key — falls through to name-only
        }
      }
      return null;
    },
    (s) => !showTmdb.has(s.tvdbId) && !showTvdb.has(s.tvdbId),
    10,
    (done) =>
      onProgress({
        phase: 'Finding show artwork…',
        done,
        total: shows.length,
        // live tallies for the import screen to count up
        counts: { shows: shows.length, episodes: watches.length, movies: movies.filter((m) => m.watchedAt).length },
      }),
  );
  // persist EVERY resolved TMDB link, not just name-recovered ones. Metadata
  // resolves through the hint, and — critically — dedupeDuplicateShows at the
  // end of this import reads these to tell same-named shows apart. Without
  // them a fresh import knows no identities, and its guard failed open: the
  // 2024 "Avatar" live-action (8 watches) was folded into the 2005 animated
  // (61 watches), its overlapping episodes dropped and its row deleted.
  for (const [tvdbId, tmdbId] of showTmdb) {
    db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [`showTmdbHint:${tvdbId}`, String(tmdbId)]);
  }
  // sidecar links fill what the lookup missed — a show the user fix-matched
  // stays matched across restores
  for (const ex of extras.movies ?? []) {
    if (ex.watchedOn) {
      db.runSync('UPDATE movies SET watchedOn = COALESCE(watchedOn, ?) WHERE name = ?', [ex.watchedOn, ex.name]);
    }
    const exTen = sidecarTen(ex.stars);
    if (exTen != null) {
      // exact OpenTV stars beat the lossy TV Time-format CSV approximation
      db.runSync(merge ? 'UPDATE movies SET stars = COALESCE(stars, ?) WHERE name = ?' : 'UPDATE movies SET stars = ? WHERE name = ?', [exTen, ex.name]);
    }
    if (ex.rewatchCount != null && ex.rewatchCount > 0) {
      db.runSync('UPDATE movies SET rewatchCount = ? WHERE name = ? AND COALESCE(rewatchCount, 0) < ?', [
        ex.rewatchCount,
        ex.name,
        ex.rewatchCount,
      ]);
    }
    for (const at of ex.rewatchDates ?? []) logMovieRewatch(ex.name, at);
  }
  for (const ex of extras.epWatchedOn ?? []) {
    db.runSync(
      `INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO episode_watched_on (showId, season, episode, source) VALUES (?, ?, ?, ?)`,
      [ex.showId, ex.season, ex.episode, ex.source],
    );
  }
  for (const ex of extras.epStars ?? []) {
    // exact OpenTV stars beat the lossy TV Time-format CSV approximation
    const ten = sidecarEpTen(ex.stars);
    if (ten == null) continue;
    db.runSync(
      merge
        ? 'UPDATE episode_ratings SET stars = ? WHERE showId = ? AND season = ? AND episode = ?'
        : 'INSERT OR REPLACE INTO episode_ratings (showId, season, episode, stars) VALUES (?, ?, ?, ?)',
      merge ? [ten, ex.showId, ex.season, ex.episode] : [ex.showId, ex.season, ex.episode, ten],
    );
  }
  for (const ex of extras.shows ?? []) {
    if (ex.tmdbId && !showTmdb.has(ex.tvdbId)) showTmdb.set(ex.tvdbId, ex.tmdbId);
    if (ex.posterUrl && !showPosters.has(ex.tvdbId)) showPosters.set(ex.tvdbId, ex.posterUrl);
  }
  // TV Time keeps a stale placeholder for shows announced years before release
  // (e.g. "Avatar: The Last Airbender (2021)") next to the real, watched entry
  // ("… (2024)"). The placeholder has 0 watches and no database match, so it
  // otherwise nags as "needs attention" forever and leaves an empty duplicate.
  // Fold it silently into the watched sibling that shares its base name.
  const baseNm = (name: string) =>
    name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+\d{4}\s*$/, '').trim();
  const watchedMatchedByBase = new Map<string, number>();
  for (const s of shows) {
    const watched = (explicitKeys.get(s.tvdbId)?.size ?? 0) > 0;
    if (watched && (showTmdb.has(s.tvdbId) || showTvdb.has(s.tvdbId))) watchedMatchedByBase.set(baseNm(s.name), s.tvdbId);
  }
  const foldedPlaceholders = new Set<number>();
  for (const s of shows) {
    if (showTmdb.has(s.tvdbId) || showTvdb.has(s.tvdbId)) continue;
    const sibling = watchedMatchedByBase.get(baseNm(s.name));
    const isYearPlaceholder = /\(\d{4}\)\s*$/.test(s.name);
    const noHistory = (explicitKeys.get(s.tvdbId)?.size ?? 0) === 0;
    if (isYearPlaceholder && noHistory && sibling && sibling !== s.tvdbId) {
      foldedPlaceholders.add(s.tvdbId);
      setMeta(`showRemap:${s.tvdbId}`, String(sibling)); // any stray link resolves to the real show
    }
  }

  // shows resolve by TVDB id — an exact lookup — so a miss means TMDB simply
  // doesn't know the show; it still imports with everything you logged
  for (const s of shows) {
    if (foldedPlaceholders.has(s.tvdbId)) continue; // known TV Time duplicate — not a real gap
    if (!showTmdb.has(s.tvdbId) && !showTvdb.has(s.tvdbId)) {
      notImported.push({ kind: 'show', name: s.name, reason: 'Not found on TMDB or TheTVDB — artwork and episode lists may be missing', id: s.tvdbId, fixable: true, matchIssue: true });
    }
  }

  // ---- bulk-marked shows: TV Time sometimes stored ONLY a count (plus at
  // most a stray row or two), not one row per episode — rebuild those so
  // history, progress and continue tracking work. Shows with a real row
  // history never get topped up: their counter surplus is rewatch/re-mark
  // inflation (verified: counts exceeding a show's real episode total), and
  // filling from it invents watches the user never made. The two clusters
  // are far apart in practice (1 row/84 seen vs 73 rows/87 seen).
  const bulkOnly = new Set<number>();
  // shows whose rebuild was attempted but produced nothing this run (offline,
  // no TMDB match): their previously-filled history must survive retraction,
  // and the repair revision must not be stamped as done
  const fillFailed = new Set<number>();
  {
    // TV Time ships TWO disagreeing counters. `nb_episodes_seen` is the one
    // we fill from, and it is demonstrably unreliable: in the reference export
    // Haikyu!! carries nb_episodes_seen 84 against a single watch row for
    // S01E01, so the fill invented 83 episodes of a show the owner had never
    // watched. The v1 `count-watch-episode-series` row is the cross-check —
    // when it AGREES with the rows we parsed, that row set is complete and the
    // inflated counter must be ignored. (It undercounts on big libraries, so
    // it is only ever used to veto a fill, never to size one.)
    const seriesWatchCount = new Map<number, number>();
    for (const r of v1) {
      if (r.type === 'count-watch-episode-series' && r.series_id) {
        const n = Number(r.watch_count);
        if (Number.isFinite(n)) seriesWatchCount.set(Number(r.series_id), n);
      }
    }
    const gapShows = shows.filter((s) => {
      const rows = explicitKeys.get(s.tvdbId)?.size ?? 0;
      const corroborated = seriesWatchCount.get(s.tvdbId) ?? null;
      // TV Time's own migration left this show out of the current tracking
      // file entirely. Rebuilding it from the counter would resurrect by one
      // route exactly what the stale-v1 rule just refused by another — and
      // with no rows left to compare against, the corroboration check can no
      // longer catch it (0 rows makes `count <= rows` false for any count).
      if (exportHasV2Episodes && !showsInV2.has(s.tvdbId)) {
        if (s.episodesSeen > 0) {
          notImported.push({
            kind: 'episodes',
            name: s.name,
            reason: `TV Time's counter claimed ${s.episodesSeen} episodes watched, but its records list none — nothing imported`,
            id: s.tvdbId,
          });
        }
        return false;
      }
      if (shouldBulkFill(rows, s.episodesSeen, corroborated)) return true;
      // tell the user when we deliberately ignored an inflated counter — the
      // difference is otherwise invisible, and on a merge re-import the
      // retraction below also deletes rows a previous version fabricated
      if (rows <= 2 && s.episodesSeen >= rows + 8 && corroborated != null && corroborated <= rows) {
        notImported.push({
          kind: 'episodes',
          name: s.name,
          reason: `TV Time's counter claimed ${s.episodesSeen} episodes watched, but its own records list ${rows} — kept your ${rows}`,
          id: s.tvdbId,
        });
      }
      return false;
    });
    for (const s of gapShows) bulkOnly.add(s.tvdbId);
    let gapDone = 0;
    for (const s of gapShows) {
      onProgress({ phase: 'Restoring bulk-marked episodes…', done: gapDone++, total: gapShows.length });
      // season structure: bundled metadata when we have it, else one TMDB call
      let seasonCounts: [number, number][] = [];
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { showMeta } = require('@/metadata') as typeof import('@/metadata');
        const m = showMeta(s.tvdbId);
        if (m) seasonCounts = Object.entries(m.seasons).map(([n, v]) => [Number(n), v.count]);
      } catch {}
      if (seasonCounts.length === 0) {
        const tid = showTmdb.get(s.tvdbId);
        const missing = s.episodesSeen - (explicitKeys.get(s.tvdbId)?.size ?? 0);
        if (!tid) {
          fillFailed.add(s.tvdbId);
          // "NO TMDB MATCH" AND "WE NEVER LOOKED" ARE DIFFERENT, and only one
          // of them is worth telling somebody about. The id comes from the
          // artwork pass above, which stops early when the network gives up or
          // the budget runs out — so every show it did not reach arrives here
          // looking exactly like a show TMDB has never heard of. Reporting
          // those would fill the import summary with FIND buttons for shows
          // that match perfectly well, and invite the reader to go and fix
          // several hundred things that are not broken.
          //
          // It still counts as a failure for `fillFailed`, which is what keeps
          // `repairRev` unstamped so the pass runs again on the next launch.
          // Silent and retried, rather than loud and wrong.
          if (!netIsOpen()) {
            notImported.push({
              kind: 'episodes',
              name: s.name,
              reason: `${missing} bulk-marked episodes couldn't be rebuilt — no TMDB match`,
              // matching the show IS the fix here, so carry the id and offer FIND
              id: s.tvdbId,
              fixable: true,
              matchIssue: true,
            });
          }
          continue;
        }
        try {
          const d = await tmdb<{ seasons?: { season_number: number; episode_count?: number }[] }>(`/tv/${tid}`);
          seasonCounts = (d.seasons ?? []).map((x) => [x.season_number, x.episode_count ?? 0]);
        } catch {
          fillFailed.add(s.tvdbId);
          // Same distinction as above: a refusal from the breaker is not a
          // lookup that failed on its merits, and the retry next launch is the
          // answer rather than a row in the summary.
          if (netIsOpen()) continue;
          notImported.push({
            kind: 'episodes',
            name: s.name,
            reason: `${missing} bulk-marked episodes couldn't be rebuilt — TMDB lookup failed`,
            id: s.tvdbId,
            fixable: true,
            matchIssue: true,
          });
          continue;
        }
      }
      seasonCounts.sort((a, b) => a[0] - b[0]);
      const have = new Set<string>(explicitKeys.get(s.tvdbId) ?? []);
      let need = s.episodesSeen - have.size;
      const fillDate = seriesDate.get(s.tvdbId) || firstWatchAt.get(s.tvdbId) || '';
      // fill regular seasons from the start (fill-previous semantics); never
      // specials — the counter counts regular episodes, and padding specials
      // marks content the user never touched
      for (const [season, count] of seasonCounts) {
        if (season < 1) continue;
        for (let epn = 1; epn <= count && need > 0; epn++) {
          if (have.has(`${season}-${epn}`)) continue;
          have.add(`${season}-${epn}`);
          watches.push({ showId: s.tvdbId, season, episode: epn, watchedAt: fillDate, rewatch: 0, runtime: null, episodeId: null });
          need--;
        }
        if (need <= 0) break;
      }
    }
  }

  /** `sure`: the file named the film, or exactly one film has that title and year —
   *  confident enough to correct an older import's wrong id (2.4.6). */
  type Resolved = { poster: string | null; year: string | null; tmdbId: number | null; sure?: boolean };
  const movieInfo = new Map<string, Resolved>();
  /*
   * A SERIES FILED AS A FILM (2.4.1). Letterboxd now lists series too — a
   * Korean drama, a miniseries — and its export has one kind of row, so they
   * arrived here as films no film database knows ("Crash Course in Romance",
   * Henrike's friend, 13 Nov: 32 of 747). When the film search finds nothing
   * and TMDB has a SERIES of exactly that name that started that year, it goes
   * to the shows instead, by its TheTVDB id. Exact name and year only: a near
   * miss stays a film to fix by hand rather than becoming the wrong show.
   */
  const seriesNotFilms = new Map<string, { tvdbId: number; name: string; poster: string | null }>();
  /*
   * ONE EPISODE FILED AS A FILM: Letterboxd's "Black Mirror: Nosedive". The
   * part before the colon is the series, the rest that episode's title; when
   * TheTVDB has an episode of exactly that name, it is marked watched on the
   * day the file says (2.4.1).
   */
  const episodeNotFilms = new Map<string, { tvdbId: number; name: string; poster: string | null; season: number; episode: number }>();
  const episodeMarks: [string, { tvdbId: number; season: number; episode: number }][] = [];
  await lookupWithRetry(
    movies,
    async (m) => {
      // a link carried in the sidecar (earlier match or the user's Fix match)
      // beats searching again
      const ex = extrasMovie.get(m.name);
      if (ex?.tmdbId) {
        movieInfo.set(m.name, { poster: ex.poster, year: ex.year, tmdbId: ex.tmdbId });
        return null;
      }
      // The file named the film's TMDB id (Simkl), or its Letterboxd page
      // does (2.4.8): ask for that film.
      const lbxUri = foreignMovieLetterboxd.get(m.name);
      const lbxId = lbxUri ? await letterboxdFilmTmdbId(lbxUri) : null;
      const fid = foreignMovieTmdb.get(m.name) ?? lbxId;
      if (fid) {
        try {
          const f = await tmdb<{ poster_path?: string; release_date?: string; id: number }>(`/movie/${fid}`);
          movieInfo.set(m.name, {
            poster: f.poster_path ? `https://image.tmdb.org/t/p/w342${f.poster_path}` : null,
            year: (f.release_date || '').slice(0, 4) || null,
            tmdbId: f.id || fid,
            sure: true,
          });
          return null;
        } catch {
          // falls through to the title search below
        }
      }
      type MovieHit = { title?: string; original_title?: string; poster_path?: string; release_date?: string; id: number; vote_count?: number };
      // A twin told apart by its year is still searched by its own title.
      const title = foreignMovieTitle.get(m.name) ?? m.name;
      // A curly apostrophe finds nothing on TMDB ("Amy’s Demon"); a straight one does.
      const query = encodeURIComponent(searchableTitle(title));
      const res = await tmdb<{ results: MovieHit[] }>(`/search/movie?query=${query}`);
      // Confident matches only (see `pickTmdbMovieResult`). THE YEAR THE
      // LIBRARY ALREADY KNOWS narrows them: a restore merges into rows the
      // phone already has — "Hope" (2026), picked in onboarding with its
      // TheTVDB id — and a title-only search handed it the 2013 "Hope", whose
      // TMDB id then opened as the film. No year known: the old rule.
      const knownYear =
        ex?.year ??
        // The file's own year (Letterboxd, IMDb…): it was read and then never
        // used, so "Glass Onion" (2022) could not tell itself apart (2.4.1).
        m.year ??
        db.getFirstSync<{ year: string | null }>('SELECT year FROM movies WHERE name = ? OR originalName = ?', [m.name, m.name])?.year ??
        null;
      const y = Number((knownYear ?? '').slice(0, 4));
      /*
       * AN EXACT YEAR BEATS ±1 (2.4.5, a podcaster in Oman, 24 Nov). The Arabic
       * "Banana" (2009) is not on page one of a plain search; the 2010 "Banana"
       * is, and ±1 took it. When the first page has nothing from that very
       * year, the dated search is asked too and its same-year film wins.
       *
       * ALWAYS, NOT ONLY THEN (2.4.8). Page one holding ONE film of that year
       * did not mean it was the only one: the Hong Kong "The Sniper" (2009) is
       * there, the Kuwaiti one only in the dated search, so the pool had a
       * single candidate and took it as sure.
       */
      let pool = res.results;
      if (y > 1800) {
        try {
          pool = [...(await tmdb<{ results: MovieHit[] }>(`/search/movie?query=${query}&primary_release_year=${y}`)).results, ...pool];
        } catch {
          // the first page is all there is
        }
      }
      let pick = pickTmdbMovieResult(pool, title, knownYear);
      const sameYear = y > 1800 && tmdbMovieCandidates(pool, title, knownYear).sameYear;
      // a film the Letterboxd page names otherwise is never sure (its /movie failed)
      let sure = !!pick && sameYear && (!lbxId || pick.id === lbxId);
      /*
       * TWO FILMS, ONE TITLE, ONE YEAR: "The Sniper" (2009) from Hong Kong and
       * the Arabic one. Letterboxd's own page says which (`data-tmdb-id`), so
       * it is asked, once, for exactly these films and BEFORE the votes (80 to
       * 2 would pick Hong Kong). No link or no answer: the most-voted only
       * when it dominates (a TV Time "Venom" beside a short), else left
       * unmatched for Fix match rather than guessed.
       */
      const tie = pick || !(y > 1800) ? [] : tmdbMovieCandidates(pool, title, knownYear).hits;
      if (tie.length > 1) {
        const linked = tie.find((h) => h.id === lbxId);
        pick = linked ?? dominantTmdbMovie(tie);
        if (!pick) return null;
        // MOST VOTES IS A GUESS, NOT AN ANSWER (2.4.8): it fills an empty row
        // and never replaces a film already linked. Only the page is sure.
        sure = !!linked;
      }
      /*
       * TWO MORE TRIES, ONLY FOR WHAT THE FIRST MISSED (2.4.1, Henrike's
       * friend's Letterboxd file: 1,491 titles, 23 unmatched before these).
       * A short common title ("Life", "Wild", "Good") is found by the dated
       * search above; these come after it.
       * - Letterboxd dates a film by its festival year ("Prozac Nation" 2001,
       *   released 2003): the same title, a little further off (`pickTmdbMovieResultLoose`).
       * - The file's title is not TMDB's ("Nausicaä of the Valley of the Wind" is
       *   "Warriors of the Wind" there): checked against the alternative titles
       *   of the candidates from that year.
       */
      if (!pick && y > 1800) {
        try {
          pick = pickTmdbMovieResultLoose(pool, title, knownYear);
          if (!pick) {
            const near = pool.filter((x) => Math.abs(Number((x.release_date || '').slice(0, 4)) - y) <= 1).slice(0, 3);
            for (const c of near) {
              const alt = await tmdb<{ titles?: { title?: string }[] }>(`/movie/${c.id}/alternative_titles`);
              if ((alt.titles ?? []).some((t) => sameTitleLoose(t.title ?? '', title))) {
                pick = c;
                break;
              }
            }
          }
        } catch {
          // left unmatched, fixable by hand
        }
      }
      if (pick) {
        movieInfo.set(m.name, {
          poster: pick.poster_path ? `https://image.tmdb.org/t/p/w342${pick.poster_path}` : null,
          year: (pick.release_date || '').slice(0, 4) || null,
          tmdbId: pick.id,
          sure,
        });
      }
      // no confident TMDB match → TheTVDB (v4 covers movies), exact-name only so
      // it never attaches the wrong poster. No tmdbId, so it stays fix-matchable.
      if (!movieInfo.get(m.name)) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { tvdbFindMovie } = require('@/tvdb') as typeof import('@/tvdb');
          const tv = await tvdbFindMovie(m.name);
          if (tv?.image && !tv.image.includes('/images/missing/')) {
            movieInfo.set(m.name, { poster: tv.image, year: tv.year, tmdbId: null });
          }
        } catch {
          // TheTVDB unreachable / no key — falls through to name-only
        }
      }
      if (!movieInfo.get(m.name) && m.year && /^\d{4}/.test(m.year)) {
        try {
          const tv = await tmdb<{ results: { id: number; name?: string; original_name?: string; first_air_date?: string; poster_path?: string | null }[] }>(
            `/search/tv?query=${encodeURIComponent(searchableTitle(m.name))}&first_air_date_year=${m.year.slice(0, 4)}`,
          );
          let hit = pickTmdbSeriesResult(tv.results, m.name, m.year);
          // A drama known by more than one English name ("Strong Woman Do
          // Bong-Soon" is "Strong Girl Bong-soon" on TMDB): its alternative titles.
          if (!hit) {
            for (const c of tv.results.filter((x) => (x.first_air_date || '').slice(0, 4) === m.year!.slice(0, 4)).slice(0, 3)) {
              const alt = await tmdb<{ results?: { title?: string }[] }>(`/tv/${c.id}/alternative_titles`);
              if ((alt.results ?? []).some((t) => sameTitleLoose(t.title ?? '', m.name))) {
                hit = c;
                break;
              }
            }
          }
          if (hit) {
            const ids = await tmdb<{ tvdb_id?: number | null }>(`/tv/${hit.id}/external_ids`);
            if (ids.tvdb_id && ids.tvdb_id > 0) {
              seriesNotFilms.set(m.name, {
                tvdbId: ids.tvdb_id,
                name: hit.name || m.name,
                poster: hit.poster_path ? `https://image.tmdb.org/t/p/w342${hit.poster_path}` : null,
              });
            }
          }
        } catch {
          // stays an unmatched film, fixable by hand
        }
      }
      const parts = splitEpisodeTitle(m.name);
      if (!movieInfo.get(m.name) && !seriesNotFilms.has(m.name) && parts) {
        try {
          const tv = await tmdb<{ results: { id: number; name?: string; original_name?: string; first_air_date?: string; poster_path?: string | null }[] }>(
            `/search/tv?query=${encodeURIComponent(parts.show)}`,
          );
          const want = parts.show.toLowerCase();
          const hit = tv.results.find((r) => (r.name ?? '').toLowerCase() === want || (r.original_name ?? '').toLowerCase() === want);
          const ids = hit ? await tmdb<{ tvdb_id?: number | null }>(`/tv/${hit.id}/external_ids`) : null;
          if (hit && ids?.tvdb_id && ids.tvdb_id > 0) {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { tvdbEpisodes } = require('@/tvdb') as typeof import('@/tvdb');
            const eps = (await tvdbEpisodes(ids.tvdb_id)) ?? [];
            const ep = findEpisodeByTitle(eps, parts.episode);
            if (ep) {
              episodeNotFilms.set(m.name, {
                tvdbId: ids.tvdb_id,
                name: hit.name || parts.show,
                poster: hit.poster_path ? `https://image.tmdb.org/t/p/w342${hit.poster_path}` : null,
                season: ep.seasonNumber,
                episode: ep.number,
              });
            }
          }
        } catch {
          // stays an unmatched film, fixable by hand
        }
      }
      return null;
    },
    (m) => !movieInfo.get(m.name) && !seriesNotFilms.has(m.name) && !episodeNotFilms.has(m.name),
    10,
    (done) => onProgress({ phase: 'Finding movie artwork…', done, total: movies.length }),
  );
  const unmatchedMovies = new Set<string>();
  for (const m of movies) {
    if (episodeNotFilms.has(m.name)) {
      notImported.push({ kind: 'movie', name: m.name, reason: 'An episode on Letterboxd — marked watched in its show', fixable: false });
      continue;
    }
    const series = seriesNotFilms.get(m.name);
    if (series) {
      // Not a problem to fix: it is in the shows now. Said, so nobody hunts
      // for a film that became a series.
      notImported.push({ kind: 'movie', name: m.name, reason: 'A series on Letterboxd — added to your shows; mark the episodes you have seen', fixable: false });
      continue;
    }
    if (!movieInfo.get(m.name)) {
      unmatchedMovies.add(m.name);
      notImported.push({ kind: 'movie', name: m.name, reason: 'No confident match on TMDB or TheTVDB — artwork or year may be missing', fixable: true, matchIssue: true });
    }
  }
  // ONE NAME, TWO FILMS. `movies` is keyed by name, so Simkl's Cinderella (1950)
  // would land on the library's Cinderella (2015) and vanish. Only when the file
  // itself names the id: a title search is not proof that a row is another film.
  if (merge) {
    for (const m of movies) {
      const info = movieInfo.get(m.name);
      const year = m.year ?? info?.year;
      if (!info?.tmdbId || !year || !foreignMovieTmdb.has(m.name)) continue;
      const cur = db.getFirstSync<{ tmdbId: number | null }>('SELECT tmdbId FROM movies WHERE name = ?', [m.name]);
      if (!cur?.tmdbId || cur.tmdbId === info.tmdbId) continue;
      const renamed = `${m.name} (${year})`;
      movieInfo.set(renamed, info);
      for (const r of movieRatings) if (r.name === m.name) r.name = renamed;
      for (const n of foreignNotes.movies) if (n.movie === m.name) n.movie = renamed;
      m.name = renamed;
    }
  }
  void doneCount;
  void report;

  // ---- custom lists the user made in TV Time (beyond favorites) --------------
  // each list row's `objects` holds {type:series id:…} and {type:movie uuid:…};
  // resolve them to names + posters so the Lists tab shows them like TV Time did
  const showById = new Map(shows.map((s) => [s.tvdbId, s.name]));
  type ListItem = { kind: 'show' | 'movie'; name: string; poster: string | null; tvdbId?: number; tmdbId?: number };
  const listFilmByUuid = listFilmsByUuid(extras.listFilms);
  // TV Time only exports a name for *public* lists; private lists arrive nameless
  // (the name lived server-side and is gone). Don't drop them — their items are
  // intact — just give them an identifiable placeholder from the created date.
  const customLists = listRows
    .filter((r) => r.type === 'list' && r.s_key !== 'favorite-movies' && r.s_key !== 'favorite-series')
    .map((r) => {
      const items: ListItem[] = [];
      // uuids with no name anywhere in the export (movies listed but never
      // tracked/rated — TV Time kept their names server-side). Preserved so
      // the true list size shows and a future uuid→movie map can fill them in.
      const unresolved: string[] = [];
      let total = 0;
      for (const entry of listEntries(r.objects)) {
        if (entry.kind === 'show') {
          total++;
          const id = entry.tvdbId;
          /*
           * A LIST IS MOSTLY THINGS YOU HAVE NOT WATCHED, and this used to keep
           * only the ones you had.
           *
           * The condition was `showById.has(id)` — in the library — so a list of
           * "what to watch next" lost precisely the entries that made it a list,
           * silently, while `total` counted them. Reported as "it imported my
           * list without the shows in it", and it was right.
           *
           * The row carries a TheTVDB id, which is all a name and a poster need.
           * So the item goes in either way and `fillMissingListNames` resolves
           * what the library cannot, exactly as `fillMissingShowNames` already
           * does for shows imported without one.
           */
          if (id) {
            items.push({
              kind: 'show',
              tvdbId: id,
              name: showById.get(id) ?? '',
              poster: showPosters.get(id) ?? null,
            });
          }
        } else {
          total++;
          const uuid = entry.uuid;
          const nm = uuid ? uuidToMovie.get(uuid) : null;
          // Our own backup names a list-only film in the sidecar (see the exporter).
          const lf = !nm && uuid ? listFilmByUuid.get(uuid) : undefined;
          if (nm) items.push({ kind: 'movie', name: nm, poster: movieInfo.get(nm)?.poster ?? null });
          else if (lf) items.push({ kind: 'movie', name: lf.name, poster: lf.poster, ...(lf.tmdbId ? { tmdbId: lf.tmdbId } : {}) });
          else if (uuid) unresolved.push(uuid);
        }
      }
      return {
        name: (r.name || '').trim() || listPlaceholderName(r.created_at || ''),
        items,
        movieCount: items.filter((i) => i.kind === 'movie').length,
        totalCount: total,
        unresolved,
        // HIDDEN SURVIVES THE ROUND TRIP. The exporter writes the flag as
        // `is_public`, and this never read it back — so a list deliberately
        // kept off a profile came back visible, and the next publish put it on
        // the server. Harmless while lists were local; not harmless now.
        //
        // Only an explicit "false" hides: TV Time's own exports carry values
        // this app never wrote, and a missing column must mean visible rather
        // than hiding somebody's whole library on a re-import.
        hidden: String(r.is_public ?? '').trim().toLowerCase() === 'false',
        // carried only as far as the sort/filter below, then dropped
        rawName: (r.name || '').trim(),
        ordering: r.ordering ?? '',
        createdAt: r.created_at ?? '',
      };
    })
    // AN EMPTY LIST IS STILL A LIST, as long as somebody named it. This dropped
    // every list with no resolvable items, so a list made and not yet filled did
    // not survive its own backup — and the profile band has a card for exactly
    // that case, so the app plainly considers them real.
    //
    // A row with neither items NOR a name is a different thing: TV Time exports
    // carry rows that were never lists, and a placeholder name built from a date
    // is not evidence of one.
    .filter((l) => l.totalCount > 0 || l.rawName.length > 0);
  // two private lists made the same month collide on the placeholder name, and
  // lists are keyed by name — disambiguate duplicates with a numeric suffix
  const seenListNames = new Set<string>();
  for (const l of customLists) l.name = uniqueListName(l.name, seenListNames);
  // TV Time's own `ordering` where it exists, otherwise creation date — see
  // `orderImportedLists`. `saveCustomLists` stamps the numbers.
  const orderedLists = orderImportedLists(customLists).map(({ ordering: _o, createdAt: _c, rawName: _n, ...l }) => l);

  // ---- fail loudly instead of "imported 0" ----------------------------------------
  // If we parsed no shows, episodes AND movies, the ZIP had a layout we didn't
  // recognise (nested/renamed files, or a partial/wrong export) — every csv()
  // returned []. Reporting a cheerful "Import completed" with an empty library
  // is the worst outcome for a "bring your TV Time history" app, so surface a
  // real error naming what we actually found. import.tsx shows the message.
  if (shows.length === 0 && watches.length === 0 && movies.length === 0) {
    // The file list stays in the log for support; the reader gets a sentence
    // in their language that names no particular app.
    console.warn(`[import] nothing read. ${foundCsvsMessage(Object.keys(files))}`);
    throw new Error(NOTHING_READ);
  }

  // ---- write everything to SQLite, atomically -------------------------------------
  // merge mode: local rows always win, the export only fills gaps — importing
  // twice adds nothing twice, and nothing the user did in OpenTV is lost
  onProgress({ phase: 'Saving to your library…', done: 0, total: 1 });
  const added = { shows: 0, episodes: 0, moviesWatched: 0, watchlist: 0 };
  const existing = { shows: 0, episodes: 0, moviesWatched: 0, watchlist: 0 };
  const nameOnly = { shows: 0, moviesWatched: 0, watchlist: 0 };
  const unknownRatingShows = new Map<string, number>();
  db.withTransactionSync(() => {
    if (!merge) {
      db.runSync('DELETE FROM shows');
      db.runSync('DELETE FROM watches');
      db.runSync('DELETE FROM movies');
      db.runSync('DELETE FROM episode_ratings');
      db.runSync('DELETE FROM episode_emotions');
      db.runSync('DELETE FROM comments');
    }

    for (const s of shows) {
      // a folded TV Time year-placeholder is a known duplicate of a watched
      // entry — don't create an empty ghost row for it
      if (foldedPlaceholders.has(s.tvdbId)) continue;
      // rows are the truth when they exist; the raw counter is inflated by
      // rewatches/re-marks and would overstate progress forever. Bulk-only
      // shows are the exception: there the counter IS the record.
      //
      // ZERO rows counts as truth too. `explicitKeys` holds no entry at all for
      // a show with no watches, so `?? s.episodesSeen` used to fall back to the
      // very counter the import had just refused to believe: Haikyu!! reported
      // "counter claimed 84, records list none — nothing imported" and was then
      // stored with episodesSeen 84. progressOf takes MAX(rows, episodesSeen),
      // so it rendered as fully watched with no episodes behind it — the exact
      // phantom progress this release exists to end. The merge path recounted
      // afterwards and hid this; a first import never did.
      const explicitCount = explicitKeys.get(s.tvdbId)?.size ?? 0;
      const effectiveSeen = effectiveEpisodesSeen(explicitCount, s.episodesSeen, bulkOnly.has(s.tvdbId));
      const row = [s.tvdbId, s.name, showPosters.get(s.tvdbId) ?? null, effectiveSeen, s.followed ? 1 : 0, s.favorited ? 1 : 0, s.archived ? 1 : 0];
      if (merge) {
        const r = db.runSync(
          'INSERT OR IGNORE INTO shows (tvdbId, name, posterUrl, episodesSeen, followed, favorited, archived) VALUES (?, ?, ?, ?, ?, ?, ?)',
          row,
        );
        if (r.changes === 0) {
          existing.shows++;
          // local follow/favorite/archive state wins; only fill missing artwork
          // and correct the episode counter (older imports stored it inflated)
          const p = showPosters.get(s.tvdbId);
          if (p) db.runSync('UPDATE shows SET posterUrl = COALESCE(posterUrl, ?) WHERE tvdbId = ?', [p, s.tvdbId]);
          db.runSync('UPDATE shows SET episodesSeen = ? WHERE tvdbId = ?', [effectiveSeen, s.tvdbId]);
        } else {
          added.shows++;
          if (!showTmdb.has(s.tvdbId) && !showTvdb.has(s.tvdbId)) nameOnly.shows++;
        }
      } else {
        db.runSync(
          'INSERT OR REPLACE INTO shows (tvdbId, name, posterUrl, episodesSeen, followed, favorited, archived) VALUES (?, ?, ?, ?, ?, ?, ?)',
          row,
        );
        added.shows++;
        // BOTH databases, same as the merge branch above. This line predates
        // TheTVDB matching and was never updated, so a first import counted
        // every TheTVDB-matched show as having "no database match" — the exact
        // shows the summary then said were matched correctly. A fresh import is
        // the most common first experience of the app, and it was the one
        // telling users their library hadn't matched.
        if (!showTmdb.has(s.tvdbId) && !showTvdb.has(s.tvdbId)) nameOnly.shows++;
      }
    }
    // export rows live in TVDB numbering; rows a previous remap pass moved
    // carry the same identity at their TMDB position — resolve through the
    // per-show remap record or every repair would re-insert moved episodes
    const remapInv = new Map<number, Map<string, string>>();
    const remappedPos = (showId: number, key: string): string | null => {
      let inv = remapInv.get(showId);
      if (!inv) {
        inv = new Map();
        try {
          const raw = db.getFirstSync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [`epRemap:${showId}`])?.value;
          if (raw) for (const [to, from] of Object.entries(JSON.parse(raw) as Record<string, string>)) inv.set(from, to);
        } catch {}
        remapInv.set(showId, inv);
      }
      return inv.get(key) ?? null;
    };
    // episodes the user un-checked by hand. Without this the export re-inserts
    // every one of them, so the correction lasts only until the next import —
    // and a REPAIR_REV bump re-imports silently, with nothing to click.
    const unmarked = unmarkedEpisodeKeys();
    const firstSeen = new Set<string>();
    for (const w of watches) {
      if (dead.has(w.showId)) continue; // deleted on purpose — stays deleted
      if (unmarked.has(episodeKey(w.showId, w.season, w.episode))) continue; // un-checked on purpose
      if (merge) {
        const pos = `${w.showId}-${w.season}-${w.episode}`;
        const repeat = w.rewatch > 0 || firstSeen.has(pos);
        firstSeen.add(pos);
        const moved = remappedPos(w.showId, `${w.season}-${w.episode}`);
        const [ms, me] = moved ? moved.split('-').map(Number) : [w.season, w.episode];
        // A REPEAT VIEWING IS ITS OWN ROW, known by its date: "this episode is already
        // here" would drop it, and a merge lost Henrike 2,601 of them. TV Time flags
        // only some, so a second row for an episode in the file counts as one too.
        const seen = db.getFirstSync<{ x: number }>(
          'SELECT 1 AS x FROM watches WHERE showId = ? AND ((season = ? AND episode = ?) OR (season = ? AND episode = ?)) AND (? = 0 OR watchedAt = ?) LIMIT 1',
          [w.showId, w.season, w.episode, ms, me, repeat ? 1 : 0, w.watchedAt],
        );
        if (seen) {
          existing.episodes++;
          continue;
        }
      }
      db.runSync('INSERT INTO watches (showId, season, episode, watchedAt, rewatch, runtime) VALUES (?, ?, ?, ?, ?, ?)', [
        w.showId,
        w.season,
        w.episode,
        w.watchedAt,
        w.rewatch,
        w.runtime,
      ]);
      added.episodes++;
    }
    if (merge) {
      // take back rows a previous version revived from the legacy tracking
      // file. Matched exactly on position AND timestamp, so an episode the
      // user later checked in themselves (different timestamp) is untouched.
      for (const r of staleV1) {
        db.runSync('DELETE FROM watches WHERE showId = ? AND season = ? AND episode = ? AND watchedAt = ?', [
          r.showId,
          r.season,
          r.episode,
          r.watchedAt,
        ]);
      }
      // retract what the ≤1.1.2 bulk fill invented: it topped shows up to the
      // inflated counter, stamping every synthetic row with the show's fill
      // timestamp. Any row carrying that stamp that is neither in the export
      // nor produced by this import's fill rules never happened — remove it.
      // Real check-ins made in-app can't collide: their timestamps are set at
      // the moment of tapping, long after the export's fill dates.
      const finalKeys = new Map<number, Set<string>>();
      for (const w of watches) {
        if (!finalKeys.has(w.showId)) finalKeys.set(w.showId, new Set());
        finalKeys.get(w.showId)!.add(`${w.season}-${w.episode}`);
      }
      // whatever the two passes above removed, the per-show counter must
      // follow. `episodesSeen` is a stored total, and progressOf takes
      // MAX(watched, episodesSeen) — so a counter left at 84 keeps a show
      // reading as fully watched even after every one of its rows is gone.
      const recountAfter = new Set<number>(staleV1.map((r) => r.showId));
      for (const s of shows) {
        // a show whose rebuild produced nothing this run keeps its previous
        // fill — retracting it would erase real history over a network blip
        if (fillFailed.has(s.tvdbId)) continue;
        // the old fill's timestamp expression fell back from the v2 series
        // row's date to the first watch's date — check both stamps
        const stamps = [seriesDate.get(s.tvdbId), firstWatchAt.get(s.tvdbId)].filter((d): d is string => !!d);
        if (stamps.length === 0) continue;
        const keep = new Set(finalKeys.get(s.tvdbId) ?? []);
        // rows a previous remap pass moved onto TMDB numbering are real
        // watches under a different key — never retract them
        try {
          const remapRaw = db.getFirstSync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [`epRemap:${s.tvdbId}`])?.value;
          if (remapRaw) for (const k of Object.keys(JSON.parse(remapRaw) as Record<string, string>)) keep.add(k);
        } catch {}
        for (const fillDate of new Set(stamps)) {
          const suspects = db.getAllSync<{ id: number; season: number; episode: number }>(
            'SELECT id, season, episode FROM watches WHERE showId = ? AND watchedAt = ? AND rewatch = 0',
            [s.tvdbId, fillDate],
          );
          for (const row of suspects) {
            if (!keep.has(`${row.season}-${row.episode}`)) {
              db.runSync('DELETE FROM watches WHERE id = ?', [row.id]);
              recountAfter.add(s.tvdbId);
            }
          }
        }
      }
      for (const showId of recountAfter) recountShow(showId);
    }
    // the TVDB episode ids behind every imported row — the remap pass and
    // future exports both key off these
    for (const [sid, ids] of rowIdsByShow) {
      const key = `tvdbRowIds:${sid}`;
      const prevRaw = db.getFirstSync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value;
      let prev: Record<string, number> = {};
      try {
        if (prevRaw) prev = JSON.parse(prevRaw) as Record<string, number>;
      } catch {}
      db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, JSON.stringify({ ...prev, ...ids })]);
    }
    for (const m of movies) {
      const series = seriesNotFilms.get(m.name);
      if (series) {
        ensureShowTracked(series.tvdbId, series.name, series.poster);
        continue;
      }
      const ep = episodeNotFilms.get(m.name);
      if (ep) {
        ensureShowTracked(ep.tvdbId, ep.name, ep.poster);
        if (m.watchedAt) episodeMarks.push([m.watchedAt.slice(0, 19).replace('T', ' '), ep]);
        continue;
      }
      const bucket = m.watchedAt ? 'moviesWatched' : 'watchlist';
      const info = movieInfo.get(m.name);
      if (merge) {
        const cur = db.getFirstSync<{ watchedAt: string | null; tmdbId: number | null; userAdded: number }>(
          'SELECT watchedAt, tmdbId, userAdded FROM movies WHERE name = ?',
          [m.name],
        );
        if (cur) {
          existing[bucket]++;
          // the export saying "watched" adds information; the reverse would
          // erase a watch the user logged here — never do that
          if (m.watchedAt && !cur.watchedAt) db.runSync('UPDATE movies SET watchedAt = ? WHERE name = ?', [m.watchedAt, m.name]);
          /*
           * AN OLDER IMPORT'S WRONG FILM, CORRECTED (2.4.6). Before 2.4.5 the
           * most-voted film of a title won: "The Sniper" (2009) became the Hong
           * Kong one, "Banana" (2009) the 2010 one. COALESCE below keeps any id
           * already there, so importing the same file again changed nothing.
           * A confident new answer now replaces it — never a film picked in the
           * app or by Fix match — and the row keeps its name, so its watches,
           * stars and notes stay exactly where they are.
           */
          if (
            info?.sure &&
            info.tmdbId &&
            (cur.tmdbId ?? 0) > 0 &&
            cur.tmdbId !== info.tmdbId &&
            !cur.userAdded &&
            !getMeta(`movieFixed:${m.name}`)
          ) {
            // the file's year too: a merged twin's row held the other film's (2.4.8)
            relinkMovie(m.name, info.tmdbId, info.poster, m.year ?? null);
          } else if (info) {
            db.runSync('UPDATE movies SET poster = COALESCE(poster, ?), year = COALESCE(year, ?), tmdbId = COALESCE(tmdbId, ?) WHERE name = ?', [
              info.poster,
              info.year,
              info.tmdbId,
              m.name,
            ]);
          }
          continue;
        }
      }
      db.runSync(
        // this INSERT OR REPLACE only fires when there is no existing row to
        // merge into (fresh-library import, or a name collision the merge
        // branch above didn't already handle by UPDATE+continue) — but SQLite
        // evaluates the subquery before the REPLACE's delete+insert, so a
        // collision that WAS user-added in-app keeps that flag instead of
        // resetting to the column default
        'INSERT OR REPLACE INTO movies (name, originalName, poster, year, tmdbId, tvdbId, stars, watchedAt, runtime, addedAt, rewatchCount, userAdded) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, COALESCE((SELECT userAdded FROM movies WHERE name = ?), 0))',
        [
          m.name,
          m.name,
          info?.poster ?? null,
          // the export's own year beats anything we inferred from a title
          m.year ?? info?.year ?? null,
          info?.tmdbId ?? null,
          m.tvdbId,
          m.watchedAt,
          m.runtime,
          m.addedAt,
          m.rewatches || null,
          m.name,
        ],
      );
      added[bucket]++;
      if (unmatchedMovies.has(m.name)) nameOnly[bucket]++;
    }
    // rewatch counts for movies that already existed — higher value wins
    for (const m of movies) {
      // EVERY DATED REWATCH TV Time kept, into the log the Wrapped and the film
      // page read (3 Dec 2026). Idempotent: a re-import adds no second copy.
      for (const at of m.rewatchDates ?? []) {
        logMovieRewatch(m.name, at);
      }
      if (m.rewatchDates?.length) {
        db.runSync('UPDATE movies SET lastRewatchAt = ? WHERE name = ? AND COALESCE(lastRewatchAt, \'\') < ?', [m.rewatchDates.at(-1)!, m.name, m.rewatchDates.at(-1)!]);
      }
      if (m.rewatches > 0) {
        db.runSync('UPDATE movies SET rewatchCount = ? WHERE name = ? AND COALESCE(rewatchCount, 0) < ?', [
          m.rewatches,
          m.name,
          m.rewatches,
        ]);
      }
    }
    for (const r of movieRatings) {
      // merge: a rating set in OpenTV outranks the old TV Time one
      db.runSync(merge ? 'UPDATE movies SET stars = ? WHERE name = ? AND stars IS NULL' : 'UPDATE movies SET stars = ? WHERE name = ?', [
        r.ten,
        r.name,
      ]);
    }
    for (const e of movieEmotions) {
      if (merge && db.getFirstSync<{ x: number }>('SELECT 1 AS x FROM emotions WHERE movie = ? AND value = ? LIMIT 1', [e.name, e.value])) continue;
      db.runSync('INSERT INTO emotions (movie, value) VALUES (?, ?)', [e.name, e.value]);
    }
    for (const r of epRatings) {
      const id = byName.get(nameKey(r.name));
      if (id == null) {
        unknownRatingShows.set(r.name, (unknownRatingShows.get(r.name) ?? 0) + 1);
        continue;
      }
      db.runSync(`INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO episode_ratings (showId, season, episode, stars) VALUES (?, ?, ?, ?)`, [
        id,
        r.season,
        r.episode,
        r.ten,
      ]);
    }
    for (const w of epWatchedOn) {
      const id = byName.get(nameKey(w.name));
      if (id == null) continue;
      db.runSync(
        `INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO episode_watched_on (showId, season, episode, source) VALUES (?, ?, ?, ?)`,
        [id, w.season, w.episode, w.src === 3 ? 'Computer' : 'Other'],
      );
    }
    for (const v of charVotes) {
      const id = byName.get(nameKey(v.name));
      if (id == null) continue;
      db.runSync(
        `INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO character_votes (showId, season, episode, name, charId) VALUES (?, ?, ?, NULL, ?)`,
        [id, v.season, v.episode, v.charId],
      );
    }
    for (const e of epEmotions) {
      const id = byName.get(nameKey(e.name));
      if (id == null) {
        unknownRatingShows.set(e.name, (unknownRatingShows.get(e.name) ?? 0) + 1);
        continue;
      }
      db.runSync('INSERT OR IGNORE INTO episode_emotions (showId, season, episode, emotion) VALUES (?, ?, ?, ?)', [
        id,
        e.season,
        e.episode,
        e.emotion,
      ]);
    }
    for (const c of commentRows) {
      if (
        merge &&
        db.getFirstSync<{ x: number }>('SELECT 1 AS x FROM comments WHERE entity = ? AND text = ? AND date = ? LIMIT 1', [c.entity, c.text, c.date])
      ) {
        fillCommentThreadIds(c);
        continue;
      }
      db.runSync(
        'INSERT INTO comments (type, entity, text, date, likes, replies, image, imageUrl, ratio, tvtimeUuid, tvtimeId, tvtimeParentId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [c.type, c.entity, c.text, c.date, c.likes, c.replies, c.imageUrl ? (commentImages.get(c.imageUrl) ?? null) : null, c.imageUrl, c.ratio, c.tvtimeUuid, c.tvtimeId, c.tvtimeParentId],
      );
    }
    // This export's ids are on every row now — see `ensureCommentThreadIds`.
    setMeta('commentThreadIds', '1');
    // followers (with names + avatars) and names for the people you follow,
    // both mined from the notifications file; image = local copy, imageUrl = original
    const person = (id: string, name: string | null, imageUrl: string | null) => ({
      id,
      name,
      image: imageUrl ? (socialImages.get(imageUrl) ?? null) : null,
      imageUrl,
    });
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeFollowers', ?)", [
      JSON.stringify(followers.map((f) => person(f.id, f.name, f.imageUrl))),
    ]);
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeFollowingNames', ?)", [
      JSON.stringify(friendIds.map((id) => person(id, idName.get(id)?.name ?? null, idName.get(id)?.imageUrl ?? null))),
    ]);
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeNotifications', ?)", [
      JSON.stringify(notificationFeed),
    ]);
    // favorites arrive in the list's own order — rank keeps it on display
    favShowIds.forEach((id, i) => db.runSync('UPDATE shows SET favorited = 1, favoriteRank = ? WHERE tvdbId = ?', [i, id]));
    favMovieNames.forEach((name, i) => db.runSync('UPDATE movies SET favorited = 1, favoriteRank = ? WHERE name = ?', [i, name]));
    // merge keeps profile edits made in OpenTV; a first import takes the export's values
    const putProfile = (key: string, value: string) =>
      db.runSync(`INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO meta (key, value) VALUES (?, ?)`, [key, value]);
    if (avatarFile) putProfile('avatarFile', avatarFile);
    if (coverFile) putProfile('coverFile', coverFile);
    // original CDN links, so an export round-trips them
    if (avatarUrl) putProfile('avatarUrl', avatarUrl);
    if (coverUrl) putProfile('coverUrl', coverUrl);
    if (countryCode) putProfile('countryCode', countryCode);
    if (bio) putProfile('bio', bio);
    if (gender) putProfile('gender', gender);
    if (birthYear) putProfile('birthYear', birthYear);
    if (username) putProfile('username', username);
    // preserved for the future social backend: your old TV Time identity and
    // follow list reconnect automatically when those people join
    if (tvtimeUserId) db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeUserId', ?)", [tvtimeUserId]);
    /*
     * NEVER OVERWRITTEN WITH NOTHING. A partial export — Amanda's is four
     * files and has no auth row at all — must not erase what a full one
     * already taught us, so a blank result leaves the previous answer alone.
     * Stays on the phone like the rest of the import; it reaches the network
     * only if the user themselves taps a sign-in button.
     */
    if (signIn.provider) db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeProvider', ?)", [signIn.provider]);
    if (signIn.email) db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeEmail', ?)", [signIn.email]);
    if (friendIds.length) {
      db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('tvtimeFriends', ?)", [JSON.stringify(friendIds)]);
    }
    // what TV Time awarded: only ever added to, a re-import cannot lose one
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/badges') as typeof import('@/badges')).saveBadgeRows(badgeRows);
    // imported data replaces any bundled versions — mark them current
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('votesVersion', 'imported')");
    // your TV Time custom lists (shows + movies), shown on the Lists tab.
    // merge-safe: keep the user's created/renamed/deleted-list edits instead of
    // blindly overwriting, so a silent repair re-import never undoes them
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('customLists', ?)", [
      JSON.stringify(mergeImportedCustomLists(orderedLists, merge)),
    ]);
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('moviesVersion', 'imported')");
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('libraryOwner', 'imported')");
    if (source) db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('importSource', ?)", [source]);
    // freshly imported shows need metadata — let the offline pre-cache resume
    db.runSync("DELETE FROM meta WHERE key = 'metaCacheComplete'");
  });
  // Marked after the transaction above: `markWatched` opens one of its own,
  // and SQLite does not nest them.
  for (const [day, ep] of episodeMarks) markWatched(ep.tvdbId, ep.season, ep.episode, day);

  for (const [name, n] of unknownRatingShows) {
    notImported.push({ kind: 'ratings', name, reason: `${n} episode vote${n === 1 ? '' : 's'} for a show that isn't in the export's library` });
  }

  // sidecar leftovers that live outside the CSV data: the tvdb→tmdb link
  // hints (used by lazy metadata fetches) and in-app added dates
  for (const ex of extras.movies ?? []) {
    if (ex.watchedOn) {
      db.runSync('UPDATE movies SET watchedOn = COALESCE(watchedOn, ?) WHERE name = ?', [ex.watchedOn, ex.name]);
    }
    const exTen = sidecarTen(ex.stars);
    if (exTen != null) {
      // exact OpenTV stars beat the lossy TV Time-format CSV approximation
      db.runSync(merge ? 'UPDATE movies SET stars = COALESCE(stars, ?) WHERE name = ?' : 'UPDATE movies SET stars = ? WHERE name = ?', [exTen, ex.name]);
    }
    if (ex.rewatchCount != null && ex.rewatchCount > 0) {
      db.runSync('UPDATE movies SET rewatchCount = ? WHERE name = ? AND COALESCE(rewatchCount, 0) < ?', [
        ex.rewatchCount,
        ex.name,
        ex.rewatchCount,
      ]);
    }
    for (const at of ex.rewatchDates ?? []) logMovieRewatch(ex.name, at);
  }
  for (const ex of extras.epWatchedOn ?? []) {
    db.runSync(
      `INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO episode_watched_on (showId, season, episode, source) VALUES (?, ?, ?, ?)`,
      [ex.showId, ex.season, ex.episode, ex.source],
    );
  }
  for (const ex of extras.epStars ?? []) {
    // exact OpenTV stars beat the lossy TV Time-format CSV approximation —
    // upsert so a rating whose CSV row was remapped elsewhere still lands
    const ten = sidecarEpTen(ex.stars);
    if (ten == null) continue;
    db.runSync('INSERT OR REPLACE INTO episode_ratings (showId, season, episode, stars) VALUES (?, ?, ?, ?)', [
      ex.showId,
      ex.season,
      ex.episode,
      ten,
    ]);
  }
  // THE PUZZLE STREAK (2.2.2) comes back with the backup. A day this phone
  // already has wins, so restoring an old backup never rewrites a game.
  for (const key of ['history', 'archive'] as const) {
    const fromBackup = parseHistory(extras.puzzle?.[key]);
    if (!fromBackup.length) continue;
    const metaKey = `puzzle.${key}`;
    let here: unknown = null;
    try {
      here = JSON.parse(getMeta(metaKey) ?? 'null');
    } catch {
      here = null;
    }
    const before = parseHistory(here);
    const after = withBackupDays(before, fromBackup);
    if (after !== before) setMeta(metaKey, JSON.stringify(after));
  }
  // Private notes come back only from our own sidecar. A merge never
  // overwrites a note already on this phone — it may be newer than the backup.
  {
    const notes = notesFromSidecar(extras.notes, new Date().toISOString());
    const verb = merge ? 'IGNORE' : 'REPLACE';
    for (const n of notes.shows) {
      db.runSync(`INSERT OR ${verb} INTO show_notes (showId, season, episode, text, updatedAt) VALUES (?, ?, ?, ?, ?)`, [
        n.showId,
        n.season,
        n.episode,
        n.text,
        n.updatedAt,
      ]);
    }
    for (const n of notes.movies) {
      db.runSync(`INSERT OR ${verb} INTO movie_notes (movie, text, updatedAt) VALUES (?, ?, ?)`, [n.movie, n.text, n.updatedAt]);
    }
  }
  // Simkl's memos, as private notes. Never over a note already on this phone.
  {
    const at = new Date().toISOString();
    for (const n of foreignNotes.shows) {
      db.runSync('INSERT OR IGNORE INTO show_notes (showId, season, episode, text, updatedAt) VALUES (?, ?, ?, ?, ?)', [n.showId, n.season, n.episode, n.text, at]);
    }
    for (const n of foreignNotes.movies) {
      db.runSync('INSERT OR IGNORE INTO movie_notes (movie, text, updatedAt) VALUES (?, ?, ?)', [n.movie, n.text, at]);
    }
  }
  // Bingers' favourite characters, by name. Never over a vote already on this
  // phone in a merge; `charId` stays empty, so the name backfill leaves them be.
  for (const c of foreignExtra.episodeCharacters ?? []) {
    const id = byName.get(nameKey(c.name));
    if (id == null) continue;
    db.runSync(`INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO character_votes (showId, season, episode, name, charId) VALUES (?, ?, ?, ?, NULL)`, [id, c.season, c.episode, c.character]);
  }
  for (const c of foreignExtra.movieCharacters ?? []) {
    db.runSync(`INSERT OR ${merge ? 'IGNORE' : 'REPLACE'} INTO movie_character_votes (movie, name, charId) VALUES (?, ?, NULL)`, [c.movie, c.character]);
  }
  for (const ex of extras.epCharVotes ?? []) {
    // exact OpenTV votes (with character names) beat the id-only CSV rows
    db.runSync('INSERT OR REPLACE INTO character_votes (showId, season, episode, name, charId) VALUES (?, ?, ?, ?, ?)', [
      ex.showId,
      ex.season,
      ex.episode,
      ex.name,
      ex.charId,
    ]);
  }
  for (const ex of extras.shows ?? []) {
    if (ex.tmdbId) {
      db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [`showTmdbHint:${ex.tvdbId}`, String(ex.tmdbId)]);
    }
    if (ex.addedAt) db.runSync('UPDATE shows SET addedAt = COALESCE(addedAt, ?) WHERE tvdbId = ?', [ex.addedAt, ex.tvdbId]);
    // restore the manual "finished" mark (never unset — a backup only adds it back)
    if (ex.finished) db.runSync('UPDATE shows SET finished = 1 WHERE tvdbId = ?', [ex.tvdbId]);
    // restore the user's custom poster / backdrop (Customize) so a backup keeps them
    if (ex.posterOverride) {
      db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [`posterOverride:${ex.tvdbId}`, ex.posterOverride]);
      db.runSync('UPDATE shows SET posterUrl = ? WHERE tvdbId = ?', [ex.posterOverride, ex.tvdbId]);
    }
    if (ex.backdropOverride) {
      db.runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [`backdropOverride:${ex.tvdbId}`, ex.backdropOverride]);
    }
  }

  // fold TV Time's deprecated duplicate show entries into one (empty ghosts +
  // split watches) so a fresh import never shows "0 watched" copies — same pass
  // the startup repair runs, and idempotent when there's nothing to merge
  try {
    dedupeDuplicateShows();
    // and the two spellings of one film (watched "Dune (2021)" + watchlist "Dune")
    await linkBareFilms();
    dedupeDuplicateMovies();
  } catch {
    // dedupe is best-effort — never fail an otherwise-good import over it
  }

  // a fresh import with the current importer IS the repair — stamp the
  // revision so startup self-repairs skip this install until the next bump.
  // NOT when a bulk rebuild failed: stamping would turn a network blip into
  // a permanently un-run repair, so leave it pending and retry on launch.
  if (fillFailed.size === 0) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { REPAIR_REV } = require('@/migrations') as typeof import('@/migrations');
    db.runSync("INSERT OR REPLACE INTO meta (key, value) VALUES ('repairRev', ?)", [REPAIR_REV]);
  }

  // THE IMPORT JUST RESTORED THE PROFILE PICTURES, so say so.
  //
  // An import writes `avatarFile`, `coverFile` and `coverUrl` — and the only
  // thing that publishes them runs at app launch, which on a fresh install is
  // MINUTES BEFORE this. So a restored banner sat on the phone: the owner saw
  // it on their own Profile tab, nobody else did, and nothing would re-check
  // until the next cold start. The same class of gap `listsChanged()` closed.
  //
  // Fire and forget, and fingerprinted at the other end: when the import found
  // no pictures, or the same ones already sent, this costs two `getMeta` calls.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { appearanceChanged } = require('@/community-appearance') as typeof import('@/community-appearance');
    appearanceChanged();
    // THE LIBRARY ITSELF, for the same reason. Totals and shelves were only
    // sent at launch or on return from the background, so somebody who
    // imported and then closed the app showed "no library yet" to everyone
    // until they opened it again — some never did (@burhan, @mary, Oct 2026).
    // Fingerprinted at the other end: a no-op when nothing changed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { syncArchiveIfNeeded } = require('@/community-seed') as typeof import('@/community-seed');
    void syncArchiveIfNeeded();
  } catch {
    // An import must never fail because the community layer is unhappy.
  }

  const moviesWatchedTotal = movies.filter((m) => m.watchedAt).length;
  // titles the export listed as watched but that never reached the library —
  // two different films sharing one name collapse, because `movies.name` is
  // the primary key. Reported so the loss is visible rather than guessed at.
  const movieRowsInExport = movieRaw.watchRows;
  const movieTitlesInExport = movieRaw.watchTitles.size;
  const watchlistTotal = movies.filter((m) => !m.watchedAt).length;
  const libCount = (sql: string) => db.getFirstSync<{ n: number }>(sql)?.n ?? 0;
  return {
    library: {
      shows: libCount('SELECT COUNT(*) AS n FROM shows'),
      episodes: libCount('SELECT COUNT(*) AS n FROM watches'),
      movies: libCount('SELECT COUNT(*) AS n FROM movies WHERE watchedAt IS NOT NULL'),
      watchlist: libCount('SELECT COUNT(*) AS n FROM movies WHERE watchedAt IS NULL'),
    },
    shows: shows.length,
    episodes: watches.length,
    movies: moviesWatchedTotal,
    watchlist: watchlistTotal,
    username,
    merged: merge,
    foldedShows: foldedPlaceholders.size,
    movieAudit: {
      rowsInExport: movieRowsInExport,
      titlesInExport: movieTitlesInExport,
      imported: moviesWatchedTotal,
      nameless: movieRaw.namelessWatchRows,
    },
    stats: {
      shows: { total: shows.length, added: added.shows, existing: existing.shows, nameOnly: nameOnly.shows },
      episodes: { total: watches.length, added: added.episodes, existing: existing.episodes, nameOnly: 0 },
      moviesWatched: { total: moviesWatchedTotal, added: added.moviesWatched, existing: existing.moviesWatched, nameOnly: nameOnly.moviesWatched },
      watchlist: { total: watchlistTotal, added: added.watchlist, existing: existing.watchlist, nameOnly: nameOnly.watchlist },
    },
    notImported: notImportedRaw,
  };
}

/**
 * GIVE A FILM WITH NO TMDB ID ONE, BY ITS TITLE IN ANOTHER LANGUAGE.
 *
 * TV Time wrote the title in the user's language, Simkl the English one, and
 * TMDB's search finds neither "२ स्टेट्स" nor "Dune: Part One" as a title. So
 * Henrike had "क्‍वीन" and "Queen" side by side with nothing joining them. The
 * candidates are what search offered plus the library's films of that year, and
 * a film only counts if `name` is among its titles in any language. The id then
 * lets `dedupeDuplicateMovies` fold the two.
 *
 * Returns false if a request failed, so a caller can try again later.
 */
export async function linkBareFilms(): Promise<boolean> {
  const rows = db.getAllSync<{ name: string; year: string | null; tmdbId: number | null }>('SELECT name, year, tmdbId FROM movies');
  const bare = rows.filter((r) => !r.tmdbId && r.year);
  if (!bare.length) return true;
  const known = rows.filter((r) => r.tmdbId);
  let ok = true;
  type Detail = { poster_path?: string; title?: string; original_title?: string; alternative_titles?: { titles?: { title?: string }[] }; translations?: { translations?: { data?: { title?: string } }[] } };
  const details = new Map<number, Promise<Detail | null>>();
  const detail = (id: number) => {
    let d = details.get(id);
    if (!d) {
      d = tmdb<Detail>(`/movie/${id}?append_to_response=alternative_titles,translations`).catch(() => {
        ok = false;
        return null;
      });
      details.set(id, d);
    }
    return d;
  };
  await pool(bare, async (b) => {
    const near = (y: string | null | undefined) => Math.abs(Number((y ?? '').slice(0, 4)) - Number(b.year)) <= 1;
    let found: { results?: { id: number; release_date?: string }[] } = {};
    try {
      found = await tmdb<typeof found>(`/search/movie?query=${encodeURIComponent(b.name)}`);
    } catch {
      ok = false;
    }
    const ids = new Set<number>((found.results ?? []).filter((x) => near(x.release_date)).map((x) => x.id));
    for (const k of known) if (near(k.year)) ids.add(k.tmdbId!);
    for (const id of ids) {
      const d = await detail(id);
      if (!d) continue;
      const titles = [
        d.title,
        d.original_title,
        ...(d.alternative_titles?.titles ?? []).map((x) => x.title),
        ...(d.translations?.translations ?? []).map((x) => x.data?.title),
      ];
      if (!isTitleOfFilm(b.name, titles)) continue;
      db.runSync('UPDATE movies SET tmdbId = ?, poster = COALESCE(poster, ?) WHERE name = ?', [
        id,
        d.poster_path ? `https://image.tmdb.org/t/p/w342${d.poster_path}` : null,
        b.name,
      ]);
      return;
    }
  }, 8);
  return ok;
}
