import { makeOp, opId, orderOps, parseOp, type Action } from '@/sync-ops';

/**
 * The decisions a device makes about another device's messages.
 *
 * What can be wrong here in a way nobody would notice until their library is:
 *
 *  1. TWO OPS IN THE SAME MILLISECOND COLLIDING. Ticking a season does this
 *     dozens of times; a clock-based id would drop all but one at the server's
 *     unique index, and the user would see most of a season not arrive.
 *  2. APPLY ORDER. `rate` then `unrate` leaves nothing; the other way round
 *     leaves a rating. Arrival order is not the order the person acted in.
 *  3. A NEWER BUILD'S VOCABULARY wedging an older phone. Skipping one op is
 *     right; refusing the batch would freeze that device for good.
 */

const round = (a: Action): Action | null => {
  const op = makeOp('phone', 1, a);
  return parseOp(op.kind, op.payload);
};

describe('op ids', () => {
  it('separate two ops made in the same millisecond', () => {
    const now = 1_700_000_000_000;
    const a = makeOp('phone', 1, { t: 'unwatch', show: 1, s: 1, e: 1 }, now);
    const b = makeOp('phone', 2, { t: 'unwatch', show: 1, s: 1, e: 2 }, now);
    expect(a.id).not.toBe(b.id);
  });

  it('separate two devices that both start counting at one', () => {
    expect(opId('phone', 1)).not.toBe(opId('tablet', 1));
  });
});

describe('round trip', () => {
  it.each<Action>([
    { t: 'watch', show: 72454, s: 2, e: 3, at: '2026-09-12 20:00:00' },
    { t: 'unwatch', show: 72454, s: 2, e: 3 },
    { t: 'rewatch', show: 72454, s: 2, e: 3 },
    { t: 'rate', show: 72454, s: 2, e: 3, ten: 7, stars: 4 },
    { t: 'unrate', show: 72454, s: 2, e: 3 },
    { t: 'showFlag', show: 72454, flag: 'archived', on: true },
    { t: 'showDelete', show: 72454 },
    { t: 'showAdd', show: 81189, name: 'Breaking Bad', poster: 'https://artworks.thetvdb.com/p.jpg' },
    { t: 'showAdd', show: 81189, name: '', poster: null },
    { t: 'movieWatch', name: 'Dune', on: false },
    { t: 'movieStars', name: 'Dune', ten: 7, stars: 4 },
    { t: 'movieStars', name: 'Dune', ten: null, stars: null },
    { t: 'movieRewatch', name: 'Dune' },
    { t: 'movieDelete', name: 'Dune' },
    { t: 'movieAdd', name: 'Dune', poster: null, year: '2021', tmdbId: 438631 },
  ])('survives $t', (a) => {
    expect(round(a)).toEqual(a);
  });

  it('carries a non-Latin film title intact', () => {
    expect(round({ t: 'movieDelete', name: 'الرسالة' })).toEqual({ t: 'movieDelete', name: 'الرسالة' });
  });
});

describe('what is refused', () => {
  it('skips a kind this build has never heard of, rather than failing the batch', () => {
    expect(parseOp('listReorder', '{"name":"x"}')).toBeNull();
  });

  it('skips malformed payloads', () => {
    expect(parseOp('watch', 'not json')).toBeNull();
    expect(parseOp('watch', '[]')).toBeNull();
    expect(parseOp('watch', '{"show":1,"s":2}')).toBeNull();
  });

  it('refuses a zero rating, because an unrated episode is not a zero', () => {
    expect(parseOp('rate', '{"show":1,"s":1,"e":1,"stars":0}')).toBeNull();
    expect(parseOp('rate', '{"show":1,"s":1,"e":1,"ten":0,"stars":0}')).toBeNull();
    expect(parseOp('rate', '{"show":1,"s":1,"e":1,"ten":11,"stars":5}')).toBeNull();
  });

  it('refuses a show add with no usable id', () => {
    expect(parseOp('showAdd', '{"name":"x"}')).toBeNull();
    expect(parseOp('showAdd', '{"show":0,"name":"x"}')).toBeNull();
  });

  it('refuses a flag it does not own', () => {
    expect(parseOp('showFlag', '{"show":1,"flag":"deleted","on":true}')).toBeNull();
  });

  it('refuses an empty film name, which would match every row or none', () => {
    expect(parseOp('movieDelete', '{"name":""}')).toBeNull();
  });
});

