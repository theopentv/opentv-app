import { libraryEpisodeCount, libraryKeyFor } from '@/pure';

test('libraryKeyFor: films by TMDB id, shows by TheTVDB id, never a guess', () => {
  expect(libraryKeyFor('movie', 603, 5)).toBe('m:603');
  expect(libraryKeyFor('show', 1396, 81189)).toBe('s:81189');
  expect(libraryKeyFor('show', 1396, null)).toBeNull();
  expect(libraryKeyFor('movie', null, 5)).toBeNull();
});

test('libraryEpisodeCount counts only episodes the page knows, skipping Specials', () => {
  const seasons = { '0': { count: 2 }, '1': { count: 3 }, '2': { count: 2 } };
  const eps = { '0-1': 'a', '1-1': 'b', '1-3': 'c', '2-1': 'd', '9-9': 'x', '1-4': 'y' };
  expect(libraryEpisodeCount(eps, seasons)).toEqual({ have: 3, total: 5 });
  expect(libraryEpisodeCount(null, seasons)).toEqual({ have: 0, total: 5 });
  expect(libraryEpisodeCount(eps, undefined)).toEqual({ have: 0, total: 0 });
});

import { castNameKey, castPersonIdsByName } from '@/pure';

describe('castPersonIdsByName (2.4.5: a film cast tile opens the actor page)', () => {
  it('maps TheTVDB performer ids by name, case and accents aside', () => {
    const ids = castPersonIdsByName([
      { name: 'Nezar Al-Qandi', personId: 101 },
      { name: 'Penélope Cruz', personId: 202 },
      { name: 'No Id', personId: null },
    ]);
    expect(ids.get(castNameKey('nezar al qandi'))).toBe(101);
    expect(ids.get(castNameKey('Penelope Cruz'))).toBe(202);
    expect(ids.get(castNameKey('No Id'))).toBeUndefined();
    expect(ids.get(castNameKey('Somebody Else'))).toBeUndefined();
  });
  it('is empty with no TheTVDB cast', () => {
    expect(castPersonIdsByName(null).size).toBe(0);
  });
});
