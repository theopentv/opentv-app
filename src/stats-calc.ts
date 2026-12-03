/**
 * All Stats-page numbers computed live from SQLite + bundled metadata, so
 * they're correct for any user's import — nothing hardcoded.
 */
import db, { getCharacterVoteStats, getComments, getMovies, getMovieTotals, getShowNames, getTotals } from '@/db';
import metadata, { showMeta } from '@/metadata';
import { movieMeta } from '@/movie-metadata';
import { starsValue, wholeStars } from '@/star-rating';
import seed from '@/seed';
import { isSeedLibrary } from '@/library';
import { currentLocale } from '@/i18n';
import { intlTag } from '@/locale-resolve';
import {
  bingeReport,
  collagePosters,
  contrarianScore,
  ratingPersonality,
  filmViewingAt,
  rewatchedTitles,
  showNameForStats,
  watchRuntimeSeconds,
  watchTimeShape,
} from '@/pure';

/** Every tracked show's title by id, from the library's own rows — the first
 *  place `showNameForStats` looks, and the only one that knows a title TheTVDB
 *  never had (the `9900004` rows of 9 Oct). */
const libraryNames = () => new Map(getShowNames().map((s) => [s.tvdbId, s.name]));

export type Clock = { months: number; days: number; hours: number };

export function clockOf(minutes: number): Clock {
  return {
    months: Math.floor(minutes / (60 * 24 * 30)),
    days: Math.floor(minutes / (60 * 24)) % 30,
    hours: Math.floor(minutes / 60) % 24,
  };
}

type WatchRow = { showId: number; watchedAt: string; runtime: number | null };

/**
 * THE 24-MINUTE FLOOR MADE THE CLOCK MOVE ON ITS OWN.
 *
 * Metadata is fetched lazily, and the bundled entries carry no runtime for
 * about half the shows in them — Game of Thrones among them. So every GoT
 * episode counted as 24 minutes until the show was opened, at which point real
 * metadata landed at ~57 and the total leapt. Watch time went up by opening a
 * screen, which reads as a broken statistic and is one.
 *
 * The export already knows better: most rows carry a real runtime, and the
 * ones that do not sit beside ones that do. Averaging a show's own known
 * episodes is a far better guess than a constant, and it does not change when
 * a network request happens to finish.
 */
function averageRuntimes(): Map<number, number> {
  const rows = db.getAllSync<{ showId: number; avg: number }>(
    'SELECT showId, AVG(runtime) AS avg FROM watches WHERE runtime > 0 GROUP BY showId',
  );
  return new Map(rows.map((r) => [r.showId, r.avg]));
}

function allWatches(): WatchRow[] {
  const averages = averageRuntimes();
  return db
    .getAllSync<WatchRow>('SELECT showId, watchedAt, runtime FROM watches ORDER BY watchedAt')
    .map((w) => ({
      ...w,
      runtime: watchRuntimeSeconds(w.runtime, showMeta(w.showId)?.runtime, averages.get(w.showId)),
    }));
}

function ts(iso: string): number {
  return Date.parse(iso.replace(' ', 'T')) || 0;
}

export type ShowStats = ReturnType<typeof computeShowStats>;

