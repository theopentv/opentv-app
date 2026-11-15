/**
 * THE TRACKING ENGINE OVER EVERY SHARED LIST (2.4.3): what the index makes
 * this phone send, and — the point of the opt-in — what it never sends.
 * `api` is a recorder; the library is two shows held in plain objects.
 */
const meta: Record<string, string> = {};
const calls: { path: string; method: string; body?: unknown }[] = [];
/** Per-path canned failures: `{ '/v1/…/position': ['tracking_off', 403] }`. */
let failWith: Record<string, [string, number]> = {};
let detailById: Record<string, unknown> = {};

class FakeApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: () => {} }));
jest.mock('@/analytics', () => ({ track: jest.fn() }));
jest.mock('@/api', () => ({
  ApiError: FakeApiError,
  api: async (path: string, o: { method?: string; body?: unknown } = {}) => {
    calls.push({ path, method: o.method ?? 'GET', body: o.body });
    const f = failWith[path];
    if (f) throw new FakeApiError(f[0], f[1]);
    return {};
  },
}));
jest.mock('@/plus', () => ({ PLUS_AVAILABLE: true, isPlus: () => false }));
jest.mock('@/community-session', () => ({ getProfileId: () => 'p_me', getToken: async () => 't', isJoined: () => true }));
jest.mock('@/community-shared-lists', () => ({
  fetchSharedLists: async () => [],
  fetchSharedList: async (id: string) => {
    calls.push({ path: `detail:${id}`, method: 'GET' });
    if (!detailById[id]) throw new FakeApiError('not_found', 404);
    return detailById[id];
  },
  createSharedList: async (name: string) => {
    calls.push({ path: 'create', method: 'POST', body: { name } });
    return { id: 'NEW', invite_code: 'ABCDE12345' };
  },
  addSharedItem: async (id: string, item: unknown) => {
    calls.push({ path: `add:${id}`, method: 'POST', body: item });
    return { added: true };
  },
  setSharedTracking: async (id: string, on: boolean) => {
    calls.push({ path: `tracking:${id}`, method: 'PUT', body: { on } });
    return on;
  },
}));
jest.mock('@/db', () => ({
  // Show 1 at S1E3, show 2 at S2E1; nothing else is in the library.
  furthestWatched: (id: number) => (id === 1 ? { season: 1, episode: 3 } : id === 2 ? { season: 2, episode: 1 } : null),
  getMeta: (k: string) => meta[k] ?? null,
  setMeta: (k: string, v: string) => void (meta[k] = v),
  getShowBrief: (id: number) => (id === 1 || id === 2 ? { name: `Show ${id}` } : null),
  showWatchCount: () => 0,
  markWatchedMany: jest.fn(),
  notifyRemoteChange: jest.fn(),
  onLocalChange: () => () => {},
  onRemoteChange: () => () => {},
}));
jest.mock('@/metadata', () => ({ showMeta: () => null }));

// eslint-disable-next-line import/first
import type { SharedListRow } from '@/community-shared-lists';
// eslint-disable-next-line import/first
import {
  cachedSharedIndex,
  cachedTogether,
  forgetTogether,
  noteSharedRenamed,
  noteTogetherIndex,
  publishPositions,
  setTracking,
  watchTogether,
} from '@/community-together';

jest.useFakeTimers();

const row = (id: string, extra: Partial<SharedListRow> = {}): SharedListRow => ({
  id,
  name: id,
  role: 'owner',
  is_owner: false,
  members: 2,
  items: 1,
  last_activity: null,
  kind: 'list',
  show: null,
  refs: [],
  tracking: true,
  ...extra,
});
const positionPuts = () => calls.filter((c) => c.path.endsWith('/position'));

beforeEach(() => {
  for (const k of Object.keys(meta)) delete meta[k];
  calls.length = 0;
  failWith = {};
  detailById = {};
});

it('publishes a show in an ordinary list I opted in to, straight from the index', async () => {
  noteTogetherIndex([row('L', { refs: [{ id: 'i1', source: 'tvdb', key: '1' }] })]);
  await publishPositions();
  expect(calls).toEqual([{ path: '/v1/shared-lists/L/items/i1/position', method: 'PUT', body: { season: 1, episode: 3 } }]);
});

it('never sends anything for a list I have not opted in to, but caches it for the band', async () => {
  for (const tracking of [null, false, undefined]) {
    noteTogetherIndex([row('L', { tracking, refs: [{ id: 'i1', source: 'tvdb', key: '1' }] })]);
    await publishPositions();
  }
  expect(positionPuts()).toEqual([]);
  expect(calls).toEqual([]);
  expect(cachedSharedIndex().map((r) => r.id)).toEqual(['L']);
});

it('publishes nothing for a film-only list and keeps it in the cache', async () => {
  noteTogetherIndex([row('F', { refs: [{ id: 'i9', source: 'movie', key: 'Inception' }] })]);
  await publishPositions();
  expect(calls).toEqual([]);
  expect(cachedSharedIndex()).toHaveLength(1);
});

it('without refs (a server before 2.4.3) behaves as 2.4.2: a together is read, a list is not', async () => {
  detailById.T = {
    id: 'T', name: 'T', kind: 'together', is_member: true, members: [{ id: 'p_me', is_me: true }],
    items: [{ id: 'it', target_source: 'tvdb', target_key: '2', title: 'Show 2', poster: null, watched_by: [], positions: [] }],
  };
  noteTogetherIndex([
    row('T', { refs: undefined, tracking: undefined, kind: 'together', show: { target_source: 'tvdb', target_key: '2', title: null, poster: null } }),
    row('L', { refs: undefined, tracking: undefined }),
  ]);
  await publishPositions();
  await publishPositions();
  expect(calls.map((c) => c.path)).toEqual(['detail:T', '/v1/shared-lists/T/items/it/position']);
});