describe('apply order', () => {
  it('follows the device clock, not arrival at the server', () => {
    // The tablet pushed its afternoon while the phone was still offline with
    // its morning, so seq runs backwards against the clock.
    const ops = [
      { seq: 1, ts: 3000, kind: 'unrate', payload: '{"show":1,"s":1,"e":1}' },
      { seq: 2, ts: 1000, kind: 'rate', payload: '{"show":1,"s":1,"e":1,"stars":9}' },
    ];
    expect(orderOps(ops).map((o) => o.kind)).toEqual(['rate', 'unrate']);
  });

  it('breaks a tied clock with the sequence, so the result never depends on luck', () => {
    const ops = [
      { seq: 9, ts: 1000, kind: 'unrate', payload: '{}' },
      { seq: 4, ts: 1000, kind: 'rate', payload: '{}' },
    ];
    expect(orderOps(ops).map((o) => o.seq)).toEqual([4, 9]);
  });

  it('leaves the caller\u2019s array alone', () => {
    const ops = [{ seq: 2, ts: 2 }, { seq: 1, ts: 1 }];
    orderOps(ops);
    expect(ops[0].seq).toBe(2);
  });
});

describe('feelings and favourite characters', () => {
  it('carries the resulting state, not a toggle', () => {
    // A toggle applied twice is its own opposite, so two devices replaying the
    // same op would disagree about a thing they had both been told.
    expect(parseOp('emotion', '{"show":1,"s":2,"e":3,"emotion":7,"on":true}')).toEqual({
      t: 'emotion', show: 1, s: 2, e: 3, emotion: 7, on: true,
    });
    expect(parseOp('emotion', '{"show":1,"s":2,"e":3,"emotion":7,"on":false}')).toEqual({
      t: 'emotion', show: 1, s: 2, e: 3, emotion: 7, on: false,
    });
  });

  it('lets a favourite character be taken back', () => {
    expect(parseOp('charVote', '{"show":1,"s":2,"e":3,"name":"Finn"}')).toEqual({
      t: 'charVote', show: 1, s: 2, e: 3, name: 'Finn',
    });
    expect(parseOp('charVote', '{"show":1,"s":2,"e":3,"name":null}')).toEqual({
      t: 'charVote', show: 1, s: 2, e: 3, name: null,
    });
  });

  it('refuses an op that names no episode', () => {
    expect(parseOp('emotion', '{"emotion":7,"on":true}')).toBeNull();
    expect(parseOp('charVote', '{"name":"Finn"}')).toBeNull();
  });
});

/*
 * Taking a film's rating back has to survive the wire. `stars: null` means
 * UNRATE, and it is one keystroke away from the malformed op that has no
 * `stars` field at all — which must still be rejected.
 */
describe('unrating a film', () => {
  it('accepts an explicit null as an unrate', () => {
    expect(parseOp('movieStars', '{"name":"Heat","stars":null}')).toEqual({
      t: 'movieStars',
      name: 'Heat',
      ten: null,
      stars: null,
    });
    expect(parseOp('movieStars', '{"name":"Heat","ten":null,"stars":null}')).toEqual({
      t: 'movieStars',
      name: 'Heat',
      ten: null,
      stars: null,
    });
  });

  it('still rejects an op with no stars at all', () => {
    expect(parseOp('movieStars', '{"name":"Heat"}')).toBeNull();
  });

  it('never reads a zero as an unrate — and no build ever wrote one as a score', () => {
    expect(parseOp('movieStars', '{"name":"Heat","stars":0}')).toBeNull();
    expect(parseOp('movieStars', '{"name":"Heat","ten":0,"stars":0}')).toBeNull();
  });
});

/*
 * HALF STARS ON THE WIRE (2.0.0). A 2.0.0 phone sends `ten` and a whole-star
 * `stars` beside it; a 1.7 phone sends whole stars only. Both have to land on
 * the same ten-point value here, and the 1.7 phone must be able to read ours.
 */
