import { letterboxdImportRows, letterboxdRows } from '@/foreign-import';
import { dominantTmdbMovie, letterboxdFilmUrl, letterboxdTmdbId, mergeSearchFallback, pickTmdbMovieResult, resolveMovieRow, tmdbMovieCandidates } from '@/pure';

// Live TMDB answers, 24 Nov 2026 (a podcaster in Oman, Letterboxd import).
const sniperHK = { id: 17082, title: 'The Sniper', original_title: '神鎗手', release_date: '2009-03-24', vote_count: 80 };
const sniperCN = { id: 654853, title: 'The Sniper', original_title: '火线追凶之绝命狙击', release_date: '2009-07-09', vote_count: 2 };
const sniperAR = { id: 1007523, title: 'The Sniper', original_title: 'القناص', release_date: '2009-10-20', vote_count: 2 };
const sniper1952 = { id: 25551, title: 'The Sniper', release_date: '1952-05-09', vote_count: 86 };
const banana2010 = { id: 54551, title: 'Banana', release_date: '2010-12-13', vote_count: 315 };
const banana2009 = { id: 1006091, title: 'Banana', original_title: 'موز', release_date: '2009-11-20', vote_count: 0 };

describe('Case A: two films, one title, one year', () => {
  it('is no answer, not the most-voted', () => {
    expect(pickTmdbMovieResult([sniper1952, sniperHK, sniperCN, sniperAR], 'The Sniper', '2009')).toBeNull();
    expect(tmdbMovieCandidates([sniper1952, sniperHK, sniperCN, sniperAR], 'The Sniper', '2009').hits.map((h) => h.id)).toEqual([17082, 654853, 1007523]);
  });
  it('without a link, the most-voted only when it dominates', () => {
    const venom = { id: 335983, title: 'Venom', release_date: '2018-10-03', vote_count: 16000 };
    const short = { id: 1, title: 'Venom', release_date: '2018-05-01', vote_count: 3 };
    expect(dominantTmdbMovie([short, venom])?.id).toBe(335983);
    expect(dominantTmdbMovie([venom, { ...short, vote_count: 0 }])?.id).toBe(335983);
    expect(dominantTmdbMovie([sniperCN, sniperAR])).toBeNull(); // 2 vs 2
    expect(dominantTmdbMovie([{ ...sniperHK, vote_count: 15 }, { ...sniperAR, vote_count: 0 }])).toBeNull(); // under 20
    expect(dominantTmdbMovie([sniperHK, { ...sniperAR, vote_count: 9 }])).toBeNull(); // under 10x
  });
  it('one exact year beats others only ±1', () => {
    expect(pickTmdbMovieResult([sniperHK, { ...sniperAR, release_date: '2010-01-01' }], 'The Sniper', '2009')?.id).toBe(17082);
  });
  it('no year: the most-voted, as before', () => {
    expect(pickTmdbMovieResult([sniperHK, sniper1952], 'The Sniper', null)?.id).toBe(25551);
  });
  it('the Letterboxd page names the film', () => {
    expect(letterboxdTmdbId('<body class="film" data-tmdb-type="movie" data-tmdb-id="1007523">')).toBe(1007523);
    expect(letterboxdTmdbId('<body class="review">')).toBeNull();
    expect(letterboxdFilmUrl('https://letterboxd.com/someone/film/the-sniper-2009-1/')).toBe('https://letterboxd.com/film/the-sniper-2009-1/');
    expect(letterboxdFilmUrl('https://letterboxd.com/film/the-sniper-2009-1/')).toBe('https://letterboxd.com/film/the-sniper-2009-1/');
    expect(letterboxdFilmUrl('https://boxd.it/C5rm')).toBeNull();
  });
  it('the export carries each film\'s link, watched.csv first', () => {
    const rows = letterboxdRows({
      'diary.csv': [{ Name: 'The Sniper', Year: '2009', 'Letterboxd URI': 'https://boxd.it/diary1', 'Watched Date': '2024-01-01' }],
      'watched.csv': [{ Name: 'The Sniper', Year: '2009', 'Letterboxd URI': 'https://boxd.it/C5rm', Date: '2024-01-01' }],
    });
    expect(rows.movieLetterboxd).toEqual([{ name: 'The Sniper', uri: 'https://boxd.it/C5rm' }]);
    expect(letterboxdImportRows([{ Title: 'The Sniper', Year: '2009', LetterboxdURI: 'https://boxd.it/C5rm' }]).movieLetterboxd).toEqual([
      { name: 'The Sniper', uri: 'https://boxd.it/C5rm' },
    ]);
  });
});

describe('Case B: an exact year beats ±1', () => {
  it('±1 only when nothing has that year', () => {
    expect(tmdbMovieCandidates([banana2010], 'Banana', '2009')).toEqual({ hits: [banana2010], sameYear: false });
    // the plain page plus the dated search: the 2009 film wins
    expect(pickTmdbMovieResult([banana2009, banana2010], 'Banana', '2009')?.id).toBe(1006091);
  });
  it('one film in both searches is one candidate', () => {
    expect(pickTmdbMovieResult([banana2009, banana2010, banana2009], 'Banana', '2009')?.id).toBe(1006091);
  });
});

describe('Case C: search "الشريط" opened the American "Negative"', () => {
  it('a different real TMDB id is a different film, whatever the name and year', () => {
    const american = { tmdbId: 452410, name: 'Negative', year: '2017' };
    expect(resolveMovieRow({ tmdbId: 1007551, name: 'Negative', year: '2017' }, [american])).toBeNull();
    expect(resolveMovieRow({ tmdbId: null, name: 'Negative', year: '2017' }, [american])).toBe(american);
  });
  it('search keeps two same-titled, same-year films with different ids', () => {
    const tvdb = { kind: 'movie' as const, title: 'Negative', sub: '2017', tmdbId: 452410 };
    const kuwaiti = { kind: 'movie' as const, title: 'Negative', sub: '2017', tmdbId: 1007551 };
    expect(mergeSearchFallback([tvdb], [kuwaiti])).toEqual([tvdb, kuwaiti]);
    expect(mergeSearchFallback([tvdb], [{ ...kuwaiti, tmdbId: 452410 }])).toEqual([tvdb]);
    expect(mergeSearchFallback([{ ...tvdb, tmdbId: null }], [kuwaiti])).toEqual([{ ...tvdb, tmdbId: null }]);
  });
});
