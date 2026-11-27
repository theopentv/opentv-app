/** A TheTVDB token kept across launches is reused only while young, and only
 *  under the key that earned it; identical requests in flight share one. */
jest.mock('@/db', () => ({ getMeta: () => null, setMeta: () => {} }));
jest.mock('@/i18n', () => ({ plotTvdbCodes: () => ['eng'] }));
jest.mock('@/tvdb-key', () => ({ THETVDB_API_KEY: 'bundled-key-0000' }));
jest.mock('@/net-circuit', () => ({ netGuard: () => {}, netReachable: () => {}, netUnreachable: () => {}, isNetworkError: () => false }));
jest.mock('@/pure', () => ({}));

import { liveTvdbSeriesId, tvdbSeries, usableStoredToken } from './tvdb';

const DAY = 86400000;
const stored = (k: string, at: number) => JSON.stringify({ t: 'tok', at, k });
const KEY = 'bundled-key-0000';
const tag = `${KEY.length}:0000`;

it('reuses a young token issued to this key', () => {
  expect(usableStoredToken(stored(tag, 0), KEY, 10 * DAY)).toBe('tok');
});

it('refuses an old one, another key’s, a future stamp, or junk', () => {
  expect(usableStoredToken(stored(tag, 0), KEY, 26 * DAY)).toBeNull();
  expect(usableStoredToken(stored(tag, 0), 'user-key-9999', DAY)).toBeNull();
  expect(usableStoredToken(stored(tag, 5 * DAY), KEY, DAY)).toBeNull();
  expect(usableStoredToken('', KEY, 0)).toBeNull();
  expect(usableStoredToken('{nope', KEY, 0)).toBeNull();
  expect(usableStoredToken(JSON.stringify({ at: 0, k: tag }), KEY, 0)).toBeNull();
});

it('sends one request for two identical lookups in the air together', async () => {
  const calls: string[] = [];
  global.fetch = jest.fn(async (url: string) => {
    calls.push(url);
    const body = url.endsWith('/login') ? { data: { token: 'tok' } } : { data: { id: 7, name: 'Seven' } };
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
  const [a, b] = await Promise.all([tvdbSeries(7), tvdbSeries(7)]);
  expect(a?.name).toBe('Seven');
  expect(b).toBe(a);
  expect(calls.filter((u) => u.endsWith('/series/7'))).toHaveLength(1);
  // settled = forgotten: the next ask is a new request
  await tvdbSeries(7);
  expect(calls.filter((u) => u.endsWith('/series/7'))).toHaveLength(2);
});

describe('a series TheTVDB deleted and made again (Loverank, 15 Nov)', () => {
  const serve = (routes: Record<string, { status: number; body?: unknown }>) => {
    const calls: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith('/login')) return { ok: true, status: 200, json: async () => ({ data: { token: 'tok' } }) } as Response;
      const hit = Object.entries(routes).find(([path]) => url.endsWith(path))?.[1] ?? { status: 404 };
      return { ok: hit.status < 400, status: hit.status, json: async () => ({ data: hit.body }) } as Response;
    }) as unknown as typeof fetch;
    return calls;
  };

  it('keeps a living id, and never asks for the IMDb id then', async () => {
    serve({ '/series/482376': { status: 200, body: { id: 482376 } } });
    const imdb = jest.fn(async () => 'tt34748043');
    expect(await liveTvdbSeriesId(482376, imdb)).toBe(482376);
    expect(imdb).not.toHaveBeenCalled();
  });

  it('finds the new page through the IMDb id when the old one answers 404', async () => {
    serve({ '/search/remoteid/tt34748043': { status: 200, body: [{ series: { id: 482376 } }] } });
    expect(await liveTvdbSeriesId(457321, async () => 'tt34748043')).toBe(482376);
  });

  it('says gone when nothing replaced it, and never guesses on a server error', async () => {
    serve({ '/search/remoteid/tt0': { status: 200, body: [] } });
    expect(await liveTvdbSeriesId(457321, async () => 'tt0')).toBeNull();
    expect(await liveTvdbSeriesId(457321, async () => null)).toBeNull();
    serve({ '/series/9': { status: 500 } });
    expect(await liveTvdbSeriesId(9, async () => 'tt1')).toBe(9);
  });
});
