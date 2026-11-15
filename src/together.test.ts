import {
  aheadBy,
  catchUpEpisodes,
  comparePositions,
  listsContaining,
  memberLabel,
  startedAny,
  positionLabel,
  positionStamp,
  resolveTogetherShow,
  togetherSummary,
  trackedEntries,
  trackingOthers,
  tracksIn,
} from './together-pure';
import type { SharedListRow, SharedRef } from './community-shared-lists';

const counts = { 1: 10, 2: 8, 3: 6 };

describe('positionLabel / positionStamp', () => {
  it('labels a cursor and leaves not-started to the caller', () => {
    expect(positionLabel({ season: 2, episode: 4 })).toBe('S2E4');
    expect(positionLabel(null)).toBeNull();
  });
  it('stamps nothing-watched as its own value, never as an empty string', () => {
    expect(positionStamp({ season: 2, episode: 4 })).toBe('2:4');
    expect(positionStamp(null)).toBe('none');
  });
});

describe('comparePositions', () => {
  it('sorts furthest first and not-started last', () => {
    const list = [null, { season: 1, episode: 9 }, { season: 2, episode: 1 }, { season: 2, episode: 3 }];
    expect(list.sort(comparePositions)).toEqual([
      { season: 2, episode: 3 },
      { season: 2, episode: 1 },
      { season: 1, episode: 9 },
      null,
    ]);
  });
});

describe('aheadBy', () => {
  it('needs no season lengths inside one season', () => {
    expect(aheadBy({ season: 2, episode: 4 }, { season: 2, episode: 3 }, {})).toBe(1);
    expect(aheadBy({ season: 2, episode: 1 }, { season: 2, episode: 3 }, {})).toBe(-2);
  });
  it('crosses seasons with their lengths', () => {
    // S3E1 = 10 + 8 + 1 = 19; S1E9 = 9
    expect(aheadBy({ season: 3, episode: 1 }, { season: 1, episode: 9 }, counts)).toBe(10);
  });
  it('counts not started as zero', () => {
    expect(aheadBy({ season: 1, episode: 3 }, null, {})).toBe(3);
    expect(aheadBy(null, { season: 2, episode: 1 }, counts)).toBe(-11);
    expect(aheadBy(null, null, {})).toBe(0);
  });
  it('refuses to guess across a season of unknown length', () => {
    expect(aheadBy({ season: 3, episode: 1 }, { season: 1, episode: 2 }, { 1: 10 })).toBeNull();
  });
});

describe('togetherSummary', () => {
  const me = (p: { season: number; episode: number } | null) => ({ name: 'me', isMe: true, position: p });
  it('is alone with nobody else in it', () => {
    expect(togetherSummary([me(null)], counts)).toEqual({ kind: 'alone' });
  });
  it('measures against the furthest friend', () => {
    const s = togetherSummary(
      [me({ season: 2, episode: 3 }), { name: 'Ali', isMe: false, position: { season: 2, episode: 4 } }, { name: 'Sara', isMe: false, position: null }],
      counts,
    );
    expect(s).toEqual({ kind: 'ahead', name: 'Ali', count: 1 });
  });
  it('says behind and level', () => {
    expect(togetherSummary([me({ season: 2, episode: 5 }), { name: 'Ali', isMe: false, position: { season: 2, episode: 4 } }], counts)).toEqual({
      kind: 'behind',
      name: 'Ali',
      count: 1,
    });
    expect(togetherSummary([me({ season: 2, episode: 4 }), { name: 'Ali', isMe: false, position: { season: 2, episode: 4 } }], counts)).toEqual({
      kind: 'level',
      name: 'Ali',
    });
  });
  it('falls back to the bare labels when lengths are unknown', () => {
    expect(togetherSummary([me({ season: 1, episode: 2 }), { name: 'Ali', isMe: false, position: { season: 3, episode: 1 } }], {})).toEqual({
      kind: 'labels',
      name: 'Ali',
      theirs: { season: 3, episode: 1 },
      mine: { season: 1, episode: 2 },
    });
  });
});