export function computeShowStats() {
  const totals = getTotals();
  const watches = allWatches();
  const now = Date.now();

  // hours watched in the last 7 days
  const last7dMin = watches
    .filter((w) => now - ts(w.watchedAt) < 7 * 864e5)
    .reduce((n, w) => n + (w.runtime ?? 0) / 60, 0);

  // per-week buckets, last 12 weeks (oldest → newest), like the real charts
  const WEEKS = 12;
  const buckets = Array.from({ length: WEEKS }, (_, i) => {
    const end = now - i * 7 * 864e5;
    const start = end - 7 * 864e5;
    const inWeek = watches.filter((w) => ts(w.watchedAt) >= start && ts(w.watchedAt) < end);
    // ISO-ish week number for the axis label
    const d = new Date(start);
    const jan1 = new Date(d.getFullYear(), 0, 1).getTime();
    const week = Math.ceil(((start - jan1) / 864e5 + 1) / 7);
    return {
      label: String(week),
      episodes: inWeek.length,
      hours: Math.round(inWeek.reduce((n, w) => n + (w.runtime ?? 0), 0) / 3600),
    };
  }).reverse();
  const weekly = buckets.map((b) => b.episodes);
  const weeklyHours = buckets.map((b) => b.hours);
  const weekLabels = buckets.map((b) => b.label);
  const last7dEpisodes = buckets[buckets.length - 1]?.episodes ?? 0;

  // biggest marathons: most episodes of one show inside any 24h window
  const byShow = new Map<number, number[]>();
  for (const w of watches) {
    if (!byShow.has(w.showId)) byShow.set(w.showId, []);
    byShow.get(w.showId)!.push(ts(w.watchedAt));
  }
  // Null for a show nothing can name, and every table below DROPS that show
  // rather than print its id — see `showNameForStats`.
  const names = libraryNames();
  const nameOf = (id: number) =>
    showNameForStats(id, names.get(id), metadata[String(id)]?.name, seed.shows.find((s) => s.tvdbId === id)?.name);
  // `showMeta`, not the bundle: the bundle carries no runtime for about half
  // its entries, and reading it directly ignores anything since fetched.
  const runtimeOf = (id: number) => showMeta(id)?.runtime ?? 24;
  const windowMax = (times: number[], hours: number) => {
    const t = [...times].sort((a, b) => a - b);
    let best = 0;
    for (let i = 0, j = 0; i < t.length; i++) {
      while (t[i] - t[j] > hours * 36e5) j++;
      best = Math.max(best, i - j + 1);
    }
    return best;
  };
  const marathons = [...byShow.entries()]
    .flatMap(([id, times]) => {
      const name = nameOf(id);
      const count = windowMax(times, 24);
      return name && count >= 3 ? [{ name, count, hours: Math.round((count * runtimeOf(id)) / 60) }] : [];
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // library shape
  const trackedIds = db.getAllSync<{ tvdbId: number }>('SELECT tvdbId FROM shows').map((r) => r.tvdbId);
  const inProduction = trackedIds.filter((id) => metadata[String(id)]?.inProduction).length;

  const genreCount = new Map<string, number>();
  const networkCount = new Map<string, number>();
  for (const id of trackedIds) {
    const m = metadata[String(id)];
    if (!m) continue;
    for (const g of m.genres) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
    if (m.network) networkCount.set(m.network, (networkCount.get(m.network) ?? 0) + 1);
  }
  const top = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));

  // votes
  const voteRows = db.getAllSync<{ showId: number; stars: number }>('SELECT showId, stars FROM episode_ratings');
  const voteShows = new Set(voteRows.map((v) => v.showId)).size;
  const STAR = ['Bad', 'Ok', 'Good', 'Great', 'Wow'];
  const perShow = new Map<number, number[]>();
  for (const v of voteRows) {
    // out of ten since 2.0.0: a half stands under the labelled star it
    // rounds up to (a 7 is a GREAT), as it does under the episode's stars
    const whole = wholeStars(v.stars);
    if (whole == null) continue;
    if (!perShow.has(v.showId)) perShow.set(v.showId, [0, 0, 0, 0, 0]);
    perShow.get(v.showId)![whole - 1]++;
  }
  const mostVoted = [...perShow.entries()]
    .flatMap(([id, buckets]) => {
      const name = nameOf(id);
      if (!name) return [];
      const total = buckets.reduce((a, b) => a + b, 0);
      const modeIdx = buckets.indexOf(Math.max(...buckets));
      return [{ name, label: STAR[modeIdx], count: total }];
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // comments (your own, from the import) — split like the real app
  const ownComments = isSeedLibrary() ? seed.comments : getComments();
  const isEpisodeComment = (e: string) => /\sS\d+/.test(e);
  const movieNames = new Set(getMovies().map((mv) => mv.name));
  const showComments = ownComments.filter((c) => !isEpisodeComment(c.entity) && !movieNames.has(c.entity)).length;
  const episodeComments = ownComments.filter((c) => isEpisodeComment(c.entity)).length;
  const comments = ownComments.length;
  const likes = ownComments.reduce((n, c) => n + (c.likes ?? 0), 0);

  // episode comments per month, last 12 months
  const nowD = new Date();
  const commentsByMonth = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() - 11 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      label: monthLetter(d),
      value: ownComments.filter((c) => isEpisodeComment(c.entity) && c.date.startsWith(key)).length,
    };
  });

  // upcoming episodes in the next 6 months (from known air dates)
  const upcoming = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let eps = 0;
    let minutes = 0;
    for (const id of trackedIds) {
      const meta2 = metadata[String(id)];
      if (!meta2) continue;
      for (const em of Object.values(meta2.episodes)) {
        if (em.air?.startsWith(key) && ts(`${em.air} 12:00:00`) > now) {
          eps++;
          minutes += meta2.runtime ?? 24;
        }
      }
    }
    return { label: monthLetter(d), episodes: eps, hours: Math.round(minutes / 60) };
  });

  // remaining + pace + projection
  const watchedByShow = db.getAllSync<{ showId: number; n: number }>(
    'SELECT showId, COUNT(DISTINCT season || "-" || episode) AS n FROM watches WHERE season > 0 GROUP BY showId',
  );
  let remaining = 0;
  let started = 0;
  let remainingMinutes = 0;
  for (const r of watchedByShow) {
    const m = metadata[String(r.showId)];
    if (!m?.totalEpisodes) continue;
    const left = Math.max(m.totalEpisodes - r.n, 0);
    if (left > 0) started++;
    remaining += left;
    remainingMinutes += left * (m.runtime ?? 24);
  }
  const recent = watches.filter((w) => now - ts(w.watchedAt) < 60 * 864e5).length;
  const pace = Math.round((recent / (60 / 7)) * 100) / 100; // eps/week
  const catchUpDate =
    pace > 0.05 && remaining > 0 ? new Date(now + (remaining / pace) * 7 * 864e5) : null;

  // marathoner badges, TV Time's tiers: 3+/5+ in 24h, 10+/20+ in 48h
  // the tier as numbers; the screen words it ("3 in 24h" was English everywhere)
  const badges: { show: string; count: number; hours: number }[] = [];
  for (const [id, times] of byShow) {
    const show = nameOf(id);
    if (!show) continue;
    const in24 = windowMax(times, 24);
    const in48 = windowMax(times, 48);
    if (in24 >= 3) badges.push({ show, count: 3, hours: 24 });
    if (in24 >= 5) badges.push({ show, count: 5, hours: 24 });
    if (in48 >= 10) badges.push({ show, count: 10, hours: 48 });
    if (in48 >= 20) badges.push({ show, count: 20, hours: 48 });
  }

  return {
    totals,
    clock: clockOf(totals.minutes),
    last7dHours: Math.round(last7dMin / 60),
    last7dEpisodes,
    weekly,
    weeklyHours,
    weekLabels,
    showComments,
    episodeComments,
    commentsByMonth,
    upcoming,
    marathons,
    addedShows: trackedIds.length,
    inProduction,
    genres: top(genreCount),
    networks: top(networkCount),
    votes: voteRows.length,
    voteShows,
    mostVoted,
    comments,
    likes,
    remaining,
    started,
    pace,
    // months · days · hours, like the time-spent clock (a request on r/BingersWeb, 16 Oct)
    timeToWatch: clockOf(remainingMinutes),
    catchUpDate,
    badges,
  };
}

