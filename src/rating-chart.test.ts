import { chartPages, communityLine, type ChartAggregate } from '@/rating-chart';

const agg = (rows: ChartAggregate[]) => Object.fromEntries(rows.map((r) => [r.episode, r]));
const tmdb = new Map([[1, [{ episode: 1, value: 4 }]], [2, [{ episode: 1, value: 3 }]]]);
const none = new Map<number, { episode: number; value: number }[]>();

describe('chartPages', () => {
  it('a member sees the community on EVERY page, never TMDB, even where TMDB has points', () => {
    const pages = chartPages({
      seasons: [1, 2, 3],
      joined: true,
      tmdb,
      mine: none,
      community: (s) => (s === 1 ? agg([{ episode: 2, vote_count: 2, score_sum: 16, score_counts: { '8': 2 } }]) : s === 2 ? {} : null),
    });
    expect(pages.map((p) => p.community)).toEqual([true, true, true]);
    expect(pages.map((p) => p.state)).toEqual(['ready', 'empty', 'loading']);
    expect(pages[0]!.points).toEqual([{ episode: 2, value: 4 }]);
    expect(pages[0]!.votes).toBe(2);
    // the unanswered page draws nothing rather than TMDB's line
    expect(pages[2]!.points).toEqual([]);
  });

  it('a page that has not answered yet becomes the same chart once it does — only filled in', () => {
    const input = { seasons: [1], joined: true, tmdb, mine: none };
    const before = chartPages({ ...input, community: () => null })[0]!;
    const after = chartPages({ ...input, community: () => agg([{ episode: 1, vote_count: 1, score_sum: 6 }]) })[0]!;
    expect(before.community).toBe(after.community);
    expect(after.points).toEqual([{ episode: 1, value: 3 }]);
  });

  it('a non-member sees TMDB on every page, and an empty season says so', () => {
    const pages = chartPages({ seasons: [1, 2, 3], joined: false, tmdb, mine: none, community: () => null });
    expect(pages.map((p) => [p.community, p.state])).toEqual([[false, 'ready'], [false, 'ready'], [false, 'empty']]);
  });

  it('your own line makes a page ready, whatever the community has', () => {
    const mine = new Map([[1, [{ episode: 3, value: 5 }, { episode: 1, value: 2 }]]]);
    const [p] = chartPages({ seasons: [1], joined: true, tmdb, mine, community: () => ({}) });
    expect(p!.state).toBe('ready');
    expect(p!.mine.map((m) => m.episode)).toEqual([1, 3]);
  });
});

describe('communityLine', () => {
  it('an episode nobody SCORED leaves the line — no 0.0 point', () => {
    const line = communityLine(agg([
      { episode: 1, vote_count: 3, score_sum: 0, score_counts: {} },
      { episode: 2, vote_count: 1, score_sum: 10, score_counts: { '10': 1 } },
    ]));
    expect(line.points).toEqual([{ episode: 2, value: 5 }]);
  });

  it('clamps a sum that no longer matches its count', () => {
    expect(communityLine(agg([{ episode: 1, vote_count: 1, score_sum: 40 }])).points).toEqual([{ episode: 1, value: 5 }]);
  });
});