describe('resolveTogetherShow', () => {
  const lib = new Set([200]);
  const known = (id: number) => lib.has(id);
  it('uses the key when the library holds it', () => {
    expect(resolveTogetherShow(200, known, () => null)).toEqual({ kind: 'local', id: 200 });
  });
  it('follows a re-key breadcrumb', () => {
    expect(resolveTogetherShow(100, known, (id) => (id === 100 ? 200 : null))).toEqual({ kind: 'local', id: 200 });
  });
  it('is absent when never tracked', () => {
    expect(resolveTogetherShow(300, known, () => null)).toEqual({ kind: 'absent' });
  });
  it('is unreadable when the breadcrumb leads nowhere, and survives a loop', () => {
    expect(resolveTogetherShow(100, known, (id) => (id === 100 ? 150 : null))).toEqual({ kind: 'unreadable' });
    expect(resolveTogetherShow(1, known, (id) => (id === 1 ? 2 : 1))).toEqual({ kind: 'unreadable' });
  });
});

describe('trackedEntries (2.4.3: every shared list, opted-in only)', () => {
  const row = (id: string, refs: SharedRef[] | undefined, extra = {}) => ({
    id,
    kind: 'list' as 'list' | 'together',
    show: null as SharedListRow['show'],
    refs,
    members: 2,
    is_owner: true,
    tracking: true as boolean | null | undefined,
    ...extra,
  });
  it('tracks every show of every list, never a film', () => {
    expect(
      trackedEntries([
        row('a', [
          { id: 'i1', source: 'tvdb', key: '1' },
          { id: 'i2', source: 'movie', key: 'Inception' },
        ]),
        row('b', [{ id: 'i3', source: 'tvdb', key: '1' }]),
      ]),
    ).toEqual([
      { listId: 'a', tvdbId: 1, itemId: 'i1', members: 2, owned: true },
      { listId: 'b', tvdbId: 1, itemId: 'i3', members: 2, owned: true },
    ]);
  });
  it('tracks nothing in a list I have not opted in to', () => {
    for (const tracking of [null, false, undefined])
      expect(trackedEntries([row('a', [{ id: 'i1', source: 'tvdb', key: '1' }], { tracking })])).toEqual([]);
  });
  it('skips a tvdb ref whose key is not a positive number', () => {
    expect(trackedEntries([row('a', [{ id: 'i1', source: 'tvdb', key: 'x' }, { id: 'i2', source: 'tvdb', key: '0' }])])).toEqual([]);
  });
  it('falls back to the together show when the server sends no refs', () => {
    // An old server knows no opt-in: its togethers are what a 2.4.2 phone published for.
    expect(
      trackedEntries([
        row('t', undefined, {
          tracking: undefined,
          kind: 'together',
          show: { target_source: 'tvdb', target_key: '7', title: null, poster: null },
        }),
        row('l', undefined),
      ]),
    ).toEqual([{ listId: 't', tvdbId: 7, members: 2, owned: true }]);
  });
});

describe('listsContaining', () => {
  const rows = [
    { id: 'A', refs: [{ id: '1', source: 'tvdb', key: '99' }, { id: '2', source: 'movie', key: 'Inception' }] as SharedRef[] },
    { id: 'B', refs: [{ id: '3', source: 'tvdb', key: '5' }] as SharedRef[] },
    { id: 'C', refs: [{ id: '4', source: 'movie', key: 'Heat' }] as SharedRef[] },
    { id: 'D' },
  ];
  it('finds a film by its name', () => {
    expect(listsContaining(rows, { kind: 'film', name: 'Inception' }).map((r) => r.id)).toEqual(['A']);
    expect(listsContaining(rows, { kind: 'film', name: 'Nope' })).toEqual([]);
  });
  it('finds a show by id, a re-keyed one included, never a film named like an id', () => {
    // 99 was re-keyed to 5 on this phone.
    expect(listsContaining(rows, { kind: 'show', sameShow: (k) => k === 5 || k === 99 }).map((r) => r.id)).toEqual(['A', 'B']);
    expect(listsContaining([{ id: 'X', refs: [{ id: '1', source: 'movie', key: '5' }] as SharedRef[] }], { kind: 'show', sameShow: (k) => k === 5 })).toEqual([]);
  });
});

