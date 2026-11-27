/**
 * 2.4.6: films an import BEFORE 2.4.5 matched to the wrong TMDB film ("The
 * Sniper" 2009 → the Hong Kong one, "Banana" 2009 → the 2010 one) are fixed by
 * importing the same Letterboxd file again — against real SQLite, the real
 * importer, and canned TMDB / Letterboxd answers.
 */
jest.mock('expo-sqlite', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync: Db } = require('node:sqlite') as typeof import('node:sqlite');
  type P = (string | number | null)[];
  return {
    openDatabaseSync: () => {
      const d = new Db(':memory:');
      const args = (p?: P | Record<string, unknown>) => (Array.isArray(p) ? p : p == null ? [] : [p]) as P;
      return {
        execSync: (sql: string) => d.exec(sql),
        runSync: (sql: string, p?: P) => {
          const r = d.prepare(sql).run(...args(p));
          return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
        },
        getFirstSync: (sql: string, p?: P) => d.prepare(sql).get(...args(p)) ?? null,
        getAllSync: (sql: string, p?: P) => d.prepare(sql).all(...args(p)),
        withTransactionSync: (fn: () => void) => {
          d.exec('BEGIN');
          try {
            fn();
            d.exec('COMMIT');
          } catch (e) {
            d.exec('ROLLBACK');
            throw e;
          }
        },
      };
    },
  };
});
jest.mock('expo-document-picker', () => ({}));

const sniperHK = { id: 17082, title: 'The Sniper', original_title: '神鎗手', release_date: '2009-03-24', vote_count: 80 };
const sniperAR = { id: 1007523, title: 'The Sniper', original_title: 'القناص', release_date: '2009-10-20', vote_count: 2 };
const banana2010 = { id: 54551, title: 'Banana', release_date: '2010-12-13', vote_count: 315 };
const banana2009 = { id: 1006091, title: 'Banana', original_title: 'موز', release_date: '2009-11-20', vote_count: 0 };

jest.mock('@/tmdb', () => ({
  pool: async <T,>(items: T[], fn: (x: T) => Promise<unknown>) => {
    for (const x of items) await fn(x);
  },
  lookupWithRetry: async <T,>(items: T[], fn: (x: T) => Promise<unknown>) => {
    for (const x of items) await fn(x);
  },
  tmdb: async (path: string) => {
    if (path.startsWith('/search/movie?query=The%20Sniper')) return { results: [sniperHK, sniperAR] };
    if (path.startsWith('/search/movie?query=Banana&primary_release_year=2009')) return { results: [banana2009] };
    if (path.startsWith('/search/movie?query=Banana')) return { results: [banana2010] };
    return { results: [] };
  },
}));
jest.mock('@/tvdb', () => ({ tvdbFindMovie: async () => null, tvdbEpisodes: async () => [] }));

// eslint-disable-next-line import/first
import db, { addMovieRewatch, getMovie, setMeta, setMovieMatch, setMovieWatchDate } from '@/db';
// eslint-disable-next-line import/first
import { importZipBytes } from '@/importer';
// eslint-disable-next-line import/first
import { strToU8, zipSync } from 'fflate';

const CSV = [
  'Date,Name,Year,Letterboxd URI',
  '2024-01-05,The Sniper,2009,https://boxd.it/C5rm',
  '2024-02-06,Banana,2009,https://boxd.it/B4n4',
].join('\n');

/** What a pre-2.4.5 import left: the right names, the wrong films. */
function oldImport(): void {
  db.execSync('DELETE FROM movies; DELETE FROM movie_notes;');
  const row = (name: string, tmdbId: number, poster: string, watchedAt: string) =>
    db.runSync(
      `INSERT INTO movies (name, originalName, poster, year, tmdbId, tvdbId, tvdbTried, stars, watchedAt, runtime, altTitles)
       VALUES (?, ?, ?, '2009', ?, 999, 1, 8, ?, 5400, '{"en":"wrong","orig":"神鎗手"}')`,
      [name, name, poster, tmdbId, watchedAt],
    );
  row('The Sniper', 17082, 'hk.jpg', '2024-01-05T12:00:00');
  row('Banana', 54551, 'banana2010.jpg', '2024-02-06T12:00:00');
  setMeta('libraryOwner', 'user');
}

beforeAll(() => {
  global.fetch = jest.fn(async (u: string) => ({
    url: u,
    text: async () => (u.includes('C5rm') ? '<body data-tmdb-id="1007523">' : '<body>'),
  })) as unknown as typeof fetch;
});

