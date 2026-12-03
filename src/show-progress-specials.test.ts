/**
 * Specials never move a show's "next episode" pointer, and are counted apart
 * so `regularSeen` can take them back out of every "what's left" sum.
 */
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => ({
    execSync: () => {},
    runSync: () => ({ changes: 0, lastInsertRowId: 0 }),
    getFirstSync: () => null,
    getAllSync: (sql: string) =>
      sql.includes('FROM shows')
        ? [1, 2].map((tvdbId) => ({ tvdbId, name: 'X', posterUrl: null, followed: 1, archived: 0, finished: 0, episodesSeen: 0, addedAt: null }))
        : sql.includes('FROM watches GROUP BY showId, season')
          ? [
              // show 1: specials only
              { showId: 1, season: 0, cnt: 2, maxEp: 5, last: '2020-01-02' },
              // show 2: a special, then S2E4
              { showId: 2, season: 0, cnt: 1, maxEp: 9, last: '2020-01-03' },
              { showId: 2, season: 1, cnt: 10, maxEp: 10, last: '2020-01-01' },
              { showId: 2, season: 2, cnt: 4, maxEp: 4, last: '2020-01-02' },
            ]
          : [],
    withTransactionSync: (fn: () => void) => fn(),
  }),
}));

import { getShowProgress } from '@/db';

it('counts specials apart and never points next at one', () => {
  const [a, b] = getShowProgress();
  expect(a).toMatchObject({ watched: 2, specials: 2, nextSeason: 1, nextEpisode: 1, lastWatchedAt: '2020-01-02' });
  expect(b).toMatchObject({ watched: 15, specials: 1, nextSeason: 2, nextEpisode: 5, lastWatchedAt: '2020-01-03' });
});