describe('a film rating out of ten', () => {
  it('reads `ten` first, half star intact', () => {
    expect(parseOp('movieStars', '{"name":"Heat","ten":7,"stars":4}')).toEqual({
      t: 'movieStars',
      name: 'Heat',
      ten: 7,
      stars: 4,
    });
  });

  it('doubles a whole-star op from a build before half stars', () => {
    expect(parseOp('movieStars', '{"name":"Heat","stars":4}')).toEqual({
      t: 'movieStars',
      name: 'Heat',
      ten: 8,
      stars: 4,
    });
  });

  it('refuses a whole-star op outside one to five, rather than guessing its scale', () => {
    expect(parseOp('movieStars', '{"name":"Heat","stars":8}')).toBeNull();
  });

  it('sends the whole star a 1.7 phone can read, half rounding up', () => {
    const op = makeOp('d', 1, { t: 'movieStars', name: 'Heat', ten: 7, stars: 4 });
    expect(JSON.parse(op.payload)).toEqual({ name: 'Heat', ten: 7, stars: 4 });
  });
});

/* The same two scales for an episode's rating, from the day after films. */
describe('an episode rating out of ten', () => {
  it('reads `ten` first, half star intact', () => {
    expect(parseOp('rate', '{"show":1,"s":2,"e":3,"ten":7,"stars":4}')).toEqual({ t: 'rate', show: 1, s: 2, e: 3, ten: 7, stars: 4 });
  });

  it('doubles a whole-star op from a phone on 1.7', () => {
    expect(parseOp('rate', '{"show":1,"s":2,"e":3,"stars":4}')).toEqual({ t: 'rate', show: 1, s: 2, e: 3, ten: 8, stars: 4 });
  });

  it('refuses a whole-star op outside one to five, rather than guessing its scale', () => {
    expect(parseOp('rate', '{"show":1,"s":2,"e":3,"stars":9}')).toBeNull();
  });

  it('sends the whole star a 1.7 phone can read, half rounding up', () => {
    const op = makeOp('d', 1, { t: 'rate', show: 1, s: 2, e: 3, ten: 7, stars: 4 });
    expect(JSON.parse(op.payload)).toEqual({ show: 1, s: 2, e: 3, ten: 7, stars: 4 });
  });
});

describe('the design op', () => {
  const { parseOp, makeOp, designSnapshot, isDesignKey, DESIGN_MAX } = require('./sync-ops') as typeof import('./sync-ops');
  it('round-trips a snapshot', () => {
    const op = makeOp('d', 1, { t: 'design', keys: { profileThemeColor: '#ff0000', 'yearlyGoal:2026': '{"films":52}' } });
    expect(parseOp(op.kind, op.payload)).toEqual({ t: 'design', keys: { profileThemeColor: '#ff0000', 'yearlyGoal:2026': '{"films":52}' } });
  });
  it('never writes a key that is not part of the design', () => {
    const a = parseOp('design', JSON.stringify({ keys: { 'sync.on': '0', profileThemeColor: '#00ff00', libraryOwner: 'seed' } }));
    expect(a).toEqual({ t: 'design', keys: { profileThemeColor: '#00ff00' } });
    expect(parseOp('design', JSON.stringify({ keys: { 'sync.on': '0' } }))).toBeNull();
    expect(isDesignKey('yearlyGoal:2026')).toBe(true);
    expect(isDesignKey('yearlyGoalNudgedAt')).toBe(false);
  });
  it('sends the banner only when it has an address, and drops the blocks before going over the limit', () => {
    const meta: Record<string, string> = { profileThemeColor: '#123456', coverFrame: 'x', profileLayout: 'L'.repeat(5000) };
    const snap = designSnapshot((k) => meta[k] ?? null, 2026);
    expect(snap.coverUrl).toBeUndefined();
    expect(snap.coverFrame).toBeUndefined();
    expect(snap.profileLayout).toBeUndefined();
    expect(snap.profileThemeColor).toBe('#123456');
    expect(JSON.stringify({ keys: snap }).length).toBeLessThanOrEqual(DESIGN_MAX);
    meta.coverUrl = 'https://artworks.thetvdb.com/x.jpg';
    meta.profileLayout = '[]';
    const withCover = designSnapshot((k) => meta[k] ?? null, 2026);
    expect(withCover).toMatchObject({ coverUrl: meta.coverUrl, coverFrame: 'x', profileLayout: '[]' });
    // Never set: the goal's switches travel as their default (on); other keys stay out.
    expect(withCover.yearlyGoalOn).toBe('1');
    expect('yearlyGoalNudge' in withCover).toBe(false);
    meta.yearlyGoalOn = '';
    expect(designSnapshot((k) => meta[k] ?? null, 2026).yearlyGoalOn).toBe('');
  });
});

