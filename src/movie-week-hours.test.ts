/**
 * Play review, 13 Dec 2026: "when it says 3 movies watched in the last 7 days,
 * it also says 0 hours". A film marked watched in the app has no runtime until
 * the launch-time backfill finds one, and the weekly buckets summed the raw
 * column as 0. They must use the same fallbacks as the totals (`filmMinutes`).
 */
import { computeMovieStats } from '@/stats-calc';

jest.mock('@/i18n', () => ({ currentLocale: () => 'en' }));
jest.mock('@/library', () => ({ isSeedLibrary: () => false }));

const now = new Date(Date.now() - 864e5).toISOString();
jest.mock('@/db', () => ({
  __esModule: true,
  default: { getAllSync: () => [], getFirstSync: () => null },
  getShowNames: () => [],
  getTotals: () => ({ episodes: 0, shows: 0, minutes: 0 }),
  getMovieTotals: () => ({ watched: 3, minutes: 0 }),
  getMovies: () => [
    // two 3-hour films with a known runtime (seconds) and one not fetched yet
    { name: 'A', tmdbId: null, runtime: 10800, watchedAt: now, stars: null },
    { name: 'B', tmdbId: null, runtime: 10800, watchedAt: now, stars: null },
    { name: 'C', tmdbId: null, runtime: null, watchedAt: now, stars: null },
  ],
  getComments: () => [],
  getCharacterVoteStats: () => ({ total: 0, shows: 0, top: [] }),
  getMeta: () => null,
}));

test('last 7 days counts hours for every film, runtime known or not', () => {
  const m = computeMovieStats();
  expect(m.last7dCount).toBe(3);
  // 180 + 180 + ~100 fallback minutes = 7.7h
  expect(m.last7dHours).toBe(8);
});