export function computeMovieStats() {
  const t = getMovieTotals();
  const movies = getMovies();
  const watched = movies.filter((m) => m.watchedAt != null);
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);

  // per-week buckets, last 12 weeks (movies watched + hours)
  const WEEKS = 12;
  const buckets = Array.from({ length: WEEKS }, (_, i) => {
    const end = now - i * 7 * 864e5;
    const start = end - 7 * 864e5;
    const inWeek = watched.filter((m) => {
      const at = ts(m.watchedAt!.replace(' ', 'T')) || ts(m.watchedAt!);
      return at >= start && at < end;
    });
    const d = new Date(start);
    const jan1 = new Date(d.getFullYear(), 0, 1).getTime();
    return {
      label: String(Math.ceil(((start - jan1) / 864e5 + 1) / 7)),
      count: inWeek.length,
      hours: Math.round(inWeek.reduce((n, m) => n + (m.runtime ?? 0), 0) / 3600),
    };
  }).reverse();
  const last7d = buckets[buckets.length - 1];

  // genres across the whole collection (watched + watchlist), like the real app
  const genreCount = new Map<string, number>();
  for (const m of movies) {
    const meta = movieMeta(m.tmdbId);
    for (const g of meta?.genres ?? []) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
  }
  const rated = watched.filter((m) => m.stars != null).length;

  // your movie comments (top-level, not replies) + likes on them
  const movieNames = new Set(movies.map((mv) => mv.name));
  const movieComments = (isSeedLibrary() ? seed.comments : getComments()).filter(
    (c) => c.type === 'comment' && movieNames.has(c.entity),
  );
  const commentMovies = new Set(movieComments.map((c) => c.entity)).size;
  const commentLikes = movieComments.reduce((n, c) => n + (c.likes ?? 0), 0);
  const nowD = new Date();
  const commentsByMonth = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() - 11 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { label: monthLetter(d), value: movieComments.filter((c) => c.date.startsWith(key)).length };
  });

  // remaining = watchlist movies not yet released; upcoming by release month
  const unreleased = movies.filter((m) => {
    if (m.watchedAt != null) return false;
    const rel = movieMeta(m.tmdbId)?.release;
    return !!rel && rel > today;
  });
  const upcoming = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const inMonth = unreleased.filter((m) => movieMeta(m.tmdbId)?.release?.startsWith(key));
    const minutes = inMonth.reduce((n, m) => n + (movieMeta(m.tmdbId)?.runtime ?? 0), 0);
    return { label: monthLetter(d), count: inMonth.length, hours: Math.round(minutes / 60) };
  });
  const recent = watched.filter((m) => now - ts(m.watchedAt!.replace(' ', 'T')) < 60 * 864e5).length;
  const pace = Math.round((recent / (60 / 7)) * 100) / 100;
  const timeToWatch = clockOf(unreleased.reduce((n, m) => n + (movieMeta(m.tmdbId)?.runtime ?? 0), 0));
  const catchUpDate =
    pace > 0.01 && unreleased.length > 0 ? new Date(now + (unreleased.length / pace) * 7 * 864e5) : null;

  return {
    clock: clockOf(t.minutes),
    watched: t.watched,
    watchlist: movies.length - watched.length,
    added: movies.length,
    rated,
    genres: [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count })),
    weekly: buckets.map((b) => b.count),
    weeklyHours: buckets.map((b) => b.hours),
    weekLabels: buckets.map((b) => b.label),
    last7dCount: last7d?.count ?? 0,
    last7dHours: last7d?.hours ?? 0,
    comments: movieComments.length,
    commentMovies,
    commentLikes,
    commentsByMonth,
    remaining: unreleased.length,
    upcoming,
    pace,
    timeToWatch,
    catchUpDate,
  };
}

/* ── Deep Stats (Plus) ─────────────────────────────────────────────────────
 * The dashboard behind the Plus gate. Everything here is derived from the
 * same tables and the same cached metadata the free Stats page reads — no
 * network call, no new column, nothing published.
 */

export type NamedMinutes = { name: string; minutes: number };

/** Years that have a watch in them, newest first. Drives the chip row. */
export function watchYears(): number[] {
  const rows = db.getAllSync<{ y: string }>(
    "SELECT DISTINCT substr(watchedAt, 1, 4) AS y FROM watches WHERE watchedAt <> '' ORDER BY y DESC",
  );
  return rows.map((r) => Number(r.y)).filter((y) => y >= 1900 && y <= 2200);
}

/** One rating with the date of the watch it belongs to. `episode_ratings` has
 *  no timestamp of its own, so the episode's first watch stands in for it —
 *  the only date the schema knows for a rating, and close enough to place it
 *  in a year. */
type DatedRating = { stars: number; at: string | null };

function datedEpisodeRatings(): DatedRating[] {
  return db.getAllSync<DatedRating>(
    `SELECT r.stars AS stars, MIN(w.watchedAt) AS at
     FROM episode_ratings r
     LEFT JOIN watches w ON w.showId = r.showId AND w.season = r.season AND w.episode = r.episode
     GROUP BY r.showId, r.season, r.episode`,
  );
}