describe('togetherCards / publishedTogether', () => {
  const { togetherCards, publishedTogether } = require('./together-pure') as typeof import('./together-pure');
  const entries = [
    { listId: 'a', tvdbId: 1, title: 'Index A', poster: 'pa', members: 2 },
    { listId: 'b', tvdbId: 2 },
    { listId: 'c', tvdbId: 3, title: 'C', members: 4 },
    { listId: 'd', tvdbId: 4, title: 'D', members: 2 },
  ];
  const details = { b: { members: [{}, {}, {}], items: [{ title: 'Detail B', poster: 'pb' }] } };
  it('takes three, preferring the cached detail over the index row', () => {
    expect(togetherCards(entries, details)).toEqual([
      { listId: 'a', tvdbId: 1, title: 'Index A', poster: 'pa', members: 2 },
      { listId: 'b', tvdbId: 2, title: 'Detail B', poster: 'pb', members: 3 },
      { listId: 'c', tvdbId: 3, title: 'C', poster: null, members: 4 },
    ]);
  });
  it('publishes titles and counts only, and nothing without a title', () => {
    const cards = togetherCards([{ listId: 'x', tvdbId: 9 }, ...entries], details);
    expect(publishedTogether(cards)).toEqual({ shows: [{ title: 'Index A', members: 2 }, { title: 'Detail B', members: 3 }] });
    expect(publishedTogether(togetherCards([{ listId: 'x', tvdbId: 9 }], {}))).toBeNull();
  });
});

describe('catchUpEpisodes', () => {
  const p = (season: number, episode: number) => ({ season, episode });
  it('marks from just after mine up to and including theirs, inside one season', () => {
    expect(catchUpEpisodes(p(1, 3), p(1, 6), counts)).toEqual([p(1, 4), p(1, 5), p(1, 6)]);
  });
  it('crosses seasons by their lengths', () => {
    expect(catchUpEpisodes(p(1, 9), p(3, 1), counts)).toEqual([
      p(1, 10),
      ...Array.from({ length: 8 }, (_, i) => p(2, i + 1)),
      p(3, 1),
    ]);
  });
  it('starts at S1E1 when I have not started', () => {
    expect(catchUpEpisodes(null, p(1, 2), counts)).toEqual([p(1, 1), p(1, 2)]);
  });
  it('is forward only: level or behind marks nothing', () => {
    expect(catchUpEpisodes(p(2, 4), p(2, 4), counts)).toEqual([]);
    expect(catchUpEpisodes(p(2, 4), p(1, 9), counts)).toEqual([]);
  });
  it('refuses to guess a season it has to cross', () => {
    expect(catchUpEpisodes(p(1, 2), p(3, 1), { 1: 10 })).toBeNull();
    // The partner's own season needs a length too: their position must exist.
    expect(catchUpEpisodes(p(1, 10), p(2, 2), { 1: 10 })).toBeNull();
    expect(catchUpEpisodes(p(1, 2), p(2, 1), { 1: 10, 2: 0 })).toBeNull();
  });
  it('never writes an episode my show does not have', () => {
    // Absolute anime numbering on their side: S1E250 against my 10.
    expect(catchUpEpisodes(p(1, 3), p(1, 250), counts)).toEqual([]);
    expect(catchUpEpisodes(null, p(1, 9999), counts)).toEqual([]);
  });
  it('ignores a specials position', () => {
    expect(catchUpEpisodes(null, p(0, 3), counts)).toEqual([]);
  });
});

describe('tracksIn / trackingOthers', () => {
  const m = (id: string, is_me: boolean, tracking?: boolean | null) => ({ id, is_me, tracking });
  it('reads my own answer, and only true is in', () => {
    expect(tracksIn({ kind: 'list', members: [m('a', true, true)] })).toBe(true);
    for (const t of [false, null]) expect(tracksIn({ kind: 'together', members: [m('a', true, t)] })).toBe(false);
  });
  it('an older server (no field): a together is in, a list is not', () => {
    expect(tracksIn({ kind: 'together', members: [m('a', true)] })).toBe(true);
    expect(tracksIn({ kind: 'list', members: [m('a', true)] })).toBe(false);
  });
  it('lists the other opted-in members, never me, never the undecided', () => {
    const d = { kind: 'list' as const, members: [m('me', true, true), m('jo', false, true), m('al', false, null), m('bo', false, false)] };
    expect(trackingOthers(d).map((x) => x.id)).toEqual(['jo']);
  });
});

