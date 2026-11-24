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
