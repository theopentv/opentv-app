/**
 * 2.4.8: a Letterboxd film is the film its Letterboxd page names. A Kuwaiti
 * film critic re-imported on 2.4.6 and "The Sniper" (2009, TMDB 1007523) was
 * still the Hong Kong one, "Banana" (2009, TMDB 1006091) still the 2010 one.
 * Real SQLite, the real importer, canned TMDB and Letterboxd answers.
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

// Live TMDB answers, 28 Nov 2026.
const sniper1952 = { id: 25551, title: 'The Sniper', release_date: '1952-05-09', vote_count: 86 };
const sniperHK = { id: 17082, title: 'The Sniper', original_title: '神鎗手', release_date: '2009-03-24', vote_count: 80, poster_path: '/hk.jpg' };
const sniperKW = { id: 1007523, title: 'The Sniper', original_title: 'القناص', release_date: '2009-10-20', vote_count: 2, poster_path: '/kw.jpg' };
const banana2010 = { id: 54551, title: 'Banana', release_date: '2010-12-13', vote_count: 316, poster_path: '/b10.jpg' };
const banana2009 = { id: 1006091, title: 'Banana', original_title: 'موز', release_date: '2009-11-20', vote_count: 0, poster_path: '/b09.jpg' };
const films = [sniper1952, sniperHK, sniperKW, banana2010, banana2009];

const asked: string[] = [];
jest.mock('@/tmdb', () => ({
  pool: async <T,>(items: T[], fn: (x: T) => Promise<unknown>) => {
    for (const x of items) await fn(x);
  },
  lookupWithRetry: async <T,>(items: T[], fn: (x: T) => Promise<unknown>) => {
    for (const x of items) await fn(x);
  },
  tmdb: async (path: string) => {
    asked.push(path);
    const film = /^\/movie\/(\d+)$/.exec(path);
    if (film) {
      const f = films.find((x) => x.id === Number(film[1]));
      if (!f) throw new Error('TMDB 404');
      return f;
    }
    // Page one holds ONE 2009 "The Sniper"; the Kuwaiti one is only in the dated search.
    if (path === '/search/movie?query=The%20Sniper&primary_release_year=2009') return { results: [sniperHK, sniperKW] };
    if (path.startsWith('/search/movie?query=The%20Sniper')) return { results: [sniper1952, sniperHK] };
    if (path === '/search/movie?query=Banana&primary_release_year=2009') return { results: [banana2009] };
    if (path.startsWith('/search/movie?query=Banana')) return { results: [banana2010] };
    return { results: [] };
  },
}));
jest.mock('@/tvdb', () => ({ tvdbFindMovie: async () => null, tvdbEpisodes: async () => [] }));

// eslint-disable-next-line import/first
import db, { deleteMovie, getMovie, setMeta, setMovieMatch } from '@/db';
// eslint-disable-next-line import/first
import { letterboxdRows, letterboxdTwinUris } from '@/foreign-import';
// eslint-disable-next-line import/first
import { importZipBytes } from '@/importer';
// eslint-disable-next-line import/first
import { letterboxdTmdbId } from '@/pure';
// eslint-disable-next-line import/first
import { strToU8, zipSync } from 'fflate';

/** Letterboxd's pages: a film page names its TMDB film; a diary entry does not. */
const PAGES: Record<string, { url: string; html: string }> = {
  'https://boxd.it/KWsn': { url: 'https://letterboxd.com/film/the-sniper-2009-1/', html: '<a href="https://www.themoviedb.org/movie/1007523/">' },
  'https://boxd.it/HKsn': { url: 'https://letterboxd.com/film/the-sniper-2009/', html: '<body data-tmdb-type="movie" data-tmdb-id="17082">' },
  'https://boxd.it/B09': { url: 'https://letterboxd.com/film/banana-2009/', html: '<body data-tmdb-id="1006091">' },
  'https://boxd.it/B10': { url: 'https://letterboxd.com/film/banana/', html: '<body data-tmdb-id="54551">' },
  // a diary entry: no id on it, one hop to the film page
  'https://boxd.it/dKW': { url: 'https://letterboxd.com/critic/film/the-sniper-2009-1/', html: '<body class="review">' },
  'https://letterboxd.com/film/the-sniper-2009-1/': { url: 'https://letterboxd.com/film/the-sniper-2009-1/', html: '<body data-tmdb-id="1007523">' },
};
let offline = false;
beforeAll(() => {
  global.fetch = jest.fn(async (u: string) => {
    if (offline) throw new TypeError('Network request failed');
    const p = PAGES[u];
    return { url: p?.url ?? u, text: async () => p?.html ?? '<body>' };
  }) as unknown as typeof fetch;
});