/** Inclusive 'YYYY-MM-DD' bounds. All-time is a range too — see `ALL_TIME`. */
export type DayRange = { start: string; end: string };

/**
 * Everything, INCLUDING rows with no date at all: `''` sorts below any real
 * date, so an empty `watchedAt` still lands inside all-time and outside every
 * real period. That is what the year-based filter this replaced did, and a
 * dateless watch dropping out of the all-time totals would be a regression.
 */
const ALL_TIME: DayRange = { start: '', end: '9999-12-31' };

export function yearRange(year: number | null): DayRange {
  return year === null ? ALL_TIME : { start: `${year}-01-01`, end: `${year}-12-31` };
}

/** Compared on the DATE PREFIX, so a stamp carrying a clock time
 *  ('2026-12-31 22:10:00') is not pushed past a bound of '2026-12-31'. */
const inRange = (at: string | null | undefined, r: DayRange): boolean => {
  const day = (at ?? '').slice(0, 10);
  return day >= r.start && day <= r.end;
};

function topOf(m: Map<string, number>, limit = 5): NamedMinutes[] {
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, seconds]) => ({ name, minutes: Math.round(seconds / 60) }));
}

export type DeepStats = ReturnType<typeof computeDeepStats>;

/**
 * ONE PASS over the watch table for a date range: a library of 30k watches is
 * a single indexed read plus a walk, and every section built on this shares
 * it. Splitting it into a query per section is what makes a stats screen hang.
 *
 * Deep Stats (a year, or all time) and Wrapped (a month, or a year) are the
 * same walk over different bounds, so they are the same function — the year
 * chip and the July recap cannot disagree about what July was.
 */
function watchPass(range: DayRange) {
  const watches = allWatches().filter((w) => inRange(w.watchedAt, range));

  const genreSec = new Map<string, number>();
  const decadeSec = new Map<string, number>();
  const networkSec = new Map<string, number>();
  const showSec = new Map<number, number>();
  const showEps = new Map<number, number>();
  // showMeta() merges bundle and cache on first call per show — memoised here
  // so a 30k-row walk asks it once per show, not once per episode
  const metaCache = new Map<number, ReturnType<typeof showMeta>>();
  const metaOf = (id: number) => {
    if (!metaCache.has(id)) metaCache.set(id, showMeta(id));
    return metaCache.get(id);
  };

  for (const w of watches) {
    const sec = w.runtime ?? 0;
    showSec.set(w.showId, (showSec.get(w.showId) ?? 0) + sec);
    showEps.set(w.showId, (showEps.get(w.showId) ?? 0) + 1);
    const m = metaOf(w.showId);
    if (!m) continue;
    for (const g of m.genres ?? []) genreSec.set(g, (genreSec.get(g) ?? 0) + sec);
    if (m.network) networkSec.set(m.network, (networkSec.get(m.network) ?? 0) + sec);
    const first = Number(m.year?.slice(0, 4));
    if (first >= 1900) {
      const decade = `${Math.floor(first / 10) * 10}s`;
      decadeSec.set(decade, (decadeSec.get(decade) ?? 0) + sec);
    }
  }

  // The library row first, then what this read before — see `showNameForStats`.
  const names = libraryNames();
  const nameOf = (id: number) =>
    showNameForStats(id, names.get(id), metaOf(id)?.name, metadata[String(id)]?.name, seed.shows.find((s) => s.tvdbId === id)?.name);
  const topShowIds = [...showSec.entries()].sort((a, b) => b[1] - a[1]);
  // Named BEFORE the cut to eight: a show nothing can name is dropped, not
  // printed as its id, and dropping it must not shorten the list.
  const topShows = topShowIds
    .flatMap(([id, sec]) => {
      const name = nameOf(id);
      return name ? [{ id, name, minutes: Math.round(sec / 60), episodes: showEps.get(id) ?? 0 }] : [];
    })
    .slice(0, 8);

  // 1–5 star histogram over episodes AND films, the two things a person rates.
  // Both are out of ten since 2.0.0: a BAR is the whole star a half rounds up
  // to (five bars, not ten), but `starSum` keeps the half, so the average
  // Wrapped prints is the one actually given.
  const epRatings = datedEpisodeRatings().filter((r) => inRange(r.at, range));
  // a film rewatched in the period is one of its films, rating and all (`filmViewingAt`)
  const movieRatings = getMovies().filter((m) => m.stars != null && (inRange(m.watchedAt, range) || filmViewingAt(m, range) != null));
  const starCounts = [0, 0, 0, 0, 0];
  let starSum = 0;
  for (const ten of [...epRatings.map((r) => r.stars), ...movieRatings.map((m) => m.stars)]) {
    const whole = wholeStars(ten);
    if (whole == null || ten == null) continue;
    starCounts[whole - 1]++;
    starSum += starsValue(ten);
  }

  return {
    watches,
    genreSec,
    decadeSec,
    networkSec,
    topShows,
    starCounts,
    starSum,
    episodes: watches.length,
    minutes: Math.round(watches.reduce((n, w) => n + (w.runtime ?? 0), 0) / 60),
  };
}

/**
 * @param year a calendar year, or null for all time.
 */
export function computeDeepStats(year: number | null) {
  const p = watchPass(yearRange(year));
  return {
    episodes: p.episodes,
    minutes: p.minutes,
    genres: topOf(p.genreSec),
    decades: topOf(p.decadeSec),
    networks: topOf(p.networkSec),
    topShows: p.topShows,
    // character votes carry no date — the schema has never stored one — so
    // this stays all-time whatever the chip row says, and the card says so
    characters: getCharacterVoteStats().top.slice(0, 5),
    binge: bingeReport(p.watches.map((w) => w.watchedAt)),
    when: watchTimeShape(p.watches.map((w) => w.watchedAt)),
    starCounts: p.starCounts,
    personality: ratingPersonality(p.starCounts),
  };
}

