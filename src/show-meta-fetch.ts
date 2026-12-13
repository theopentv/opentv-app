/**
 * Runtime TMDB metadata for shows outside the bundled set — anything added
 * from Explore/search or brought in by another user's import. Fetched once,
 * cached in the db (meta key `showMeta:{tvdbId}`), then indistinguishable
 * from bundled shows everywhere: episodes tab, continue tracking, stats.
 */
import { metaFillRunning, setMetaFill } from '@/meta-fill';
import db, { getAllShowIds, getMeta, getMoviesMissingPoster, getWatchedMovieIdsMissingRuntime, getWatchedTvdbMovieIdsMissingRuntime, setMovieRuntime, setMovieRuntimeByTvdb, markMovieGuessed, getPlannedMoviesMissingRelease, getShowsMissingName, getShowsMissingPoster, fillShowPosterIfMissing, markShowNameTried, setMeta, setShowName, setMoviePoster, setMovieRelease, setShowBackdrop, setShowPoster } from '@/db';
import { registerShowMeta, showMeta, type CastMeta, type CharacterMeta, type EpisodeMeta, type SeasonMeta, type ShowMeta } from '@/metadata';
import * as Localization from 'expo-localization';
import { plotTmdbCode, plotTvdbCodes } from '@/i18n';

import {
  WATCH_REGION_KEY,
  artworkUrl,
  deviceWatchRegion,
  episodePlotsById,
  firstPlot,
  matchStillsByTitle,
  mergeEnrichment,
  pickMovieMatch,
  validWatchRegion,
  watchOptions,
  namelessListShow,
  airedSinceFetch,
  tmdbTranslationFor,
  type WatchKind,
} from '@/pure';

/**
 * Which country's availability to ask TMDB about.
 *
 * THE SETTING FIRST, THEN THE PHONE. A saved region is somebody telling us we
 * guessed wrong; the phone's own locale is the guess, and it is right far more
 * often than `US` was — which is what every user in every country was told
 * until now, and why Discord reported the streaming list as "not up to date".
 * It was current. It was simply about America.
 */
export function watchRegion(): string {
  return validWatchRegion(getMeta(WATCH_REGION_KEY)) ?? deviceWatchRegion(Localization.getLocales());
}
import { pool, tmdb } from '@/tmdb';

/**
 * Background pass: fill posters for movies TMDB couldn't match, from TheTVDB (v4
 * covers movies too). Runs on launch so grids/lists fill without opening each
 * movie. Skips TheTVDB's "missing" placeholder art. Cheap — most libraries have
 * only a handful of unmatched movies, and it's a no-op once they're filled.
 */
export async function fillMissingMoviePosters(): Promise<void> {
  const missing = getMoviesMissingPoster();
  if (!missing.length) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { findMovieDetailed, tvdbMovieExtended } = require('@/tvdb') as typeof import('@/tvdb');
    for (const m of missing) {
      // already searched and found nothing — don't re-query every launch (a
      // manual Fix-match clears this marker so it can be retried)
      if (getMeta(`tvdbMovieMiss:${m.name}`)) continue;
      // the community-extension export states the film's TheTVDB id outright.
      // When we have it there is nothing to guess: fetch it directly and skip
      // the name search entirely.
      if (m.tvdbId) {
        const exact = await tvdbMovieExtended(m.tvdbId);
        const art = exact ? artworkUrl(exact.image) : null;
        if (art && !art.includes('/images/missing/')) {
          setMoviePoster(m.name, art, exact?.runtime != null ? exact.runtime * 60 : null);
          continue;
        }
      }
      // the year the user watched it: a film cannot predate its own release,
      // which is what lets a generic title be resolved at all
      const watchedYear = movieWatchedYear(m.name);
      const found = await findMovieDetailed(m.name, watchedYear);
      let img = found?.hit.image ?? null;
      let guessed = found?.guessed ?? false;
      let runtime = found?.hit.runtime ?? null;
      if (!img) {
        // TheTVDB's movie search misses titles TMDB finds instantly
        // ("Spider-Man: Far From Home" returns nothing there) — so try both
        // before giving up on a film
        const alt = await tmdbFindMovie(m.name, watchedYear);
        if (alt) {
          img = alt.poster;
          guessed = alt.guessed;
          runtime = alt.runtime;
        }
      }
      if (!img) {
        setMeta(`tvdbMovieMiss:${m.name}`, '1');
        continue; // neither database knows it
      }
      setMoviePoster(m.name, img, runtime != null ? runtime * 60 : null);
      if (guessed) markMovieGuessed(m.name);
    }
  } catch {
    // offline or unreachable — retry next launch
  }
}

/** The year a movie was watched, for disambiguating same-named films. */
function movieWatchedYear(name: string): number | null {
  try {
    const row = db.getFirstSync<{ watchedAt: string | null }>(
      'SELECT watchedAt FROM movies WHERE name = ? OR originalName = ?',
      [name, name],
    );
    const y = Number((row?.watchedAt ?? '').slice(0, 4));
    return Number.isFinite(y) && y > 1900 ? y : null;
  } catch {
    return null;
  }
}

/** TMDB's movie search, applying the same year-aware tie-break. */
async function tmdbFindMovie(
  name: string,
  watchedYear: number | null,
): Promise<{ poster: string | null; runtime: number | null; guessed: boolean } | null> {
  try {
    const d = await tmdb<{ results: { id: number; title?: string; release_date?: string; poster_path?: string | null }[] }>(
      `/search/movie?query=${encodeURIComponent(name)}&include_adult=false`,
    );
    const picked = pickMovieMatch(
      (d.results ?? []).map((r) => ({ name: r.title ?? null, year: (r.release_date ?? '').slice(0, 4), raw: r })),
      name,
      watchedYear,
    );
    if (!picked) return null;
    const poster = img(picked.hit.raw.poster_path, 'w500');
    if (!poster) return null;
    return { poster, runtime: null, guessed: picked.guessed };
  } catch {
    return null;
  }
}

/**
 * A film's poster from its TMDB id. No search, no year, no guess.
 *
 * `tmdbFindMovie` above has to pick between results and can pick wrong; an id
 * cannot. The catalogue that restores list films carries one for most of them,
 * which is what keeps a restored entry from drawing the wrong poster first.
 */
async function tmdbMoviePosterById(id: number): Promise<string | null> {
  try {
    const d = await tmdb<{ poster_path?: string | null }>(`/movie/${id}`);
    return img(d.poster_path, 'w500');
  } catch {
    return null;
  }
}

/**
 * Runtimes for watched films the export left blank and the bundled metadata
 * does not know. Without this Wrapped and Stats count every such film as 100
 * minutes (Hidden Figures and The Station Agent both read "1h 40m").
 */
export async function fillMovieRuntimes(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { movieMeta } = require('@/movie-metadata') as typeof import('@/movie-metadata');
  const ids = getWatchedMovieIdsMissingRuntime().filter((id) => !movieMeta(id)?.runtime);
  const tvdbIds = getWatchedTvdbMovieIdsMissingRuntime();
  if (!ids.length && !tvdbIds.length) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { tvdbMovieRelease } = require('@/tvdb') as typeof import('@/tvdb');
    await pool(
      tvdbIds,
      async (id) => {
        const r = await tvdbMovieRelease(id);
        if (r) setMovieRuntimeByTvdb(id, r.runtime && r.runtime > 0 ? r.runtime * 60 : 0);
        return null;
      },
      3,
    );
    await pool(
      ids,
      async (id) => {
        const d = await tmdb<{ runtime?: number | null }>(`/movie/${id}`);
        setMovieRuntime(id, d.runtime && d.runtime > 0 ? d.runtime * 60 : 0);
        return null;
      },
      3,
    );
  } catch {
    // offline or TMDB unreachable — retry next launch
  }
}

