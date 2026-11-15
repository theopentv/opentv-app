import { discoverPath, genresFor, hasFilters, hiddenIds, NO_FILTERS, parseHidden, passesHidden, yearSpans } from '@/discover-filters';

const q = (path: string) => new URLSearchParams(path.split('?')[1]);

describe('Discover filters (Henrike, 15 Nov)', () => {
  it('asks TMDB for exactly the chosen genre, years, country and language', () => {
    const years = yearSpans(2026).find((y) => y.key === '2020s')!;
    const p = q(discoverPath('tv', { genre: 'drama', years, country: 'KR', language: 'ko' }, []));
    expect(p.get('with_genres')).toBe('18');
    expect(p.get('first_air_date.gte')).toBe('2020-01-01');
    expect(p.get('first_air_date.lte')).toBe('2029-12-31');
    expect(p.get('with_origin_country')).toBe('KR');
    expect(p.get('with_original_language')).toBe('ko');
    expect(p.get('sort_by')).toBe('popularity.desc');
  });

  it('uses the film date field for films, and "before 1980" has no lower bound', () => {
    const older = yearSpans(2026).find((y) => y.key === 'older')!;
    const p = q(discoverPath('movie', { ...NO_FILTERS, years: older }, []));
    expect(p.get('primary_release_date.lte')).toBe('1979-12-31');
    expect(p.has('primary_release_date.gte')).toBe(false);
  });

  it('leaves hidden genres out, but never the one the person just asked for', () => {
    expect(q(discoverPath('movie', NO_FILTERS, ['horror', 'romance'])).get('without_genres')).toBe('27,10749');
    // "Action" and "Adventure" share TV's 10759: asking for Action wins over hiding Adventure
    expect(q(discoverPath('tv', { ...NO_FILTERS, genre: 'action' }, ['adventure'])).has('without_genres')).toBe(false);
  });

  it('hides a trending row by its genres, and keeps a row with none', () => {
    const banned = hiddenIds('tv', ['reality']);
    expect(passesHidden([10764, 18], banned)).toBe(false);
    expect(passesHidden([18], banned)).toBe(true);
    expect(passesHidden(undefined, banned)).toBe(true);
  });

  it('offers only the genres a side has, and reads stored keys safely', () => {
    expect(genresFor('tv').some((g) => g.key === 'horror')).toBe(false);
    expect(genresFor('movie').some((g) => g.key === 'reality')).toBe(false);
    expect(parseHidden('horror,nope,,reality')).toEqual(['horror', 'reality']);
    expect(hasFilters(NO_FILTERS)).toBe(false);
  });
});
