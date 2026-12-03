import {
  MIN_EPISODE_VOTES,
  MIN_SEASON_EPISODES,
  chartPages,
  communityLine,
  type ChartAggregate,
} from "@/rating-chart";

const agg = (rows: ChartAggregate[]) =>
  Object.fromEntries(rows.map((r) => [r.episode, r]));
const tmdb = new Map([
  [1, [{ episode: 1, value: 4 }]],
  [2, [{ episode: 1, value: 3 }]],
]);
const none = new Map<number, { episode: number; value: number }[]>();
// three scores of 8 → 4.0 on the chart's five-point scale
const solid = (episode: number, n = MIN_EPISODE_VOTES): ChartAggregate => ({
  episode,
  vote_count: n,
  score_sum: 8 * n,
  score_counts: { "8": n },
});
const page = (rows: ChartAggregate[], mineFor: typeof none = none) =>
  chartPages({
    seasons: [1],
    joined: true,
    tmdb,
    mine: mineFor,
    community: () => agg(rows),
  })[0]!;

describe("chartPages", () => {
  it("a member sees the community on EVERY page, never TMDB, even where TMDB has points", () => {
    const pages = chartPages({
      seasons: [1, 2, 3],
      joined: true,
      tmdb,
      mine: none,
      community: (s) =>
        s === 1 ? agg([solid(1), solid(2), solid(3)]) : s === 2 ? {} : null,
    });
    expect(pages.map((p) => p.community)).toEqual([true, true, true]);
    expect(pages.map((p) => p.state)).toEqual(["ready", "empty", "loading"]);
    expect(pages[0]!.points.map((p) => p.value)).toEqual([4, 4, 4]);
    expect(pages[0]!.votes).toBe(3 * MIN_EPISODE_VOTES);
    // the unanswered page draws nothing rather than TMDB's line
    expect(pages[2]!.points).toEqual([]);
  });

  it("a page that has not answered yet becomes the same chart once it does — only filled in", () => {
    const input = { seasons: [1], joined: true, tmdb, mine: none };
    const before = chartPages({ ...input, community: () => null })[0]!;
    const after = chartPages({
      ...input,
      community: () => agg([solid(1), solid(2), solid(3)]),
    })[0]!;
    expect(before.community).toBe(after.community);
    expect(after.points.map((p) => p.episode)).toEqual([1, 2, 3]);
  });

  it("a non-member sees TMDB on every page, and an empty season says so", () => {
    const pages = chartPages({
      seasons: [1, 2, 3],
      joined: false,
      tmdb,
      mine: none,
      community: () => null,
    });
    expect(pages.map((p) => [p.community, p.state])).toEqual([
      [false, "ready"],
      [false, "ready"],
      [false, "empty"],
    ]);
  });

  it("your own line makes a page ready, whatever the community has", () => {
    const mine = new Map([
      [
        1,
        [
          { episode: 3, value: 5 },
          { episode: 1, value: 2 },
        ],
      ],
    ]);
    const [p] = chartPages({
      seasons: [1],
      joined: true,
      tmdb,
      mine,
      community: () => ({}),
    });
    expect(p!.state).toBe("ready");
    expect(p!.mine.map((m) => m.episode)).toEqual([1, 3]);
  });
});

describe("communityLine", () => {
  it("an episode nobody SCORED leaves the line — no 0.0 point", () => {
    const line = communityLine(
      agg([
        { episode: 1, vote_count: 3, score_sum: 0, score_counts: {} },
        { episode: 2, vote_count: 3, score_sum: 30, score_counts: { "10": 3 } },
      ]),
    );
    expect(line.points).toEqual([{ episode: 2, value: 5 }]);
  });

  it("clamps a sum that no longer matches its count", () => {
    expect(
      communityLine(agg([{ episode: 1, vote_count: 3, score_sum: 120 }]))
        .points,
    ).toEqual([{ episode: 1, value: 5 }]);
  });
});

describe("thin community data", () => {
  it("the thresholds are three and three", () => {
    expect(MIN_EPISODE_VOTES).toBe(3);
    expect(MIN_SEASON_EPISODES).toBe(3);
  });

  it("an episode with fewer than MIN_EPISODE_VOTES scores is not a point", () => {
    const line = communityLine(
      agg([solid(1, MIN_EPISODE_VOTES - 1), solid(2)]),
    );
    expect(line.points.map((p) => p.episode)).toEqual([2]);
    expect(line.votes).toBe(MIN_EPISODE_VOTES);
    expect(line.seasonVotes).toBe(2 * MIN_EPISODE_VOTES - 1);
  });

  it("reactions are not scores: they count toward neither the threshold nor the total", () => {
    const line = communityLine(
      agg([
        { episode: 1, vote_count: 5, score_sum: 0, score_counts: { "8": 2 } },
      ]),
    );
    expect(line.points).toEqual([]);
    expect(line.seasonVotes).toBe(2);
  });

  it("Doctor Who S10 — four single votes — is a thin page, not a line, and claims no average", () => {
    const p = page([1, 2, 3, 12].map((e) => solid(e, 1)));
    expect(p.state).toBe("thin");
    expect(p.points).toEqual([]);
    expect(p.seasonVotes).toBe(4);
    expect(p.votes).toBe(0);
    expect(p.avg).toBe(0);
  });

  it("fewer than MIN_SEASON_EPISODES qualifying episodes is thin; that many is a line", () => {
    expect(page([solid(1), solid(2)]).state).toBe("thin");
    const p = page([solid(1), solid(2), solid(5)]);
    expect(p.state).toBe("ready");
    expect(p.points.map((x) => x.episode)).toEqual([1, 2, 5]);
    expect(p.votes).toBe(3 * MIN_EPISODE_VOTES);
    expect(p.avg).toBe(4);
  });

  it("the subtitle count is the votes behind the line, not stray single votes beside it", () => {
    const p = page([solid(1), solid(2), solid(3), solid(9, 1)]);
    expect(p.points.map((x) => x.episode)).toEqual([1, 2, 3]);
    expect(p.votes).toBe(3 * MIN_EPISODE_VOTES);
    expect(p.seasonVotes).toBe(3 * MIN_EPISODE_VOTES + 1);
  });

  it("your own line still draws on a thin page", () => {
    const p = page([solid(1, 1)], new Map([[1, [{ episode: 1, value: 5 }]]]));
    expect(p.state).toBe("thin");
    expect(p.mine).toEqual([{ episode: 1, value: 5 }]);
  });

  it('no scores at all is still "nobody has rated", not thin', () => {
    expect(
      page([{ episode: 1, vote_count: 2, score_sum: 0, score_counts: {} }])
        .state,
    ).toBe("empty");
  });
});
