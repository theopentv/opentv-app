/**
 * Specials never count toward what is left of a show — on either side of the
 * sum. Reported: "if I didn't see the specials, it marks it as watching, not
 * finished."
 */
import type { ShowProgress } from '@/db';

const metas: Record<number, unknown> = {};
jest.mock('@/metadata', () => ({ showMeta: (id: number) => metas[id] }));
jest.mock('@/meta-fill', () => ({ metaFillRunning: () => false }));
jest.mock('@/theme', () => ({ colors: { status: { finished: 'purple' }, green: 'green', brand: 'brand' } }));

import { caughtUp, nextEpisodeOf, progressColorOf, progressOf, regularSeen, showState } from '@/show-status';

/** An ended show: two seasons of 3, plus 4 specials. All aired long ago. */
const SHOW = 1;
const ep = { air: '2010-01-01' };
metas[SHOW] = {
  status: 'Ended',
  totalEpisodes: 6,
  seasons: { '0': { count: 4 }, '1': { count: 3 }, '2': { count: 3 } },
  episodes: Object.fromEntries(
    ['0-1', '0-2', '0-3', '0-4', '1-1', '1-2', '1-3', '2-1', '2-2', '2-3'].map((k) => [k, ep]),
  ),
};

const sp = (o: Partial<ShowProgress>): ShowProgress => ({
  tvdbId: SHOW,
  name: 'X',
  posterUrl: null,
  followed: 1,
  archived: 0,
  finished: 0,
  episodesSeen: 0,
  addedAt: null,
  watched: 0,
  specials: 0,
  lastWatchedAt: '2020-01-01 00:00:00',
  nextSeason: 1,
  nextEpisode: 1,
  ...o,
});

describe('regularSeen', () => {
  it('takes watched specials back out', () => {
    expect(regularSeen({ watched: 9, episodesSeen: 0, specials: 3 })).toBe(6);
    expect(regularSeen({ watched: 2, episodesSeen: 9, specials: 2 })).toBe(7);
    expect(regularSeen({ watched: 0, episodesSeen: 0, specials: 0 })).toBe(0);
  });
});

describe('a show whose only unwatched episodes are specials', () => {
  // all 6 regular watched, no specials
  const done = sp({ watched: 6, episodesSeen: 6, nextSeason: 2, nextEpisode: 4 });

  it('is finished, full and purple', () => {
    expect(caughtUp(done)).toBe(true);
    expect(showState(done)).toBe('finished');
    expect(progressOf(done)).toBe(1);
    expect(progressColorOf(done)).toBe('purple');
  });

  it('has no next episode, so it leaves Watch Next', () => {
    expect(nextEpisodeOf(done)).toBeNull();
  });

  it('is up to date, not finished, while the show still runs', () => {
    metas[2] = { ...(metas[SHOW] as object), status: 'Continuing' };
    expect(showState({ ...done, tvdbId: 2 })).toBe('upToDate');
  });
});

describe('a show with an unwatched regular episode', () => {
  it('is still watching, even when watched specials outnumber the gap', () => {
    // 5 regular + 3 specials = 8 rows, more than the 6 regular episodes
    const s = sp({ watched: 8, episodesSeen: 8, specials: 3, nextSeason: 2, nextEpisode: 3 });
    expect(caughtUp(s)).toBe(false);
    expect(showState(s)).toBe('watching');
    expect(progressColorOf(s)).toBe('brand');
    expect(nextEpisodeOf(s)).toEqual({ season: 2, episode: 3 });
  });

  it('points a specials-only viewer at S1E1, never a special', () => {
    // what getShowProgress gives a show with only season-0 rows
    const s = sp({ watched: 2, episodesSeen: 2, specials: 2, nextSeason: 1, nextEpisode: 1 });
    expect(showState(s)).toBe('watching');
    expect(nextEpisodeOf(s)).toEqual({ season: 1, episode: 1 });
  });
});