/**
 * Fill release dates for planned movies, so the Movies tab can tell "out now"
 * from "not out yet" — TV Time's Upcoming section.
 *
 * Only unwatched movies with no date are queried (a watched film is out by
 * definition), so this stays cheap even on a library of thousands. A movie we
 * look up and find no published date for is stamped '' rather than left null,
 * so it isn't re-queried on every launch.
 */
export async function fillMovieReleaseDates(): Promise<void> {
  const planned = getPlannedMoviesMissingRelease();
  if (!planned.length) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { tvdbFindMovie, tvdbMovieRelease } = require('@/tvdb') as typeof import('@/tvdb');
    // POOLED, not a `for` loop. Every unwatched film with no date costs up to
    // two round trips — a search and a release lookup — and this ran them one
    // after another. On a watch list of a few hundred that is a queue long
    // enough that the one film somebody is actually waiting for ("is Beyond the
    // Spider-Verse in here yet?") may not be reached for several launches,
    // which reads as Upcoming being broken rather than busy.
    //
    // Three at a time, the same width the metadata passes above use, so a big
    // library does not become a burst against TheTVDB.
    await pool(
      planned,
      async (m) => {
        let id = m.tvdbId;
        if (!id) {
          const hit = await tvdbFindMovie(m.name, m.year);
          id = hit?.tvdbId ?? null;
        }
        if (!id) {
          setMovieRelease(m.name, '', null); // no unambiguous match — stop asking
          return null;
        }
        const rel = await tvdbMovieRelease(id);
        setMovieRelease(m.name, rel?.date ?? '', id);
        return null;
      },
      3,
    );
  } catch {
    // offline or TheTVDB unreachable — retry next launch
  }
}

/**
 * Offline pre-cache: fetch + save full metadata (episode names, air dates,
 * seasons) for every tracked show that isn't already local, so the whole
 * library is browsable without a connection. Bundled/already-cached shows are
 * skipped, so it's a no-op once everything is stored. Throttled and meant to run
 * deferred after launch. (You still need internet to search/add NEW titles.)
 */
// Raised from 25 in 1.2.0. Since the bundled metadata stopped carrying episode
// structure, a show without a cached record has no season or episode totals at
// all — so progress bars and season counts read wrong until this pass reaches
// it. At 25 a fresh 116-show library took five launches to become correct.

/**
 * Shows with no usable TheTVDB structure yet.
 *
 * "No structure" is not cosmetic: `metadata.json` stopped shipping seasons and
 * episode totals in 1.2.0, so a show without a cached record has no totals at
 * all — `airedTotalOf` returns null and the progress bar falls back to a guess,
 * drawing a part-watched bar over a finished show.
 */
function showsNeedingStructure(): number[] {
  return getAllShowIds().filter(needsFetch);
}

function needsFetch(id: number): boolean {
  const m = showMeta(id);
  if (!m || Object.keys(m.episodes ?? {}).length === 0) return true;
  // structure that did not come from TheTVDB is a degraded state, not a
  // cached result — a show left on TMDB numbering by a failed refresh HAS
  // episodes, so a bare episode-count check would skip it forever and it
  // would only heal if the user happened to open it.
  //
  // And a plot in a language nobody asks for any more (Settings → Plot
  // language, or the app's language). Without it the pass never looked: the
  // library kept the old plots until each show happened to be opened.
  return m.structureSource !== 'tvdb' || wrongPlotLang(m);
}

/** Cached in another language than the one plots are now wanted in. ABSENT
 *  reads as `eng` — see `showMetaIsStale`. */
function wrongPlotLang(m: ShowMeta): boolean {
  const wanted = plotTvdbCodes()[0];
  if ((m.plotLang ?? 'eng') !== wanted) return true;
  // Cached before 2.4.0 in a non-English language: whether TheTVDB actually
  // had the plot was never recorded, so one refetch lets TMDB's translation
  // stand in where TheTVDB had none. English readers pay nothing.
  return wanted !== 'eng' && m.plotLocal === undefined;
}

/**
 * Fetch structure for every show that lacks it, with NO per-launch cap.
 *
 * Runs straight after an import, where the whole library is missing structure
 * at once. The import does not wait for it: the library is already saved, so
 * it opens at once and `MetaFillBar` shows this finishing behind it.
 *
 * Best-effort: whatever does not resolve here is picked up by
 * cacheAllShowMetadata on later launches, so an offline import still lands.
 */
export async function cacheMissingShowMetadata(
  onProgress?: (done: number, total: number) => void,
): Promise<{ total: number; ok: number }> {
  const need = showsNeedingStructure();
  if (need.length === 0) {
    setMeta('metaCacheComplete', '1');
    return { total: 0, ok: 0 };
  }
  await fillShows(need, onProgress);
  const ok = need.filter((id) => !needsFetch(id)).length;
  setMeta('metaCacheComplete', ok === need.length ? '1' : '');
  return { total: need.length, ok };
}

/** One pass at a time, reported to `meta-fill` for the bar above the tabs. */
async function fillShows(ids: number[], onProgress?: (done: number, total: number) => void): Promise<void> {
  if (metaFillRunning()) return;
  setMetaFill({ done: 0, total: ids.length });
  try {
    await pool(ids, (id) => fetchShowMeta(id).catch(() => null), 3, (done, total) => {
      setMetaFill({ done, total });
      onProgress?.(done, total);
    });
  } finally {
    setMetaFill(null);
  }
}

export async function cacheAllShowMetadata(onProgress?: (done: number, total: number) => void): Promise<void> {
  // fully cached last time — skip even the scan (reading every show's meta is
  // JS-thread work). Cleared when a show is added or an import runs.
  if (getMeta('metaCacheComplete') === '1') return;
  const need = showsNeedingStructure();
  if (!need.length) {
    setMeta('metaCacheComplete', '1');
    return;
  }
  // THE WHOLE LIBRARY, NOT A BATCH (30 Oct). The import no longer waits for this,
  // so an interrupted fill resumes here, and 200 a launch left a 1,300-show
  // library wrong for seven launches. `pool` is what limits the connection.
  await fillShows(need, onProgress);
  // Finishing is not the same as succeeding. fetchShowMeta never rejects (it
  // falls back to the cached copy) and the per-item .catch() swallows the rest,
  // so stamping complete here marked a library done while shows on a dropped
  // connection still had no structure, and the background pass never looked at
  // them again. Same honest measure as cacheMissingShowMetadata.
  const ok = need.filter((id) => !needsFetch(id)).length;
  setMeta('metaCacheComplete', ok === need.length ? '1' : '');
}

/**
 * Re-fetch EVERY show, ignoring every caching guard — the `metaCacheComplete`
 * flag, the "already has episodes" filter, and the per-launch cap that
 * cacheAllShowMetadata applies. All three would otherwise block a refresh.
 *
 * Drives the 1.2.0 migration (existing libraries hold TMDB-numbered structure
 * that has to be replaced wholesale) and Settings → Refresh all metadata.
 *
 * Runs in ONE pass rather than spreading over launches: partial progress would
 * leave the library showing mixed numbering with completion totals still
 * wrong, which is exactly the bug being fixed. Concurrency is throttled by
 * pool(), so always drive a progress indicator with it — a large library on a
 * slow connection can take a couple of minutes.
 */
export async function refreshAllShowMetadata(
  onProgress?: (done: number, total: number) => void,
): Promise<{ total: number; ok: number }> {
  const ids = getAllShowIds();
  setMeta('metaCacheComplete', '');
  await pool(ids, (id) => fetchShowMeta(id, null, true).catch(() => null), 3, onProgress);
  // Whether this actually WORKED, rather than whether it finished running.
  // fetchShowMeta never rejects — it falls back to the cached copy — and the
  // per-item .catch() above swallows the rest, so the pass reported success
  // even with TheTVDB unreachable or its key revoked. The migration then
  // stamped repairRev and never retried, leaving rows on TheTVDB numbering
  // rendered against the TMDB structure still in the cache.
  //
  // The honest measure is the goal itself: how many shows now hold TheTVDB
  // structure.
  const ok = ids.filter((id) => showMeta(id)?.structureSource === 'tvdb').length;
  // only "complete" when every show made it, so cacheAllShowMetadata keeps
  // picking up the remainder on later launches
  setMeta('metaCacheComplete', ok === ids.length ? '1' : '');
  return { total: ids.length, ok };
}