/* ── Wrapped ────────────────────────────────────────────────────────────────
 * The same pass, over a month or a year, plus the things a recap needs that a
 * dashboard does not: films, posters, and whether a show was new to you.
 * Computed and shown entirely on the device — nothing here is uploaded.
 */

export type Wrapped = ReturnType<typeof computeWrapped>;

/** A film's length in minutes, with the same fallbacks `getMovieTotals` uses:
 *  the row's own seconds, else the bundled metadata, else ~100. */
function filmMinutes(m: { runtime: number | null; tmdbId: number | null }): number {
  if (m.runtime != null && m.runtime > 0) return Math.round(m.runtime / 60);
  return movieMeta(m.tmdbId)?.runtime ?? 100;
}

/**
 * Everything one period of watching amounts to.
 *
 * @param start inclusive 'YYYY-MM-DD'
 * @param end   inclusive 'YYYY-MM-DD'
 */
export function computeWrapped(start: string, end: string) {
  const range: DayRange = { start, end };
  const p = watchPass(range);

  const allFilms = getMovies();
  // a rewatch is a viewing: the film counts in the period on the day it was watched in it
  const films = allFilms.flatMap((m) => {
    const at = filmViewingAt(m, range);
    return at ? [{ ...m, watchedAt: at }] : [];
  });

  // posters come from the library's own rows, which is where the app already
  // keeps artwork — no fetch to open a recap
  const posterOf = new Map(
    db
      .getAllSync<{ tvdbId: number; posterUrl: string | null }>('SELECT tvdbId, posterUrl FROM shows')
      .map((r) => [r.tvdbId, r.posterUrl]),
  );

  /** A show is NEW if the first time you ever watched it falls in this period;
   *  otherwise this period continued something already under way. */
  const firstWatch = new Map(
    db
      .getAllSync<{ showId: number; at: string | null }>(
        'SELECT showId, MIN(watchedAt) AS at FROM watches GROUP BY showId',
      )
      .map((r) => [r.showId, r.at]),
  );
  let newShows = 0;
  for (const id of new Set(p.watches.map((w) => w.showId))) {
    if (inRange(firstWatch.get(id), range)) newShows++;
  }

  // Poster from the library row; backdrop from the cached metadata (the same
  // record the show page reads) — both already on the phone, no fetch.
  // when each show was last watched in the period: the year's poster heap is
  // laid in the order things were seen, the latest on top
  const lastAt = new Map<number, string>();
  for (const w of p.watches) if (w.watchedAt > (lastAt.get(w.showId) ?? '')) lastAt.set(w.showId, w.watchedAt);
  const topShows = p.topShows.map((s) => ({ ...s, poster: posterOf.get(s.id) ?? null, backdrop: showMeta(s.id)?.backdrop ?? null, genres: showMeta(s.id)?.genres ?? [], lastAt: lastAt.get(s.id) ?? '' }));
  // every show of the period, for the year's poster heap: `topShows` stops at eight
  const libName = new Map(db.getAllSync<{ tvdbId: number; name: string }>('SELECT tvdbId, name FROM shows').map((r) => [r.tvdbId, r.name]));
  const heapShows = [...lastAt].flatMap(([id, at]) => {
    const name = libName.get(id);
    return name ? [{ name, poster: posterOf.get(id) ?? null, lastAt: at }] : [];
  });

  /** Every calendar day of the period with how many things were watched on
   *  it — zeros included, so the activity grid draws the month, not a list. */
  const perDay = new Map<string, number>();
  for (const at of [...p.watches.map((w) => w.watchedAt), ...films.map((m) => m.watchedAt ?? '')]) {
    const day = at.slice(0, 10);
    if (day) perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  const days: { date: string; count: number }[] = [];
  for (let d = new Date(`${start}T00:00:00Z`); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, count: perDay.get(key) ?? 0 });
  }
  const topFilms = [...films].sort((a, b) => filmMinutes(b) - filmMinutes(a));

  const stars = p.starSum;
  const rated = p.starCounts.reduce((a, b) => a + b, 0);

  return {
    start,
    end,
    episodes: p.episodes,
    films: films.length,
    minutes: p.minutes + films.reduce((n, m) => n + filmMinutes(m), 0),
    topShows,
    heapShows,
    topGenres: topOf(p.genreSec),
    topDecade: topOf(p.decadeSec, 1)[0]?.name ?? null,
    newShows,
    continuedShows: new Set(p.watches.map((w) => w.showId)).size - newShows,
    /** Mean stars given in the period, 1–5, or null if nothing was rated. */
    averageRating: rated === 0 ? null : Math.round((stars / rated) * 10) / 10,
    /** How many ratings that mean is made of — an average of two is a mood. */
    ratedCount: rated,
    /** 1★ … 5★, how many of each were given in the period. */
    starCounts: p.starCounts,
    ...(() => {
      // episodes AND films: "your biggest day" is about the evening, not the
      // table a row happens to live in
      const b = bingeReport([...p.watches.map((w) => w.watchedAt), ...films.map((m) => m.watchedAt ?? '')]);
      return {
        biggestDay: { date: b.biggestDayDate, count: b.biggestDay },
        longestStreak: b.longestStreak,
        activeDays: b.activeDays,
      };
    })(),
    posters: collagePosters([...topShows.map((s) => s.poster), ...topFilms.map((m) => m.poster)]),
    days,
    totalDays: days.length,
    ...monthDetail(range, p.watches.length, films, allFilms, topShows, posterOf),
  };
}

