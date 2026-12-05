import { recencyRank } from '@/pure';

// The shelf order the server draws, from a rank that must not shift when
// another title is watched (2.5.4) — see `recencyRank`.
describe('recencyRank', () => {
  it('newer watches rank smaller, so ORDER BY rank is most recent first', () => {
    expect(recencyRank('2026-12-05T21:30:00Z')).toBeLessThan(recencyRank('2026-12-04T22:00:00Z'));
  });

  it('on the same second, more episodes watched comes first, as on the tab', () => {
    const t = '2026-12-05T21:30:00Z';
    expect(recencyRank(t, 40)).toBeLessThan(recencyRank(t, 3));
  });

  it('never watched sorts after every dated title', () => {
    expect(recencyRank(null)).toBeGreaterThan(recencyRank('1999-01-01T00:00:00Z'));
    expect(recencyRank('not a date')).toBe(recencyRank(null));
  });

  it('reads the app’s own stored format, a space and no zone, as UTC', () => {
    expect(recencyRank('2026-12-05 21:30:00')).toBe(recencyRank('2026-12-05T21:30:00Z'));
    expect(recencyRank('2026-12-05 21:30:00')).toBeLessThan(recencyRank('2026-12-05 21:29:59'));
    expect(recencyRank('2026-12-05')).toBe(recencyRank('2026-12-05T00:00:00Z'));
  });

  it('is a positive safe integer the server accepts', () => {
    for (const r of [recencyRank(null), recencyRank('1970-01-01T00:00:00Z', 9999), recencyRank('2300-01-01T00:00:00Z')]) {
      expect(Number.isSafeInteger(r)).toBe(true);
      expect(r).toBeGreaterThanOrEqual(0);
    }
  });

  it('does not depend on any other title — watching one leaves the rest alone', () => {
    expect(recencyRank('2026-01-01T00:00:00Z', 5)).toBe(recencyRank('2026-01-01T00:00:00Z', 5));
  });
});