/**
 * Background pass: fill posters for shows with no artwork — TMDB matched them
 * but had no poster (obscure/regional titles like "Al Rowwad"), or they were
 * never matched. Direct TheTVDB lookup by tvdbId. Poster only — never touches
 * episode structure, so it's safe.
 */
/**
 * Give a name to every tracked show that has none.
 *
 * A show can be tracked before anybody knows what it is called: the importer
 * writes what the export said, and an export can say nothing -- a favourite
 * arrives as an id and a poster. The row is then real, sometimes favourited,
 * and blank everywhere it is drawn.
 *
 * Modelled on the character-name backfill, including the part that matters
 * most: a DEFINITIVE 404 is remembered. TV Time kept ids TheTVDB has since
 * deleted, and without `nameTried` each one would cost a request on every
 * launch, for ever, to be told the same thing.
 *
 * A network failure is NOT remembered — the difference between "there is no
 * such show" and "I could not ask" is the difference between a permanent
 * answer and a temporary one, and only the first may be cached.
 */
export async function fillMissingShowNames(): Promise<void> {
  const missing = getShowsMissingName();
  if (!missing.length) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tvdbSeries } = require('@/tvdb') as typeof import('@/tvdb');
  for (const s of missing) {
    try {
      const hit = await tvdbSeries(s.tvdbId);
      const name = hit?.name?.trim();
      // a name that is just the id again would match SHOW_NAME_MISSING_WHERE
      // and be asked about on every launch — treat it as no answer at all
      if (name && name !== String(s.tvdbId)) setShowName(s.tvdbId, name);
      else markShowNameTried(s.tvdbId); // answered, and the answer is "no such series"
    } catch {
      // offline or unreachable: ask again next launch, and do NOT mark it tried
    }
  }
}

/**
 * NAMES FOR SHOWS THAT SIT IN A LIST AND NOWHERE ELSE.
 *
 * A TV Time list references a series by TheTVDB id, and the importer used to
 * keep only the ones already in the library — so a list of things to watch
 * arrived with its contents removed. It now keeps them all, which means some
 * arrive as an id with no name, exactly like the shows `fillMissingShowNames`
 * repairs.
 *
 * Same shape as that function, and for the same reasons: one series at a time,
 * a failure is retried on the next launch rather than marked done, and an
 * answer of "no such series" is recorded so a dead id is not asked about for
 * ever. The difference is only where the name is written back to.
 *
 * Cheap when there is nothing to do: one pass over lists already in memory,
 * no request unless a name is genuinely missing.
 */
export async function fillMissingListNames(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getCustomLists, saveCustomLists } = require('@/db') as typeof import('@/db');
  const lists = getCustomLists();
  const wanted = new Set<number>();
  for (const l of lists) {
    for (const it of l.items) {
      if (namelessListShow(it)) wanted.add(it.tvdbId!);
    }
  }
  if (!wanted.size) return;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tvdbSeries } = require('@/tvdb') as typeof import('@/tvdb');
  const found = new Map<number, { name: string; poster: string | null }>();
  for (const id of wanted) {
    try {
      const hit = await tvdbSeries(id);
      const name = hit?.name?.trim();
      if (name) found.set(id, { name, poster: hit?.image ?? null });
    } catch {
      // Offline or unreachable. Leave it nameless and ask again next launch.
    }
  }
  if (!found.size) return;

  /*
   * WRITTEN BACK IN ONE SAVE. `saveCustomLists` renumbers and rewrites the
   * whole array, so saving per item would rewrite the same JSON once per show
   * and race the user editing a list while it ran.
   */
  let changed = false;
  for (const l of lists) {
    for (const it of l.items) {
      if (!namelessListShow(it)) continue;
      const hit = found.get(it.tvdbId!);
      if (!hit) continue;
      it.name = hit.name;
      if (!it.poster) it.poster = hit.poster;
      changed = true;
    }
  }
  if (changed) saveCustomLists(lists);
}

/**
 * Posters for list FILMS, which `fillMissingListNames` never covered.
 *
 * That function repairs shows, because a list stores a series as a TheTVDB id
 * and an id is enough to fetch artwork with. A film is stored as a bare uuid,
 * so until `list-repair.ts` there was nothing to draw and nothing to look up.
 * Now there is a name — and only a name, because the catalogue carries an id
 * for 9% of its rows — so the film needs the same title search every other
 * unmatched film in the library gets.
 *
 * WITHOUT THIS THE REPAIR LOOKS BROKEN. The films arrive, the list finally
 * reports its true size, and every restored entry draws as a grey card with two
 * letters on it. "It restored them" and "it restored them and they look like
 * placeholders" are the same feature to everybody except the person who wrote it.
 *
 * A film with no year is the hard case and is left to `findMovieDetailed`,
 * which is already the app's answer for it: a list entry was never watched, so
 * there is no watch date to disambiguate a generic title with.
 */
/**
 * A SHOW'S POSTER BY ITS TheTVDB ID, for list entries that were saved without
 * one. Lists only ever asked about FILMS, so a show with no poster was
 * published as a name card and stayed one on every phone that opened it
 * (habiba's "Anime", 17 Oct 2026). Null when TheTVDB has no art or the id is
 * gone; the caller keeps the name card then.
 */
export async function showPosterById(tvdbId: number): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { tvdbSeries } = require('@/tvdb') as typeof import('@/tvdb');
    const s = await tvdbSeries(tvdbId);
    const art = s ? artworkUrl(s.image) : null;
    return art && !art.includes('/images/missing/') ? art : null;
  } catch {
    return null;
  }
}