const zip = (watched: string[], diary: string[] = []) =>
  zipSync({
    'watched.csv': strToU8(['Date,Name,Year,Letterboxd URI', ...watched].join('\n')),
    'diary.csv': strToU8(['Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date', ...diary].join('\n')),
    'ratings.csv': strToU8('Date,Name,Year,Letterboxd URI,Rating\n'),
  });
const importFile = (bytes: Uint8Array, byHand = false) => importZipBytes(bytes, () => {}, undefined, byHand);
const row = (name: string, tmdbId: number, year: string) =>
  db.runSync("INSERT INTO movies (name, originalName, poster, year, tmdbId, stars, watchedAt) VALUES (?, ?, 'old.jpg', ?, ?, 8, '2024-01-05T12:00:00')", [name, name, year, tmdbId]);
const ids = () => db.getAllSync<{ name: string; tmdbId: number | null; year: string | null }>('SELECT name, tmdbId, year FROM movies ORDER BY name');

beforeEach(() => {
  offline = false;
  asked.length = 0;
  db.execSync("DELETE FROM movies; DELETE FROM meta WHERE key LIKE 'letterboxdTmdb:%' OR key LIKE 'movieFixed:%' OR key = 'deletedMovies';");
  setMeta('libraryOwner', 'user');
});

describe('the Letterboxd page names the film', () => {
  it('The Sniper: Hong Kong on page one, Kuwaiti only in the dated search, the link says 1007523', async () => {
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(getMovie('The Sniper')).toMatchObject({ tmdbId: 1007523 });
  });

  it('Banana: an old wrong row (2010) is corrected to 1006091, with the file\'s year', async () => {
    row('Banana', 54551, '2010');
    await importFile(zip(['2024-02-06,Banana,2009,https://boxd.it/B09']));
    expect(ids()).toEqual([{ name: 'Banana', tmdbId: 1006091, year: '2009' }]);
  });

  it('a diary link reaches the film through its film page', async () => {
    await importFile(zip([], ['2024-01-05,The Sniper,2009,https://boxd.it/dKW,4,No,,2024-01-05']));
    expect(getMovie('The Sniper')).toMatchObject({ tmdbId: 1007523 });
  });

  it('a re-import asks Letterboxd nothing (cached per link)', async () => {
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    (global.fetch as jest.Mock).mockClear();
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(global.fetch).not.toHaveBeenCalled();
    expect(getMovie('The Sniper')).toMatchObject({ tmdbId: 1007523 });
  });
});

describe('without the page', () => {
  it('the title search still asks the dated search when page one has that year', async () => {
    offline = true;
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(asked).toContain('/search/movie?query=The%20Sniper&primary_release_year=2009');
  });

  it('a most-voted guess is not sure: it never replaces a film already linked', async () => {
    offline = true;
    row('The Sniper', 1007523, '2009');
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(getMovie('The Sniper')?.tmdbId).toBe(1007523);
  });
});

