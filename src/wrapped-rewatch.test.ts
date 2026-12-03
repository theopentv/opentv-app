/**
 * A REWATCH IS A VIEWING (Letterboxd's rule, Dec 2026). A film rewatched in a
 * period counts in it: its runtime in the hours, one more film, on the day of
 * the rewatch. Before this, a 2021 film rewatched in November 2026 was nowhere
 * in 2026 — the hours, the film count and every film card left it out.
 */
import { computeWrapped, topRated } from '@/stats-calc';

jest.mock('@/i18n', () => ({ currentLocale: () => 'en' }));
jest.mock('@/library', () => ({ isSeedLibrary: () => false }));

const film = (name: string, watchedAt: string, rewatchCount: number | null, lastRewatchAt: string | null, runtime: number, stars: number | null = null) => ({
  name,
  title: name,
  poster: null,
  year: '2020',
  tmdbId: null,
  stars,
  watchedAt,
  runtime,
  rewatchCount,
  lastRewatchAt,
});
const FILMS = [
  film('Old Favourite', '2021-08-26 01:28:33', 3, '2026-11-21T00:54:44.444Z', 137 * 60, 9),
  film('New And Again', '2026-03-01 20:00:00', 1, '2026-10-01T20:00:00.000Z', 100 * 60),
  film('Just New', '2026-05-01 20:00:00', null, null, 90 * 60),
  film('Rewatched Last Year', '2020-01-01 20:00:00', 1, '2025-06-01T20:00:00.000Z', 120 * 60),
];

jest.mock('@/db', () => ({
  __esModule: true,
  default: {
    getAllSync: (sql: string) => (sql.startsWith('SELECT name, year, stars') ? FILMS.filter((f) => f.stars != null).map((f) => ({ ...f, at: f.watchedAt })) : []),
    getFirstSync: () => null,
  },
  getShowNames: () => [],
  getTotals: () => ({ episodes: 0, shows: 0, minutes: 0 }),
  getMovieTotals: () => ({ watched: 0, minutes: 0 }),
  getMovies: () => FILMS,
  getComments: () => [],
  getCharacterVoteStats: () => ({ total: 0, shows: 0, top: [] }),
  getMeta: () => null,
}));

describe('computeWrapped counts a film rewatch as a viewing', () => {
  const y = computeWrapped('2026-01-01', '2026-12-31');

  it('a 2021 film rewatched in Nov 2026 is one of 2026’s films, runtime and all', () => {
    expect(y.films).toBe(3);
    expect(y.minutes).toBe(137 + 100 + 90);
    expect(y.filmList.map((f) => f.title)).toContain('Old Favourite');
  });

  it('sits on the day of the rewatch', () => {
    expect(y.filmList.find((f) => f.title === 'Old Favourite')!.at.slice(0, 10)).toBe('2026-11-21');
    expect(y.days.find((d) => d.date === '2026-11-21')!.count).toBe(1);
  });

  it('first watched and rewatched in the same year: once, not twice', () => {
    expect(y.filmList.filter((f) => f.title === 'New And Again')).toHaveLength(1);
    expect(y.rewatches).toBe(2);
    expect(y.firstTimes).toBe(1);
  });

  it('the big seal sums the small ones: the rewatches of this year only', () => {
    // one dated rewatch each in 2026; Old Favourite's earlier two are not this year's
    expect(y.rewatched.map((x) => x.times)).toEqual([1, 1]);
    expect(y.rewatchTimes).toBe(2);
  });

  it('a month without the rewatch does not get it', () => {
    const oct = computeWrapped('2026-10-01', '2026-10-31');
    expect(oct.films).toBe(1);
    expect(oct.filmList[0]!.title).toBe('New And Again');
    expect(computeWrapped('2026-11-01', '2026-11-30').minutes).toBe(137);
  });

  it('Stats → top rated films of 2026 include the rewatch', () => {
    expect(topRated('movies', 2026).map((r) => r.name)).toEqual(['Old Favourite']);
  });
});