export async function fillMissingListPosters(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getCustomLists, saveCustomLists } = require('@/db') as typeof import('@/db');
  const lists = getCustomLists();
  const wanted = new Map<string, { tvdbId?: number; tmdbId?: number }>();
  for (const l of lists) {
    for (const it of l.items) {
      if (it.kind !== 'movie' || !it.name.trim() || it.poster) continue;
      // Keep the first entry that carries an id — the same film can sit in two
      // lists, and one copy having an id is enough to spare it the search.
      const prev = wanted.get(it.name.trim());
      if (!prev || (!prev.tvdbId && !prev.tmdbId)) {
        wanted.set(it.name.trim(), { tvdbId: it.tvdbId, tmdbId: it.tmdbId });
      }
    }
  }
  if (!wanted.size) return;

  const found = new Map<string, string>();
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { findMovieDetailed, tvdbMovieExtended } = require('@/tvdb') as typeof import('@/tvdb');
    for (const [name, ids] of wanted) {
      // Already searched and found nothing. Same marker the library's own
      // poster pass uses, so a film neither database knows is asked about once
      // rather than on every launch — and Fix-match clears it for both.
      if (getMeta(`tvdbMovieMiss:${name}`)) continue;
      let img: string | null = null;
      try {
        /*
         * AN ID IS EXACT; A TITLE IS A GUESS. The catalogue carries one for
         * most films people actually list, and using it skips the search
         * entirely — which is also what stops the detail screen drawing a wrong
         * poster and then correcting itself.
         */
        if (ids.tvdbId) {
          const exact = await tvdbMovieExtended(ids.tvdbId);
          const art = exact ? artworkUrl(exact.image) : null;
          if (art && !art.includes('/images/missing/')) img = art;
        }
        if (!img && ids.tmdbId) img = await tmdbMoviePosterById(ids.tmdbId);
        // No id, or the id had no artwork. Fall back to the same two-database
        // title search `fillMissingMoviePosters` uses — a list entry was never
        // watched, so there is no year to disambiguate it with.
        if (!img) img = (await findMovieDetailed(name, null))?.hit.image ?? null;
        if (!img) img = (await tmdbFindMovie(name, null))?.poster ?? null;
      } catch {
        // Offline. Leave it and ask again next launch.
        continue;
      }
      if (img) found.set(name, img);
      // Only give up on a film nothing could identify. A film WITH an id that
      // simply has no artwork today should be asked about again.
      else if (!ids.tvdbId && !ids.tmdbId) setMeta(`tvdbMovieMiss:${name}`, '1');
    }
  } catch {
    // The metadata modules are unavailable. The names are still right.
  }
  // SHOWS TOO, by their TheTVDB id (no title search: a show in a list always
  // carries its id). One lookup per id, however many lists hold it.
  const showArt = new Map<number, string>();
  for (const l of lists) {
    for (const it of l.items) {
      if (it.kind !== 'show' || it.poster || !it.tvdbId || showArt.has(it.tvdbId)) continue;
      if (getMeta(`tvdbShowArtMiss:${it.tvdbId}`)) continue;
      const img = await showPosterById(it.tvdbId);
      if (img) showArt.set(it.tvdbId, img);
      else setMeta(`tvdbShowArtMiss:${it.tvdbId}`, '1');
    }
  }
  if (!found.size && !showArt.size) return;

  // ONE SAVE, like `fillMissingListNames` — `saveCustomLists` rewrites the
  // whole array, so a save per film would rewrite the same JSON dozens of times
  // and race somebody editing a list while it ran.
  let changed = false;
  for (const l of lists) {
    for (const it of l.items) {
      if (it.poster) continue;
      if (it.kind === 'show') {
        const art = it.tvdbId ? showArt.get(it.tvdbId) : undefined;
        if (art) {
          it.poster = art;
          changed = true;
        }
        continue;
      }
      const img = found.get(it.name.trim());
      if (!img) continue;
      it.poster = img;
      changed = true;
    }
  }
  if (changed) saveCustomLists(lists);
}

/**
 * A poster for every show that has none — the name card ("H", "3R", "TB") on
 * the Profile's Series shelf otherwise.
 *
 * REWRITTEN IN 2.0.3 from u/azz922's screenshot: a fresh import with a dozen
 * shows still on letters, not just for a minute. Three causes, three fixes:
 * - ONE AT A TIME, two TheTVDB requests a show, so a 200-show library took
 *   many launches to fill. Now four at once through `pool()`.
 * - A TheTVDB "no image" was remembered for ever and TMDB was never asked,
 *   though the app already talks to it. Now TMDB is asked before giving up,
 *   and the miss is only remembered when BOTH answered with nothing. The key
 *   is new (`showPosterMiss:`, was `tvdbShowPosterMiss:`) so a show given up
 *   on by 2.0.0–2.0.2 without TMDB gets its one TMDB question.
 * - One throw ended the whole loop until the next launch. Now each show has
 *   its own try/catch (`pool()` swallows per item), so one bad answer costs
 *   one show.
 * Only an ANSWER is remembered: a failed request throws or returns null, and
 * a failure must be asked again next launch.
 */
export async function fillMissingShowPosters(): Promise<void> {
  const missing = getShowsMissingPoster();
  if (!missing.length) return;
  let tvdb: typeof import('@/tvdb');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    tvdb = require('@/tvdb') as typeof import('@/tvdb');
  } catch {
    return;
  }
  await pool(
    missing,
    async (s) => {
      const missKey = `showPosterMiss:${s.tvdbId}`;
      if (getMeta(missKey)) return;
      // free first: metadata already cached (TMDB-sourced) may carry one
      const cached = showMeta(s.tvdbId)?.poster;
      if (cached) {
        setShowPoster(s.tvdbId, cached);
      } else {
        const hit = await tvdb.tvdbSeries(s.tvdbId);
        const art = hit?.image;
        if (art && !art.includes('/images/missing/')) setShowPoster(s.tvdbId, art);
        else if (hit) {
          const poster = await tmdbShowPoster(s.tvdbId);
          if (poster) setShowPoster(s.tvdbId, poster);
          else if (poster === null) setMeta(missKey, '1');
        }
      }
      // a landscape background for the detail banner, if TheTVDB has one (many
      // obscure titles only have a poster — the banner falls back to that)
      if (!getMeta(`backdropOverride:${s.tvdbId}`)) {
        const bg = await tvdb.tvdbSeriesBackground(s.tvdbId);
        if (bg) setShowBackdrop(s.tvdbId, bg);
      }
    },
    4,
  );
}

/** TMDB's poster for a show by its TheTVDB id: the known TMDB id first, else
 *  `/find` (whose result already carries `poster_path`). Null = TMDB answered
 *  and has none; undefined = it could not be asked (offline, no token). */
async function tmdbShowPoster(tvdbId: number): Promise<string | null | undefined> {
  try {
    const id = showMeta(tvdbId)?.tmdbId ?? (Number(getMeta(`showTmdbHint:${tvdbId}`)) || null);
    if (id) return img((await tmdb<TmdbShow>(`/tv/${id}`)).poster_path, 'w500');
    const found = await tmdb<{ tv_results: { poster_path?: string | null }[] }>(`/find/${tvdbId}?external_source=tvdb_id`);
    return img(found.tv_results?.[0]?.poster_path, 'w500');
  } catch {
    return undefined;
  }
}

const img = (path: string | null | undefined, size: string) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