describe('re-import repairs, but never a hand-picked film', () => {
  it('relinks a wrong row', async () => {
    row('The Sniper', 17082, '2009');
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(getMovie('The Sniper')?.tmdbId).toBe(1007523);
  });

  it('leaves a Fix match alone', async () => {
    row('The Sniper', 17082, '2009');
    setMovieMatch('The Sniper', 17082, null, null);
    await importFile(zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn']));
    expect(getMovie('The Sniper')?.tmdbId).toBe(17082);
  });
});

describe('two films with one name in one file are two films', () => {
  it('two "Banana"s, 2009 and 2010: two rows, each its own film', async () => {
    await importFile(zip(['2024-02-06,Banana,2009,https://boxd.it/B09', '2024-03-06,Banana,2010,https://boxd.it/B10']));
    expect(ids()).toEqual([
      { name: 'Banana', tmdbId: 1006091, year: '2009' },
      { name: 'Banana (2010)', tmdbId: 54551, year: '2010' },
    ]);
  });

  it('two 2009 "The Sniper"s: told apart by their links, the diary entry follows its film', async () => {
    await importFile(
      zip(
        ['2024-01-05,The Sniper,2009,https://boxd.it/HKsn', '2024-01-06,The Sniper,2009,https://boxd.it/KWsn'],
        ['2024-01-06,The Sniper,2009,https://boxd.it/dKW,4,No,,2024-01-06'],
      ),
    );
    expect(ids().map((r) => [r.name, r.tmdbId])).toEqual([
      ['The Sniper', 1007523],
      ['The Sniper (2009)', 17082],
    ]);
  });

  it('only names that may be twins are resolved up front', () => {
    const csv = (rows: string[][]) => rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h, r[i]])));
    const files = {
      'watched.csv': csv([
        ['Date', 'Name', 'Year', 'Letterboxd URI'],
        ['2024-01-01', 'Banana', '2009', 'https://boxd.it/B09'],
        ['2024-01-01', 'Banana', '2010', 'https://boxd.it/B10'],
        ['2024-01-01', 'Heat', '1995', 'https://boxd.it/heat'],
      ]),
    };
    expect(letterboxdTwinUris(files).sort()).toEqual(['https://boxd.it/B09', 'https://boxd.it/B10']);
    // offline, a different year is still a different film
    expect(letterboxdRows(files).movieRows.map((r) => r.movie_name)).toEqual(['Banana', 'Banana (2010)', 'Heat']);
    expect(letterboxdRows(files).movieLetterboxd).toContainEqual({ name: 'Banana (2010)', uri: 'https://boxd.it/B10', title: 'Banana' });
  });
});

describe('a series page is not a film', () => {
  it('a themoviedb.org/tv link answers null, whatever data-tmdb-id says', () => {
    expect(letterboxdTmdbId('<body data-tmdb-type="movie" data-tmdb-id="331214"><a href="https://www.themoviedb.org/tv/4613/">')).toBeNull();
    expect(letterboxdTmdbId('<a href="https://www.themoviedb.org/movie/1007523/">')).toBe(1007523);
  });
});

/*
 * 3 Dec 2026, the same critic on 2.5.0: 92 watched films in the file, 90 in the
 * library, every re-import. He had deleted the two wrong films ("The Sniper",
 * "Banana") back when they were the wrong ones, and the deleted list, which
 * exists to stop a SILENT repair bringing films back, was refusing the file he
 * picked himself.
 */
describe('a film deleted in the app and then imported again by hand', () => {
  const file = () => zip(['2024-01-05,The Sniper,2009,https://boxd.it/KWsn', '2024-02-06,Banana,2009,https://boxd.it/B09']);
  it('comes back, and stays back', async () => {
    await importFile(file(), true);
    deleteMovie('The Sniper');
    const r = await importFile(file(), true);
    expect(getMovie('The Sniper')).toMatchObject({ tmdbId: 1007523 });
    expect(r.movieAudit).toMatchObject({ rowsInExport: 2, imported: 2 });
    // the next silent repair must not lose it again
    await importFile(file());
    expect(getMovie('The Sniper')).toMatchObject({ tmdbId: 1007523 });
  });
  it('a silent repair still leaves it deleted', async () => {
    await importFile(file(), true);
    deleteMovie('The Sniper');
    await importFile(file());
    expect(getMovie('The Sniper')).toBeNull();
  });
});