/** A stored watch time ('YYYY-MM-DD HH:MM:SS' UTC, or full ISO) in the reader's own clock. */
function localTime(at: string): Date {
  return new Date(at.includes('T') ? at : `${at.replace(' ', 'T')}Z`);
}

/**
 * WHAT THE MONTH CARDS NEED AND THE OLD DECK NEVER ASKED FOR: every title by
 * name (a month of five films showed three), your own stars on each, which
 * were rewatches, and when in the day you watch — so a film-only month gets
 * film cards instead of a TV card full of zeros.
 */
function monthDetail(
  range: DayRange,
  episodeCount: number,
  films: ReturnType<typeof getMovies>,
  allFilms: ReturnType<typeof getMovies>,
  topShows: readonly { id: number; name: string; episodes: number; minutes: number; poster: string | null }[],
  posterOf: Map<number, string | null>,
) {
  const filmList = [...films]
    .sort((a, b) => (a.watchedAt ?? '').localeCompare(b.watchedAt ?? ''))
    .map((m) => ({
      title: m.title,
      poster: m.poster,
      year: m.year,
      /** OUT OF TEN — the film column's scale since 2.0.0. */
      stars: m.stars,
      at: m.watchedAt ?? '',
      minutes: filmMinutes(m),
      rewatch: (m.rewatchCount ?? 0) > 0,
    }));

  const rows = db.getAllSync<{ showId: number; season: number; episode: number; watchedAt: string; rewatch: number }>(
    'SELECT showId, season, episode, watchedAt, rewatch FROM watches WHERE substr(watchedAt, 1, 10) BETWEEN ? AND ?',
    [range.start, range.end],
  );
  const nameOf = new Map(topShows.map((s) => [s.id, s.name]));

  // Everything, in one list, for the times of day and the biggest day.
  const all = [
    ...rows.map((r) => ({ title: nameOf.get(r.showId) ?? showMeta(r.showId)?.name ?? '', sub: `S${r.season}E${r.episode}`, at: r.watchedAt, poster: posterOf.get(r.showId) ?? null })),
    ...filmList.map((f) => ({ title: f.title, sub: f.year ?? '', at: f.at, poster: f.poster })),
  ].filter((x) => x.at);
  const late = all.filter((x) => {
    const h = localTime(x.at).getHours();
    return h >= 22 || h < 4;
  }).length;

  const hours = Array.from({ length: 24 }, () => 0);
  for (const x of all) hours[localTime(x.at).getHours()]++;
  /** Sunday = 0, in the reader's own clock. */
  const weekdays = Array.from({ length: 7 }, () => 0);
  for (const x of all) weekdays[localTime(x.at).getDay()]++;
  const ordered = [...all].sort((a, b) => a.at.localeCompare(b.at));
  const pick = (x: (typeof all)[number] | undefined) => (x ? { title: x.title, sub: x.sub, poster: x.poster, at: x.at } : null);

  /** Every title by the time it took: shows by their minutes, films by their runtime. */
  const ranked = [
    ...topShows.map((s) => ({ title: s.name, poster: s.poster, minutes: s.minutes, episodes: s.episodes, film: false })),
    ...filmList.map((f) => ({ title: f.title, poster: f.poster, minutes: f.minutes, episodes: 0, film: true })),
  ].sort((a, b) => b.minutes - a.minutes);

  let lib: Map<number, string> | undefined;
  const logged = new Map<string, string[]>();
  for (const r of db.getAllSync<{ name: string; watchedAt: string }>('SELECT name, watchedAt FROM movie_rewatches ORDER BY watchedAt'))
    logged.set(r.name, [...(logged.get(r.name) ?? []), r.watchedAt]);
  const rewatched = rewatchedTitles(rows, allFilms.map((f) => ({ ...f, rewatchDates: logged.get(f.name) })), range, (id) => ({
    // past the top eight `nameOf` does not reach: the library row, as every stats card names a show
    title: nameOf.get(id) ?? showNameForStats(id, (lib ??= libraryNames()).get(id), showMeta(id)?.name) ?? '',
    poster: posterOf.get(id) ?? null,
  }));
  const again = rewatched.reduce((n, x) => n + x.count, 0);
  const againFilms = new Set(rewatched.filter((x) => x.film).map((x) => x.title));

  const perDayFilms = new Map<string, number>();
  for (const f of filmList) perDayFilms.set(f.at.slice(0, 10), (perDayFilms.get(f.at.slice(0, 10)) ?? 0) + 1);

  return {
    filmList,
    /** Episodes marked as rewatches, and films you have seen before. */
    rewatches: again,
    firstTimes: episodeCount - rows.filter((r) => r.rewatch === 1).length + filmList.filter((f) => !againFilms.has(f.title)).length,
    /** What was rewatched, most first — see `rewatchedTitles`. */
    rewatched,
    /** The year card's big seal: every rewatch in the period, the small seals summed. */
    rewatchTimes: rewatched.reduce((n, x) => n + x.times, 0),
    /** Share of everything watched between 22:00 and 04:00, local time. */
    lateShare: all.length ? late / all.length : 0,
    maxFilmsInDay: Math.max(0, ...perDayFilms.values()),
    /** How many things were watched in each local hour, 0–23. */
    hours,
    weekdays,
    /** The month's first and last watch, for the bookends card. */
    firstWatch: pick(ordered[0]),
    lastWatch: pick(ordered[ordered.length - 1]),
    ranked,
    /** Each title on a given day (UTC date, as `days` counts it), in the order watched. */
    dayItems: (date: string) =>
      all
        .filter((x) => x.at.slice(0, 10) === date)
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((x) => ({ title: x.title, sub: x.sub, time: localTime(x.at) })),
  };
}

