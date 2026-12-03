/**
 * What everyone else thought — the numbers half of the community.
 *
 * Two directions, and they are deliberately asymmetric:
 *
 *   READ  `GET /v1/aggregates` — open, unauthenticated, edge-cached. One call
 *         per season, cached in `meta` for the same 5 minutes the server's
 *         `Cache-Control` advertises, so swiping through a season costs one
 *         request rather than one per episode.
 *
 *   WRITE `POST /v1/ratings` — fire and forget. The local rating is already
 *         written and is the source of truth; the server copy is a bonus. A
 *         failure here is never retried, never surfaced, never allowed to
 *         reach a screen. If every call in this file failed forever the
 *         tracker would keep working and the user would not be told, because
 *         there is nothing they could do and nothing of theirs was lost.
 *
 * Not joined → nothing at all. No request, no cache write, no placeholder.
 */
import { useEffect, useState } from 'react';

import { track } from '@/analytics';
import { api } from '@/api';
import { getToken, isJoined, useJoined } from '@/community-session';
import { getMeta, setMeta } from '@/db';
import { EMOTION_NAMES, aggregateFresh, characterWhere, safeCharacterName, type EmotionName } from '@/pure';

/** The server's allow-list, mirrored from `backend/src/pure.ts` (`EMOTIONS`).
 *
 *  Not decoration: the server interpolates an emotion name into a JSON path in
 *  the aggregate upsert, so anything outside this list is rejected at the
 *  border. Sending one would earn a silent 400 on a fire-and-forget call — the
 *  worst kind of bug, because nothing would ever say so.
 *
 *  It LIVES in `pure.ts` now and is re-exported here under its original name.
 *  The archive seeder needs the same twelve, in the same order, to turn a local
 *  emotion INDEX into a name; two copies of an order-sensitive list is how a
 *  seeded "shocked" quietly becomes somebody else's "frustrated". One list, in
 *  the file the tests can reach, with both callers pointing at it. */
export const COMMUNITY_EMOTIONS = EMOTION_NAMES;
export type CommunityEmotion = EmotionName;

export function isCommunityEmotion(v: string): v is CommunityEmotion {
  return (COMMUNITY_EMOTIONS as readonly string[]).includes(v);
}

/** One row of `GET /v1/aggregates`, exactly as `shapeAggregate` returns it. */
export type Aggregate = {
  season: number;
  episode: number;
  vote_count: number;
  /** Raw on purpose — see `communityScore` in pure.ts for why. */
  score_sum: number;
  emotion_counts: Record<string, number>;
  /** The distribution behind the mean, keyed "2".."10" — what the design's
   *  column under the stars is actually made of. Optional because a cache
   *  entry written before this field existed will not carry it, and because
   *  the server sends `{}` for rows the nightly recount has not backfilled;
   *  `starPercents` reads either as "no data" without a special case. */
  score_counts?: Record<string, number>;
};

/** A season's aggregates, keyed by episode number. */
export type SeasonAggregates = Record<number, Aggregate>;

/**
 * Screens currently showing a percentage.
 *
 * THE CACHE IS SQLITE, WHICH REACT CANNOT OBSERVE. Every hook here reads it
 * during render and re-renders only when its own effect tells it to — and an
 * effect keyed on `[joined, source, key]` does not run when the user votes,
 * because voting changes none of those. So a vote wrote a fresher number into
 * the cache and the screen went on showing the older one until it was closed
 * and opened again. That is the whole of "I have to reopen it to see my
 * rating", and of "it doesn't count my choice": the number on screen was from
 * before the vote, so of course it excluded it.
 *
 * `postRating` calls `notifyAggregates` after it folds the server's reply in;
 * every mounted hook re-reads. A Set of thunks rather than an event emitter —
 * there is one event and it carries nothing.
 */
const listeners = new Set<() => void>();

function notifyAggregates(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // one screen's re-render must not stop another's
    }
  }
}

/**
 * Targets whose vote is still in the air.
 *
 * WHY THIS EXISTS. Revealing the percentages the instant a star is tapped
 * showed the rollup as it was BEFORE the vote — one voter, so "100%" — and
 * then corrected it to "50%" a moment later when the server's answer arrived.
 * A number that appears and then changes under the reader's eye is worse than
 * one that appears a beat later: the first reading was never true, and it is
 * the one that sticks.
 *
 * So a vote marks its target in flight, the screens hide the percentages while
 * it is, and what finally appears is the settled figure. Calculate, then show.
 */
const inFlight = new Map<string, VoteSettling>();

/** Which half of a vote is still settling. */
export type VoteSettling = { score: boolean; emotions: boolean };

const NOTHING_SETTLING: VoteSettling = { score: false, emotions: false };

/** One target, precisely: a film, a show, or one episode of one season. */
function flightKey(source: string, key: string, season: number | null, episode: number | null): string {
  return `${source}:${key}:${season ?? -1}:${episode ?? -1}`;
}