type TmdbSeason = { season_number: number; episode_count?: number; name?: string };
type TmdbShow = {
  name?: string;
  original_language?: string;
  origin_country?: string[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  last_air_date?: string;
  status?: string;
  in_production?: boolean;
  number_of_episodes?: number;
  number_of_seasons?: number;
  genres?: { name: string }[];
  networks?: { name?: string }[];
  episode_run_time?: number[];
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  seasons?: TmdbSeason[];
  credits?: { cast?: { name?: string; character?: string; profile_path?: string | null }[] };
  similar?: { results?: { id: number; name?: string; poster_path?: string | null }[] };
  // Every kind, not just `flatrate`. Reading only subscriptions made a film
  // you can rent, buy, or watch free with adverts read as "not available",
  // which is a different and much more discouraging sentence than the truth.
  'watch/providers'?: {
    results?: Record<string, Partial<Record<WatchKind, { provider_name?: string; logo_path?: string | null }[]>>>;
  };
};

const inFlight = new Map<number, Promise<ShowMeta | null>>();

// running shows grow new episodes and seasons; ended shows barely change.
// bundled entries carry no fetchedAt, so they refresh once and then live in
// the cache (which outranks the bundle) on the normal cycle
const STALE_RUNNING_MS = 7 * 24 * 3600 * 1000;
const STALE_ENDED_MS = 30 * 24 * 3600 * 1000;

export function showMetaIsStale(m: ShowMeta): boolean {
  // structure from TMDB (or from before 1.2.0) is a degraded state, not a
  // cached result — always try TheTVDB again, so a transient key failure can
  // never leave a show permanently on TMDB's numbering
  if (m.structureSource !== 'tvdb') return true;
  // A cast cached before `charPhoto` existed carries only the PERFORMER, so the
  // favourite poll shows a voice actor for animation and a present-day face for
  // an old show. The field is absent rather than null on those entries, which is
  // what tells the two apart: a character TheTVDB genuinely has no art for is
  // stored as null and must not force a refetch on every launch for ever.
  if ((m.cast ?? []).some((c) => !('charPhoto' in c))) return true;
  // Same shape again, for `personId`: a cast cached before it existed has no
  // performer id, so every one of its cards is inert and the actor screen
  // cannot be reached from a show anybody already opened. Absent forces a
  // refetch; null does not, because TheTVDB really does have character rows
  // with no person attached and they must not re-ask for ever.
  if ((m.cast ?? []).some((c) => !('personId' in c))) return true;
  /*
   * A RECORD CACHED BEFORE THE CALENDAR EXISTED HAS NO AIR TIME AND NO EPISODE
   * RUNTIMES, so every episode of it lands in the calendar as a whole day even
   * though TheTVDB has known the hour all along.
   *
   * ABSENT FORCES ONE REFETCH; NULL DOES NOT — the same distinction `charPhoto`
   * and `personId` above turn on, and for the same reason: a streaming show
   * genuinely has no broadcast slot and must not re-ask for ever.
   */
  if (!('airsTime' in m)) return true;
  if (Object.values(m.episodes ?? {}).some((e) => e && !('runtime' in e))) return true;
  // The providers in here describe ONE country. If that is no longer the
  // country being asked about — the setting changed, or the entry predates
  // regions entirely and is therefore American — the availability is wrong and
  // no amount of waiting fixes it. Absent forces one refetch; after that the
  // stamp matches and this costs nothing.
  if (m.watchRegion !== watchRegion()) return true;
  // Same again for the PLOT's language (Settings → Plot language, or the app's
  // language itself). ABSENT reads as `eng`, NOT as stale: every record cached
  // before this was English, so an English reader refetches nothing and only a
  // reader who actually wants another language pays one refetch per show —
  // through this same background pass, with the old text on screen meanwhile.
  if (wrongPlotLang(m)) return true;
  if (airedSinceFetch(m.episodes ?? {}, m.fetchedAt ?? 0, Date.now())) return true;
  const ended = m.status === 'Ended' || m.status === 'Canceled';
  return Date.now() - (m.fetchedAt ?? 0) > (ended ? STALE_ENDED_MS : STALE_RUNNING_MS);
}

/**
 * Providers cached before 1.7.2 kept no `kind`, so the page cannot say which is
 * a subscription and which is a rental. NOT part of `showMetaIsStale`: that
 * would refetch every show in the library at once after the update (a TV Time
 * library is hundreds of shows). The show page asks for its one show instead.
 */
export function providersLackKind(m: ShowMeta | null | undefined): boolean {
  return (m?.providers ?? []).some((p) => !('kind' in p));
}

/** Longest one show's metadata may take, all requests together. Generous:
 *  a long-running show is up to 40 TheTVDB pages plus the TMDB extras. */
const SHOW_FETCH_CEILING_MS = 90_000;

export function fetchShowMeta(tvdbId: number, tmdbIdHint?: number | null, force = false): Promise<ShowMeta | null> {
  const existing = showMeta(tvdbId);
  // force = the user tapped Refresh — always re-pull (new episodes, sharper art)
  if (!force && existing && !showMetaIsStale(existing)) return Promise.resolve(existing);
  const running = inFlight.get(tvdbId);
  if (running) return running;
  // entries the user matched to a MOVIE carry a movie id, not a series id —
  // refetching those through /tv would return a different show entirely, so
  // they always refresh back through the movie path
  const linkedMovie = Number(getMeta(`showMovieLink:${tvdbId}`)) || null;
  // a failed refresh keeps serving the stale copy — never trade data for null
  /*
   * A CEILING ON THE WHOLE SHOW, not just each request.
   *
   * Every request under here aborts at 15s, and still an import sat on
   * "Getting episode data… 115 / 116" for ten minutes on 28 Sep with the app
   * otherwise alive: one show's promise never settled, and `pool` waits for
   * all of them. It did not reproduce on the next run, so the hole is
   * somewhere intermittent — but no single show is allowed to hold an import
   * hostage whatever the cause. Past the ceiling it serves what it had; the
   * next launch's background pass retries it.
   */
  let ceiling: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<null>((resolve) => {
    ceiling = setTimeout(() => resolve(null), SHOW_FETCH_CEILING_MS);
  });
  const p = Promise.race([linkedMovie ? linkShowToMovie(tvdbId, linkedMovie) : doFetch(tvdbId, tmdbIdHint ?? existing?.tmdbId), timedOut])
    .then((m) => m ?? existing ?? null)
    .finally(() => {
      clearTimeout(ceiling);
      inFlight.delete(tvdbId);
    });
  inFlight.set(tvdbId, p);
  return p;
}

/**
 * Point a show entry at a TMDB *series* the user picked by hand.
 *
 * Not plain fetchShowMeta: that returns the cached copy untouched whenever it
 * is still fresh, so a hand-picked id was silently discarded and Fix Match
 * appeared to do nothing on any show that already had metadata — which is most
 * of them. An explicit choice always overrides, so it forces the re-fetch.
 *
 * Also clears any previous movie link, which would otherwise keep winning on
 * every later refresh and quietly undo the correction.
 */
export async function linkShowToSeries(tvdbId: number, tmdbId: number): Promise<ShowMeta | null> {
  setMeta(`showMovieLink:${tvdbId}`, '');
  const m = await fetchShowMeta(tvdbId, tmdbId, true);
  if (m) {
    // Persist explicitly. doFetch only writes metadata to the database on a
    // fully clean pass — if a single season request failed it keeps the result
    // in memory alone, so a hand-picked match would vanish on the next launch
    // and never register as fixed. A deliberate choice must outlive the session.
    setMeta(`showMeta:${tvdbId}`, JSON.stringify(m));
    fillShowPosterIfMissing(Number(tvdbId), m.poster);
    setMeta(`showTmdbHint:${tvdbId}`, String(tmdbId));
  }
  return m;
}

type TmdbMovie = {
  title?: string;
  original_title?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  runtime?: number | null;
  genres?: { name: string }[];
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  credits?: { cast?: { name?: string; character?: string; profile_path?: string | null }[] };
  // Every kind, not just `flatrate`. Reading only subscriptions made a film
  // you can rent, buy, or watch free with adverts read as "not available",
  // which is a different and much more discouraging sentence than the truth.
  'watch/providers'?: {
    results?: Record<string, Partial<Record<WatchKind, { provider_name?: string; logo_path?: string | null }[]>>>;
  };
};

/**
 * Attach a TMDB *movie* to a show entry. TV Time tracked TV movies as shows
 * back when it was TV-only, so those rows can only ever match a movie — and
 * searching series alone left them permanently unmatchable.
 *
 * A TV movie is structurally a one-episode season, so that's exactly what we
 * synthesise: the entry then behaves like any other show everywhere (progress,
 * artwork, the watch list) without a special case per screen.
 */
export async function linkShowToMovie(tvdbId: number, tmdbMovieId: number): Promise<ShowMeta | null> {
  try {
    const d = await tmdb<TmdbMovie>(`/movie/${tmdbMovieId}?append_to_response=credits,watch/providers`);
    // The plot in the reader's language is a SECOND request, deliberately:
    // `language=` on the one above would translate the title too, and titles
    // stay as they are. Untranslated comes back "", which falls through to
    // the English overview we already have; a failure costs only the plot.
    const plotLang = plotTmdbCode();
    const localPlot = plotLang
      ? await tmdb<{ overview?: string }>(`/movie/${tmdbMovieId}?language=${plotLang}`).then((x) => x.overview, () => null)
      : null;
    const overview = firstPlot(localPlot, d.overview);
    const title = d.title ?? d.original_title ?? null;
    const year = (d.release_date || '').slice(0, 4) || null;
    const m: ShowMeta = {
      tmdbId: tmdbMovieId,
      fetchedAt: Date.now(),
      watchRegion: watchRegion(),
      name: title,
      poster: img(d.poster_path, 'w500'),
      backdrop: img(d.backdrop_path, 'w1280'),
      year,
      endYear: year, // a one-off finished the day it aired
      status: 'Ended',
      inProduction: false,
      totalEpisodes: 1,
      totalSeasons: 1,
      genres: (d.genres ?? []).map((g) => g.name),
      network: null,
      runtime: d.runtime ?? null,
      overview,
      // what was ASKED for, not what came back — or an untranslated film
      // would read as stale and refetch on every launch
      plotLang: plotTvdbCodes()[0],
      rating: d.vote_average ?? 0,
      votes: d.vote_count,
      lastAir: d.release_date ?? null,
      cast: (d.credits?.cast ?? []).slice(0, 20).map((c) => ({
        name: c.name ?? null,
        character: c.character ?? null,
        photo: img(c.profile_path, 'w185'),
        // TMDB carries no picture of the character — only the performer's
        // headshot — so this is null by construction, not by omission. Writing
        // it explicitly matters: `showMetaIsStale` treats an ABSENT `charPhoto`
        // as "cached before the field existed" and refetches. A TV-movie link
        // would otherwise be permanently stale and refetch on every launch for
        // ever. `characterFace` falls back to the headshot, as before.
        charPhoto: null,
      })),
      similar: [],
      providers: watchOptions(d['watch/providers']?.results?.[watchRegion()]),
      seasons: { '1': { count: 1, name: 'Season 1' } },
      episodes: {
        '1-1': {
          title,
          air: d.release_date ?? null,
          still: img(d.backdrop_path, 'w300'),
          rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : undefined,
          overview,
        },
      },
    };
    setMeta(`showMeta:${tvdbId}`, JSON.stringify(m));
    fillShowPosterIfMissing(Number(tvdbId), m.poster);
    // deliberately NOT showTmdbHint: that key means "series id" and would send
    // the next refresh to /tv with a movie id
    setMeta(`showMovieLink:${tvdbId}`, String(tmdbMovieId));
    registerShowMeta(tvdbId, m);
    return m;
  } catch {
    return null;
  }
}

/**
 * The show, from TheTVDB — structure AND everything else it carries.
 *
 * TV Time was built on TheTVDB and its export numbers every episode the
 * TheTVDB way, so this is the numbering the user's watch rows already use.
 * Verified against the reference export: 388 of 389 rows match exactly, and
 * the databases genuinely disagree (TMDB files Detective Conan as one
 * 1208-episode season where TheTVDB — and the export — has 34).
 *
 * Three requests: the extended record (genres, characters, artwork), the
 * translations (the base record is in the original language, i.e. Japanese
 * for anime), and the paginated episode list. The NAME is always the English
 * translation's; the PLOT is the first non-empty of `plotTvdbCodes()` — the
 * app's language, then English — and only then the original language.
 *
 * Returns null on ANY failure, including a partial paginated fetch: a gutted
 * episode list must never be cached as a show's true shape.
 *
 * tmdbId is left 0 here; the TMDB pass fills it when there's a match.
 */
async function fetchTvdbStructure(tvdbId: number): Promise<ShowMeta | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const t = require('@/tvdb') as typeof import('@/tvdb');
    const plotLangs = plotTvdbCodes();
    const [s, plots, eps, epPlotLists] = await Promise.all([
      t.tvdbSeriesExtended(tvdbId),
      // ['eng'] in English mode — one request, exactly as before
      Promise.all(plotLangs.map((l) => t.tvdbTranslation(tvdbId, l))),
      t.tvdbEpisodes(tvdbId),
      // EPISODE plots in the reader's language: one list per language for the
      // whole show (TheTVDB pages at 500 episodes), never one per episode.
      // English is already on `eps`, so English mode asks for nothing more.
      // Stamped by the same `plotLang` below, so a change of language
      // refreshes episodes through the same background pass as the show.
      Promise.all(plotLangs.filter((l) => l !== 'eng').map((l) => t.tvdbEpisodePlots(tvdbId, l))),
    ]);
    const localEpPlots = episodePlotsById(epPlotLists);
    // always last in the list, see plotTvdbLangs
    const eng = plots[plots.length - 1];
    if (!s) return null;
    // null = the fetch failed or came back incomplete; [] = TheTVDB genuinely
    // lists no episodes. Neither is a structure worth caching.
    if (!eps || eps.length === 0) return null;

    const episodes: Record<string, EpisodeMeta> = {};
    const seasonCounts = new Map<number, number>();
    for (const e of eps) {
      // OVERVIEW INCLUDED. TheTVDB became the primary source in 1.2.0 and this
      // line did not carry it across, so episode synopses quietly stopped
      // appearing for every show that matched there — only the TMDB fallback
      // still had them. Reported on r/OpenTvApp by somebody using the synopsis
      // to find where they had stopped in a binge, which is exactly what it is
      // for. The field is on the same response; it was never a second request.
      episodes[`${e.seasonNumber}-${e.number}`] = {
        title: e.name ?? null,
        air: e.aired ?? null,
        still: artworkUrl(e.image),
        overview: firstPlot(localEpPlots.get(e.id), e.overview),
        // On the same response, never a second request — exactly like the
        // overview above it, and missed for the same reason.
        runtime: e.runtime ?? null,
      };
      seasonCounts.set(e.seasonNumber, (seasonCounts.get(e.seasonNumber) ?? 0) + 1);
    }
    const seasons: Record<string, SeasonMeta> = {};
    for (const [num, count] of seasonCounts) {
      seasons[String(num)] = { count, name: num === 0 ? 'Specials' : `Season ${num}` };
    }

    // TheTVDB gives real characters — name, actor, and an image for each —
    // where TMDB returns voice actors for anime. Featured first, then its own
    // sort order, so the leads lead.
    const chars = (s.characters ?? [])
      .slice()
      .sort((a, b) => Number(b.isFeatured ?? false) - Number(a.isFeatured ?? false) || (a.sort ?? 0) - (b.sort ?? 0));
    const characters: CharacterMeta[] = chars
      .filter((c) => c.name && c.image)
      .slice(0, 30)
      .map((c) => ({ name: c.name as string, image: artworkUrl(c.image) as string }));
    // BOTH images. `photo` is the performer's headshot, which the About tab's
    // Cast row prints under the performer's name; `charPhoto` is the character
    // as they appear in the show, which is what the favourite poll asks about
    // (see `characterFace` in pure.ts). Taking only the headshot is what made
    // the poll show a voice actor instead of the character.
    const cast: CastMeta[] = chars.slice(0, 20).map((c) => ({
      name: c.personName ?? null,
      character: c.name ?? null,
      photo: artworkUrl(c.personImgURL),
      charPhoto: artworkUrl(c.image),
      // The performer, not the character: `/people/{id}` is what the actor
      // screen opens, and a character id there would 404.
      personId: c.peopleId ?? null,
    }));

    const ended = (s.status?.name ?? '').toLowerCase() === 'ended';
    return {
      tmdbId: 0,
      fetchedAt: Date.now(),
      watchRegion: watchRegion(),
      structureSource: 'tvdb',
      name: eng?.name ?? s.name ?? null,
      poster: t.bestArtwork(s.artworks, t.TVDB_ART_POSTER) ?? artworkUrl(s.image),
      backdrop: t.bestArtwork(s.artworks, t.TVDB_ART_BACKGROUND),
      year: s.year ?? null,
      endYear: ended ? (s.lastAired || '').slice(0, 4) || null : null,
      status: s.status?.name ?? null,
      // Carried so the calendar can time an episode rather than give it a
      // whole day. Absent for streaming drops, and that is an answer.
      airsTime: s.airsTime ?? null,
      inProduction: !ended,
      // SPECIALS EXCLUDED, deliberately. TMDB's number_of_episodes — what this
      // field used to hold — counts only numbered seasons, and every consumer
      // assumes that: the progress bars divide by it, the catch-up estimate
      // subtracts from it, and progressColorOf compares it against the aired
      // total to decide whether a show is truly finished. Counting TheTVDB's
      // specials here made a fully-watched show read 6/15 and stay yellow.
      totalEpisodes: eps.filter((e) => e.seasonNumber >= 1).length,
      totalSeasons: [...seasonCounts.keys()].filter((n) => n > 0).length,
      genres: (s.genres ?? []).map((g) => g.name).filter((n): n is string => !!n),
      network: s.originalNetwork?.name ?? null,
      // On the same response as the network. The puzzle's clue until 14 Oct;
      // kept, since it costs nothing and a clue may want it back.
      country: s.originalCountry ?? null,
      runtime: s.averageRuntime ?? null,
      overview: firstPlot(...plots.map((p) => p?.overview), s.overview),
      plotLang: plotLangs[0],
      // English mode asks for one language, and it is the one wanted.
      plotLocal: plotLangs.length === 1 || !!firstPlot(...plots.slice(0, -1).map((p) => p?.overview)),
      // TheTVDB's `score` is a popularity count, not a 0-10 rating — left to TMDB
      rating: 0,
      lastAir: s.lastAired ?? null,
      ...(characters.length > 0 ? { characters } : {}),
      ...(cast.length > 0 ? { cast } : {}),
      seasons,
      episodes,
    };
  } catch {
    return null;
  }
}