export type CrowdRow = { name: string; yours: number; crowd: number; delta: number };

/**
 * YOU VS THE CROWD — your stars against the community average that is ALREADY
 * cached on the phone (`showMeta().rating`, `movieMeta().rating`, both 0–10).
 * No fetch: a title nobody has opened has no crowd score here, and that is
 * correct — the alternative is a stats screen that goes to the network.
 *
 * Both sides land on 0–10: episodes and films as stored (out of ten since
 * 2.0.0, so a half star counts).
 */
export function computeCrowdCompare(year: number | null): { rows: CrowdRow[]; score: number | null } {
  const rows: CrowdRow[] = [];
  const range = yearRange(year);

  const perShow = db.getAllSync<{ showId: number; stars: number; at: string | null }>(
    `SELECT r.showId AS showId, r.stars AS stars, MIN(w.watchedAt) AS at
     FROM episode_ratings r
     LEFT JOIN watches w ON w.showId = r.showId AND w.season = r.season AND w.episode = r.episode
     GROUP BY r.showId, r.season, r.episode`,
  );
  const byShow = new Map<number, { sum: number; n: number }>();
  for (const r of perShow) {
    if (!inRange(r.at, range)) continue;
    const acc = byShow.get(r.showId) ?? { sum: 0, n: 0 };
    acc.sum += r.stars;
    acc.n++;
    byShow.set(r.showId, acc);
  }
  const names = libraryNames();
  for (const [showId, acc] of byShow) {
    const m = showMeta(showId);
    // the library row first; a show nothing can name is dropped, not numbered
    const name = showNameForStats(showId, names.get(showId), m?.name);
    if (!m?.rating || !name) continue;
    const yours = acc.sum / acc.n; // already out of ten
    rows.push({ name, yours, crowd: m.rating, delta: yours - m.rating });
  }

  for (const mv of getMovies()) {
    if (mv.stars == null || !(inRange(mv.watchedAt, range) || filmViewingAt(mv, range) != null)) continue;
    const crowd = movieMeta(mv.tmdbId)?.rating;
    if (!crowd) continue;
    const yours = mv.stars; // already out of ten
    rows.push({ name: mv.name, yours, crowd, delta: yours - crowd });
  }

  rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { rows, score: contrarianScore(rows.map((r) => r.delta)) };
}

/* ── Activity: the heatmap's data, and the timeline ─────────────────────────
 * Both read the one thing this app has that nothing else does: years of dated
 * watches, imported from TV Time and kept on the phone.
 */

/**
 * Episodes and films per calendar day, for the heatmap.
 *
 * Grouped in SQL rather than walked in JS: a 30,000-row library returns a few
 * hundred rows instead of thirty thousand, and the grid only ever asks about
 * days. Films count as one, same as an episode — the grid is "did you watch
 * something", not "for how long".
 */
export function watchDayCounts(): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (rows: { d: string | null; n: number }[]) => {
    for (const r of rows) {
      if (!r.d) continue;
      counts.set(r.d, (counts.get(r.d) ?? 0) + r.n);
    }
  };
  add(
    db.getAllSync<{ d: string | null; n: number }>(
      "SELECT substr(watchedAt, 1, 10) AS d, COUNT(*) AS n FROM watches WHERE watchedAt IS NOT NULL GROUP BY d",
    ),
  );
  add(
    db.getAllSync<{ d: string | null; n: number }>(
      "SELECT substr(watchedAt, 1, 10) AS d, COUNT(*) AS n FROM movies WHERE watchedAt IS NOT NULL GROUP BY d",
    ),
  );
  // a rewatch is a day you watched something too — every dated one (`movie_rewatches`)
  add(db.getAllSync<{ d: string | null; n: number }>('SELECT substr(watchedAt, 1, 10) AS d, COUNT(*) AS n FROM movie_rewatches GROUP BY d'));
  return counts;
}

/** One thing watched, on one day. */
export type TimelineRow = {
  key: string;
  kind: 'episode' | 'movie';
  /** 'YYYY-MM-DD', the day it was watched. */
  day: string;
  /** The show, or the film. */
  title: string;
  /** 'S01E04' for an episode, the year for a film — whatever names the thing. */
  code: string;
  poster: string | null;
  /** What to open: a show id, or a film name. */
  tvdbId?: number;
  rewatch: boolean;
};

/**
 * The watch history, newest first, one page at a time.
 *
 * PAGED IN SQL. This is the only screen that reads the whole watch table, and
 * for the users this app was built for that is thousands of rows going back to
 * 2018 — loading it whole to show the top twenty is how a Profile tab starts
 * taking four seconds to open.
 *
 * A UNION of two tables that mean the same thing on this screen: something you
 * watched, on a date. The `rowid` tiebreak keeps a day's episodes in the order
 * they were imported, which for a binge is the order they were watched.
 */