/**
 * Which half of this target's vote is still settling.
 *
 * PER HALF, not per target, and that is the whole point. Rating a film does
 * not change a single feeling's percentage — the two live in different columns
 * of the rollup — so blanking the twelve faces while a star vote flies is a
 * flicker with no information in it. Tapping a star now settles only the
 * stars, and tapping a face only the faces.
 *
 * Subscribes to the same notification the caches do, so it clears on the very
 * render that has the real number ready.
 */
export function useVoteSettling(
  source: RatingPost['source'],
  key: string | null | undefined,
  season: number | null = null,
  episode: number | null = null,
): VoteSettling {
  const id = key ? flightKey(source, key, season, episode) : null;
  const [settling, setSettling] = useState<VoteSettling>(
    () => (id ? inFlight.get(id) : null) ?? NOTHING_SETTLING,
  );

  useEffect(() => {
    if (!id) return;
    const check = () => setSettling(inFlight.get(id) ?? NOTHING_SETTLING);
    check();
    return onAggregates(check);
  }, [id]);

  return settling;
}

/**
 * When this device last voted on a target — and why that has to be remembered.
 *
 * `GET /v1/aggregates` is deliberately edge-cached: `public, max-age=300,
 * stale-while-revalidate=3600`, so a percentage everybody reads is answered
 * once for everybody. That is right for readers and wrong for the one person
 * who has just voted: their next fetch is served the response that was cached
 * BEFORE their vote, which overwrites the correct rollup the POST folded in
 * and puts the old number back on screen. Close the film, open it again, and
 * the rating has reverted — for up to five minutes, and up to an hour while
 * the stale-while-revalidate window lasts.
 *
 * So a fetch made soon after this device voted carries a cache-buster, which
 * makes it a different URL to every cache between here and the database. It
 * costs one uncached request per vote, at exactly the moment correctness
 * matters more than a shared cache does. Everybody else's reads are untouched.
 */
const votedAt = new Map<string, number>();

/** Target-level: a show's seasons share one key, so any vote freshens them all. */
function voteScope(source: string, key: string): string {
  return `${source}:${key}`;
}

/** `&_v=…` while this device's own vote is newer than the edge's copy. */
function cacheBuster(source: string, key: string, nowMs: number): string {
  const at = votedAt.get(voteScope(source, key));
  return at !== undefined && nowMs - at < TTL_MS ? `&_v=${at}` : '';
}