it('a list that answered 404 leaves the cached index too, so the band and the picker drop it', async () => {
  noteTogetherIndex([row('G', { refs: [{ id: 'g1', source: 'tvdb', key: '1' }] }), row('K', { tracking: null })]);
  forgetTogether('G');
  expect(cachedSharedIndex().map((r) => r.id)).toEqual(['K']);
});

it('a rename shows at once in the cached index and the cached detail', () => {
  noteTogetherIndex([row('R', { tracking: null })]);
  meta.communityTogetherDetails = JSON.stringify({ R: { id: 'R', name: 'R', members: [], items: [] } });
  noteSharedRenamed('R', 'Sunday nights');
  expect(cachedSharedIndex()[0].name).toBe('Sunday nights');
  expect(cachedTogether('R')?.name).toBe('Sunday nights');
});

it('turning it off forgets that list at once — entries, stamps, cached positions — and no other', async () => {
  noteTogetherIndex([
    row('A', { refs: [{ id: 'a1', source: 'tvdb', key: '1' }] }),
    row('B', { refs: [{ id: 'b1', source: 'tvdb', key: '2' }] }),
  ]);
  await publishPositions();
  expect(positionPuts()).toHaveLength(2);
  // A cached detail of A with both of us in it.
  meta.communityTogetherDetails = JSON.stringify({
    A: {
      id: 'A', members: [{ id: 'p_me', is_me: true, tracking: true }, { id: 'p_jo', is_me: false, tracking: true }],
      mark_together: { me: true, all: true },
      items: [{ id: 'a1', target_source: 'tvdb', target_key: '1', positions: [{ member_id: 'p_jo', season: 1, episode: 5 }] }],
    },
  });
  await setTracking('A', false, 'switch');
  expect(calls.at(-1)).toEqual({ path: 'tracking:A', method: 'PUT', body: { on: false } });
  expect(JSON.parse(meta.communityTogetherShows).map((e: { listId: string }) => e.listId)).toEqual(['B']);
  expect(Object.keys(JSON.parse(meta.communityTogetherSent).sent)).toEqual(['b1']);
  const d = cachedTogether('A')!;
  expect(d.items[0].positions).toEqual([]);
  expect(d.mark_together).toBeUndefined();
  expect(d.members.find((m) => m.is_me)?.tracking).toBe(false);
  expect(cachedSharedIndex().find((r) => r.id === 'A')?.tracking).toBe(false);
  // Nothing more goes out for A.
  calls.length = 0;
  await publishPositions();
  expect(calls).toEqual([]);
});

it('a 400 or 404 on one item forgets that item only; the list\'s other show keeps publishing', async () => {
  noteTogetherIndex([row('L', { refs: [{ id: 'x', source: 'tvdb', key: '1' }, { id: 'y', source: 'tvdb', key: '2' }] })]);
  failWith['/v1/shared-lists/L/items/x/position'] = ['target_invalid', 400];
  await publishPositions();
  expect(JSON.parse(meta.communityTogetherShows).map((e: { itemId: string }) => e.itemId)).toEqual(['y']);
});

it('a tracking_off answer drops the whole list (the server says I am not in)', async () => {
  noteTogetherIndex([row('L', { refs: [{ id: 'x', source: 'tvdb', key: '1' }, { id: 'y', source: 'tvdb', key: '2' }] })]);
  failWith['/v1/shared-lists/L/items/x/position'] = ['tracking_off', 403];
  await publishPositions();
  expect(JSON.parse(meta.communityTogetherShows)).toEqual([]);
  expect(positionPuts()).toHaveLength(1);
});

describe('Watch together (a show\'s ⋯, 16 Nov)', () => {
  const show = { tvdbId: 1, title: 'Severance', poster: 'p' };
  it('into a list that already holds the show: no add, my tracking turned ON (coming in this way is the consent)', async () => {
    noteTogetherIndex([row('L', { tracking: null, refs: [{ id: 'i1', source: 'tvdb', key: '1' }] })]);
    expect(await watchTogether('L', show)).toBe('L');
    expect(calls.filter((c) => !c.path.startsWith('detail:'))).toEqual([{ path: 'tracking:L', method: 'PUT', body: { on: true } }]);
    expect(cachedSharedIndex()[0].tracking).toBe(true);
    const { track } = jest.requireMock('@/analytics') as { track: jest.Mock };
    expect(track).toHaveBeenCalledWith('shared_tracking', { on: 1, from: 'watch_together' });
  });
  it('into a list without it: the show is added first, then tracking on', async () => {
    noteTogetherIndex([row('L', { tracking: false, refs: [{ id: 'f', source: 'movie', key: 'Heat' }] })]);
    await watchTogether('L', show);
    expect(calls.filter((c) => !c.path.startsWith('detail:')).map((c) => c.path)).toEqual(['add:L', 'tracking:L']);
    expect(calls[0].body).toEqual({ source: 'tvdb', key: '1', title: 'Severance', poster: 'p' });
  });
  it('a new list: named after the show, the show in it, my tracking on', async () => {
    noteTogetherIndex([]);
    expect(await watchTogether(null, show)).toBe('NEW');
    expect(calls.filter((c) => !c.path.startsWith('detail:')).map((c) => [c.path, c.body])).toEqual([
      ['create', { name: 'Severance' }],
      ['add:NEW', { source: 'tvdb', key: '1', title: 'Severance', poster: 'p' }],
      ['tracking:NEW', { on: true }],
    ]);
  });
});