export function watchTimeline(limit: number, offset: number): TimelineRow[] {
  const rows = db.getAllSync<{
    kind: string;
    day: string;
    title: string;
    season: number | null;
    episode: number | null;
    year: string | null;
    poster: string | null;
    tvdbId: number | null;
    rewatch: number;
    id: number;
  }>(
    `SELECT 'episode' AS kind, w.watchedAt AS day, s.name AS title,
            w.season AS season, w.episode AS episode, NULL AS year,
            s.posterUrl AS poster, s.tvdbId AS tvdbId, w.rewatch AS rewatch, w.id AS id
       FROM watches w JOIN shows s ON s.tvdbId = w.showId
      WHERE w.watchedAt IS NOT NULL
     UNION ALL
     SELECT 'movie', m.watchedAt, m.name, NULL, NULL, m.year, m.poster, NULL, 0, m.rowid
       FROM movies m
      WHERE m.watchedAt IS NOT NULL
      ORDER BY day DESC, id DESC
      LIMIT ? OFFSET ?`,
    [limit, offset],
  );

  return rows.map((r) => ({
    key: `${r.kind}${r.id}`,
    kind: r.kind === 'movie' ? 'movie' : 'episode',
    day: (r.day ?? '').slice(0, 10),
    title: r.title,
    code:
      r.kind === 'movie'
        ? (r.year ?? '')
        : `S${String(r.season ?? 0).padStart(2, '0')}E${String(r.episode ?? 0).padStart(2, '0')}`,
    poster: r.poster,
    ...(r.tvdbId != null ? { tvdbId: r.tvdbId } : {}),
    rewatch: r.rewatch === 1,
  }));
}

/** A chart's month initial in the app's language — J F M… was English in all
 *  nine, where Turkish counts O Ş M N and Polish S L M K (15 Oct). */
function monthLetter(d: Date): string {
  return d.toLocaleDateString(intlTag(currentLocale()), { month: 'narrow' }).toLocaleUpperCase(currentLocale());
}

/**
 * YOUR TOP RATINGS (2.4.4, Henrike 15 Nov). "The rating you gave most per show"
 * is not "the best thing you watched", and the data for the second was always
 * here. Ratings are out of ten. A tie goes to the more recent watch: last
 * month's 10 is the one somebody remembers. Shows are the average of their
 * rated episodes, and only from three of them, so one perfect pilot does not
 * outrank a whole season.
 */
export type TopRatedKind = 'episodes' | 'shows' | 'movies';
export type TopRatedRow = { key: string; name: string; sub: string | null; stars: number; count?: number };

/** Highest first; a tie by the later date. Pure, for the test. */
export function rankTopRated<T extends { stars: number; at: string | null }>(rows: readonly T[], limit: number): T[] {
  return [...rows].sort((a, b) => b.stars - a.stars || (b.at ?? '').localeCompare(a.at ?? '')).slice(0, limit);
}

export const TOP_RATED_MIN_EPISODES = 3;

export function topRated(kind: TopRatedKind, year: number | null, limit = 10): TopRatedRow[] {
  const inYear = (at: string | null) => year == null || (at ?? '').startsWith(String(year));
  if (kind === 'movies') {
    const rows = db
      .getAllSync<{ name: string; year: string | null; stars: number; at: string | null; rewatchCount: number | null; lastRewatchAt: string | null }>(
        'SELECT name, year, stars, watchedAt AS at, rewatchCount, lastRewatchAt FROM movies WHERE stars IS NOT NULL AND stars > 0',
      )
      // rewatched that year: one of that year's films (`filmViewingAt`)
      .filter((r) => inYear(r.at) || (year != null && (r.rewatchCount ?? 0) > 0 && inYear(r.lastRewatchAt)));
    return rankTopRated(rows, limit).map((r) => ({ key: `m:${r.name}`, name: r.name, sub: r.year?.slice(0, 4) || null, stars: r.stars }));
  }
  const names = libraryNames();
  const nameOf = (id: number) => showNameForStats(id, names.get(id), showMeta(id)?.name);
  const rated = db
    .getAllSync<{ showId: number; season: number; episode: number; stars: number; at: string | null }>(
      `SELECT r.showId AS showId, r.season AS season, r.episode AS episode, r.stars AS stars, MIN(w.watchedAt) AS at
       FROM episode_ratings r
       LEFT JOIN watches w ON w.showId = r.showId AND w.season = r.season AND w.episode = r.episode
       WHERE r.stars > 0
       GROUP BY r.showId, r.season, r.episode`,
    )
    .filter((r) => inYear(r.at));
  if (kind === 'episodes') {
    const out: TopRatedRow[] = [];
    for (const r of rankTopRated(rated, limit * 3)) {
      const show = nameOf(r.showId);
      if (!show) continue;
      const title = showMeta(r.showId)?.episodes?.[`${r.season}-${r.episode}`]?.title ?? null;
      out.push({ key: `e:${r.showId}:${r.season}:${r.episode}`, name: show, sub: `S${r.season}E${r.episode}${title ? ` · ${title}` : ''}`, stars: r.stars });
      if (out.length === limit) break;
    }
    return out;
  }
  const byShow = new Map<number, { sum: number; n: number; at: string | null }>();
  for (const r of rated) {
    const acc = byShow.get(r.showId) ?? { sum: 0, n: 0, at: null };
    acc.sum += r.stars;
    acc.n++;
    if ((r.at ?? '') > (acc.at ?? '')) acc.at = r.at;
    byShow.set(r.showId, acc);
  }
  const shows = [...byShow.entries()]
    .filter(([, a]) => a.n >= TOP_RATED_MIN_EPISODES)
    .map(([id, a]) => ({ id, stars: a.sum / a.n, at: a.at, n: a.n }));
  const out: TopRatedRow[] = [];
  for (const s of rankTopRated(shows, limit * 2)) {
    const name = nameOf(s.id);
    if (!name) continue;
    out.push({ key: `s:${s.id}`, name, sub: null, stars: s.stars, count: s.n });
    if (out.length === limit) break;
  }
  return out;
}