/**
 * TMDB, for the three things TheTVDB does not carry: streaming providers,
 * similar shows, and a 0-10 rating (TheTVDB's `score` is a popularity count,
 * not a rating). Everything else now comes from TheTVDB.
 *
 * Returns null when TMDB has no match for this tvdbId — a normal permanent
 * state, not an error. The show simply renders from TheTVDB alone, missing
 * only these three fields.
 *
 * Deliberately does not fetch per-season episode lists any more: structure
 * comes from TheTVDB, so those requests (one per season — 34 of them on
 * Detective Conan) bought nothing but a numbering conflict.
 */
async function fetchTmdbGapFields(tvdbId: number, tmdbIdHint?: number | null): Promise<Partial<ShowMeta> | null> {
  try {
    // explicit hint (Fix match) → stored hint (survives restores) → TVDB lookup
    let tmdbId = tmdbIdHint ?? (Number(getMeta(`showTmdbHint:${tvdbId}`)) || null);
    if (tmdbId == null) {
      const found = await tmdb<{ tv_results: { id: number }[] }>(`/find/${tvdbId}?external_source=tvdb_id`);
      tmdbId = found.tv_results?.[0]?.id ?? null;
    }
    if (tmdbId == null) return null;

    // TMDB'S TRANSLATIONS ride along when a non-English plot is wanted:
    // TheTVDB has no Arabic for Shadow and Bone, TMDB does (11 Nov). The list,
    // not `language=`, so the title is not translated with it.
    const plotCode = plotTmdbCode();
    const d = await tmdb<TmdbShow & { translations?: { translations?: { iso_639_1?: string; iso_3166_1?: string; data?: { overview?: string } }[] } }>(
      `/tv/${tmdbId}?append_to_response=similar,watch/providers${plotCode ? ',translations' : ''}`,
    );
    const localPlot = plotCode
      ? firstPlot(tmdbTranslationFor(d.translations?.translations, plotCode)?.data?.overview)
      : null;

    return {
      tmdbId,
      ...(localPlot ? { overview: localPlot } : {}),
      rating: d.vote_average ?? 0,
      votes: d.vote_count,
      similar: (d.similar?.results ?? []).slice(0, 10).map((s) => ({
        tmdbId: s.id,
        name: s.name ?? null,
        poster: img(s.poster_path, 'w500'),
      })),
      // JustWatch lists resold channels separately ("MGM+", "MGM Plus Amazon
      // Channel", "MGM+ Roku Premium Channel") — one brand, three rows. Keep
      // the first of each brand family: strip the channel suffixes, compare.
      providers: watchOptions(d['watch/providers']?.results?.[watchRegion()])
        .filter((p, i, arr) => {
          const brand = (s: string) =>
            s.toLowerCase().replace(/\s*(amazon channel|apple tv channel|roku premium channel|plus|\+)\s*/g, ' ').trim();
          return arr.findIndex((q) => brand(q.name) === brand(p.name)) === i;
        }),
    };
  } catch {
    return null;
  }
}

