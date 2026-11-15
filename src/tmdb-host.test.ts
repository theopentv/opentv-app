/** Loverank, 15 Nov: api.themoviedb.org blocked by the provider; api.tmdb.org is the same API. */
const meta = new Map<string, string>();
jest.mock('@/db', () => ({ getMeta: (k: string) => meta.get(k) ?? null, setMeta: (k: string, v: string) => meta.set(k, v) }));
jest.mock('@/tmdb-token', () => ({ TMDB_TOKEN: 'tok' }));
jest.mock('@/net-circuit', () => ({
  isNetworkError: (e: unknown) => e instanceof TypeError,
  netClose: () => {},
  netGuard: () => {},
  netReachable: () => {},
  netTrips: () => 0,
  netUnreachable: () => {},
}));

import { tmdb } from './tmdb';

const json = (body: unknown) => ({ ok: true, status: 200, headers: { get: () => 'application/json;charset=utf-8' }, json: async () => body }) as unknown as Response;

it('tries api.tmdb.org when the main address is blocked, and remembers it', async () => {
  const hosts: string[] = [];
  global.fetch = jest.fn(async (url: string) => {
    const host = new URL(url).host;
    hosts.push(host);
    if (host === 'api.themoviedb.org') throw new TypeError('Network request failed');
    return json({ results: [{ title: 'Vibe' }] });
  }) as unknown as typeof fetch;
  expect(await tmdb<{ results: { title: string }[] }>('/search/movie?query=Vibe')).toEqual({ results: [{ title: 'Vibe' }] });
  expect(hosts).toEqual(['api.themoviedb.org', 'api.tmdb.org']);
  expect(meta.get('tmdbHost')).toBe('api.tmdb.org');
  await tmdb('/movie/1');
  expect(hosts.at(-1)).toBe('api.tmdb.org');
});

it('treats a provider page instead of JSON as blocked too', async () => {
  meta.clear();
  jest.resetModules();
  const { tmdb: fresh } = await import('./tmdb');
  global.fetch = jest.fn(async (url: string) =>
    new URL(url).host === 'api.themoviedb.org'
      ? ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new SyntaxError('html'); } } as unknown as Response)
      : json({ ok: 1 }),
  ) as unknown as typeof fetch;
  expect(await fresh('/x')).toEqual({ ok: 1 });
});
