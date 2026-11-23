import { airedSinceFetch, assistantsBlocked, guidNumber, libraryIndex, libraryOpenUrl } from '@/pure';

const DAY = 24 * 3600 * 1000;
const fetched = Date.parse('2026-11-10');

test('an episode that aired after the fetch makes the copy stale', () => {
  const eps = { '2-1': { title: null, air: '2026-11-18' } };
  expect(airedSinceFetch(eps, fetched, Date.parse('2026-11-21'))).toBe(true);
});

test('an episode still in the future does not', () => {
  const eps = { '2-1': { title: 'Pilot', air: '2026-11-18' }, '1-1': { title: 'A', air: '2025-01-01' } };
  expect(airedSinceFetch(eps, fetched, Date.parse('2026-11-12'))).toBe(false);
});

test('once refetched after the air date, it is fresh again', () => {
  const eps = { '1-1': { title: 'A', air: '2026-11-18' } };
  expect(airedSinceFetch(eps, Date.parse('2026-11-19'), Date.parse('2026-11-21'))).toBe(false);
});

test('a lone untitled newest season with no date refetches after two days, not before', () => {
  const eps = { '1-1': { title: 'A', air: '2025-01-01' }, '2-1': { title: null, air: null } };
  expect(airedSinceFetch(eps, fetched, fetched + DAY)).toBe(false);
  expect(airedSinceFetch(eps, fetched, fetched + 3 * DAY)).toBe(true);
});

test('specials (season 0) are not the newest season', () => {
  const eps = { '1-1': { title: 'A', air: '2025-01-01' }, '0-1': { title: null, air: null } };
  expect(airedSinceFetch(eps, fetched, fetched + 30 * DAY)).toBe(false);
});

test('Claude & ChatGPT hide only on the China storefront', () => {
  expect(assistantsBlocked('CHN')).toBe(true);
  expect(assistantsBlocked('CN')).toBe(true);
  expect(assistantsBlocked('USA')).toBe(false);
  expect(assistantsBlocked(null)).toBe(false);
});


test('guidNumber reads Plex GUIDs and Jellyfin ProviderIds, ids only', () => {
  expect(guidNumber([{ id: 'imdb://tt0133093' }, { id: 'tmdb://603' }], 'tmdb')).toBe(603);
  expect(guidNumber([{ id: 'tvdb://121361?lang=en' }], 'tvdb')).toBe(121361);
  expect(guidNumber([{ id: 'plex://movie/5d77' }], 'tmdb')).toBeNull();
  expect(guidNumber({ Tmdb: '603', Imdb: 'tt0133093' }, 'tmdb')).toBe(603);
  expect(guidNumber({ Tvdb: '' }, 'tvdb')).toBeNull();
});

test('libraryIndex keys films by tmdb, shows by tvdb with their episodes', () => {
  const rows = libraryIndex(
    'plex:abc',
    [{ item: '10', tmdb: 603 }, { item: '11', tmdb: null }],
    [{ item: '20', tvdb: 121361 }, { item: '21', tvdb: null }],
    [
      { show: '20', season: 1, episode: 1, item: '30' },
      { show: '21', season: 1, episode: 1, item: '31' },
    ],
  );
  expect(rows).toEqual([
    { key: 'm:603', source: 'plex:abc', item: '10', eps: null },
    { key: 's:121361', source: 'plex:abc', item: '20', eps: { '1-1': '30' } },
  ]);
});

test('libraryOpenUrl opens Plex web or the Jellyfin server', () => {
  expect(libraryOpenUrl('plex:abc', '10', null)).toBe(
    'https://app.plex.tv/desktop/#!/server/abc/details?key=%2Flibrary%2Fmetadata%2F10',
  );
  expect(libraryOpenUrl('jellyfin', 'x1', 'http://192.168.1.5:8096')).toBe('http://192.168.1.5:8096/web/#/details?id=x1');
  expect(libraryOpenUrl('jellyfin', 'x1', null)).toBeNull();
});