/** The only fields TheTVDB cannot supply. Everything else — including name,
 *  overview, artwork, genres, cast and characters — comes from TheTVDB, so a
 *  show TMDB never matched still renders a complete screen. */
const TMDB_GAP_KEYS: (keyof ShowMeta)[] = ['rating', 'votes', 'similar', 'providers'];

/**
 * The show from TheTVDB, with TMDB filling only what TheTVDB cannot carry.
 *
 * The order matters: TheTVDB first, and if it fails we do NOT write TMDB
 * structure over a good cached copy — that would put watch rows back on the
 * wrong episodes. See fetchTmdbFallbackStructure for the degraded path.
 */
/** The new TheTVDB id of a show whose page was deleted and re-created, found
 *  through its IMDb id on TMDB; null while the old page lives or nothing replaced it. */
async function movedTvdbId(tvdbId: number, tmdbId: number | null): Promise<number | null> {
  // Remembered: a page that moved does not move back, and it saves the 404 every time.
  const known = Number(getMeta(`tvdbMoved:${tvdbId}`));
  if (known > 0) return known;
  if (!tmdbId) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const t = require('@/tvdb') as typeof import('@/tvdb');
  const live = await t.liveTvdbSeriesId(tvdbId, async () =>
    (await tmdb<{ imdb_id?: string | null }>(`/tv/${tmdbId}/external_ids`).catch(() => null))?.imdb_id,
  );
  if (!live || live === tvdbId) return null;
  setMeta(`tvdbMoved:${tvdbId}`, String(live));
  return live;
}

async function doFetch(tvdbId: number, tmdbIdHint?: number | null): Promise<ShowMeta | null> {
  try {
    // BOTH SOURCES AT ONCE. They are independent — TMDB is found by the tvdbId
    // or the stored hint, never by anything TheTVDB answers — and run one after
    // the other they made a cold show page wait for TheTVDB's pages AND THEN
    // TMDB's /find and /tv. `fetchTmdbGapFields` never rejects, so starting it
    // early cannot leave an unhandled rejection behind.
    const gapsP = fetchTmdbGapFields(tvdbId, tmdbIdHint);
    let tvdbRecord = await fetchTvdbStructure(tvdbId);
    if (!tvdbRecord) {
      // DELETED AND MADE AGAIN UPSTREAM (Loverank, 15 Nov): read the same show
      // from its new page, and keep it under the id the library already uses.
      // No re-keying here: a background pass moving rows while a screen or an
      // import still holds the old id could split the show again. Fix match
      // is where the library row moves, on purpose.
      const moved = await movedTvdbId(tvdbId, tmdbIdHint ?? (await gapsP)?.tmdbId ?? null);
      if (moved) tvdbRecord = await fetchTvdbStructure(moved);
    }

    // TheTVDB unreachable (revoked key, offline, unknown id) — degrade to a
    // read-only TMDB render rather than corrupting stored numbering
    if (!tvdbRecord) return fetchTmdbFallbackStructure(tvdbId, gapsP);

    // TMDB is optional now: only providers, similar shows and the rating come
    // from it, so a failure here costs three fields, not a usable screen
    const gaps = await gapsP;
    const m: ShowMeta = gaps
      ? {
          ...tvdbRecord,
          ...mergeEnrichment<ShowMeta>(gaps, tvdbRecord, TMDB_GAP_KEYS),
          // TheTVDB's own translation wins; TMDB's only replaces an English stand-in.
          ...(tvdbRecord.plotLocal === false && gaps.overview ? { overview: gaps.overview, plotLocal: true } : {}),
          tmdbId: gaps.tmdbId ?? 0,
          structureSource: 'tvdb',
        }
      : tvdbRecord;

    setMeta(`showMeta:${tvdbId}`, JSON.stringify(m));
    fillShowPosterIfMissing(Number(tvdbId), m.poster);
    if (m.tmdbId) {
      // remember the link itself too — exported in backups so restores keep it
      setMeta(`showTmdbHint:${tvdbId}`, String(m.tmdbId));
      try {
        db.runSync('UPDATE shows SET tmdbId = ? WHERE tvdbId = ?', [m.tmdbId, tvdbId]);
      } catch {
        // column arrives with the 1.2.0 migration; a miss here is harmless
      }
    }
    registerShowMeta(tvdbId, m);
    return m;
  } catch {
    return null;
  }
}

