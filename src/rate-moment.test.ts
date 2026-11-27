import { askedRecently, rateMomentAfterMark } from '@/rate-moment';

describe('rateMomentAfterMark', () => {
  const base = { owner: 'imported' as const, total: 4000, marks: 1, marksDone: false };
  it('an imported library is not asked on its first tap, however large', () => {
    expect(rateMomentAfterMark(base)).toBeNull();
  });
  it('asks on the 10th tap, imported or fresh', () => {
    expect(rateMomentAfterMark({ ...base, marks: 10 })).toBe('marks');
    expect(rateMomentAfterMark({ ...base, owner: 'fresh', total: 10, marks: 10 })).toBe('marks');
  });
  it('the 10-marks moment is spent once used', () => {
    expect(rateMomentAfterMark({ ...base, marks: 40, marksDone: true })).toBeNull();
  });
  it('keeps the fresh 25-episode rule', () => {
    expect(rateMomentAfterMark({ owner: 'fresh', total: 25, marks: 3, marksDone: true })).toBe('fresh');
    expect(rateMomentAfterMark({ owner: 'fresh', total: 24, marks: 3, marksDone: true })).toBeNull();
  });
  it('never the demo library', () => {
    expect(rateMomentAfterMark({ owner: 'seed', total: 900, marks: 50, marksDone: false })).toBeNull();
  });
});

describe('askedRecently', () => {
  const day = 86_400_000;
  const now = Date.parse('2026-11-12T12:00:00Z');
  it('never asked, or an unreadable stamp, is not recent', () => {
    expect(askedRecently(null, now)).toBe(false);
    expect(askedRecently('garbage', now)).toBe(false);
  });
  it('holds for 120 days, then lets the next ask through', () => {
    expect(askedRecently(new Date(now - 7 * day).toISOString(), now)).toBe(true);
    expect(askedRecently(new Date(now - 119 * day).toISOString(), now)).toBe(true);
    expect(askedRecently(new Date(now - 120 * day).toISOString(), now)).toBe(false);
  });
});