/** Subscribe for the lifetime of a component; returns the unsubscribe. */
function onAggregates(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

type CacheEntry = { fetchedAt: number; items: Aggregate[] };

/** Matches `CACHE_CONTROL` in `backend/src/routes/ratings.ts`: max-age=300. */
const TTL_MS = 5 * 60 * 1000;

function cacheKey(showTvdbId: number, season: number): string {
  return `agg:tvdb:${showTvdbId}:${season}`;
}

function byEpisode(items: readonly Aggregate[]): SeasonAggregates {
  const out: SeasonAggregates = {};
  for (const it of items) out[it.episode] = it;
  return out;
}

/** Anything at all wrong with the stored blob reads as "no cache". */
function readCache(showTvdbId: number, season: number): CacheEntry | null {
  try {
    const raw = getMeta(cacheKey(showTvdbId, season));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const e = parsed as { fetchedAt?: unknown; items?: unknown };
    if (typeof e.fetchedAt !== 'number' || !Array.isArray(e.items)) return null;
    return { fetchedAt: e.fetchedAt, items: e.items as Aggregate[] };
  } catch {
    // Corrupt JSON, or the database is momentarily unavailable. Either way the
    // honest answer is "nothing cached" — never a thrown error mid-render.
    return null;
  }
}

function writeCache(showTvdbId: number, season: number, entry: CacheEntry): void {
  try {
    setMeta(cacheKey(showTvdbId, season), JSON.stringify(entry));
  } catch {
    // A cache that cannot be written is a cache miss next time. Not a failure.
  }
}

/**
 * The cached season, synchronously, for use during render — the way every
 * other screen in this app reads its state. Empty when there is nothing
 * cached, stale or otherwise: staleness decides whether to REFETCH, not
 * whether to show. Showing a four-hour-old vote count beats showing a blank
 * while a request flies.
 */
export function readSeasonAggregates(showTvdbId: number, season: number): SeasonAggregates {
  const entry = readCache(showTvdbId, season);
  return entry ? byEpisode(entry.items) : {};
}

/**
 * True when a real season fetch has written this season — not merely the
 * library prefetch, which files a few rated episodes under `fetchedAt: 0`
 * (see `fileAggregate` in community-prefetch.ts). Stale counts as complete:
 * staleness decides whether to refetch, not whether the answer is whole.
 */
export function seasonComplete(showTvdbId: number, season: number): boolean {
  const entry = readCache(showTvdbId, season);
  return !!entry && entry.fetchedAt > 0;
}

/**
 * Refresh a season from the server, unless the cache is still fresh.
 *
 * Resolves with the season's map — from the network, or from a cache that was
 * still fresh — and null only when there is genuinely nothing to show (not
 * joined, or the request failed with nothing cached). Never rejects: every
 * caller of this is a background effect, and an unhandled rejection in one is a
 * redbox in development for a number nobody was waiting on.
 *
 * A FRESH CACHE RETURNS THE DATA, IT DOES NOT RETURN NULL. That distinction is
 * the whole of the "blank until the second visit" bug: the hooks below can only
 * tell React the SQLite-backed cache moved by re-rendering, and they used to
 * re-render only when this resolved non-null. A second effect run landing
 * inside the five-minute TTL — which is what a screen whose community key
 * settles a beat after first paint always produces — therefore wrote nothing,
 * said nothing, and left the empty first paint on screen.
 *
 * No auth header. The endpoint is open by design — a percentage is public, and
 * a bearer token on the one request the edge can answer for everybody at once
 * would defeat the cache it was built for.
 */
export async function fetchSeasonAggregates(
  showTvdbId: number,
  season: number,
  force = false,
): Promise<SeasonAggregates | null> {
  if (!isJoined()) return null;

  const cached = readCache(showTvdbId, season);
  if (!force && cached && aggregateFresh(cached.fetchedAt, Date.now(), TTL_MS)) {
    return byEpisode(cached.items);
  }

  try {
    const res = await api<{ items?: Aggregate[] }>(
      `/v1/aggregates?source=tvdb&key=${encodeURIComponent(String(showTvdbId))}&season=${season}` +
        cacheBuster('tvdb', String(showTvdbId), Date.now()),
    );
    const items = Array.isArray(res?.items) ? res.items : [];
    writeCache(showTvdbId, season, { fetchedAt: Date.now(), items });
    return byEpisode(items);
  } catch {
    // Offline, timeout, a 500, an edge error page. The cached numbers stand and
    // the user is told nothing — they did not ask for this request.
    return cached ? byEpisode(cached.items) : null;
  }
}

/**
 * The whole season, read from cache immediately and refreshed behind the
 * scenes. One request per season per five minutes, issued when the episode
 * screen opens, so paging between episodes costs nothing.
 *
 * Returns an empty map when not joined, which is what makes "render nothing
 * when not joined" fall out of the data rather than out of a branch in the UI.
 */
export function useSeasonAggregates(showTvdbId: number | undefined, season: number): SeasonAggregates {
  return useSeasonAggregatesAnswer(showTvdbId, season).data;
}

/**
 * `useSeasonAggregates`, plus whether the season has ANSWERED: a complete
 * season fetch is cached, or this mount's request has settled (offline
 * included). An empty map alone cannot tell "nobody voted" from "not asked
 * yet", and the show screen's chart has to draw those two differently or it
 * flips from one to the other in front of the reader.
 *
 * In state for the same reason the data is — see below.
 */
export function useSeasonAggregatesAnswer(
  showTvdbId: number | undefined,
  season: number,
): { data: SeasonAggregates; answered: boolean } {
  const joined = useJoined();
  // Nothing is held in state: the cache is SQLite and SQLite is read during
  // render everywhere else in this app. The counter exists only to say "the
  // background refresh landed, read it again" — the same shape as `bumpMeta`
  // in the episode screen. Keeping a copy in state would be a second source of
  // truth for the same rows, and would need a synchronous setState inside the
  // effect to stay level with it.
  /**
   * THE VALUE LIVES IN STATE. It used to be read from SQLite during render,
   * with a counter bumped to force a re-read — and React Compiler compiled
   * that away. It sees `readSeasonAggregates(showTvdbId, season)`, caches the
   * result against those two arguments, and a counter that the call does not
   * use is not part of the cache key. Naming it in a useMemo dependency list
   * did not help either: the compiler dropped it, and the emitted guard was
   * `if ($[8] !== joined || $[9] !== key || $[10] !== source)` with no tick in
   * sight. A vote changed none of those, so every re-render handed back the
   * same memoised object and the screen kept the pre-vote number until it was
   * unmounted and rebuilt.
   *
   * State cannot be optimised away. `setValue` from the subscription is a real
   * React update, and the read happens in a callback the compiler has no
   * licence to memoise.
   */
  /**
   * THE VALUE CARRIES THE SEASON IT BELONGS TO, and that is not bookkeeping.
   *
   * Holding the numbers alone meant that asking for a different season kept
   * answering with the OLD one until the fetch landed — so swiping a season
   * chart drew season two's axis under season one's numbers for a beat and
   * then corrected itself. On a phone that reads as the chart being wrong,
   * which is worse than the chart being slow.
   *
   * The key is reset DURING RENDER when the season changes, which is React's
   * own answer to state derived from props: it re-renders immediately, before
   * anything is painted, so no frame ever shows one season's line against
   * another's figures. The cache read is safe to memoise here because the
   * season is part of its arguments; the case the compiler used to ruin — a
   * vote changing numbers for the SAME season — is handled by the
   * subscription below, which is a real update.
   */
  const [held, setHeld] = useState<{ season: number; data: SeasonAggregates; answered: boolean }>(() => ({
    season,
    data: isJoined() && showTvdbId ? readSeasonAggregates(showTvdbId, season) : {},
    answered: isJoined() && !!showTvdbId && seasonComplete(showTvdbId, season),
  }));
  if (held.season !== season) {
    setHeld({
      season,
      data: isJoined() && showTvdbId ? readSeasonAggregates(showTvdbId, season) : {},
      answered: isJoined() && !!showTvdbId && seasonComplete(showTvdbId, season),
    });
  }
  const value = held.season === season ? held.data : {};
  const answered = held.season === season && held.answered;

  useEffect(() => {
    if (!joined || !showTvdbId) return;
    let alive = true;
    const reread = (settled: boolean) => {
      if (alive)
        setHeld((h) => ({
          season,
          data: readSeasonAggregates(showTvdbId, season),
          answered: settled || (h.season === season && h.answered) || seasonComplete(showTvdbId, season),
        }));
    };
    // Two ways the cache moves: somebody voted on this device, or the
    // background refresh landed. Both end here.
    const off = onAggregates(() => reread(false));
    // A fresh cache resolves immediately rather than answering null — see
    // `fetchSeasonAggregates` — so this also covers a change of season.
    void fetchSeasonAggregates(showTvdbId, season).then(() => reread(true));
    return () => {
      alive = false;
      off();
    };
  }, [joined, showTvdbId, season]);

  return joined && showTvdbId ? { data: value, answered } : { data: {}, answered: false };
}

// ── one target, for the screens that are not a season ────────────────────────

/** A film's own rollup, cached under its own key. Three colon-separated parts
 *  where the season cache has four, so the two namespaces cannot collide. */
function targetCacheKey(source: RatingPost['source'], key: string): string {
  return `agg:${source}:${key}`;
}

function readTargetCache(source: RatingPost['source'], key: string): CacheEntry | null {
  try {
    const raw = getMeta(targetCacheKey(source, key));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const e = parsed as { fetchedAt?: unknown; items?: unknown };
    if (typeof e.fetchedAt !== 'number' || !Array.isArray(e.items)) return null;
    return { fetchedAt: e.fetchedAt, items: e.items as Aggregate[] };
  } catch {
    return null;
  }
}

/**
 * One target's rollup, via the `t=` list form: `t=title:<key>`.
 *
 * A film has no season to batch by, so the season URL would be a lie here —
 * `source=title&key=…` with no season means season -1, which is right, but the
 * list form is the shape the server documents for "a mixed screen, e.g. a
 * watchlist of films" and it is the one that will still work when the films tab
 * asks for twenty at once. Season and episode are omitted, which `parseTargets`
 * reads as the film's own row (-1/-1) — the same row `postRating` writes to
 * with `season: null, episode: null`.
 *
 * Same five-minute TTL as the season cache, for the same reason: it is the
 * `max-age` the server itself advertises.
 */
export async function fetchTargetAggregate(
  source: RatingPost['source'],
  key: string,
  force = false,
): Promise<Aggregate | null> {
  if (!isJoined() || !key) return null;

  const cached = readTargetCache(source, key);
  // Fresh cache → the CACHED ROW, not null. See `fetchSeasonAggregates`.
  if (!force && cached && aggregateFresh(cached.fetchedAt, Date.now(), TTL_MS)) {
    return cached.items[0] ?? null;
  }

  try {
    const res = await api<{ items?: Aggregate[] }>(
      `/v1/aggregates?t=${encodeURIComponent(`${source}:${key}`)}` + cacheBuster(source, key, Date.now()),
    );
    const items = Array.isArray(res?.items) ? res.items : [];
    try {
      setMeta(targetCacheKey(source, key), JSON.stringify({ fetchedAt: Date.now(), items }));
    } catch {
      // an unwritable cache is a miss next time, not a failure
    }
    return items[0] ?? null;
  } catch {
    return cached?.items[0] ?? null;
  }
}

/** The cached rollup, synchronously, the way every other read in this app works. */
export function readTargetAggregate(source: RatingPost['source'], key: string): Aggregate | null {
  const entry = readTargetCache(source, key);
  return entry?.items[0] ?? null;
}

/** Read from cache immediately, refresh behind the scenes. Mirrors
 *  `useSeasonAggregates` exactly — see the note there on why nothing is held
 *  in state. Returns null when not joined, which is what makes the film screen
 *  look untouched for someone who never joined. */
export function useTargetAggregate(
  source: RatingPost['source'],
  key: string | null | undefined,
): Aggregate | null {
  const joined = useJoined();
  // In state, not read during render — see `useSeasonAggregates` for what the
  // compiler did to the render-time version.
  const [value, setValue] = useState<Aggregate | null>(() =>
    isJoined() && key ? readTargetAggregate(source, key) : null,
  );

  useEffect(() => {
    if (!joined || !key) return;
    let alive = true;
    const reread = () => {
      if (alive) setValue(readTargetAggregate(source, key));
    };
    const off = onAggregates(reread);
    // UNCONDITIONAL, and the film screen proved it necessary: `key` is derived
    // from a title and a year that are not settled at first paint, so this
    // effect is torn down and re-run, and the re-run finds a cache the first
    // run had just written.
    void fetchTargetAggregate(source, key).then(reread);
    return () => {
      alive = false;
      off();
    };
  }, [joined, source, key]);

  return joined && key ? value : null;
}

export type RatingPost = {
  source: 'tvdb' | 'tmdb' | 'title';
  key: string;
  season: number | null;
  episode: number | null;
  /** 1–10, or null for an emotion-only vote. */
  score: number | null;
  /**
   * The person's WHOLE current selection for this target, which the server
   * REPLACES what it holds with (it diffs old against new).
   *
   *   `undefined` — say nothing about feelings; the stored set is left alone.
   *   `[]`        — clear them; the last face was un-tapped.
   *   `[a, b]`    — exactly these, however many.
   *
   * The legacy single `emotion` field is gone from this app. The server still
   * accepts it, and that is precisely why it must not be sent: it reads as a
   * one-member set and would silently delete every other feeling the person had.
   */
  emotions: CommunityEmotion[] | undefined;
  /**
   * WHICH HALF THE USER JUST TOUCHED, for the settling flag only.
   *
   * Every vote sends the whole state — the server replaces what it holds — so
   * the payload cannot say what changed, and a star tap and a face tap look
   * identical on the wire. The screens know, and telling us costs one word.
   * Omitted means "both", which is the safe reading for any caller that has
   * not been taught the difference.
   */
  changed?: 'score' | 'emotions';
  /**
   * WHAT THIS TARGET IS CALLED, sent so the server can label it.
   *
   * The server holds no catalogue and never will. Until now the only names it
   * had arrived as a side effect of publishing a shelf -- and a shelf is
   * truncated while a rating is not, so on the live database 27% of rated
   * titles had no name anywhere and the dashboard printed "319947 S1E1".
   *
   * It rides along because this is the moment the name exists: the phone is
   * looking at the thing. Optional, ignored when absent, and first writer wins
   * server-side, so it can never rename a title for anybody else.
   */
  title?: string | null;
};

/**
 * Send a vote. Returns nothing, throws nothing, tells nobody.
 *
 * WHY FIRE AND FORGET, AND WHY IT IS NOT LAZINESS. The user tapped a star;
 * the star is filled and the row is in SQLite before this function is called.
 * The server copy exists so *other people* can see the number. Blocking a tap
 * on a network round trip, or raising an alert when it fails, would make the
 * community's plumbing the user's problem in exchange for nothing they can
 * act on. A missed vote costs one increment on somebody else's percentage.
 *
 * NO RETRY LOOP either. The next tap on this episode sends the whole current
 * state again — the endpoint is an upsert keyed on (person, target), not an
 * append — so the natural repair is the user's next interaction, not a queue
 * this module would have to own, persist and drain.
 *
 * A vote that mentions neither a score nor a set of feelings is not sent at
 * all: there is nothing in it to record. An EMPTY set is not that — `score:
 * null, emotions: []` is "I un-tapped my last face", which the server turns
 * into a real deletion of the feelings it holds, so it is sent. (It answers
 * `empty_vote` when there was nothing stored either; that 400 is correct and,
 * on a fire-and-forget call, invisible.)
 */
export function postRating(vote: RatingPost): void {
  if (!isJoined()) return;
  if (vote.score === null && vote.emotions === undefined) return;

  // WHICH HALF of the vote changed, and whether it was for an episode or a
  // whole title — enough to see which control people actually use. The score
  // itself, the emotions and the target stay out: a stream of "rated tvdb:
  // 402551 season 2 episode 6" is the watch history this app keeps on the
  // phone, rebuilt at Google one vote at a time. See `analytics.ts`.
  track('rating_post', {
    changed: vote.changed ?? 'both',
    level: vote.episode != null ? 'episode' : vote.season != null ? 'season' : 'title',
  });

  // In flight from the tap, not from the request: the screens hide their
  // percentages on this, and the gap between the two would be exactly the
  // frame that shows the pre-vote number.
  const flight = flightKey(vote.source, vote.key, vote.season, vote.episode);
  // Stamped at the tap, not on success: a vote that fails is retried by the
  // next tap, and that fetch must not be handed the pre-vote copy either.
  votedAt.set(voteScope(vote.source, vote.key), Date.now());
  inFlight.set(flight, {
    score: vote.changed !== 'emotions',
    emotions: vote.changed !== 'score',
  });
  notifyAggregates();

  /*
   * ONE REQUEST PER TARGET AT A TIME. A slide to 4.5 and a tap on 5 a moment
   * later sent two upserts that crossed on the server: both read "no vote
   * yet", so the rollup counted a 9 AND a 10 for one person (Hidden Figures,
   * 13 Oct). A vote made while one is in flight waits, and only the LATEST
   * waits — the upsert carries the whole current state, so the ones between
   * have nothing left to say.
   */
  if (sending.has(flight)) {
    const prev = queued.get(flight);
    queued.set(flight, prev ? { ...prev, ...vote, emotions: vote.emotions ?? prev.emotions } : vote);
    return;
  }
  send(vote, flight);
}

const sending = new Set<string>();
const queued = new Map<string, RatingPost>();

function send(vote: RatingPost, flight: string): void {
  sending.add(flight);
  void (async () => {
    try {
      const token = await getToken();
      if (!token) return; // meta says joined, Keychain disagrees — nothing to prove it with
      const res = await api<{ aggregate?: Aggregate | null }>('/v1/ratings', {
        method: 'POST',
        token,
        body: {
          target_source: vote.source,
          target_key: vote.key,
          season: vote.season,
          episode: vote.episode,
          score: vote.score,
          title: vote.title ?? undefined,
          // Absent when undefined — `JSON.stringify` drops it — which is the
          // server's "leave the stored set alone". Never `emotion`.
          emotions: vote.emotions,
        },
      });
      // THE RESPONSE CARRIES THE UPDATED ROLLUP, already counting the vote
      // just cast. Folding it in is what puts the new percentage on the screen
      // the user is looking at, rather than five minutes later.
      const agg = res?.aggregate ?? null;

      // A NULL ROLLUP IS NEWS, NOT SILENCE. The server answers null when the
      // last thing it held for this target is gone — un-star your only rating
      // and the row is deleted — and returning early there left the screen
      // showing the percentage of a vote that no longer exists. So the cache
      // entry is dropped, which makes the next read a miss and the next fetch
      // authoritative, and the screens are told either way.
      if (vote.source === 'tvdb' && vote.season !== null) {
        const showTvdbId = Number(vote.key);
        if (Number.isFinite(showTvdbId)) {
          // WRITE EVEN WITH NOTHING CACHED. This used to be `if (cached)`, so
          // the very first vote on a season the phone had not fetched — opened
          // offline, or rated before the background fetch landed — folded
          // nothing and left the number stale until the screen was reopened.
          // A one-row entry stamped `0` is honest: it holds the truth we have
          // and is stale by definition, so the next mount refetches.
          const cached = readCache(showTvdbId, vote.season);
          const rest = (cached?.items ?? []).filter((i) => i.episode !== vote.episode);
          const items = agg ? [...rest, agg] : rest;
          writeCache(showTvdbId, vote.season, { fetchedAt: cached?.fetchedAt ?? 0, items });
        }
      } else if (!agg) {
        try {
          setMeta(targetCacheKey(vote.source, vote.key), '');
        } catch {
          // an unwritable cache is a miss next time, not a failure
        }
      } else {
        // A FILM, OR A SHOW AS A WHOLE — everything that is not an episode.
        // This branch did not exist: the reply was folded into the season
        // cache or thrown away, and a film has no season, so rating a film
        // updated nothing at all. The number then stayed as it was until the
        // five-minute TTL expired, which is exactly the "close it and open it
        // again" needed to see one's own vote counted.
        //
        // `fetchedAt: Date.now()` because this rollup came from the server
        // this instant and already includes the vote just cast.
        try {
          setMeta(
            targetCacheKey(vote.source, vote.key),
            JSON.stringify({ fetchedAt: Date.now(), items: [agg] }),
          );
        } catch {
          // an unwritable cache is a miss next time, not a failure
        }
      }
      // Whichever cache moved, the screens showing it must re-read now rather
      // than on their next mount.
      notifyAggregates();
    } catch {
      // Silent by contract. See the note above.
    } finally {
      sending.delete(flight);
      const next = queued.get(flight);
      if (next) {
        // Still in flight, from the screen's point of view: the vote it is
        // showing has not landed yet.
        queued.delete(flight);
        send(next, flight);
      } else {
        // Cleared whatever happened. A failed vote must not leave the screen
        // waiting for a number that is never coming — it falls back to the
        // rollup it has, which is the honest one for a vote that did not land.
        inFlight.delete(flight);
        notifyAggregates();
      }
    }
  })();
}

// ── “Who was your favourite?” ─────────────────────────────
//
// The same two directions as the ratings above, with one asymmetry of its own:
// the app asks this question per EPISODE and the server answers it per SHOW.
// That is deliberate (see `backend/migrations/0003_character_votes.sql`) — a
// favourite-character percentage for S03E07 would spread a few thousand votes
// so thinly every bar would read 100%. The season and episode are sent as
// PROVENANCE and take no part in the server's uniqueness rule.
//
// WHY THE SERVER'S COUNTS ARE AT ZERO TODAY and this is not evidence of a bug:
// nearly every vote already in the local table came from a TV Time archive,
// which exported only an internal character id whose lookup died with their
// servers. Those rows have `name = NULL` and the rollup is keyed by the NAME,
// so they are unsendable and the seeder skips them. A vote cast in the app NOW
// carries a real name and counts. Nothing here invents a name for the rest.

/** One row of `GET /v1/character-votes`, as `shapeCharacterCounts` returns it. */
export type CharacterVoteCount = { character: string; votes: number };

/** The whole rollup for one target: the counts, and the number of PEOPLE. */
export type CharacterVotes = { items: CharacterVoteCount[]; total: number };

type CharacterCacheEntry = { fetchedAt: number } & CharacterVotes;

/** Matches `CACHE_CONTROL` in `backend/src/routes/characters.ts`: max-age=300. */
/**
 * WHICH EPISODE'S ROLLUP, IN THE KEY. Without the episode in it, one cache
 * entry would serve every episode of a series and the first one opened would
 * decide what all the others showed.
 */
export type CharacterWhere = { season: number; episode: number };

function characterCacheKey(
  source: RatingPost['source'],
  key: string,
  where?: CharacterWhere,
): string {
  return where
    ? `charvotes:${source}:${key}:${where.season}:${where.episode}`
    : `charvotes:${source}:${key}`;
}

/** Anything at all wrong with the stored blob reads as "no cache". */
function readCharacterCache(
  source: RatingPost['source'],
  key: string,
  where?: CharacterWhere,
): CharacterCacheEntry | null {
  try {
    const raw = getMeta(characterCacheKey(source, key, where));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const e = parsed as { fetchedAt?: unknown; items?: unknown; total?: unknown };
    if (typeof e.fetchedAt !== 'number' || !Array.isArray(e.items)) return null;
    return {
      fetchedAt: e.fetchedAt,
      items: e.items as CharacterVoteCount[],
      total: typeof e.total === 'number' ? e.total : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Refresh one target's favourite counts, unless the cache is still fresh.
 *
 * `source=…&key=…`, singular: this endpoint has no list form, unlike
 * `GET /v1/aggregates`. That is the whole reason the launch prefetch does not
 * warm these — see the note in community-prefetch.ts.
 */
export async function fetchCharacterVotes(
  source: RatingPost['source'],
  key: string,
  force = false,
  where?: CharacterWhere,
): Promise<CharacterVotes | null> {
  if (!isJoined() || !key) return null;

  const cached = readCharacterCache(source, key, where);
  // Fresh cache → the CACHED ROWS, not null. Same rule as `fetchTargetAggregate`.
  if (!force && cached && aggregateFresh(cached.fetchedAt, Date.now(), TTL_MS)) {
    return { items: cached.items, total: cached.total };
  }

  try {
    const res = await api<{ items?: CharacterVoteCount[]; total?: number }>(
      `/v1/character-votes?source=${encodeURIComponent(source)}&key=${encodeURIComponent(key)}` +
        (where ? `&season=${where.season}&episode=${where.episode}` : '') +
        /*
         * THE SAME EDGE CACHE THAT REVERTS A RATING REVERTS A FAVOURITE, and
         * this request never carried the buster that fixes it. `force` skips
         * the cache on THIS PHONE; it does nothing to Cloudflare's, so the
         * refresh fired straight after a vote was answered with the copy made
         * before it — the voter saw no percentage at all on an episode they
         * had just voted on, which is exactly how it was reported.
         */
        cacheBuster(source, key, Date.now()),
    );
    const out: CharacterVotes = {
      items: Array.isArray(res?.items) ? res.items : [],
      total: typeof res?.total === 'number' ? res.total : 0,
    };
    try {
      setMeta(characterCacheKey(source, key, where), JSON.stringify({ fetchedAt: Date.now(), ...out }));
    } catch {
      // an unwritable cache is a miss next time, not a failure
    }
    return out;
  } catch {
    return cached ? { items: cached.items, total: cached.total } : null;
  }
}

/** The cached rollup, synchronously, the way every other read in this app works. */
export function readCharacterVotes(
  source: RatingPost['source'],
  key: string,
  where?: CharacterWhere,
): CharacterVotes | null {
  const entry = readCharacterCache(source, key, where);
  return entry ? { items: entry.items, total: entry.total } : null;
}

/**
 * Read from cache immediately, refresh behind the scenes. Mirrors
 * `useTargetAggregate` exactly — including the UNCONDITIONAL bump on settle,
 * which is not a detail. `key` on the film screen is derived from a title and a
 * year that are not settled at first paint, so this effect is torn down and
 * re-run; a bump guarded by "did anything change" means the re-run finds a
 * cache the first run had just written, decides nothing is new, and reports
 * nothing at all. That is the "it only shows on the second visit" bug.
 */
export function useCharacterVotes(
  source: RatingPost['source'],
  key: string | null | undefined,
  where?: CharacterWhere,
): CharacterVotes | null {
  const joined = useJoined();
  // In state, not read during render — see `useSeasonAggregates`.
  const [value, setValue] = useState<CharacterVotes | null>(() =>
    isJoined() && key ? readCharacterVotes(source, key, where) : null,
  );

  useEffect(() => {
    if (!joined || !key) return;
    let alive = true;
    const reread = () => {
      if (alive) setValue(readCharacterVotes(source, key, where));
    };
    const off = onAggregates(reread);
    void fetchCharacterVotes(source, key, false, where).then(reread);
    return () => {
      alive = false;
      off();
    };
    // The object identity of `where` changes every render; its two numbers do
    // not, and they are what the request is built from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, source, key, where?.season, where?.episode]);

  return joined && key ? value : null;
}

export type CharacterVotePost = {
  source: RatingPost['source'];
  key: string;
  /** The character's NAME — the only half of the pair the server can render. */
  character: string;
  /** Provenance, not identity. Null for a film, which has neither. */
  season: number | null;
  episode: number | null;
  /** What this target is called — see the same field on `RatingPost`. */
  title?: string | null;
};

/**
 * Send a favourite. Fire and forget, for every reason `postRating` gives: the
 * row is in SQLite and the tile is yellow before this is called, and the server
 * copy exists so other people can see a percentage. A missed vote costs one
 * increment on somebody else's bar and nothing of the user's.
 *
 * NAME VALIDATED FIRST, locally. The server interpolates the name into a JSON
 * path and refuses a `"` or a backslash; `safeCharacterName` mirrors that rule
 * so a doomed name costs no round trip. It also catches the null-named archive
 * rows, which can never be sent.
 *
 * CLEARING IS `clearCharacterVote`, not this. It used to be nothing at all, and
 * the two sides drifted: the phone showed no favourite while the server still
 * counted one, so re-opening a film showed a full bar beside an unhighlighted
 * face and a working feature looked broken.
 */
export function postCharacterVote(vote: CharacterVotePost): void {
  if (!isJoined()) return;
  const character = safeCharacterName(vote.character);
  if (!character || !vote.key) return;
  // The character's NAME is content — it names the show as surely as the show
  // does — so only the fact of a vote is counted.
  track('character_vote');

  void (async () => {
    try {
      const token = await getToken();
      if (!token) return; // meta says joined, Keychain disagrees
      await api('/v1/character-votes', {
        method: 'POST',
        token,
        body: {
          target_source: vote.source,
          target_key: vote.key,
          character,
          season: vote.season,
          episode: vote.episode,
          title: vote.title ?? undefined,
        },
      });
      // THE VOTE ENDPOINT RETURNS NO ROLLUP, so unlike `postRating` there is
      // nothing to fold in — the counts have to be asked for again. This used
      // to be left to the five-minute cache on the grounds that one bar moves
      // by a fraction of a percent; that is true of everybody else's bar and
      // false of the voter's own, which sits at the old number until the screen
      // is closed and reopened. `force` skips the freshness check, which would
      // otherwise return the very cache being replaced.
      // Stamped BEFORE the refetch, so the buster is already in the URL.
      votedAt.set(voteScope(vote.source, vote.key), Date.now());
      // A FILM HAS NO EPISODE, and its screen reads the rollup with no `where`
      // (`useCharacterVotes('title', key)`). Refetching it as season -1,
      // episode -1 filed the fresh counts under a different cache key, so the
      // film screen never saw them: the percentages sat still and the faces
      // were never re-ordered after a vote (The Station Agent, 16 Oct 2026).
      await fetchCharacterVotes(vote.source, vote.key, true, characterWhere(vote.season, vote.episode));
      notifyAggregates();
    } catch {
      // Silent by contract. See `postRating`.
    }
  })();
}

/**
 * Withdraw this person's favourite for one target.
 *
 * The mirror of `postCharacterVote` and silent for the same reasons: the local
 * row is already gone and the tile is already unlit, so a failure here costs
 * one stale increment on a bar and nothing of the user's. The next pick on the
 * same target moves that count anyway, and the nightly recount settles it.
 *
 * No character name is sent — the server knows which one this person voted for,
 * and asking the caller to remember it would be one more thing to get wrong.
 */
export function clearCharacterVote(
  source: RatingPost['source'],
  key: string,
  /**
   * WHICH EPISODE'S VOTE, since the server keeps one per episode rather than
   * one per show. Omitted — as `movie/[name].tsx` omits it, a film having no
   * episodes — the server falls back to clearing this show's votes, which is
   * what the pre-0032 app meant when it sent nothing.
   */
  where?: { season: number; episode: number },
): void {
  if (!isJoined() || !key) return;

  void (async () => {
    try {
      const token = await getToken();
      if (!token) return;
      await api('/v1/character-votes', {
        method: 'DELETE',
        token,
        body: { target_source: source, target_key: key, ...(where ?? {}) },
      });
      // Same as casting one: the bar the voter is looking at is theirs, and it
      // must lose their vote now rather than in five minutes.
      await fetchCharacterVotes(source, key, true);
      notifyAggregates();
    } catch {
      // Silent by contract. See `postRating`.
    }
  })();
}
