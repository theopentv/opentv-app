/**
 * Dependency-free helpers — no native/RN imports, so they're unit-testable in
 * plain Node. The app modules (update-gate, importer, db, tvdb) call into these
 * for the tricky bits (version compare, list naming/merge, movie matching,
 * import diagnostics) so that logic has real test coverage.
 */

// Also dependency-free: a film's rating out of ten (2.0.0, half stars).
import { ratingFromTen } from '@/star-rating';

/*
 * THE TV TIME EXPORT ITSELF IS READ BY `packages/tvtime-export`, a standalone
 * MPL-2.0 package other tracker apps may use (2.0.0 plan item 16). These four
 * lived here first and are re-exported so every existing caller and test keeps
 * importing them from `@/pure`.
 */
export {
  commentText,
  disambiguatedMovieName,
  parseCsv,
  tvtimeSignIn,
  type TvTimeProvider,
  type TvTimeSignIn,
} from '../packages/tvtime-export/src';

/** true when a < b, comparing dotted numeric versions ("1.2" < "1.10"). */
export function olderThan(a: string, b: string): boolean {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Placeholder name for a TV Time private list (its real name is gone). */
export function listPlaceholderName(createdAt: string): string {
  const d = new Date(createdAt);
  return isNaN(d.getTime()) ? 'Untitled list' : `Untitled · ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Disambiguate a list name against names already used (case-insensitive),
 *  appending " (2)", " (3)" … Mutates and returns the used-set. */
export function uniqueListName(base: string, used: Set<string>): string {
  let nm = base;
  let i = 2;
  while (used.has(nm.toLowerCase())) nm = `${base} (${i++})`;
  used.add(nm.toLowerCase());
  return nm;
}

export type ListLike = { name: string; userCreated?: boolean; order?: number };

/** Merge freshly-imported lists with the user's edits: drop imported lists the
 *  user renamed/deleted (tombstones) or that collide with a user list, keep the
 *  user's own lists first. Pure core of db.mergeImportedCustomLists. */
export function mergeCustomLists<T extends ListLike>(
  imported: T[],
  userLists: T[],
  tombstones: string[],
  // A MERGE ADDS, IT DOES NOT REPLACE. Lists an earlier import brought, kept
  // when this import has none of that name — a Simkl file carries no lists, and
  // importing it on top of TV Time used to leave the Lists tab empty.
  earlierImported: T[] = [],
): T[] {
  const userNames = new Set(userLists.map((l) => l.name.toLowerCase()));
  const tomb = new Set(tombstones.map((n) => n.toLowerCase()));
  const newNames = new Set(imported.map((l) => l.name.toLowerCase()));
  imported = [...imported, ...earlierImported.filter((l) => !newNames.has(l.name.toLowerCase()))];
  const keptImported = imported.filter(
    (l) => !tomb.has(l.name.toLowerCase()) && !userNames.has(l.name.toLowerCase()),
  );
  // AN ARRANGEMENT MUST SURVIVE A RE-IMPORT. This rebuilds the array from the
  // ZIP, so before `order` existed a user who rearranged their IMPORTED lists —
  // the common case, since the export carries no order of its own (TV Time's own
  // `ordering` column is 0 on every row) — had the arrangement thrown away on
  // the next REPAIR_REV bump. Anything the user has placed keeps its number and
  // sorts by it; lists that have never been placed keep the old behaviour of
  // user-first, then imported.
  const merged = [...userLists, ...keptImported];
  return merged.every((l) => l.order == null)
    ? merged
    : merged
        .map((l, i) => ({ l, i }))
        // An unplaced list sorts after every placed one rather than jumping to
        // the front on a 0 default.
        .sort((a, b) => (a.l.order ?? Number.MAX_SAFE_INTEGER) - (b.l.order ?? Number.MAX_SAFE_INTEGER) || a.i - b.i)
        .map(({ l }) => l);
}

/** Renumber an arrangement 0..n-1 so the stored order never drifts or leaves
 *  gaps — the numbers are re-stamped on every write, so a delete closes up
 *  behind itself and a create lands where the array put it. */
export function renumberLists<T extends ListLike>(lists: readonly T[]): T[] {
  return lists.map((l, i) => ({ ...l, order: i }));
}

export type MovieCandidate = { name?: string | null; year?: string | null };

/**
 * Pick a movie from search results, using the date it was watched to break ties.
 *
 * TV Time's export gives a movie NAME and nothing else — no id, no year — so
 * generic titles are hopeless on name alone: "Superman" returns 1978, 1987,
 * 1997, 2948 and 2025; "Frozen" returns six. The old rule refused anything
 * ambiguous, which left roughly a quarter of a real library unmatched (23% of
 * a 30-film sample, verified against a tester's export).
 *
 * The watch date resolves it. You cannot watch a film before it exists, so
 * anything released after the watch is out; among what remains the most recent
 * release is overwhelmingly the one people mean — someone watching "Ghostbusters"
 * in 2020 usually means the recent one.
 *
 * "Overwhelmingly" is not "always", so a tie broken this way is returned with
 * `guessed: true`. Callers surface those for review rather than presenting a
 * guess as fact.
 */
export function pickMovieMatch<T extends MovieCandidate>(
  candidates: T[],
  name: string,
  watchedYear: number | null,
): { hit: T; guessed: boolean } | null {
  // Unicode-aware: a-z0-9 alone stripped every Arabic/CJK letter, so a title
  // like "موز والقناص" collapsed to "" and matched any other non-Latin title.
  // Same folding as tmdbMovieCandidates (Arabic diacritics + letter variants).
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ًͯ-ٰ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .trim();
  const target = norm(name);
  const exact = candidates.filter((c) => norm(c.name ?? '') === target);
  if (exact.length === 0) return null;
  if (exact.length === 1) return { hit: exact[0], guessed: false };

  const yearOf = (c: T) => {
    const y = Number((c.year ?? '').slice(0, 4));
    return Number.isFinite(y) && y > 1800 ? y : null;
  };
  const dated = exact.filter((c) => yearOf(c) != null);
  // released by the time it was watched
  const plausible = watchedYear ? dated.filter((c) => (yearOf(c) as number) <= watchedYear) : dated;

  // the watch date rules out everything but one — that is evidence, not a guess
  if (plausible.length === 1) return { hit: plausible[0], guessed: false };
  const pool = plausible.length > 0 ? plausible : dated.length > 0 ? dated : exact;
  const best = pool.reduce((a, b) => ((yearOf(b) ?? 0) > (yearOf(a) ?? 0) ? b : a));
  return { hit: best, guessed: true };
}

export type TmdbMovieResult = { id: number; title?: string; original_title?: string; poster_path?: string; release_date?: string; vote_count?: number };

/**
 * Every confident TMDB candidate for a film known by NAME (and maybe a year).
 *
 * Same title or original title once case, accents, Arabic diacritics/letter
 * variants and punctuation are ignored, most-voted first.
 *
 * WITH A YEAR, THAT YEAR FIRST, then ±1 only when nothing has that year (a
 * festival premiere and a release can straddle New Year). "Hope" (2026) must
 * never become the better-known "Hope" (2013), and the Arabic "Banana" (2009)
 * must not become the 2010 "Banana" just because that one is on page one
 * (Oman, 24 Nov). `sameYear` says which tier the hits came from.
 */
export function tmdbMovieCandidates<T extends TmdbMovieResult>(results: readonly T[], name: string, year: string | null | undefined): { hits: T[]; sameYear: boolean } {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f\u064b-\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const want = norm(name);
  // One film can come back from both the plain and the dated search.
  const unique = results.filter((x, i) => results.findIndex((r) => r.id === x.id) === i);
  const sorted = (xs: T[]) => [...xs].sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
  const exact = unique.filter((x) => norm(x.title || '') === want || norm(x.original_title || '') === want);
  const y = Number((year ?? '').slice(0, 4));
  if (!(y > 1800)) return { hits: sorted(exact), sameYear: false };
  const yearOf = (x: T) => Number((x.release_date || '').slice(0, 4));
  const same = exact.filter((x) => yearOf(x) === y);
  if (same.length) return { hits: sorted(same), sameYear: true };
  const near = exact.filter((x) => Math.abs(yearOf(x) - y) === 1);
  if (near.length) return { hits: sorted(near), sameYear: false };
  /*
   * THE TITLE WITHOUT ITS SUBTITLE (2.4.1). Letterboxd writes "Glass Onion";
   * TMDB's title is "Glass Onion: A Knives Out Mystery". Only with the year,
   * and only the SAME year: the name alone is how a different film gets the
   * poster.
   */
  const sub = unique.filter(
    (x) => yearOf(x) === y && norm(x.title || '').startsWith(`${want} `) && /[:\-–(]/.test((x.title || '').slice(name.trim().length, name.trim().length + 3)),
  );
  return { hits: sorted(sub), sameYear: sub.length > 0 };
}

/**
 * The importer's TMDB pick: the one candidate above, or null. A wrong match is
 * worse than none: unmatched films still import bare and get reported.
 *
 * WITH A YEAR, TWO CANDIDATES IS NO ANSWER (2.4.5). "The Sniper" (2009) is a
 * Hong Kong film with 80 votes and an Omani-reported Arabic one with 2; the
 * most-voted always won. No year known: the most-voted, as before.
 */
export function pickTmdbMovieResult<T extends TmdbMovieResult>(results: readonly T[], name: string, year: string | null | undefined): T | null {
  const { hits } = tmdbMovieCandidates(results, name, year);
  if (hits.length > 1 && Number((year ?? '').slice(0, 4)) > 1800) return null;
  return hits[0] ?? null;
}

/**
 * The tie's most-voted film when it DOMINATES: 20+ votes and ten times the
 * runner-up's (0 counts as 1), else null (2.4.5). A TV Time "Venom" (2018)
 * beside a 3-vote short is still Venom; two films of 2 votes are a guess.
 */
export function dominantTmdbMovie<T extends TmdbMovieResult>(hits: readonly T[]): T | null {
  const [top, next] = [...hits].sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
  if (!top) return null;
  const v = top.vote_count ?? 0;
  return !next || (v >= 20 && v >= 10 * Math.max(1, next.vote_count ?? 0)) ? top : null;
}

/**
 * The TMDB id on a Letterboxd film page (`data-tmdb-id="17082"`), or null.
 *
 * A SERIES PAGE IS NOT A FILM (2.4.8). Letterboxd lists series too, and their
 * pages still say `data-tmdb-type="movie"` with an id that is not the series
 * ("Band of Brothers": 331214, a film id TMDB does not have; its link is
 * themoviedb.org/tv/4613). Since the page is now trusted for every film, the
 * page's own TMDB link decides: a /tv/ link is no film id at all.
 */
export function letterboxdTmdbId(html: string): number | null {
  const link = /themoviedb\.org\/(movie|tv)\/(\d+)/.exec(html);
  if (link?.[1] === 'tv') return null;
  const id = Number(link?.[2] ?? (/data-tmdb-id="(\d+)"/.exec(html) ?? [])[1]);
  return id > 0 ? id : null;
}

/** A diary entry's page (letterboxd.com/<user>/film/<slug>/) → the film's own page. */
export function letterboxdFilmUrl(url: string): string | null {
  const slug = (/letterboxd\.com\/(?:[^/]+\/)?film\/([^/?#]+)/.exec(url) ?? [])[1];
  return slug ? `https://letterboxd.com/film/${slug}/` : null;
}

/** "Black Mirror: Nosedive" → { show: 'Black Mirror', episode: 'Nosedive' }; null without a colon (2.4.1). */
export function splitEpisodeTitle(name: string): { show: string; episode: string } | null {
  const i = name.indexOf(': ');
  if (i <= 0) return null;
  const show = name.slice(0, i).trim();
  const episode = name.slice(i + 2).trim();
  return show && episode ? { show, episode } : null;
}

/** The episode titled exactly so (case and punctuation aside): a regular one first, else a special; or null. */
export function findEpisodeByTitle<T extends { seasonNumber: number; number: number; name: string | null }>(eps: readonly T[], title: string): T | null {
  const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const want = norm(title);
  const hit = (e: T) => e.name != null && norm(e.name) === want;
  // A regular episode first; a special only when nothing regular has the name
  // ("Downton Abbey: A Journey to the Highlands" is a Christmas special).
  return eps.find((e) => e.seasonNumber > 0 && hit(e)) ?? eps.find((e) => e.seasonNumber === 0 && hit(e)) ?? null;
}

/** A title as TMDB's search wants it: curly quotes straightened ("Amy’s Demon" finds nothing). */
export function searchableTitle(name: string): string {
  return name.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').trim();
}

/**
 * The same title, forgivingly: case, accents, punctuation and "&"/"and"
 * aside. NOT doubled letters: that made "Drunken Master II" equal "III".
 */
export function sameTitleLoose(a: string, b: string): boolean {
  const n = (s: string) =>
    s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
  const x = n(a);
  return x.length > 0 && x === n(b);
}

/**
 * The exact title up to three years away, when nothing within one matched
 * (2.4.1): Letterboxd dates a film by its festival year, TMDB by its release
 * ("Prozac Nation" 2001 / 2003). Most-voted first. Never on the title alone.
 */
export function pickTmdbMovieResultLoose<T extends TmdbMovieResult>(results: readonly T[], name: string, year: string | null | undefined): T | null {
  const y = Number((year ?? '').slice(0, 4));
  if (!(y > 1800)) return null;
  const want = searchableTitle(name);
  const ok = results.filter(
    (x) =>
      (sameTitleLoose(x.title || '', want) || sameTitleLoose(x.original_title || '', want)) &&
      Math.abs(Number((x.release_date || '').slice(0, 4)) - y) <= 3,
  );
  return [...ok].sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))[0] ?? null;
}

/** A TMDB series with exactly this name that started in exactly this year — or null (2.4.1). */
export function pickTmdbSeriesResult<T extends { name?: string; original_name?: string; first_air_date?: string }>(
  results: readonly T[],
  name: string,
  year: string,
): T | null {
  const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const want = norm(searchableTitle(name));
  const y = year.slice(0, 4);
  return (
    results.find(
      (x) => (x.first_air_date || '').slice(0, 4) === y && (norm(x.name || '') === want || norm(x.original_name || '') === want),
    ) ?? null
  );
}

/** Human-readable list of the CSVs found inside a ZIP — for the "imported 0"
 *  error so the user (and us) can see what the file actually contained. */
export function foundCsvsMessage(fileKeys: string[]): string {
  const csvKeys = fileKeys.filter((k) => k.endsWith('.csv') && !k.includes('__MACOSX'));
  const names = csvKeys.map((k) => k.split('/').pop()).slice(0, 12);
  return names.length
    ? `Files found: ${names.join(', ')}${csvKeys.length > 12 ? ', …' : ''}.`
    : 'No CSV files were found in this file.';
}

/**
 * Settings → Backup → "Backup as JSON" (`exportAll`): a raw table dump, `app`
 * first. NOT an import format — it carries no comments, lists or votes, and its
 * `meta` holds this device's sync identity and tokens, which must never land on
 * another phone. Recognised so the importer can say so, instead of "no CSV".
 * Only the head is read; Trakt and Simkl exports are JSON too and never start so.
 */
/** Thrown when a file yields no shows, episodes or films; `import.tsx` shows
 *  `import.nothingRead` in the reader's language. It used to be an English
 *  sentence naming TV Time, whatever app the file came from. */
export const NOTHING_READ = 'opentv:nothing-read';

/** Simkl's CSV backup: one row per title with only the LAST episode watched,
 *  so it cannot rebuild a history; its Title/Year/Rating columns made the
 *  Letterboxd reader take every show for a film. Recognised by its first
 *  column and refused with `import.simklCsv`, which points at the ZIP. */
export const SIMKL_CSV = 'opentv:simkl-csv';
export function isSimklCsv(head: string): boolean {
  return /^\uFEFF?\s*"?SIMKL_ID"?\s*,/i.test(head);
}

/** Thrown by the importer for it; `import.tsx` shows `import.jsonBackup`. */
export const RAW_JSON_BACKUP = 'opentv:raw-json-backup';
export function isRawJsonBackup(head: string): boolean {
  return /^\s*\{\s*"app"\s*:\s*"OpenTV"\s*,\s*"format"\s*:/.test(head);
}

/**
 * Field ownership between the two metadata databases.
 *
 * Structure (seasons, episode numbers, titles, air dates) always comes from
 * TheTVDB and is never merged — TV Time's export uses TheTVDB's numbering, so
 * anything else puts watches on the wrong episodes. These helpers cover
 * everything else: TMDB's value when it has one, TheTVDB's otherwise. Per
 * field, not all-or-nothing, so a show TMDB never matched still renders a
 * complete header instead of a half-empty one.
 */

/** TMDB returns '' and [] where it means "nothing", so a plain null check is
 *  not enough. 0 counts as present — a rating of 0 is a real value. */
export function hasValue(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export function preferred<T>(primary: T | null | undefined, fallback: T | null | undefined): T | null {
  if (hasValue(primary)) return primary as T;
  if (hasValue(fallback)) return fallback as T;
  return null;
}

/** Merge the listed keys, TMDB first. Keys neither side has are omitted
 *  entirely rather than set to null, so a caller spreading the result cannot
 *  blank out a value that was already there. */
export function mergeEnrichment<T extends object>(
  tmdb: Partial<T>,
  tvdb: Partial<T>,
  keys: (keyof T)[],
): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) {
    const v = preferred(tmdb[k], tvdb[k]);
    if (v !== null) out[k] = v;
  }
  return out;
}

/**
 * Is a watch row from TV Time's LEGACY tracking file stale?
 *
 * The export ships two tracking files. `tracking-prod-records-v2.csv` is the
 * current one and carries almost everything; `tracking-prod-records.csv` is
 * the 2021-era original. When TV Time migrated a user forward, their real
 * history moved to v2 — so a show whose ONLY episode evidence is a v1 row was
 * dropped by TV Time itself, and resurrecting it invents history.
 *
 * Verified on a real export: exactly two shows had v1-only rows — Haikyu!! and
 * Madan Senki Ryukendo, one `fill-previous` row each, logged seconds after the
 * show was followed in 2021 and absent from all 1,095 v2 rows. Other TV Time
 * importers show neither show; OpenTV resurrected both.
 *
 * Guarded on the export as a whole: if v2 carries no episodes at all, this is
 * simply an old export and v1 is the only record there is — trust it entirely.
 */
export function v1WatchIsStale(showHasV2Episodes: boolean, exportHasV2Episodes: boolean): boolean {
  if (!exportHasV2Episodes) return false; // v1 is all we have; it is the truth
  return !showHasV2Episodes;
}

/**
 * Should a show's missing episodes be rebuilt from TV Time's counter?
 *
 * TV Time ships two disagreeing counters. `nb_episodes_seen` is the one the
 * rebuild sizes itself from, and it is demonstrably unreliable: in a real
 * export, Haikyu!! carries nb_episodes_seen 84 against a single watch row for
 * S01E01 logged four minutes after the account was created. Trusting it
 * fabricated 83 episodes of a show that had never been watched.
 *
 * The v1 `count-watch-episode-series` row is the cross-check. When it AGREES
 * with the rows the export actually lists, that record is complete and the
 * inflated counter must be ignored. It undercounts badly on large libraries
 * (16 against 64 real rows for one show), so it may only ever VETO a rebuild,
 * never size one.
 *
 * This decides whether rows get written AND, on a merge re-import, whether
 * previously-fabricated rows get deleted — so it is the rule that governs
 * whether a user's history changes.
 */
export function shouldBulkFill(
  explicitRows: number,
  episodesSeen: number,
  corroboratedWatchCount: number | null | undefined,
): boolean {
  // a real row history is never topped up — the surplus there is rewatch
  // inflation, and filling from it invents watches the user never made
  if (explicitRows > 2) return false;
  if (episodesSeen < explicitRows + 8) return false;
  // the export's own watch count matches what it listed: nothing is missing
  if (corroboratedWatchCount != null && corroboratedWatchCount <= explicitRows) return false;
  return true;
}

/**
 * TheTVDB artwork, as a URL you can actually load.
 *
 * The v4 API is inconsistent about this: `/series/{id}/extended` and the
 * untranslated episode lists return absolute URLs, but the TRANSLATED episode
 * endpoints (`/episodes/default/eng`, which is what we use so anime titles
 * come back in English) return bare paths like
 * `/banners/v4/episode/.../screencap/x.jpg`. Passing one of those to an image
 * component renders nothing, silently.
 *
 * Anything already absolute — TheTVDB's own or TMDB's — is left untouched.
 */
export function artworkUrl(path: string | null | undefined): string | null {
  const p = (path ?? '').trim();
  if (!p) return null;
  if (p.startsWith('http://') || p.startsWith('https://')) return p;
  return `https://artworks.thetvdb.com/${p.replace(/^\/+/, '')}`;
}

/**
 * Movie identity across TV Time's two spellings of the same film.
 *
 * `movies.name` is the primary key, and an import can produce BOTH
 * "Dune (2021)" (the watched row, originalName "Dune") and a bare "Dune" from
 * the watchlist. They are one film, so the grid showed the unwatched copy
 * while opening it resolved to the watched one.
 *
 * The trailing year is the only thing separating them — and the only thing
 * separating a genuine remake, so it decides both ways.
 */
export function movieBaseName(name: string): string {
  return name
    .replace(/\s*\((\d{4})\)\s*$/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** The film's year: the stored column if there is one, else a "(YYYY)" suffix
 *  on the title. null when neither says. */
export function movieYearOf(name: string, year?: string | null): string | null {
  const col = (year ?? '').trim();
  if (/^\d{4}$/.test(col)) return col;
  const m = /\((\d{4})\)\s*$/.exec(name);
  return m ? m[1] : null;
}

export type MovieIdent = { name: string; year?: string | null };

/**
 * Whether two rows are the same film and may be folded together.
 *
 * Same base title, and years that don't contradict — one side missing a year
 * still folds ("Dune" into "Dune (2021)"), two different years never do
 * ("Dune (1984)" vs "Dune (2021)"). Same rule that stopped the show deduper
 * eating remakes.
 */
/** One film under two titles: the same real TMDB id. 0 means unknown, never a match. */
export function sameFilmById(a: { tmdbId: number | null }, b: { tmdbId: number | null }): boolean {
  return !!a.tmdbId && a.tmdbId === b.tmdbId;
}

export function canFoldMovie(a: MovieIdent, b: MovieIdent): boolean {
  if (movieBaseName(a.name) !== movieBaseName(b.name)) return false;
  const ya = movieYearOf(a.name, a.year);
  const yb = movieYearOf(b.name, b.year);
  return ya == null || yb == null || ya === yb;
}

/** What an unaired episode's countdown says, as a key and a count. */
export type AirIn = { key: 'airIn.days' | 'airIn.months' | 'airIn.years'; count: number };

/**
 * How long until an episode or film lands — as a key and a count, never a
 * formatted string.
 *
 * A KEY, NOT A SENTENCE, for the same reason `relativeTime` returns one: this
 * used to build `in ${days} days` in English and hand it straight to a <Text>,
 * so every Arabic, French, Italian, Spanish and Portuguese user read the one
 * English phrase on the screen. Six locales, and this function was deciding
 * grammar for all of them.
 *
 * UNDER 100 DAYS IS A BARE NUMBER. `airIn.days` is literally "{{count}}", so
 * the list shows a bold "34" rather than "in 34 days" — testers found the
 * sentence noisy next to an episode code, and a number in that slot reads as
 * days without being told. Past 100 days a bare "365" stops meaning anything,
 * so it switches to months and then years, where the words are worth their
 * space and each locale writes its own.
 *
 * Compared date-only, in local terms: something airing later today has already
 * "arrived" (null) rather than showing "0".
 */
export function airCountdown(air: string | null | undefined, now: number): AirIn | null {
  if (!air) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(air);
  if (!m) return null;
  const airDay = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const n = new Date(now);
  const today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  const days = Math.round((airDay - today) / 86400000);
  if (days <= 0) return null; // already aired
  if (days < 100) return { key: 'airIn.days', count: days };
  const months = Math.round(days / 30);
  if (months < 12) return { key: 'airIn.months', count: months };
  return { key: 'airIn.years', count: Math.round(days / 365) };
}

export type FoldCandidate = {
  /** watch rows the entry holds */
  watches: number;
  /** the user added this in-app rather than it arriving in an import */
  userAdded: boolean;
  tmdbId: number | null;
};

/**
 * May a same-named entry be folded into the primary one?
 *
 * The duplicate-cleaner runs after every import and merges entries that share a
 * base name. That is right for TV Time's deprecated placeholders and wrong for
 * everything else, so it needs evidence before it destroys a row.
 *
 * Two kinds of entry are protected, and the second is the one 1.2.0 missed:
 *
 *  - **Real watch history.** Folding drops every episode the primary also has,
 *    then deletes the row — so "Avatar: The Last Airbender (2024)" disappeared
 *    into the 2005 animated series.
 *  - **Anything the user added in-app.** A show tracked from Discover starts
 *    with zero watches, so the history test alone does not cover it, and since
 *    TheTVDB became primary its TMDB id is fetched lazily — meaning a show
 *    added but not yet opened has no identity either. It was folded away by the
 *    next import.
 *
 * Either of those may still be folded when BOTH sides' TMDB identities are
 * known: the caller has already established the ids are equal by then, which is
 * proof they are the same work rather than a remake. Imported placeholders with
 * no history and no user intent still fold freely, which is the whole point.
 */
export function mayFoldDuplicateShow(cand: FoldCandidate, primary: { tmdbId: number | null }): boolean {
  const protectedEntry = cand.watches > 0 || cand.userAdded;
  if (!protectedEntry) return true;
  // truthiness, not a null check: 0 is the "matched via TheTVDB, no TMDB id"
  // sentinel the app uses, so it means the identity is UNKNOWN. Two entries
  // both carrying 0 are not thereby the same show, and letting one delete the
  // other is the exact failure this guard exists to prevent.
  return !!cand.tmdbId && !!primary.tmdbId;
}

/**
 * ONE TMDB ID, TWO ROWS. The name pass above cannot see a show that two imports
 * spelled in different languages — TV Time's German title next to Simkl's
 * original — so it sat in the library twice, its watches and its community
 * page split between the two. A shared, known TMDB id is the proof the name
 * pass lacks. Returns each group's keeper (most watches) and the rows to fold
 * into it. 0 is the "no TMDB id" sentinel and never groups.
 */
export function sameTmdbGroups<T extends { tvdbId: number; tmdbId: number | null; watches: number }>(
  rows: readonly T[],
): { keep: T; fold: T[] }[] {
  const by = new Map<number, T[]>();
  for (const r of rows) if (r.tmdbId) (by.get(r.tmdbId) ?? by.set(r.tmdbId, []).get(r.tmdbId)!).push(r);
  return [...by.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      const keep = g.reduce((a, b) => (b.watches > a.watches ? b : a));
      return { keep, fold: g.filter((r) => r !== keep) };
    });
}

/**
 * How long one watch counted for, in SECONDS. Never zero.
 *
 * TV Time exports carry a per-episode runtime for only some rows — about 40%
 * arrive empty — so every clock in the app needs a fallback, and the order
 * matters more than it looks.
 *
 * THE 24-MINUTE FLOOR USED TO COME SECOND, AND MADE THE CLOCK MOVE ON ITS OWN.
 * Metadata is fetched lazily and half the bundled entries carry no runtime, so
 * a Game of Thrones episode counted as 24 minutes until the show was opened —
 * at which point real metadata arrived at ~57 and the total leapt. Watch time
 * went up because a screen was opened, which is not a statistic.
 *
 * The show's OWN watches are the better guess: the rows that carry a runtime
 * sit beside the ones that do not, they describe the same episodes, and they
 * do not change when a network request finishes. The constant is left as a
 * last resort for a show with no runtimes anywhere and no metadata yet.
 *
 * @param stored          the row's own runtime in seconds, or null
 * @param metaMinutes     the show's runtime from metadata, in MINUTES
 * @param ownAverageSecs  the mean of this show's watches that do carry one
 */
export function watchRuntimeSeconds(
  stored: number | null,
  metaMinutes: number | null | undefined,
  ownAverageSecs?: number,
): number {
  if (stored && stored > 0) return stored;
  if (metaMinutes && metaMinutes > 0) return metaMinutes * 60;
  if (ownAverageSecs && ownAverageSecs > 0) return ownAverageSecs;
  return 24 * 60;
}

/** The tombstone key for one episode, shared by the un-mark list and the
 *  importer that has to honour it. */
export function episodeKey(showId: number, season: number, episode: number): string {
  return `${showId}-${season}-${episode}`;
}

/**
 * Undo the TMDB episode remap. `epRemap:{showId}` maps the TMDB position a row
 * was moved TO → the original TheTVDB position it came FROM, so reversing it
 * is a straight swap. Entries whose two sides are equal never moved.
 */
export function reversalMoves(applied: Record<string, string>): { from: string; to: string }[] {
  const wellFormed = (k: string) => /^\d+-\d+$/.test(k);
  return Object.entries(applied)
    .filter(([from, to]) => from !== to && wellFormed(from) && wellFormed(to))
    .map(([from, to]) => ({ from, to }));
}

/**
 * The episode count to store on a show at import.
 *
 * Watch ROWS are the truth. The raw TV Time counter (`nb_episodes_seen`) is
 * inflated by rewatches and re-marks, and on some shows is simply wrong — it
 * claimed 84 watched episodes of a show whose own records list none.
 *
 * Zero rows is a truth like any other. Treating "no rows" as "no information"
 * and falling back to the counter is how a show the importer had just refused
 * to fill got stored as fully watched anyway: progress takes
 * MAX(rows, episodesSeen), so the phantom count won.
 *
 * The one exception is a bulk-only show, where TV Time stored a count and no
 * rows and the fill materialises them — there the counter IS the record.
 */
export function effectiveEpisodesSeen(explicitRows: number, counter: number, bulkFilled: boolean): number {
  return bulkFilled ? counter : explicitRows;
}

/**
 * Whether the native layout direction needs to change to match a resolved
 * locale's direction.
 *
 * `I18nManager.forceRTL` is not guaranteed to re-lay-out an already-running
 * app — React Native's own docs say the flip takes effect on the NEXT
 * launch — so callers must not assume calling it fixes the current session.
 * What they can rely on is this: when the two already agree, there is
 * nothing to do, and that is true on every normal launch (RTL device already
 * forced RTL last time, LTR device never touched). Only a genuine mismatch
 * (fresh install, or the phone's language changed outside the app) calls for
 * anything at all.
 *
 * Takes plain booleans rather than `I18nManager` itself so this stays free
 * of react-native/expo imports and testable in plain Node.
 */
export function needsDirectionChange(localeIsRtl: boolean, currentIsRtl: boolean): boolean {
  return localeIsRtl !== currentIsRtl;
}

/* ---- reorder grid geometry ------------------------------------------------
 * The lists drag-to-reorder grid was sized once at module load from
 * `Dimensions.get('window')`, so it kept portrait-width columns after the app
 * learned to rotate (1.2.0). These are the pure maths behind it, split out so
 * the drag can be tested without a device: a wrong slot does not just look
 * wrong, it silently reorders the user's list.
 *
 * They carry the 'worklet' directive because the gesture handler calls them on
 * the UI thread; they are ordinary functions everywhere else.
 */

export type GridGeometry = {
  cols: number;
  cellW: number;
  cellH: number;
  slotW: number;
  slotH: number;
};

/** A viewport this wide or wider is a tablet. A WIDTH test, not a device test:
 *  an iPad in Split View is genuinely phone-width and wants the phone layout.
 *
 *  Equal by design to ui.tsx's CONTENT_MAX_WIDTH (also 700) — that equality is
 *  what guarantees the content cap never binds below this breakpoint. Kept as
 *  two separate constants (a breakpoint vs. a layout cap); do not merge them. */
export const TABLET_MIN_W = 700;

/** The iPhone Duo opened is 669pt wide and reports a REGULAR width size class,
 *  like an iPad; every phone held upright is 440pt or less. 600 sits between
 *  the two, so the Duo open (and an iPad in portrait) splits and no phone
 *  ever does. Above DETAIL_PANE_MIN_W the detail is already a pane beside the
 *  list, and that layout stays as it is.
 *
 *  Declared up here, above `gridGeometry`, on purpose: that is a worklet, and
 *  a worklet captures the constants it reads when it is DEFINED. Declared
 *  below it, this read as undefined inside it and the rule never fired. */
export const COMMENTS_SPLIT_MIN_W = 600;

/** Poster width each layout aims for. A tablet is held further away, so its
 *  posters are bigger rather than merely more numerous — reusing the phone's
 *  118pt would give ~11 columns of postage stamps on a 13" iPad.
 *
 *  140 and not 150: raising the target size at a breakpoint always costs
 *  columns (that is arithmetic, not a choice), so the question is only how
 *  many. 140 gives up AT MOST ONE column at 700pt (6 -> 5, cell growing
 *  ~21%); 150 gives up two (6 -> 4, cell growing ~51%, the lurch from
 *  109pt -> 165pt). */
const TARGET_CELL_W = 118;
const TARGET_CELL_W_TABLET = 140;

/** Columns/cell sizes for a viewport width. Phones in portrait always resolve
 *  to the 3 columns the grid shipped with; only wider viewports change. */
export function gridGeometry(width: number, hPad: number, gap: number): GridGeometry {
  'worklet';
  const inner = width - hPad * 2;
  const target = width >= TABLET_MIN_W ? TARGET_CELL_W_TABLET : TARGET_CELL_W;
  const fit = (inner + gap) / (target + gap);
  // Between a phone and a tablet is the open iPhone Duo (669pt), whose hinge
  // runs down the middle: an odd count puts a column of posters across the
  // fold, so there it rounds UP to an even count (669pt: 5.3 -> 6). Up, not
  // to the nearest: 599pt is already 5, and the count must never shrink as
  // the window grows.
  const cols =
    width >= COMMENTS_SPLIT_MIN_W && width < TABLET_MIN_W
      ? 2 * Math.ceil(fit / 2)
      : Math.max(3, Math.round(fit));
  const cellW = (inner - gap * (cols - 1)) / cols;
  const cellH = cellW * 1.5; // poster aspect 2:3
  return { cols, cellW, cellH, slotW: cellW + gap, slotH: cellH + gap };
}

/* ---- two-up card grids ------------------------------------------------------
 * The profile-templates picker, the cover picker's "Ours" tab and the GIF grid
 * each sized their cards as `(width - padding - gap) / 2`: two columns whatever
 * the width. On a 13" iPad that is two cards and the right third of the screen
 * empty (seen 9 Oct 2026, making the store screenshots). `gridGeometry` above
 * is not the answer — it is tuned for 2:3 posters, three to a phone row, and
 * these cards are twice a poster's width.
 *
 * The rule is a FLOOR, not a target: as many columns as fit cards at least
 * `minCell` wide, never fewer than two. A phone's two cards are ~175–193pt,
 * under the floor, so the "never fewer than two" clause is what every phone
 * (and every phone-width window — Split View) resolves to, exactly as today.
 * A third column first fits at 716pt, above TABLET_MIN_W: the iPad mini and
 * the 11" get three, a 13" four in portrait and five in landscape. A tablet's
 * cards are bigger than a phone's, never smaller — a tablet is held further
 * away, the same reasoning as TARGET_CELL_W_TABLET.
 *
 * 220, because the 13" iPad in portrait (1024pt) is the width the bug was
 * reported at and four columns was the answer wanted: 4 × 220 + 3 gaps fits
 * with 76pt to spare, 5 × 220 does not. Anything from 189 to 239 gives the
 * same four there; 230 and over would leave the mini (744pt) at two 350pt
 * cards, which is the bug again one size down.
 */
const CARD_MIN_W = 220;

/** Columns and card width for a wrapping grid of two-up cards (see above). The
 *  container owns the gap; pass it the same number its `gap` style carries, or
 *  the row comes out a hair too wide and the last card wraps. */
export function cardGrid(width: number, hPad: number, gap: number, minCell = CARD_MIN_W): { cols: number; cellW: number } {
  const inner = width - hPad * 2;
  const cols = Math.max(2, Math.floor((inner + gap) / (minCell + gap)));
  return { cols, cellW: (inner - gap * (cols - 1)) / cols };
}

/**
 * A grid broken in two by a rule, with the break at item `at`.
 *
 * WHY THE TOP SECTION IS PADDED TO A WHOLE ROW. Twenty favourites over three
 * columns cuts inside row seven, and a rule drawn to the nearest row edge would
 * put two posters on the wrong side of a line that claims to be exact. So the
 * published section is given `ceil(at / cols)` whole rows — leaving one or two
 * empty cells at its end — and the rule sits under all of them. The line is
 * then straight, full width, and true at every column count, which matters on a
 * tablet where rotating changes `cols`.
 */
export type GridSplit = { at: number; gapH: number };

/** First row of the section below the rule. */
function splitRow(split: GridSplit, geo: GridGeometry): number {
  'worklet';
  return Math.ceil(split.at / geo.cols);
}

/** Top-left offset of a slot within the grid. */
export function slotPosition(order: number, geo: GridGeometry, split?: GridSplit | null): { x: number; y: number } {
  'worklet';
  if (split && order >= split.at) {
    const local = order - split.at;
    return {
      x: (local % geo.cols) * geo.slotW,
      y: splitRow(split, geo) * geo.slotH + split.gapH + Math.floor(local / geo.cols) * geo.slotH,
    };
  }
  return { x: (order % geo.cols) * geo.slotW, y: Math.floor(order / geo.cols) * geo.slotH };
}

/** Where the rule itself is drawn — the centre of the gap. */
export function splitLineY(geo: GridGeometry, split: GridSplit): number {
  'worklet';
  return splitRow(split, geo) * geo.slotH + split.gapH / 2;
}

/** Total height of the grid, gap included. */
export function gridHeight(count: number, geo: GridGeometry, split?: GridSplit | null): number {
  'worklet';
  if (split && count > split.at) {
    const below = Math.ceil((count - split.at) / geo.cols);
    return splitRow(split, geo) * geo.slotH + split.gapH + below * geo.slotH;
  }
  return Math.ceil(count / geo.cols) * geo.slotH;
}

/**
 * The slot a dragged tile is currently over, clamped inside the list.
 *
 * The exact inverse of `slotPosition`, including the gap: drop a tile below the
 * rule and it lands in the first slot below the rule, not in whatever index the
 * ungapped arithmetic would have produced — which would be off by a whole row
 * for everything past the break.
 */
export function slotAt(x: number, y: number, count: number, geo: GridGeometry, split?: GridSplit | null): number {
  'worklet';
  const col = Math.max(0, Math.min(geo.cols - 1, Math.round(x / geo.slotW)));
  if (split && count > split.at) {
    const boundary = splitRow(split, geo) * geo.slotH + split.gapH / 2;
    if (y >= boundary) {
      const localRow = Math.max(0, Math.round((y - splitRow(split, geo) * geo.slotH - split.gapH) / geo.slotH));
      return Math.max(split.at, Math.min(count - 1, split.at + localRow * geo.cols + col));
    }
    const row = Math.max(0, Math.round(y / geo.slotH));
    return Math.max(0, Math.min(split.at - 1, row * geo.cols + col));
  }
  const row = Math.max(0, Math.round(y / geo.slotH));
  return Math.max(0, Math.min(count - 1, row * geo.cols + col));
}

/** Shift every position between the old and new slot by one — a reorder, not a
 *  swap. Always returns a permutation of the input. */
export function reflow(obj: Record<string, number>, from: number, to: number): Record<string, number> {
  'worklet';
  const next: Record<string, number> = {};
  for (const k in obj) {
    let v = obj[k];
    if (v === from) v = to;
    else if (from < to && v > from && v <= to) v = v - 1;
    else if (from > to && v < from && v >= to) v = v + 1;
    next[k] = v;
  }
  return next;
}

export type MovieFoldCandidate = {
  watched: boolean;
  rated: boolean;
  favorited: boolean;
  /** the user added this in-app rather than it arriving in an import */
  userAdded: boolean;
  tmdbId: number | null;
};

/**
 * May a same-named film be folded into the primary one?
 *
 * The movie deduper is the show deduper's twin — it runs after every import and
 * merges rows sharing a base title, which is right for the export's bare
 * watchlist stubs ("Dune" into "Dune (2021)") and wrong for anything carrying
 * user intent. Shows got this guard in 1.2.0; movies never did, so a film added
 * from search could be deleted by the next import exactly as a Discover-added
 * show once was.
 *
 * A film is protected if it holds history (watched, rated, favourited) or the
 * user added it in-app. Protected rows fold only when BOTH sides' TMDB
 * identities are known — the caller has already matched title and year by then,
 * so known-and-equal ids are proof it is the same film rather than a remake.
 */
export function mayFoldDuplicateMovie(cand: MovieFoldCandidate, primary: { tmdbId: number | null }): boolean {
  const protectedEntry = cand.watched || cand.rated || cand.favorited || cand.userAdded;
  if (!protectedEntry) return true;
  // truthiness, not a null check: 0 is the "matched via TheTVDB, no TMDB id"
  // sentinel, i.e. identity UNKNOWN — see mayFoldDuplicateShow
  return !!cand.tmdbId && !!primary.tmdbId;
}

/**
 * Merge the `tvdbRowIds` maps of two show ids when one is re-keyed onto the
 * other (season-episode → TheTVDB episode id).
 *
 * These ids are what an export round-trip writes back, and nothing but a
 * re-import can regenerate them — so a fix-match that re-keys a show to its
 * current TheTVDB id must carry them over rather than drop them. The target's
 * entries win where both sides know an episode: those were resolved under the
 * id the show now lives at.
 */
export function mergeTvdbRowIds(
  fromIds: Record<string, number>,
  toIds: Record<string, number>,
): Record<string, number> {
  return { ...fromIds, ...toIds };
}

/**
 * Keep a dragged tile inside the grid's own bounds.
 *
 * `slotAt` derives a row from `y / slotH`, so a tile dragged past the last row
 * reads as a row that does not exist and clamps to the final slot. With one row
 * — 8 items across 9 columns on a landscape iPad — dragging downwards flipped
 * the target between "somewhere in row 0" and "the last slot" as the finger
 * wandered, and every flip reflowed the whole range. The dragged item did land
 * where it was dropped, but the items it passed came back permuted.
 *
 * On a phone the grid is several rows tall, so there is nearly always a real
 * row under the finger and this never showed.
 */
export function clampToGrid(
  x: number,
  y: number,
  count: number,
  geo: GridGeometry,
  split?: GridSplit | null,
): { x: number; y: number } {
  'worklet';
  const lastCol = Math.min(geo.cols, count) - 1;
  // The gap counts towards how far down a tile may be dragged, or the last row
  // below the rule would be unreachable by exactly the height of the gap.
  const maxY = Math.max(0, gridHeight(count, geo, split) - geo.slotH);
  return {
    x: Math.max(0, Math.min(lastCol * geo.slotW, x)),
    y: Math.max(0, Math.min(maxY, y)),
  };
}

/**
 * Whether to show the notification opt-in screen.
 *
 * iOS shows its permission dialog ONCE. If the user declines it, the app can
 * never prompt again — only send them to iOS Settings. So the app asks in its
 * own UI first and spends the system prompt only on a yes; a "Not now" leaves
 * it unspent, and the Profile banner keeps the offer available.
 *
 * `asked` is stamped by EITHER answer, so the screen never returns. `enabled`
 * covers the upgrade case: someone who already turned reminders on from
 * Settings should never be asked at all.
 */
export function shouldAskForNotifications(s: {
  onboarded: boolean;
  asked: boolean;
  enabled: boolean;
}): boolean {
  return s.onboarded && !s.asked && !s.enabled;
}

export type ProfileBanner = 'plusBackupOff' | 'plusBackupStalled' | 'cloud' | 'backup' | 'notifications' | null;

/**
 * Which single banner Profile shows.
 *
 * Three could apply at once, and three stacked yellow bars read as nagging
 * rather than helping. Ordered by what it costs the user to ignore: losing the
 * whole library outranks losing a backup copy, which outranks missing tonight's
 * episode.
 */
export function topBanner(s: {
  cloudOff: boolean;
  backupOverdue: boolean;
  notificationsOff: boolean;
  /**
   * A PLUS SUBSCRIBER WHOSE CLOUD BACKUP IS NOT WORKING, first of all: they
   * paid for exactly this, and a copy that silently never happened is the
   * worst way to find out. 'off' = never set up, 'stalled' = set up but no
   * successful upload lately.
   */
  plusBackup?: 'off' | 'stalled' | null;
}): ProfileBanner {
  if (s.plusBackup === 'stalled') return 'plusBackupStalled';
  if (s.plusBackup === 'off') return 'plusBackupOff';
  if (s.cloudOff) return 'cloud';
  if (s.backupOverdue) return 'backup';
  if (s.notificationsOff) return 'notifications';
  return null;
}

export type PosterStatus = 'watching' | 'upToDate' | 'finished' | 'stopped' | 'none';

export type PosterSpeech = {
  key:
    | 'a11y.poster'
    | 'a11y.posterNotStarted'
    | 'a11y.posterFinished'
    | 'a11y.posterProgress'
    | 'a11y.posterWatching'
    | 'a11y.posterUpToDate'
    | 'a11y.posterStopped';
  vars: Record<string, string | number>;
};

/**
 * What VoiceOver reads for a poster tile — as a key and its variables, never a
 * sentence, for the reason `airCountdown` gives: this used to build
 * "Silo, 45% watched" in English and hand it to every locale.
 *
 * A poster is artwork with no text, so the tile aggregated to an EMPTY
 * accessibility label — the whole library grid came back as unlabelled
 * elements and could not be navigated by a screen reader at all.
 *
 * Progress is spoken as a percentage rather than described as a bar, and the
 * two ends are given words: "not started" and "finished" carry the meaning
 * that "0%" and "100%" only imply.
 */
export function posterLabel(
  name: string,
  s: { progress?: number; status?: PosterStatus },
): PosterSpeech {
  const title = name;
  if (s.progress != null) {
    if (s.progress <= 0) return { key: 'a11y.posterNotStarted', vars: { title } };
    if (s.progress >= 1) return { key: 'a11y.posterFinished', vars: { title } };
    return { key: 'a11y.posterProgress', vars: { title, percent: Math.round(s.progress * 100) } };
  }
  const keys: Record<PosterStatus, PosterSpeech['key']> = {
    watching: 'a11y.posterWatching',
    upToDate: 'a11y.posterUpToDate',
    finished: 'a11y.posterFinished',
    stopped: 'a11y.posterStopped',
    none: 'a11y.poster',
  };
  return { key: keys[s.status ?? 'none'], vars: { title } };
}

/** Below this the screen is not wide enough for two usable halves: a 60% pane
 *  at 700pt is 420pt, narrower than a phone, and the list beside it would be
 *  280pt — too cramped for a poster grid. */
export const DETAIL_PANE_MIN_W = 900;

/**
 * How a detail screen (show, movie, episode) sits on screen.
 *
 * The detail screens are already presented so that the screen beneath stays
 * rendered — that is what lets you drag one down and see the list behind it.
 * So showing them beside the list is not a navigation change: it is the same
 * screen, given a narrower container and pushed to the right edge.
 *
 * The detail takes the larger share deliberately. It is the denser side —
 * episode rows, a description, controls — while the list beside it only has to
 * stay browsable.
 */
export function detailPaneLayout(width: number): { paned: boolean; width: number } {
  if (width < DETAIL_PANE_MIN_W) return { paned: false, width };
  return { paned: true, width: Math.round(width * 0.6) };
}

/**
 * Whether the system draws window controls over the top-left of the app — an
 * iPad in Split View, Stage Manager or a tiled window, recognised by the app
 * being narrower than the screen.
 *
 * NEVER ON AN iPHONE. The iPhone Duo closed is a 466pt screen whose status bar
 * and camera take a column down the right, so the app's window is 386pt: by
 * the width test alone it "is windowed", and every header on the Duo slid its
 * back button 76pt in for controls that do not exist.
 */
export function hasWindowControls(iPhone: boolean, appW: number, screenW: number): boolean {
  return !iPhone && appW < screenW - 1;
}

/**
 * A show, episode or film page with its comments BESIDE it rather than behind
 * a Comments row — the open iPhone Duo's two halves, the way Mail puts the
 * message beside its list.
 *
 * HALF AND HALF, ON THE FOLD. The Duo's hinge runs down the middle of the
 * inner display, and Apple's split puts the seam there so that neither side's
 * controls sit across it when the phone is partly folded. 669pt splits 335 | 334.
 */
export function commentsSplitLayout(width: number): { split: boolean; pageW: number; threadW: number } {
  if (width < COMMENTS_SPLIT_MIN_W || width >= DETAIL_PANE_MIN_W) return { split: false, pageW: width, threadW: 0 };
  const pageW = Math.round(width / 2);
  return { split: true, pageW, threadW: width - pageW };
}

/**
 * Whether the drag-to-dismiss gesture should be armed after a scroll event.
 *
 * The gesture is only allowed while the list sits at its top, otherwise a
 * downward drag would fight the scroll. The trap is re-arming: scrolling back
 * up reaches the top while the finger is STILL travelling downwards, so the
 * gesture would activate on that same motion and dismiss the page instead of
 * letting it settle. Scrolling up to the top read as "go back".
 *
 * So the gesture disarms immediately whenever the list leaves the top, but
 * only re-arms once the scroll has actually come to rest there.
 */
export function nextAtTop(current: boolean, top: boolean, scrolling: boolean): boolean {
  if (!top) return false;
  if (current) return true;
  return !scrolling;
}

/**
 * Episode stills to borrow from TMDB, matched by TITLE.
 *
 * 1.2.0 moved episode structure to TheTVDB because the two databases number
 * episodes differently — that is the whole reason the migration existed — so
 * numbering cannot line them up. Air dates cannot either: checked against a
 * real library, TheTVDB schedules Noddy's Toyland Adventures daily and TMDB
 * weekly, so the same date lands on different episodes and matching on it
 * would put one episode's picture on another.
 *
 * Titles survive both disagreements — they were identical in every case
 * sampled. A title TMDB lists more than once is skipped rather than guessed
 * at, and a still TheTVDB already provided is never replaced.
 */
export function matchStillsByTitle(
  episodes: Record<string, { title: string | null; still: string | null }>,
  tmdb: { title: string | null; still: string | null }[],
): Record<string, string> {
  const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const byTitle = new Map<string, string | null>();
  for (const e of tmdb) {
    if (!e.title || !e.still) continue;
    const k = key(e.title);
    // seen twice -> ambiguous, poison it so neither wins
    byTitle.set(k, byTitle.has(k) ? null : e.still);
  }
  const out: Record<string, string> = {};
  for (const [id, ep] of Object.entries(episodes)) {
    if (ep.still || !ep.title) continue;
    const hit = byTitle.get(key(ep.title));
    if (hit) out[id] = hit;
  }
  return out;
}

/** How far past the top the user must pull before the page leaves. Comfortably
 *  beyond a casual rubber-band, so a firm scroll to the top never triggers it. */
export const PULL_TO_DISMISS = 100;

/**
 * Whether a pull past the top should close the page.
 *
 * This is the mechanism TV Time uses, and it is the right one: you scroll up,
 * the header image expands back to full height, you reach the top — and only
 * if you then keep pulling does the page leave.
 *
 * Earlier attempts armed a drag gesture the moment the list REACHED the top,
 * which is a different event entirely. The finger is still travelling
 * downwards at that instant, so the gesture captured the same motion and
 * scrolling up read as "go back". Overscroll cannot be confused that way: the
 * scroll view only reports it once there is nothing left to scroll and the
 * user is still pulling.
 *
 * `dragging` is required so momentum can never do it — a fast flick that
 * bounces past the top is not a request to leave.
 */
export function shouldDismissOnPull(offsetY: number, dragging: boolean): boolean {
  return dragging && offsetY <= -PULL_TO_DISMISS;
}

/** What a movie's stored match actually is. */
export type MovieMatchState = 'unmatched' | 'tvdb' | 'tmdb';

/**
 * Read a movie's match state from its stored tmdbId.
 *
 * `0` is the sentinel for "matched by hand via TheTVDB" — chosen because it is
 * falsy, so the page's `if (!tmdbId)` fetch guards skip it cleanly. That same
 * falsiness is what broke the Fix-match banner: `!tmdbId` could not tell a
 * TheTVDB match from a movie that had never been matched, and the banner's
 * wording keyed off the poster instead — which the automatic artwork backfill
 * had already filled in. Picking a TheTVDB entry therefore produced no visible
 * change at all, and read as a dead button.
 *
 * The show screen has always distinguished the sentinel explicitly. This is
 * the same rule, for movies.
 */
export function movieMatchState(
  tmdbId: number | null | undefined,
  tvdbId?: number | null,
): MovieMatchState {
  if (tmdbId) return 'tmdb';
  // A real TheTVDB id counts as matched, and so does the legacy `tmdbId = 0`
  // sentinel that Fix match writes for a hand-picked TheTVDB result.
  //
  // Asking only about TMDB was wrong once TheTVDB became the primary
  // catalogue: a film added from a TheTVDB search result stores no TMDB id,
  // so the screen showed "not matched to the movie database" above a poster,
  // genres, runtime and release date it had just fetched from TheTVDB. The
  // app was denying knowledge of a film it had plainly identified.
  if (tvdbId || tmdbId === 0) return 'tvdb';
  return 'unmatched';
}

/**
 * One step of the episode pager, clamped at both ends. `direction` is +1
 * (forward, physically the same direction a left swipe advances in the LTR
 * FlatList pager) or -1 (back) — passed in by the caller rather than derived
 * here, so this stays free of any notion of RTL/LTR or gesture geometry.
 *
 * Exists because five earlier attempts tried to MODEL React Native's RTL
 * horizontal-scroll geometry (mirrored offsets, `direction: 'ltr'` pins,
 * index-based scrollToIndex) and each made a physical iPhone under Arabic
 * land on the wrong episode in a new way — none of it was verifiable from a
 * simulator, which renders RTL correctly and never reproduced the bug at all.
 * This function replaces that machinery entirely: under RTL the pager renders
 * a single page and steps this index with a plain swipe gesture, so there is
 * no scroll offset, no `getItemLayout`, nothing RTL-scroll-shaped left to get
 * wrong. It is plain arithmetic and is fully covered by ordinary unit tests.
 *
 * An empty list (`count <= 0`) has no page to be on; it returns 0 rather than
 * throwing, since a caller mid-render (season data still loading) must not
 * crash over it.
 */
export function nextPage(current: number, count: number, direction: 1 | -1): number {
  if (count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, current + direction));
}

/**
 * Turn a released horizontal drag into a pager step, or none.
 *
 * Mirrors the "flick vs. deliberate drag" thresholds `shouldDismissOnPull`
 * uses for the vertical dismiss gesture: a fast flick counts even with little
 * travel (velocity), and a slow deliberate drag counts once it has crossed
 * roughly a third of the page (translation). Anything short of both springs
 * back to the current page — returned as 0, not a step.
 */
export function swipeDirection(
  translationX: number,
  velocityX: number,
  pageWidth: number,
  rtl: boolean,
): -1 | 0 | 1 {
  // called from the pan gesture's onEnd, which runs on the UI runtime —
  // without this the worklet throws "Tried to synchronously call a Remote
  // Function". Same reason the drag-reorder helpers above carry it.
  'worklet';
  const FLICK_VELOCITY = 500;
  const distanceThreshold = pageWidth > 0 ? pageWidth / 3 : Infinity;

  // Which way the finger went, before meaning is attached to it.
  let swipe: -1 | 0 | 1 = 0;
  if (translationX <= -distanceThreshold || velocityX <= -FLICK_VELOCITY) swipe = 1;
  else if (translationX >= distanceThreshold || velocityX >= FLICK_VELOCITY) swipe = -1;

  // In Arabic the pages read right-to-left, so the gesture mirrors with them:
  // dragging LEFT advances in English, dragging RIGHT advances in Arabic.
  // This is a deliberate mirror of MEANING, not of scroll geometry — the
  // pager renders one page and steps an index, so there is no offset here to
  // get backwards.
  if (rtl && swipe !== 0) return (swipe === 1 ? -1 : 1);
  return swipe;
}

export type MovieIdentityCandidate = { tmdbId: number | null; tvdbId?: number | null; name: string; year?: string | null };
export type MovieLibraryEntry = { tmdbId: number | null; tvdbId?: number | null; name: string; originalName?: string | null; year?: string | null };

/**
 * Whether a search result and a library row are the SAME film.
 *
 * Two rows can share a title and be different films — "Amado" (2011) and
 * "Amado" (2022) is the reported bug: deciding membership by name alone
 * ticked BOTH search rows the moment either was added. `tmdbId` is real
 * identity, so it wins whenever both sides carry one, including the case
 * that matters here: same name, different ids, definitely not a match.
 *
 * Name is still the fallback, and a necessary one — imported rows (TV
 * Time's GDPR export) routinely carry no tmdbId at all, having never been
 * matched against TMDB, so a title compare is the best evidence available
 * for them.
 *
 * `0` is excluded from the tmdbId compare: it is the sentinel for "matched
 * by hand via TheTVDB" (see `movieMatchState`), not a real TMDB id, so two
 * rows both carrying it are not thereby proven to be the same film.
 */
export function movieIdentityMatches(
  a: MovieIdentityCandidate,
  b: MovieLibraryEntry,
  opts: { strict?: boolean } = {},
): boolean {
  // A real id on both sides settles it outright. TheTVDB counts: it is the
  // primary catalogue for movies, and a film added from search carries its
  // TheTVDB id even when no TMDB id exists.
  if (a.tmdbId && b.tmdbId) return a.tmdbId === b.tmdbId;
  if (a.tvdbId && b.tvdbId) return a.tvdbId === b.tvdbId;

  const name = a.name.trim().toLowerCase();
  const nameMatches =
    name === b.name.trim().toLowerCase() || name === (b.originalName ?? '').trim().toLowerCase();
  if (!nameMatches) return false;

  // Names match but at least one side has no TMDB id — which is the NORMAL
  // case, not an edge one: TheTVDB is the primary catalogue for movies and
  // supplies no TMDB id at all, and imported films often carry none either.
  //
  // The release year is then the only evidence available, and it is good
  // evidence: two films sharing a title AND a release year are almost always
  // the same film, while "Amado" 2011 and "Amado" 2022 are demonstrably not.
  // Comparing on name alone is what ticked both rows and made the second
  // film impossible to add.
  const ya = movieYear(a.year);
  const yb = movieYear(b.year);
  if (ya && yb) return ya === yb;

  // NEITHER SIDE HAS A YEAR, AND THE RIGHT ANSWER DEPENDS ON WHO IS ASKING.
  // This one line was answering two questions that want opposite defaults.
  //
  // ADDING — "is this the film I already hold?" Err toward YES. A false no
  // creates a duplicate row for something already in the library, and the user
  // sees the same film twice for ever.
  //
  // DISPLAYING — "is this exact search result the film I hold?" Err toward NO.
  // A false yes is what was reported: search "romance", six films share the
  // title, one is held, and every result carrying no year claimed to be it —
  // so tapping + on the first appeared to tick the last. A tick is a statement
  // about one row, and a maybe must not be drawn as a yes.
  //
  // `strict` therefore demands positive evidence: matching ids, or a matching
  // name AND year. Silence is not agreement.
  return !opts.strict;
}

/** The four-digit year, or null if there isn't a usable one. */
export function movieYear(raw: string | null | undefined): string | null {
  const y = (raw ?? '').trim().slice(0, 4);
  return /^\d{4}$/.test(y) ? y : null;
}

// ── the shared identity rule ─────────────────────────────────────────────────
//
// `slug` and `targetKey` below are mirrored **character-for-character** in
// `backend/src/pure.ts`. Phone and server must compute the same key for the
// same film or they build two separate threads for it, and nobody ever sees
// anybody else's comments on it. Change one side and you have split the
// conversation for every film whose title is touched by the change.
//
// The vectors that pin the rule are the eleven-row table in
// `backend/docs/IMPLEMENTATION.md`, "The shared identity rule". They exist
// identically in `src/pure.test.ts` here and in `backend/test/pure.test.ts`.

/**
 * slug: lowercase · NFKD-fold diacritics · non-alphanumerics → single hyphen ·
 * trim hyphens.
 *
 * The single most important line here is the character class `[^\p{L}\p{N}]+`
 * with the `u` flag. An ASCII-only `[^a-z0-9]` would reduce every Arabic title
 * to the empty string and collapse the entire Arabic catalogue into one thread.
 * The NFKD + `\p{M}` strip is the other half of the same idea: it folds
 * diacritics (é → e, مُ → م) so the same film spelled with and without them is
 * one film.
 */
export function slug(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '') // drop combining marks: é → e, مُ → م
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-') // Unicode-aware: Arabic and CJK survive
    .replace(/^-+|-+$/g, '');
}

/**
 * The year `targetKey` addresses a film by: the stored column if it STARTS
 * with four digits, else a "(YYYY)" suffix on the title, else null.
 *
 * THE TRAP, and it is the reason this function exists at all. The app splits
 * its year logic in two: `movieYearOf` (above) tests the column with a bare
 * `/^\d{4}$/` and does NOT slice, while the `.slice(0, 4)` lives in
 * `movieYear` — which is what `movieIdentityMatches` actually calls. The
 * backend's `movieYearOf` folds the slice in, so `targetKey` must be built on
 * the SLICED form. Build it on the app's own `movieYearOf` and the two sides
 * disagree on every film whose year column holds a full release date
 * ("2021-10-22"), silently forking the thread for it.
 *
 * Neither `movieYearOf` nor `movieYear` is changed: other code depends on the
 * behaviour each has today.
 */
function targetYear(name: string, year?: string | null): string | null {
  const col = movieYear(year); // the sliced rule: "2021-10-22" → "2021"
  if (col) return col;
  const m = /\((\d{4})\)\s*$/.exec(name);
  return m ? m[1] : null;
}

/**
 * The address of a thread. Shows are an id; films without one are `slug|year`.
 *
 * An empty (or entirely punctuation) title yields the bare separator — `'|'`,
 * or `'|2011'` with a year — because `slug('')` is `''`. Deliberately not
 * special-cased: it is a valid, stable, total key, and callers validate a title
 * before there is anything to comment on.
 */
export function targetKey(
  source: 'tvdb' | 'tmdb' | 'title',
  a: { id?: number | string | null; title?: string | null; year?: string | null },
): string {
  if (source === 'tvdb' || source === 'tmdb') return String(a.id);
  const base = movieBaseName(a.title ?? ''); // strips a trailing "(YYYY)"
  const year = targetYear(a.title ?? '', a.year); // column first, then suffix
  return `${slug(base)}|${year ?? ''}`;
}

// ── joining the community ────────────────────────────────────────────────────

/**
 * Whether to offer the community, unasked.
 *
 * The offer is made ONCE and never again on its own. Everything below is a
 * reason not to interrupt someone:
 *
 *  - `joined`   — they are already in; there is nothing to offer.
 *  - `declined` — they said no. "Not now" is answered, not deferred; the
 *                 Profile banner keeps the door open without asking again.
 *  - `asked`    — the prompt has already been shown once. Stamped when it
 *                 appears, not when it is answered, so a prompt dismissed by
 *                 a swipe or a crash does not come back on the next launch.
 *  - `hasLibrary` — an import, or a fresh start with something in it. Fresh
 *                 used to be excluded ("find your TV Time friends" means
 *                 nothing to them), which left a fresh start with no offer at
 *                 all; comments are reason enough to join. An empty fresh
 *                 library is still not asked — nothing to be seen for yet.
 *
 * Note there is no "is the user online" term. A failed sign-in is a visible,
 * recoverable error on a screen the user opened on purpose; suppressing the
 * offer on a flaky connection would just move the prompt to a random later
 * launch.
 */
/**
 * Whether to say, once, that nobody has read any of it.
 *
 * THE ONE MOMENT THAT IS EARNED RATHER THAN SCHEDULED. Somebody who has
 * written ten private notes has answered the only question that matters —
 * they have things to say about what they watch — and the sentence that
 * follows is a fact about their own library, not a pitch: nobody has read a
 * word of it.
 *
 * ONCE IN A LIFETIME, and stamped by its own key rather than the launch
 * prompt's. Sharing `asked` would mean whichever fired first silenced the
 * other, and these two say different things at different moments.
 *
 * Ten, because it is past the point of trying the feature and short of a
 * habit. `declined` still silences it: "not now" was an answer.
 */
/**
 * A typed server address turned into one requests can be built from, or null.
 *
 * TWO CALLERS, ONE RULE, ONE POLICY KNOB. The community server (Settings →
 * Server) and a Jellyfin server are the same problem — somebody typed a
 * hostname and every request afterwards is `${base}${path}` — and having two
 * of these was two places for the trailing slash to be handled differently.
 *
 * NO TRAILING SLASH, because a double slash is a 404 on some routers and a
 * redirect on others. A PATH IS KEPT: a server behind `example.com/opentv` is
 * a normal way to run one.
 *
 * `allowHttp` is the policy. A self-hosted Jellyfin usually lives on a LAN
 * over plain HTTP, so it is allowed; the community server is not, because iOS
 * App Transport Security refuses it and the failure would arrive as an
 * undiagnosable network error at every request instead of here, in the box.
 * A machine you are standing at — localhost, 127.0.0.1, *.local — is the
 * exception either way.
 */
export function normaliseServerUrl(raw: string, opts: { allowHttp?: boolean } = {}): string | null {
  const s = raw.trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (!u.hostname) return null;
  const athand = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname.endsWith('.local');
  if (u.protocol !== 'https:' && !opts.allowHttp && !athand) return null;
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
}

export function shouldOfferAfterWriting(s: {
  written: number;
  joined: boolean;
  shown: boolean;
  declined: boolean;
}): boolean {
  if (s.joined || s.shown || s.declined) return false;
  return s.written >= 10;
}

export function shouldShowJoinPrompt(s: {
  hasLibrary: boolean;
  joined: boolean;
  asked: boolean;
  declined: boolean;
}): boolean {
  if (s.joined || s.declined || s.asked) return false;
  return s.hasLibrary;
}

// ── handles ──────────────────────────────────────────────────────────────────
//
// Mirrored **character-for-character** from `backend/src/pure.ts`. The server
// is the authority — it re-validates everything — but the app validates too so
// the user learns the rule while typing rather than after a round trip.
// Divergence here would show a green tick for a handle the server then
// refuses, which is worse than not checking at all.

/** Handles the server keeps for itself. Lowercase; compared after normalising. */
export const RESERVED_HANDLES: readonly string[] = [
  'admin',
  'opentv',
  'support',
  'help',
  'api',
  'moderator',
];

/** The prefix of a server-generated placeholder handle (`user_ab12cd34ef`). */
export const HANDLE_PLACEHOLDER_PREFIX = 'user_';

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;

/** NFKC, lowercase, trim. Everything downstream sees only this form. */
export function normaliseHandle(input: string): string {
  return input.normalize('NFKC').trim().toLowerCase();
}

export type HandleFailure = 'too_short' | 'too_long' | 'bad_characters' | 'reserved';

/**
 * `[a-z0-9_]` and inner dots only, and that is not an oversight. A handle is an address people
 * type and read aloud; homograph attacks on a follow-someone-by-name flow are
 * not theoretical. A Cyrillic "а" fails here, which is the point.
 *
 * Takes the RAW input and normalises internally, so a caller cannot forget to.
 */
export function isHandleValid(
  input: string,
): { ok: true; handle: string } | { ok: false; reason: HandleFailure } {
  const h = normaliseHandle(input);
  if (h.length < HANDLE_MIN) return { ok: false, reason: 'too_short' };
  if (h.length > HANDLE_MAX) return { ok: false, reason: 'too_long' };
  // Dots too (`itsnoddy.dev`, the owner, 2 Oct), as Instagram allows them:
  // never first or last, never two together, so a handle cannot pass for a
  // file name or a domain fragment like `..` or `.com`.
  if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(h)) return { ok: false, reason: 'bad_characters' };
  if (h.startsWith(HANDLE_PLACEHOLDER_PREFIX)) return { ok: false, reason: 'reserved' };
  if (RESERVED_HANDLES.includes(h)) return { ok: false, reason: 'reserved' };
  return { ok: true, handle: h };
}

/** True when the app must run the handle flow before anything social. */
export function needsHandle(handle: string): boolean {
  return handle.startsWith(HANDLE_PLACEHOLDER_PREFIX);
}

/**
 * A first suggestion for the handle field, from the imported TV Time name.
 *
 * Deliberately lossy and deliberately allowed to fail: it strips what the rule
 * forbids rather than transliterating, because a name in Arabic or Japanese
 * has no honest ASCII handle and inventing one ("user4821") is worse than an
 * empty field the user fills in themselves. `null` means "leave it blank".
 *
 * The suggestion is a starting point, never a claim: the server owns
 * uniqueness and refuses a taken handle whatever the app pre-filled.
 */
/**
 * A NAME TO SHOW PEOPLE, from something that may be an email address.
 *
 * The username comes from a TV Time export, and TV Time let people sign up
 * with their address as their name. That name becomes the public display name
 * and the suggested handle — so an address ends up printed on a profile page
 * for anyone to read, by nobody's decision.
 *
 * Seen on a store reviewer's profile, which was publicly showing the owner's
 * own review address: they had typed it in as their username because the review
 * notes told them to, then signed in with their own Google account.
 *
 * The part before the `@` is a name somebody chose; everything after it is
 * routing. The `+tag` goes too — it is addressing, not identity.
 */
export function displayNameFrom(username: string | null | undefined): string | null {
  const raw = (username ?? '').trim();
  if (!raw) return null;
  const at = raw.indexOf('@');
  // Not an address unless there is something on BOTH sides of the @.
  if (at <= 0 || at === raw.length - 1) return raw;
  const local = raw.slice(0, at);
  const plus = local.indexOf('+');
  const name = (plus > 0 ? local.slice(0, plus) : local).trim();
  return name || null;
}

export function suggestedHandle(name: string | null | undefined): string | null {
  // An address is not a name — see `displayNameFrom`. Without this, the handle
  // for "someone@gmail.com" was "someone_gmail_com".
  const from = displayNameFrom(name);
  if (!from) return null;
  const stripped = normaliseHandle(from)
    .replace(/[^a-z0-9_]+/g, '_') // spaces, dots and punctuation all become _
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, HANDLE_MAX);
  // Trimming to the maximum can leave a trailing separator behind.
  const trimmed = stripped.replace(/_+$/g, '');
  /**
   * A HANDLE MUST STILL RESEMBLE THE NAME IT CAME FROM.
   *
   * The rule above keeps `[a-z0-9_]` and turns everything else into an
   * underscore, which is right for spaces and punctuation and wrong for entire
   * writing systems: "محمود" reduces to nothing, and "محمود123" reduces to
   * "123" — a valid handle that is claimed silently on somebody's behalf and
   * means nothing to anyone.
   *
   * So a suggestion has to carry at least one latin letter. Names that survive
   * intact are unaffected; names that do not fall through to the handle screen,
   * where the person picks their own instead of being assigned a number.
   *
   * This is the SUGGESTION rule only. A handle somebody types for themselves is
   * still judged by `isHandleValid`, which allows digits — choosing "@123" is
   * their business; being given it is not.
   */
  if (!/[a-z]/.test(trimmed)) return null;
  return isHandleValid(trimmed).ok ? trimmed : null;
}

/**
 * The locale key for an `ApiError.code`.
 *
 * The server's English `message` never reaches a user (see the header of
 * `api.ts`): OpenTV ships in six languages and the server does not know which
 * one this phone is in. Codes come across the wire, strings come out of the
 * locale files, and this is the only join between them.
 *
 * The return type is a literal union deliberately, not `string`: it is
 * assignable to `LocaleKey`, so a key deleted from en.json breaks the build
 * here rather than rendering as the raw key on a user's screen.
 *
 * The default is `community.error.generic` rather than a thrown error — a
 * failure path must never fail. Unknown codes are the ones most likely to
 * appear after a server change, which is exactly when the app must still say
 * something sensible.
 */
export function communityErrorKey(
  code: string,
):
  | 'community.error.network'
  | 'community.error.rateLimited'
  | 'community.error.signInRejected'
  | 'community.error.handleTaken'
  | 'community.error.handleInvalid'
  | 'community.error.emailUnverified'
  | 'community.error.listFull'
  | 'community.error.generic' {
  switch (code) {
    case 'network':
      return 'community.error.network';
    case 'rate_limited':
      return 'community.error.rateLimited';
    case 'unauthenticated':
    case 'forbidden':
      return 'community.error.signInRejected';
    case 'handle_taken':
      return 'community.error.handleTaken';
    case 'handle_invalid':
      return 'community.error.handleInvalid';
    // Its own string, and not folded into `signInRejected`: this one is not a
    // refusal, it is an unfinished step, and the app has a screen for it.
    case 'email_unverified':
      return 'community.error.emailUnverified';
    // A shared list or together at its ceiling. It was `forbidden`, and read
    // as "That sign-in wasn't accepted" to somebody joining a full sofa.
    case 'list_full':
      return 'community.error.listFull';
    default:
      return 'community.error.generic';
  }
}

/** The locale key explaining why a handle is refused, before any round trip. */
export function handleFailureKey(
  reason: HandleFailure,
):
  | 'community.handle.errTooShort'
  | 'community.handle.errTooLong'
  | 'community.handle.errCharacters'
  | 'community.handle.errReserved' {
  switch (reason) {
    case 'too_short':
      return 'community.handle.errTooShort';
    case 'too_long':
      return 'community.handle.errTooLong';
    case 'bad_characters':
      return 'community.handle.errCharacters';
    case 'reserved':
      return 'community.handle.errReserved';
  }
}

/**
 * Builds the `/movie/[name]` route, carrying along whatever identity/preview
 * hints the caller already has in hand (a search or catalog row usually has a
 * poster and year right there — losing them on navigation is what left the
 * detail screen blank for anything not yet in the library).
 *
 * `tvdbId` rides along the same way: a TheTVDB-first catalog hit (search,
 * Explore, Discover) always carries one and never a `tmdbId`, and without it
 * the movie screen had no identity to fetch real detail by at all — TheTVDB
 * has no name-search precise enough to stand in for a direct id lookup.
 *
 * `poster` is a full URL, so it's percent-encoded like any other query value
 * — `encodeURIComponent` on the whole querystring segment, not just the path.
 * Every param is optional and omitted entirely when absent, so a bare
 * imported title with nothing to offer still produces the same plain route
 * it always has.
 */
export function movieRoute(
  name: string,
  hints: { tmdbId?: number | null; tvdbId?: number | null; poster?: string | null; year?: string | null } = {},
): string {
  const parts: string[] = [];
  if (hints.tmdbId != null) parts.push(`tmdbId=${encodeURIComponent(String(hints.tmdbId))}`);
  if (hints.tvdbId != null) parts.push(`tvdbId=${encodeURIComponent(String(hints.tvdbId))}`);
  if (hints.poster) parts.push(`poster=${encodeURIComponent(hints.poster)}`);
  const year = movieYear(hints.year);
  if (year) parts.push(`year=${encodeURIComponent(year)}`);
  return `/movie/${encodeURIComponent(name)}${parts.length ? `?${parts.join('&')}` : ''}`;
}

/**
 * Which row a movie route actually means, given what was tapped to get there
 * (a candidate — always a name, a tmdbId only when the tap came from a
 * search/catalog result rather than a bare imported title) and the rows
 * already in the library.
 *
 * This is the fix for routing `/movie/[name]` by title: two different films
 * can share a display name ("Amado" 2011 vs. 2022), so once a candidate
 * carries a real tmdbId it is checked against every row's tmdbId FIRST, and
 * wins outright the moment one matches — before name is even considered.
 * That check has to run as its own pass, not by folding it into a single
 * `rows.find(movieIdentityMatches(...))` scan: `movieIdentityMatches` falls
 * back to a name compare for any row that itself has no tmdbId, so if such a
 * same-named row happened to sit earlier in `rows` than the true tmdbId
 * match, a naive single-pass scan could return the wrong one. Checking every
 * row's tmdbId before ever consulting a name removes that ordering hazard.
 *
 * When no row's tmdbId matches — including when the candidate has none at
 * all, true for the overwhelming majority of rows, since a GDPR-imported
 * movie is never matched against TMDB — name is the only evidence there is,
 * so it decides, exactly as `getMovie()` already does today. That includes
 * the case where an existing row has no tmdbId of its own: a real tmdbId on
 * the candidate still can't distinguish itself from that row, so this falls
 * back to matching it by name. That is a deliberate, known limitation (an
 * imported, unmatched row can still collapse with an unrelated same-named
 * add) left as-is for the owner to decide, not something this function
 * papers over.
 *
 * `tmdbId === 0` is TheTVDB-match sentinel (see `movieMatchState`), not a
 * real TMDB id — it is falsy, so it is never used to decide identity here
 * either, on the candidate side or the row side, same as `movieIdentityMatches`.
 */
export function resolveMovieRow<T extends MovieLibraryEntry>(candidate: MovieIdentityCandidate, rows: readonly T[]): T | null {
  if (candidate.tmdbId) {
    const byId = rows.find((r) => r.tmdbId === candidate.tmdbId);
    if (byId) return byId;
  }
  // The year has to come along. Dropping it here was the bug: TheTVDB gives
  // movies no TMDB id, so for two films sharing a title BOTH candidates fall
  // to the name compare, and tapping "Amado" (2011) opened "Amado" (2022)
  // simply because that row was found first.
  // And the ids come along too (2.4.5): a row holding a DIFFERENT real TMDB id
  // is a different film. Search's Kuwaiti "Negative" (2017, 1007551) opened the
  // library's American "Negative" (2017, 452410) on name and year alone.
  return rows.find((r) => movieIdentityMatches(candidate, r)) ?? null;
}

// ---- search catalogue merge -------------------------------------------------

type SearchHit = { kind: 'tv' | 'movie'; title: string; sub: string; tmdbId?: number | null };

/**
 * The four-digit year embedded in a catalog row's `sub` line ("2026",
 * "2 seasons • BBC"), the only place either provider's search result carries
 * one. Used purely to tell same-titled rows apart when de-duping, same idea
 * as `movieYear` but reading out of free text instead of a dedicated field.
 */
function searchHitYear(sub: string): string {
  return (sub.match(/\b(\d{4})\b/) ?? [])[1] ?? '';
}

function searchDedupeKey(h: SearchHit): string {
  return `${h.kind}:${h.title.trim().toLowerCase()}:${searchHitYear(h.sub)}`;
}

/**
 * The same title and year is the same film UNLESS both rows name a TMDB id and
 * the ids differ (2.4.5): TheTVDB's "Negative" (2017) must not swallow TMDB's
 * Kuwaiti "Negative" (2017), a different film. Without an id on both sides,
 * title and year are all there is, or every film would be listed twice.
 */
function sameSearchHit(a: SearchHit, b: SearchHit): boolean {
  if (a.kind !== b.kind) return false;
  // One TMDB id is one title in any language: a TheTVDB row and its TMDB twin,
  // or two spellings of one film, collapse even when the names read differently.
  if (a.tmdbId && b.tmdbId) return a.tmdbId === b.tmdbId;
  // Otherwise the year must match and the titles must be the same forgivingly —
  // accents, punctuation, spacing and "&"/"and" aside, but NOT the trailing
  // "2"/"3" (or II/III): a sequel keeps its own row, never merged into part one.
  return searchHitYear(a.sub) === searchHitYear(b.sub) && (sameTitleLoose(a.title, b.title) || searchDedupeKey(a) === searchDedupeKey(b));
}

/**
 * One result list from both catalogues, best-first.
 *
 * INTERLEAVED, NOT APPENDED, and that is the whole point of the function.
 *
 * Concatenating ranks TheTVDB's thirtieth row above TMDB's sixth, which throws
 * away the only thing a search API tells you for free: how well each row
 * matched. The search screen then shows the first twenty, so a good hit from
 * the shorter list falls off the end of a list it should have been near the top
 * of — the "partner" report was exactly this, once the fallback started running
 * at all.
 *
 * Taking one from each in turn keeps both catalogues' own ordering intact while
 * letting neither bury the other, and TheTVDB goes first on each pair because
 * it is the primary source and carries the ids the library keys on.
 *
 * Duplicates are matched on kind, title and year rather than id, because the
 * two catalogues number the same film differently — an id comparison would
 * agree with itself and show everything twice.
 */
export function mergeSearchFallback<T extends SearchHit>(primary: readonly T[], supplement: readonly T[]): T[] {
  // THE THETVDB COPY ALWAYS WINS, wherever it sits in its list. Interleaving
  // met TMDB's Better Call Saul (its #1) before TheTVDB's (#2) and dropped the
  // wrong one: a row with no TheTVDB id, so search showed it twice beside the
  // library copy and never marked it as added (11 Nov). A supplement row is
  // only ever for what TheTVDB does not have.
  const out: T[] = [];
  for (let i = 0; i < Math.max(primary.length, supplement.length); i++) {
    for (const [row, isPrimary] of [[primary[i], true], [supplement[i], false]] as const) {
      if (!row) continue;
      if (out.some((o) => sameSearchHit(o, row)) || (!isPrimary && primary.some((p) => sameSearchHit(p, row)))) continue;
      out.push(row);
    }
  }
  return out;
}

/**
 * SEARCH, MOST POPULAR FIRST (2.4.0). TheTVDB's /search carries no popularity and
 * its own order is poor ("Better" -> Better Call Saul is not in its top 8), so each
 * TheTVDB row borrows the popularity of the TMDB row with the same kind+title+year
 * (already fetched in parallel, no extra request).
 *
 * ONLY THE ROWS WITH A POPULARITY MOVE, and only among their own places. A row
 * nobody can rank stays exactly where the merge put it. TheTVDB answers in the
 * user's language and TMDB here in English, so in Arabic almost nothing matches:
 * sorting everything sank every TheTVDB row below TMDB-only copies with no id.
 * This way an unmatched list keeps the pre-2.4.0 order, and a matched one
 * ("Better", "Better Call Saul") still swaps. Ties keep the incoming order,
 * which `rankByQuery` already made exact-name-first.
 */
export function rankSearchByPopularity<T extends SearchHit & { popularity?: number }>(
  primary: readonly T[],
  supplement: readonly T[],
  query = '',
): T[] {
  const merged = mergeSearchFallback(
    primary.map((r) => ({ ...r, popularity: r.popularity ?? supplement.find((s) => s.popularity != null && sameSearchHit(r, s))?.popularity })),
    supplement,
  );
  const slots = merged.flatMap((r, i) => (r.popularity != null ? [i] : []));
  const ranked = slots
    .map((i) => ({ r: merged[i], i }))
    .sort((a, b) => b.r.popularity! - a.r.popularity! || a.i - b.i);
  const out = merged.slice();
  slots.forEach((slot, k) => { out[slot] = ranked[k].r; });
  // THE EXACT NAME STAYS IN THE TOP TWO. Popularity alone sent the 2023 show
  // "Better" (2.8) to the bottom of a search for "Better": the one result the
  // person typed letter for letter, unfindable.
  const q = query.trim().toLowerCase();
  const exact = q ? out.findIndex((r) => r.title.trim().toLowerCase() === q) : -1;
  if (exact > 1) out.splice(1, 0, ...out.splice(exact, 1));
  return out;
}

/**
 * Whether a periodic background resync should actually run this time.
 *
 * Rescheduling every episode reminder means cancelling all pending
 * notifications, walking every episode of every followed show, and issuing one
 * native scheduling call per reminder. That is fine occasionally and far too
 * expensive to do on every trip to the background: a user reported buttons
 * lagging for seconds after switching to another app and back, because the
 * resync kicked off as they left and was still running when they returned.
 *
 * Nothing it computes changes minute to minute — reminders are for episodes
 * airing days ahead — so a gap between runs costs nothing and removes the
 * stall. A `lastAt` in the future (clock changed, restored backup) is treated
 * as "run now" rather than blocking resyncs until the clock catches up.
 */
export function shouldResync(lastAt: number | null | undefined, now: number, minGapMs: number): boolean {
  if (lastAt == null || !Number.isFinite(lastAt) || lastAt <= 0) return true;
  if (lastAt > now) return true;
  return now - lastAt >= minGapMs;
}

// ── community ratings ────────────────────────────────────────────────────────
//
// Three pure readings of what `GET /v1/aggregates` hands back. The network,
// the cache and the screen all live in `community-ratings.ts`; the arithmetic
// lives here so it can be tested without a fetch or a database.

/**
 * Whether a cached aggregate may still be shown without refetching.
 *
 * The TTL is the server's own: `Cache-Control: public, max-age=300`. Matching
 * it exactly means the phone never asks for something the edge would answer
 * from cache anyway, and never shows a number older than the edge would.
 *
 * A `fetchedAt` in the FUTURE is stale, not fresh-forever. A restored backup or
 * a corrected clock can put a timestamp ahead of `now`; treating that as fresh
 * would freeze the number until the clock caught up — which for a manual
 * timezone fix could be hours. Same reasoning as `shouldResync` above.
 *
 * Exactly at the TTL counts as stale: `max-age=300` means "good for 300
 * seconds", and the 300th is the first one it is not.
 */
export function aggregateFresh(
  fetchedAt: number | null | undefined,
  now: number,
  ttlMs: number,
): boolean {
  if (fetchedAt == null || !Number.isFinite(fetchedAt) || fetchedAt <= 0) return false;
  if (fetchedAt > now) return false;
  return now - fetchedAt < ttlMs;
}

// ── the background prefetch of aggregates ────────────────────────────────────
//
// WHY THIS EXISTS AT ALL. Every community percentage in the app used to arrive
// on demand: open a show, one request for that season; open a film, one request
// for that film. Which means a library of two hundred titles showed no
// percentages anywhere until the user had opened two hundred screens, one at a
// time, and the owner's complaint — "I have to open one each time" — is an
// exact description of that design rather than a bug in it.
//
// The server has supported the bulk form since the first version of
// `GET /v1/aggregates`: `?t=source:key[:season:episode]` repeated, up to
// `MAX_TARGETS` of them, edge-cached for everybody at once. So the fix is not a
// new endpoint, it is asking for a hundred at a time in the background instead
// of one at a time in front of the user.
//
// WHAT IS NOT PREFETCHED, AND WHY. Not the watch history. A seven-year archive
// is tens of thousands of episodes, which is hundreds of requests, which would
// break the whole free-tier assumption of `backend/docs/PLAN.md` §4 (~5
// requests per user per day) on its own. Only what the user RATED: it is the
// smaller set by an order of magnitude, it is the set the percentages are drawn
// under, and it is the set the user will recognise.

/** `MAX_TARGETS` in `backend/src/pure.ts`. More than this in one call is a 400. */
export const PREFETCH_TARGET_CHUNK = 100;

/** One target string, in the grammar `parseTargets` reads. */
export type PrefetchEpisode = { showId: number; season: number; episode: number };
export type PrefetchMovie = { name: string; year: string | null };

function isCountingNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

/**
 * Every target the user could see a number for, as the server spells them.
 *
 * THE GRAMMAR IS NOT NEGOTIABLE and is `parseTargets` in `backend/src/pure.ts`:
 * the source up to the FIRST colon, then a remainder whose LAST TWO
 * colon-separated parts are the season and episode if and only if both are runs
 * of digits. Two consequences this builder is written around:
 *
 *  - A show/film-level target must carry NO colons in its remainder at all.
 *    `title:dune-part-two|2024` parses (one part, season/episode default to
 *    -1/-1, which is the row `postRating` writes with `season: null`). A film
 *    key can hold `|`, which the split never looks at — that is why the film
 *    identity uses a pipe and not a colon.
 *  - `parts.length === 2` is rejected OUTRIGHT by the server ("half a pair"), so
 *    an episode target must always carry both numbers, never just a season.
 *
 * SKIPPED RATHER THAN GUESSED: a rating whose show is no longer in the library
 * (a stale TheTVDB id the split-id migration re-keyed), a negative or
 * fractional season, and a film whose title slugs to nothing. Each of those
 * would still cost one of the hundred slots in a chunk and could only ever come
 * back empty.
 *
 * Sorted and deduplicated, because the run's cursor is a string comparison
 * against this same order — see `prefetchRemaining`.
 */
export function buildPrefetchTargets(input: {
  episodes: readonly PrefetchEpisode[];
  movies: readonly PrefetchMovie[];
  knownShowIds: ReadonlySet<number>;
}): string[] {
  const out = new Set<string>();

  for (const e of input.episodes) {
    if (!isCountingNumber(e.showId) || e.showId <= 0) continue;
    if (!input.knownShowIds.has(e.showId)) continue;
    if (!isCountingNumber(e.season) || !isCountingNumber(e.episode)) continue;
    out.add(`tvdb:${e.showId}:${e.season}:${e.episode}`);
  }

  for (const m of input.movies) {
    const name = (m.name ?? '').trim();
    if (!name) continue;
    const key = targetKey('title', { title: name, year: m.year });
    // `slug|year` with an empty slug is `|2011` — a stable key, but not one any
    // vote was ever filed under, because the film screen would not have had a
    // title to show either.
    if (key.startsWith('|')) continue;
    out.add(`title:${key}`);
  }

  return [...out].sort();
}

/**
 * Whether the background sweep may run again.
 *
 * Inverted `aggregateFresh`, deliberately rather than a second clock rule: a
 * timestamp in the FUTURE (restored backup, corrected timezone) reads as stale
 * there, so it reads as DUE here instead of locking the prefetch out until the
 * clock catches up. A run that never happened is due for the same reason.
 */
export function prefetchDue(
  lastRunAt: number | null | undefined,
  now: number,
  windowMs: number,
): boolean {
  return !aggregateFresh(lastRunAt, now, windowMs);
}

/**
 * What a resumed sweep has left to do.
 *
 * The cursor is the LAST TARGET STRING sent, not an index, for the same reason
 * `runKeyedSeed`'s is a sort key: targets appear and disappear between runs as
 * the user rates things, and an ordinal would silently step over a row that
 * sorted in behind the bookmark. An empty cursor is a sweep starting over.
 */
export function prefetchRemaining(targets: readonly string[], cursor: string): string[] {
  return cursor ? targets.filter((t) => t > cursor) : [...targets];
}

/**
 * The community's score out of 10, or null when nobody has scored it.
 *
 * WHY `score_sum / vote_count` AND NOT SOMETHING CLEVERER. The server exposes
 * the two raw columns deliberately (`backend/src/routes/ratings.ts`,
 * `shapeAggregate`) because `rating_aggregates` carries no `scored_count`:
 * `vote_count` counts *people who voted*, and an emotion-only vote is a person
 * who voted. So this average is "average of the votes cast", with emotion-only
 * votes contributing 0 to the sum and 1 to the divisor — it drags the number
 * down, and that is the documented, intended reading
 * (backend/docs/IMPLEMENTATION.md Step 2, "The delta logic").
 *
 * DO NOT "FIX" THIS by dividing by some inferred count of scored votes. That
 * count does not exist anywhere in the schema, so any client-side attempt to
 * reconstruct it would be a guess, and it would disagree with every other
 * client. If the reading is ever to change it changes on the server, by adding
 * the column, not here.
 *
 * One decimal: a 1–10 scale with thousands of voters moves in tenths, and a
 * figure that renders as "8" next to five stars reads like a star count.
 */
/**
 * The average of the votes that actually carried a SCORE.
 *
 * WHY `score_sum / vote_count` IS WRONG, and it has been wrong all along:
 * `vote_count` counts every ratings row, and a row can be emotions with no
 * score at all — somebody tapped "shocked" and moved on. Those rows add one to
 * the denominator and nothing to the numerator, so every episode where people
 * reacted without rating reads LOWER than anybody voted. The server's own
 * comment says it cannot fix this: the schema has no `scored_count`.
 *
 * `score_counts` does have it. It is the distribution — how many people gave
 * each score — so the mean over scored votes is arithmetic on numbers that are
 * all there. Returns null when nothing was scored, which is the honest answer
 * for an episode that only collected reactions.
 *
 * Keys arrive as strings ("10": 3) because JSON has no integer keys, and from
 * an untrusted blob another client wrote — anything unparseable is skipped
 * rather than thrown over.
 */
export function communityScoreFromCounts(
  counts: Record<string, number> | null | undefined,
): number | null {
  if (!counts || typeof counts !== 'object') return null;
  let votes = 0;
  let total = 0;
  for (const [score, n] of Object.entries(counts)) {
    const value = Number(score);
    const times = Number(n);
    if (!Number.isFinite(value) || !Number.isFinite(times) || times <= 0) continue;
    votes += times;
    total += value * times;
  }
  return votes > 0 ? Math.round((total / votes) * 10) / 10 : null;
}

export function communityScore(voteCount: number, scoreSum: number): number | null {
  if (!Number.isFinite(voteCount) || voteCount <= 0) return null;
  if (!Number.isFinite(scoreSum)) return null;
  return Math.round((scoreSum / voteCount) * 10) / 10;
}

export type TopEmotion = { emotion: string; percent: number };

/**
 * The emotion most people picked, and its share of the emotions cast.
 *
 * Accepts either the parsed object the API returns or the raw JSON string a
 * cache round-trip might hand back, and answers null for anything unusable —
 * absent, empty, malformed, or all zeroes. A blob of JSON written by another
 * client is untrusted input; it must never throw on the way to a render.
 *
 * TIES BREAK ALPHABETICALLY. Two emotions on 40 each is common early on, and
 * `Object.entries` order is insertion order, which the server's `json_set`
 * upserts reorder as counts move. Without a deterministic rule the label would
 * flip between two equal winners on every refresh — visible, and read as a bug.
 *
 * The percentage is of emotions cast, not of `vote_count`: score-only votes
 * carry no emotion, and counting them in the denominator would make "62% found
 * it scary" mean "62% of everyone, including the people who said nothing about
 * how it felt", which is not what the sentence says.
 */
export function topEmotion(counts: unknown): TopEmotion | null {
  let parsed: unknown = counts;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  let total = 0;
  let best: TopEmotion | null = null;
  let bestCount = 0;
  for (const [emotion, raw] of Object.entries(parsed as Record<string, unknown>)) {
    const n = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
    if (n === 0) continue;
    total += n;
    if (n > bestCount || (n === bestCount && best !== null && emotion < best.emotion)) {
      bestCount = n;
      best = { emotion, percent: 0 };
    }
  }
  if (!best || total <= 0) return null;
  return { emotion: best.emotion, percent: Math.round((bestCount / total) * 100) };
}

// ── the distribution, the way the design asks for it ─────────────────────────
//
// design/referance/12-episode-page-top.png is a column of percentages under
// every star and under every emotion tile — "BAD 0% · OK 0% · GOOD 5% · GREAT
// 13% · WOW 82%" — not a single mean. A mean cannot say "82% gave it five
// stars", which is the whole sentence the screen is making.

/** The server's score buckets, in star order: one star is a 2, five stars a 10.
 *
 *  Locked to `tellCommunity` in the episode and film screens, both of which
 *  send `(starIndex + 1) * 2`. A doubling, not a rescale, so nothing ever lands
 *  between the app's own five steps. Anything outside this set — a half-star
 *  build sending odd scores, a hand-written row, a future scale — is IGNORED
 *  rather than thrown on: this runs during render on a blob of JSON written by
 *  some other client, and a render must not be able to fail because of it. */
const SCORE_BUCKETS = [2, 4, 6, 8, 10] as const;

/**
 * Largest remainder, so a column of percentages reads as 100 and not as 101.
 *
 * WHY NOT `Math.round` PER SLICE, which is what everyone writes first. Round
 * each share independently and the errors do not cancel: three votes split
 * 1/1/1 rounds to 33/33/33 and reads as 99, while 1/1/1/1/2 on six rounds to
 * 17/17/17/17/33 and reads as 101. The design's own numbers (0/0/5/13/82) sum
 * to exactly 100, and a user reading five figures in a row WILL add them up.
 *
 * The rule: floor every share, then hand the leftover points out one at a time
 * to the largest fractional remainders. Ties go to the earlier index — stars
 * are ordered, so "the lower star keeps the point" is at least a rule, where
 * `Object.entries` order is whatever the server's last `json_set` produced.
 *
 * Returns integers summing to exactly 100 whenever `total > 0`.
 */
function largestRemainder(counts: readonly number[], total: number): number[] {
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((c) => (c / total) * 100);
  const out = exact.map((v) => Math.floor(v));
  let left = 100 - out.reduce((a, b) => a + b, 0);
  // Indices by descending remainder; a stable sort keeps ties in index order.
  const order = exact
    .map((v, i) => ({ i, rem: v - Math.floor(v) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; left > 0 && k < order.length; k++, left--) {
    const slot = order[k];
    if (slot) out[slot.i] = (out[slot.i] ?? 0) + 1;
  }
  return out;
}

/** Only finite, positive numbers count. Everything else is a zero, never a throw. */
function countAt(counts: Record<string, unknown>, key: string): number {
  const raw = counts[key];
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/** A counts blob from the API, or the JSON string a cache round-trip may hand
 *  back, reduced to a plain object. Anything unusable becomes null. */
function countsObject(counts: unknown): Record<string, unknown> | null {
  let parsed: unknown = counts;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
}

/**
 * The five star shares, index 0–4 for one to five stars, or null for no data.
 *
 * THE DENOMINATOR IS THE SCORED VOTES — the SUM OF `score_counts`' values —
 * NOT `vote_count`, and it always has been (`total`, below). `vote_count` counts
 * people who voted, and an emotion-only vote is a person who voted (see
 * `communityScore` above) — dividing by it would make the five figures sum to
 * something less than 100 on any episode where somebody picked a face without
 * picking a star, and the design's column is plainly a distribution of the
 * ratings given. `voteCount` is still taken, and still decides: a rollup
 * claiming nobody voted has nothing to show whatever its blob says, and the
 * two can disagree while the server's nightly `counter_repair` catches up.
 */
/*
 * `halves` (2.0.0) is for the half-star screens — films, and episodes the day
 * after — which send odd scores. Under five labelled stars a 7 has to stand
 * under one of them, and it stands under the fourth: half rounds up, the rule
 * every importer here uses. Off, an odd score is ignored, as it was before
 * anything here could send one.
 */
export function starPercents(counts: unknown, voteCount: number, halves = false): number[] | null {
  if (!Number.isFinite(voteCount) || voteCount <= 0) return null;
  const obj = countsObject(counts);
  if (!obj) return null;

  const raw = SCORE_BUCKETS.map((b) => countAt(obj, String(b)) + (halves ? countAt(obj, String(b - 1)) : 0));
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  return largestRemainder(raw, total);
}

/** One half-star step of the full breakdown: 10 is five stars, 1 is half a star. */
export type RatingStep = { ten: number; count: number; percent: number };

/**
 * THE WHOLE DISTRIBUTION, for the line under "Episode info" / the film's stars
 * and the sheet it opens (2.0.0) — TV Time's "★★★★★ 4.9/5", with the ten rows
 * behind it.
 *
 * `average` is in STARS, to one decimal, computed from every score as given —
 * 7 counts as 3.5 — never from the five rounded buckets above, which would
 * quietly move every half up to the next star and read a room of 3.5s as 4.0.
 *
 * `steps` runs 5 stars down to half a star, all ten always present (a 0% step
 * is a row with an empty bar, not a missing row), with the same
 * largest-remainder rounding as `starPercents` so the column reads 100.
 *
 * Only whole scores 1–10 count; anything else in the blob is somebody else's
 * scale and is skipped, as everywhere here. Null when nothing was scored,
 * which hides the line rather than printing "0.0/5".
 */
export function ratingBreakdown(counts: unknown): { average: number; count: number; steps: RatingStep[] } | null {
  const obj = countsObject(counts);
  if (!obj) return null;
  const tens = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  const raw = tens.map((ten) => countAt(obj, String(ten)));
  const count = raw.reduce((a, b) => a + b, 0);
  if (count <= 0) return null;
  const sum = raw.reduce((a, n, i) => a + n * (tens[i] ?? 0), 0);
  const percents = largestRemainder(raw, count);
  return {
    average: Math.round((sum / count / 2) * 10) / 10,
    count,
    steps: tens.map((ten, i) => ({ ten, count: raw[i] ?? 0, percent: percents[i] ?? 0 })),
  };
}

/**
 * Every emotion's share of the SELECTIONS cast, keyed by the server's name.
 *
 * `{}` — never null — for absent, empty, malformed or all-zero input, so the
 * caller renders one shape and a lookup miss is simply "no percentage here".
 *
 * THE DENOMINATOR IS THE SUM OF THE COUNTS, AND `vote_count` IS NOT AN INPUT
 * AT ALL. Since the set contract (backend commit d844861) a person's feelings
 * are a SET: `emotion_counts` counts SELECTIONS while `vote_count` counts
 * PEOPLE, so the two are not on the same scale and one cannot be a share of the
 * other. One person who picked shocked and thrilled is `{shocked:1,thrilled:1}`
 * against a `vote_count` of 1 — over `vote_count` that reads 100%/100%, which
 * is what the film screen actually printed. Over the two selections it reads
 * 50%/50%, which is what it means.
 *
 * Passing `vote_count` in as a gate was also wrong in its own right: it made a
 * rollup mid-repair (counts present, count drifted to 0) hide figures it holds.
 * The counts alone decide.
 *
 * Names are NOT filtered against the app's twelve. An unknown emotion from a
 * newer client still belongs in the denominator — dropping it would inflate
 * everything else — and the screen simply has no tile to hang it under.
 */
export function emotionPercents(counts: unknown): Record<string, number> {
  const obj = countsObject(counts);
  if (!obj) return {};

  // Sorted so the ordering fed to the tie-break is the blob's key order made
  // deterministic, rather than whatever order the server's json_set left.
  const names = Object.keys(obj).sort();
  const raw = names.map((n) => countAt(obj, n));
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return {};

  const pct = largestRemainder(raw, total);
  const out: Record<string, number> = {};
  names.forEach((n, i) => {
    out[n] = pct[i] ?? 0;
  });
  return out;
}

/**
 * The figure under each face in "Who was your favourite?" — character name to
 * whole percent, summing to 100 by the same largest-remainder rule the feelings
 * tiles use.
 *
 * THE DENOMINATOR IS THE SUM OF THE VOTES, NOT `total`, and the two are only
 * incidentally the same. `total` counts PEOPLE and the server maintains it on
 * write, so a rollup mid-repair — counts present, `total` drifted — would
 * otherwise print percentages that do not add up, or none at all. The votes
 * being divided are the only numbers guaranteed to be consistent with each
 * other. `total` is still taken, and still respected: a server that reports
 * nobody has voted is believed even if a stale `counts` blob says otherwise,
 * because that is the shape a just-recounted empty row has.
 *
 * Malformed input is {} and never a throw — this is called during render, from
 * a blob that survived a cache round trip. Nothing here can take a screen down.
 */
export function characterPercents(items: unknown, total?: unknown): Record<string, number> {
  if (typeof total === 'number' && Number.isFinite(total) && total <= 0) return {};
  if (!Array.isArray(items)) return {};

  // Name → votes, folded first so a blob that repeats a name cannot be counted
  // twice and cannot produce two rows for one face.
  const counts = new Map<string, number>();
  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const it = raw as { character?: unknown; votes?: unknown };
    if (typeof it.character !== 'string' || it.character.length === 0) continue;
    const votes = it.votes;
    if (typeof votes !== 'number' || !Number.isFinite(votes) || votes <= 0) continue;
    counts.set(it.character, (counts.get(it.character) ?? 0) + Math.floor(votes));
  }
  if (counts.size === 0) return {};

  // Sorted for the same reason `emotionPercents` sorts: the tie-break inside
  // largestRemainder must not depend on the server's key order.
  const names = [...counts.keys()].sort();
  const raw = names.map((n) => counts.get(n) ?? 0);
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0) return {};

  const pct = largestRemainder(raw, sum);
  const out: Record<string, number> = {};
  names.forEach((n, i) => {
    out[n] = pct[i] ?? 0;
  });
  return out;
}

// ── comments ─────────────────────────────────────────────────────────────────
//
// The pure half of Phase 4. Everything here mirrors a rule the server also
// enforces (`backend/src/pure.ts`, `backend/src/routes/comments.ts`); none of
// it is the authority. The server is. These exist so the app can refuse an
// impossible action before spending a round trip on it, and so the reasons it
// refuses are testable without a network.

/**
 * Counted in CODE POINTS, matching `COMMENT_BODY_MAX` and `validateCommentBody`
 * in `backend/src/pure.ts` exactly. A UTF-16 length would let a body of 1,400
 * emoji through the app and straight into a 400, and would make "10,000
 * characters" mean something different in Arabic than in English.
 */
export const COMMENT_BODY_MAX = 10000;

export type CommentBodyFailure = 'empty' | 'too_long';

/**
 * Why a composed comment cannot be sent, or null when it can.
 *
 * Trimmed first, like the server: a body of spaces and newlines is empty, not
 * short. An emoji-only body is VALID — it is a complete reaction, it is what
 * half of TV Time's comments were, and the code-point count above is what
 * keeps it from being measured as two characters per emoji.
 */
export function commentBodyError(text: string): CommentBodyFailure | null {
  const body = text.trim();
  if (body.length === 0) return 'empty';
  if ([...body].length > COMMENT_BODY_MAX) return 'too_long';
  return null;
}

/**
 * Replies are ONE LEVEL DEEP. A reply cannot be replied to.
 *
 * The server refuses a deeper one outright (`replyDepthOk`), so a UI that
 * offered the button would be offering a 400. Mirrored here rather than
 * imported because the rule is a product decision — "deeper threading is a
 * moderation problem wearing a feature costume" — and both halves must be able
 * to state it.
 */
export function canReplyTo(comment: { parent_id: string | null }): boolean {
  return comment.parent_id === null;
}

/**
 * Whether a comment's body must stay behind the tap-to-reveal.
 *
 * Revealing is per-comment and lives in the screen's state, never persisted:
 * the flag is the author's claim about their own text, and a reader who
 * revealed one spoiler last week has not agreed to see every spoiler forever.
 */
export function spoilerHidden(
  comment: { id: string; is_spoiler: number | boolean },
  revealedIds: ReadonlySet<string>,
): boolean {
  const flagged = comment.is_spoiler === true || comment.is_spoiler === 1;
  return flagged && !revealedIds.has(comment.id);
}

/**
 * WHY A COMMENT IS BEHIND A CURTAIN — the author's warning, or the reader's own
 * position in the story.
 *
 * The second is the one that was missing, and it is the one that matters more
 * often. Almost nobody ticks "this is a spoiler"; everybody minds being told
 * how a season ends. On a stranger's profile the feed crosses every title they
 * have ever watched, which is precisely where a reader meets discussion of
 * something they are three episodes into.
 *
 * `'flagged'` OUTRANKS `'unseen'`. An author who marked their own comment gets
 * the stronger label whether or not the reader has caught up, and turning the
 * unseen filter off must never uncover a comment its writer asked to be hidden.
 *
 * The reader's own comments are never hidden from them: they wrote it, they
 * know what is in it, and a curtain over your own words reads as a bug.
 */
/** The `meta` key behind the switch. Absent means ON — see the switch's note. */
export const HIDE_UNSEEN_KEY = 'hideUnseenSpoilers';

export type CurtainReason = 'flagged' | 'unseen' | null;

export function curtainReason(
  comment: { id: string; is_spoiler: number | boolean },
  revealedIds: ReadonlySet<string>,
  opts: { seen: boolean; mine: boolean; hideUnseen: boolean },
): CurtainReason {
  if (revealedIds.has(comment.id)) return null;
  if (comment.is_spoiler === true || comment.is_spoiler === 1) return 'flagged';
  if (opts.mine || opts.seen || !opts.hideUnseen) return null;
  return 'unseen';
}

/** The unit and count a timestamp reads as, or null when it is unparseable. */
export type RelativeTime = {
  key:
    | 'community.time.now'
    | 'community.time.minutes'
    | 'community.time.hours'
    | 'community.time.days'
    | 'community.time.weeks'
    | 'community.time.months'
    | 'community.time.years';
  count: number;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * "3 hours" as a key and a count, never as a formatted string.
 *
 * The formatting belongs to i18n — six languages, two of which pluralise on
 * rules English does not have — so this returns what to say and how many, and
 * `t()` decides how it reads. That also makes it testable without a locale.
 *
 * A FUTURE timestamp reads as "now", not as a negative age. Phone clocks are
 * wrong, servers stamp in UTC, and "in -2 minutes" is the kind of detail that
 * makes a whole screen look broken. Unparseable input returns null, and the
 * row simply shows no time rather than the word "Invalid Date".
 */
export function relativeTime(iso: string, now: number): RelativeTime | null {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;

  const ms = now - then;
  if (ms < MINUTE) return { key: 'community.time.now', count: 0 };
  if (ms < HOUR) return { key: 'community.time.minutes', count: Math.floor(ms / MINUTE) };
  if (ms < DAY) return { key: 'community.time.hours', count: Math.floor(ms / HOUR) };
  if (ms < 7 * DAY) return { key: 'community.time.days', count: Math.floor(ms / DAY) };
  if (ms < 30 * DAY) return { key: 'community.time.weeks', count: Math.floor(ms / (7 * DAY)) };
  if (ms < 365 * DAY) return { key: 'community.time.months', count: Math.floor(ms / (30 * DAY)) };
  return { key: 'community.time.years', count: Math.floor(ms / (365 * DAY)) };
}

/**
 * The locale key for a failure on the comment surface.
 *
 * Deliberately NOT folded into `communityErrorKey`: that one answers for the
 * sign-in and handle screens, where `not_found` and `too_large` genuinely have
 * nothing better to say than "something went wrong". Here they do — a comment
 * can be too long, and a comment can have been deleted while you were reading
 * it. Anything this surface has no specific words for falls through to the
 * shared mapping, so there is still exactly one default.
 */
export function commentErrorKey(
  code: string,
):
  | ReturnType<typeof communityErrorKey>
  | 'community.comments.errTooLong'
  | 'community.comments.errGone'
  | 'community.comments.sharedNoEdit'
  | 'community.comments.translateFailed' {
  switch (code) {
    // An edit refused because the comment went to CommsUni (maybe from
    // another phone): say why, not a generic failure.
    case 'shared':
      return 'community.comments.sharedNoEdit';
    // TRANSIENT, unlike `unavailable`. The row offers "try again" rather than
    // disappearing, because the model being busy says nothing about whether
    // this comment can ever be translated.
    case 'translate_failed':
      return 'community.comments.translateFailed';
    case 'too_large':
    case 'invalid_body':
      return 'community.comments.errTooLong';
    case 'not_found':
    // `forbidden` is what DELETE answers for a comment that is not yours AND
    // for one that does not exist — deliberately indistinguishable, so DELETE
    // cannot be used to discover which ids are real. The UI only offers delete
    // on your own rows, so on this surface it means the row is already gone.
    case 'forbidden':
      return 'community.comments.errGone';
    default:
      return communityErrorKey(code);
  }
}

/**
 * The server's report reasons, mirrored from `REPORT_REASONS` in
 * `backend/src/pure.ts`. Anything outside this list earns a 400, so the picker
 * is generated from it rather than hand-listed in JSX.
 */
export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'sexual', 'violence', 'spoiler', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** The label for a reason. A literal union, so a deleted key breaks the build. */
export function reportReasonKey(
  reason: ReportReason,
):
  | 'community.report.spam'
  | 'community.report.harassment'
  | 'community.report.hate'
  | 'community.report.sexual'
  | 'community.report.violence'
  | 'community.report.spoiler'
  | 'community.report.other' {
  return `community.report.${reason}` as const;
}

// ── profiles, following, notifications ───────────────────────────────────────
//
// The pure half of Phase 5. As with the comment rules above, none of this is
// the authority — the server is. `visibleProfileFields` in particular is a
// character-for-character mirror of `backend/src/pure.ts`, and it exists on
// this side so a cached profile cannot out-live the rule that hid half of it.

/** The four numbers a profile carries, as `ProfileCounts` on the server. */
export type ProfileCounts = {
  followers: number;
  following: number;
  comments: number;
  lists: number;
};

/** The fields the privacy rule acts on. Anything with these may be passed in. */
export type ProfileVisibility = {
  is_private: boolean;
  bio: string | null;
  links: unknown;
  counts: ProfileCounts | null;
};

/**
 * The `is_private` matrix, mirroring `visibleProfileFields` in
 * `backend/src/pure.ts` line for line.
 *
 * A private profile still returns its SHELL — handle, display name, avatar,
 * `is_private: true` — because you cannot ask to follow somebody you cannot
 * find. What it withholds is bio, links and counts, and it withholds them from
 * everyone except the owner and an accepted follower.
 *
 * WHY THE CLIENT REPEATS A SERVER RULE. The server already strips these before
 * they leave, so on a fresh read this function changes nothing. It earns its
 * place on the two paths where the server is not in the loop: a profile held in
 * state while the viewer unfollows, and any future cache. Both would otherwise
 * keep showing a bio the rule has since taken away.
 */
export function visibleProfileFields<T extends ProfileVisibility>(
  profile: T,
  viewerFollows: boolean,
  isSelf: boolean,
): T {
  if (!profile.is_private || isSelf || viewerFollows) return { ...profile };
  return { ...profile, bio: null, links: null, counts: null };
}

/**
 * The four states of the one button under a name.
 *
 * `follow`/`following` are the public pair this app has always had. `request`/
 * `requested` are their private-account counterparts: a private profile cannot
 * be followed by tapping, only ASKED, and the ask is a thing you can take back.
 *
 * The distinction that matters is `requested` vs `following`: a pending request
 * grants nothing — no bio, no counts, no shelves — so a screen that drew it as
 * "Following" would promise content it is about to not show.
 */
export type FollowPillState = 'follow' | 'following' | 'request' | 'requested';

/**
 * Which of the four to draw, from the two booleans the server sends plus the
 * profile's own privacy.
 *
 * ORDER IS THE RULE. `followed_by_me` wins over `follow_requested_by_me`
 * because an accepted request leaves both rows true for as long as it takes the
 * server to clear the pending one, and "Following" is the truthful half of that
 * overlap. Privacy is consulted LAST and only to choose the verb for a stranger
 * — a private account you already follow says Following, exactly like a public
 * one, because from here the two are the same relationship.
 */
export function followPillState(
  followedByMe: boolean,
  requestedByMe: boolean,
  isPrivate: boolean,
): FollowPillState {
  if (followedByMe) return 'following';
  if (requestedByMe) return 'requested';
  return isPrivate ? 'request' : 'follow';
}

/**
 * What the tap does — the optimistic half, applied before the request is sent.
 *
 * Both "on" states go back to the "off" state that matches the profile's
 * privacy, which is why this takes `isPrivate` rather than flipping a boolean:
 * cancelling a request on a private account must land on Request, not Follow,
 * or the button invites a tap that cannot succeed.
 */
export function nextPillState(state: FollowPillState, isPrivate: boolean): FollowPillState {
  switch (state) {
    case 'follow':
      return 'following';
    case 'request':
      return 'requested';
    default:
      return isPrivate ? 'request' : 'follow';
  }
}

/** True when the tap is a DELETE — both "on" states undo, both "off" states do. */
export function pillUndoes(state: FollowPillState): boolean {
  return state === 'following' || state === 'requested';
}

/**
 * The state the SERVER just described, which beats whatever was guessed.
 *
 * `POST /v1/follows/:id` answers `{following, requested}` and those two are the
 * only authority on which happened: a profile that went private since this
 * screen loaded answers `requested`, and one that went public answers
 * `following`, for the identical tap.
 */
export function pillFromFollowResult(
  res: { following?: boolean; requested?: boolean },
  isPrivate: boolean,
): FollowPillState {
  if (res.requested === true) return 'requested';
  if (res.following === true) return 'following';
  return isPrivate ? 'request' : 'follow';
}

/** The i18n key for each state. One place, so the pill and the chip agree. */
export function followPillKey(state: FollowPillState):
  | 'community.profile.follow'
  | 'community.profile.following'
  | 'community.profile.request'
  | 'community.profile.requested' {
  return `community.profile.${state}` as const;
}

/**
 * The sections of a profile whose owner may switch them off, exactly as the
 * server names them in `hidden_sections`.
 *
 * NOT A PLUS FEATURE, and the absence of a `requirePlus` anywhere near this is
 * deliberate: hiding your own things is privacy, and privacy behind a paywall
 * is a shop selling back what was yours.
 *
 * `activity` is in the list and behaves unlike the rest — the heatmap is never
 * published, so hiding it hides it from YOU, on your own profile. It is listed
 * anyway so one array is the whole answer to "what did I switch off", and the
 * copy beside its switch says which profile it acts on.
 */
export const PROFILE_SECTIONS = [
  'stats',
  'activity',
  'lists',
  'favourite_shows',
  'favourite_movies',
  'shows',
  'movies',
  'comments',
  // Not a band of the profile but a switch beside them (2.0.0, D6): "Show my
  // reactions to followers". Hidden = kept out of every follower's feed.
  'feed',
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/**
 * The `meta` keys the two privacy controls are mirrored into.
 *
 * THE SERVER IS THE AUTHORITY and these are a local echo, written after a
 * successful PATCH. They exist so the switches are drawn correctly on the first
 * frame, offline included — a privacy switch that renders "off" for half a
 * second while a request is in the air is a switch that has, briefly, lied.
 */
export const PRIVATE_PROFILE_KEY = 'communityIsPrivate';
export const HIDDEN_SECTIONS_KEY = 'communityHiddenSections';

/**
 * "Simple view" (2.0.4): counts only. For people who want "seen it, that's it"
 * — no watch time, heatmap, Wrapped, memories or yearly goal on their own
 * profile, and none of their notifications. Free, local, no account: it changes
 * what this phone shows, never what it records.
 */
export const SIMPLE_VIEW_KEY = 'simpleView';

/**
 * Any value — the wire's array, a parsed meta row, a mangled one — as the
 * sections this build can actually draw a switch for.
 *
 * ALWAYS FAILS OPEN. A value that cannot be read means "nothing hidden", never
 * "hide everything": the second would blank somebody's profile because a meta
 * row got corrupted, which looks exactly like the app losing their library.
 */
export function asHiddenSections(v: unknown): ProfileSection[] {
  return Array.isArray(v) ? PROFILE_SECTIONS.filter((s) => v.includes(s)) : [];
}

/** The stored JSON, as an array. Anything unparseable is "nothing hidden". */
export function parseHiddenSections(raw: string | null | undefined): ProfileSection[] {
  if (raw == null || raw === '') return [];
  try {
    return asHiddenSections(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Is this section switched off?
 *
 * Takes the raw wire value — `null` from a server that has no opinion,
 * `undefined` from one that predates the field — and answers "shown" for both,
 * because a section nobody has hidden is a section that shows.
 */
export function sectionHidden(
  hidden: readonly string[] | null | undefined,
  section: ProfileSection,
): boolean {
  return Array.isArray(hidden) && hidden.includes(section);
}

/**
 * The array to PATCH after one switch moves.
 *
 * Rebuilt from `PROFILE_SECTIONS` rather than pushed/spliced, so the order is
 * stable and a key the phone does not recognise — one a later build added — is
 * dropped rather than carried forward as a hidden section nothing can turn back
 * on. The full array is always sent; the server takes it as the complete truth.
 */
export function withSectionHidden(
  hidden: readonly string[] | null | undefined,
  section: ProfileSection,
  hide: boolean,
): ProfileSection[] {
  return PROFILE_SECTIONS.filter((s) =>
    s === section ? hide : sectionHidden(hidden, s),
  );
}

/** The notification kinds the server writes. Mirrored from its `kind` column. */
export const NOTIFICATION_KINDS = ['reply', 'like', 'follow', 'friend_found', 'moderation'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationTextKey =
  | 'community.notifications.reply'
  | 'community.notifications.replyAnon'
  | 'community.notifications.like'
  | 'community.notifications.likeAnon'
  | 'community.notifications.follow'
  | 'community.notifications.followAnon'
  | 'community.notifications.friendFound'
  | 'community.notifications.friendFoundAnon'
  | 'community.notifications.moderation'
  | 'community.notifications.unknown';

/** What one notification says: a key, and the values it interpolates. */
export type NotificationText = { key: NotificationTextKey; params: Record<string, string> };

/**
 * The sentence a notification reads as, as a key and its parameters — never as
 * a built string.
 *
 * NO CONCATENATION, and this is the whole reason the function exists. "@sara
 * replied to your comment" is a handle followed by a verb in English and very
 * nearly the reverse in Arabic, so a client that glued `@handle` to a
 * translated fragment would produce a correct English sentence and a broken
 * Arabic one. Each kind is therefore one COMPLETE localised sentence with the
 * handle interpolated into it, and each language decides where the handle goes.
 *
 * A MISSING ACTOR IS ITS OWN KEY, not a translated word substituted into the
 * named sentence. `actor_id` is `ON DELETE SET NULL`, so a notification outlives
 * the account that caused it and the server sends `actor: null` — the like
 * really happened and hiding it would be worse. Interpolating a translated
 * "someone" would put a noun where a proper name goes, which several of these
 * languages inflect differently; a separate sentence per kind lets each one be
 * written naturally.
 *
 * `moderation` never has an actor — the moderator is deliberately not named —
 * so it has one key and no parameters. An unrecognised kind falls back to a
 * neutral "something happened" line rather than being dropped: a server that
 * grows a new kind must not leave old clients with silent blank rows.
 */
export function notificationText(kind: string, actorHandle: string | null | undefined): NotificationText {
  const handle = typeof actorHandle === 'string' && actorHandle.length > 0 ? actorHandle : null;
  const named = handle !== null;
  switch (kind) {
    case 'reply':
      return named
        ? { key: 'community.notifications.reply', params: { handle } }
        : { key: 'community.notifications.replyAnon', params: {} };
    case 'like':
      return named
        ? { key: 'community.notifications.like', params: { handle } }
        : { key: 'community.notifications.likeAnon', params: {} };
    case 'follow':
      return named
        ? { key: 'community.notifications.follow', params: { handle } }
        : { key: 'community.notifications.followAnon', params: {} };
    case 'friend_found':
      return named
        ? { key: 'community.notifications.friendFound', params: { handle } }
        : { key: 'community.notifications.friendFoundAnon', params: {} };
    case 'moderation':
      return { key: 'community.notifications.moderation', params: {} };
    default:
      return { key: 'community.notifications.unknown', params: {} };
  }
}

/** Above this the badge stops counting and starts saying "lots". */
export const UNREAD_BADGE_MAX = 99;

/**
 * The badge on the bell, as a string — EMPTY when there is nothing to show.
 *
 * An empty string rather than "0" so the caller's test is `badge !== ''` and
 * there is exactly one place that decides what "no badge" means. A count the
 * server has not answered yet arrives here as a stale or negative number from
 * `meta`; both read as nothing rather than as a red dot promising activity that
 * is not there.
 */
export function unreadBadge(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  return n > UNREAD_BADGE_MAX ? `${UNREAD_BADGE_MAX}+` : String(Math.floor(n));
}

// ── bringing the archive with you ────────────────────────────────────────────
//
// Seeding turns comments the user wrote inside TV Time, years ago, into rows
// the community can read. Everything below is the pure half of it: the mapping
// and the arithmetic, with no database and no network, so the rules that decide
// what is uploaded are testable in isolation. `community-seed.ts` is the half
// that touches SQLite and the wire.

/** Everything a comment row must carry to be seedable. Matches the `comments` table. */
export type LocalComment = {
  /** `comment` or `reply` in the export. Both are the user's own words. */
  type?: string | null;
  /** "Attack on Titan S4E28", or a bare show/film title. */
  entity: string;
  text: string;
  /**
   * The local filename of the comment's PHOTOGRAPH, when the file reached this
   * device before TV Time's CDN went dark.
   */
  image?: string | null;
  /**
   * The photograph's ORIGINAL address in the export — dead now, and kept as
   * evidence rather than as a link. Its presence is what makes an empty `text`
   * legitimate: TV Time let a comment be a picture with no caption, and two of
   * the four in the reference export are exactly that. Keyed on separately
   * from `image` because a comment must not stop existing merely because its
   * picture could not be downloaded in time.
   */
  imageUrl?: string | null;
  /** TV Time's `created_at`: "2021-05-21 11:45:57", occasionally already ISO. */
  date: string;
  /** TV Time's ids for this row and the comment it answers — see `readComments`. */
  tvtimeId?: string | null;
  tvtimeParentId?: string | null;
};

/** What a resolver answers with: the thread this entity addresses, or nothing. */
export type SeedTarget = { source: 'tvdb' | 'tmdb' | 'title'; key: string };

/**
 * A resolver from a bare entity NAME (the "S4E28" already stripped) to a target.
 * Passed in rather than imported so this file stays free of the database.
 */
export type SeedTargetResolver = (entityName: string) => SeedTarget | null;

/** One item of `POST /v1/comments/import`, field for field as the Worker reads it. */
export type SeedItem = {
  target_source: 'tvdb' | 'tmdb' | 'title';
  target_key: string;
  season: number | null;
  episode: number | null;
  body: string;
  /** HISTORICAL, never now — the server sorts a 2019 comment as a 2019 comment. */
  created_at: string;
  lang: string | null;
  /**
   * Tells the server a photograph follows, which is the ONLY condition under
   * which it accepts an empty body. Set from the local row having an image
   * file, so it is never a claim the upload cannot honour.
   */
  has_image?: boolean;
  /**
   * TV Time's id for this comment and the one it answers. Never part of the
   * derived id, so a re-seed reaches the same row and only fills these in;
   * the server hangs a reply under its original whenever that is there.
   */
  tvtime_id?: string;
  tvtime_parent_id?: string;
};

/** "Show Name S4E28" → the season and episode, and the name without them. */
const EPISODE_SUFFIX = /\s+S(\d+)(?:E(\d+))?\s*$/i;

/**
 * TV Time stamps its exports "2021-05-21 11:45:57" — a space, no zone.
 *
 * That has to become real ISO before it goes out, for a reason that is easy to
 * miss: the server VALIDATES with `Date.parse` (which accepts either) but STORES
 * the string as given, and orders threads by it. A space sorts before "T", so a
 * space-form timestamp would file every imported comment underneath every
 * natively-written one whatever its year, and the cursor — `created_at|id`,
 * compared as text — would page through them in the wrong order. Naive times
 * are read as UTC, which is what TV Time exported.
 *
 * Anything unparseable answers null, and the caller drops the comment. Stamping
 * `now` on a timestamp we could not read would put a seven-year-old comment at
 * the top of tonight's thread, which is the one thing this whole endpoint exists
 * to avoid.
 */
export function seedTimestamp(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  const naive = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(s);
  const iso = naive ? `${naive[1]}T${naive[2]}${naive[2].length === 5 ? ':00' : ''}Z` : s;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/**
 * One local comment as the server wants it, or null when it cannot be brought.
 *
 * NULL IS A COUNTED OUTCOME, not a swallowed error. Three things produce it and
 * all three are reported to the user rather than quietly dropped:
 *
 *  - the entity resolves to nothing this library still holds (a show deleted
 *    since, a film whose row never matched),
 *  - the body is empty — an image-only comment, and images are not part of the
 *    community surface (see the header of `community-comments.ts`),
 *  - the date cannot be read at all.
 *
 * `lang` IS ALWAYS NULL, deliberately. The export does not record what language
 * a comment was written in, and stamping the app's current locale would assert
 * something untrue about every comment the user wrote in a different one —
 * which then drives other people's language filters. Unknown is the honest
 * value, and the column is nullable for exactly this case.
 *
 * A `reply` carries TV Time's id for the comment it answered. That original is
 * usually somebody else's and not in this database; the server keeps the link
 * and attaches the reply when the original's author imports.
 */
export function localCommentToSeed(row: LocalComment, resolveTarget: SeedTargetResolver): SeedItem | null {
  const body = (row.text ?? '').trim();
  // WORDS OR A PICTURE. An empty body was once disqualifying, which quietly
  // dropped every caption-less photo comment — and with it every image the
  // rescue was built to save, since an image is attached to a comment that has
  // to exist first.
  const had = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  const hasImage = had(row.image) || had(row.imageUrl);
  if (body.length === 0 && !hasImage) return null;

  const created_at = seedTimestamp(row.date);
  if (created_at === null) return null;

  const raw = (row.entity ?? '').trim();
  const m = EPISODE_SUFFIX.exec(raw);
  const name = (m ? raw.slice(0, m.index) : raw).trim();
  if (name.length === 0) return null;

  const target = resolveTarget(name);
  if (!target) return null;

  // "S4" with no episode is a season comment; the server takes a season with a
  // null episode, and it addresses the season's own thread.
  //
  // EPISODE ZERO IS KEPT, and this was got wrong once. TV Time writes some
  // comments against season N episode 0 — the reference export has one, and
  // both `episode_comment.csv` and the tracking records agree on it, against a
  // real `episode_id`. TheTVDB has no S4E0 for that series, so no episode page
  // lists it, and the tempting conclusion was that "0" means "no episode" and
  // the row is really a show comment.
  //
  // It is not. It is a comment about an episode, and rewriting it as a show
  // comment discards the one thing it says about itself. A catalogue that does
  // not carry that episode is a gap in the CATALOGUE; the archive is not wrong
  // because a numbering changed. The user reaches it from their own profile,
  // which lists every comment they have written and opens the thread each one
  // belongs to.
  const season = m ? Number(m[1]) : null;
  const episode = m && m[2] !== undefined ? Number(m[2]) : null;

  return {
    target_source: target.source,
    target_key: target.key,
    season,
    episode,
    body,
    created_at,
    lang: null,
    ...(hasImage ? { has_image: true } : {}),
    ...(row.tvtimeId ? { tvtime_id: row.tvtimeId } : {}),
    ...(row.tvtimeParentId ? { tvtime_parent_id: row.tvtimeParentId } : {}),
  };
}

// ── the rest of the archive: ratings, feelings, favourites ───────────────────
//
// Seeding shipped with comments only, so every number the community screen drew
// started at zero and stayed there: a library with 2,000 rated episodes told the
// server about none of them. The three mappers below are the missing half, and
// they are here — pure, resolver-injected, database-free — for the same reason
// `localCommentToSeed` is: everything decided about WHAT is published happens in
// one readable place with a test standing over it.

/**
 * The emotion allow-list, index-locked to the local grid.
 *
 * The local tables store an INDEX, not a name: `episode_emotions.emotion` is
 * 0–11 and the `emotions` table's movie rows are the same 0–11 offset by 28 (the
 * raw TV Time export ids). That index means nothing to the server, which takes
 * one of these twelve names and interpolates it into a JSON path — so this array
 * is the whole translation, and its ORDER is the contract. Reorder it and every
 * archived "shocked" becomes an archived "frustrated" on somebody else's screen.
 *
 * Mirrored from `EMOTIONS` in `backend/src/pure.ts`, and re-exported by
 * `community-ratings.ts` as `COMMUNITY_EMOTIONS` so the live vote path and the
 * seeding path cannot drift apart: there is one list, in this file, because this
 * is the file the tests can reach.
 */
/**
 * A search box takes "Partner 2007"; a catalogue API takes a title.
 *
 * PEOPLE TYPE THE YEAR BECAUSE IT IS HOW THEY TELL FILMS APART, and both
 * TheTVDB and TMDB match it as part of the NAME — so "Partner 2007" looks for a
 * film called that, finds nothing like it, and returns whatever else shares a
 * word. The 2007 Indian film "Partner" is unreachable by the one query most
 * likely to be typed for it, while "Partner" alone finds it immediately.
 *
 * So the year is lifted out and handed back separately: the title goes to the
 * API, and the year sorts what comes back. NOT filters — somebody misremembering
 * a year by one should still see the film rather than an empty screen, and a
 * search that silently drops the right answer is worse than one that ranks it
 * second.
 *
 * Only a TRAILING year, and only 1900–2099: "1917" and "2012" are films, and a
 * leading four digits is far more likely to be the title than a hint.
 */
export function splitYearQuery(raw: string): { title: string; year: number | null } {
  const q = raw.trim();
  const m = /^(.*\S)[\s,(\[]+((?:19|20)\d{2})\)?\]?$/.exec(q);
  if (!m) return { title: q, year: null };
  // Trailing punctuation goes with the year it belonged to: "Partner, 2007"
  // means the film Partner, not a film called "Partner,".
  return { title: m[1]!.replace(/[\s,([-]+$/, '').trim(), year: Number(m[2]) };
}

export const EMOTION_NAMES = [
  'shocked',
  'frustrated',
  'sad',
  'reflective',
  'touched',
  'amused',
  'scared',
  'bored',
  'understood',
  'thrilled',
  'confused',
  'tense',
] as const;
export type EmotionName = (typeof EMOTION_NAMES)[number];

/** A local emotion index (0–11) as the server's name, or null if it is neither. */
export function seedEmotion(index: number | null | undefined): EmotionName | null {
  if (typeof index !== 'number' || !Number.isInteger(index)) return null;
  return EMOTION_NAMES[index] ?? null;
}

/**
 * A multi-select of local emotion tiles as the set of names the server takes.
 *
 * THE WHOLE SELECTION, because since the set contract every one of them counts.
 * Both vote screens hold their tiles in a `Set<number>` of grid indexes and both
 * used to walk it for the LOWEST index and send that one emotion; picking two
 * faces therefore put one of them on the server and threw the other away before
 * it ever left the phone.
 *
 * ORDER IS THE GRID'S, not the tap order's, and that is deliberate: the server
 * diffs the set it is given against the set it holds, so a stable order makes
 * re-sending an unchanged selection provably a no-op. Unknown indexes (a tile
 * this build has and `EMOTION_NAMES` does not, a negative, a fraction) are
 * dropped rather than guessed — an unvalidated name becomes a JSON path in the
 * aggregate upsert, so the allow-list is the border.
 */
export function emotionNames(selected: Iterable<number> | null | undefined): EmotionName[] {
  const want = new Set<number>();
  for (const i of selected ?? []) if (typeof i === 'number' && Number.isInteger(i)) want.add(i);
  const out: EmotionName[] = [];
  EMOTION_NAMES.forEach((name, i) => {
    if (want.has(i)) out.push(name);
  });
  return out;
}

/** A non-negative integer, or null. Season 0 is real (specials), so 0 passes. */
function seedOrdinal(v: number | null | undefined): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return null;
  return v;
}

/**
 * One local vote, whichever of the two local shapes it came from.
 *
 * Shows are addressed by their TheTVDB id and carry a season and an episode;
 * films are addressed by title and year and carry neither, exactly as
 * `postRating` sends them from the film screen today.
 */
export type LocalRatingRow = {
  kind: 'show' | 'movie';
  showId?: number | null;
  title?: string | null;
  year?: string | null;
  season?: number | null;
  episode?: number | null;
  /** `episode_ratings.stars` or `movies.stars`, both OUT OF TEN since 2.0.0
   *  (half stars) — null for feeling-only. */
  stars: number | null;
  /** Grid indexes 0–11 — ALL of them. Both local emotion tables are
   *  multi-select, and so is the server's set: see `mergeRatingAndEmotion`. */
  emotions: number[];
};

/** Where a local vote's entity lives on the server, or nothing if it cannot be addressed. */
export type RatingTargetResolver = (row: LocalRatingRow) => SeedTarget | null;

/** One item of `POST /v1/ratings/import`, field for field as the Worker reads it. */
export type RatingSeedItem = {
  target_source: 'tvdb' | 'tmdb' | 'title';
  target_key: string;
  season: number | null;
  episode: number | null;
  score: number | null;
  /** The whole set. `POST /v1/ratings/import` reads `emotions: string[]` and
   *  seeds one `emotion_votes` row per member (backend `routes/import.ts`). */
  emotions: EmotionName[];
};

/**
 * One local rating (plus its feeling) as the server wants it, or null.
 *
 * NULL IS A COUNTED OUTCOME, as it is for comments. Three things produce it:
 *
 *  - neither a usable star nor a usable emotion — there is no vote to send, and
 *    the server would answer `empty_vote`,
 *  - the entity resolves to nothing (a show whose row is gone, a film with no
 *    title left to key on),
 *  - an episode number with no season, which is not addressable — the server
 *    rejects it as `episode_without_season`, so it is refused here rather than
 *    spent as one of the 500 items in a chunk.
 */
export function localRatingToSeed(
  row: LocalRatingRow,
  resolveTarget: RatingTargetResolver,
): RatingSeedItem | null {
  // Both are already the server's ten points (2.0.0, half stars).
  const score = ratingFromTen(row.stars);
  const emotions = emotionNames(row.emotions);
  if (score === null && emotions.length === 0) return null;

  const season = seedOrdinal(row.season);
  const episode = seedOrdinal(row.episode);
  if (episode !== null && season === null) return null;

  const target = resolveTarget(row);
  if (!target) return null;

  return {
    target_source: target.source,
    target_key: target.key,
    season,
    episode,
    score,
    emotions,
  };
}

/**
 * The two local tables, folded into the one vote the server takes.
 *
 * The app keeps a rating in `episode_ratings` and any number of feelings in
 * `episode_emotions` (films: `movies.stars` and the `emotions` table). The
 * server's vote now holds a score AND A SET of feelings, so somebody who tapped
 * three faces on one episode arrives as three — the earlier version of this
 * function kept the LOWEST index and dropped the rest, mirroring what the live
 * vote path did, and both were the same bug: two feelings were selected on this
 * phone and only one was ever counted anywhere else.
 *
 * ASCENDING, DEDUPLICATED, because the server replaces a set by diffing it: a
 * canonical order makes re-seeding an unchanged archive provably a no-op, and a
 * duplicate row in `episode_emotions` must not become a second selection.
 *
 * Either half may be absent: a rating with no feelings, feelings with no rating.
 * Both absent is a non-vote and `localRatingToSeed` drops it.
 */
export function mergeRatingAndEmotion(
  rating: { stars: number | null } | null | undefined,
  emotions: readonly { emotion: number }[] | null | undefined,
): { stars: number | null; emotions: number[] } {
  const stars = rating && typeof rating.stars === 'number' ? rating.stars : null;
  const picked = new Set<number>();
  for (const e of emotions ?? []) {
    const i = e?.emotion;
    if (typeof i !== 'number' || !Number.isInteger(i) || i < 0) continue;
    picked.add(i);
  }
  return { stars, emotions: [...picked].sort((a, b) => a - b) };
}

/** `CHARACTER_NAME_MAX` in `backend/src/pure.ts`, counted in code points. */
export const CHARACTER_NAME_MAX = 100;

/**
 * A character name the server will accept, trimmed — or null.
 *
 * Mirrored **rule for rule** from `validateCharacterName` in
 * `backend/src/pure.ts`, and the reason it is mirrored is worth stating: the
 * rollup increments a JSON path built as `'$."' || ? || '"'`, so a `"` or a `\`
 * in the name could close that quote, and a control character survives the
 * nightly recount as different bytes and makes a clean row look permanently
 * drifted. The server refuses those names.
 *
 * The app therefore does not send them. Not sending is strictly better than
 * being told 400: a rejected item still costs one of the 500 slots in a chunk
 * and lands in `skipped`, where the user reads it as "something of mine did not
 * make it" without any way to tell it apart from the per-show collapse below.
 *
 * A NULL NAME IS THE COMMON CASE, not an error. TV Time's export kept only an
 * internal character id whose lookup died with their servers, so every imported
 * vote has `name = NULL` and a count but no name (see `getCharacterVote` in
 * db.ts). Those are unmappable: there is no name to attribute the vote to.
 */
export function safeCharacterName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input.trim();
  if (name.length === 0) return null;
  if ([...name].length > CHARACTER_NAME_MAX) return null;
  for (const ch of name) {
    const code = ch.codePointAt(0)!;
    if (ch === '"' || ch === '\\' || code < 0x20 || code === 0x7f) return null;
  }
  return name;
}

/**
 * The face to put in the poll: the CHARACTER, and the performer only as a
 * fallback.
 *
 * THE BUG THIS IS. TheTVDB returns two images per character — `image`, the
 * character as they appear in the work, and `personImgURL`, the performer's
 * headshot — and both cast builders took the headshot. So "who was your
 * favourite?" showed a voice actor's publicity photo instead of the animated
 * character the question is about, and a film from 1975 showed its cast as they
 * look today. The question is about the character; the picture must be too.
 *
 * WHY BOTH IMAGES SURVIVE ON `CastMeta` rather than one replacing the other:
 * the ABOUT tab's Cast row is legitimately about PERFORMERS — it prints the
 * actor's name over the role they played — and would be wrong with a character
 * portrait under an actor's name. One record, two pictures, two consumers.
 *
 * TMDB-sourced cast has no character image at all (its `profile_path` is a
 * headshot), so it falls back, which is exactly the old behaviour and the best
 * available. Empty strings count as absent: an artwork URL built from a missing
 * path is `''`, not null, and `''` would render as a broken tile.
 */
export function characterFace(c: { photo?: string | null; charPhoto?: string | null } | null | undefined): string | null {
  if (!c) return null;
  const character = typeof c.charPhoto === 'string' ? c.charPhoto.trim() : '';
  if (character.length > 0) return character;
  const actor = typeof c.photo === 'string' ? c.photo.trim() : '';
  return actor.length > 0 ? actor : null;
}

/** The fields the poll merge reads. Both sources' cast records satisfy it. */
export type PollCastEntry = {
  name?: string | null;
  character?: string | null;
  photo?: string | null;
  charPhoto?: string | null;
};

/** '' and whitespace are absent; an artwork URL built from a missing path is ''. */
function present(v: string | null | undefined): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length > 0 ? s : null;
}

/**
 * How one person is recognised across two catalogues that share no ids.
 *
 * The ROLE first, because the poll asks about the role and because it is the
 * field both sources agree on most often. The performer is the fallback for a
 * record whose character is blank — TheTVDB lists crew-ish entries with a
 * person and no role — and is prefixed so a performer named "Woody" can never
 * collide with a character named "Woody".
 *
 * Returns null when neither field is usable: such a record can only ever be
 * kept as itself, never merged, because there is nothing to match it on.
 */
function castKey(c: PollCastEntry): string | null {
  const role = present(c.character);
  if (role) return `c:${slug(role)}`;
  const person = present(c.name);
  return person ? `p:${slug(person)}` : null;
}

/**
 * TheTVDB performer ids by name, so a film's TMDB cast can open the actor's
 * page (2.4.5). The person page reads TheTVDB, and TMDB's cast carries only
 * TMDB ids, so the bridge is the performer's name as both catalogues spell
 * it. A name TheTVDB never listed stays untappable rather than a guess.
 */
export function castPersonIdsByName(tvdbCast: readonly { name?: string | null; personId?: number | null }[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of tvdbCast ?? []) {
    const k = castNameKey(c.name);
    if (k && c.personId && !out.has(k)) out.set(k, c.personId);
  }
  return out;
}

/**
 * The TheTVDB person a cast name means, from a people search: the one hit whose
 * name, alias or translation is that name exactly (`castNameKey`). Two such
 * people is no answer — the wrong actor's page is worse than none (2.4.6).
 */
export function pickTvdbPerson(
  hits: readonly { tvdb_id?: string | number; name?: string; aliases?: string[]; translations?: Record<string, string> }[],
  name: string | null | undefined,
): number | null {
  const want = castNameKey(name);
  if (!want) return null;
  const ids = new Set<number>();
  for (const h of hits) {
    const names = [h.name, ...(h.aliases ?? []), ...Object.values(h.translations ?? {})];
    const id = Number(h.tvdb_id);
    if (id > 0 && names.some((n) => castNameKey(n) === want)) ids.add(id);
  }
  return ids.size === 1 ? [...ids][0] : null;
}

/** The key `castPersonIdsByName` files a performer under: case, accents and punctuation aside. */
export function castNameKey(name: string | null | undefined): string {
  return (name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * The cast the "Who was your favourite?" poll draws — both catalogues, merged
 * per person rather than one chosen wholesale.
 *
 * WHY NOT EITHER/OR, WHICH IS WHAT THIS USED TO BE. Only TheTVDB has a picture
 * of the CHARACTER; TMDB's `profile_path` is the performer's present-day
 * headshot, which is the wrong answer to "who was your favourite?" and is
 * badly wrong for animation, where it shows the voice actor. So the old rule
 * was: TheTVDB's list if there is one, TMDB's only if there is not. That threw
 * away real information in both directions. TheTVDB's film records are thin —
 * a cast member with no headshot, or a lead missing from the list entirely,
 * both of which TMDB usually has — and discarding TMDB whenever a single
 * TheTVDB row existed left blank tiles next to a source that could have filled
 * them.
 *
 * So, per person: TheTVDB's character art if it has any, then TheTVDB's
 * headshot, then TMDB's, and anyone TheTVDB never listed is appended rather
 * than dropped. TheTVDB's order leads, because it sorts featured-first and
 * that is the order the leads should appear in.
 *
 * WHAT THIS CANNOT FIX, so it is not mistaken for a fix: merging never adds
 * character art, because TMDB has none to add. A film with no TheTVDB id at
 * all still shows headshots — the answer there is to find its id (see
 * `movie-tvdb-match.ts`), not to merge harder.
 */
export function mergeCastForPoll<T extends PollCastEntry>(
  tvdbCast: T[] | null | undefined,
  tmdbCast: T[] | null | undefined,
): T[] {
  const tvdb = Array.isArray(tvdbCast) ? tvdbCast : [];
  const tmdb = Array.isArray(tmdbCast) ? tmdbCast : [];
  // One source only still gets the poll's two cuts below — a TMDB-only film
  // has crew rows in it too.
  if (tvdb.length === 0) return narrowPollCast([...tmdb]);
  if (tmdb.length === 0) return narrowPollCast([...tvdb]);

  // First record wins a duplicate key, matching the "featured first" order both
  // sources are already sorted into.
  const byKey = new Map<string, T>();
  for (const c of tmdb) {
    const k = castKey(c);
    if (k && !byKey.has(k)) byKey.set(k, c);
  }

  const used = new Set<string>();
  const merged = tvdb.map((c) => {
    const k = castKey(c);
    const other = k ? byKey.get(k) : undefined;
    if (k) used.add(k);
    if (!other) return c;
    return {
      ...c,
      // TheTVDB's own values win wherever it has one; TMDB fills the holes.
      // `charPhoto` is listed for symmetry and to survive a future source that
      // does carry character art — today TMDB's is always null.
      name: present(c.name) ?? other.name ?? null,
      character: present(c.character) ?? other.character ?? null,
      photo: present(c.photo) ?? other.photo ?? null,
      charPhoto: present(c.charPhoto) ?? other.charPhoto ?? null,
    };
  });

  // Anyone TheTVDB never listed. Keyless records are kept too: unmergeable is
  // not a reason to be invisible.
  for (const c of tmdb) {
    const k = castKey(c);
    if (!k || !used.has(k)) merged.push(c);
  }
  return narrowPollCast(merged);
}

/**
 * How many pictured characters make a poll of pictured characters alone.
 *
 * Below this, filtering would leave a poll too thin to be a poll — a film with
 * one illustrated character would ask "who was your favourite?" and offer one
 * answer. Above it, the mixed list is the worse option and the cut is worth
 * making.
 */
export const MIN_PICTURED_CAST = 3;

/**
 * The name a poll tile shows, votes under, and is stored as.
 *
 * ONE DEFINITION, because this string is an identity and not a caption: it is
 * the local vote's key, the name posted to the server, and what the community
 * percentages are looked up by. Two slightly different derivations — one in the
 * tile, one in the ordering — would silently stop matching for exactly the
 * characters that have a suffix.
 *
 * TheTVDB names an animated cast "Woody (voice)", which is true of the
 * PERFORMER and not of the character the question asks about.
 */
export function pollLabel(c: PollCastEntry): string {
  return (c.character ?? c.name ?? '')
    .replace(/\s*\(voice\)$/i, '')
    .trim();
}

/**
 * Most-voted first, everyone else in the order the catalogues gave.
 *
 * A poll's job is to show what people picked, and a favourite buried eight
 * tiles into a horizontal scroll is not shown at all. Sorting by the community
 * count puts the answer where it is read.
 *
 * STABLE, which matters more than it looks: every character with no votes has
 * the same key, and an unstable sort would reshuffle those tiles on every
 * render as the aggregate refetches — a row that quietly rearranges itself
 * under a thumb. `sort` is stable in every JS engine the app runs on, and the
 * copy keeps the caller's memoised array intact.
 */
export function orderPollCast<T extends PollCastEntry>(cast: T[], percents: Record<string, number>): T[] {
  return [...cast].sort((a, b) => (percents[pollLabel(b)] ?? 0) - (percents[pollLabel(a)] ?? 0));
}

/**
 * React keys for a poll row: the label, with `#2`, `#3`… on a repeat. The Daily
 * Show has a dozen "Correspondent"s, and one key for all of them is a React
 * warning and cards that swap faces. Taken AFTER `orderPollCast`: equal labels
 * have equal votes and the sort is stable, so a repeat keeps its suffix when
 * the row re-sorts, and a unique label is just itself.
 */
export function pollKeys(labels: readonly string[]): string[] {
  const used = new Set<string>();
  return labels.map((l) => {
    let k = l;
    for (let n = 2; used.has(k); n++) k = `${l}#${n}`;
    used.add(k);
    return k;
  });
}

/**
 * The two cuts that turn a cast list into a poll about CHARACTERS.
 *
 * CREW. TheTVDB's `characters` array is not only characters: directors,
 * writers and producers sit in it with `name: null` and a headshot, sorted
 * first. Toy Story 5 opened its "who was your favourite?" poll with two
 * portraits of Andrew Stanton. They go — but only when something with a role
 * remains, because a list of nothing is worse than a list of performers.
 *
 * UNPICTURED. TheTVDB has character art for 3 of Shawshank's 36 cast and 11 of
 * Toy Story 5's 24; the rest fall back to the performer, which for animation is
 * the voice actor and for an older film is that actor as they look now — the
 * two complaints this whole path exists to answer. When a film has enough
 * pictured characters to make a poll from, that poll is strictly better than a
 * longer one padded with wrong pictures. When it does not (or has none at all,
 * like a film with no TheTVDB id), everyone stays: a headshot is a poor answer
 * and an empty screen is no answer.
 *
 * Both cuts are conditional, and that is the point — neither can empty a poll
 * that had entries.
 */
function narrowPollCast<T extends PollCastEntry>(cast: T[]): T[] {
  const withRole = cast.filter((c) => present(c.character));
  const kept = withRole.length > 0 ? withRole : cast;
  const pictured = kept.filter((c) => present(c.charPhoto));
  return pictured.length >= MIN_PICTURED_CAST ? pictured : kept;
}

/**
 * What the local favourite becomes when a face is tapped: tapping the current
 * favourite clears it, tapping anyone else replaces it. A poll with no way back
 * out is a trap — the same rule the emotion tiles already follow.
 *
 * Pure, and separate from the write, so the rule is testable without a
 * database; `setCharacterVote` in db.ts applies exactly this.
 */
export function nextCharacterVote(current: string | null | undefined, tapped: string): string | null {
  return current === tapped ? null : tapped;
}

/** One row of the local `character_votes` table. */
export type LocalCharacterRow = {
  showId: number;
  season: number;
  episode: number;
  name: string | null;
  charId: number | null;
};

export type CharacterTargetResolver = (row: LocalCharacterRow) => SeedTarget | null;

/**
 * Which character ids still need a name fetched from TheTVDB.
 *
 * TV Time's export gives a favourite as `show_character_id` and NOTHING else —
 * no name anywhere in the file. That was read as unrecoverable and those votes
 * were skipped by the seeder for want of a name. It is not unrecoverable: TV
 * Time was built on TheTVDB, and the id is a TheTVDB character id, so
 * `/characters/{id}` returns the name directly.
 *
 * A row is worth asking about when all three hold:
 *  - it has no usable name yet (null, or whitespace — a blank name is no name);
 *  - it HAS an id to ask with (a vote the user made in-app already carries the
 *    name and carries no id, so there is nothing to look up);
 *  - it has not already been asked and answered "no" (`nameTried`). Ids TheTVDB
 *    has since deleted never resolve; without this every launch would re-ask
 *    them for ever.
 *
 * Ids are returned once each, in first-seen order — the same character can be
 * the favourite of several episodes, and that is one request, not several.
 */
export function characterIdsNeedingNames(
  rows: readonly { name: string | null; charId: number | null; nameTried?: number | null }[],
): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (const r of rows) {
    if ((r.name ?? '').trim() !== '') continue;
    if (r.nameTried) continue;
    const id = r.charId;
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** A library film, as far as the TheTVDB-id backfill is concerned. */
export type MovieMatchRow = {
  name: string;
  year: string | null;
  tvdbId: number | null;
  /** TMDB's id, when the film has one — the shortcut past name matching. */
  tmdbId?: number | null;
  tvdbTried?: number | null;
  watchedAt?: string | null;
};

/**
 * Which films still need a TheTVDB id looked up, and what year to look them
 * up with.
 *
 * `movies.tvdbId` is null for every imported film, and always was: the
 * importer reads `movie_tvdb_id`, a column that appears in NO file of TV
 * Time's GDPR export. Nothing else ever filled it, so the film screen had no
 * id to fetch a TheTVDB record with — which is why the favourite-character
 * poll fell back to TMDB's cast and showed the performer's headshot instead
 * of the character.
 *
 * A row is worth asking about when both hold:
 *  - it has no `tvdbId` yet (one from a search tap, a community-export import
 *    or the release-date pass is already the real thing — never re-ask);
 *  - it has not already been asked and answered (`tvdbTried`). Some films
 *    genuinely are not on TheTVDB, and some titles are permanently ambiguous;
 *    without this every launch would re-ask all of them for ever.
 *
 * The year is what makes a generic title resolvable at all (see
 * `pickMovieMatch`): the stored release year when there is one, otherwise the
 * year the user watched it — a film cannot predate its own release.
 */
export function moviesNeedingTvdbMatch(
  rows: readonly MovieMatchRow[],
): { name: string; year: number | null; tmdbId: number | null }[] {
  const out: { name: string; year: number | null; tmdbId: number | null }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.tvdbId) continue;
    if (r.tvdbTried) continue;
    const name = (r.name ?? '').trim();
    if (!name) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      year: yearHead(movieYearOf(name, r.year)) ?? yearHead(r.watchedAt),
      // Carried so the lookup can try the id route first; null for a bare GDPR
      // import, which is what name matching is still there for.
      tmdbId: typeof r.tmdbId === 'number' && r.tmdbId > 0 ? r.tmdbId : null,
    });
  }
  return out;
}

/** The four-digit year at the head of a year or date string, if it is one. */
function yearHead(s: string | null | undefined): number | null {
  const y = Number((s ?? '').slice(0, 4));
  return Number.isFinite(y) && y > 1800 ? y : null;
}

/**
 * How many favourite-character votes could actually be SENT.
 *
 * The mirror of the `characterVotes` figure in `archiveCounts` — and the reason
 * that figure is not a plain `COUNT(*)`. The seeder drops a nameless vote
 * rather than spend one of a chunk's 500 slots earning a rejection, so a
 * nameless row is not archive content at all. Counting it made the fingerprint
 * describe rows the server would never receive: backfilling the names changes
 * no COUNT, so the fingerprint would not move, so no incremental seed would
 * run, so the recovered names would sit on the device for ever. Counting only
 * the sendable ones makes recovery itself the thing that trips the sync.
 */
export function sendableCharacterVoteCount(rows: readonly { name: string | null }[]): number {
  return rows.filter((r) => (r.name ?? '').trim() !== '').length;
}

/** One item of `POST /v1/character-votes/import`. */
export type CharacterSeedItem = {
  target_source: 'tvdb' | 'tmdb' | 'title';
  target_key: string;
  character: string;
  character_id: number | null;
  season: number | null;
  episode: number | null;
};

/**
 * One local favourite as the server wants it, or null when it cannot be sent.
 *
 * The season and episode ride along as PROVENANCE only. The community question
 * is "who was your favourite in this show", asked once; the app has asked it per
 * episode since 1.0. That mismatch is handled honestly on both sides — the
 * server keeps the first and reports the rest as `skipped`, and `seedSummary`
 * says so in words rather than letting a big `skipped` number read as failure.
 */
export function localCharacterToSeed(
  row: LocalCharacterRow,
  resolveTarget: CharacterTargetResolver,
): CharacterSeedItem | null {
  const character = safeCharacterName(row.name);
  if (character === null) return null;

  const season = seedOrdinal(row.season);
  const episode = seedOrdinal(row.episode);
  if (episode !== null && season === null) return null;

  const target = resolveTarget(row);
  if (!target) return null;

  return {
    target_source: target.source,
    target_key: target.key,
    character,
    character_id: typeof row.charId === 'number' && Number.isInteger(row.charId) ? row.charId : null,
    season,
    episode,
  };
}

/**
 * Fixed-size slices, in order. `size` below 1 is treated as 1 rather than
 * looping forever — a caller that computes a chunk size and gets it wrong should
 * send small batches, not hang.
 */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const step = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += step) out.push(items.slice(i, i + step));
  return out;
}

export type SeedTotals = {
  /** Rows the server actually wrote. */
  imported: number;
  /** The server's `skipped` — already there, or rejected by its own validation. */
  skipped: number;
  /** Never sent at all: no target, no body, no readable date. */
  unmappable: number;
};

export type SeedSummary = { key: SeedSummaryKey; params: Record<string, number> };

/**
 * What KIND of thing a summary is describing. The three read differently enough
 * that one sentence cannot serve all of them — see `seedSummary`.
 */
export type SeedKind = 'comments' | 'ratings' | 'characters';

export type SeedSummaryKey =
  | 'community.seed.resultNone'
  | 'community.seed.resultAll'
  | 'community.seed.resultAlready'
  | 'community.seed.resultMixed'
  | 'community.seed.ratingsNone'
  | 'community.seed.ratingsAll'
  | 'community.seed.ratingsAlready'
  | 'community.seed.ratingsMixed'
  | 'community.seed.charactersNone'
  | 'community.seed.charactersAll'
  | 'community.seed.charactersAlready'
  | 'community.seed.charactersMixed';

/** The four endings, per kind. Comments keep their original key names. */
const SUMMARY_KEYS: Record<SeedKind, Record<'none' | 'all' | 'already' | 'mixed', SeedSummaryKey>> = {
  comments: {
    none: 'community.seed.resultNone',
    all: 'community.seed.resultAll',
    already: 'community.seed.resultAlready',
    mixed: 'community.seed.resultMixed',
  },
  ratings: {
    none: 'community.seed.ratingsNone',
    all: 'community.seed.ratingsAll',
    already: 'community.seed.ratingsAlready',
    mixed: 'community.seed.ratingsMixed',
  },
  characters: {
    none: 'community.seed.charactersNone',
    all: 'community.seed.charactersAll',
    already: 'community.seed.charactersAlready',
    mixed: 'community.seed.charactersMixed',
  },
};

/**
 * The sentence at the end, and it tells the truth even when the truth is
 * partial: "44 brought over, 3 already there, 2 couldn't be matched".
 *
 * A bare "Done!" would be a lie in every run where something did not make it,
 * and the person it lies to is the one who most cares — someone who has just
 * handed over seven years of their own writing. So there are four endings, not
 * one, and only the first is a clean success:
 *
 *   resultAll     — everything went, nothing was skipped or dropped.
 *   resultAlready — nothing new; it had all been brought before. A second run
 *                   is the ordinary case, because the server dedupes by content.
 *   resultMixed   — any run where the three numbers disagree. Three numbers in
 *                   one sentence, no plural agreement on any of them (no
 *                   language can agree on three at once), which is why it is a
 *                   flat string in the locale files rather than a plural set.
 *   resultNone    — there was nothing to bring at all.
 *
 * THE SAME FOUR ENDINGS FOR RATINGS AND FAVOURITES, with their own wording,
 * because the numbers mean different things:
 *
 *   RATINGS collapse nothing. A skipped rating really was already on the server.
 *
 *   FAVOURITES collapse a lot, and this is the sentence that has to be got
 *   right. The app has asked "who was your favourite?" per EPISODE since 1.0;
 *   the community asks it once per SHOW. A show with forty per-episode
 *   favourites therefore imports as one accepted and thirty-nine skipped, and
 *   that is the endpoint working exactly as designed — not a failure, not a
 *   dropped vote, not something the user should try again. So the character
 *   wording never says "couldn't be brought": it says the extra picks were
 *   folded into one favourite per show, which is what actually happened.
 */
export function seedSummary(totals: SeedTotals, kind: SeedKind = 'comments'): SeedSummary {
  const imported = Math.max(0, Math.floor(totals.imported));
  const skipped = Math.max(0, Math.floor(totals.skipped));
  const unmappable = Math.max(0, Math.floor(totals.unmappable));
  const keys = SUMMARY_KEYS[kind] ?? SUMMARY_KEYS.comments;

  if (imported + skipped + unmappable === 0) return { key: keys.none, params: {} };
  if (skipped === 0 && unmappable === 0) return { key: keys.all, params: { count: imported } };
  if (imported === 0 && unmappable === 0) return { key: keys.already, params: { count: skipped } };
  return { key: keys.mixed, params: { imported, skipped, unmappable } };
}

/**
 * LEAVING, AND WHAT LEAVING IS ALLOWED TO TOUCH
 * ---------------------------------------------
 * Deleting the community account removes a presence on a server. It must not
 * remove a single row of the library, and the only way that promise survives a
 * future refactor is if the list of keys the deletion clears lives here, in a
 * pure function, with a test standing over it.
 *
 * `meta` is one flat key-value table. The community flags and the imported
 * library's own bookkeeping — `tvtimeUserId`, `tvtimeFriends`, the import
 * state, the backup signatures — sit side by side in it. A loop written in a
 * hurry ("clear everything we wrote") would take both, and the user would tap
 * "delete my community account" and lose their TV Time friend list, which came
 * out of their own export and was never on any server.
 *
 * So: an explicit allow-list, every entry of which is a community key, checked
 * by `account.test.ts` against the deny-list below.
 */
export const COMMUNITY_META_KEYS = [
  // the session — also cleared by signOutLocally(), listed for completeness
  'communityJoined',
  'communityProfileId',
  'communityHandle',
  // WHICH ACCOUNT THIS PHONE BELONGS TO. Classified with account deletion and
  // NOT with sign-out, which is the whole point of it: leaving has to leave
  // this behind, or coming back means guessing which of three doors was used
  // and which address — and a wrong guess is a second account holding half the
  // person's comments. Deleting the account clears it, because the thing it
  // names is gone. See `rememberAccount`.
  'communityLastEmail',
  'communityLastProvider',
  // the one-time offer, reset so a later re-join can be proposed again
  'communityAsked',
  'communityDeclined',
  'communityBannerDismissed',
  // the archive upload's bookmark, and whether it finished — one pair per kind,
  // because the three walk three different tables and resume independently
  'communitySeedProgress',
  'communitySeedDone',
  'communitySeedRatingsProgress',
  'communitySeedRatingsDone',
  'communitySeedCharactersProgress',
  'communitySeedCharactersDone',
  // and for the rescued comment photographs, which upload one at a time and so
  // resume more often than any other phase
  'communitySeedImagesProgress',
  'communitySeedImagesDone',
  // what the last COMPLETE upload sent, and under which contract revision —
  // the pair `syncArchiveIfNeeded` compares on every open. Cleared on deletion
  // so a re-join uploads its archive to the new account instead of believing a
  // previous account's run covered it.
  'communitySeedRevision',
  'communitySeedFingerprint',
  // friend reconciliation: what was last sent, and what came back
  'communityFriendsFingerprint',
  'communityFriendMatches',
  // the cached inbox badge
  'communityUnread',
  // the background aggregate sweep: when it last ran, where it got to, when it
  // last completed and against which set of ratings. All four are derived from
  // local rows and cost nothing to lose — they are cleared with the rest so a
  // re-join starts its sweep clean rather than resuming somebody else's.
  'communityPrefetchAt',
  'communityPrefetchCursor',
  'communityPrefetchSweptAt',
  'communityPrefetchFingerprint',
  // what the last published profile covered — see `publishIfChanged`
  'communityPublishFingerprint',
  'communityPublishState',
  // this phone's first-publish check — see `libraryLooksSmaller` — and the
  // one-shot "this phone takes the profile over" — see `PublishHoldReason`
  'communityPublishedFrom',
  'communityPublishHold',
  'communityPublishClaim',
  // and WHICH lists and favourites it holds — the grandfather set. Cleared
  // with the account, or a new profile would inherit the previous one's
  // exemptions and publish past its cap on the first run.
  'communityPublishedKeys',
  // What the server was last told the avatar and the cover are. NOT the
  // pictures: `avatarFile` and `coverFile` are this person's own profile on
  // their own phone and outlive any account, exactly as the library does.
  // These two are only the memory of having sent them, so a re-join re-sends.
  'communityCoverSent',
  'communityAvatarSent',
  // The friends feed's cache and its throttle stamp (community-feed.ts): one
  // account's friends, never to be shown to the next one.
  'communityFeed',
  'communityFeedAt',
  // Watching together (community-together.ts): which togethers this account is
  // in, what position it last sent, and the cached details. A new account must
  // publish its own cursor rather than inherit "already sent" from the last.
  'communityTogetherActive',
  'communityTogetherShows',
  'communityTogetherSent',
  'communityTogetherDetails',
  'communityTogetherIndexAt',
  // Every shared list's index row (2.4.3): the band and the tracking engine read it.
  'communitySharedIndex',
  // Which lead "mark it for both of us" last followed (2.4.0).
  'communityTogetherCaught',
] as const;

/**
 * The seed bookmarks alone — what "re-upload my archive" clears and nothing
 * else.
 *
 * A SUBSET OF `COMMUNITY_META_KEYS`, and `account.test.ts`'s sibling guard
 * stands over that: re-uploading must not sign the user out, must not re-arm
 * the one-time join offer, must not drop the friend matches, and above all must
 * not touch a single local key. It clears six bookmarks so `seedEverything()`
 * walks the archive from the top again — which is safe by construction, because
 * the server derives a comment's id from its content and keys a vote on
 * (person, target), so every re-sent row is a no-op it reports as `skipped`.
 *
 * WHY IT IS NEEDED AT ALL. A phase marked done under an older build is never
 * revisited. Someone who seeded in the comment-only era has a `communitySeedDone`
 * flag and no ratings on the server; someone who seeded before the multi-emotion
 * contract has ratings carrying exactly ONE feeling each, because the old mapper
 * kept the lowest-indexed one. Both are invisible from inside the app, and both
 * are fixed by walking the archive again.
 */
export const COMMUNITY_SEED_META_KEYS = [
  'communitySeedProgress',
  'communitySeedDone',
  'communitySeedRatingsProgress',
  'communitySeedRatingsDone',
  'communitySeedCharactersProgress',
  'communitySeedCharactersDone',
  'communitySeedImagesProgress',
  'communitySeedImagesDone',
] as const;

/** A fresh array, for the same reason `metaKeysClearedOnAccountDeletion` returns one. */
export function metaKeysClearedByArchiveReupload(): readonly string[] {
  return [...COMMUNITY_SEED_META_KEYS];
}

/**
 * The session keys. `signOutLocally()` writes these three itself; they are
 * named here only so the partition test below can account for every key.
 */
export const COMMUNITY_SESSION_META_KEYS = [
  'communityJoined',
  'communityProfileId',
  'communityHandle',
] as const;

/**
 * WHICH ACCOUNT THIS PHONE BELONGS TO — the address and the provider.
 *
 * ITS OWN SET because its lifetime matches none of the others. The session keys
 * die with the token; the sign-out keys record what was sent to an account and
 * must not be trusted for a different one. These two are the opposite: they are
 * worth nothing to an attacker, prove nothing, and are the one thing worth
 * keeping when somebody leaves — otherwise coming back means remembering which
 * of three doors was used, and a wrong guess makes a SECOND account holding
 * half their comments.
 *
 * Cleared by account deletion, where the account they name no longer exists,
 * and by "Not you?" on the join screen. See `rememberAccount`.
 */
export const COMMUNITY_IDENTITY_META_KEYS = ['communityLastEmail', 'communityLastProvider'] as const;

/**
 * The one-time join offer. Deliberately NOT cleared by a sign-out: the user
 * answered that question once, and re-asking someone who chose to leave is the
 * behaviour the prompt module exists to prevent. A deletion re-arms it, because
 * "I deleted my account" is the one event that makes the offer new again.
 */
export const COMMUNITY_OFFER_META_KEYS = [
  'communityAsked',
  'communityDeclined',
  'communityBannerDismissed',
] as const;

/**
 * What a SIGN-OUT clears: every key that records what THIS DEVICE has already
 * sent to, or already learned from, ONE PARTICULAR ACCOUNT.
 *
 * WHY SIGNING OUT MUST CLEAR THEM. None of these keys names the account it
 * belongs to. `communitySeedDone` means "the archive was uploaded" with no
 * "…to whom"; `communityFriendMatches` holds people found under one identity;
 * the prefetch cursor bookmarks a sweep made with one token. Leave them in
 * place across a sign-out and the next sign-in — which may be a different
 * Apple ID, and after a deletion is ALWAYS a new profile — inherits the last
 * account's bookkeeping and concludes there is nothing to upload. The archive
 * then never reaches the new account, silently, with no surface anywhere in
 * the app that would show it.
 *
 * Everything here is derived from local rows and costs nothing to rebuild: the
 * seed re-walks tables the phone already holds, the sweep re-runs, the friend
 * list re-reconciles. Re-sending is safe by construction — the server derives
 * a comment's id from its content and keys a vote on (person, target), so a
 * repeat is a no-op it reports as `skipped`.
 *
 * A SUBSET OF `COMMUNITY_META_KEYS`, guarded by `account.test.ts`, which also
 * checks the three sets partition it exactly — so a key added to the deletion
 * list in future has to be classified rather than quietly forgotten here.
 */
export const COMMUNITY_SIGN_OUT_META_KEYS = [
  ...COMMUNITY_SEED_META_KEYS,
  'communitySeedRevision',
  'communitySeedFingerprint',
  'communityFriendsFingerprint',
  'communityFriendMatches',
  'communityUnread',
  'communityPrefetchAt',
  'communityPrefetchCursor',
  'communityPrefetchSweptAt',
  'communityPrefetchFingerprint',
  // what the last published profile covered — see `publishIfChanged`
  'communityPublishFingerprint',
  'communityPublishState',
  // this phone's first-publish check — see `libraryLooksSmaller` — and the
  // claim: a new account must not inherit this phone taking over its profile.
  'communityPublishedFrom',
  'communityPublishHold',
  'communityPublishClaim',
  // and which lists and favourites that was — see the note above.
  'communityPublishedKeys',
  // and what it was last told the avatar and cover are — see the note on these
  // two in COMMUNITY_ACCOUNT_META_KEYS above.
  'communityCoverSent',
  'communityAvatarSent',
  // The friends feed's cache and its throttle stamp (community-feed.ts): one
  // account's friends, never to be shown to the next one.
  'communityFeed',
  'communityFeedAt',
  // Watching together (community-together.ts): which togethers this account is
  // in, what position it last sent, and the cached details. A new account must
  // publish its own cursor rather than inherit "already sent" from the last.
  'communityTogetherActive',
  'communityTogetherShows',
  'communityTogetherSent',
  'communityTogetherDetails',
  'communityTogetherIndexAt',
  // Every shared list's index row (2.4.3): the band and the tracking engine read it.
  'communitySharedIndex',
  // Which lead "mark it for both of us" last followed (2.4.0).
  'communityTogetherCaught',
] as const;

/** A fresh array, for the same reason `metaKeysClearedOnAccountDeletion` returns one. */
export function metaKeysClearedOnSignOut(): readonly string[] {
  return [...COMMUNITY_SIGN_OUT_META_KEYS];
}

/**
 * Keys that hold LOCAL data — the library, the import, the backups. Nothing in
 * the community layer may ever clear one of these. This constant exists to be
 * the other half of a test, not to be read at runtime.
 *
 * `tvtimeUserId` and `tvtimeFriends` are the trap: they are named after TV
 * Time and they are read by the community code (friend reconciliation sends
 * them), so they look like community state. They are not. They came out of the
 * user's own GDPR export, they are what `exporter.ts` writes back out, and
 * they must survive an account deletion exactly as the watch history does.
 */
export const LOCAL_ONLY_META_KEYS = [
  'tvtimeUserId',
  'tvtimeFriends',
  'tvtimeFollowers',
  'tvtimeFollowingNames',
  'tvtimeNotifications',
  'libraryOwner',
  'importPending',
  'importResumeTries',
  'resumedImportSummary',
  'repairRev',
  'customLists',
  'deletedShows',
  'deletedMovies',
  'deletedComments',
  'deletedImportedLists',
  'unmarkedEpisodes',
  'moviesVersion',
  'votesVersion',
  'username',
  'bio',
  'avatarFile',
  'avatarUrl',
  'coverFile',
  'coverUrl',
  'birthYear',
  'gender',
  'country',
  'countryCode',
  'icloudBackupAt',
  'icloudBackupHash',
  'icloudBackupSig',
  'lastExportSig',
  'manualExportAt',
  'onboarded',
  'userTvdbKey',
  'popcornBest',
] as const;

/**
 * Exactly the `meta` keys a community account deletion clears — nothing else
 * in the app is touched, and no table is touched at all.
 *
 * A function rather than the bare constant so the caller cannot mutate the
 * list it is about to loop over, and so the guard test has something with a
 * signature to hold onto.
 */
export function metaKeysClearedOnAccountDeletion(): readonly string[] {
  return [...COMMUNITY_META_KEYS];
}

// ── the archive's own shape, and when to send it again ───────────────────────
//
// A DONE FLAG CAN NEVER SURVIVE A CONTRACT CHANGE. `runKeyedSeed` bookmarks a
// cursor and stamps a "finished" flag, and neither is ever revisited. That is
// the right answer to "was this row sent" and the wrong answer to "was this row
// sent in the shape the server now stores", which is a different question and
// the one that actually broke: everything seeded before the multi-emotion
// change went up carrying ONE feeling per title, and no flag anywhere records
// that. Two facts are needed, and they are independent:
//
//  - a REVISION of the upload contract, bumped by hand when what we send
//    changes shape, and
//  - a FINGERPRINT of what the archive locally holds, so a rating tapped after
//    the seeding run still reaches the server.
//
// Both live here, pure, so the launch path is a comparison of two short strings
// and the whole decision is testable without a database or a network.

/**
 * How much of each seedable thing the library currently holds.
 *
 * COUNTS, NOT CONTENT. This is composed on every launch, so it has to be nearly
 * free: six `COUNT(*)`s over indexed tables. Hashing row contents would catch a
 * rating changed from four stars to five without changing the count — and would
 * also read every rated row on every launch, which is exactly the cost this is
 * supposed to avoid. The miss is acceptable and self-correcting: the same star
 * is re-sent by the live vote path the moment it is tapped, and any revision
 * bump re-walks everything anyway.
 */
export type ArchiveCounts = {
  comments: number;
  episodeRatings: number;
  episodeEmotions: number;
  movieRatings: number;
  movieEmotions: number;
  characterVotes: number;
  movieCharacterVotes: number;
};

/**
 * The counts as one short, stable string.
 *
 * Order is fixed and positional, so a zero still occupies its slot and two
 * different archives cannot collide by shifting. Non-numbers and negatives fold
 * to 0 rather than producing `NaN`, because this string is compared for equality
 * and `'NaN' === 'NaN'` would silently mean "nothing changed" for ever.
 */
export function archiveFingerprint(counts: ArchiveCounts): string {
  const n = (v: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return [
    n(counts.comments),
    n(counts.episodeRatings),
    n(counts.episodeEmotions),
    n(counts.movieRatings),
    n(counts.movieEmotions),
    n(counts.characterVotes),
    n(counts.movieCharacterVotes),
  ].join('.');
}

/**
 * What a launch should do about the archive.
 *
 *  - `nothing` — same contract, same archive. Returns before a token is even
 *    read, so an unchanged launch costs ZERO requests. This is the common case
 *    and it has to be genuinely free: `backend/docs/PLAN.md` §4 sizes the free
 *    tier at a handful of requests per user per day.
 *  - `full` — the contract moved (or nothing was ever stamped). Every cursor and
 *    DONE flag is cleared first, so the whole archive is re-sent in the new
 *    shape. Safe by construction: the server derives a comment's id from its
 *    content and keys a vote on (person, target), so a re-sent row is written
 *    once and reported as `skipped` for ever after.
 *  - `incremental` — same contract, more rows locally than last time. The
 *    cursors STAY, so only what sits past each bookmark is sent. A user who
 *    rated three episodes last night uploads three rows, not seven years.
 */
export type ArchiveSyncAction = 'nothing' | 'full' | 'incremental';

export function decideArchiveSync(
  stored: { revision: string | null; fingerprint: string | null },
  current: { revision: number; fingerprint: string },
): ArchiveSyncAction {
  // Nothing stored, a blank left by `resetSeedProgress`, or a number this build
  // does not recognise: treat as never synced. `full` is always the safe answer
  // — it costs requests the server dedupes, where a wrong `nothing` costs the
  // user their archive silently and for ever.
  const rev = Number(stored.revision ?? '');
  if (!stored.revision || !Number.isInteger(rev) || rev !== current.revision) return 'full';
  if (!stored.fingerprint) return 'full';
  return stored.fingerprint === current.fingerprint ? 'nothing' : 'incremental';
}

// ── one follow list, from two places ─────────────────────────────────────────

/** A person as the export knew them: an id, and whatever the notifications named. */
export type ArchiveFriend = {
  id: string;
  name: string | null;
  /** Local filename of the avatar rescued at import, when there is one. */
  image?: string | null;
  /** The original CDN link, dead now, kept so an export round-trips. */
  imageUrl?: string | null;
};

/** A person as the server knows them. */
export type CommunityPerson = {
  handle: string;
  display_name?: string | null;
  avatar_key?: string | null;
};

/** One row of the merged list. */
export type FollowRow = {
  /** Stable across a re-render: the handle when there is one, else the TV Time id. */
  key: string;
  name: string;
  /** Set only for somebody who is on OpenTV — the row taps through to them. */
  handle: string | null;
  avatarKey: string | null;
  /** The archive's own avatar, for a person who is not here. */
  image: string | null;
  imageUrl: string | null;
  /**
   * False means: this is somebody you followed on TV Time who has not joined.
   * The row offers an invite instead of a profile.
   */
  onOpenTV: boolean;
};

/**
 * The follow list the app shows: everybody, once.
 *
 * WHY THEY MERGE AT ALL. A user's TV Time friends and their OpenTV follows are
 * not two audiences; they are one list of people, some of whom have arrived.
 * Shown as separate screens — which is what the app did — the numbers under a
 * profile read "0 following" to somebody with ten friends, and the people they
 * came here to find look like they do not exist.
 *
 * DEDUPE IS BY TV TIME ID, NOT BY NAME. `matches` maps an archive id to the
 * handle it answered to during reconciliation, so a friend who has joined is
 * one row and not two. Matching on names would fold two different people
 * called "sarah" into one and split anybody who renamed themselves — and this
 * export has both a "Sarah" and a "sarah".
 *
 * ARCHIVE ORDER IS KEPT, and community-only people follow. The archive is the
 * list the user recognises; a name they have known for years should not be
 * pushed below a handle they just met.
 */
export function mergeFollowList(
  archive: readonly ArchiveFriend[],
  community: readonly CommunityPerson[],
  matches: readonly { handle: string; tvtime_user_id?: number | null }[],
  fallbackName: string,
): FollowRow[] {
  const handleFor = new Map<string, string>();
  for (const m of matches) {
    if (m.tvtime_user_id != null) handleFor.set(String(m.tvtime_user_id), m.handle);
  }
  const byHandle = new Map(community.map((p) => [p.handle, p]));

  const claimed = new Set<string>();
  const rows: FollowRow[] = archive.map((f) => {
    const handle = handleFor.get(f.id) ?? null;
    const person = handle ? byHandle.get(handle) : undefined;
    if (handle) claimed.add(handle);
    return {
      key: handle ?? f.id,
      // The community display name wins where there is one — it is what that
      // person calls themselves NOW — then the archive's, then the fallback.
      name: person?.display_name || f.name || (handle ? `@${handle}` : fallbackName),
      handle,
      avatarKey: person?.avatar_key ?? null,
      image: f.image ?? null,
      imageUrl: f.imageUrl ?? null,
      onOpenTV: handle !== null,
    };
  });

  for (const p of community) {
    if (claimed.has(p.handle)) continue;
    rows.push({
      key: p.handle,
      name: p.display_name || `@${p.handle}`,
      handle: p.handle,
      avatarKey: p.avatar_key ?? null,
      image: null,
      imageUrl: null,
      onOpenTV: true,
    });
  }
  return rows;
}

/**
 * How many people the merged follow list holds — the number the Profile tab
 * prints over it.
 *
 * Computed from the same three inputs `mergeFollowList` uses, so the count and
 * the length of the list it opens cannot drift apart. They did: the profile
 * said "0 following" and the screen behind it listed ten.
 *
 * `serverCount` is a COUNT and not a list — the profile endpoint returns a
 * number, and paging every follower just to size a label would be absurd — so
 * the overlap is subtracted rather than deduped: of the people the server
 * counts, `alsoHere` many are already in the archive rows. Clamped at zero,
 * because a stale match (someone who has since deleted their account) would
 * otherwise subtract more than the server ever counted.
 */
export function mergedFollowTotal(
  archive: readonly { id: string }[],
  matches: readonly { tvtime_user_id?: number | null }[],
  serverCount: number,
): number {
  if (archive.length === 0) return serverCount;
  const matched = new Set(
    matches.map((m) => (m.tvtime_user_id == null ? null : String(m.tvtime_user_id))).filter((v): v is string => v !== null),
  );
  const alsoHere = archive.filter((f) => matched.has(f.id)).length;
  return archive.length + Math.max(0, serverCount - alsoHere);
}

/**
 * The archive friends who have NOT turned up on OpenTV — the "not here yet"
 * half of the reconnect screen.
 *
 * The same id-not-name rule `mergeFollowList` documents: a match is claimed by
 * `tvtime_user_id`, so somebody who joined and renamed themselves is still
 * recognised, and two different people called "sarah" stay two people. A match
 * carrying no `tvtime_user_id` (stored by a build before the server returned
 * one) claims nobody, which shows a friend as still absent rather than quietly
 * crossing the wrong name off.
 */
export function unmatchedArchiveFriends<T extends { id: string }>(
  archive: readonly T[],
  matches: readonly { tvtime_user_id?: number | null }[],
): T[] {
  const matched = new Set(matches.map((m) => (m.tvtime_user_id == null ? '' : String(m.tvtime_user_id))));
  return archive.filter((f) => !matched.has(f.id));
}

/** How many matches the profile banner has already been dismissed for. */
export const RECONNECT_SEEN_KEY = 'reconnectMatchesSeen';

/**
 * Whether the profile should offer the reconnect banner, and it is a COUNT and
 * not a boolean because "seen" means "seen this many" — dismissing at two
 * matches must not silence the banner when a third friend arrives, and a fourth
 * after that, for ever. Returns 0 when there is nothing new to say.
 */
export function reconnectBannerCount(matches: number, seen: string | null | undefined): number {
  const n = Number(seen ?? '');
  return matches > (Number.isFinite(n) ? n : 0) ? matches : 0;
}

/**
 * A local comment row — what this phone still knows about a comment the server
 * has returned. Named for the picture because that is what it was added for,
 * and it now carries `type` as well: a row the export marked `reply` whose
 * parent belongs to somebody else is a reply to nothing here, and saying so is
 * the difference between a stray sentence and a comment that makes sense.
 */
export type LocalCommentPicture = {
  text: string;
  date: string;
  image: string | null;
  imageUrl?: string | null;
  ratio?: number | null;
  /** `comment` or `reply`, as TV Time's export had it. */
  type?: string | null;
};

/**
 * True when this is a reply whose original is nowhere in OpenTV.
 *
 * TV Time exported the user's OWN comments and nothing else, so a reply's
 * parent — somebody else's words — was never in the file and cannot be
 * imported by anybody. Rendered without a note, such a reply reads as a
 * non-sequitur: "Happy that you loved the movie" sitting alone at the top of a
 * thread, answering a question no one can see.
 *
 * The server now says so itself (`orphan_reply`, from TV Time's parent id kept
 * at import), which is what reaches every other reader; the local archive's
 * `type` still answers for this phone's own rows before a re-seed has sent it.
 */
export function isOrphanedReply(
  local: { type?: string | null } | undefined,
  serverParentId: string | null,
  /** The server's own word for it (`orphan_reply`), which reaches every reader, not only the author. */
  serverOrphan?: boolean,
): boolean {
  return serverParentId === null && (serverOrphan === true || (local?.type ?? '').toLowerCase() === 'reply');
}

/** What a server comment carries back for the same post. */
export type PicturedComment = { body: string; created_at: string };

/**
 * The picture for a comment the SERVER returned, found on THIS phone.
 *
 * WHY A LOOKUP AND NOT A FIELD. The server stores comment images but
 * deliberately serves none of them: they sit at `scan_status = 'pending'` until
 * image scanning is live, and until then no route reads one back. So a comment
 * fetched from the server has no picture in it — and the picture-only ones,
 * which are the whole post, rendered as an empty card with a "📷" caption.
 *
 * The phone already holds the file. This joins the two on the pair that both
 * sides derive from the same row — `seedTimestamp(date)` is exactly the
 * `created_at` the seeder sent, and the body is the text it sent — so a match
 * is the same post and not a coincidence. A comment written on another device
 * simply has no local file and keeps the caption.
 *
 * Returns a MAP built once per list rather than a per-row scan: a library with
 * five thousand comments would otherwise be a scan per rendered row.
 */
export function localPictureIndex(rows: readonly LocalCommentPicture[]): Map<string, LocalCommentPicture> {
  const out = new Map<string, LocalCommentPicture>();
  for (const r of rows) {
    const at = seedTimestamp(r.date);
    if (!at) continue;
    // First wins: two identical posts at the identical second are the same
    // picture, and a later duplicate row must not replace it.
    const key = `${at}|${(r.text ?? '').trim()}`;
    if (!out.has(key)) out.set(key, r);
  }
  return out;
}

/** The key side of the same rule, for a comment as the server returned it. */
export function pictureKeyOf(c: PicturedComment): string {
  return `${c.created_at}|${(c.body ?? '').trim()}`;
}

// ── what a profile publishes ─────────────────────────────────────────────────

/**
 * A row on its way to a published shelf.
 *
 * TWO RANKS, because the profile draws two shelves out of one list and they
 * are not in the same order. `rank` is the position on the MAIN shelf — the
 * Shows or Movies rail, most recently watched first. `favRank` is the position
 * among the FAVOURITES, which is the order the owner dragged them into.
 *
 * Either may be null: a hearted show that has never been watched is not on the
 * main shelf, and most titles are not favourites.
 */
export type LocalTitle = {
  name: string;
  poster: string | null;
  favourite: boolean;
  rank: number | null;
  favRank?: number | null;
  tvdbId?: number;
  year?: string | null;
};

/** One title as `PUT /v1/me/published` takes it. Snake case: it is the wire. */
export type PublishedTitle = {
  target_source: 'tvdb' | 'title';
  target_key: string;
  name: string;
  poster: string | null;
  favourite: boolean;
  rank: number | null;
  fav_rank: number | null;
};

/**
 * WHAT A PROFILE SHOWS. Not what a library may hold.
 *
 * These cap the shelf, never the device. A person may favourite as many shows
 * as they like and keep as many lists as they like; the phone stores all of it
 * and always will. What is bounded is how much of it goes onto a public page,
 * which is the part that costs somebody else's bandwidth and our storage.
 *
 * SET BEFORE THE COMMUNITY SHIPS, deliberately. A cap introduced later takes
 * something away from people who already have it — the mistake that earned
 * Trakt its backlash when it capped lists retroactively. Introduced with the
 * feature, it is simply the shape of the feature.
 *
 * The favourites cap is applied by drag order, so it is the owner who decides
 * which twenty — not recency, and not us.
 */
export const PROFILE_FAVOURITE_LIMIT = 20;
export const PROFILE_LIST_LIMIT = 10;

/**
 * THE CAP CONSTRAINS PUBLISHING MORE. IT NEVER UNPUBLISHES.
 *
 * Publishing is a REPLACEMENT — each run sends the whole shelf and the server
 * deletes what was there — so a cap applied naively is not a cap at all, it is
 * a delete. The day somebody's Plus lapses, a blind `.slice(0, 10)` would take
 * thirty published lists off their profile on the next launch, silently, from a
 * background sync they never asked for. That is the Trakt mistake with an
 * automated hand on the lever.
 *
 * So the caller passes the keys it has ALREADY published, and:
 *
 *   - every already-published item is kept, wherever it sits in the order;
 *   - new items join, in order, until the TOTAL reaches `cap`;
 *   - a set already over `cap` therefore stays over it, and simply stops
 *     growing.
 *
 * The published ones are counted BEFORE the walk, not as they are met, or an
 * item grandfathered at the bottom of the order would let the whole cap's worth
 * of new ones in above it — a cap of ten quietly publishing eleven, twelve,
 * thirteen, one lapsed subscriber at a time.
 *
 * `cap` is `Infinity` for Plus, which makes the whole thing a copy.
 */
export function withinPublishCap<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  alreadyPublished: readonly string[],
  cap: number,
): T[] {
  const published = new Set(alreadyPublished);
  // Only the ones still on the device: a list deleted since is not on the
  // server either (publishing replaced it away), so it must not hold a place.
  const grandfathered = items.filter((i) => published.has(keyOf(i))).length;
  let room = Math.max(0, cap - grandfathered);
  const kept: T[] = [];
  for (const item of items) {
    if (published.has(keyOf(item))) kept.push(item);
    else if (room > 0) {
      room -= 1;
      kept.push(item);
    }
  }
  return kept;
}

/**
 * Whether to offer Plus here: the free tier is publishing everything it can and
 * there is more where that came from. False for Plus, and false at exactly the
 * cap — nothing is being held back yet, so there is nothing to say.
 */
export function publishCapHit(plus: boolean, publishable: number, cap: number): boolean {
  return !plus && publishable > cap;
}

/**
 * The shelf, ready to send — or nothing, for a row that cannot be addressed.
 *
 * IDENTITY IS THE WHOLE JOB HERE. A shelf tile and a title's comment thread
 * have to agree about what they point at, or tapping a tile opens a page whose
 * numbers belong to something else. So a show is `tvdb:<id>` and a film is
 * `title:<slug>|<year>` — `targetKey`, the same function the ratings and the
 * comments already go through, rather than a second spelling of the same rule.
 *
 * A film with no title left to key on is dropped rather than sent under an
 * empty key, which would collide with every other such film on the server.
 */
export function titlesForPublish(rows: readonly LocalTitle[], kind: 'show' | 'movie'): PublishedTitle[] {
  const out: PublishedTitle[] = [];
  const seen = new Set<string>();
  // ONE ROW PER KEY, the first (newest) wins: a film kept twice (a rewatch as
  // a second row) once went up twice, and on a shelf past one chunk the two
  // copies made a diff publish rewrite that row on every run.
  const push = (t: PublishedTitle) => {
    if (seen.has(t.target_key)) return;
    seen.add(t.target_key);
    out.push(t);
  };
  for (const r of rows) {
    const name = (r.name ?? '').trim();
    if (!name) continue;
    if (kind === 'show') {
      if (!r.tvdbId || r.tvdbId <= 0) continue;
      push({
        target_source: 'tvdb',
        target_key: String(r.tvdbId),
        name,
        poster: r.poster ?? null,
        favourite: r.favourite,
        rank: r.rank,
        fav_rank: r.favRank ?? null,
      });
    } else {
      const key = targetKey('title', { title: name, year: r.year ?? null });
      // `slug('')` is empty, and an empty key would put every unnameable film
      // in one bucket shared with every other profile's.
      if (!key || key.startsWith('|')) continue;
      push({
        target_source: 'title',
        target_key: key,
        name,
        poster: r.poster ?? null,
        favourite: r.favourite,
        rank: r.rank,
        fav_rank: r.favRank ?? null,
      });
    }
  }
  return out;
}

/**
 * IS THIS PHONE'S LIBRARY A STRANGER TO THE PROFILE IT IS ABOUT TO REPLACE?
 *
 * Publishing replaces the whole shelf. A second phone that "started fresh" and
 * signed into an existing account would, on its first watched episode, swap a
 * 300-show profile for a 1-show one. Asked only before the FIRST publish from a
 * device, so a library that legitimately shrinks later is never second-guessed.
 *
 * Half is the line: a fresh start is far below it, a restored copy is at it.
 * Under 20 published titles there is nothing worth protecting and nothing to ask.
 */
export function libraryLooksSmaller(
  mine: { episodes: number; movies: number },
  published: { episodes_watched: number; movies_count: number } | null,
): boolean {
  if (!published) return false;
  const theirs = (published.episodes_watched || 0) + (published.movies_count || 0);
  return theirs >= 20 && mine.episodes + mine.movies < theirs / 2;
}

/**
 * WHY THIS PHONE IS HOLDING ITS LIBRARY BACK FROM THE PROFILE.
 *
 *   'smaller'       the first-publish check found the profile has more than
 *                   this phone — see `libraryLooksSmaller`.
 *   'other_device'  the server answered `not_publisher`: another of the
 *                   person's phones publishes this free profile (backend 0052).
 *
 * The meta value is `${profileId}:${reason}`, so a hold set under one account
 * means nothing under the next. A bare profile id is what the first build
 * wrote, before there were two reasons, and still reads as 'smaller'.
 */
export type PublishHoldReason = 'smaller' | 'other_device';

export function publishHoldValue(profileId: string, reason: PublishHoldReason): string {
  return `${profileId}:${reason}`;
}

export function parsePublishHold(
  raw: string | null | undefined,
  profileId: string | null | undefined,
): PublishHoldReason | null {
  if (!raw || !profileId) return null;
  if (raw === profileId || raw === `${profileId}:smaller`) return 'smaller';
  return raw === `${profileId}:other_device` ? 'other_device' : null;
}

/**
 * The two totals a profile publishes.
 *
 * Minutes, not seconds and not a formatted string: the server stores a number
 * and every client formats it in its own language. `clockOf` on the phone turns
 * it into "19 months 6 days" and a future web profile would do the same from
 * the same integer.
 */
export function publishableStats(input: {
  episodes: number;
  /** MINUTES, as `getTotals()` returns them — already gap-filled. */
  showMinutes: number;
  /** MINUTES, as `getMovieTotals()` returns them — likewise. */
  movieMinutes: number;
  /*
   * HOW MANY SHOWS AND FILMS THIS LIBRARY HOLDS, which is not how many it
   * PUBLISHES.
   *
   * The server used to derive these from the length of the shelf it was
   * handed, and the shelf is capped -- so a library of two thousand films
   * reported "250 films", the cap, as though it were a total. Chunking made it
   * worse still: with the shelf split across requests the count became the
   * size of the LAST chunk.
   *
   * The phone is the only place that knows the real number, so the phone sends
   * it. Optional, because a server that has not been told still has to fall
   * back to counting rows.
   */
  shows?: number;
  movies?: number;
}): {
  episodes_watched: number;
  minutes_watched: number;
  movie_minutes: number;
  shows_count: number;
  movies_count: number;
  /** Simple view (2.0.4): set by the publisher, never by this builder. */
  simple_view?: boolean;
} {
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return {
    shows_count: n(input.shows ?? 0),
    movies_count: n(input.movies ?? 0),
    episodes_watched: n(input.episodes),
    // MINUTES IN, MINUTES OUT. Both totals arrive already converted and
    // gap-filled — the raw `SUM(runtime)` columns are seconds, but neither
    // getter returns them raw, because roughly 40% of imported rows carry no
    // runtime at all and counting those as zero reads months short. Dividing
    // here, as an earlier version did, made a 3,385-episode profile publish
    // "1 day": the same figure the Stats screen shows, sixty times too small.
    //
    // SEPARATE, because the profile draws four cards and two of them are about
    // films alone — TV time and Movie time. A single combined figure cannot be
    // split back apart, so a profile built from one could never show the same
    // Stats section as the owner's own screen, which is the entire point.
    minutes_watched: n(input.showMinutes),
    movie_minutes: n(input.movieMinutes),
  };
}


/**
 * HOW THE LISTS THEMSELVES ARE ORDERED — not the titles inside one.
 *
 * `customLists` has always been an ordered array, but nothing could reorder it,
 * so an imported library arrived in whatever order the export happened to emit
 * and stayed there. A tester with a dozen imported lists put it exactly: "the
 * lists aren't in the order they were created ... it would be useful to
 * rearrange them."
 *
 * `custom` is that stored array as-is, and it is what the up/down nudges edit.
 * Every other option is a derived view and never writes the stored order back.
 */
export type ListSort = 'custom' | 'az' | 'recent' | 'size';

export const LIST_SORTS: readonly ListSort[] = ['custom', 'az', 'recent', 'size'];

export function isListSort(v: string | null | undefined): v is ListSort {
  return v != null && (LIST_SORTS as readonly string[]).includes(v);
}

// ─── the films the export could not name ──────────────────────────────────────

/**
 * A LIST ITEM IN THE EXPORT IS A UUID AND NOTHING ELSE.
 *
 * `lists-prod-lists.csv` stores a film as `map[type:movie uuid:d42b395b-…]` —
 * no title, no year, no poster. The importer can only name one if the same
 * uuid happens to reappear in the tracking rows, which do carry `movie_name`.
 * So a film is nameable if and only if the owner WATCHED it, and a list is
 * mostly things they have not: on one real export, `avenger` held 22 films and
 * 8 could be named.
 *
 * The rest are kept in `unresolved` rather than dropped, so the list still
 * reports its true size. These two functions are the repair: one asks what to
 * look up, the other puts the answers back. They are here rather than in the
 * screen because every rule below is a way to get it quietly wrong.
 */
export type RepairableList = {
  name: string;
  items: { kind: 'show' | 'movie'; name: string; poster: string | null; tvdbId?: number; tmdbId?: number }[];
  movieCount: number;
  totalCount?: number;
  unresolved?: string[];
};

/**
 * What the catalogue knows about one film.
 *
 * THE IDS ARE THE POINT, not an extra. A title alone means every screen that
 * opens the film has to SEARCH for it — showing a guess, then correcting itself
 * when a better match lands, which reads as the app malfunctioning. An id is
 * exact and settles it before anything is drawn. They are sparse (9% tmdb, 2%
 * tvdb across the whole catalogue) but heavily biased toward the films people
 * actually list: 13 of the 14 in one real watch-order list carried one.
 */
export type CatalogueTitle = { title?: string; tmdb_id?: number; tvdb_id?: number };

/**
 * Every uuid still waiting for a name, deduplicated across lists.
 *
 * DEDUPLICATED BECAUSE THE SAME FILM SITS IN SEVERAL LISTS — "watchlist" and
 * "to rewatch" overlap heavily, and asking twice for one answer is a bigger
 * request for no more information. Capped because this is one HTTP body.
 */
export function unresolvedUuids(lists: readonly RepairableList[], cap = 200): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const l of lists) {
    for (const u of l.unresolved ?? []) {
      // A malformed id cannot match anything and would only widen the request.
      if (!/^[0-9a-f-]{36}$/i.test(u) || seen.has(u)) continue;
      seen.add(u);
      out.push(u);
      if (out.length >= cap) return out;
    }
  }
  return out;
}

/**
 * Put the resolved names back into the lists.
 *
 * THE RULES, each of which is a bug that would otherwise ship:
 *
 * - a uuid the server did not know STAYS in `unresolved`. Dropping it would
 *   shrink the list to the size we can draw, which is the very lie this whole
 *   feature exists to undo, and it could never be retried later;
 * - `totalCount` does not move. It already counted these — they were always in
 *   the list, they just had no name — so adding to it would count them twice;
 * - a name already in the list is not added again. Two exports of the same
 *   library can carry the same film under a resolvable and an unresolvable
 *   uuid, and a list that repairs itself into duplicates is worse than one with
 *   holes;
 * - `userCreated` is deliberately NOT set. It protects a list from being
 *   rebuilt by a re-import, and a repaired list must still be re-importable —
 *   otherwise the repair freezes it against every future fix, including this
 *   same one running again with a fuller catalogue.
 */
export function applyResolvedTitles<T extends RepairableList>(
  lists: readonly T[],
  found: Readonly<Record<string, CatalogueTitle>>,
): { lists: T[]; fixed: number } {
  let fixed = 0;
  const out = lists.map((l) => {
    const pending = l.unresolved ?? [];
    if (pending.length === 0) return l;

    const have = new Set(l.items.filter((i) => i.kind === 'movie').map((i) => i.name.toLowerCase()));
    const items = [...l.items];
    const stillPending: string[] = [];

    for (const u of pending) {
      const hit = found[u];
      const name = (hit?.title ?? '').trim();
      if (!name) {
        stillPending.push(u);
        continue;
      }
      /*
       * COUNTED WHEN IT IS ADDED, not when it is named.
       *
       * A uuid can resolve to a film the list ALREADY holds — the recovery
       * feeds every uuid in the export back in, because there is no way to tell
       * from a stored item which uuid it came from. Counting those made the
       * alert say "Restored 22 films" over a list that gained 14, which is the
       * kind of number a user can check and we cannot afford to be wrong about.
       */
      if (have.has(name.toLowerCase())) continue;
      fixed++;
      have.add(name.toLowerCase());
      /*
       * The ids ride along when the catalogue has them. Only positive integers:
       * a 0 or a null written onto the item would be indistinguishable from a
       * real id at every call site, and the screens treat "has an id" as "do
       * not search".
       */
      const item: T['items'][number] = { kind: 'movie', name, poster: null };
      if (Number.isInteger(hit?.tmdb_id) && (hit?.tmdb_id ?? 0) > 0) item.tmdbId = hit?.tmdb_id;
      if (Number.isInteger(hit?.tvdb_id) && (hit?.tvdb_id ?? 0) > 0) item.tvdbId = hit?.tvdb_id;
      items.push(item);
    }

    if (stillPending.length === pending.length) return l;
    return {
      ...l,
      items,
      movieCount: items.filter((i) => i.kind === 'movie').length,
      unresolved: stillPending,
    };
  });
  return { lists: out, fixed };
}

/**
 * A list's `objects` column, in TV Time's own shape, for the export.
 *
 * HERE BECAUSE IT WAS LOSING DATA AND NOTHING COULD TEST IT. `exporter.ts`
 * cannot be imported by jest — it reaches SQLite — so the one line that decided
 * what a backup contained had no coverage at all, and it wrote `items` only.
 * The unnamed films are not in `items`; they are held separately as raw uuids.
 * So every backup dropped them, and `totalCount` was recomputed from the
 * survivors, which made the restore look correct. Measured on a real device: a
 * 22-film list came back as 8, permanently, with nothing to say so.
 *
 * A film we CAN name is written from its name; one we never could is written
 * from the uuid we kept. Both come out as `map[type:movie uuid:…]`, which is
 * what TV Time itself writes, so our own importer reads them with no special
 * case and the repair can still name them afterwards.
 */
/** A film that is only in a list, as the backup sidecar names it (2.6.2). */
export type ListFilm = { uuid: string; name: string; poster: string | null; tmdbId: number | null };

/**
 * FILMS THAT ARE ONLY IN A LIST. Not watched, not on the watchlist, so they have
 * no tracking row and no uuid in `movieUuid`, and `listObjectsColumn` dropped
 * them: a restore brought an "avenger" list of 22 back as 9 (17 Dec). Each gets
 * a uuid from its own series (`-9000-`, so it can never meet a tracking row's
 * `-8000-`), ADDED TO `movieUuid`, and is returned for the sidecar.
 */
export function assignListFilmUuids(
  lists: readonly { items?: readonly { kind: 'show' | 'movie'; name: string; poster?: string | null; tmdbId?: number }[] }[],
  movieUuid: Map<string, string>,
): ListFilm[] {
  const out: ListFilm[] = [];
  for (const l of lists) {
    for (const it of l.items ?? []) {
      if (it.kind !== 'movie' || !it.name || movieUuid.has(it.name)) continue;
      const uuid = `00000000-0000-4000-9000-${String(out.length + 1).padStart(12, '0')}`;
      movieUuid.set(it.name, uuid);
      out.push({ uuid, name: it.name, poster: it.poster ?? null, tmdbId: it.tmdbId ?? null });
    }
  }
  return out;
}

/** The sidecar's `listFilms`, read defensively: uuid → what the list showed. */
export function listFilmsByUuid(raw: unknown): Map<string, { name: string; poster: string | null; tmdbId: number | null }> {
  const out = new Map<string, { name: string; poster: string | null; tmdbId: number | null }>();
  if (!Array.isArray(raw)) return out;
  for (const f of raw as Record<string, unknown>[]) {
    if (!f || typeof f.uuid !== 'string' || typeof f.name !== 'string' || !f.name) continue;
    out.set(f.uuid, {
      name: f.name,
      poster: typeof f.poster === 'string' ? f.poster : null,
      tmdbId: typeof f.tmdbId === 'number' ? f.tmdbId : null,
    });
  }
  return out;
}

export function listObjectsColumn(
  items: readonly { kind: 'show' | 'movie'; name: string; tvdbId?: number }[],
  unresolved: readonly string[],
  movieUuid: ReadonlyMap<string, string>,
): string {
  const parts: string[] = [];
  for (const it of items) {
    if (it.kind === 'show' && it.tvdbId != null) parts.push(`map[id:${it.tvdbId} type:series]`);
    else if (movieUuid.has(it.name)) parts.push(`map[type:movie uuid:${movieUuid.get(it.name)}]`);
    // A film with neither an id nor a known uuid cannot be written in TV Time's
    // shape at all. It is dropped rather than invented — but it is a NAMED film,
    // so it is still in the library the import rebuilds from.
  }
  // Deduplicated against what the items already wrote: a film can be both named
  // and still listed as unresolved after a partial repair, and writing it twice
  // would grow the list by one on every export.
  const written = new Set(parts);
  for (const u of unresolved) {
    const entry = `map[type:movie uuid:${u}]`;
    if (!written.has(entry)) {
      written.add(entry);
      parts.push(entry);
    }
  }
  return `[${parts.join(' ')}]`;
}

/**
 * A–Z the way a shelf does it: "The Great" files under G.
 *
 * REPORTED BY A READER on the first day the app was posted publicly, and it is
 * the oldest convention in the business — every library, video shop and
 * streaming service ignores a leading article, because filing a third of a
 * catalogue under T is the same as not sorting it.
 *
 * ENGLISH ARTICLES ONLY, deliberately. The app ships in six languages but the
 * titles do not: they arrive from TheTVDB and TMDB, overwhelmingly in English.
 * Stripping "La" would refile "La Femme Nikita" under F, which is right in
 * France and wrong on an English shelf, and the convention genuinely differs by
 * country. One rule that is right for the data we actually hold beats six that
 * argue with each other.
 *
 * THE ARTICLE IS DROPPED, NOT MOVED. "Great, The" is a card-catalogue habit
 * that only makes sense on paper; on a screen the title stays as written and
 * only its position changes.
 */
const LEADING_ARTICLE = /^(?:the|a|an)\s+/i;

export function titleSortKey(name: string): string {
  return name.replace(LEADING_ARTICLE, '');
}

/**
 * The comparison every A–Z in the app runs through.
 *
 * `localeCompare` so "Éire" files under E and Arabic names order sanely — the
 * app ships in six languages and a raw `<` would sort by code point. The
 * original name breaks ties, so "The Office" and "Office" keep a stable order
 * instead of swapping places between renders.
 */
export function compareTitles(a: string, b: string): number {
  return titleSortKey(a).localeCompare(titleSortKey(b)) || a.localeCompare(b);
}

/** Only the fields the sort reads, so the bundled seed lists — whose items
 *  carry no `kind` — go through the same function as imported ones. */
export type SortableList = { name: string; items: readonly unknown[]; totalCount?: number; pinned?: boolean };

export function sortLists<T extends SortableList>(lists: readonly T[], sort: ListSort): T[] {
  const out = [...lists];
  if (sort === 'az') out.sort((a, b) => compareTitles(a.name, b.name));
  // `totalCount` counts entries the export named but could not resolve, so it is
  // the honest size of a list rather than the number of posters we can draw.
  else if (sort === 'size') out.sort((a, b) => sizeOfList(b) - sizeOfList(a));
  // `recent` is CREATION order, not modification: nothing records a modified
  // time, but the export carries a real `created_at` and the importer now lays
  // the lists down in that order (see `orderImportedLists`). So the stored
  // array already IS creation order until the user rearranges it.
  return pinnedFirst(out);
}

/**
 * A PIN OUTRANKS EVERY SORT, including the user's own drag order.
 *
 * Applied last and to all four sorts, because a pin means "this one, at the
 * top" and a list that jumped back into the pack the moment somebody sorted
 * A–Z would be a pin that only sometimes pins. Stable, so within the pinned
 * group and within the rest the chosen sort still decides.
 */
function pinnedFirst<T extends SortableList>(lists: T[]): T[] {
  if (!lists.some((l) => l.pinned === true)) return lists;
  return [...lists.filter((l) => l.pinned === true), ...lists.filter((l) => l.pinned !== true)];
}

function sizeOfList(l: SortableList): number {
  return l.totalCount ?? l.items.length;
}

/**
 * Where a list moves to when nudged, or -1 when it cannot move.
 *
 * Separate from the write so the bounds are testable without a database: the
 * first row cannot go up and the last cannot go down, and a name that is not
 * in the array must not silently reorder something else.
 */
export function movedListIndex(names: readonly string[], name: string, delta: -1 | 1): number {
  const i = names.indexOf(name);
  if (i === -1) return -1;
  const j = i + delta;
  return j < 0 || j >= names.length ? -1 : j;
}


/**
 * The order imported lists should arrive in.
 *
 * TV Time's export HAS an `ordering` column, so it is honoured first — but it is
 * `0` or blank on every row of every export checked (16 lists in one, 4 in
 * another), which is exactly why an imported library arrives jumbled. So the
 * real signal is `created_at`, oldest first, which is the order a tester with a
 * dozen imported lists asked for in as many words: "the lists aren't in the
 * order they were created ... it would be useful to rearrange them."
 *
 * `ordering` is still read rather than ignored: if TV Time populated it for some
 * accounts, or a third-party export does, those users get their real order with
 * no further work.
 */
export type ImportedListOrder = { ordering?: string | null; createdAt?: string | null };

export function orderImportedLists<T extends ImportedListOrder>(lists: readonly T[]): T[] {
  const num = (v: string | null | undefined) => {
    const n = Number((v ?? '').trim());
    return Number.isFinite(n) ? n : 0;
  };
  const useOrdering = lists.some((l) => num(l.ordering) !== 0);
  return lists
    .map((l, i) => ({ l, i }))
    .sort((a, b) => {
      if (useOrdering) return num(a.l.ordering) - num(b.l.ordering) || a.i - b.i;
      // Oldest first: a list made in 2023 sits above one made last month, which
      // is what "the order they were created" means. A row with no date sorts
      // last rather than to the top on an empty string.
      const at = (a.l.createdAt ?? '').trim();
      const bt = (b.l.createdAt ?? '').trim();
      if (at === '' && bt === '') return a.i - b.i;
      if (at === '') return 1;
      if (bt === '') return -1;
      return at.localeCompare(bt) || a.i - b.i;
    })
    .map(({ l }) => l);
}


/**
 * The identity of an archived comment: what it is ABOUT, WHEN, and how it opens.
 *
 * Content rather than a rowid on purpose — a re-import rebuilds the table and
 * every rowid with it, so a tombstone keyed on one would stop matching and a
 * comment the user deleted would come back. Both the delete list and the count
 * must derive it identically, which is why it lives here rather than in a screen.
 */
export function archivedCommentKey(c: { entity: string; date: string; text: string }): string {
  return `${c.entity}|${c.date}|${c.text.slice(0, 40)}`;
}

/**
 * What somebody has looked at from the search screen.
 *
 * BOTH HALVES, not just typed words. A search is a means, not an end — a person
 * who typed "sev" and opened Severance wants Severance back, not the letters.
 * So an opened show, film or profile is remembered as itself, and a query is
 * remembered only when nothing was opened from it.
 */
export type SearchHistoryEntry = {
  /** `query` re-runs the search; the rest open the thing directly. */
  kind: 'query' | 'show' | 'movie' | 'profile';
  /** What the row says. */
  label: string;
  /** What re-opens it: a query string, a tvdbId, a movie name, a handle. */
  value: string;
  /** Drawn on the row when there is one. */
  poster?: string | null;
  /*
   * WHICH FILM, not just what it is called.
   *
   * A film is routed by NAME (`/movie/[name]`), and a name is not an identity:
   * `movieIdentityMatches` falls back to comparing it against a row's
   * `originalName` too, so "Ghost in the Shell" legitimately matches a row
   * titled "THE GHOST IN THE SHELL" that carries the other as its original
   * title -- and then whichever row is found first wins. Tapping the first of
   * two remembered films opened the other one.
   *
   * The tap that CREATED the entry had the real identity in its hand and threw
   * it away, so the recent row was strictly worse at opening a film than the
   * search result it was made from. These carry it back. All optional: entries
   * written before this existed simply have none, and behave as they did.
   */
  tmdbId?: number | null;
  tvdbId?: number | null;
  year?: string | null;
  at: string;
};

/** Enough to be useful, few enough that the screen stays a search screen. */
export const SEARCH_HISTORY_MAX = 12;

/**
 * Put an entry at the front, most recent first, with no duplicates.
 *
 * Matched on kind AND value: the film "Dune" and the query "dune" are two
 * different things to want back, and collapsing them would lose whichever was
 * touched second.
 */
export function addSearchHistory(
  history: readonly SearchHistoryEntry[],
  entry: SearchHistoryEntry,
): SearchHistoryEntry[] {
  const label = entry.label.trim();
  if (label === '' || entry.value.trim() === '') return [...history];
  const without = history.filter((h) => !(h.kind === entry.kind && h.value === entry.value));
  return [{ ...entry, label }, ...without].slice(0, SEARCH_HISTORY_MAX);
}

/** A remembered show saved under its NAME (a TMDB-fallback result, before 2.4.0)
 *  has no TheTVDB id to open; it must be resolved from its tmdbId first. */
export function recentShowNeedsResolve(h: Pick<SearchHistoryEntry, 'kind' | 'value' | 'tmdbId'>): boolean {
  return h.kind === 'show' && !/^\d+$/.test(h.value) && h.tmdbId != null;
}

/** Drop one entry — a person can un-remember a single search without clearing
 *  everything, which is the difference between a list and a confession. */
export function removeSearchHistory(
  history: readonly SearchHistoryEntry[],
  kind: SearchHistoryEntry['kind'],
  value: string,
): SearchHistoryEntry[] {
  return history.filter((h) => !(h.kind === kind && h.value === value));
}

/* ── Deep Stats (Plus) ─────────────────────────────────────────────────────
 * The arithmetic behind the Deep Stats dashboard. Pure so it can be tested
 * without a database: the screen hands these functions plain rows.
 */

export type BingeReport = {
  /** most episodes watched on any one calendar day */
  biggestDay: number;
  /** which day that was, '' when there is nothing to report */
  biggestDayDate: string;
  /** longest run of calendar days with at least one episode on each */
  longestStreak: number;
  /** days with at least one episode */
  activeDays: number;
  /** episodes ÷ active days, one decimal */
  perActiveDay: number;
};

/**
 * Binge shape from watch DATES ('YYYY-MM-DD', one entry per episode, repeats
 * included). Dates rather than timestamps on purpose: most imported watches
 * carry no clock time at all, and a "biggest day" is a calendar question.
 */
export function bingeReport(days: readonly string[]): BingeReport {
  const perDay = new Map<string, number>();
  for (const d of days) {
    const key = d.slice(0, 10);
    if (key.length < 10) continue;
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  if (perDay.size === 0) {
    return { biggestDay: 0, biggestDayDate: '', longestStreak: 0, activeDays: 0, perActiveDay: 0 };
  }
  let biggestDay = 0;
  let biggestDayDate = '';
  let total = 0;
  for (const [day, n] of perDay) {
    total += n;
    // ties go to the earlier date, so the number stops moving between renders
    if (n > biggestDay || (n === biggestDay && day < biggestDayDate)) {
      biggestDay = n;
      biggestDayDate = day;
    }
  }
  const sorted = [...perDay.keys()].sort();
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const gap = Date.parse(`${sorted[i]}T00:00:00Z`) - Date.parse(`${sorted[i - 1]}T00:00:00Z`);
    run = gap === 864e5 ? run + 1 : 1;
    if (run > longestStreak) longestStreak = run;
  }
  return {
    biggestDay,
    biggestDayDate,
    longestStreak,
    activeDays: perDay.size,
    perActiveDay: Math.round((total / perDay.size) * 10) / 10,
  };
}

/** The key under `plus.stats.personality.*` that describes a rating habit. */
export type PersonalityLabel = 'unrated' | 'allOrNothing' | 'generous' | 'tough' | 'consistent' | 'balanced';

export type RatingPersonality = {
  /** how many ratings went into this */
  total: number;
  /** mean stars, 1–5, one decimal */
  mean: number;
  /** population standard deviation, one decimal */
  spread: number;
  label: PersonalityLabel;
};

/** Below this a mean is noise, not a personality. */
export const PERSONALITY_MIN_RATINGS = 5;

/**
 * Turn a 1–5 star histogram into a one-word habit.
 *
 * Spread is asked FIRST because it beats the mean as a description: somebody
 * who only ever gives 1s and 5s averages 3, which "balanced" would describe
 * exactly backwards.
 */
export function ratingPersonality(counts: readonly number[]): RatingPersonality {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return { total: 0, mean: 0, spread: 0, label: 'unrated' };
  const sum = counts.reduce((a, n, i) => a + n * (i + 1), 0);
  const mean = sum / total;
  const variance = counts.reduce((a, n, i) => a + n * (i + 1 - mean) ** 2, 0) / total;
  const spread = Math.sqrt(variance);
  const round = (n: number) => Math.round(n * 10) / 10;
  const label: PersonalityLabel =
    total < PERSONALITY_MIN_RATINGS
      ? 'unrated'
      : spread >= 1.3
        ? 'allOrNothing'
        : mean >= 4.2
          ? 'generous'
          : mean <= 2.5
            ? 'tough'
            : spread <= 0.6
              ? 'consistent'
              : 'balanced';
  return { total, mean: round(mean), spread: round(spread), label };
}

export type WatchTimeShape = {
  /** episodes per hour of day, index 0 = 00:00 */
  hours: number[];
  /** episodes per weekday, index 0 = Monday */
  weekdays: number[];
  /** share of watches stamped exactly midnight, 0–1 */
  midnightShare: number;
  /** false when the clock would be a lie — see below */
  clockIsReal: boolean;
};

/**
 * A GDPR import carries DATES, not times, and every one of them lands at
 * 00:00:00. Drawing that produces a magnificent spike at midnight which is
 * pure artefact — so when most stamps are exactly midnight the screen says so
 * instead of charting it. The weekday chart survives either way: the date is
 * real even when the clock isn't.
 */
export const MIDNIGHT_SHARE_LIMIT = 0.7;

export function watchTimeShape(timestamps: readonly string[]): WatchTimeShape {
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  let midnight = 0;
  let counted = 0;
  for (const raw of timestamps) {
    const date = raw.slice(0, 10);
    const at = Date.parse(`${date}T00:00:00Z`);
    if (Number.isNaN(at)) continue;
    counted++;
    // Sunday is 0 in JS and last in every calendar this app draws
    weekdays[(new Date(at).getUTCDay() + 6) % 7]++;
    const hour = Number(raw.slice(11, 13));
    const minute = Number(raw.slice(14, 16));
    const h = Number.isFinite(hour) && raw.length >= 13 ? hour : 0;
    hours[h % 24]++;
    if (h === 0 && (!Number.isFinite(minute) || minute === 0)) midnight++;
  }
  const midnightShare = counted === 0 ? 1 : midnight / counted;
  return { hours, weekdays, midnightShare, clockIsReal: counted > 0 && midnightShare <= MIDNIGHT_SHARE_LIMIT };
}

/** Under this many overlapping titles a contrarian score means nothing. */
export const CONTRARIAN_MIN_TITLES = 5;

/** A delta this big (on the 0–10 scale both sides are put on) is as far apart
 *  as two opinions realistically get, so it anchors the top of the scale. */
export const CONTRARIAN_FULL_DELTA = 4;

/**
 * 0 = you agree with everyone, 100 = you never do. Mean ABSOLUTE delta, so
 * rating everything above the crowd and rating everything below it are equally
 * contrarian — averaging the signed deltas would cancel them into "typical".
 */
export function contrarianScore(deltas: readonly number[]): number | null {
  if (deltas.length < CONTRARIAN_MIN_TITLES) return null;
  const mean = deltas.reduce((a, d) => a + Math.abs(d), 0) / deltas.length;
  return Math.round(Math.min(mean / CONTRARIAN_FULL_DELTA, 1) * 100);
}

/**
 * The annual saving as a whole percent, or null when it cannot be stated
 * honestly — no price, a free product, or a "saving" that is zero or negative.
 *
 * Computed from the two real store prices rather than written down: a
 * hardcoded "SAVE 37%" becomes false the first time a price moves in one
 * storefront, and a paywall whose numbers disagree with its products is a
 * rejection. Both prices come from the same storefront, so the ratio needs no
 * currency.
 */
export function annualSavingPercent(monthly: number | undefined, annual: number | undefined): number | null {
  if (!monthly || !annual || monthly <= 0 || annual <= 0) return null;
  const pct = Math.round((1 - annual / (monthly * 12)) * 100);
  return pct > 0 && pct < 100 ? pct : null;
}

/**
 * A CREATOR CODE (Android) — is it live today?
 *
 * The codes live in the RevenueCat dashboard, as the current offering's
 * metadata `{"creator_codes": {"ENBETA": "2027-01-07"}}`: code → last day it
 * can be used. So a code is added, moved or ended from the website, with no
 * release. Case and spaces never matter — people type what they heard.
 * Returns the canonical code, or null.
 */
export function liveCreatorCode(metadata: unknown, typed: string, today: string): string | null {
  const code = typed.trim().toUpperCase();
  if (!code || typeof metadata !== 'object' || metadata === null) return null;
  const codes = (metadata as { creator_codes?: unknown }).creator_codes;
  if (typeof codes !== 'object' || codes === null) return null;
  const until = (codes as Record<string, unknown>)[code];
  return typeof until === 'string' && today <= until ? code : null;
}

/* ── Theme from artwork ─────────────────────────────────────────────────────
 * The profile theme's colour comes FROM the chosen show's artwork, not from a
 * swatch — "my profile is themed on The Matrix" is identity; "my profile is
 * green" is a preference nobody mentions. Pure over decoded pixels so the
 * algorithm is testable without an image library.
 */

/** Blend two #RRGGBB colours; `t` is the share of `b`. Used for the wash. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i]! - v) * Math.min(Math.max(t, 0), 1)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

/**
 * The dominant VIVID colour of an image, as #RRGGBB, or null when there is
 * none worth naming (a black-and-white poster is honest about it).
 *
 * Not the average — averaging a Matrix backdrop gives murky grey. Pixels are
 * binned by hue, weighted by saturation × brightness so neon beats mud, greys
 * and near-blacks are ignored entirely, and the winning bin's members are
 * averaged. The result is then pulled toward a UI-usable range: an accent
 * must survive as text on a dark ground, so brightness is floored — the SHADE
 * on screen may differ from the frame, the HUE never does.
 */
/**
 * THE SECOND COLOUR IN THE PICTURE, and why a theme needs one.
 *
 * `dominantAccent` returns the single loudest hue, which is enough to say
 * "this profile is gold" and not enough to look designed: one colour used for
 * every accent on a page reads as a filter, and a filter is what somebody looks
 * at once. Real artwork has a pairing -- the gold and the deep teal behind it,
 * the red and the bruised blue -- and using two in different roles is the
 * difference between a tint and an identity.
 *
 * FURTHEST HUE THAT STILL CARRIES WEIGHT, rather than the second-heaviest bin:
 * the runner-up is usually the neighbouring bin, a shade of the same colour,
 * which buys nothing. At least 60 degrees away, and worth at least a fifth of
 * the winner so a stray highlight cannot become half the theme.
 *
 * Returns null when the image genuinely has one colour in it -- a poster that
 * is all amber should theme as all amber, not have a colour invented for it.
 */
export function secondaryAccent(rgba: Uint8Array, sampleStride = 4): string | null {
  const BINS = 24;
  const weight = new Array<number>(BINS).fill(0);
  const sumR = new Array<number>(BINS).fill(0);
  const sumG = new Array<number>(BINS).fill(0);
  const sumB = new Array<number>(BINS).fill(0);
  const sumW = new Array<number>(BINS).fill(0);

  for (let i = 0; i + 3 < rgba.length; i += 4 * sampleStride) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const v = max / 255;
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat < 0.25 || v < 0.15 || (v > 0.95 && sat < 0.35)) continue;
    const d = max - min;
    if (d === 0) continue;
    let h: number;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const bin = Math.floor(h / (360 / BINS)) % BINS;
    const w = sat * v;
    weight[bin]! += w;
    sumR[bin]! += r * w;
    sumG[bin]! += g * w;
    sumB[bin]! += b * w;
    sumW[bin]! += w;
  }

  let best = -1;
  for (let i = 0; i < BINS; i++) if (weight[i]! > (best < 0 ? 0 : weight[best]!)) best = i;
  if (best < 0) return null;

  const binDegrees = 360 / BINS;
  const apart = (a: number, b: number) => {
    const raw = Math.abs(a - b) * binDegrees;
    return Math.min(raw, 360 - raw);
  };

  let second = -1;
  for (let i = 0; i < BINS; i++) {
    if (apart(i, best) < 60) continue;
    if (weight[i]! < weight[best]! * 0.2) continue;
    if (second < 0 || weight[i]! > weight[second]!) second = i;
  }
  if (second < 0 || sumW[second]! === 0) return null;

  let r = sumR[second]! / sumW[second]!, g = sumG[second]! / sumW[second]!, b = sumB[second]! / sumW[second]!;
  const v = Math.max(r, g, b) / 255;
  const MIN_V = 0.72;
  if (v < MIN_V && v > 0) {
    const k = MIN_V / v;
    r = Math.min(255, r * k); g = Math.min(255, g * k); b = Math.min(255, b * k);
  }
  const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function dominantAccent(rgba: Uint8Array, sampleStride = 4): string | null {
  /*
   * TWO PASSES. The strict one reads strong colour only, which is right for
   * most artwork. But muted artwork — the Attack on Titan backdrop, browns and
   * olives under 25% saturation (3 Oct) — has none, and returned no theme for a
   * picture that is plainly brown. So when the strict pass finds nothing, a
   * gentle one reads the muted colours and the result is strengthened to an
   * accent's saturation. Only a genuinely grey picture still gives nothing.
   */
  const strict = accentPass(rgba, sampleStride, 0.25);
  if (strict) return finishAccent(strict, 0);
  const muted = accentPass(rgba, sampleStride, 0.08);
  return muted ? finishAccent(muted, 0.42) : null;
}

/** The weighted average colour of the strongest hue bin, or null. */
function accentPass(rgba: Uint8Array, sampleStride: number, minS: number): [number, number, number] | null {
  const BINS = 24;
  const weight = new Array<number>(BINS).fill(0);
  const sumR = new Array<number>(BINS).fill(0);
  const sumG = new Array<number>(BINS).fill(0);
  const sumB = new Array<number>(BINS).fill(0);
  const sumW = new Array<number>(BINS).fill(0);

  for (let i = 0; i + 3 < rgba.length; i += 4 * sampleStride) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const v = max / 255;
    const s = max === 0 ? 0 : (max - min) / max;
    // Grey, near-black and blown-out white say nothing about the palette.
    if (s < minS || v < 0.15 || (v > 0.95 && s < 0.35)) continue;
    let h: number;
    const d = max - min;
    if (d === 0) continue;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const bin = Math.floor(h / (360 / BINS)) % BINS;
    const w = s * v;
    weight[bin]! += w;
    sumR[bin]! += r * w;
    sumG[bin]! += g * w;
    sumB[bin]! += b * w;
    sumW[bin]! += w;
  }

  let best = -1;
  for (let i = 0; i < BINS; i++) if (weight[i]! > (best < 0 ? 0 : weight[best]!)) best = i;
  if (best < 0 || sumW[best]! === 0) return null;
  return [sumR[best]! / sumW[best]!, sumG[best]! / sumW[best]!, sumB[best]! / sumW[best]!];
}

/** Bright enough to read on black; for a muted find, saturated up to `minSat`. */
function finishAccent([r0, g0, b0]: [number, number, number], minSat: number): string {
  let r = r0, g = g0, b = b0;
  if (minSat > 0) {
    // Pull each channel away from the brightest to raise saturation without
    // moving the hue: s = (max - min) / max.
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat > 0 && sat < minSat) {
      const k = minSat / sat;
      r = max - (max - r) * k;
      g = max - (max - g) * k;
      b = max - (max - b) * k;
    }
  }
  // Floor the brightness so the accent reads on black. Scaling RGB uniformly
  // moves value without touching hue.
  const v = Math.max(r, g, b) / 255;
  const MIN_V = 0.72;
  if (v < MIN_V && v > 0) {
    const k = MIN_V / v;
    r = Math.min(255, r * k); g = Math.min(255, g * k); b = Math.min(255, b * k);
  }
  const hex = (n: number) => Math.round(Math.max(0, n)).toString(16).padStart(2, '0').toUpperCase();
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/* ── The activity heatmap ───────────────────────────────────────────────────
 * A year of watching as a GitHub-style grid: one column per week, one cell per
 * day. Laid out here, pure, so the calendar arithmetic — which is where this
 * kind of grid always goes wrong — is testable without a database or a screen.
 */

export type HeatCell = { date: string; count: number };
/**
 * Columns of seven days, oldest first, each column a Sunday-first week.
 * `null` is a day outside the months being shown — drawn as a gap, so the
 * grid begins on a 1st and ends on a 31st however the weeks fall.
 */
export type HeatGrid = (HeatCell | null)[][];

const DAY_MS = 86_400_000;

/** The month `delta` months from `month` ('YYYY-MM'). */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  const total = y * 12 + (m - 1) + delta;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * The half-year a month belongs to, as the month that half ENDS in: June or
 * December.
 *
 * The window is a fixed half of the calendar rather than "the last six months",
 * so it reads as January–June and July–December — halves everybody already
 * thinks in — instead of March–August, which is six months of nothing in
 * particular and shifts under the reader every month. Once aligned it stays
 * aligned: six months back from June is December.
 */
export function halfEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return `${String(y).padStart(4, '0')}-${m <= 6 ? '06' : '12'}`;
}

/** Days in a month ('YYYY-MM'). Day 0 of the next month, so leap years are free. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return 0;
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * `months` whole calendar months ending with `endMonth`, as columns of seven.
 *
 * WHOLE MONTHS, not a window that floats. Counting back a fixed number of weeks
 * from today put the grid's edges in the middle of months — "the 14th of March
 * to the 13th of August" — so the first and last columns were half a month each
 * and the month labels sat over partial columns. Now it runs from the 1st to
 * the 31st and the days before and after are gaps.
 *
 * Six months of whole weeks is at most 27 columns, which still fits a phone.
 */
export function monthsGrid(endMonth: string, months: number, counts: ReadonlyMap<string, number>): HeatGrid {
  const startMonth = shiftMonth(endMonth, -(months - 1));
  const first = Date.parse(`${startMonth}-01T00:00:00Z`);
  const lastDay = daysInMonth(endMonth);
  const last = Date.parse(`${endMonth}-${String(lastDay).padStart(2, '0')}T00:00:00Z`);
  if (Number.isNaN(first) || Number.isNaN(last) || lastDay === 0) return [];

  // Out to whole weeks on both ends so every column has seven rows.
  const gridStart = first - new Date(first).getUTCDay() * DAY_MS;
  const gridEnd = last + (6 - new Date(last).getUTCDay()) * DAY_MS;
  const columns = Math.round((gridEnd - gridStart) / (7 * DAY_MS)) + 1;

  const grid: HeatGrid = [];
  for (let w = 0; w < columns; w++) {
    const week: (HeatCell | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const ms = gridStart + (w * 7 + d) * DAY_MS;
      if (ms < first || ms > last) {
        week.push(null);
        continue;
      }
      const day = new Date(ms).toISOString().slice(0, 10);
      week.push({ date: day, count: counts.get(day) ?? 0 });
    }
    grid.push(week);
  }
  return grid;
}

/**
 * Which columns to write a month name above: the first column containing a day
 * of each month.
 *
 * Read off the grid rather than computed from the range, so the labels cannot
 * drift from the squares they sit over — the failure nobody notices until a
 * heavy December is labelled November.
 */
export function monthColumns(grid: HeatGrid): { index: number; month: string }[] {
  const out: { index: number; month: string }[] = [];
  let last = '';
  grid.forEach((week, index) => {
    const cell = week.find((c): c is HeatCell => c !== null);
    if (!cell) return;
    const month = cell.date.slice(0, 7);
    if (month !== last) {
      out.push({ index, month });
      last = month;
    }
  });
  return out;
}

/**
 * 0–4 for a day's count, the shade the cell is drawn in.
 *
 * Scaled against a BUSY day rather than the busiest: one 30-episode binge would
 * otherwise flatten an entire year of ordinary evenings into the palest shade.
 * Anything at or above `busy` is full strength.
 */
export function heatLevel(count: number, busy: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  const step = Math.max(1, busy) / 4;
  return Math.min(4, Math.ceil(count / step)) as 1 | 2 | 3 | 4;
}

/**
 * The five colours a heat cell can be, level 0 to 4.
 *
 * ONE RAMP, ONE PLACE. The profile drew it inline, and the two widgets were
 * about to each grow a copy — in TypeScript and in Swift — which is how a grid
 * ends up looking like two different features on one phone.
 *
 * 0.2 STEPS, NOT 0.25. At a quarter per level the mix hit full accent on level
 * 3 and clamped, so levels 3 and 4 came out the same colour: `heatLevel`
 * measured five bands and the grid could only show four. A fifth of the accent
 * per level lands level 4 exactly on full strength with every band below it
 * distinct, which is what the busiest day is supposed to look like.
 */
export function heatShades(accent: string, emptyCell: `#${string}`): `#${string}`[] {
  return [emptyCell, ...[1, 2, 3, 4].map((l) => mixHex('#000000', accent, 0.2 + 0.2 * l))] as `#${string}`[];
}

/**
 * The heatmap, flattened into something a home-screen widget can hold.
 *
 * WHY A STRING OF DIGITS. The widget surfaces cannot share this file: iOS
 * draws in Swift, in a separate process that only ever reads a JSON file, and
 * Android renders JSX in a headless task. Anything either of them has to
 * DECIDE is the grid arithmetic and the colour ramp reimplemented twice, in
 * two languages, drifting away from the profile a month later. So both
 * decisions are made here, once, where the tests are: every cell arrives
 * pre-shaded as '0'–'4' ('.' for a day outside the months shown), and the five
 * colours arrive with it. Both widgets are then a nested loop over a string.
 *
 * `busy` is measured against the WHOLE library, not the window, exactly as the
 * profile does it — otherwise a quiet stretch would paint one episode as a
 * heavy day and the widget would disagree with the screen it came from.
 *
 * Column-major, seven rows per column, which is the order the grid is drawn in.
 */
export type HeatWidgetData = {
  /** One character per cell: '0'–'4' shade, or '.' for outside the months. */
  cells: string;
  /** Where each month starts, for the labels along the top. */
  months: { index: number; month: string }[];
  /** How many things were watched in the window — the header's number. */
  total: number;
  /** Where today sits in `cells`, so a widget can ring it. -1 when outside. */
  todayIndex: number;
  /**
   * Cell colour by shade level, 0-4. Handed over so nobody re-derives it.
   * Typed as a hex literal because Android's widget styles demand one.
   */
  shades: `#${string}`[];
};

export function heatWidgetData(
  counts: ReadonlyMap<string, number>,
  endMonth: string,
  months: number,
  accent: string,
  emptyCell: `#${string}`,
  today = '',
): HeatWidgetData {
  const grid = monthsGrid(endMonth, months, counts);
  const busy = busyDayCount(counts);
  let cells = '';
  let total = 0;
  let todayIndex = -1;
  for (const week of grid) {
    for (const cell of week) {
      if (!cell) {
        cells += '.';
        continue;
      }
      if (cell.date === today) todayIndex = cells.length;
      cells += String(heatLevel(cell.count, busy));
      total += cell.count;
    }
  }
  return {
    cells,
    months: monthColumns(grid),
    total,
    todayIndex,
    shades: heatShades(accent, emptyCell),
  };
}

/**
 * The count a full-strength cell represents: the 90th percentile of active
 * days, floored at 2. Percentile rather than max for the reason above, and
 * floored so a light week does not paint a single episode as a heavy day.
 */
export function busyDayCount(counts: ReadonlyMap<string, number>): number {
  const active = [...counts.values()].filter((n) => n > 0).sort((a, b) => a - b);
  if (active.length === 0) return 2;
  return Math.max(2, active[Math.floor(active.length * 0.9)] ?? 2);
}

/* ── Wrapped: one period of watching, recapped ──────────────────────────────
 * A period is a MONTH ('2026-07') or a YEAR ('2026'). Months are the point:
 * a yearly-only recap gives one moment a year, in December, and a reason to
 * cancel in January. Everything below is date arithmetic and honesty checks —
 * the counting itself is `computeWrapped` in stats-calc.ts.
 */

/** Inclusive 'YYYY-MM-DD' bounds of a period, plus what kind it is. */
export type WrappedPeriod = { key: string; kind: 'month' | 'year'; start: string; end: string };

/**
 * '2026-07' → July's bounds, '2026' → the year's. Null for anything else, so a
 * hand-typed deep link cannot produce a recap of a range nobody meant.
 */
export function periodBounds(key: string): WrappedPeriod | null {
  if (/^\d{4}-\d{2}$/.test(key)) {
    const days = daysInMonth(key);
    if (days === 0 || Number(key.slice(5)) > 12) return null;
    return { key, kind: 'month', start: `${key}-01`, end: `${key}-${String(days).padStart(2, '0')}` };
  }
  if (/^\d{4}$/.test(key)) return { key, kind: 'year', start: `${key}-01-01`, end: `${key}-12-31` };
  return null;
}

/**
 * The year whose Wrapped is out on this day, or null: through DECEMBER of Y
 * and JANUARY of Y+1, it is Y.
 *
 * DECEMBER, NOT JANUARY (2.0.3). Everybody shares a year-end recap in the
 * first days of December, because that is when Spotify's lands; a year that
 * only becomes a recap on 1 January arrives after the moment it was for. A
 * December recap is eleven months and a few days, which is the year as far as
 * anybody posting it is concerned. January still counts because somebody who
 * did not open the app in December has not seen it yet.
 *
 * `today` is passed in rather than read, so the tests can stand on any day.
 */
export function wrappedYearOut(today: string): string | null {
  const y = Number(today.slice(0, 4));
  const m = today.slice(5, 7);
  if (!Number.isInteger(y) || y < 1000) return null;
  if (m === '12') return String(y);
  if (m === '01') return String(y - 1);
  return null;
}

/**
 * What the period picker offers: the last few COMPLETED months, newest first,
 * then the years that have a watch in them. The current month is never listed
 * — half a month is not a recap of it, and it would be the first thing tapped.
 * Nor is the current year, EXCEPT in December (`wrappedYearOut`).
 */
export function periodOptions(today: string, years: readonly number[], months = 6): string[] {
  const thisYear = Number(today.slice(0, 4));
  // December: the year so far leads, before the months — it is the recap the month is about
  const december = wrappedYearOut(today) === String(thisYear) && years.includes(thisYear);
  const out: string[] = december ? [String(thisYear)] : [];
  for (let i = 1; i <= months; i++) out.push(shiftMonth(today.slice(0, 7), -i));
  for (const y of years) if (y < thisYear) out.push(String(y));
  return out;
}

/** The counted shape of a period — whatever produced it. */
export type WrappedShape = {
  episodes: number;
  films: number;
  minutes: number;
  topShows: readonly { name: string; minutes: number; episodes: number }[];
  topGenres: readonly { name: string; minutes: number }[];
  biggestDay: { date: string; count: number };
  longestStreak: number;
  activeDays: number;
  posters: readonly string[];
  /** Shows met for the first time in this period. */
  newShows: number;
  /** Shows that were already under way when it started. */
  continuedShows: number;
  /** Mean stars given, 1–5, or null if nothing was rated. */
  averageRating: number | null;
  /** How many things that mean is made of. */
  ratedCount: number;
};

/**
 * Below this a period has no recap in it.
 *
 * ONE. This was three, on the reasoning that "one or two things watched is a
 * fact worth one sentence, not a tap-through" — and the fear behind it was six
 * slides of zeroes, an empty collage and "your longest streak: 0 days".
 *
 * That fear is `wrappedSlides`'s job, and it does it: every card a period
 * cannot fill is DROPPED rather than shown at zero. So two things watched
 * already produces a real recap — the hook, the total, the top show, its
 * genre, the hero — and refusing to build one was withholding a recap that
 * would have been fine. A quiet month is still somebody's month.
 *
 * Zero is the only number with nothing to say: `scale` drops with it, leaving
 * a hook and a hero carrying no figure at all. That case keeps the quiet
 * screen, which has its own copy for it.
 */
export const WRAPPED_MIN_ITEMS = 1;

/** Nothing to tap through — say so and offer another period. */
export function wrappedTooQuiet(d: Pick<WrappedShape, 'episodes' | 'films'>): boolean {
  return d.episodes + d.films < WRAPPED_MIN_ITEMS;
}

/**
 * Below this an average is a mood, not a habit.
 *
 * FIVE. With four ratings behind it a single 5★ moves the mean by a quarter of
 * a star, so "your average verdict: 4.3" would be a sentence about one evening
 * dressed up as a disposition — and this is the most opinionated number in the
 * deck, the one somebody would actually post. Under five the average is still
 * shown, as the sub-line on the counts card it has always been; it just does
 * not get a card of its own. A user who rates nothing has no average at all
 * and never sees either.
 */
export const WRAPPED_MIN_RATINGS = 5;

export type WrappedSlideId =
  | 'hook'
  | 'scale'
  | 'obsession'
  | 'taste'
  | 'personality'
  | 'biggestDay'
  | 'activity'
  | 'hero';

/**
 * Which of the eight cards this period can actually fill.
 *
 * A card with no data is DROPPED, never shown as a zero. "Your biggest day: 1
 * episode" is true and worthless. The hook and the hero survive any period
 * that got past `wrappedTooQuiet`, because they carry the period's name and
 * the handle and are the two anybody would share.
 */
export function wrappedSlides(d: WrappedShape): WrappedSlideId[] {
  const out: WrappedSlideId[] = ['hook'];
  if (d.minutes > 0 || d.episodes + d.films > 0) out.push('scale');
  if (d.topShows.length > 0) out.push('obsession');
  if (d.topGenres.length > 0) out.push('taste');
  // A type needs a habit to read from: at least two shows, or a streak, or
  // one real evening — one show over three evenings is not a personality.
  if (d.newShows + d.continuedShows >= 2 || d.longestStreak >= 3 || d.biggestDay.count >= 3) out.push('personality');
  if (d.biggestDay.count >= 2) out.push('biggestDay');
  if (d.longestStreak >= 2 || d.activeDays >= 2) out.push('activity');
  out.push('hero');
  return out;
}

export type WrappedMonthSlideId = 'summary' | 'marquee' | 'sheet' | 'top' | 'ticket' | 'obsession' | 'genres' | 'guide' | 'clock' | 'weekday' | 'verdict' | 'rewatch' | 'bookends' | 'type' | 'closing';

/**
 * THE MONTH DECK (1.6.5). Each card shows only when the month has the thing it
 * is about — no zeros, no empty grids. The marquee, the contact sheet of every
 * title and the closing card survive any month that has one watch.
 */
export function wrappedMonthSlides(
  d: Pick<WrappedShape, 'episodes' | 'films' | 'topShows' | 'biggestDay' | 'topGenres' | 'ratedCount'> & {
    rewatches: number;
    ranked?: readonly unknown[];
    activeDays?: number;
    firstWatch?: { title: string } | null;
    lastWatch?: { title: string } | null;
  },
): WrappedMonthSlideId[] {
  // The one-card recap leads: it is what gets posted (3 Oct).
  const out: WrappedMonthSlideId[] = ['summary', 'marquee', 'sheet'];
  if ((d.ranked?.length ?? 0) >= 3) out.push('top');
  if (d.films > 0) out.push('ticket');
  if (d.topShows.length > 0) out.push('obsession');
  if (d.topGenres.length >= 2) out.push('genres');
  if (d.biggestDay.count >= 2) out.push('guide');
  if (d.episodes + d.films >= 4) out.push('clock');
  if (d.episodes + d.films >= 5 && (d.activeDays ?? 0) >= 3) out.push('weekday');
  if (d.ratedCount >= 3) out.push('verdict');
  if (d.rewatches > 0) out.push('rewatch');
  if (d.firstWatch && d.lastWatch && d.firstWatch.title !== d.lastWatch.title) out.push('bookends');
  if (d.episodes + d.films >= 2) out.push('type');
  out.push('closing');
  return out;
}

/** The film of the month: the best-rated, and of equals the latest watched. */
export function filmOfTheMonth<T extends { stars: number | null; at: string }>(films: readonly T[]): T | null {
  let best: T | null = null;
  for (const f of films) {
    if (!best || (f.stars ?? 0) > (best.stars ?? 0) || ((f.stars ?? 0) === (best.stars ?? 0) && f.at >= best.at)) best = f;
  }
  return best;
}

/**
 * THE DAY A FILM WAS WATCHED IN A PERIOD, counted the way Letterboxd does: a
 * rewatch is a viewing. The first watch if it falls in the period, else the
 * latest rewatch if that does — so a 2021 film rewatched in November 2026 is
 * one of 2026's films, on its November date. Null: not watched in it.
 *
 * ponytail: ONE viewing per film per period — only the latest rewatch carries
 * a date, so a film first watched and rewatched in the same year, or rewatched
 * three times in it, counts once. A dated rewatch log would count each.
 */
export function filmViewingAt(
  f: { watchedAt: string | null; rewatchCount: number | null; lastRewatchAt?: string | null },
  range: { start: string; end: string },
): string | null {
  const within = (at: string | null | undefined) => !!at && at.slice(0, 10) >= range.start && at.slice(0, 10) <= range.end;
  if (within(f.watchedAt)) return f.watchedAt;
  return (f.rewatchCount ?? 0) > 0 && within(f.lastRewatchAt) ? f.lastRewatchAt! : null;
}

/**
 * WHAT YOU WENT BACK TO in a period, most first: a show by its rewatched
 * episodes, a film by its rewatches INSIDE the period — Christmas Carol
 * rewatched once this year is ×1, whatever it was before (3 Dec 2026).
 * `rewatchDates` is the dated log (`movie_rewatches`). A film with none — an
 * imported rewatch, or the table not read — falls back to one rewatch dated by
 * `lastRewatchAt`, or by `watchedAt` for a row older than that column.
 */
export function rewatchedTitles(
  episodes: readonly { showId: number; rewatch: number }[],
  films: readonly { title: string; poster: string | null; watchedAt: string | null; rewatchCount: number | null; lastRewatchAt?: string | null; rewatchDates?: readonly string[] }[],
  range: { start: string; end: string },
  show: (id: number) => { title: string; poster: string | null },
): { title: string; poster: string | null; count: number; times: number; film: boolean }[] {
  const within = (at: string | null | undefined) => !!at && at.slice(0, 10) >= range.start && at.slice(0, 10) <= range.end;
  const perShow = new Map<number, number>();
  for (const e of episodes) if (e.rewatch === 1) perShow.set(e.showId, (perShow.get(e.showId) ?? 0) + 1);
  const filmCount = (f: (typeof films)[number]) =>
    (f.rewatchCount ?? 0) <= 0
      ? 0
      : f.rewatchDates?.length
        ? f.rewatchDates.filter(within).length
        : +(f.lastRewatchAt ? within(f.lastRewatchAt) : within(f.watchedAt));
  return [
    ...[...perShow].map(([id, count]) => ({ ...show(id), count, times: count, film: false })),
    ...films.flatMap((f) => {
      const count = filmCount(f);
      // `times`, what its seal prints: rewatches in the period, the same as a show's
      return count ? [{ title: f.title, poster: f.poster, count, times: count, film: true }] : [];
    }),
  ].sort((a, b) => b.count - a.count);
}

/**
 * The summary card's spacing, in points, shared by the layout below and the
 * card that draws it — so the maths and the drawing cannot disagree.
 */
export const WRAPPED_SUMMARY = {
  /** The card's side padding. */
  pad: 18,
  /** Between two posters on a line. */
  gap: 8,
  /** Between two lines of the same section. */
  lineGap: 12,
  /** Between the films section and the shows section. */
  rowGap: 16,
  /** The "— TOP FILMS —" label's line height, and the gap under it. */
  labelH: 12,
  labelGap: 8,
} as const;

export type WrappedSummaryRow = {
  /** Poster width, in whole points; height is 1.5× it. */
  pw: number;
  /** How many posters on each line, in order: five is [3, 2]. */
  lines: number[];
};

export type WrappedSummaryLayout = {
  films: WrappedSummaryRow | null;
  shows: WrappedSummaryRow | null;
  /** What the two sections come to, labels and gaps included. */
  height: number;
};

/**
 * THE SUMMARY CARD'S POSTER ROOM (10 Oct 2026).
 *
 * The month-on-one-card summary stacks a films section over a shows section
 * in the room between the masthead and the numbers. That room used to be a
 * fixed slice of the card (27% from the top to 128pt from the bottom) and the
 * posters were sized by WIDTH alone, so nothing ever checked that two
 * sections fitted its height. On an iPhone 18 Pro (card 320 × 568) only a
 * four-and-four month did: one film over four shows came to 288pt in a 287pt
 * room — and because the four show posters were cut to fill their line to
 * the last point, Yoga's pixel rounding wrapped the fourth onto a second
 * line. The overflow spilled both ways out of a centred box: "2026" over
 * TOP FILMS at the top, the fourth poster over the totals at the bottom
 * (seen 9 Oct, with an invented library).
 *
 * Now the card MEASURES the room (whatever the masthead and the numbers
 * leave) and asks this what fits in it. The answer keeps the sizes the card
 * has always used when they fit, and when they do not, scales both sections
 * by one factor — the posters shrink, the numbers never do, and a one-film
 * section stays larger than a four-show one as it always was. Lines are
 * decided here, never by flex-wrap, so a line holds exactly what it is
 * given: four posters that come to the room's full width stay four on a
 * line. Widths are whole points for the same reason.
 */
export function wrappedSummaryLayout(filmCount: number, showCount: number, width: number, roomH: number): WrappedSummaryLayout {
  const { pad, gap, lineGap, rowGap, labelH, labelGap } = WRAPPED_SUMMARY;
  const roomW = width - pad * 2;
  const both = filmCount > 0 && showCount > 0;
  // ONE KIND ONLY (a month of films, or of shows): up to eight of it, so a
  // five-film month shows all five instead of four and an empty half (3 Oct).
  const cap = both ? 4 : 8;
  // Posters per line: up to four; five or six go three and three (or two).
  const perLine = (count: number) => (count <= 4 ? Math.max(count, 3) : count <= 6 ? 3 : 4);
  const plan = (count: number): WrappedSummaryRow | null => {
    const n = Math.min(count, cap);
    if (n === 0) return null;
    const k = perLine(n);
    const lines: number[] = [];
    for (let left = n; left > 0; left -= k) lines.push(Math.min(k, left));
    // A single kind never goes past 27% of the card: three posters at a third
    // each would be a wall, not a chart.
    return { pw: Math.min((roomW - gap * (k - 1)) / k, both ? Infinity : width * 0.27), lines };
  };
  const rows = [plan(filmCount), plan(showCount)];
  const live = rows.filter((r): r is WrappedSummaryRow => r != null);
  // Everything that is not a poster keeps its size; the posters share one scale.
  let fixed = Math.max(0, live.length - 1) * rowGap;
  let posters = 0;
  for (const r of live) {
    fixed += labelH + labelGap + (r.lines.length - 1) * lineGap;
    posters += r.lines.length * r.pw * 1.5;
  }
  const scale = posters > 0 ? Math.max(0, Math.min(1, (roomH - fixed) / posters)) : 1;
  const fit = (r: WrappedSummaryRow | null) => (r ? { pw: Math.floor(r.pw * scale), lines: r.lines } : null);
  const [films, shows] = [fit(rows[0]), fit(rows[1])];
  const shown = [films, shows].filter((r): r is WrappedSummaryRow => r != null);
  const height = shown.reduce((sum, r) => sum + labelH + labelGap + r.lines.length * r.pw * 1.5 + (r.lines.length - 1) * lineGap, Math.max(0, shown.length - 1) * rowGap);
  return { films, shows, height };
}

/**
 * A first guess at the summary card's poster room, from the card's width,
 * for the one frame before `onLayout` has measured it (10 Oct). Without it
 * that frame drew no posters, which a slow Android could show as an empty
 * middle. The measured room replaces this the moment it exists and is the
 * one that counts.
 *
 * ERRS SMALL, ON PURPOSE. Every piece of chrome around the room is counted
 * at the most it could be — a line of text at 1.4× its size, above Roboto
 * with its font padding and SF alike — so the guess is never bigger than the
 * real room and the first frame can never overflow it: the posters can only
 * grow a few points when the measurement lands, inside the card's fade-in.
 * `fontScale` is the phone's text size (`PixelRatio.getFontScale()`); the
 * texts that follow it are scaled here too, so a large accessibility size
 * cannot make the guess too big. The year is pinned (`Display` never scales)
 * and counted at its line height.
 *
 * Kept by hand against `MonthSummary`: if its chrome grows, grow this; if it
 * shrinks, nothing breaks — the first frame is merely a little tighter.
 */
export function wrappedSummaryRoomGuess(width: number, fontScale = 1): number {
  const H = width * (16 / 9);
  const line = (size: number) => size * 1.4 * fontScale;
  // the app icon, or the @handle pill if that is the taller
  const header = Math.max(20, 8 + line(10.5));
  // its margin, the month label, the year, the WRAPPED chip (margin, border, padding, text)
  const masthead = Math.max(6, H * 0.085 - 38) + line(12) + Math.min(64, width * 0.17) * 1.02 + 6 + 3 + 6 + line(9.5);
  // the bar: border, padding, the value, its label
  const numbers = 2 + 24 + line(20) + 2 + line(7.5);
  // its margin, then the icon or the address, whichever is taller
  const foot = 22 + Math.max(14, line(11));
  // 18 of padding top and bottom; 8 above the room and 13 below it
  return Math.max(0, H - 18 - header - masthead - 8 - 13 - numbers - foot - 18);
}

export type WatchingType = 'binger' | 'loyalist' | 'explorer' | 'regular' | 'comfort' | 'filmPurist' | 'doubleFeature' | 'nightOwl';

/**
 * The watching type — one word for how a period was watched, from the numbers
 * the period already has. NOTHING IS FABRICATED: every branch reads a real
 * figure, and the order is the order of how loudly each habit speaks.
 *
 * BINGER first, because a seven-episode evening is the most distinctive thing
 * a month can contain and it overrides everything else. COMFORT next: half the
 * month inside one show is a stronger statement than "mostly returning".
 * REGULAR needs presence on most days AND a real streak — either alone is an
 * ordinary month. Then the split everybody has: more new shows than returning
 * ones is an EXPLORER, otherwise a LOYALIST. The loyalist is the default on
 * purpose — it is the gentlest thing to be told about a month.
 */
export function watchingType(
  d: Pick<WrappedShape, 'episodes' | 'newShows' | 'continuedShows' | 'longestStreak' | 'activeDays' | 'biggestDay' | 'topShows'> &
    Partial<{ films: number; lateShare: number; maxFilmsInDay: number }>,
  totalDays: number,
): WatchingType {
  const films = d.films ?? 0;
  const perActive = d.activeDays > 0 ? d.episodes / d.activeDays : 0;
  if (d.biggestDay.count >= 6 || perActive >= 4) return 'binger';
  // THE FILM TYPES. Every branch below them reads shows, so a month of films
  // fell through all of them to "loyalist" — "0 shows you stayed with".
  if (films >= 2 && (d.maxFilmsInDay ?? 0) >= 2) return 'doubleFeature';
  if (d.episodes + films >= 4 && (d.lateShare ?? 0) >= 0.5) return 'nightOwl';
  if (d.episodes === 0 && films > 0) return 'filmPurist';
  const top = d.topShows[0]?.episodes ?? 0;
  if (d.episodes >= 6 && top >= d.episodes * 0.5) return 'comfort';
  if (totalDays > 0 && d.activeDays / totalDays >= 0.6 && d.longestStreak >= 5) return 'regular';
  if (d.newShows > d.continuedShows) return 'explorer';
  return 'loyalist';
}

export type ArtSlot = 'wide' | 'tall' | 'any';
export type ArtSource = { poster?: string | null; backdrop?: string | null; genres?: readonly string[] };

/**
 * The best artwork for a card, from the ranked top titles.
 *
 * Walks the titles in rank order, takes what each has for the slot shape
 * (a wide slot wants the backdrop, a tall one the poster, `any` takes the
 * backdrop first), never repeats a URL, and stops at `max`. Every card gets
 * clean URLs and never has to know where they came from — and a card with
 * fewer images than slots lays out for the number it got, never for the
 * number it wanted. There are no empty frames.
 *
 * `avoid` is the deck's memory: the URLs other cards have already made their
 * own. They are passed over while anything else is left, and used only when
 * the alternative is an empty slot — so a month of one show still gets its
 * one backdrop everywhere, but a month of five is not the top show's
 * slideshow.
 */
export function pickArtwork(titles: readonly ArtSource[], slots: readonly ArtSlot[], avoid: readonly string[] = []): string[] {
  const out: string[] = [];
  const used = new Set<string>();
  const shy = new Set(avoid);
  const take = (u: string | null | undefined, spare: boolean) => {
    if (u && !used.has(u) && (spare || !shy.has(u))) {
      used.add(u);
      out.push(u);
      return true;
    }
    return false;
  };
  for (const slot of slots) {
    let filled = false;
    // Shape before novelty: a wide slot would rather repeat a backdrop the
    // deck has used than crop a fresh poster into a letterbox.
    for (const spare of [false, true]) {
      for (const t of titles) {
        const first = slot === 'tall' ? t.poster : t.backdrop;
        const second = slot === 'tall' ? t.backdrop : t.poster;
        if (take(first, spare) || (slot === 'any' && take(second, spare))) {
          filled = true;
          break;
        }
      }
      if (filled) break;
    }
    // nothing of the preferred shape left anywhere: take any unused image
    for (const spare of [false, true]) {
      if (filled) break;
      for (const t of titles) if (take(t.backdrop, spare) || take(t.poster, spare)) { filled = true; break; }
    }
    if (!filled) break;
  }
  return out;
}

/** The titles that belong to a genre, in rank order — all of them if none do. */
export function titlesInGenre<T extends ArtSource>(titles: readonly T[], genre: string | null | undefined): T[] {
  const hit = genre ? titles.filter((t) => t.genres?.includes(genre)) : [];
  return hit.length > 0 ? hit : [...titles];
}

/**
 * A year, month by month: how many days of each had something on, out of
 * how many it had. Twelve entries whatever the period covers — a partial
 * year draws its missing months empty rather than drawing fewer of them.
 */
export function monthlyActivity(days: readonly { date: string; count: number }[]): { active: number; total: number; count: number }[] {
  const out = Array.from({ length: 12 }, () => ({ active: 0, total: 0, count: 0 }));
  for (const d of days) {
    const m = Number(d.date.slice(5, 7)) - 1;
    const row = out[m];
    if (!row) continue;
    row.total++;
    row.count += d.count;
    if (d.count > 0) row.active++;
  }
  return out;
}

/** Posters for the closing collage: real ones only, no repeats, capped. */
export function collagePosters(candidates: readonly (string | null | undefined)[], max = 9): string[] {
  const seen = new Set<string>();
  for (const p of candidates) {
    if (p) seen.add(p);
    if (seen.size >= max) break;
  }
  return [...seen];
}

/** The last month whose Wrapped prompt was answered, 'YYYY-MM'. */
export const WRAPPED_SEEN_KEY = 'wrappedSeenMonth';

/**
 * The Discord card, offered once.
 *
 * ONE-WAY, like `plusAnnounced`: a banner on a screen people open daily
 * becomes furniture, and furniture becomes an irritation. Dismissed is
 * dismissed, and the durable home for the link is the Community section that
 * already carries it.
 */
export const DISCORD_SEEN_KEY = 'discordAnnounced';

/* ── The monthly Wrapped prompt ─────────────────────────────────────────────
 * A recap nobody is told about is a recap nobody opens. On the 1st, last month
 * is finished and worth a look — so the owner's own profile offers it, once.
 */

/** 'YYYY-MM' of the month before the one this day is in. */
export function previousMonth(day: string): string {
  return shiftMonth(day.slice(0, 7), -1);
}

/**
 * The month to offer on the profile, or null for "say nothing".
 *
 * OFFERED FROM THE 1ST AND UNTIL IT IS ANSWERED, not only ON the 1st. A prompt
 * that exists for one day is missed by anybody who does not open the app that
 * day, which for a monthly recap is most people — and the recap is just as
 * true on the 4th. It goes away when opened or dismissed, and the next month
 * re-arms it, because `seen` records WHICH month was answered rather than a
 * boolean.
 *
 * `seen` is the last month the user dealt with, 'YYYY-MM' or ''.
 */
export function wrappedToOffer(today: string, seen: string | null): string | null {
  const month = previousMonth(today);
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  return (seen ?? '') >= month ? null : month;
}

/** The last year whose "your year is ready" prompt was answered, 'YYYY'. */
// '2': the year Wrapped was redrawn as a story in 2.5.2, so the banner is owed
// once more to people who answered it for the old cards. A new key IS the
// reset; opening the new deck stamps it like before.
export const WRAPPED_SEEN_YEAR_KEY = 'wrappedSeenYear2';

/**
 * The YEAR to offer on the profile, or null. The month prompt's rules, with
 * the year's window: from 1 December until answered, and gone at the end of
 * December whether answered or not. January belongs to the final card
 * (`wrappedFinalToOffer`), which says the year is complete rather than ready.
 * Every user, not only Plus: Wrapped is free, and this is the one recap built
 * to be posted.
 */
export function wrappedYearToOffer(today: string, seen: string | null): string | null {
  const year = wrappedYearOut(today);
  if (year == null || today.slice(5, 7) !== '12') return null;
  return (seen ?? '') >= year ? null : year;
}

/*
 * THE YEAR, LIVE AND THEN FINAL (2.0.3, 27 Oct).
 *
 * Wrapped opens on 1 December with the music apps, but film and TV trackers
 * wait (Trakt 18 Dec, Letterboxd early January) because Christmas is when
 * people watch the most. So the December recap is honest about it: it is
 * computed from SQLite every time it opens, counts everything up to 31
 * December, and says "so far" while the year is still running. On 1 January
 * it becomes the final one, with a second card and notification of its own.
 */

/** True while `key` is a year that `today` is still inside: "2026 so far". */
export function wrappedSoFar(key: string, today: string): boolean {
  return /^\d{4}$/.test(key) && today.slice(0, 4) === key;
}

/** The last year whose "your year is complete" prompt was answered, 'YYYY'. */
export const WRAPPED_SEEN_FINAL_KEY = 'wrappedSeenFinal';

/**
 * The year to offer as COMPLETE on the profile, or null: all of January for
 * the year just ended, until answered. A separate stage from December's, so
 * having opened "2026 so far" does not hide the finished 2026.
 */
export function wrappedFinalToOffer(today: string, seen: string | null): string | null {
  const y = Number(today.slice(0, 4));
  if (!Number.isInteger(y) || y < 1000 || today.slice(5, 7) !== '01') return null;
  const year = String(y - 1);
  return (seen ?? '') >= year ? null : year;
}

/**
 * The year whose "complete" notification is still to come, for the planner:
 * the running year, or on 1 January the one that just ended. The second case
 * matters because every launch cancels and re-plans: a launch at 09:00 on
 * 1 January would otherwise drop the noon notification it was planned for.
 * The planner's `at > now` drops it once it is past.
 */
export function wrappedFinalNotifyYear(today: string, seen: string | null): string | null {
  const y = Number(today.slice(0, 4));
  if (!Number.isInteger(y) || y < 1000) return null;
  const year = today.slice(5, 10) === '01-01' ? String(y - 1) : String(y);
  return (seen ?? '') >= year ? null : year;
}

/**
 * Which stage opening a year's Wrapped answers: 'year' in December of that
 * year, 'final' in the January after, otherwise nothing. Opening it from any
 * door (card, notification, picker) counts, so nobody is offered a recap they
 * have already read.
 */
export function wrappedOpenedStage(key: string, today: string): 'year' | 'final' | null {
  if (wrappedYearOut(today) !== key) return null;
  return today.slice(5, 7) === '12' ? 'year' : 'final';
}

/**
 * Enough of a year to nudge about: at least 10 episodes or 3 films.
 *
 * ONLY THE NUDGE. A thin year still opens from the picker (`wrappedTooQuiet`
 * is one watch), but a card and a notification announcing "your year" to
 * somebody who logged four episodes in it is a promise the recap cannot keep.
 * Ten episodes is a season; three films is a habit rather than an accident.
 */
export const WRAPPED_NUDGE_EPISODES = 10;
export const WRAPPED_NUDGE_FILMS = 3;
export function wrappedYearWorthNudge(c: { episodes: number; films: number }): boolean {
  return c.episodes >= WRAPPED_NUDGE_EPISODES || c.films >= WRAPPED_NUDGE_FILMS;
}

/* -- Advanced library filters ----------------------------------------------
 *
 * The whole filter engine, and deliberately all of it: matching a title,
 * deriving the options a library can actually offer, and reading presets back
 * off disk. A filter that silently drops a title is the worst bug this feature
 * can have, so the part that decides lives where it can be tested without a
 * database, a screen, or a phone.
 *
 * ONE RULE runs through it: an axis with nothing selected filters nothing. OR
 * inside an axis, AND across axes -- "Comedy or Drama, on HBO, rated 4+". Every
 * axis empty therefore returns the library untouched, which is the property the
 * tests lean on hardest.
 */

/** 'everything' (2.0.3) is the Everything I watch page: shows and films in
 *  one list, filtered by the same sheet with a Type axis added on top. */
export type FilterKind = 'show' | 'movie' | 'everything';

/**
 * The Type axis of the Everything sheet. Anime is TheTVDB's own genre on a show
 * and so a subset of Shows: an anime carries both, which is why ticking Shows
 * keeps it and ticking Anime alone keeps only it.
 */
export const EVERYTHING_TYPES = ['show', 'anime', 'movie'] as const;

export const RUNTIME_BANDS = ['short', 'standard', 'long'] as const;
export type RuntimeBand = (typeof RUNTIME_BANDS)[number];

/**
 * Which length band a title falls in -- the bounds differ by kind because a
 * "long" episode and a "long" film share nothing but the word.
 *
 * SHOWS are banded on the per-episode runtime: 25 min or less is the half-hour
 * comedy slot, 26-45 the standard hour-with-adverts drama, over 45 the prestige
 * hour and anything feature-length.
 *
 * FILMS: under 90 min short, 90-150 standard, over 150 long -- the point where
 * a film stops fitting in an evening.
 *
 * A missing runtime is null, not a guess: it drops out of the axis entirely
 * rather than being filed under a band it may not belong to.
 */
export function runtimeBand(minutes: number | null | undefined, kind: FilterKind): RuntimeBand | null {
  if (minutes == null || !(minutes > 0)) return null;
  if (kind === 'movie') return minutes < 90 ? 'short' : minutes <= 150 ? 'standard' : 'long';
  return minutes <= 25 ? 'short' : minutes <= 45 ? 'standard' : 'long';
}

export const SHOW_PROGRESS = ['watching', 'notStarted', 'upToDate', 'finished', 'stopped'] as const;

export const AIRED_STATES = ['fullyAired', 'airing'] as const;
export type AiredState = (typeof AIRED_STATES)[number];

/**
 * Has every episode of ONE season aired?
 *
 * SEASON-LEVEL, NOT SHOW-LEVEL — asked for on Discord by somebody who will
 * not start a season until it is complete. The decision being made is "do I
 * start this season", and a show-level answer is wrong for anything running.
 *
 * THE EDGE CASE MATTERS MORE THAN THE FEATURE. TheTVDB often lists a season
 * as it airs, so a count that is still growing, an episode the map has not
 * got yet, or an episode with no date at all must all come back `null` —
 * never "all aired". For this reader a false "complete" is the exact promise
 * they asked for, broken. `toCome` is the number still to air, for the row.
 */
export function seasonAirState(
  meta: { seasons: Record<string, { count: number }>; episodes: Record<string, { air: string | null }> } | undefined,
  season: number,
  today: string,
): { state: AiredState; toCome: number } | null {
  const count = meta?.seasons[String(season)]?.count ?? 0;
  if (!meta || count <= 0) return null;
  let toCome = 0;
  for (let e = 1; e <= count; e++) {
    const ep = meta.episodes[`${season}-${e}`];
    if (!ep) return null;
    if (!ep.air) return null;
    if (ep.air > today) toCome++;
  }
  return toCome === 0 ? { state: 'fullyAired', toCome: 0 } : { state: 'airing', toCome };
}
export const MOVIE_PROGRESS = ['watched', 'notWatched'] as const;

/**
 * Everything the filters need to know about one title, already resolved.
 *
 * Built once per title by `filter-facts.ts` from the database and the metadata
 * caches; nothing here reaches back out to either, so the matcher is pure and
 * a screen can memoise a whole library of these against a revision counter.
 */
export type TitleFacts = {
  /** tvdbId for a show, name for a film -- whatever the screen keys rows by. */
  key: string;
  progress: string;
  /** Season-level: has every episode of the season being watched aired? Absent
   *  for films, and null when the metadata cannot say. */
  aired?: AiredState | null;
  genres: readonly string[];
  network: string | null;
  /** '1990s', from the first-air/release year. */
  decade: string | null;
  runtime: RuntimeBand | null;
  /** Calendar years this title was watched in, 'YYYY'. */
  watchedYears: readonly string[];
  /** The USER'S own rating, 1-5 -- null means they never rated it. A film
   *  may be a half (3.5), so "4 and up" leaves a three-and-a-half out. */
  stars: number | null;
  /** ['mine'] when the title is on one of the user's streaming services
   *  (2.0.0, `availability.ts`); absent or empty otherwise. */
  services?: readonly string[];
  /** EVERYTHING_TYPES, on the Everything page only; absent on the two
   *  single-kind pages, whose sets never carry a type. */
  types?: readonly string[];
};

export type FilterSort = 'lastWatched' | 'lastAdded' | 'alpha';

export type FilterSet = {
  sort: FilterSort;
  progress: string[];
  /** Whether the season being watched has finished airing: `AIRED_STATES`. */
  aired: string[];
  genres: string[];
  networks: string[];
  decades: string[];
  runtimes: RuntimeBand[];
  /** Watched-in-year, 'YYYY'. */
  years: string[];
  /** null = any, 0 = unrated only, 1-5 = rated at least that. */
  rating: number | null;
  /** 'mine' = on one of my streaming services (Plus). */
  services: string[];
  /** Everything page only: EVERYTHING_TYPES. Free, like progress. */
  types: string[];
};

export const DEFAULT_FILTERS: FilterSet = {
  sort: 'lastWatched',
  progress: [],
  aired: [],
  genres: [],
  networks: [],
  decades: [],
  runtimes: [],
  years: [],
  rating: null,
  services: [],
  types: [],
};

const FILTER_SORTS: readonly FilterSort[] = ['lastWatched', 'lastAdded', 'alpha'];

/** Every multi-select axis, so nothing has to list them twice. */
export const FILTER_AXES = ['progress', 'aired', 'genres', 'networks', 'decades', 'runtimes', 'years', 'services', 'types'] as const;
export type FilterAxis = (typeof FILTER_AXES)[number];

/** The axes that are Plus: everything beyond sort, progress and aired, which
 *  shipped free in 1.2. One list, read by the sheet that gates choosing them
 *  and by the store that stops applying them. */
export const PLUS_FILTER_AXES: readonly FilterAxis[] = ['genres', 'networks', 'decades', 'runtimes', 'years', 'services'];

/**
 * A filter set as somebody WITHOUT Plus may have it: every Plus axis emptied.
 *
 * Choosing a Plus axis was gated; keeping one was not. A subscriber narrowed
 * their library to "Drama, 2010s", the subscription ended, and the library went
 * on showing only Drama from the 2010s — with the controls to change it now
 * locked. A filter you can no longer see or clear is worse than no filter.
 *
 * Emptied, not deleted: the stored set is left alone, so buying again brings the
 * same search back. Anything the person changes while lapsed is saved from the
 * stripped set, which is the only one they can see.
 */
export function withoutPlusAxes(f: FilterSet): FilterSet {
  if (PLUS_FILTER_AXES.every((a) => (f[a] as readonly unknown[]).length === 0)) return f;
  const out = { ...f };
  for (const a of PLUS_FILTER_AXES) (out[a] as readonly unknown[]) = [];
  return out;
}

/** Does this title survive the filter set? Empty axes let everything through. */
export function matchesFilters(f: TitleFacts, s: FilterSet): boolean {
  if (s.progress.length > 0 && !s.progress.includes(f.progress)) return false;
  if (s.aired.length > 0 && (f.aired == null || !s.aired.includes(f.aired))) return false;
  if (s.genres.length > 0 && !f.genres.some((g) => s.genres.includes(g))) return false;
  if (s.networks.length > 0 && (f.network == null || !s.networks.includes(f.network))) return false;
  if (s.decades.length > 0 && (f.decade == null || !s.decades.includes(f.decade))) return false;
  if (s.runtimes.length > 0 && (f.runtime == null || !s.runtimes.includes(f.runtime))) return false;
  if (s.years.length > 0 && !f.watchedYears.some((y) => s.years.includes(y))) return false;
  if (s.services.length > 0 && !(f.services ?? []).some((v) => s.services.includes(v))) return false;
  if (s.types.length > 0 && !(f.types ?? []).some((v) => s.types.includes(v))) return false;
  if (s.rating != null) {
    if (s.rating === 0) return f.stars == null;
    if (f.stars == null || f.stars < s.rating) return false;
  }
  return true;
}

export type FilterOption = { value: string; count: number };
export type FilterOptions = Record<FilterAxis, FilterOption[]> & { ratings: FilterOption[] };

/** A copy of the set with one axis emptied -- the basis of a faceted count. */
function without(s: FilterSet, axis: FilterAxis | 'rating'): FilterSet {
  return axis === 'rating' ? { ...s, rating: null } : { ...s, [axis]: [] };
}

/**
 * The options this library can actually offer, each with the number of titles
 * that picking it would leave.
 *
 * FACETED, not absolute: the count beside "Comedy" is what you get after the
 * OTHER axes are applied, so a count is never a promise the sheet then breaks.
 * The axis being counted is excluded from its own filter, which is why picking
 * a second genre widens the result instead of every count collapsing to zero.
 *
 * Nothing is invented -- an option exists only because a title in this library
 * carries it, so an axis nobody has data for comes back empty and the sheet
 * hides the whole section rather than showing a heading with nothing under it.
 */
export function filterOptions(facts: readonly TitleFacts[], s: FilterSet, kind: FilterKind): FilterOptions {
  const base = (axis: FilterAxis | 'rating'): TitleFacts[] => {
    const rest = without(s, axis);
    return facts.filter((f) => matchesFilters(f, rest));
  };
  const tally = (axis: FilterAxis, values: (f: TitleFacts) => readonly string[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const f of base(axis)) for (const v of values(f)) counts.set(v, (counts.get(v) ?? 0) + 1);
    return counts;
  };
  const byCount = (counts: Map<string, number>): FilterOption[] =>
    [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  const inOrder = (counts: Map<string, number>, order: readonly string[]): FilterOption[] =>
    order.filter((v) => (counts.get(v) ?? 0) > 0).map((value) => ({ value, count: counts.get(value) ?? 0 }));
  const newestFirst = (counts: Map<string, number>): FilterOption[] =>
    [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.value.localeCompare(a.value));

  // rating is its own shape: "4+" counts everything rated 4 or 5, so it cannot
  // come out of a per-value tally
  const rated = base('rating');
  const ratings: FilterOption[] = [];
  const unrated = rated.filter((f) => f.stars == null).length;
  if (unrated > 0) ratings.push({ value: 'unrated', count: unrated });
  for (let n = 1; n <= 5; n++) {
    const count = rated.filter((f) => f.stars != null && f.stars >= n).length;
    if (count > 0) ratings.push({ value: String(n), count });
  }

  return {
    progress: inOrder(
      tally('progress', (f) => [f.progress]),
      kind === 'show' ? SHOW_PROGRESS : kind === 'movie' ? MOVIE_PROGRESS : [...SHOW_PROGRESS, ...MOVIE_PROGRESS],
    ),
    aired: inOrder(
      tally('aired', (f) => (f.aired == null ? [] : [f.aired])),
      AIRED_STATES,
    ),
    genres: byCount(tally('genres', (f) => f.genres)),
    networks: byCount(tally('networks', (f) => (f.network == null ? [] : [f.network]))),
    decades: newestFirst(tally('decades', (f) => (f.decade == null ? [] : [f.decade]))),
    runtimes: inOrder(
      tally('runtimes', (f) => (f.runtime == null ? [] : [f.runtime])),
      RUNTIME_BANDS,
    ),
    years: newestFirst(tally('years', (f) => f.watchedYears)),
    services: byCount(tally('services', (f) => f.services ?? [])),
    types: inOrder(
      tally('types', (f) => f.types ?? []),
      EVERYTHING_TYPES,
    ),
    ratings,
  };
}

/** How many axes are narrowing the library -- the number on the Filters pill. */
export function activeFilterCount(s: FilterSet): number {
  return FILTER_AXES.filter((a) => s[a].length > 0).length + (s.rating == null ? 0 : 1);
}

export function isDefaultFilters(s: FilterSet): boolean {
  return activeFilterCount(s) === 0 && s.sort === DEFAULT_FILTERS.sort;
}

export function sameFilters(a: FilterSet, b: FilterSet): boolean {
  const axis = (x: readonly string[]): string => [...x].sort().join(' ');
  return a.sort === b.sort && a.rating === b.rating && FILTER_AXES.every((k) => axis(a[k]) === axis(b[k]));
}

/** Add or remove one value from a multi-select axis. */
export function toggleAxis(s: FilterSet, axis: FilterAxis, value: string): FilterSet {
  const current: readonly string[] = s[axis];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  // the cast is the price of one writer for six same-shaped axes; `runtimes` is
  // the only one narrower than string[], and the sheet only ever hands it
  // values that came out of RUNTIME_BANDS
  return { ...s, [axis]: next } as FilterSet;
}

/**
 * A FILM IS WATCHED OR IT IS NOT — one choice, and it brings its own order.
 *
 * Progress on the Movies filter was multi-select like the show axes, so both
 * could be ticked (the same as neither), and picking Watched left the sort on
 * whatever it was — "Last added" put the film you finished tonight wherever
 * you happened to add it. Watched now orders by when you watched; Not watched,
 * where there is no watch date, by when you added it. Either can still be
 * changed afterwards; this only sets the default at the moment of choosing.
 * Tapping the chosen one again clears it and leaves the sort alone.
 */
export function chooseMovieProgress(s: FilterSet, value: string): FilterSet {
  if (s.progress.includes(value) && s.progress.length === 1) return { ...s, progress: [] };
  return { ...s, progress: [value], sort: value === 'watched' ? 'lastWatched' : 'lastAdded' } as FilterSet;
}

const stringsOf = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

/**
 * Read a filter set back off disk, or out of a preset written by an older
 * build. Anything unrecognised falls back to the default rather than throwing:
 * a corrupt meta row must not be able to make the library screen unopenable.
 */
export function normaliseFilterSet(value: unknown): FilterSet {
  if (value == null || typeof value !== 'object') return { ...DEFAULT_FILTERS };
  const v = value as Record<string, unknown>;
  const rating =
    typeof v.rating === 'number' && Number.isInteger(v.rating) && v.rating >= 0 && v.rating <= 5 ? v.rating : null;
  return {
    sort: FILTER_SORTS.find((s) => s === v.sort) ?? DEFAULT_FILTERS.sort,
    rating,
    progress: stringsOf(v.progress),
    aired: stringsOf(v.aired).filter((a): a is AiredState => (AIRED_STATES as readonly string[]).includes(a)),
    genres: stringsOf(v.genres),
    networks: stringsOf(v.networks),
    decades: stringsOf(v.decades),
    runtimes: stringsOf(v.runtimes).filter((r): r is RuntimeBand => (RUNTIME_BANDS as readonly string[]).includes(r)),
    years: stringsOf(v.years),
    services: stringsOf(v.services),
    types: stringsOf(v.types).filter((x) => (EVERYTHING_TYPES as readonly string[]).includes(x)),
  };
}

/** Parse one stored filter set, JSON and all. */
export function parseFilterSet(raw: string | null | undefined): FilterSet {
  if (!raw) return { ...DEFAULT_FILTERS };
  try {
    return normaliseFilterSet(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_FILTERS };
  }
}

/** A named filter set. `kind` keeps show presets out of the movies sheet. */
export type FilterPreset = { id: string; kind: FilterKind; name: string; filters: FilterSet };

export function parsePresets(raw: string | null | undefined): FilterPreset[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: FilterPreset[] = [];
  for (const item of parsed) {
    if (item == null || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    const id = typeof p.id === 'string' ? p.id : '';
    if (!name || !id) continue; // a nameless preset is unreachable in the UI
    out.push({ id, name, kind: p.kind === 'movie' || p.kind === 'everything' ? p.kind : 'show', filters: normaliseFilterSet(p.filters) });
  }
  return out;
}

export function serialisePresets(list: readonly FilterPreset[]): string {
  return JSON.stringify(list);
}

/** Insert or replace by id -- so saving and renaming are the same call. */
export function upsertPreset(list: readonly FilterPreset[], preset: FilterPreset): FilterPreset[] {
  const at = list.findIndex((p) => p.id === preset.id);
  if (at < 0) return [...list, preset];
  const out = [...list];
  out[at] = preset;
  return out;
}

// ── an actor's page ──────────────────────────────────────────────────────────

/**
 * ONE BIOGRAPHY OUT OF SEVERAL LANGUAGES.
 *
 * TheTVDB returns `biographies` as an array with a `language` on each, and
 * neither English nor any particular order is guaranteed. Preferring the
 * reader's own language is the point -- the app ships in six -- with English as
 * the fallback and then simply the first one that has text, because a biography
 * in a language you do not read still beats a blank section.
 *
 * TheTVDB's language codes are mostly three letters (`eng`, `ara`, `spa`), keyed
 * here by the first two of our locale. Portuguese is the exception, checked
 * against GET /languages on 15 Oct 2026: `pt` is "Portuguese - Brazil" and `por`
 * is "Portuguese - Portugal". This said `pt: 'por'` until then, so a Brazilian
 * reader searched and read biographies in Portugal's Portuguese ("Breaking Bad:
 * Ruptura Total", "professor do secundário"). Our locale is pt-BR, so `pt`;
 * `TVDB_NEAR` keeps `por` as the next best before English.
 * de/tr/pl (`deu`, `tur`, `pol`) verified against the same list.
 */
export const TVDB_LANG: Record<string, string> = {
  en: 'eng',
  ar: 'ara',
  fr: 'fra',
  it: 'ita',
  es: 'spa',
  pt: 'pt',
  de: 'deu',
  tr: 'tur',
  pl: 'pol',
  // 2.4.7 — codes read from TheTVDB's /languages on 28 Nov 2026
  nl: 'nld',
  ja: 'jpn',
  ko: 'kor',
  ru: 'rus',
  uk: 'ukr',
  sv: 'swe',
  da: 'dan',
  nb: 'nor',
  fi: 'fin',
  cs: 'ces',
  hu: 'hun',
  ro: 'ron',
  el: 'ell',
  he: 'heb',
  id: 'ind',
  vi: 'vie',
  th: 'tha',
  hi: 'hin',
  ca: 'cat',
};

/** A sibling translation that beats English when ours is missing. */
const TVDB_NEAR: Record<string, string> = { pt: 'por', por: 'pt' };

/** TheTVDB's code for one of our locales. pt-PT is the one regional tag that
 *  needs its own: `por` (Portugal), where pt-BR reads `pt` (Brazil). */
export function tvdbLangOf(locale: string): string | undefined {
  if (locale === 'pt-PT') return 'por';
  // Traditional Chinese is TheTVDB's Taiwan entry; `zho` is Simplified.
  if (locale === 'zh-Hant') return 'zhtw';
  return TVDB_LANG[locale.slice(0, 2).toLowerCase()];
}

/** TheTVDB codes to try for this locale, best first, always ending in `eng`. */
export function tvdbLangChain(locale: string): string[] {
  const code = tvdbLangOf(locale);
  if (!code || code === 'eng') return ['eng'];
  const near = TVDB_NEAR[code];
  return near ? [code, near, 'eng'] : [code, 'eng'];
}

/**
 * WHICH TheTVDB TRANSLATIONS TO ASK FOR A PLOT, best first.
 *
 * Asked for by an Italian reader on Play (Oct 2026): the whole app in Italian
 * and every synopsis in English, because the fetch hard-coded `eng`. The plot
 * now follows the app's language unless the reader chose English in Settings.
 *
 * ENGLISH IS ALWAYS LAST, so a title TheTVDB never translated still gets the
 * English text it had before rather than the original language (Japanese, for
 * anime) — the caller falls back to the base record only after all of these.
 *
 * Portuguese is the one language where TheTVDB's two codes differ, checked
 * against the live API on 14 Oct 2026: `pt` is Brazilian (Breaking Bad's reads
 * "O drama narra a história…") and `por` is European ("professor do
 * secundário", "cancro"). Our locale is pt-BR, so `pt` first and `por` before
 * English, because Portugal's Portuguese still beats a language you don't read
 * — the same chain search and biographies use (`tvdbLangChain`).
 *
 * The first code is also the stamp a cached record carries (`plotLang`), so
 * changing the setting or the app's language makes it stale.
 */
export type PlotLanguage = 'app' | 'eng';

export function plotTvdbLangs(setting: PlotLanguage, locale: string): string[] {
  return setting === 'eng' ? ['eng'] : tvdbLangChain(locale);
}

/** TMDB's `language=` for a plot, or null for "don't ask, English is what we
 *  have". TMDB takes our locale tags as they are (`it`, `ar`, `pt-BR` — checked
 *  live on 14 Oct 2026) and answers an untranslated overview with "". */
export function plotTmdbLang(setting: PlotLanguage, locale: string): string | null {
  if (setting === 'eng' || locale.slice(0, 2).toLowerCase() === 'en') return null;
  return TMDB_LANG[locale] ?? locale;
}

/** The TMDB translation for a plot code ("it", "pt-BR", "zh-TW"). A region in
 *  the code must match too when TMDB has it, and for Chinese it is required:
 *  zh-CN is Simplified, the one thing a Traditional reader must not get. */
export function tmdbTranslationFor<T extends { iso_639_1?: string; iso_3166_1?: string }>(
  list: readonly T[] | undefined,
  code: string,
): T | undefined {
  const [lang, region] = code.split('-');
  const same = (list ?? []).filter((x) => x.iso_639_1 === lang!.toLowerCase());
  const exact = region ? same.find((x) => x.iso_3166_1 === region.toUpperCase()) : undefined;
  if (exact || lang === 'zh') return exact;
  return same[0];
}

/** The two locales TMDB spells differently: it has no script tags, and files
 *  Norwegian Bokmål under `no`. */
const TMDB_LANG: Record<string, string> = { 'zh-Hant': 'zh-TW', nb: 'no' };

/** The first plot with any text in it. An empty string from a translation
 *  endpoint means "not translated", never "this show has no plot". */
export function firstPlot(...plots: (string | null | undefined)[]): string | null {
  return plots.find((p) => !!p && p.trim().length > 0) ?? null;
}

/**
 * EPISODE PLOTS from translated episode lists, best language first: episode id
 * → the first list's non-empty overview. An id missing from every list is
 * simply absent, so the caller keeps the English plot it already has.
 * A null list (that language's fetch failed) contributes nothing.
 */
export function episodePlotsById(
  lists: readonly (readonly { id: number; overview?: string | null }[] | null)[],
): Map<number, string> {
  const out = new Map<number, string>();
  for (const list of lists) {
    for (const e of list ?? []) {
      const plot = firstPlot(e.overview);
      if (plot && !out.has(e.id)) out.set(e.id, plot);
    }
  }
  return out;
}

/** The overview in the first of `langs` that has one, from an extended
 *  record's `translations.overviewTranslations` — Explore's cards. */
export function translatedOverview(
  list: readonly { language?: string | null; overview?: string | null }[] | undefined,
  langs: readonly string[],
): string | null {
  return firstPlot(...langs.map((l) => list?.find((x) => x.language === l)?.overview));
}

export function pickBiography(
  list: readonly { biography?: string | null; language?: string | null }[],
  locale = 'en',
): string | null {
  const withText = list.filter((b) => (b.biography ?? '').trim().length > 0);
  if (withText.length === 0) return null;
  const best = tvdbLangChain(locale)
    .map((code) => withText.find((b) => b.language === code))
    .find(Boolean);
  return ((best ?? withText[0])!.biography ?? '').trim();
}

/**
 * "1961 – 2014", "born 1961", or nothing.
 *
 * Years only. A full date is a fact about a living person that this screen does
 * not need, and the year is what places them.
 */
export function personLife(p: { birth?: string | null; death?: string | null }): string | null {
  const born = (p.birth ?? '').slice(0, 4);
  const died = (p.death ?? '').slice(0, 4);
  if (born && died) return `${born} – ${died}`;
  if (born) return born;
  // A death year with no birth year is not "– 2014", which reads as an error.
  if (died) return died;
  return null;
}

export type PersonCredit = {
  kind: 'series' | 'movie';
  id: number;
  name: string;
  role: string | null;
  image: string | null;
  year: string | null;
};

type RawCredit = {
  name?: string | null;
  seriesId?: number | null;
  movieId?: number | null;
  series?: { id?: number; name?: string | null; image?: string | null; year?: string | null } | null;
  movie?: { id?: number; name?: string | null; image?: string | null; year?: string | null } | null;
};

/**
 * The credits list, as rows worth drawing.
 *
 * THE SAME TITLE APPEARS ONCE. An actor with four roles across a long-running
 * series has four character records, and printing the series four times reads
 * as a bug rather than as thoroughness. The first is kept, which is TheTVDB's
 * own order -- featured roles first.
 *
 * Rows with no title are dropped rather than rendered blank: a credit whose
 * series record did not come back says nothing and cannot be opened.
 *
 * Newest first, and anything undated last -- an actor's page opens on what they
 * are in now, not on their first job.
 */
export function personCredits(list: readonly RawCredit[]): PersonCredit[] {
  const out: PersonCredit[] = [];
  const seen = new Set<string>();
  for (const c of list) {
    const isSeries = c.series != null || (c.seriesId ?? 0) > 0;
    const rec = isSeries ? c.series : c.movie;
    const id = Number(isSeries ? (c.seriesId ?? rec?.id) : (c.movieId ?? rec?.id));
    const name = (rec?.name ?? '').trim();
    if (!name || !(id > 0)) continue;
    const key = `${isSeries ? 's' : 'm'}${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      kind: isSeries ? 'series' : 'movie',
      id,
      name,
      role: (c.name ?? '').trim() || null,
      image: rec?.image ?? null,
      year: (rec?.year ?? '').slice(0, 4) || null,
    });
  }
  return out.sort((a, b) => (b.year ?? '0').localeCompare(a.year ?? '0'));
}

/**
 * "You've watched 2 of 4" on an actor's page.
 *
 * Matched by id, never by title: films by TheTVDB movie id (the id the
 * credits carry), series by TheTVDB series id. A film counts when it is
 * watched; a series counts once at least one episode is seen -- "started" is
 * what the actor's page can honestly claim. Null when there is nothing to
 * say (no credits, or none seen), so the card never shows "0 of N".
 */
export function personWatchedProgress(
  credits: readonly PersonCredit[],
  watchedMovieTvdbIds: ReadonlySet<number>,
  startedShowIds: ReadonlySet<number>,
): { watched: number; total: number; percent: number } | null {
  const total = credits.length;
  const watched = credits.filter((c) => (c.kind === 'movie' ? watchedMovieTvdbIds : startedShowIds).has(c.id)).length;
  if (total === 0 || watched === 0) return null;
  return { watched, total, percent: Math.round((watched / total) * 100) };
}

// ── film crew: director / writer / producer (2.4.9) ──────────────────────────
//
// The actor page above runs on TheTVDB, whose crew is sparse (empty for most
// Arab and Gulf films). The crew pages run on TMDB instead, where the film's
// own detail already carries `credits.crew` — one field the movie screen
// already fetches — and a person's films come from `/person/{id}/movie_credits`.
// Films only: a director's body of work is films, and TV crew is a different
// shape (`created_by`) left for later.

/** A role a film's page surfaces, and the TMDB job titles that fill it. One
 *  entry per person: a person who both wrote and directed appears under each. */
export const CREW_ROLES = ['director', 'writer', 'producer'] as const;
export type CrewRole = (typeof CREW_ROLES)[number];
const CREW_JOBS: Record<CrewRole, readonly string[]> = {
  director: ['Director'],
  writer: ['Writer', 'Screenplay', 'Author'],
  producer: ['Producer'],
};

export type TmdbCrewMember = { id?: number | null; name?: string | null; job?: string | null };
export type CrewPerson = { id: number; name: string };

/**
 * The people in each crew role for a film, from TMDB `credits.crew`. A person
 * is named once per role however many jobs they hold in it (a film with two
 * credited writers for one person), in TMDB's own order. Roles with nobody are
 * dropped, so the movie page draws only what it has.
 */
export function filmCrewRoles(crew: readonly TmdbCrewMember[]): { role: CrewRole; people: CrewPerson[] }[] {
  return CREW_ROLES.map((role) => {
    const jobs = CREW_JOBS[role];
    const people: CrewPerson[] = [];
    const seen = new Set<number>();
    for (const c of crew) {
      const id = c.id ?? 0;
      if (!(id > 0) || !c.job || !jobs.includes(c.job) || seen.has(id)) continue;
      const name = (c.name ?? '').trim();
      if (!name) continue;
      seen.add(id);
      people.push({ id, name });
    }
    return { role, people };
  }).filter((r) => r.people.length > 0);
}

export type TmdbCrewCredit = {
  id: number;
  title?: string | null;
  original_title?: string | null;
  poster_path?: string | null;
  release_date?: string | null;
  job?: string | null;
};
export type CrewFilm = { tmdbId: number; name: string; year: string | null; poster: string | null };

/**
 * A person's films in one role, from `/person/{id}/movie_credits` crew. The
 * same film appears once even when they hold two jobs on it (wrote and
 * produced), newest first, undated last — the way the actor page orders its
 * credits.
 */
export function personFilmsInRole(crew: readonly TmdbCrewCredit[], role: CrewRole): CrewFilm[] {
  const jobs = CREW_JOBS[role];
  const out: CrewFilm[] = [];
  const seen = new Set<number>();
  for (const c of crew) {
    if (!(c.id > 0) || !c.job || !jobs.includes(c.job) || seen.has(c.id)) continue;
    const name = (c.title ?? c.original_title ?? '').trim();
    if (!name) continue;
    seen.add(c.id);
    out.push({
      tmdbId: c.id,
      name,
      year: (c.release_date ?? '').slice(0, 4) || null,
      poster: c.poster_path ? `https://image.tmdb.org/t/p/w342${c.poster_path}` : null,
    });
  }
  return out.sort((a, b) => (b.year ?? '0').localeCompare(a.year ?? '0'));
}

/**
 * "You've watched 2 of 4" on a crew person's page — matched by TMDB id against
 * the films the library already has, never by title. Null when there is
 * nothing to claim (no films, or none seen), so the card never shows "0 of N".
 */
export function crewWatchedProgress(
  films: readonly CrewFilm[],
  watchedTmdbIds: ReadonlySet<number>,
): { watched: number; total: number; percent: number } | null {
  const total = films.length;
  const watched = films.filter((f) => watchedTmdbIds.has(f.tmdbId)).length;
  if (total === 0 || watched === 0) return null;
  return { watched, total, percent: Math.round((watched / total) * 100) };
}

// ── where to watch ───────────────────────────────────────────────────────────

/** Meta key for the region streaming availability is asked about. */
export const WATCH_REGION_KEY = 'watchRegion';

/**
 * THE REGION WAS HARDCODED TO THE UNITED STATES.
 *
 *   providers: d['watch/providers']?.results?.US?.flatrate
 *
 * So everybody, everywhere, was told their show is on fuboTV and Peacock.
 * Reported from Discord as "the streaming information isn't up to date", which
 * was the right observation and the wrong diagnosis: the data is current, it is
 * simply about America. (And the suggested fix -- switch to JustWatch -- would
 * change nothing: TMDB's provider data IS JustWatch, licensed.)
 *
 * A two-letter ISO country code, upper-cased. Anything else is refused rather
 * than passed to TMDB, which would answer a query about "results.undefined"
 * with silence and look exactly like a title nobody streams.
 */
export function validWatchRegion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/**
 * The region to ask about, from the device's own locales.
 *
 * FROM THE PHONE, NOT FROM A DEFAULT. Somebody in Iraq should see Iraqi
 * availability the first time they open a show, without finding a setting
 * first -- a setting is the fix for when we guess wrong, not the way in.
 *
 * Falls back to US only when the phone offers no region at all, which is rare
 * and is the same answer the app gave everybody until now.
 */
export function deviceWatchRegion(locales: readonly { regionCode?: string | null }[]): string {
  for (const l of locales) {
    const code = validWatchRegion(l.regionCode);
    if (code) return code;
  }
  return 'US';
}

/** One way to watch, and what kind of way it is. */
export type WatchKind = 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';

export type WatchOption = { name: string; logo: string | null; kind: WatchKind };

/**
 * TMDB's per-region block, flattened into one ordered list.
 *
 * ONLY `flatrate` WAS READ BEFORE, so a film you can rent, buy, or watch free
 * with adverts read as "not available to stream" -- which is a different and
 * much more discouraging sentence than the truth.
 *
 * Ordered by what a reader wants first: included with a subscription, then
 * free, then advertising-supported, then paying per title. Deduplicated by
 * provider, keeping the best kind, because Prime Video appearing three times
 * for one film is noise.
 */
const KIND_ORDER: readonly WatchKind[] = ['flatrate', 'free', 'ads', 'rent', 'buy'];

/** Consecutive providers of one kind on one line — `watchOptions` already sorts
 *  by kind, so this only splits it. A provider with no kind (cached before 1.7.2)
 *  gets a line of its own kind, `undefined`, and no label. */
export function providerLines(list: readonly { name: string | null; kind?: WatchKind }[]): [WatchKind | undefined, string[]][] {
  const out: [WatchKind | undefined, string[]][] = [];
  for (const p of list) {
    const last = out[out.length - 1];
    if (last && last[0] === p.kind) last[1].push(p.name ?? '');
    else out.push([p.kind, [p.name ?? '']]);
  }
  return out;
}

export function watchOptions(
  block: Partial<Record<WatchKind, { provider_name?: string; logo_path?: string | null }[]>> | null | undefined,
): WatchOption[] {
  if (!block) return [];
  const best = new Map<string, WatchOption>();
  for (const kind of KIND_ORDER) {
    for (const p of block[kind] ?? []) {
      const name = (p.provider_name ?? '').trim();
      if (!name || best.has(name)) continue;
      best.set(name, { name, logo: p.logo_path ?? null, kind });
    }
  }
  return [...best.values()];
}

/**
 * One calendar month as rows of seven, for picking a watch date.
 *
 * WHY A CALENDAR AND NOT JUST THE LAST SEVEN DAYS. The seven-day list this
 * replaces was built for "I forgot to log it yesterday", and that turned out to
 * be the smaller half of the problem. The real case: somebody stops opening the
 * app for three weeks, comes back, and marks twenty episodes — all twenty then
 * say TODAY. That does not merely fail to help, it actively damages the archive
 * this app exists to protect, and no relative list can reach three weeks back
 * without becoming a list of thirty rows nobody can read.
 *
 * `null` pads the leading and trailing week so every row has seven cells and
 * the columns line up under their weekday headers.
 *
 * LOCAL DATES, NOT UTC. `monthsGrid` next door is UTC because a heatmap only
 * has to be internally consistent. This one is compared against the user's own
 * today — offering somebody a "tomorrow" they cannot have watched, or hiding
 * the day they are standing in, are both worse than a wrong-looking grid.
 */
export function calendarMonth(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number);
  // The RANGE matters, not just the presence: `daysInMonth('2026-13')` rolls
  // over into January 2027 and cheerfully answers 31, so an out-of-range month
  // would render as a real one. Refuse it here rather than draw a phantom.
  if (!y || !m || m < 1 || m > 12) return [];
  const total = daysInMonth(month);
  if (!total) return [];

  const lead = new Date(y, m - 1, 1).getDay(); // 0 = Sunday, in local time
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= total; d++) {
    cells.push(`${month}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * The last seven days, newest first, for correcting a watch date.
 *
 * NO DATE PICKER, DELIBERATELY. A native picker is a new dependency and a
 * rebuild, and it answers a question nobody asked: the reported case is "I
 * watched three on Friday and opened the app on Sunday", which is two taps
 * away in relative terms and four screens away in a calendar.
 *
 * Seven days because that is the span a person can still remember accurately.
 * Past a week 'was it Tuesday or Wednesday' is a guess, and an invented date is
 * worse than a late one — the whole point of this app is that the dates are
 * true.
 *
 * `today` is injected rather than read from the clock so this is testable, and
 * so a caller in a different timezone gets its own day rather than UTC's.
 */
export function recentDayOptions(
  today: Date,
): { day: string; offset: number }[] {
  return Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    // Local components, never toISOString(): that converts to UTC first, so
    // anybody east of Greenwich after 21:00 would be offered tomorrow, and
    // anybody west of it before 03:00 would lose today entirely.
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { day, offset };
  });
}

/**
 * "On this day" — a memory from the same date in the user's own history.
 *
 * WHY THIS AND NOT A NOTIFICATION THAT SAYS "OPEN THE APP". A tracker is opened
 * to mark an episode and then has no reason to be opened again until the next
 * one: it reacts, it is never a habit. This is the one thing in the app that
 * gives somebody a reason to look on a day they watched nothing — and it is
 * built from the archive the import rescued, which is the one asset no
 * competitor has. Trakt and Letterboxd do not hold anybody's TV Time past.
 *
 * ONE MEMORY, NOT A FEED. A list of everything that ever happened on 18 August
 * is a report; a single line about the night somebody finished Dark is a
 * memory. Ranking is the entire feature, so it lives here where it can be
 * tested rather than in a query.
 *
 * MOST DAYS HOLD NOTHING, AND THAT IS THE POINT. Returning null is the common
 * answer and the caller must be built for it — a card that is usually absent
 * and a notification that usually does not fire. A daily memory is six weak
 * ones for every good one, and the six are what get it switched off.
 */
export type MemoryEvent =
  | { kind: 'finale'; year: number; showId: number; show: string }
  | { kind: 'binge'; year: number; showId: number; show: string; count: number }
  /*
   * NO `showId`, deliberately. `comments.entity` is a display string — a film
   * name, or "Dark S1E5" — and the only way to turn it into a show id is to
   * match on the name, which is precisely the bug that made search offer
   * "ADD SHOW" for shows already tracked. A memory does not need the id: it
   * opens the comments archive, which is keyed by the same string.
   */
  | { kind: 'comment'; year: number; show: string; text: string }
  | { kind: 'episode'; year: number; showId: number; show: string; season: number; episode: number };

/**
 * Strongest first. The order is about what somebody would want to be told, not
 * about what is rare:
 *
 *   finale   — an ending is the thing people remember about a show
 *   comment  — their own words, years later, is the most personal thing here
 *   binge    — "seven episodes in one day. It was a Friday" is a self-portrait
 *   episode  — one episode is a log entry, and only ever earns the CARD
 *
 * A plain episode is deliberately last and deliberately never notified: "a year
 * ago you watched an episode" is the weak sentence that would train somebody to
 * ignore the good ones.
 */
const MEMORY_RANK: Record<MemoryEvent['kind'], number> = { finale: 0, comment: 1, binge: 2, episode: 3 };

export function pickMemory(events: readonly MemoryEvent[]): MemoryEvent | null {
  let best: MemoryEvent | null = null;
  for (const e of events) {
    if (best == null) {
      best = e;
      continue;
    }
    const better = MEMORY_RANK[e.kind] - MEMORY_RANK[best.kind];
    // OLDEST WINS A TIE. "Four years ago" is a stronger sentence than "last
    // year" for the same event, and the older one is the one they are less
    // likely to have thought about recently.
    if (better < 0 || (better === 0 && e.year < best.year)) best = e;
  }
  return best;
}

/**
 * Whether a memory is worth a push notification, as opposed to a card sitting
 * on a screen somebody already opened.
 *
 * The bar is higher for a notification because it interrupts. A card costs
 * nothing to ignore; a notification that does not earn its place gets the whole
 * feature muted, and there is no way back from that.
 */
export function memoryDeservesNotification(m: MemoryEvent | null): boolean {
  return m != null && m.kind !== 'episode';
}

/** The hour a memory is worth sending. People decide what to watch at night. */
export const MEMORY_HOUR = 21;

/**
 * When today's memory should be delivered, or null if it should not be.
 *
 * FOUR REASONS TO SAY NO, and every one of them is what keeps this feature
 * switched on rather than muted:
 *
 *   - there is no memory (most days)
 *   - it is only a single episode — "a year ago you watched an episode" is the
 *     weak sentence that teaches somebody to ignore the good ones
 *   - the evening has already passed; a memory is not worth a notification at
 *     half past midnight, and there is always tomorrow
 *   - it has already been sent today, because the app syncs on every launch and
 *     three launches must not mean three notifications
 */
export function memoryNotificationAt(m: MemoryEvent | null, now: Date, lastSentDay: string | null): number | null {
  if (!memoryDeservesNotification(m)) return null;
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (lastSentDay === day) return null;
  const at = new Date(now);
  at.setHours(MEMORY_HOUR, 0, 0, 0);
  return at.getTime() > now.getTime() ? at.getTime() : null;
}

/**
 * The emotion calendar — a year read backwards.
 *
 * The app has asked "how did this episode make you feel?" since 1.0 and stores
 * the answer against twelve values. There are 57,287 of those votes and no
 * screen has ever read one of them: ratings appear everywhere, feelings
 * appear nowhere. Joining `watches` (when) to `episode_emotions` (what it felt
 * like) turns them into the answer to a question nobody has asked the app —
 * *what was my year like?*
 *
 * NOBODY ELSE CAN BUILD THIS, and not because it is hard. They do not have the
 * data. TV Time collected it and took it down; this app imported it.
 */

/**
 * The one feeling a day is shown as, out of everything felt on it.
 *
 * MOST WATCHED WINS, and a tie goes to the EARLIER emotion in the contract
 * order — which is arbitrary but must be stable, because a day that changes
 * colour between two launches looks like a bug in the archive rather than a
 * coin toss over two feelings with one vote each.
 *
 * Days with watches but no feeling recorded return null, and the caller shades
 * them the ordinary way: "nothing was watched" and "something was watched and
 * never voted on" are different facts, and most days in a nine-year archive are
 * the second.
 */
export function dominantEmotion(counts: ReadonlyMap<number, number>): number | null {
  let best: number | null = null;
  let bestN = 0;
  for (const [emotion, n] of counts) {
    if (n > bestN || (n === bestN && best !== null && emotion < best)) {
      best = emotion;
      bestN = n;
    }
  }
  return best;
}

/**
 * A colour per feeling.
 *
 * TWELVE HUES, AND THE BRAND KEEPS ITS MEANING. The palette rule is that yellow
 * ACTS and green CONFIRMS, so neither may be spent here on "amused" or
 * "understood" — a grid of controls-coloured squares would say the app wants
 * something from the reader. These are data, so they are their own set: warm
 * for the feelings people call good, cold for the heavy ones, grey for bored,
 * which is the only honest colour for it.
 *
 * Indexed by the SAME contract order as EMOTION_NAMES. Reorder that array and
 * every colour moves with it, which is the correct failure — the alternative is
 * a lookup by name that silently keeps the old colour on a renamed feeling.
 */
export const EMOTION_COLORS: readonly string[] = [
  '#E5484D', // shocked      — the jolt
  '#A8353A', // frustrated   — anger: the same family as shocked, darker, so the
              //                 two nearest feelings are still two colours
  '#3E63DD', // sad
  '#8E7CC3', // reflective
  '#D6409F', // touched
  '#F5A623', // amused
  '#7C3AED', // scared
  '#6B6B72', // bored        — the app's own faint grey, and it means it
  '#30A46C', // understood
  '#00B5D8', // thrilled
  '#B08968', // confused
  '#E93D82', // tense
];

export function emotionColor(index: number): string {
  return EMOTION_COLORS[index] ?? '#6B6B72';
}

/**
 * A library that kept its opinions and lost its history.
 *
 * FOUND ON A REAL ACCOUNT, one week after the community opened. A user signed
 * in with Google, and the server received 428 ratings and 35 comments and not
 * one shelf. Their public profile was a shell: no shows, no films, no stats,
 * and nothing anywhere saying why.
 *
 * The two halves travel by different roads, which is how they can disagree.
 * Comments and ratings need only an IMPORTED library; shelves and stats are
 * refused by `publishProfile` unless something has actually been watched —
 * a guard that exists because a reinstalled phone publishing its empty library
 * would delete somebody's entire profile, and that nearly happened.
 *
 * So the guard was right and the silence was the bug. A phone holding hundreds
 * of ratings and zero watches KNOWS its import went wrong: comments and ratings
 * are keyed by title text and land whatever happens, while every watch row
 * needs an episode the matcher could resolve. That is the exact failure the
 * third-party browser-extension export produces.
 *
 * NOT FOR A NEW USER. An empty library with no ratings and no comments is
 * somebody who has not started, and telling them their import failed would be
 * a lie about an import they never ran. The evidence has to be present for the
 * absence to mean anything.
 */
export function importLostHistory(x: {
  owner: 'seed' | 'imported' | 'fresh';
  episodes: number;
  moviesWatched: number;
  ratings: number;
  comments: number;
}): boolean {
  // A demo library is nobody's history, and a fresh one never had an import to
  // lose — its stars were tapped by hand.
  if (x.owner !== 'imported') return false;
  if (x.episodes > 0 || x.moviesWatched > 0) return false;
  return x.ratings + x.comments > 0;
}

/**
 * "FINISH UPGRADING YOUR LIBRARY" ASKS FOR A TV TIME EXPORT, so it is only for
 * somebody who imported one. Every import marks the library `imported`, but
 * only a TV Time export is kept as the original — so after Letterboxd, Trakt,
 * Simkl or the browser-extension CSVs the banner asked, for ever, for a file
 * that person never had (two of them wrote in on 7–8 Nov 2026).
 *
 * `tvtimeUserId` answers it for libraries imported before the flag existed:
 * only TV Time's own user.csv carries one. '0' is what an OpenTV backup writes
 * when it has none, so it is not an answer.
 */
export function needsTvTimeOriginal(x: {
  owner: 'seed' | 'imported' | 'fresh';
  importedTvTimeExport: boolean;
  tvtimeUserId: string | null;
  original: 'yes' | 'no' | 'unknown';
}): boolean {
  if (x.owner !== 'imported' || x.original !== 'no') return false;
  return x.importedTvTimeExport || (!!x.tvtimeUserId && x.tvtimeUserId !== '0');
}

/**
 * What an import actually did, so that "it imported nothing" can be answered.
 *
 * WRITTEN AFTER AN ACCOUNT NOBODY COULD DIAGNOSE. A real user's export produced
 * 428 ratings, 35 comments and zero watched episodes, and the app reported
 * success. Nothing on the phone or the server could say which file had failed,
 * so the only way to find out was to ask them for their entire viewing history
 * — which is the one thing this project should never have to ask for.
 *
 * COUNTS, NOT CONTENT. Rows in, rows accepted, per source. No titles, no dates,
 * nothing about what anybody watched. Enough to name the failure and not enough
 * to describe the person.
 */
export type ImportDiagnosis = {
  /** Rows in the current tracking file that claim to be episode watches. */
  episodeRows: number;
  /** How many of those survived needing a show id, a season and an episode. */
  episodesAccepted: number;
  showRows: number;
  ratingRows: number;
  commentRows: number;
};

export type ImportVerdict = 'ok' | 'no_episode_file' | 'episodes_all_rejected' | 'empty';

/**
 * The three failures are worth telling apart, because they have different
 * causes and different fixes:
 *
 *   no_episode_file      — the export had ratings or comments but no episode
 *                          rows at all. The file is missing, empty, or named
 *                          something this build does not look for.
 *   episodes_all_rejected — the rows were THERE and every one was filtered out.
 *                          That is a column-name problem, and the loudest
 *                          possible signal that the importer, not the export,
 *                          is at fault. `s_id` in the v2 file and `series_id`
 *                          in the v1 one are the same thing under two names,
 *                          which is exactly how this happens.
 *   empty                 — nothing anywhere. Not a failure; an empty account.
 */
export function importVerdict(d: ImportDiagnosis): ImportVerdict {
  if (d.episodesAccepted > 0) return 'ok';
  const hasOtherData = d.ratingRows + d.commentRows + d.showRows > 0;
  if (d.episodeRows > 0) return 'episodes_all_rejected';
  return hasOtherData ? 'no_episode_file' : 'empty';
}

/**
 * Whether a URL is safe for `Linking.openURL`, which opens whatever it is
 * given.
 *
 * MIRRORED FROM `backend/src/pure.ts`, and checked on BOTH sides on purpose.
 * The server refuses to serve a bad row and the app refuses to open one, so a
 * link is only followed if two independent pieces of code agree — which is the
 * right shape for the one value in this app that arrives from a server and is
 * then handed to the operating system.
 *
 * https only. A `javascript:` URL, an `intent://` on Android, or another app's
 * custom scheme are all things `openURL` will happily act on. Whitespace
 * anywhere is a refusal rather than something to strip: it is how a scheme gets
 * past a naive prefix check, and a URL with a space in it was mistyped anyway.
 */
export function isSafeLinkUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  if (url.length === 0 || url.length > 300) return false;
  if (/\s/.test(url)) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(url)) return false;
  return /^https:\/\/[^/]+\./i.test(url);
}

/**
 * The links a person can put on their profile.
 *
 * A KNOWN LIST, NOT A FREE URL BOX, with one free "website" slot.
 *
 * This is the first place in the app where a user can put a destination that
 * reaches OTHER people — it publishes with the profile and strangers tap it.
 * An open text field on a public profile is what turns a tracker into a place
 * people advertise from, and it is the first thing abuse finds. A fixed list of
 * services means the app knows the icon, knows the shape, and can refuse
 * anything else.
 *
 * The website slot stays because somebody with a blog is not an abuser, and
 * `isSafeLinkUrl` already refuses everything that is not plain https.
 */
export const LINK_SERVICES = [
  'instagram',
  'tiktok',
  'x',
  'youtube',
  'reddit',
  'discord',
  'letterboxd',
  'website',
] as const;
export type LinkService = (typeof LINK_SERVICES)[number];

export function isLinkService(v: unknown): v is LinkService {
  return typeof v === 'string' && (LINK_SERVICES as readonly string[]).includes(v);
}

export type ProfileLink = { service: LinkService; url: string };

/**
 * HOW MANY FIT, and the number is about legibility rather than arithmetic.
 *
 * An icon under about 44 points is one nobody taps with confidence, so the
 * limit is what stays that size at each width — not what could be squeezed in.
 * Sixteen on a phone would be thirty-point targets and a wall of links, which
 * is a different kind of page from a profile.
 *
 * Eight covers everything a person actually has. Somebody who needs more is
 * not showing who they are, they are distributing, and that is not this.
 */
export function linkCapacity(span: string): number {
  return span === '2x2' ? 8 : 4;
}

/**
 * Read the widget's stored links.
 *
 * TOLERANT ON THE WAY IN, STRICT ON THE WAY OUT. This runs on a VISITOR's phone
 * against JSON that travelled from somebody else's device, so it treats every
 * field as hostile: an unknown service, a missing url, a `javascript:` url or a
 * newer app's extra key all drop out rather than throwing and taking the whole
 * profile with them.
 */
export function parseProfileLinks(raw: string | undefined, span: string): ProfileLink[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is ProfileLink => {
        const x = r as Partial<ProfileLink>;
        return isLinkService(x?.service) && isSafeLinkUrl(x.url);
      })
      .map((r) => ({ service: r.service, url: r.url }))
      .slice(0, linkCapacity(span));
  } catch {
    return [];
  }
}

export function serialiseProfileLinks(links: readonly ProfileLink[]): string {
  return JSON.stringify(links.map((l) => ({ service: l.service, url: l.url })));
}

/**
 * The invite code inside whatever a person pasted.
 *
 * THE APP'S OWN SHARE MESSAGE IS THE COMMONEST PASTE, and it is a whole
 * sentence: `Join my shared list "Bakeoff" on OpenTV. Code: NRVG58Y2JS`. Asking
 * somebody to receive that message, then delete every word of it but ten
 * characters, is asking them to clean up after us — and the first person to try
 * it pasted the sentence, which is the obviously right thing to do.
 *
 * The code alphabet is what makes this safe to do by pattern: ten characters
 * with no 0/O and no 1/I/L, chosen so codes survive being read aloud. That
 * excludes ordinary words — "OPENTV" is six, and any ten-letter word would have
 * to dodge O, I and L to be mistaken for one. So: every ten-character run drawn
 * from that alphabet, and the LAST one wins, because the code comes last in the
 * message in all six languages and a list called something like "MARATHON2026"
 * should not outrank it.
 *
 * Nothing matching means hand back what they typed, trimmed and uppercased —
 * a typed code that is nine characters is the server's business to refuse, with
 * a message about that code, not a silent empty field.
 */
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function inviteCodeFrom(pasted: string): string {
  const text = pasted.trim().toUpperCase();
  // A JOIN LINK NAMES ITS CODE (22 Oct): theopentv.com/together/<code>?from=…
  // or opentv://shared?join=<code>. Taken first, because what follows it — a
  // handle in `from` like "watchparty" — can itself pass for a code.
  const linked = text.match(new RegExp(`(?:/TOGETHER/|[?&]JOIN=)([${INVITE_ALPHABET}]{10})(?![A-Z0-9])`));
  if (linked) return linked[1];
  const runs = text.match(new RegExp(`[${INVITE_ALPHABET}]{10}`, 'g')) ?? [];
  const boundaried = runs.filter((r) => {
    const at = text.lastIndexOf(r);
    const before = text[at - 1] ?? ' ';
    const after = text[at + r.length] ?? ' ';
    // a run inside a longer word is part of that word, not a code
    return !/[A-Z0-9]/.test(before) && !/[A-Z0-9]/.test(after);
  });
  return boundaried[boundaried.length - 1] ?? text;
}

/**
 * WHERE THE "not on your profile" LINE ACTUALLY BELONGS.
 *
 * The line was drawn at row `cap` — row ten — which is only right when every
 * list is eligible to be published. Hidden lists are not: `publishableLists`
 * filters them out BEFORE applying the cap, so a hidden list costs nothing and
 * the tenth PUBLISHED list can sit at row twelve.
 *
 * With three hidden lists near the top, rows eleven and twelve were drawn below
 * a line saying they would not reach the profile, and they would. The line
 * looks authoritative, which makes it worse than no line at all — the same
 * reason it is hidden entirely when the sort is not the user's own order.
 *
 * So: count only what can be published, and return the index in the DISPLAYED
 * array just past the last one that fits. Null when nothing is cut, which is
 * also the answer when hidden lists bring the eligible count under the cap.
 */
export function publicCutIndex(
  lists: readonly { hidden?: boolean }[],
  cap: number,
): number | null {
  let eligible = 0;
  for (let i = 0; i < lists.length; i++) {
    if (lists[i].hidden === true) continue;
    eligible++;
    if (eligible === cap) {
      // Everything after this row is cut — unless nothing publishable follows,
      // in which case there is nothing to warn about.
      const more = lists.slice(i + 1).some((l) => l.hidden !== true);
      return more ? i + 1 : null;
    }
  }
  return null;
}

/* ── Trakt sync: what may be applied ────────────────────────────────────────
 *
 * The decision, kept away from the network and the database so it can be
 * tested without either. Everything risky about a scrobbler lives here: which
 * rows to trust, which to refuse, and how not to tick the same episode twice.
 */

export type ExternalWatchRow = { tvdbId: number; season: number; episode: number; watchedAt: string };

/**
 * The key both sides of the sync compare on.
 *
 * ONE BUILDER, because the two sides nearly shipped with different ones. The
 * decision below composed `tvdbId:season:episode` while the caller built its
 * "already watched" set from `getWatchedSet`, which returns `season-episode`
 * with a DASH — so the lookup never matched, every episode looked new, and
 * every sync would have re-marked the entire history. Silently: the totals just
 * climb.
 *
 * A format two places have to agree on is a format they will eventually
 * disagree on. This is the format.
 */
export function externalWatchKey(tvdbId: number, season: number, episode: number): string {
  return `${tvdbId}:${season}:${episode}`;
}

/**
 * Which of Trakt's rows should actually be written.
 *
 * FOUR REFUSALS, each for a reason worth stating:
 *
 * NOT IN THE LIBRARY. Trakt knows every show somebody ever ticked, including
 * ones they abandoned years ago on another service. Adding them here would let
 * a sync invent a library, and the user asked to import their WATCHES, not to
 * be given shows. A show they track is a show they chose.
 *
 * ALREADY WATCHED. The whole failure mode of a scrobbler is the second run
 * marking everything again — duplicate rows inflate every total the app is
 * built to report, and nothing about the display would look wrong. Keyed on
 * (show, season, episode), which is what a watch IS here.
 *
 * SEASON 0. Specials number differently on every service, and Trakt's season 0
 * ordering does not reliably match TheTVDB's. A wrong tick on a special is
 * still a wrong tick; skipping them is the honest gap.
 *
 * SAME EPISODE TWICE IN ONE BATCH. Trakt returns a row per REWATCH, so a show
 * watched three times yields three identical rows. The first is kept — the
 * others are rewatches, which this app records separately and must not receive
 * as fresh watches.
 */
export function externalWatchesToApply(
  rows: readonly ExternalWatchRow[],
  library: {
    /** TheTVDB ids of shows the user actually tracks. */
    tracked: ReadonlySet<number>;
    /** `${showId}:${season}:${episode}` for every watch already recorded. */
    watched: ReadonlySet<string>;
  },
): ExternalWatchRow[] {
  const out: ExternalWatchRow[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.season === 0) continue;
    if (!library.tracked.has(r.tvdbId)) continue;
    const key = externalWatchKey(r.tvdbId, r.season, r.episode);
    if (library.watched.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * The new watermark after a sync, or the old one if nothing arrived.
 *
 * THE NEWEST `watched_at` THAT WAS ACTUALLY SEEN, never "now". A clock that ran
 * ahead of Trakt's — or a page that failed halfway — would otherwise move the
 * mark past rows that were never read, and those episodes would be invisible
 * for ever without a full resync nothing offers.
 *
 * It only ever moves FORWARD. A row older than the mark (Trakt backfilling an
 * old watch) is applied without dragging the watermark backwards, which would
 * re-read everything since on the next run.
 */
export function nextWatchWatermark(rows: readonly ExternalWatchRow[], previous: string | null): string | null {
  let best = previous;
  for (const r of rows) {
    if (!r.watchedAt) continue;
    if (best == null || r.watchedAt > best) best = r.watchedAt;
  }
  return best;
}

/**
 * An ISO instant from another service, as `watches.watchedAt` stores it:
 * 'YYYY-MM-DD HH:MM:SS' in UTC — the same text `markWatched` writes by default.
 *
 * Null for anything that is not a date, so the caller can fall back to "now"
 * rather than write a watch dated "undefined". Simkl and Nuvio both keep the
 * moment of each episode, and an app whose whole argument is that it keeps the
 * dates should not throw theirs away the way the Plex path still does.
 */
export function watchStampFromIso(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/** One show from Simkl's `/sync/all-items`, reduced to what a sync needs. */
export type SimklShow = {
  simklId: number;
  title: string;
  year: number | null;
  /** Null when Simkl has no NUMERIC TheTVDB id — it sometimes holds a slug there. */
  tvdbId: number | null;
  imdb: string | null;
  episodes: { season: number; episode: number; watchedAt: string }[];
};

/**
 * Simkl's `GET /sync/all-items/{shows|anime}?extended=full&episode_watched_at=yes`
 * reply, flattened (api.simkl.org/api-reference/simkl/get-all-items).
 *
 * DEFENSIVE ON EVERY FIELD. The reply is `null` for an empty library, ids
 * arrive as numbers or strings, and `ids.tvdb` is documented as "int / string"
 * — `153021` or `the-walking-dead`. A slug is not an id this app can key on,
 * so it reads as no id at all and the show goes down the confirmation path.
 *
 * ANIME ONLY THROUGH TheTVDB's NUMBERING. Simkl numbers anime episodes its own
 * way (absolute, one long season); with `extended=full_anime_seasons` each
 * episode also carries `tvdb: { season, episode }`, and that is the only pair
 * used. An anime episode without it is skipped: ticking "E148" as S1E148 on a
 * show TheTVDB splits into eight seasons is a wrong tick, and a wrong tick is
 * worse than a missing one.
 *
 * AN EPISODE WITH NO DATE OF ITS OWN takes the show's `last_watched_at`, the
 * same compromise the Simkl FILE import makes (`simklRows`).
 */
export function simklShowsFromItems(json: unknown, kind: 'shows' | 'anime'): SimklShow[] {
  const list = (json as Record<string, unknown> | null)?.[kind];
  if (!Array.isArray(list)) return [];
  const out: SimklShow[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    const show = (raw?.show ?? {}) as { title?: unknown; year?: unknown; ids?: Record<string, unknown> };
    const ids = show.ids ?? {};
    const simklId = Number(ids.simkl);
    if (!(simklId > 0)) continue;
    const tvdbText = String(ids.tvdb ?? '');
    const imdb = typeof ids.imdb === 'string' && /^tt\d+$/.test(ids.imdb) ? ids.imdb : null;
    const fallback = typeof raw.last_watched_at === 'string' ? raw.last_watched_at : '';
    const episodes: SimklShow['episodes'] = [];
    for (const season of Array.isArray(raw.seasons) ? (raw.seasons as Record<string, unknown>[]) : []) {
      for (const ep of Array.isArray(season?.episodes) ? (season.episodes as Record<string, unknown>[]) : []) {
        const mapped = ep?.tvdb as { season?: unknown; episode?: unknown } | undefined;
        const s = Number(kind === 'anime' ? mapped?.season : season.number);
        const e = Number(kind === 'anime' ? mapped?.episode : ep?.number);
        if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e < 1) continue;
        episodes.push({ season: s, episode: e, watchedAt: typeof ep.watched_at === 'string' ? ep.watched_at : fallback });
      }
    }
    const year = Number(show.year);
    out.push({
      simklId,
      title: typeof show.title === 'string' ? show.title : '',
      year: Number.isInteger(year) && year > 0 ? year : null,
      tvdbId: /^\d+$/.test(tvdbText) && Number(tvdbText) > 0 ? Number(tvdbText) : null,
      imdb,
      episodes,
    });
  }
  return out;
}

/** A title folded for comparison: case, accents, punctuation and a leading "The" do not count. */
function foldShowTitle(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * The one tracked show a title-only Simkl entry could be — a SUGGESTION, never
 * an answer. The caller files it for the user to confirm and writes nothing.
 *
 * NAME MATCHING IS THE BUG THIS APP KEEPS PAYING FOR (the stale-tvdbId split,
 * the search that offered "ADD SHOW" for a show already tracked), so it gets
 * the narrowest possible job: only shows the user tracks, only an exact match
 * once case and punctuation are folded, and only when it is UNIQUE. Two
 * "Shameless" in the library are told apart by the year in the name — "(2011)",
 * the way TheTVDB names remakes — or not at all.
 */
export function simklTitleCandidate(
  title: string,
  year: number | null,
  library: readonly { tvdbId: number; name: string }[],
): { tvdbId: number; name: string } | null {
  const want = foldShowTitle(title.replace(/\s*\(\d{4}\)\s*$/, ''));
  if (!want) return null;
  const hits = library.filter((s) => foldShowTitle(s.name.replace(/\s*\(\d{4}\)\s*$/, '')) === want);
  const yearOf = (name: string): number | null => {
    const m = /\((\d{4})\)\s*$/.exec(name);
    return m ? Number(m[1]) : null;
  };
  if (hits.length === 1) {
    const y = yearOf(hits[0].name);
    return y != null && year != null && y !== year ? null : hits[0];
  }
  const sameYear = year == null ? [] : hits.filter((s) => yearOf(s.name) === year);
  return sameYear.length === 1 ? sameYear[0] : null;
}

/** One watched episode from a Nuvio account, before its show is resolved. */
export type NuvioEpisode = { contentId: string; season: number; episode: number; watchedAt: string };

/**
 * Rows from Nuvio's `sync_pull_watched_items`, or the upserts among
 * `sync_pull_watched_items_delta` events (nuvio.tv/docs/nuvio-public-api.md,
 * "Watch history"). Films and anything malformed are dropped here.
 *
 * `watched_at` IS EPOCH MILLISECONDS, not ISO, and is turned into ISO so the
 * row speaks the same language as every other source. A delete event is
 * ignored: this sync only ever adds, and unticking an episode here because it
 * was unticked in another app is exactly the two-way coupling it refuses.
 */
export function nuvioEpisodesFromRows(raw: unknown): NuvioEpisode[] {
  if (!Array.isArray(raw)) return [];
  const out: NuvioEpisode[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (r?.content_type !== 'series' || typeof r.content_id !== 'string') continue;
    if (r.operation != null && r.operation !== 'upsert') continue;
    const season = Number(r.season);
    const episode = Number(r.episode);
    if (!Number.isInteger(season) || !Number.isInteger(episode) || season < 0 || episode < 1) continue;
    const ms = Number(r.watched_at);
    out.push({
      contentId: r.content_id,
      season,
      episode,
      watchedAt: ms > 0 ? new Date(ms).toISOString() : '',
    });
  }
  return out;
}

/** The highest `event_id` in a delta page, or `previous` when there is none higher. */
export function nuvioMaxEventId(raw: unknown, previous: number): number {
  let best = previous;
  for (const r of Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []) {
    const id = Number(r?.event_id);
    if (Number.isFinite(id) && id > best) best = id;
  }
  return best;
}

/**
 * What a Nuvio `content_id` names. Nuvio stores whatever id the addon that
 * produced the row used: an IMDb id (`tt0903747`, Cinemeta's) or `tmdb:1396`.
 * Anything else — a Kitsu or addon-private id — names nothing this app can
 * look up, and is left out rather than guessed at.
 */
export function nuvioContentRef(contentId: string): { imdb: string } | { tmdb: number } | null {
  if (/^tt\d+$/.test(contentId)) return { imdb: contentId };
  const m = /^tmdb:(\d+)$/.exec(contentId);
  return m && Number(m[1]) > 0 ? { tmdb: Number(m[1]) } : null;
}

/**
 * Whether a failed lookup for the preserved TV Time export is worth another go.
 *
 * `null` from the lookup means "not available right now", and the startup
 * repair treats that as "retry on the next launch" — which is only honest if a
 * later launch could answer differently. A device with no local copy and iCloud
 * switched off answers the same way every time it is ever started, so the
 * repair never stamps its revision and the progress overlay becomes permanent
 * furniture. Three attempts, because one offline launch is ordinary and giving
 * up immediately would lose a repair a working connection would have done.
 *
 * Returns the verdict to use and the miss count to store. A success clears the
 * count so a later outage gets the full budget rather than the remains of an
 * old one.
 */
export function zipLookupVerdict(
  found: 'ok' | 'absent' | 'unavailable',
  storedMisses: number,
  giveUpAfter = 3,
): { verdict: 'ok' | 'none' | 'retry'; misses: number } {
  if (found === 'ok') return { verdict: 'ok', misses: 0 };
  if (found === 'absent') return { verdict: 'none', misses: 0 };
  const misses = storedMisses + 1;
  return { verdict: misses >= giveUpAfter ? 'none' : 'retry', misses };
}

/**
 * "What interests you most about this show?" — where the answer is filed, and
 * how a stored value becomes an answer again.
 *
 * IT WAS NEVER SAVED AT ALL. The poll wrote React state and nothing else, so a
 * choice lasted exactly as long as the screen did. Reported from the outside
 * before it was noticed from the inside, which is what an unsaved control looks
 * like: nothing on screen is wrong, the tap simply means nothing.
 *
 * Films are keyed by NAME and shows by TheTVDB id, because that is how the rest
 * of this app keys each. The kind is in the key so a film called "42" and show
 * 42 cannot read each other's answer.
 */
export function interestKey(kind: 'show' | 'movie', id: string | number): string {
  return `interest:${kind}:${id}`;
}

/**
 * `''` is how a cleared answer is stored, and `Number('')` is 0 — which is a
 * real option ("the cast"). So emptiness is rejected before anything is parsed,
 * or unpicking an answer would silently pick the first one.
 */
export function parseInterest(stored: string | null): number | null {
  if (!stored) return null;
  const n = Number(stored);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/**
 * Whether today's memory has already been put away.
 *
 * A MEMORY IS A FACT ABOUT TODAY, NOT AN INBOX ITEM, so it does not vanish the
 * instant it is glanced at — but showing it for the rest of the day after
 * somebody has read it and opened the show is noise, and noise on a profile is
 * what makes people stop reading the profile.
 *
 * The stamp is a DATE, not a flag: tomorrow is a different memory and has to
 * arrive on its own. A boolean would need clearing by something, and the only
 * thing that could clear it is the date changing — so the date is what is
 * stored. Compared as a plain string because both sides are `YYYY-MM-DD`;
 * nothing here needs to know about time zones beyond the one the phone is in.
 */
export function memoryDismissed(stamp: string | null, today: Date): boolean {
  return !!stamp && stamp === localDayStamp(today);
}

/** `YYYY-MM-DD` in the phone's own zone. `toISOString()` is UTC and would roll
 *  the day over at the wrong moment for most of the world. */
export function localDayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/* ---- off-device backup: the two bits worth testing without a device --------
 * `cloud-backup.ts` reaches for SecureStore, the exporter and the network, so
 * it cannot be loaded in this suite at all. These two are where a mistake is
 * both easy and silent, so they live here instead.
 */

/**
 * Base64 of UTF-8, not of whatever `btoa` makes of a string.
 *
 * `btoa` takes ONE CHARACTER PER BYTE and throws outright on anything past
 * Latin-1 — so a password with an accent, or a handle written in Arabic, is
 * not merely mangled but a crash. This is the same conversion the Worker does
 * in reverse when it reads the backup's info header.
 */
export function utf8ToB64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return globalThis.btoa(bin);
}

/** HTTP Basic, for a user's own WebDAV server. */
export function basicAuth(user: string, pass: string): string {
  return `Basic ${utf8ToB64(`${user}:${pass}`)}`;
}

/**
 * The address of the one file we keep on somebody's own server.
 *
 * People paste a folder URL with or without a trailing slash, and often with
 * several — `https://cloud.example.com/remote.php/dav/files/me/`. Doubling the
 * separator gives a 404 on some servers and a silently different path on
 * others, which is the worst of the two.
 */
export function davFileUrl(base: string, file: string): string {
  return `${base.replace(/\/+$/, '')}/${encodeURIComponent(file)}`;
}

/* ---- the episode rating chart --------------------------------------------
 * A line across a show's episodes, and the whole point is WHERE IT STOPS.
 *
 * An unrated episode is not a zero and it is not the average of its
 * neighbours — it is an absence, and a line drawn straight through it invents
 * a rating nobody gave. So the series is cut into RUNS of consecutive rated
 * episodes, and the gaps between them are left as gaps. A run of one is a lone
 * dot, which is exactly what one rating in a whole season is.
 *
 * Why this is here and not in the component: a chart that quietly connects
 * across a gap looks perfectly fine, so the bug would never be spotted by
 * looking at it. It is testable arithmetic, so it is tested.
 */

/** One episode's place on the x axis, and what it was given. */
export type ChartPoint = {
  /** Position along the whole run of the show, 0-based and gapless. */
  x: number;
  season: number;
  episode: number;
  /** null = never rated. Never 0 — zero is a rating somebody could give. */
  value: number | null;
};

export type ChartSeries = {
  points: ChartPoint[];
  /** Unbroken stretches of rated episodes, as index ranges into `points`. */
  runs: ChartPoint[][];
  /** Where each season starts, for the axis labels. */
  seasonStarts: { season: number; x: number }[];
  rated: number;
  /** The extremes, for the "highest/lowest rated" cards. Null when nothing is
   *  rated, and both are the same episode when exactly one is. */
  best: ChartPoint | null;
  worst: ChartPoint | null;
};

/**
 * Build the series from a show's episode list and whatever was rated.
 *
 * `episodes` must already be in broadcast order; it is the spine, so an
 * episode missing from it cannot appear on the chart even if it was rated —
 * which is correct, because the chart's x axis IS that list.
 */
export function ratingSeries(
  episodes: { season: number; episode: number }[],
  ratingOf: (season: number, episode: number) => number | null,
): ChartSeries {
  const points: ChartPoint[] = episodes.map((e, i) => ({
    x: i,
    season: e.season,
    episode: e.episode,
    value: ratingOf(e.season, e.episode),
  }));

  const runs: ChartPoint[][] = [];
  let current: ChartPoint[] = [];
  for (const p of points) {
    if (p.value == null) {
      if (current.length) runs.push(current);
      current = [];
    } else {
      current.push(p);
    }
  }
  if (current.length) runs.push(current);

  const seasonStarts: { season: number; x: number }[] = [];
  let last: number | null = null;
  for (const p of points) {
    if (p.season !== last) {
      seasonStarts.push({ season: p.season, x: p.x });
      last = p.season;
    }
  }

  let best: ChartPoint | null = null;
  let worst: ChartPoint | null = null;
  for (const p of points) {
    if (p.value == null) continue;
    // FIRST WINS A TIE, deliberately: with a four-point scale most of a
    // library ties, and "the earliest episode you loved" is a stabler answer
    // than whichever one the sort happened to leave on top.
    if (!best || p.value > best.value!) best = p;
    if (!worst || p.value < worst.value!) worst = p;
  }

  return {
    points,
    runs,
    seasonStarts,
    rated: points.filter((p) => p.value != null).length,
    best,
    worst,
  };
}

/**
 * Squeeze a long show onto a chart that is a few hundred points wide.
 *
 * A thousand-episode show — Detective Conan is 1208 — gives every episode a
 * third of a point of width, so the marks land on top of each other and the
 * drawing costs a thousand views to say nothing. Buckets fix both: at most
 * `max` columns, each the MEAN of the ratings inside it.
 *
 * A BUCKET WITH NOTHING RATED STAYS EMPTY rather than averaging to zero,
 * which keeps the gap rule true at every zoom level. Below the limit nothing
 * is touched, so a normal show is exact.
 */
export function bucketSeries(points: ChartPoint[], max: number): ChartPoint[] {
  if (points.length <= max || max < 1) return points;
  const size = Math.ceil(points.length / max);
  const out: ChartPoint[] = [];
  for (let i = 0; i < points.length; i += size) {
    const slice = points.slice(i, i + size);
    const rated = slice.filter((p) => p.value != null);
    const head = slice[0]!;
    out.push({
      x: out.length,
      season: head.season,
      episode: head.episode,
      value: rated.length ? rated.reduce((s, p) => s + p.value!, 0) / rated.length : null,
    });
  }
  return out;
}

/* ---- the ratings grid ------------------------------------------------------
 * Seasons across, episodes down, one cell per episode — the shape every
 * ratings site settles on, and the one that suits a SPARSE library far better
 * than a line does. A line has to invent a rule for the episodes you never
 * rated; a grid just leaves the cell empty, and an empty cell needs no
 * explaining.
 */

export type GridCell = { season: number; episode: number; value: number | null };

export type RatingGrid = {
  seasons: number[];
  /** Rows are episode numbers 1..maxEpisode; a season that ended earlier has
   *  `null` cells at the bottom, which read as "no such episode". */
  rows: number[];
  cell: (season: number, episode: number) => number | null;
  /** The mean of what you rated in each season, or null if you rated none of
   *  it. NEVER an average over unrated episodes treated as zero — that would
   *  punish a season for the parts you have not seen. */
  seasonAverage: Map<number, number | null>;
  rated: number;
};

export function ratingGrid(
  episodes: { season: number; episode: number }[],
  ratingOf: (season: number, episode: number) => number | null,
): RatingGrid {
  const bySeason = new Map<number, number[]>();
  for (const e of episodes) {
    if (!bySeason.has(e.season)) bySeason.set(e.season, []);
    bySeason.get(e.season)!.push(e.episode);
  }
  // Specials last, exactly as every other list in this app orders them.
  const seasons = [...bySeason.keys()].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));

  const values = new Map<string, number>();
  let rated = 0;
  let maxEpisode = 0;
  for (const e of episodes) {
    maxEpisode = Math.max(maxEpisode, e.episode);
    const v = ratingOf(e.season, e.episode);
    if (v != null) {
      values.set(`${e.season}-${e.episode}`, v);
      rated++;
    }
  }

  const seasonAverage = new Map<number, number | null>();
  for (const s of seasons) {
    const got = (bySeason.get(s) ?? [])
      .map((ep) => values.get(`${s}-${ep}`))
      .filter((v): v is number => v != null);
    seasonAverage.set(s, got.length ? got.reduce((a, b) => a + b, 0) / got.length : null);
  }

  const present = new Set(episodes.map((e) => `${e.season}-${e.episode}`));
  return {
    seasons,
    rows: Array.from({ length: maxEpisode }, (_, i) => i + 1),
    // An episode the season does not have and an episode you did not rate are
    // both `null` here; the caller draws the first as absent and the second as
    // an empty cell, using `rows` and the season's own length.
    cell: (season, episode) =>
      present.has(`${season}-${episode}`) ? (values.get(`${season}-${episode}`) ?? null) : null,
    seasonAverage,
    rated,
  };
}

/**
 * Which band a score falls in, for colouring a grid cell.
 *
 * SEVEN BANDS, AND THEY ARE NOT OURS. These are the thresholds the ratings
 * heatmaps everybody has already seen use — blue for the exceptional episode,
 * then dark green, green, yellow, orange, red, and purple for the one that
 * broke the show. Sampled from a real one rather than invented, so a reader
 * arriving from any of those tools reads this grid without being taught it.
 *
 * THE THRESHOLDS ARE ON A TEN-POINT SCALE because that is the scale they came
 * from. This app rates out of five, so `max` maps ours onto theirs — a five
 * here is a ten there, and a one is a two. Returns 0 (worst) to 6 (best) and
 * lets the caller own the palette; this file knows no colours.
 */
const BAND_FLOORS = [5, 6, 7, 8, 9, 9.7];

export function ratingBand(value: number, max = 5): number {
  const outOfTen = (Math.max(0, Math.min(max, value)) / max) * 10;
  let band = 0;
  for (const floor of BAND_FLOORS) {
    if (outOfTen >= floor) band++;
  }
  return band;
}

/**
 * NAMED FIELDS, NOT A BAG OF STRINGS, and that distinction was a bug.
 *
 * The first version stored an unlabelled array and left the reader to guess
 * which entry was the English one. Guessing by "longest Latin string" kept
 * "La Tortue rouge" over "The Red Turtle" — and for a film stored in English
 * with an Arabic original, the same guess would have offered the Arabic. Which
 * name is which is knowable at fetch time, so it is recorded rather than
 * inferred later.
 */
export type AltTitles = {
  en?: string;
  orig?: string;
  loc?: string;
  /** The language `loc` was asked for in (2.0.3). Rows fetched before it was
   *  recorded do not have it, and their `loc` is never displayed. */
  lang?: string;
  /** The film's original language, TMDB's `original_language` (2.0.3). */
  ol?: string;
};

/**
 * Read a stored value, tolerating the older array shape that shipped first.
 * Returns the named fields; unknown shapes give an empty object rather than
 * throwing.
 */
export function parseAltTitles(raw: string | null | undefined): AltTitles {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      // The first version's shape: an unlabelled list. Keep it readable as a
      // last resort rather than discarding it, but it names nothing.
      const first = parsed.find((x): x is string => typeof x === 'string');
      return first ? { orig: first } : {};
    }
    if (parsed && typeof parsed === 'object') return parsed as AltTitles;
    return {};
  } catch {
    return {};
  }
}

/**
 * WHICH OF THE NAMES TO SHOW: the reader's language, then English, then
 * whatever is stored.
 *
 * `name` is the key — the row's primary key and the route parameter — so it is
 * whatever the import or the first match happened to write, which for a film
 * whose TV Time entry carried the original title is the original title. That
 * is how a library ends up listing `\u5929\u4f7f\u306e\u305f\u307e\u3054` and `La Tortue rouge` to a
 * reader who has never read either script.
 *
 * THE READER'S LANGUAGE FIRST (27 Oct 2026, Mahmood). This used to be English
 * only, on the argument that a TV Time library is English throughout and a
 * shelf half-translated is worse than one in one language. It was overruled:
 * an Arabic reader should see the Arabic name when one exists. Two guards keep
 * the localised name honest:
 *
 *   - it is used only when it was fetched IN the reader's language (`lang`).
 *     Somebody who switches the app to English must not keep seeing names in
 *     the language they left, and rows fetched before `lang` was recorded say
 *     nothing about theirs, so they fall through to English.
 *   - TMDB answers a film with no translation by handing back its ORIGINAL
 *     title. A `loc` equal to `orig` is therefore no translation at all —
 *     unless the film really was made in the reader's language (`ol`).
 *
 * DISPLAY ONLY. Nothing here renames a row: `name` is the key that `getMovie`,
 * the route, comments, sync and every list selection use, and rewriting it to
 * suit a setting would break every one of them the moment somebody changed it.
 */
export function displayTitle(name: string, raw: string | null | undefined, locale = 'en'): string {
  const t = parseAltTitles(raw);
  const reader = locale.slice(0, 2).toLowerCase();
  const inReaders = (tag: string | undefined): boolean => !!tag && tag.slice(0, 2).toLowerCase() === reader;
  if (t.loc && inReaders(t.lang) && (t.loc !== t.orig || inReaders(t.ol))) return t.loc;
  return t.en || name;
}

/**
 * The name a stats row prints for a show, or null when nothing can name it.
 *
 * THE LIBRARY ROW FIRST. On 9 Oct Stats → Shows read `9900004` where a title
 * should be: the cards resolved names from the bundled metadata and the demo
 * seed and fell through to the id, never asking the `shows` table — which is
 * where an imported title lives, and the only place it lives for a show
 * TheTVDB has no record of. Callers pass the candidates in the order they
 * trust them, the library row ahead of whatever they read before.
 *
 * A blank is no name, and so is THE ID ITSELF: `ensureShowTracked` writes the
 * id as the name when it has nothing better. Only the exact id is refused — a
 * show really called "24" or "1923" keeps its title, since its id is neither.
 * A null here means the caller DROPS the row. A number is never a title.
 */
export function showNameForStats(id: number, ...candidates: readonly (string | null | undefined)[]): string | null {
  for (const c of candidates) {
    const name = c?.trim();
    if (name && name !== String(id)) return name;
  }
  return null;
}


/** `PUBLISH_MAX_TITLES` on the server. More in one request is a 413. */
export const PUBLISH_CHUNK = 250;

/**
 * A shelf, split into the requests that carry it.
 *
 * ALWAYS AT LEAST ONE, and that is the case worth naming: an empty shelf still
 * has to be SENT, because publishing replaces and an empty send is how a
 * profile's shelf is emptied. Returning no groups for no titles would leave
 * the old shelf standing for ever.
 *
 * The sequence is preserved exactly -- chunk two continues where chunk one
 * stopped -- so the published order is still most-recently-watched first.
 */
/**
 * A SHELF RANK THAT DOES NOT MOVE (2.5.4).
 *
 * The rank used to be the position: 0, 1, 2… Watching one episode moved that
 * show to 0 and shifted every show above it, so every publish rewrote most of
 * the shelf on the server — ~535K of ~640K rows written on 5 Dec 2026. This is
 * the same order derived from WHEN instead of WHERE: newer is smaller, and a
 * tie on the same second goes to the larger `tiebreak` (episodes watched, the
 * tab's own second key). Watching one title changes that title's rank only.
 *
 * POSITIVE, and below 2^53: the server's `numberOrNull` refuses negatives, and
 * a server that has not been updated yet still orders these correctly with
 * the `ORDER BY rank` it already has. No date (a show added, never watched)
 * sorts after every dated one, as on the tab.
 */
const RANK_END_SECONDS = 4102444800; // 2100-01-01
/** The app stores 'YYYY-MM-DD HH:MM:SS' (UTC, no zone). Hermes does not
 *  promise to parse that, and a NaN here would give every title the same rank
 *  and sort the shelf by name — so it is made ISO first. */
function asUtcIso(v: string): string {
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const s = t.replace(' ', 'T');
  return /([zZ]|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`;
}
export function recencyRank(iso: string | null | undefined, tiebreak = 0): number {
  const ms = iso ? Date.parse(asUtcIso(iso)) : NaN;
  const secs = Number.isFinite(ms) ? Math.min(Math.max(Math.floor(ms / 1000), 0), RANK_END_SECONDS) : 0;
  const tie = Math.min(Math.max(Math.floor(tiebreak), 0), 9999);
  return (RANK_END_SECONDS - secs) * 10000 + (9999 - tie);
}

export function publishChunks<T>(titles: readonly T[]): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < Math.max(1, titles.length); i += PUBLISH_CHUNK) {
    groups.push(titles.slice(i, i + PUBLISH_CHUNK));
  }
  return groups;
}

/**
 * A cheap, stable stamp of which friend list a reconcile ran against, and for
 * WHICH ACCOUNT — see community-seed's `maybeReconcileFriends`.
 */
export function friendsFingerprint(profileId: string | null, own: number | null, ids: readonly number[]): string {
  let h = 2166136261;
  for (const id of ids) {
    h ^= id;
    h = Math.imul(h, 16777619);
  }
  /*
   * THE ACCOUNT IS PART OF WHAT WAS DONE. Without it this is the same bug as the
   * three in CLAUDE.md: a stamp that records the shape of the library but not
   * the profile it was sent for, so a sign-in as somebody else — or a stamp
   * written by an older build that marked a no-op done — matched for ever and
   * the new profile never told the server its TV Time id. On 29 Sep, 45 of 59
   * importers had none. Adding it also makes every old stamp stale, so each
   * member reconciles once more.
   */
  return `${profileId ?? ''}|${own ?? 0}:${ids.length}:${(h >>> 0).toString(36)}`;
}

/**
 * The same title on the shared board (CommsUni), which only knows TVDB ids:
 * an episode by its show plus season and episode, a show by its own id, a film
 * by the TVDB id its screen passes. Anything else has no board, and a wrong
 * guess would show a different title's comments under this one.
 */
export type BoardRef =
  | { type: 'episode'; id: number; season: number; episode: number }
  | { type: 'show' | 'movie'; id: number };

export function boardTargetFor(
  t: { source: string; key: string; season?: number | null; episode?: number | null },
  tvdbMovie: number | null,
): BoardRef | null {
  if (t.source === 'tvdb' && /^\d+$/.test(t.key)) {
    const id = Number(t.key);
    if (t.season != null && t.episode != null) return { type: 'episode', id, season: t.season, episode: t.episode };
    if (t.season == null && t.episode == null) return { type: 'show', id };
    return null;
  }
  return tvdbMovie && tvdbMovie > 0 ? { type: 'movie', id: tvdbMovie } : null;
}

/**
 * When a film was last watched, for "Last watched": the first watch or the
 * latest rewatch, whichever is later. Imported dates are `YYYY-MM-DD HH:MM:SS`
 * and in-app ones ISO, so both are compared in one shape.
 */
export function lastWatchedKey(m: { watchedAt: string | null; lastRewatchAt?: string | null; addedAt?: string | null }): string {
  const norm = (v: string | null | undefined) => (v ? v.replace(' ', 'T') : '');
  const a = norm(m.watchedAt);
  const b = norm(m.lastRewatchAt);
  return (a > b ? a : b) || norm(m.addedAt);
}

/** Backup to OpenTV is the decision to sync; sync is never on without it. */
export function syncShouldTurnOn(backupTo: string | null | undefined, syncOn: boolean): boolean {
  return backupTo === 'opentv' && !syncOn;
}

/**
 * And the other way round: a device with Sync on and no backup was signed in on
 * an account that turned Cloud Backup on ELSEWHERE — the switch is per device,
 * so @test's tablet synced for days while its backup sat two days old (4 Oct).
 * Turning backup off turns Sync off on that device, so this never overrides a
 * no. Only where the upload can land — Plus, or a server of their own
 * (`cloudStorageAllowed`): without that it fails and the profile says "failing".
 */
export function backupShouldTurnOn(backupTo: string | null | undefined, syncOn: boolean, allowed: boolean): boolean {
  return syncOn && allowed && !backupTo;
}

/* ── Stremio ─────────────────────────────────────────────────────────────── */

/** "tt0903747:2:5" → Breaking Bad S2E5. Anything else (a film id, a bad row) is null. */
export function parseStremioVideoId(id: string): { imdb: string; season: number; episode: number } | null {
  const m = /^(tt\d+):(\d+):(\d+)$/.exec(id);
  return m ? { imdb: m[1]!, season: Number(m[2]), episode: Number(m[3]) } : null;
}

/**
 * The order Stremio numbers a series' episodes in — season, then episode, then
 * release date — copied from `LibraryItemState::watched_bitfield` in
 * stremio-core. The watched bitfield is a list of bits in exactly this order,
 * so any other order ticks the wrong episodes.
 */
export function stremioVideoOrder(
  videos: readonly { id: string; season?: number | null; episode?: number | null; released?: string | null }[],
): string[] {
  const n = (v: number | null | undefined) => (v == null ? -Infinity : v);
  const r = (v: string | null | undefined) => (v ? Date.parse(v) || -Infinity : -Infinity);
  return [...videos]
    .sort((a, b) => n(a.season) - n(b.season) || n(a.episode) - n(b.episode) || r(a.released) - r(b.released))
    .map((v) => v.id);
}

function base64Bytes(s: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let o = 0;
  for (const ch of clean) {
    acc = (acc << 6) | alphabet.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, o);
}

/**
 * Which episodes a Stremio library item says are watched.
 *
 * THE FORMAT, from stremio-watched-bitfield: `anchorVideo:anchorLength:data`,
 * where `data` is base64 of zlib of a byte array, one bit per episode in
 * `stremioVideoOrder`, least significant bit first. The anchor is the last
 * watched episode and how many episodes long the list was when it was written:
 * if episodes were added before it since, the bits are shifted by the
 * difference, exactly as `construct_with_videos` does. An anchor that is no
 * longer in the list means nothing can be trusted, so nothing is returned.
 */
export function decodeStremioWatched(field: string, orderedIds: readonly string[], inflate: (b: Uint8Array) => Uint8Array): Set<string> {
  const out = new Set<string>();
  const parts = field.split(':');
  if (parts.length < 3) return out;
  const data = parts.pop()!;
  const anchorLength = Number(parts.pop());
  const anchor = parts.join(':');
  const anchorIdx = orderedIds.indexOf(anchor);
  if (anchorIdx < 0 || !Number.isFinite(anchorLength)) return out;
  let bytes: Uint8Array;
  try {
    bytes = inflate(base64Bytes(data));
  } catch {
    return out;
  }
  const offset = anchorLength - anchorIdx - 1;
  const bit = (i: number) => i >= 0 && i < bytes.length * 8 && ((bytes[i >> 3]! >> (i & 7)) & 1) === 1;
  orderedIds.forEach((id, i) => {
    if (bit(i + offset)) out.add(id);
  });
  return out;
}

/**
 * A CommsUni archive name as people should read it. Archived TV Time authors are
 * anonymised to "late_diary::3it1p" or "Hidden Constellation~21ukh": the tail
 * only tells two identical names apart, and on a card it reads as noise.
 */
export function sharedAuthorName(name: string | null | undefined): string {
  const n = (name ?? '').replace(/(::|~)[a-z0-9]{3,8}$/i, '').trim();
  return n || '—';
}

/* ── banner frame ──────────────────────────────────────────────────────── */

/**
 * How the banner is drawn. x/y: focal point 0–1; zoom 1–3; size: the banner's
 * height as a fraction of its width, set by dragging its edge (0 = normal);
 * bg: the picture flows on under the page; fade: its bottom melts into the
 * page instead of ending on an edge; strength: how much of the banner's dark
 * veil and theme tint lies over the picture (0 = none). size and bg are Plus. Mirrors the server's `validateCoverFrame`.
 */
export type CoverFrame = {
  x: number;
  y: number;
  zoom: number;
  size: number;
  bg: boolean;
  fade: boolean;
  strength: number;
  /** The overlay's colour, "#rrggbb"; null = automatic (dark veil + theme tint). */
  tint: string | null;
};

export const CENTRE_FRAME: CoverFrame = { x: 0.5, y: 0.5, zoom: 1, size: 0, bg: false, fade: false, strength: 1, tint: null };

/** Anything malformed is the centre. The old 4-field "…,tall" reads as size 1. */
export function parseCoverFrame(raw: string | null | undefined): CoverFrame {
  const parts = (raw ?? '').split(',');
  const hex = parts.length > 7 ? parts[7]!.toLowerCase() : '0';
  const tint = /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
  const p = parts.slice(0, 7).map(Number);
  if (parts.length < 4 || parts.length > 8 || !p.every(Number.isFinite)) return CENTRE_FRAME;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const size = p[3]! === 0 ? 0 : clamp(p[3]!, 0.3, 2);
  return { x: clamp(p[0]!, 0, 1), y: clamp(p[1]!, 0, 1), zoom: clamp(p[2]!, 1, 3), size, bg: p[4] === 1, fade: p[5] === 1, strength: p.length > 6 ? clamp(p[6]!, 0, 1) : 1, tint };
}

export function coverFrameString(f: CoverFrame): string {
  return `${f.x.toFixed(3)},${f.y.toFixed(3)},${f.zoom.toFixed(2)},${f.size === 0 ? 0 : f.size.toFixed(3)},${f.bg ? 1 : 0},${f.fade ? 1 : 0},${f.strength.toFixed(2)},${f.tint ? f.tint.slice(1).toLowerCase() : 0}`;
}

/** A GIF banner — a saved `.gif` file or a GIF URL (GIPHY's carry `.gif` too). */
export function isGifCover(uri: string | null | undefined): boolean {
  return !!uri && /\.gif(\?|#|$)/i.test(uri);
}

/** The tallest a banner may be dragged, as a fraction of its width. */
export const BANNER_MAX_SIZE = 1.6;

/**
 * The banner's full height under the status bar: the layout's normal height,
 * or the height its owner dragged it to — never shorter than normal, which is
 * what the name and picture are laid out to fit in.
 */
/** The profile picture's diameter. 58 beside the name (classic); 84 centred
 *  above it, and 112 once the page is wide (the open iPhone Duo, an iPad),
 *  where 84 sat small in the middle of a 600pt+ banner. */
export function profileAvatarSize(layout: 'classic' | 'cards' | 'poster', width: number): number {
  if (layout === 'classic') return 58;
  return width >= COMMENTS_SPLIT_MIN_W ? 112 : 84;
}

export function bannerHeight(layout: 'classic' | 'cards' | 'poster', size: number, width: number): number {
  // a bigger centred avatar takes its extra height from the banner, not the name
  const normal = layout !== 'classic' ? 252 + profileAvatarSize(layout, width) - 84 : 196;
  return size > 0 ? Math.max(normal, Math.round(Math.min(size, BANNER_MAX_SIZE) * width)) : normal;
}

/**
 * The banner's geometry: the picture's drawn size at a zoom, and how far its
 * focal point can go before an edge of the box would show empty. The same
 * numbers for the drawing (`BannerImage`) and the finger (`cover-adjust`), so
 * the picture moves exactly with the finger and stops at its edges — a frame
 * outside this range is a drag that moves nothing.
 */
export function bannerGeometry(box: { w: number; h: number }, ratio: number, zoom: number) {
  const baseW = Math.max(box.w, box.h * ratio);
  const w = baseW * zoom;
  const h = (baseW / ratio) * zoom;
  const xHalf = w > box.w ? box.w / (2 * w) : 0.5;
  const yHalf = h > box.h ? box.h / (2 * h) : 0.5;
  return { baseW, baseH: baseW / ratio, w, h, xMin: xHalf, xMax: 1 - xHalf, yMin: yHalf, yMax: 1 - yHalf };
}


/* ── blurhash → pixels ────────────────────────────────────────────────────
 *
 * A theme from ANY picture, a GIF included. expo-image can make a blurhash of
 * whatever it can draw (`Image.generateBlurhashAsync`), and a blurhash decodes
 * to a small grid of real colours — exactly what `dominantAccent` reads. So a
 * GIF somebody uploads themes their profile without a GIF decoder in the app.
 * The standard decoder (woltapp/blurhash), RGBA out.
 */
const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';

function decode83(s: string): number {
  let v = 0;
  for (const c of s) v = v * 83 + B83.indexOf(c);
  return v;
}

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(c <= 0.0031308 ? c * 12.92 * 255 : (1.055 * c ** (1 / 2.4) - 0.055) * 255);
};

/** Null for anything that is not a well-formed blurhash. */
export function decodeBlurhash(hash: string, width: number, height: number): Uint8ClampedArray | null {
  if (!hash || hash.length < 6) return null;
  const size = decode83(hash[0]!);
  const ny = Math.floor(size / 9) + 1;
  const nx = (size % 9) + 1;
  if (hash.length !== 4 + 2 * nx * ny) return null;
  const max = (decode83(hash[1]!) + 1) / 166;
  const colors: [number, number, number][] = [];
  const dc = decode83(hash.slice(2, 6));
  colors.push([toLinear(dc >> 16), toLinear((dc >> 8) & 255), toLinear(dc & 255)]);
  const signPow = (v: number) => Math.sign(v) * Math.abs(v) ** 2;
  for (let i = 1; i < nx * ny; i++) {
    const v = decode83(hash.slice(4 + i * 2, 6 + i * 2));
    colors.push([
      signPow((Math.floor(v / 361) - 9) / 9) * max,
      signPow(((Math.floor(v / 19) % 19) - 9) / 9) * max,
      signPow(((v % 19) - 9) / 9) * max,
    ]);
  }
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const basis = Math.cos((Math.PI * x * i) / width) * Math.cos((Math.PI * y * j) / height);
          const c = colors[i + j * nx]!;
          r += c[0] * basis;
          g += c[1] * basis;
          b += c[2] * basis;
        }
      }
      const p = 4 * (x + y * width);
      out[p] = toSrgb(r);
      out[p + 1] = toSrgb(g);
      out[p + 2] = toSrgb(b);
      out[p + 3] = 255;
    }
  }
  return out;
}

/**
 * The opacity of a fade at t (0 = untouched picture, 1 = fully the page).
 * SMOOTHERSTEP, not linear or squared: both of those have a visible start or
 * end — a linear ramp stops abruptly at full colour, a squared one starts
 * invisibly and then lands hard. Smootherstep has zero slope and zero
 * curvature at both ends, so there is no edge anywhere to see ("easing
 * gradients", the standard fix for banding at a gradient's ends).
 */
export function smootherstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Where a notification may open in the app — the same closed list the server
 * keeps (`backend/src/push.ts`), so a push can point only at screens that
 * exist and never at anything else.
 */
export const MESSAGE_ROUTES = ['/cloud-backup', '/paywall', '/join', '/settings', '/sign-in?next=/cloud-backup', '/support', '/profile'] as const;


/**
 * TVDB SEARCH HITS, NAMED AND ORDERED FOR THE READER (8 Oct).
 *
 * `/search` names a show by its ORIGINAL title — Attack on Titan came back as
 * 進撃の巨人 to an English reader — and puts spin-offs and shorts above the
 * show itself. The hit already carries `translations` (lang → name), so the
 * reader's language is used, then English, then the original; and a hit whose
 * shown name IS what was typed comes first, then ones that start with it, the
 * rest in TVDB's own order.
 */
export function tvdbHitName(
  hit: { name?: string; translations?: Record<string, string> | null },
  lang: string,
): string {
  const tr = hit.translations ?? {};
  return tr[lang] || tr[TVDB_NEAR[lang] ?? ''] || tr.eng || hit.name || '';
}

/**
 * TheTVDB's `nameTranslations` (from `meta=translations`) as the
 * language → name record `tvdbHitName` reads: the first non-alias name per
 * language. Trending hands back the ORIGINAL title — 薬屋のひとりごと, not
 * The Apothecary Diaries — so the feed asks for these and names a card the way
 * search already does (22 Oct).
 */
export function tvdbNameRecord(
  list: readonly { language?: string | null; name?: string | null; isAlias?: boolean | null }[] | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const x of list ?? []) {
    if (x.isAlias || !x.language || !x.name || out[x.language]) continue;
    out[x.language] = x.name;
  }
  return out;
}

/**
 * PLUS FROM TWO ANSWERS, AND A "NO" WAITS FOR BOTH (22 Oct). The store
 * (RevenueCat) usually answers before the server's `/v1/me`, so a person given
 * Plus from the dashboard heard the store's "nothing bought" first: Plus went
 * off, the Plus app icon was reset (iOS's "You have changed the icon" alert),
 * and it came back a second later. Granting stays on sight; revoking now needs
 * the server's answer too — unless there is no server to ask (signed out, or
 * a self-hosted server, which never grants).
 *  true = Plus, false = not Plus, null = keep what the phone has until more is known.
 */
export function plusDecision(store: boolean | null, server: boolean | null, serverCanGrant: boolean): boolean | null {
  if (store === true || server === true) return true;
  if (store === false && (server === false || !serverCanGrant)) return false;
  return null;
}

export function rankByQuery<T>(items: T[], query: string, nameOf: (t: T) => string): T[] {
  const q = query.trim().toLowerCase();
  const score = (t: T): number => {
    const n = nameOf(t).toLowerCase();
    return n === q ? 0 : n.startsWith(q) ? 1 : 2;
  };
  return items.map((t, i) => ({ t, i, s: score(t) })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.t);
}


/**
 * Who filled the library, from the `libraryOwner` meta value.
 *
 * A MISSING VALUE IS NOT THE DEMO when there is no demo. Public builds ship the
 * seed empty, yet a missing key used to answer 'seed' — and a real member (l8x,
 * Oct 2026) whose phone had no key was treated as a persona's library: never
 * published, never cloud-backed-up, and every import or restore REPLACED their
 * library instead of merging into it. 'fresh' is the safe reading: it merges,
 * publishes and backs up, and never triggers a repair re-import of a ZIP that
 * may not exist.
 */
export function libraryOwnerFrom(value: string | null | undefined, seedShipped: boolean): 'seed' | 'imported' | 'fresh' {
  if (value === 'imported' || value === 'fresh') return value;
  return seedShipped ? 'seed' : 'fresh';
}

/**
 * A list show with no real name: blank, or its own TheTVDB id standing in for
 * one (a show the library never held got `String(tvdbId)` as its name). The id
 * was published as the title too, so a profile drew a "7" card for Naruto.
 */
export const namelessListShow = (it: { kind: string; tvdbId?: number | null; name: string }): boolean =>
  it.kind === 'show' && !!it.tvdbId && (!it.name.trim() || it.name.trim() === String(it.tvdbId));

// ── Live room (2.0.0, DESIGN-community §3; the server's API.md) ─────────────

/**
 * The twelve faces, in `EMOTION_NAMES` order — the same glyphs the episode
 * page's feelings grid draws, so a tap in the room and a tap on the page look
 * like the one control they are.
 */
export const EMOTION_FACES: readonly string[] = ['😯', '😤', '😭', '🤔', '🥹', '😆', '😱', '😑', '😌', '🤩', '🙃', '😬'];

/** 48 hours from midnight UTC on the air date (D17). The server's own number. */
export const ROOM_HOURS = 48;

/**
 * A YYYY-MM-DD that names a day that exists. The regex alone accepts
 * 2026-02-31; the server refuses that key (`parseRoomKey`), so asking for it
 * would be a request that can only answer 400.
 */
function realDay(air: string): boolean {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(air)) return false;
  const d = new Date(`${air}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === air;
}

/**
 * When an episode's room is open — `roomWindow` in backend/src/rooms.ts, line
 * for line, so the phone never shows a pill the server would answer
 * `room_closed` to, nor hides one it would let in. Null for an air date the
 * server would not accept as a key.
 */
export function roomWindow(air: string, nowMs: number): { open: boolean; opensAt: number; closesAt: number } | null {
  if (!realDay(air)) return null;
  const opensAt = Date.parse(`${air}T00:00:00.000Z`);
  const closesAt = opensAt + ROOM_HOURS * 3600_000;
  return { open: nowMs >= opensAt && nowMs < closesAt, opensAt, closesAt };
}

/**
 * `tvdb:<id>:<season>:<episode>:<air>` — every phone derives the same string
 * from its own metadata, so there is no registry and no lookup. Null wherever
 * the server's regex would refuse it: no air date, no room, no request.
 */
export function roomKey(tvdbId: number, season: number, episode: number, air: string | null | undefined): string | null {
  if (!air || !realDay(air)) return null;
  const ok =
    Number.isInteger(tvdbId) && tvdbId >= 1 && tvdbId < 1e10 &&
    Number.isInteger(season) && season >= 0 && season <= 9999 &&
    Number.isInteger(episode) && episode >= 0 && episode <= 99999;
  return ok ? `tvdb:${tvdbId}:${season}:${episode}:${air}` : null;
}

/** The episode a key names, for the sheet's header — the key is the only thing the route carries. */
export function parseRoomKey(key: string): { tvdbId: number; season: number; episode: number; air: string } | null {
  const m = /^tvdb:([1-9][0-9]{0,9}):([0-9]{1,4}):([0-9]{1,5}):([0-9]{4}-[0-9]{2}-[0-9]{2})$/.exec(key);
  if (!m || !realDay(m[4]!)) return null;
  return { tvdbId: Number(m[1]), season: Number(m[2]), episode: Number(m[3]), air: m[4]! };
}

/** Reconnect waits: 1, 2, 4, 8, 16, then 30 s for as long as the sheet stays open. */
export function roomBackoffMs(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, Math.min(attempt, 5)));
}

export type RoomShell = { id: string; handle: string; display_name: string | null; avatar_key: string | null };
export type RoomReaction = { who: RoomShell; emotion: EmotionName; at: string };
export type RoomMessage =
  | { t: 'hello'; watching: number; faces: RoomShell[]; recent: RoomReaction[] }
  | { t: 'presence'; watching: number; faces: RoomShell[] }
  | { t: 'react'; who: RoomShell; emotion: EmotionName; at: string }
  | { t: 'pong' }
  | { t: 'error'; code: string };
/** What the sheet draws. Oldest reaction first, the order the server sends `recent` in. */
export type RoomView = { watching: number; faces: RoomShell[]; stream: RoomReaction[] };

export const EMPTY_ROOM: RoomView = { watching: 0, faces: [], stream: [] };

/**
 * How many reactions the sheet holds. The server keeps 50 for late joiners; a
 * phone left open through a premiere would otherwise grow a list without end.
 */
export const ROOM_STREAM_MAX = 200;

const asShell = (v: unknown): RoomShell | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.handle !== 'string') return null;
  return {
    id: o.id,
    handle: o.handle,
    display_name: typeof o.display_name === 'string' ? o.display_name : null,
    avatar_key: typeof o.avatar_key === 'string' ? o.avatar_key : null,
  };
};

const asReaction = (v: unknown): RoomReaction | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const who = asShell(o.who);
  const emotion = (EMOTION_NAMES as readonly unknown[]).includes(o.emotion) ? (o.emotion as EmotionName) : null;
  if (!who || !emotion || typeof o.at !== 'string') return null;
  return { who, emotion, at: o.at };
};

const shells = (v: unknown): RoomShell[] =>
  Array.isArray(v) ? v.map(asShell).filter((s): s is RoomShell => s != null) : [];

const nonNegative = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/**
 * One text frame, read defensively: a frame this build does not understand
 * (a newer server, a proxy's error page) is null and is ignored, never a throw
 * inside the socket's handler.
 */
export function parseRoomMessage(raw: unknown): RoomMessage | null {
  if (typeof raw !== 'string') return null;
  let o: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return null;
    o = v as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (o.t) {
    case 'hello':
      return {
        t: 'hello',
        watching: nonNegative(o.watching),
        faces: shells(o.faces),
        recent: Array.isArray(o.recent) ? o.recent.map(asReaction).filter((r): r is RoomReaction => r != null) : [],
      };
    case 'presence':
      return { t: 'presence', watching: nonNegative(o.watching), faces: shells(o.faces) };
    case 'react': {
      const r = asReaction(o);
      return r ? { t: 'react', ...r } : null;
    }
    case 'pong':
      return { t: 'pong' };
    case 'error':
      return { t: 'error', code: typeof o.code === 'string' ? o.code : 'unknown' };
    default:
      return null;
  }
}

/**
 * The sheet's state after one message.
 *
 * `hello` REPLACES EVERYTHING, and that is what makes a reconnect safe: the
 * server resends presence and its last 50 on every (re)connect, so appending
 * them would show each reaction once per dropped connection. `presence`
 * replaces the count and the faces; `react` appends. `pong` and `error`
 * change nothing (a `rate_limited` is a tap inside the second, already
 * debounced away).
 */
export function foldRoom(view: RoomView, msg: RoomMessage): RoomView {
  switch (msg.t) {
    case 'hello':
      return { watching: msg.watching, faces: msg.faces, stream: msg.recent.slice(-ROOM_STREAM_MAX) };
    case 'presence':
      return { ...view, watching: msg.watching, faces: msg.faces };
    case 'react':
      return { ...view, stream: [...view.stream, { who: msg.who, emotion: msg.emotion, at: msg.at }].slice(-ROOM_STREAM_MAX) };
    default:
      return view;
  }
}

/**
 * Somebody just blocked, gone from this phone's room at once. The server only
 * applies a block at the door, so the socket is reopened as well; this is the
 * part that cannot wait for it.
 */
export function roomWithout(view: RoomView, profileId: string): RoomView {
  return {
    watching: view.watching,
    faces: view.faces.filter((f) => f.id !== profileId),
    stream: view.stream.filter((r) => r.who.id !== profileId),
  };
}

/**
 * A label with its emoji taken out, for a screen reader.
 *
 * "📺 TV time" is read "television, TV time" by VoiceOver: the emoji is a
 * picture on the card and a word in the ear, and the word is noise in front of
 * every stat (VoiceOver audit, 14 Oct). The emoji stays on screen; only what
 * is SPOKEN loses it.
 *
 * Code-point ranges rather than `\p{Extended_Pictographic}`, so it cannot
 * depend on which Unicode tables the JS engine shipped with. The ranges are
 * the pictograph blocks plus the variation selector and the joiner that glue
 * emoji sequences together; letters in every script the app ships are outside
 * them.
 */
export function withoutEmoji(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The `showEnums.<group>` key for a TheTVDB/TMDB status or genre: its letters
 *  alone, lower-cased ("Sci-Fi & Fantasy" → `scififantasy`). The two databases
 *  word the same state differently — TheTVDB "Continuing", TMDB "Returning
 *  Series" — and TV Time said "Returning", so those share one key. */
export function showEnumKey(group: 'status' | 'genre', raw: string): string {
  const slug = raw.toLowerCase().replace(/[^a-z]/g, '');
  return group === 'status' ? (STATUS_ALIAS[slug] ?? slug) : slug;
}
const STATUS_ALIAS: Record<string, string> = { continuing: 'returning', returningseries: 'returning', cancelled: 'canceled' };

/**
 * Which character-vote rollup a vote belongs to: an episode's, or (a film, no
 * season or episode) the target's own. Must match how the screens read it, or
 * a vote refreshes a cache entry nobody looks at.
 */
export function characterWhere(
  season: number | null | undefined,
  episode: number | null | undefined,
): { season: number; episode: number } | undefined {
  return season != null && episode != null ? { season, episode } : undefined;
}

/**
 * How the Watch List is ordered. 'recent' is the list as it has always been —
 * WATCH NEXT, then HAVEN'T WATCHED FOR A WHILE, then not started — and stays
 * the default; the other two flatten it into one list.
 */
export type WatchListSort = 'recent' | 'releaseDate' | 'releaseDateNewest' | 'mostBehind' | 'random';

/** Asked for by Elodie (Le Sérigraphe, 15 Oct 2026): newest first, and random. */
export const WATCH_LIST_SORTS: readonly WatchListSort[] = ['recent', 'releaseDate', 'releaseDateNewest', 'mostBehind', 'random'];

export function validWatchListSort(v: string | null | undefined): WatchListSort {
  return (WATCH_LIST_SORTS as readonly string[]).includes(v ?? '') ? (v as WatchListSort) : 'recent';
}

/** What a card already knows about itself, which is all the sort may use. */
export type WatchListEntry = {
  name: string;
  lastWatchedAt: string | null;
  /** any episode watched, ever — a show never started always goes last */
  started: boolean;
  /** air date of the episode the card SHOWS; null when nobody knows it */
  nextAir: string | null;
  /** the "+140" on the card; null when there is no metadata to count from */
  left: number | null;
};

/**
 * One flat list for the two non-default sorts.
 *
 * NOT STARTED GOES LAST WHATEVER THE SORT. A show you followed and never began
 * is "140 behind" by arithmetic, and putting it above the show you are three
 * episodes into answers a question nobody asked.
 *
 * UNKNOWN IS LAST, NEVER ZERO. A card with no air date or no count yet has not
 * been measured; sorting it as the oldest or the least behind would claim
 * something the metadata never said. Ties fall back to recency (most behind) or
 * the show's name (release date; Z–A when newest first), so the order never
 * shuffles between visits.
 */
export function sortWatchList<T extends WatchListEntry>(
  items: readonly T[],
  sort: Exclude<WatchListSort, 'recent'>,
  /**
   * RANDOM IS A SHUFFLE YOU ASKED FOR, NOT ONE PER RENDER. The order comes from
   * hashing each name with this seed, so it holds still while you scroll and
   * mark episodes, and changes only when the caller picks a new seed (choosing
   * Random again).
   */
  seed = 0,
): T[] {
  const recent = (a: T, b: T) => (b.lastWatchedAt ?? '').localeCompare(a.lastWatchedAt ?? '');
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  const hash = (name: string) => {
    let h = (seed ^ 0x811c9dc5) >>> 0;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
    return h;
  };
  // Newest first is the whole order reversed, ties included (A–Z oldest
  // first, Z–A newest first); the undated tail stays A–Z either way.
  const byDate = (dir: 1 | -1) => (a: T, b: T) =>
    (a.nextAir == null ? 1 : 0) - (b.nextAir == null ? 1 : 0) ||
    dir * (a.nextAir ?? '').localeCompare(b.nextAir ?? '') ||
    (a.nextAir == null ? 1 : dir) * byName(a, b);
  const cmp =
    sort === 'releaseDate'
      ? byDate(1)
      : sort === 'releaseDateNewest'
      ? byDate(-1)
      : sort === 'random'
      ? (a: T, b: T) => hash(a.name) - hash(b.name) || byName(a, b)
      : (a: T, b: T) =>
          (a.left == null ? 1 : 0) - (b.left == null ? 1 : 0) ||
          (b.left ?? 0) - (a.left ?? 0) ||
          recent(a, b) ||
          byName(a, b);
  return [...items].sort((a, b) => (a.started ? 0 : 1) - (b.started ? 0 : 1) || cmp(a, b));
}

/**
 * A show's seasons with their watched counts — `getSeasons` runs it; here so a
 * test can run it against real SQLite.
 *
 * EPISODE 0 IS NOT COUNTED. TV Time exports carry the odd "S04E00" (Attack on
 * Titan has one), which no catalogue lists and no episode row draws — so it
 * made "31 of 30 watched" and could tick a season complete one episode early.
 * The watch row itself is kept; it just isn't an episode of the season.
 */
export const SEASONS_SQL = `SELECT season, COUNT(DISTINCT CASE WHEN episode > 0 THEN episode END) AS watched, MAX(watchedAt) AS lastWatchedAt
     FROM watches WHERE showId = ? GROUP BY season ORDER BY season`;

/**
 * WHICH SHOW ROWS NEED A NAME, as SQL — `getShowsMissingName` runs it, and it
 * lives here so a test can run it against real SQLite (db.ts needs expo-sqlite).
 *
 * Blank, OR the show's own TheTVDB id and nothing else. The second is what a
 * row looks like when an id was written where a name should have been (seen as
 * "78857"); it drew as a number everywhere and the blank-only check never
 * offered it for repair. Equality with THIS row's id, never "looks numeric",
 * so "1899" or "1923" — real titles — are left alone.
 */
export const SHOW_NAME_MISSING_WHERE =
  "(name IS NULL OR TRIM(name) = '' OR TRIM(name) = CAST(tvdbId AS TEXT)) AND COALESCE(nameTried, 0) = 0";

// ── the bell ─────────────────────────────────────────────────────────────────

type InboxEvent = { kind: string; subject_id: string | null; created_at: string; actor: { id: string } | null };

/** One line in the bell: the newest event, and how many other people did the same. */
export type InboxGroup<T> = { lead: T; others: number };

const INBOX_GROUP_MS = 7 * 86_400_000;

/**
 * FIVE LIKES ON ONE COMMENT ARE ONE LINE. Likes, replies and comments group on
 * what they were about; follows group by day. Everything else stands alone: a
 * follow request is something to answer and a message is meant to be read. A
 * group stops at a week, so last year's likes do not lift an old comment back
 * to the top. Expects newest first and keeps that order.
 */
export function groupInbox<T extends InboxEvent>(items: readonly T[]): InboxGroup<T>[] {
  const out: (InboxGroup<T> & { people: Set<string> })[] = [];
  const open = new Map<string, InboxGroup<T> & { people: Set<string> }>();
  for (const n of items) {
    const key =
      n.kind === 'follow'
        ? `follow:${n.created_at.slice(0, 10)}`
        : (n.kind === 'like' || n.kind === 'reply' || n.kind === 'comment') && n.subject_id != null
          ? `${n.kind}:${n.subject_id}`
          : null;
    const g = key != null ? open.get(key) : undefined;
    if (g && Date.parse(g.lead.created_at) - Date.parse(n.created_at) < INBOX_GROUP_MS) {
      const who = n.actor?.id ?? `gone:${g.people.size}`;
      if (!g.people.has(who)) {
        g.people.add(who);
        g.others++;
      }
      continue;
    }
    const fresh = { lead: n, others: 0, people: new Set(n.actor ? [n.actor.id] : []) };
    out.push(fresh);
    if (key != null) open.set(key, fresh);
  }
  return out.map(({ lead, others }) => ({ lead, others }));
}

export type InboxSection = 'today' | 'week' | 'earlier';

/** Which heading a date falls under. A dateless archive row is 'earlier'. */
export function inboxSection(iso: string, nowMs: number): InboxSection {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return 'earlier';
  const midnight = new Date(nowMs);
  midnight.setHours(0, 0, 0, 0);
  if (at >= midnight.getTime()) return 'today';
  return nowMs - at < INBOX_GROUP_MS ? 'week' : 'earlier';
}

/** One month as calendar weeks, Monday first: null is a square before the 1st or
 *  after the last day. `month` is YYYY-MM. */
export function monthWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** A film's title with everything two spellings differ by removed: case, accents
 *  and vowel signs, invisible joiners, punctuation and spaces. Only for comparing. */
function filmTitleKey(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Is `name` one of the titles TMDB knows this film by? A film's titles in every
 *  language are the only proof that "क्‍वीन" and "Queen" are one film. */
export function isTitleOfFilm(name: string, titles: readonly (string | null | undefined)[]): boolean {
  const want = filmTitleKey(name);
  return want !== '' && titles.some((x) => x != null && filmTitleKey(x) === want);
}

/**
 * Which search results get the ✓: each library row is ticked on ONE result.
 * A result holding the row by its exact tvdbId owns it; otherwise the first
 * (best-ranked) match does. Without this, two series both called "Casino"
 * were both ticked after adding one (Raul, 4 Nov).
 */
export function oneTickPerRow(
  hits: readonly { key: string; tvdbId?: number | null; hit: { showId: number } | { movie: string } | null }[],
): Set<string> {
  const rowOf = (h: (typeof hits)[number]['hit']) => (h == null ? null : 'movie' in h ? `m:${h.movie}` : `s:${h.showId}`);
  const owner = new Map<string, string>();
  for (const { key, tvdbId, hit } of hits) if (hit && 'showId' in hit && tvdbId === hit.showId) owner.set(rowOf(hit)!, key);
  const ticked = new Set<string>();
  for (const { key, hit } of hits) {
    const row = rowOf(hit);
    if (row && !owner.has(row)) owner.set(row, key);
    if (row && owner.get(row) === key) ticked.add(key);
  }
  return ticked;
}

/**
 * NEW EPISODES SINCE THE LAST FETCH (2.4.4). A running show only refetched every
 * seven days, so a season that drops whole — Campus Diaries S2, 21 Nov: cached
 * while S2 was one untitled placeholder, all ten aired 18 Nov — sat at "1 of 10"
 * for up to a week. Stale when an episode's air date has passed since the fetch
 * (one refetch per air date, after which fetchedAt is newer than it), or when the
 * newest season is a lone untitled placeholder and the copy is two days old.
 */
export function airedSinceFetch(
  episodes: Record<string, { title: string | null; air: string | null } | undefined>,
  fetchedAt: number,
  now: number,
): boolean {
  let newest = -1;
  const bySeason = new Map<number, { title: string | null }[]>();
  for (const [key, e] of Object.entries(episodes)) {
    if (!e) continue;
    const t = e.air ? Date.parse(e.air) : NaN;
    if (t > fetchedAt && t <= now) return true;
    const s = Number(key.split('-')[0]);
    if (!(s > 0)) continue;
    newest = Math.max(newest, s);
    bySeason.set(s, [...(bySeason.get(s) ?? []), e]);
  }
  const last = bySeason.get(newest);
  const placeholder = !!last && last.length === 1 && !last[0].title;
  return placeholder && now - fetchedAt > 2 * 24 * 3600 * 1000;
}

/** meta key: the store country RevenueCat reports (`CHN` on iOS, `CN` elsewhere). */
export const STOREFRONT_KEY = 'storefront';

/**
 * CLAUDE & CHATGPT ARE HIDDEN IN CHINA (2.4.4). Apple rejected 2.4.3 under
 * Guideline 5 because China bans ChatGPT, so China mainland was taken off the
 * store. With the Settings row gone for that storefront it can go back on.
 * Unknown storefront (offline first launch, sideload) → shown, as before.
 */
export function assistantsBlocked(storefront: string | null | undefined): boolean {
  return /^(CHN|CN)$/i.test(storefront ?? '');
}

/**
 * IN MY LIBRARY (2.4.4) — the pure half of `my-library.ts`.
 *
 * `guidNumber` reads one agent's id out of a Plex `Guid` list (`tmdb://603`,
 * `tvdb://121361?lang=en`) or a Jellyfin `ProviderIds` map. Ids only, never a
 * title: a film shown as "in your library" that isn't is worse than no badge.
 */
export function guidNumber(
  ids: { id?: string }[] | Record<string, string | undefined> | undefined,
  agent: 'tmdb' | 'tvdb',
): number | null {
  const raw = Array.isArray(ids)
    ? ids.map((g) => new RegExp(`^${agent}://(\\d+)`).exec(g.id ?? '')?.[1]).find(Boolean)
    : Object.entries(ids ?? {}).find(([k]) => k.toLowerCase() === agent)?.[1];
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export type LibraryIndexRow = { key: string; source: string; item: string; eps: Record<string, string> | null };

/** Films, shows and episodes as read from one server → index rows. Episodes of
 *  a show with no TheTVDB id are dropped with it. */
export function libraryIndex(
  source: string,
  films: { item: string; tmdb: number | null }[],
  shows: { item: string; tvdb: number | null }[],
  episodes: { show: string; season: number; episode: number; item: string }[],
): LibraryIndexRow[] {
  const out: LibraryIndexRow[] = [];
  for (const f of films) if (f.tmdb) out.push({ key: `m:${f.tmdb}`, source, item: f.item, eps: null });
  const byShow = new Map<string, Record<string, string>>();
  for (const e of episodes) {
    const eps = byShow.get(e.show) ?? {};
    eps[`${e.season}-${e.episode}`] = e.item;
    byShow.set(e.show, eps);
  }
  for (const s of shows) if (s.tvdb) out.push({ key: `s:${s.tvdb}`, source, item: s.item, eps: byShow.get(s.item) ?? {} });
  return out;
}

/** Where "Open" goes. Plex: its web app, which hands off to the Plex app when
 *  installed. Jellyfin: the user's own server's web client. */
export function libraryOpenUrl(source: string, item: string, jellyfinServer: string | null): string | null {
  if (source.startsWith('plex:')) {
    const machine = source.slice(5);
    return `https://app.plex.tv/desktop/#!/server/${machine}/details?key=${encodeURIComponent(`/library/metadata/${item}`)}`;
  }
  if (source === 'jellyfin' && jellyfinServer) return `${jellyfinServer}/web/#/details?id=${encodeURIComponent(item)}`;
  return null;
}

/** `library_items` key for a search/detail row: films by TMDB id, shows by
 *  TheTVDB id. Never the title — a missing id means no badge, not a guess. */
export function libraryKeyFor(kind: 'show' | 'movie', tmdbId: number | null, tvdbId: number | null): string | null {
  if (kind === 'movie') return tmdbId ? `m:${tmdbId}` : null;
  return tvdbId ? `s:${tvdbId}` : null;
}

/** How many of the episodes a show page knows (numbered seasons, not Specials)
 *  the server holds. `have` only counts episodes inside the known range. */
export function libraryEpisodeCount(
  eps: Record<string, string> | null | undefined,
  seasons: Record<string, { count?: number } | undefined> | undefined,
): { have: number; total: number } {
  let have = 0;
  let total = 0;
  for (const [sn, sv] of Object.entries(seasons ?? {})) {
    const s = Number(sn);
    if (s < 1) continue;
    const n = sv?.count ?? 0;
    total += n;
    for (let e = 1; e <= n; e++) if (eps?.[`${s}-${e}`]) have++;
  }
  return { have, total };
}

/**
 * EPISODE STILLS WERE BEING STRETCHED THREE TIMES OVER.
 *
 * TheTVDB's older stills are 400×225 and TMDB's were fetched at w300, and the
 * episode card draws them across the full width of the phone — about 1,200
 * pixels. The card asks for a bigger copy:
 *
 * - `sharperStill` upgrades a TMDB w300 URL to w780 (old caches included);
 * - `tmdbStillFor` accepts TMDB's still for the same S/E only when the air
 *   dates agree, because TheTVDB and TMDB number some shows differently (long
 *   anime, classic Doctor Who) and a sharp picture of the WRONG episode is
 *   worse than a soft picture of the right one.
 */
export function sharperStill(url: string | null | undefined): string | null {
  return url ? url.replace('/t/p/w300/', '/t/p/w780/') : null;
}

export function tmdbStillFor(
  d: { air_date?: string | null; still_path?: string | null } | null | undefined,
  air: string | null | undefined,
): string | null {
  if (!d?.still_path || !air || !d.air_date || d.air_date.slice(0, 10) !== air.slice(0, 10)) return null;
  return `https://image.tmdb.org/t/p/w780${d.still_path}`;
}