/**
 * OPS THE ASSISTANT WRITES (2.3.0). Claude and ChatGPT change a library only by
 * putting ops in the relay, from a device called "assistant" — the server's
 * `backend/src/mcp/library.ts` plans them and `backend/test/mcp.test.ts`
 * pins the same payloads. Every one must parse here to the action a phone's
 * own tap would have queued, or the change silently never lands.
 */
describe('ops the assistant writes', () => {
  const cases: [string, string, Action][] = [
    ['watch', '{"show":300,"s":1,"e":1,"at":"2026-11-01 12:00:00"}', { t: 'watch', show: 300, s: 1, e: 1, at: '2026-11-01 12:00:00' }],
    ['unwatch', '{"show":100,"s":1,"e":2}', { t: 'unwatch', show: 100, s: 1, e: 2 }],
    ['movieAdd', '{"name":"Arrival","poster":null,"year":"2016","tmdbId":null}', { t: 'movieAdd', name: 'Arrival', poster: null, year: '2016', tmdbId: null }],
    ['movieWatch', '{"name":"Arrival","on":true}', { t: 'movieWatch', name: 'Arrival', on: true }],
    ['rate', '{"show":100,"s":2,"e":1,"ten":7,"stars":4}', { t: 'rate', show: 100, s: 2, e: 1, ten: 7, stars: 4 }],
    ['movieStars', '{"name":"Amélie","ten":1,"stars":1}', { t: 'movieStars', name: 'Amélie', ten: 1, stars: 1 }],
    ['showFlag', '{"show":400,"flag":"followed","on":true}', { t: 'showFlag', show: 400, flag: 'followed', on: true }],
    ['emotion', '{"show":300,"s":1,"e":1,"emotion":11,"on":true}', { t: 'emotion', show: 300, s: 1, e: 1, emotion: 11, on: true }],
  ];
  it.each(cases)('%s parses to the same action a tap queues', (kind, payload, action) => {
    expect(parseOp(kind, payload)).toEqual(action);
  });
});

describe('list ops (2.6.2)', () => {
  const p = (kind: string, o: object) => parseOp(kind, JSON.stringify(o));
  it('reads a create, an add, a remove and a move', () => {
    expect(p('listCreate', { list: ' MCU ' })).toEqual({ t: 'listCreate', list: 'MCU' });
    expect(p('listAdd', { list: 'MCU', kind: 'movie', name: 'Thor', tmdbId: 10195 })).toEqual({ t: 'listAdd', list: 'MCU', kind: 'movie', name: 'Thor', tvdbId: null, tmdbId: 10195, poster: null });
    expect(p('listRemove', { list: 'MCU', name: 'Thor' })).toEqual({ t: 'listRemove', list: 'MCU', name: 'Thor' });
    expect(p('listMove', { list: 'MCU', name: 'Thor', to: 0 })).toEqual({ t: 'listMove', list: 'MCU', name: 'Thor', to: 0 });
  });
  it('refuses a show without its TheTVDB id, a bad kind, and a negative place', () => {
    expect(p('listAdd', { list: 'MCU', kind: 'show', name: 'Loki' })).toBeNull();
    expect(p('listAdd', { list: 'MCU', kind: 'book', name: 'Dune' })).toBeNull();
    expect(p('listMove', { list: 'MCU', name: 'Thor', to: -1 })).toBeNull();
    expect(p('listCreate', { list: '  ' })).toBeNull();
  });
  it('reads a rename and a delete; a blank new name is refused', () => {
    expect(p('listRename', { list: 'MCU', newName: ' Marvel ' })).toEqual({ t: 'listRename', list: 'MCU', newName: 'Marvel' });
    expect(p('listRename', { list: 'MCU', newName: ' ' })).toBeNull();
    expect(p('listDelete', { list: 'MCU' })).toEqual({ t: 'listDelete', list: 'MCU' });
  });
});
