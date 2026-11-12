import { pickSeeds, rankSuggestions, suggestionsTitle, type SeedFact } from '@/library-suggestions';

const fact = (tvdbId: number, last: string, extra: Partial<SeedFact> = {}): SeedFact => ({
  tvdbId,
  name: `Show ${tvdbId}`,
  last,
  favorited: false,
  finished: false,
  ...extra,
});

describe('pickSeeds', () => {
  it('puts favourites, then finished, then the most recent first', () => {
    const seeds = pickSeeds(
      [fact(1, '2026-11-10'), fact(2, '2026-01-01', { finished: true }), fact(3, '2025-01-01', { favorited: true })],
      '2026-11-12',
    );
    expect(seeds.map((s) => s.tvdbId)).toEqual([3, 2, 1]);
  });

  it('is the same all day and turns the pool from one day to the next', () => {
    const facts = Array.from({ length: 30 }, (_, i) => fact(i + 1, `2026-10-${String(i + 1).padStart(2, '0')}`));
    const a = pickSeeds(facts, '2026-11-12').map((s) => s.tvdbId);
    expect(pickSeeds(facts, '2026-11-12').map((s) => s.tvdbId)).toEqual(a);
    expect(a).toHaveLength(8);
    const week = new Set(['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16'].map((d) => pickSeeds(facts, d).map((s) => s.tvdbId).join()));
    expect([...week].some((w) => w !== a.join())).toBe(true);
    // Only ever from the best twenty: the ten oldest never seed.
    for (const id of a) expect(id).toBeGreaterThan(10);
  });
});

describe('rankSuggestions', () => {
  const sim = (id: number) => ({ tmdbId: id, name: `T${id}`, poster: null });

  it('ranks what several seeds name above what one names, and drops the library', () => {
    const out = rankSuggestions(
      [
        { name: 'A', similar: [sim(10), sim(20), sim(30)] },
        { name: 'B', similar: [sim(30), sim(40)] },
      ],
      (id) => id === 20,
    );
    expect(out.map((s) => s.tmdbId)).toEqual([30, 10, 40]);
    expect(out[0]!.because).toEqual(['A', 'B']);
  });

  it('skips a nameless title and stops at max', () => {
    const many = Array.from({ length: 15 }, (_, i) => sim(i + 1));
    expect(rankSuggestions([{ name: 'A', similar: [{ tmdbId: 99, name: null, poster: null }, ...many] }], () => false)).toHaveLength(10);
  });
});

describe('suggestionsTitle', () => {
  const s = (because: string[]) => ({ tmdbId: Math.random(), name: 'x', poster: null, because });
  it('names the one show behind most of the rail', () => {
    expect(suggestionsTitle([s(['Lost']), s(['Lost']), s(['Lost']), s(['Dark'])])).toEqual({ kind: 'because', name: 'Lost' });
  });
  it('is general when several shows share it', () => {
    expect(suggestionsTitle([s(['Lost']), s(['Dark']), s(['Lost', 'Dark']), s(['Fargo'])])).toEqual({ kind: 'library' });
  });
});