/**
 * Degraded path: TheTVDB is unreachable — revoked key, quota, offline — and the
 * user has not supplied their own key. TMDB renders an episode list so the show
 * screen isn't empty.
 *
 * READ-ONLY BY CONTRACT. The record goes into the in-memory overlay but is
 * deliberately NOT written to `showMeta:` in SQLite, and nothing anywhere moves
 * a watch row to fit it. `structureSource: 'tmdb'` keeps it permanently stale,
 * so the moment a working key appears TheTVDB structure replaces it.
 *
 * A show where the databases disagree looks wrong here — Detective Conan
 * renders as TMDB's single 1208-episode season while the user's watches are
 * numbered S1–S34, so they read as unwatched. That is accepted: visible,
 * recoverable and self-healing, unlike rewriting their database.
 */
async function fetchTmdbFallbackStructure(
  tvdbId: number,
  gapsP: Promise<Partial<ShowMeta> | null>,
): Promise<ShowMeta | null> {
  const existing = showMeta(tvdbId);
  // a TheTVDB-sourced record already on the device always wins over this
  if (existing?.structureSource === 'tvdb') return existing;

  // already in the air since doFetch began — reused, never asked twice
  const gaps = await gapsP;
  if (!gaps?.tmdbId) return existing ?? null;

  const episodes: Record<string, EpisodeMeta> = {};
  const seasons: Record<string, SeasonMeta> = {};
  try {
    const d = await tmdb<TmdbShow>(`/tv/${gaps.tmdbId}`);
    const seasonNums = (d.seasons ?? []).map((s) => s.season_number).filter((n) => n >= 0);
    await pool(
      seasonNums,
      async (n) => {
        try {
          const s = await tmdb<{
            episodes?: { episode_number: number; name?: string; air_date?: string; still_path?: string | null; overview?: string }[];
          }>(`/tv/${gaps.tmdbId}/season/${n}`);
          for (const ep of s.episodes ?? []) {
            episodes[`${n}-${ep.episode_number}`] = {
              title: ep.name ?? null,
              air: ep.air_date ?? null,
              still: img(ep.still_path, 'w300'),
              overview: ep.overview || null,
            };
          }
        } catch {
          // a missing season just leaves a gap in a display-only render
        }
        return null;
      },
      5,
    );
    for (const s of d.seasons ?? []) seasons[String(s.season_number)] = { count: s.episode_count ?? 0, name: s.name ?? null };

    const ended = d.status === 'Ended' || d.status === 'Canceled';
    if (Object.keys(episodes).length === 0) return existing ?? null;

    const m: ShowMeta = {
      tmdbId: gaps.tmdbId,
      fetchedAt: Date.now(),
      structureSource: 'tmdb',
      name: d.name ?? null,
      poster: img(d.poster_path, 'w500'),
      backdrop: img(d.backdrop_path, 'w1280'),
      year: (d.first_air_date || '').slice(0, 4) || null,
      endYear: ended ? (d.last_air_date || '').slice(0, 4) || null : null,
      status: d.status ?? null,
      inProduction: !!d.in_production,
      totalEpisodes: d.number_of_episodes ?? Object.keys(episodes).length,
      totalSeasons: d.number_of_seasons ?? Object.keys(seasons).filter((n) => Number(n) > 0).length,
      genres: (d.genres ?? []).map((g) => g.name),
      network: d.networks?.[0]?.name ?? null,
      country: d.origin_country?.[0] ?? null,
      runtime: d.episode_run_time?.[0] ?? null,
      overview: d.overview ?? null,
      rating: gaps.rating ?? 0,
      votes: gaps.votes,
      lastAir: d.last_air_date ?? null,
      similar: gaps.similar,
      providers: gaps.providers,
      seasons,
      episodes,
    };
    // in-memory ONLY — deliberately no setMeta(`showMeta:`) here
    registerShowMeta(tvdbId, m);
    return m;
  } catch {
    return existing ?? null;
  }
}


/**
 * Borrow episode stills from TMDB for shows where TheTVDB has none.
 *
 * Moving structure to TheTVDB in 1.2.0 fixed anime numbering but cost episode
 * pictures on the shows TheTVDB covers thinly — a real library had four, and
 * TMDB had every one of them. This fills only the gaps: TheTVDB keeps the
 * numbering, titles and air dates it was chosen for.
 *
 * Matched by AIR DATE, never by episode number, because the two databases
 * disagreeing about numbering is the entire reason for the migration; keying
 * on it would put one episode's picture on another.
 */
export async function fillMissingEpisodeStills(): Promise<void> {
  const ids = getAllShowIds();
  for (const tvdbId of ids) {
    const m = showMeta(tvdbId);
    if (!m?.episodes || m.structureSource !== 'tvdb') continue;
    const eps = m.episodes as Record<string, EpisodeMeta>;
    const keys = Object.keys(eps);
    // only shows with NO stills at all — a partial set is TheTVDB's own doing
    if (!keys.length || keys.some((k) => eps[k].still)) continue;
    if (getMeta(`stillsFilled:${tvdbId}`) === '1') continue;

    try {
      // the column 1.2.0 added, with the older hint as a fallback
      const tmdbId =
        db.getFirstSync<{ tmdbId: number | null }>('SELECT tmdbId FROM shows WHERE tvdbId = ?', [tvdbId])?.tmdbId ??
        (Number(getMeta(`showTmdbHint:${tvdbId}`)) || null);
      if (!tmdbId) continue;
      const d = await tmdb<TmdbShow>(`/tv/${tmdbId}`);
      const seasonNums = (d.seasons ?? []).map((x) => x.season_number).filter((n) => n >= 0);
      const flat: { title: string | null; still: string | null }[] = [];
      await pool(
        seasonNums,
        async (n) => {
          try {
            const sn = await tmdb<{ episodes?: { name?: string; still_path?: string | null }[] }>(
              `/tv/${tmdbId}/season/${n}`,
            );
            for (const ep of sn.episodes ?? []) flat.push({ title: ep.name || null, still: img(ep.still_path, 'w300') });
          } catch {
            // a season TMDB cannot serve just contributes nothing
          }
          return null;
        },
        5,
      );
      const found = matchStillsByTitle(eps, flat);
      // stamp regardless of the result, so a show TMDB genuinely cannot help
      // is not re-fetched on every launch
      setMeta(`stillsFilled:${tvdbId}`, '1');
      if (!Object.keys(found).length) continue;
      const next = { ...eps };
      for (const [k, still] of Object.entries(found)) next[k] = { ...next[k], still };
      const updated = { ...m, episodes: next };
      // BOTH: the runtime map is what the screens read this session, and the
      // meta row is what survives a relaunch. registerShowMeta alone only ever
      // held it in memory, so every launch re-fetched and the pictures never
      // actually arrived.
      registerShowMeta(tvdbId, updated);
      setMeta(`showMeta:${tvdbId}`, JSON.stringify(updated));
    fillShowPosterIfMissing(Number(tvdbId), updated.poster);
    } catch {
      // offline or rate-limited — try again on a later launch
    }
  }
}