describe('memberLabel (the shared list screen, 2.4.3)', () => {
  const show = (positions: { member_id: string; season: number; episode: number }[] = [], watched_by: string[] = []) => ({
    target_source: 'tvdb',
    watched_by,
    positions,
  });
  const film = (watched_by: string[] = []) => ({ target_source: 'movie', watched_by });
  const jo = { id: 'jo', tracking: true };
  it('one show, both opted in: their position (null is the caller\'s "Not started")', () => {
    expect(memberLabel([show([{ member_id: 'jo', season: 2, episode: 4 }])], jo, true)).toEqual({ kind: 'position', position: { season: 2, episode: 4 } });
    expect(memberLabel([show()], jo, true)).toEqual({ kind: 'position', position: null });
  });
  it('one show: nothing for a member who has not opted in, nothing while I have not', () => {
    for (const tracking of [null, false, undefined]) expect(memberLabel([show()], { id: 'jo', tracking }, true)).toEqual({ kind: 'none' });
    expect(memberLabel([show()], jo, false)).toEqual({ kind: 'none' });
  });
  it('films count over films only while I track — a show tick is not counted', () => {
    expect(memberLabel([show([], ['jo']), film(['jo']), film()], jo, true)).toEqual({ kind: 'count', done: 1, total: 2 });
  });
  it('while I do not track, shows are ticked, so they count too', () => {
    expect(memberLabel([show([], ['jo']), film(['jo']), film()], jo, false)).toEqual({ kind: 'count', done: 2, total: 3 });
  });
  it('two shows and no film: no label', () => {
    expect(memberLabel([show(), show()], jo, true)).toEqual({ kind: 'none' });
  });
});

describe('startedAny (the "· Plus" label, 2.4.3)', () => {
  it('a list I STARTED counts, one handed to me does not; is_owner only when the server says nothing', () => {
    expect(startedAny([{ is_owner: true, started: false }])).toBe(false);
    expect(startedAny([{ is_owner: false, started: true }])).toBe(true);
    expect(startedAny([{ is_owner: true }])).toBe(true);
    expect(startedAny([{ is_owner: false }])).toBe(false);
  });
});

describe('togetherCards and films (2.4.3)', () => {
  const { togetherCards } = require('./together-pure') as typeof import('./together-pure');
  it('never takes a film keyed like a number for the show', () => {
    const details = {
      a: {
        members: [{}, {}],
        items: [
          { target_source: 'movie', target_key: '1917', title: '1917', poster: 'film' },
          { target_source: 'tvdb', target_key: '1917', title: 'Show 1917', poster: 'show' },
        ],
      },
    };
    expect(togetherCards([{ listId: 'a', tvdbId: 1917 }], details)[0]).toMatchObject({ title: 'Show 1917', poster: 'show' });
    // A list of one film: no fallback onto it either.
    const filmOnly = { a: { members: [{}], items: [{ target_source: 'movie', target_key: '1917', title: '1917', poster: 'film' }] } };
    expect(togetherCards([{ listId: 'a', tvdbId: 1917, title: 'Idx' }], filmOnly)[0].title).toBe('Idx');
  });
});

describe('one show in two lists (2.4.3)', () => {
  const { togetherCards, publishedTogether } = require('./together-pure') as typeof import('./together-pure');
  it('is one card, the first, and is published once', () => {
    const cards = togetherCards(
      [
        { listId: 'a', tvdbId: 5, title: 'Severance', members: 2 },
        { listId: 'b', tvdbId: 5, title: 'Severance', members: 3 },
        { listId: 'b', tvdbId: 6, title: 'Andor', members: 3 },
      ],
      {},
    );
    expect(cards.map((c) => [c.listId, c.tvdbId])).toEqual([['a', 5], ['b', 6]]);
    expect(publishedTogether(cards)).toEqual({ shows: [{ title: 'Severance', members: 2 }, { title: 'Andor', members: 3 }] });
  });
});

describe('memberLabel against an older server (2.4.3)', () => {
  it('a missing tracking on a together counts as on, as trackingOthers says; on a list it does not', () => {
    const items = [{ target_source: 'tvdb', watched_by: [], positions: [{ member_id: 'jo', season: 1, episode: 2 }] }];
    expect(memberLabel(items, { id: 'jo' }, true, 'together')).toEqual({ kind: 'position', position: { season: 1, episode: 2 } });
    expect(memberLabel(items, { id: 'jo' }, true, 'list')).toEqual({ kind: 'none' });
    expect(memberLabel(items, { id: 'jo', tracking: false }, true, 'together')).toEqual({ kind: 'none' });
  });
});
