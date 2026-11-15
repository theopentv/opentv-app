/**
 * DISCOVER FILTERS AND HIDDEN GENRES (2.4.4, Henrike 15 Nov).
 *
 * "Trending this week" is the same list for everybody. Two things make it
 * yours without asking anybody but the catalogue: filters on the Discover page
 * (genre, years, country, original language) and, in Settings, genres that are
 * never suggested. Both go to TMDB, whose /discover takes every one of them
 * and whose rows carry their genre ids; TheTVDB's trending carries no genres.
 *
 * Pure: no network, no storage. `catalog.ts` asks, `discover-more.tsx` draws.
 */

/** One genre the person sees, and TMDB's ids for it on each side. TMDB's TV
 *  list folds some together ("Action & Adventure", "Sci-Fi & Fantasy"), so a
 *  key can share an id with another on the TV side. `raw` is the name
 *  `genreText` translates. */
export type GenreKey =
  | 'action'
  | 'adventure'
  | 'animation'
  | 'comedy'
  | 'crime'
  | 'documentary'
  | 'drama'
  | 'family'
  | 'fantasy'
  | 'history'
  | 'horror'
  | 'kids'
  | 'music'
  | 'mystery'
  | 'news'
  | 'reality'
  | 'romance'
  | 'scifi'
  | 'soap'
  | 'talk'
  | 'thriller'
  | 'war'
  | 'western';

export const GENRES: readonly { key: GenreKey; raw: string; movie: number[]; tv: number[] }[] = [
  { key: 'action', raw: 'Action', movie: [28], tv: [10759] },
  { key: 'adventure', raw: 'Adventure', movie: [12], tv: [10759] },
  { key: 'animation', raw: 'Animation', movie: [16], tv: [16] },
  { key: 'comedy', raw: 'Comedy', movie: [35], tv: [35] },
  { key: 'crime', raw: 'Crime', movie: [80], tv: [80] },
  { key: 'documentary', raw: 'Documentary', movie: [99], tv: [99] },
  { key: 'drama', raw: 'Drama', movie: [18], tv: [18] },
  { key: 'family', raw: 'Family', movie: [10751], tv: [10751] },
  { key: 'fantasy', raw: 'Fantasy', movie: [14], tv: [10765] },
  { key: 'history', raw: 'History', movie: [36], tv: [] },
  { key: 'horror', raw: 'Horror', movie: [27], tv: [] },
  { key: 'kids', raw: 'Kids', movie: [], tv: [10762] },
  { key: 'music', raw: 'Music', movie: [10402], tv: [] },
  { key: 'mystery', raw: 'Mystery', movie: [9648], tv: [9648] },
  { key: 'news', raw: 'News', movie: [], tv: [10763] },
  { key: 'reality', raw: 'Reality', movie: [], tv: [10764] },
  { key: 'romance', raw: 'Romance', movie: [10749], tv: [] },
  { key: 'scifi', raw: 'Science Fiction', movie: [878], tv: [10765] },
  { key: 'soap', raw: 'Soap', movie: [], tv: [10766] },
  { key: 'talk', raw: 'Talk Show', movie: [], tv: [10767] },
  { key: 'thriller', raw: 'Thriller', movie: [53], tv: [] },
  { key: 'war', raw: 'War', movie: [10752], tv: [10768] },
  { key: 'western', raw: 'Western', movie: [37], tv: [37] },
];

/** Meta key for the genres Settings hides from suggestions (comma list of `GenreKey`). */
export const HIDDEN_GENRES_KEY = 'hiddenGenres';

export type Kind = 'tv' | 'movie';

/** The genres that exist on this side: a filter for "Horror" on TV would match nothing. */
export const genresFor = (kind: Kind) => GENRES.filter((g) => g[kind].length > 0);

/** Year spans as chips: this year, then decades back to "before 1980". */
export type YearSpan = { key: string; from: number | null; to: number | null };

export function yearSpans(thisYear: number): YearSpan[] {
  return [
    { key: String(thisYear), from: thisYear, to: thisYear },
    { key: '2020s', from: 2020, to: 2029 },
    { key: '2010s', from: 2010, to: 2019 },
    { key: '2000s', from: 2000, to: 2009 },
    { key: '1990s', from: 1990, to: 1999 },
    { key: '1980s', from: 1980, to: 1989 },
    { key: 'older', from: null, to: 1979 },
  ];
}

/** The countries and languages most asked about. Named by `Intl.DisplayNames` in the reader's language. */
export const COUNTRIES = ['US', 'GB', 'KR', 'JP', 'IN', 'TR', 'ES', 'FR', 'DE', 'IT', 'BR', 'MX', 'CN', 'CA', 'AU', 'SE', 'DK', 'EG'] as const;
export const LANGUAGES = ['en', 'ko', 'ja', 'hi', 'es', 'fr', 'de', 'it', 'tr', 'pt', 'zh', 'ar', 'sv', 'da', 'pl'] as const;

export type DiscoverFilters = {
  genre: GenreKey | null;
  years: YearSpan | null;
  country: string | null;
  language: string | null;
};

export const NO_FILTERS: DiscoverFilters = { genre: null, years: null, country: null, language: null };

export const hasFilters = (f: DiscoverFilters): boolean => f.genre != null || f.years != null || f.country != null || f.language != null;

/** TMDB genre ids a hidden-genre list rules out on one side. */
export function hiddenIds(kind: Kind, hidden: readonly GenreKey[]): number[] {
  const ids = new Set<number>();
  for (const g of GENRES) if (hidden.includes(g.key)) for (const id of g[kind]) ids.add(id);
  return [...ids];
}

/** Whether a TMDB row survives the hidden genres. A row with no genres stays. */
export const passesHidden = (genreIds: readonly number[] | undefined, banned: readonly number[]): boolean =>
  !(genreIds ?? []).some((id) => banned.includes(id));

/**
 * The /discover path for a kind, the filters and the hidden genres. Sorted by
 * popularity with a floor of votes, so an empty page of unknowns does not
 * outrank what people are watching.
 */
export function discoverPath(kind: Kind, f: DiscoverFilters, hidden: readonly GenreKey[]): string {
  const q = new URLSearchParams();
  q.set('sort_by', 'popularity.desc');
  q.set('include_adult', 'false');
  q.set('vote_count.gte', '20');
  const g = f.genre ? GENRES.find((x) => x.key === f.genre) : null;
  // ',' is AND and '|' is OR in TMDB: one chip may stand for two ids on TV.
  if (g && g[kind].length) q.set('with_genres', g[kind].join('|'));
  const banned = hiddenIds(kind, hidden).filter((id) => !(g?.[kind] ?? []).includes(id));
  if (banned.length) q.set('without_genres', banned.join(','));
  const date = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
  if (f.years?.from != null) q.set(`${date}.gte`, `${f.years.from}-01-01`);
  if (f.years?.to != null) q.set(`${date}.lte`, `${f.years.to}-12-31`);
  if (f.country) q.set('with_origin_country', f.country);
  if (f.language) q.set('with_original_language', f.language);
  return `/discover/${kind}?${q.toString()}`;
}

/** Hidden genres as stored in `meta`: a comma list of keys, unknown ones dropped. */
export function parseHidden(raw: string | null | undefined): GenreKey[] {
  const known = new Set(GENRES.map((g) => g.key));
  return (raw ?? '').split(',').filter((k): k is GenreKey => known.has(k as GenreKey));
}
