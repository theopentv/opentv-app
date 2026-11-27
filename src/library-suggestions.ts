/**
 * "Suggested from your library" (2.4.1) — worked out on the phone, from data it
 * already has. A member asked whether "recommended for you" used their history;
 * nothing did. This does, and it never leaves the device: there is no server
 * side to it and no request of its own.
 *
 * SEEDS are library shows worth suggesting from: favourites first, then
 * finished ones, then whatever was watched most recently. A pool of the best
 * twenty rotates daily, so the rail changes from one day to the next and holds
 * still within one.
 *
 * CANDIDATES are each seed's TMDB "similar" list, already cached with the show's
 * metadata. A show named by several seeds outranks one named once. Anything in
 * the library is left out.
 *
 * Pure: the screen reads the database and the metadata, this decides.
 */
import { hashDay } from '@/puzzle';

export type SeedFact = { tvdbId: number; name: string; last: string; favorited: boolean; finished: boolean };
export type SimilarShow = { tmdbId: number; name: string | null; poster: string | null };
export type Suggestion = SimilarShow & { because: string[] };

/** Fewer than this and the rail is not drawn at all — never a near-empty rail. */
export const MIN_SUGGESTIONS = 4;
const POOL = 20;

/** Up to `max` seeds for `day` (YYYY-MM-DD): the same all day, a different turn of the pool the next. */
export function pickSeeds(facts: readonly SeedFact[], day: string, max = 8): SeedFact[] {
  const ranked = [...facts].sort(
    (a, b) =>
      Number(b.favorited) - Number(a.favorited) ||
      Number(b.finished) - Number(a.finished) ||
      (b.last > a.last ? 1 : b.last < a.last ? -1 : 0) ||
      a.tvdbId - b.tvdbId,
  );
  const pool = ranked.slice(0, POOL);
  if (pool.length <= max) return pool;
  const start = hashDay(day) % pool.length;
  return Array.from({ length: max }, (_, i) => pool[(start + i) % pool.length]!);
}

/** The top `max` shows the seeds point to, most-named first, without anything already in the library. */
export function rankSuggestions(
  seeds: readonly { name: string; similar: readonly SimilarShow[] }[],
  inLibrary: (tmdbId: number) => boolean,
  max = 10,
): Suggestion[] {
  const byId = new Map<number, Suggestion & { order: number }>();
  seeds.forEach((seed, s) => {
    seed.similar.forEach((show, i) => {
      if (!show.name || inLibrary(show.tmdbId)) return;
      const hit = byId.get(show.tmdbId);
      // Position decides ties: what a seed names first is what it is most like.
      const order = s * 100 + i;
      if (hit) {
        if (!hit.because.includes(seed.name)) hit.because.push(seed.name);
        hit.order = Math.min(hit.order, order);
        hit.poster ??= show.poster;
      } else byId.set(show.tmdbId, { ...show, because: [seed.name], order });
    });
  });
  return [...byId.values()]
    .sort((a, b) => b.because.length - a.because.length || a.order - b.order)
    .slice(0, max)
    .map(({ order: _order, ...s }) => s);
}

/**
 * "Because you watched X" when one show is behind most of the rail, else the
 * general title. Most = at least 70% of the rail names only that one.
 */
export function suggestionsTitle(list: readonly Suggestion[]): { kind: 'because'; name: string } | { kind: 'library' } {
  const solo = new Map<string, number>();
  for (const s of list) if (s.because.length === 1) solo.set(s.because[0]!, (solo.get(s.because[0]!) ?? 0) + 1);
  for (const [name, n] of solo) if (list.length > 0 && n / list.length >= 0.7) return { kind: 'because', name };
  return { kind: 'library' };
}
