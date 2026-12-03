/**
 * What each page of the show screen's season-ratings chart draws, decided in
 * one place so it can be tested.
 *
 * THE SOURCE IS DECIDED ONCE, FOR THE SHOW, and that is the fix. Each page used
 * to pick its own: community if that season's aggregates had points, TMDB
 * otherwise. A season not yet fetched therefore appeared as "TMDB ratings" with
 * TMDB's line (or, on a TheTVDB-sourced show, an empty grid), and a moment later
 * the request for that page landed and the SAME page turned into "Community
 * ratings" with a different line and a vote count. The owner's words, swiping
 * Doctor Who: "it shows this and then that". The heading also changed from page
 * to page, so the chart never said the same thing twice.
 *
 * Now: a member sees the community on every page, a non-member sees TMDB on
 * every page. A member's season that has not answered yet is `loading` — drawn
 * as nothing rather than as TMDB's line — so the only change it ever makes is to
 * FILL IN, never to replace one chart with another.
 */
import { communityScore, communityScoreFromCounts } from '@/pure';

type Point = { episode: number; value: number };

/** The fields of a community aggregate this chart reads. */
export type ChartAggregate = {
  episode: number;
  vote_count: number;
  score_sum: number;
  score_counts?: Record<string, number> | null;
};

export type ChartPage = {
  season: number;
  /** Everybody else's line: the community's for a member, TMDB's otherwise. */
  points: Point[];
  /** Your own line, always — it is local and never waits on anything. */
  mine: Point[];
  community: boolean;
  votes: number;
  avg: number;
  /** loading: the community has not answered for this season yet.
   *  empty: answered, and there is nothing to draw at all. */
  state: 'loading' | 'empty' | 'ready';
};

/** The community's line for one season, plus how many people it speaks for. */
export function communityLine(agg: Record<number, ChartAggregate>): { points: Point[]; votes: number } {
  const rows = Object.values(agg)
    .filter((a) => a.vote_count > 0)
    .sort((a, b) => a.episode - b.episode);
  return {
    points: rows.flatMap((a) => {
      /*
       * THE DISTRIBUTION, NOT THE SUM. `score_sum / vote_count` counts
       * emotions-only votes as zeros — see `communityScoreFromCounts`. The old
       * sum stays as the fallback for rows cached before the server carried a
       * distribution, so an old cache degrades rather than disappears.
       *
       * THE FALLBACK IS FOR A MISSING FIELD, NOT AN EMPTY ONE. An episode
       * people only reacted to comes back with `score_counts: {}` — nobody
       * scored it — and falling through to `score_sum / vote_count` turned
       * that honest "no score" into a hard 0.0 at the bottom of the chart.
       */
      const s =
        a.score_counts === undefined
          ? communityScore(a.vote_count, a.score_sum)
          : communityScoreFromCounts(a.score_counts);
      // NO SCORE MEANS NO POINT — never `?? 0`, which undid the fix above once.
      if (s == null) return [];
      // clamped, not trusted: a rollup mid-repair can hold a sum that no longer
      // matches its count, and a point off the axis draws off-screen
      return [{ episode: a.episode, value: Math.max(0, Math.min(5, s / 2)) }];
    }),
    votes: rows.reduce((n, a) => n + a.vote_count, 0),
  };
}

/**
 * One page per season. `community(season)` answers the season's aggregates,
 * or null when they have not been answered yet (a member only).
 */
export function chartPages(input: {
  seasons: readonly number[];
  joined: boolean;
  tmdb: ReadonlyMap<number, Point[]>;
  mine: ReadonlyMap<number, Point[]>;
  community: (season: number) => Record<number, ChartAggregate> | null;
}): ChartPage[] {
  return input.seasons.map((season) => {
    const mine = (input.mine.get(season) ?? []).slice().sort((a, b) => a.episode - b.episode);
    if (!input.joined) {
      const points = input.tmdb.get(season) ?? [];
      const state = points.length || mine.length ? 'ready' : 'empty';
      return { season, points, mine, community: false, votes: 0, avg: 0, state };
    }
    const agg = input.community(season);
    if (agg == null) return { season, points: [], mine, community: true, votes: 0, avg: 0, state: 'loading' };
    const { points, votes } = communityLine(agg);
    const avg = points.length ? points.reduce((a, b) => a + b.value, 0) / points.length : 0;
    const state = points.length || mine.length ? 'ready' : 'empty';
    return { season, points, mine, community: true, votes: points.length ? votes : 0, avg, state };
  });
}