// A Letterboxd export is a ZIP; it is recognised by watched.csv beside ratings.csv.
const ZIP = zipSync({ 'watched.csv': strToU8(CSV), 'ratings.csv': strToU8('Date,Name,Year,Letterboxd URI,Rating\n') });
const reimport = () => importZipBytes(ZIP, () => {});
const rows = () =>
  db.getAllSync<{ name: string; tmdbId: number; poster: string | null; tvdbId: number | null; altTitles: string | null; stars: number; watchedAt: string; runtime: number | null }>(
    'SELECT name, tmdbId, poster, tvdbId, altTitles, stars, watchedAt, runtime FROM movies ORDER BY name',
  );

describe('re-importing the same Letterboxd file fixes an old import', () => {
  it('relinks both films, keeps every watch and rating, adds nothing', async () => {
    oldImport();
    await reimport();
    const [banana, sniper] = rows();
    expect(rows()).toHaveLength(2);
    expect(sniper).toMatchObject({ name: 'The Sniper', tmdbId: 1007523, stars: 8, watchedAt: '2024-01-05T12:00:00', tvdbId: null, altTitles: null, runtime: null });
    expect(sniper.poster).not.toBe('hk.jpg');
    expect(banana).toMatchObject({ name: 'Banana', tmdbId: 1006091, stars: 8, watchedAt: '2024-02-06T12:00:00', tvdbId: null });
  });

  it('is idempotent: a third import changes nothing', async () => {
    oldImport();
    await reimport();
    const once = rows();
    await reimport();
    expect(rows()).toEqual(once);
  });

  it('never overrides the user\'s own Fix match', async () => {
    oldImport();
    setMovieMatch('Banana', 54551, null, null);
    await reimport();
    expect(getMovie('Banana')?.tmdbId).toBe(54551);
  });
});

describe('Mark as… writes reach the row the key names', () => {
  beforeEach(() => {
    db.execSync('DELETE FROM movies;');
    db.runSync("INSERT INTO movies (name, originalName, watchedAt) VALUES ('Negative', 'Negative', '2024-01-01T10:00:00')");
    // a second film whose ORIGINAL title is the first one's key
    db.runSync("INSERT INTO movies (name, originalName, watchedAt) VALUES ('Negative (2017)', 'Negative', '2024-01-01T10:00:00')");
  });
  it('a changed date lands on one row, keeping its time', () => {
    setMovieWatchDate('Negative', '2023-05-04');
    expect(getMovie('Negative')?.watchedAt).toBe('2023-05-04T10:00:00');
    expect(db.getFirstSync<{ watchedAt: string }>("SELECT watchedAt FROM movies WHERE name = 'Negative (2017)'")?.watchedAt).toBe('2024-01-01T10:00:00');
  });
  it('a display title that is not the key matches nothing — which is why the screen sends the key', () => {
    setMovieWatchDate('الشريط', '2023-05-04');
    expect(getMovie('Negative')?.watchedAt).toBe('2024-01-01T10:00:00');
  });
  it('a rewatch counts once', () => {
    addMovieRewatch('Negative');
    expect(db.getAllSync<{ rewatchCount: number | null }>('SELECT rewatchCount FROM movies ORDER BY name').map((r) => r.rewatchCount)).toEqual([1, null]);
  });
});

describe('a cast tile with no TheTVDB id asks by name', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pickTvdbPerson } = require('@/pure') as typeof import('@/pure');
  it('one exact name, alias or translation opens that person', () => {
    expect(pickTvdbPerson([{ tvdb_id: '7', name: 'Saad Al Faraj' }, { tvdb_id: '8', name: 'Saad Al Farajallah' }], 'Saad Al-Faraj')).toBe(7);
    expect(pickTvdbPerson([{ tvdb_id: '9', name: 'سعد الفرج', aliases: ['Saad Alfaraj'], translations: { eng: 'Saad Al Faraj' } }], 'Saad Al Faraj')).toBe(9);
  });
  it('two people of that name, or none, is no answer', () => {
    expect(pickTvdbPerson([{ tvdb_id: '1', name: 'Ali Ahmed' }, { tvdb_id: '2', name: 'Ali Ahmed' }], 'Ali Ahmed')).toBeNull();
    expect(pickTvdbPerson([{ tvdb_id: '1', name: 'Ali Ahmed Saleh' }], 'Ali Ahmed')).toBeNull();
    expect(pickTvdbPerson([{ tvdb_id: '1', name: 'Ali' }], '')).toBeNull();
  });
});
