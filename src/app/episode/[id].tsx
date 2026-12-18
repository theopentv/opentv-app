import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { MutableRefObject } from 'react';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { Alert, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { NoteRow } from '@/components/note-row';
import { Text } from '@/components/text';
import type { GestureType } from 'react-native-gesture-handler';
import { LegacyFlatList as FlatList, Gesture, GestureDetector, LegacyScrollView as ScrollView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';

import { a11yHidden } from '@/a11y';
import { HalfStarControl, HalfStarHint } from '@/components/half-stars';
import { CommunityRating } from '@/components/rating-breakdown';
import { RoomPill } from '@/components/room-pill';
import { useSwipeDown } from '@/components/swipe-down';
import { SideThread, SplitPage, splitRow, useCommentsSplit, usePageWidth } from '@/components/side-thread';
import { PaneBar } from '@/components/pane-bar';
import { CheckCircle, closeItem, ContentColumn, useDetailPane, useDetailPaneStyle, useDetailRouter, headerItems, ScreenOptions } from '@/components/ui';
import seed from '@/seed';
import db, { addShow, getCharacterVote, getEpisodeVote, getEpisodeWatchedOn, getRewatchCount, getRewatchDates, getSeasonEpisodes, getWatch, clearEpisodeRating, setCharacterVote, setEpisodeRating, setEpisodeWatchedOn, toggleEpisodeEmotion } from '@/db';
import type { Aggregate, CommunityEmotion, SeasonAggregates } from '@/community-ratings';
import { useJoined } from '@/community-session';
import {
  clearCharacterVote,
  postCharacterVote,
  postRating,
  useCharacterVotes,
  useSeasonAggregates,
  useVoteSettling,
} from '@/community-ratings';
import { tapSelection } from '@/haptics';
import { markWatchedWithPrompt } from '@/mark';
import { revealEpisode } from '@/spoiler-gate';
import { absoluteEpisode, episodeMeta, seasonTotal, showMeta } from '@/metadata';
import { fetchShowMeta, showMetaIsStale } from '@/show-meta-fetch';
import { characterFace, characterPercents, emotionNames, emotionPercents, nextPage, orderPollCast, pollKeys, pollLabel, starPercents, swipeDirection, providerLines, sharperStill, tmdbStillFor } from '@/pure';
import { tmdb } from '@/tmdb';
import { appliedLight, colors, radius, space, ls } from '@/theme';
import { currentLocale, t } from '@/i18n';
import { useRemoteChange } from '@/device-sync';
import { ratingForTap, starsValue, wholeStars } from '@/star-rating';
import { intlTag } from '@/locale-resolve';
import { InMyLibrary } from '@/components/in-my-library';

const STARS = ['media.stars.bad', 'media.stars.ok', 'media.stars.good', 'media.stars.super', 'media.stars.wow'] as const;
/** Out of ten as the reader writes stars: 7 → "3.5", or "3,5" in French. */
const starNumber = (ten: number) => starsValue(ten).toLocaleString(intlTag(currentLocale()));

// TV Time's full 12-emotion set, 3 rows of 4 — indexes line up with the
// imported vote ids (db.ts stores the value as index + 28), so the order
// below must never change: swap labels in place, don't reorder/add/remove.
const EMOTIONS = [
  { face: '😯', label: 'media.emotions.shocked' },
  { face: '😤', label: 'media.emotions.frustrated' },
  { face: '😭', label: 'media.emotions.sad' },
  { face: '🤔', label: 'media.emotions.reflective' },
  { face: '🥹', label: 'media.emotions.touched' },
  { face: '😆', label: 'media.emotions.amused' },
  { face: '😱', label: 'media.emotions.scared' },
  { face: '😑', label: 'media.emotions.bored' },
  { face: '😌', label: 'media.emotions.understood' },
  { face: '🤩', label: 'media.emotions.thrilled' },
  { face: '🙃', label: 'media.emotions.confused' },
  { face: '😬', label: 'media.emotions.tense' },
] as const;

/**
 * The community name for each local emotion, by index.
 *
 * The server's allow-list is now TV Time's own twelve, so every face a user can
 * tap has a real counterpart and nothing is silently dropped. An earlier draft
 * folded these onto six invented buckets, which lost reflective, bored,
 * understood and confused entirely and merged shocked with thrilled.
 *
 * Index-locked to EMOTIONS above, which is index-locked to the database, which
 * is index-locked to `EMOTIONS` in `backend/src/pure.ts`. Reorder one and you
 * must reorder all of them.
 */
const SERVER_EMOTION: readonly CommunityEmotion[] = [
  'shocked', // 😯
  'frustrated', // 😤
  'sad', // 😭
  'reflective', // 🤔
  'touched', // 🥹
  'amused', // 😆
  'scared', // 😱
  'bored', // 😑
  'understood', // 😌
  'thrilled', // 🤩
  'confused', // 🙃
  'tense', // 😬
];

/**
 * What everyone else thought, read straight off the aggregate.
 *
 * WHAT THIS REPLACED, AND WHY. Phase 3 rendered one row: an average out of ten
 * and the single most-picked emotion. design/referance/12-episode-page-top.png
 * asks for something else entirely — a percentage under EVERY star and under
 * EVERY emotion tile, so the shape of the opinion is visible rather than its
 * mean. "82% gave it five stars" and "8.6/10" are not the same sentence, and
 * only one of them can be read off a mean.
 *
 * `null` / `{}` when there is nothing to show, which is what keeps the "no
 * votes" screen looking exactly as it did before any of this existed: no zeroes
 * under the stars, no placeholder, no "be the first to rate" chore.
 */
function communityPercents(agg?: Aggregate): {
  stars: number[] | null;
  emotions: Record<string, number>;
} {
  if (!agg || agg.vote_count <= 0) return { stars: null, emotions: {} };
  return {
    // `true`: episodes take half stars since 2.0.0, so the room sends odd
    // scores, and a 7 stands under the fourth star with the 8s
    stars: starPercents(agg.score_counts, agg.vote_count, true),
    // Over the SELECTIONS, not over `vote_count`. Since the set contract those
    // are two different scales — one person picking two faces is two
    // selections and one vote — and dividing by the vote count printed both
    // faces at 100%.
    emotions: emotionPercents(agg.emotion_counts),
  };
}

// only these two fields are ever used — both the library db and the bundled
// seed satisfy the shape, so imported/added shows work like bundled ones
type Show = { tvdbId: number; name: string };

function shortDate(iso: string): string {
  const d = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(intlTag(currentLocale()), { month: 'short', day: 'numeric', year: 'numeric' });
}

// TMDB's answer per show:season:episode for this session (null = none, or a
// different episode under that number). ponytail: memory only, re-asked next launch.
const BIG_STILLS = new Map<string, string | null>();

function EpisodePage({
  show,
  season,
  ep,
  agg,
  onScroll,
  onScrollBeginDrag,
  onScrollSettled,
  simRef,
  onAdded,
  tvdbId,
  onStarsHeld,
  offscreen,
}: {
  show?: Show;
  season: number;
  ep: number;
  /** This episode's community rollup, prefetched for the whole season. */
  agg?: Aggregate;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollBeginDrag: () => void;
  onScrollSettled: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  simRef: MutableRefObject<GestureType | undefined>;
  /** Called after this page adds the show, so the pager re-reads and every
   *  control on the page stops being inert. */
  onAdded: () => void;
  /** The id from the ROUTE. `show` is undefined for a title that is not in the
   *  library, and that is exactly when it is needed. */
  tvdbId: number;
  /** A finger is down on the stars (true) or has lifted (false) — the pager
   *  stops paging in between. See `starsHeld` in the screen below. */
  onStarsHeld: (held: boolean) => void;
  /** A neighbour the pager keeps mounted but is not showing — see the pager. */
  offscreen?: boolean;
}) {
  // On the Duo the show is usually the page behind this one in the right half:
  // go back to it rather than pushing a full-screen copy that came up black.
  const detail = useDetailRouter();
  const inPane = useDetailPane();
  const openShow = (path: string) => (inPane?.canBack ? inPane.back() : detail.push(path));
  const insets = useSafeAreaInsets();
  // real watch state from the database — toggling writes back to it
  const existing = show ? getWatch(show.tvdbId, season, ep) : null;
  const vote = show ? getEpisodeVote(show.tvdbId, season, ep) : { stars: null, emotions: [] };
  const [watched, setWatched] = useState(existing != null);
  const [watchedAt, setWatchedAt] = useState<string | null>(existing?.watchedAt ?? null);
  // your saved votes from the import pre-fill the page; taps persist to the db.
  // OUT OF TEN since 2.0.0, as stored: 7 is three and a half stars.
  const [stars, setStars] = useState<number | null>(vote.stars);
  // the half star under a sliding finger, printed beside the question
  const [starPreview, setStarPreview] = useState<number | null>(null);
  const [emotions, setEmotions] = useState<Set<number>>(new Set(vote.emotions));
  const [watchedOn, setWatchedOn] = useState<string | null>(show ? getEpisodeWatchedOn(show.tvdbId, season, ep) : null);
  // Logos that failed to load, drawn as initials instead.
  const [badLogos, setBadLogos] = useState<string[]>([]);
  const [rewatches, setRewatches] = useState(show ? getRewatchCount(show.tvdbId, season, ep) : 0);
  const [favChar, setFavChar] = useState<string | null>(show ? (getCharacterVote(show.tvdbId, season, ep)?.name ?? null) : null);
  // Which comments screen the Comments row leads to — see `openComments`.
  const joined = useJoined();
  const [, bumpMeta] = useState(0);

  // watched check → the Mark as… sheet (Not watched / +1 Rewatched);
  // unwatched check → mark it. Re-read on focus after the sheet closes.
  /**
   * The same re-read, for two different reasons.
   *
   * On focus: the Mark as… sheet just closed over this screen. On a remote
   * change: the other device rated this very episode while this screen sat
   * open — which used to show nothing at all, for as long as the reader
   * stayed. Both end in `useState` setters, which is what makes the
   * invalidation survive the React Compiler.
   */
  const reread = useCallback(() => {
      if (!show) return;
      const w = getWatch(show.tvdbId, season, ep);
      setWatched(w != null);
      setWatchedAt(w?.watchedAt ?? null);
      // re-read saved votes too, so imported/just-tapped ones always show
      const v = getEpisodeVote(show.tvdbId, season, ep);
      setStars(v.stars);
      setEmotions(new Set(v.emotions));
      // the Mark as… sheet may have just added a rewatch — show it instantly
      setRewatches(getRewatchCount(show.tvdbId, season, ep));
      setFavChar(getCharacterVote(show.tvdbId, season, ep)?.name ?? null);
      // The setters are listed even though useState guarantees they are stable:
      // React Compiler infers them and refuses to compile the whole component
      // when the manual list disagrees with what it inferred. The cost of
      // omitting them is that this page loses its optimisation entirely.
    }, [show, season, ep, setWatched, setWatchedAt, setStars, setEmotions, setRewatches, setFavChar]);
  useFocusEffect(reread);
  useRemoteChange(reread);

  // load the show's cast if it isn't cached yet, so "Who was your favorite?"
  // appears on EVERY show — not only ones whose metadata already arrived. And
  // silently upgrade anime cached before AniList existed (cast, but no real
  // character art) so their characters show WITHOUT the user hitting refresh.
  const metaUpgraded = useRef(new Set<number>());
  useEffect(() => {
    /**
     * KEYED ON THE ROUTE'S ID, NOT ON THE LIBRARY ROW.
     *
     * `show` is undefined for a title nobody here tracks — which is precisely
     * the case this screen now gets constantly, because a comment on somebody
     * else's profile is usually about a show you do not watch. Guarding on it
     * meant the one situation with no metadata was the one situation that never
     * fetched any, and the page rendered "Episode 13" with no title, no still
     * and no synopsis under a line blaming the catalogue.
     *
     * `tvdbId` comes from the route and is always there; the prop exists for
     * exactly this and says so.
     */
    if (!tvdbId) return;
    const m = showMeta(tvdbId);
    /**
     * NO EPISODE STRUCTURE IS AS GOOD AS NO RECORD, for this screen.
     *
     * A show can be known by name and carry no episodes at all — a bundled
     * entry has none by design, and a library row resolves its name from the
     * `shows` table long before anybody opens it. Neither is "stale", so the
     * old guard let both through, and the page rendered "Episode 7" with no
     * title, no still and no synopsis under a line saying the catalogue does
     * not have it — when nothing had ever asked the catalogue.
     *
     * It costs one request the first time somebody opens an episode of a show
     * they have never opened, which is exactly when it is worth making.
     */
    if (!m || showMetaIsStale(m) || Object.keys(m.episodes ?? {}).length === 0) {
      void fetchShowMeta(tvdbId).then(() => bumpMeta((t) => t + 1));
      return;
    }
    // animation with no character art yet → re-pull once; doFetch adds AniList
    // characters if it's actually anime, otherwise it just keeps the cast
    const animation = (m.genres ?? []).includes('Animation');
    if (animation && !m.characters?.length && !metaUpgraded.current.has(tvdbId)) {
      metaUpgraded.current.add(tvdbId);
      void fetchShowMeta(tvdbId, m.tmdbId, true).then(() => bumpMeta((t) => t + 1));
    }
     
  }, [tvdbId]);

  /**
   * Tell the community, if there is one. Fire and forget: this returns
   * immediately, cannot throw, and does nothing at all when not joined.
   *
   * Local stars are out of ten since 2.0.0 (half stars), the server's own
   * scale, so they go as they are: 3.5 stars is 7.
   *
   * Called with the values being written, not with the state variables: both
   * `setStars` and `setEmotions` are asynchronous, so reading them here would
   * send the vote the user had a moment ago.
   *
   * ALL of the selected feelings go, every time. This used to send the single
   * lowest-indexed one, so picking a second face on an episode changed nothing
   * anybody else could see. `emotions` is the whole current selection and the
   * server replaces its stored set with it — which is also what makes
   * un-tapping a face actually remove it.
   */
  /**
   * `into` is the show the caller just resolved. It matters on the FIRST vote
   * for a title that was not in the library: `ensureShow` has added the row,
   * but this render's `show` prop is still the stale undefined it had when the
   * frame began, so reading the prop here would skip the server for exactly one
   * vote — the one the user just cast — and nothing would ever go back for it.
   */
  const tellCommunity = (
    nextStars: number | null,
    nextEmotions: ReadonlySet<number>,
    into?: Show | null,
    changed?: 'score' | 'emotions',
  ) => {
    const target = into ?? show;
    if (!target) return;
    postRating({
      source: 'tvdb',
      key: String(target.tvdbId),
      season,
      episode: ep,
      score: nextStars,
      emotions: emotionNames(nextEmotions),
      changed,
      // The SHOW's name: the target is the show, and the season and episode
      // are where on it. See `RatingPost.title`.
      title: target.name,
    });
  };

  /*
   * Every way a rating changes ends here: a tap, a slide, a screen reader's
   * swipe. `next` is out of ten, or null to take it back.
   *
   * Highlight first, persist second — a db hiccup must never eat the tap.
   *
   * Undoing DELETES the row rather than storing a zero: unrated and
   * zero-rated are different facts, and the chart, the grid and every
   * average depend on telling them apart.
   */
  const setRating = (next: number | null) => {
    setStars(next);
    try {
      // Rating a show you have not tracked starts tracking it, for the reason
      // `ensureShow` gives: the alternative is a control that lights up and
      // saves nothing.
      const s = ensureShow();
      if (s) {
        if (next == null) clearEpisodeRating(s.tvdbId, season, ep);
        else setEpisodeRating(s.tvdbId, season, ep, next);
      }
    } catch {}
    tellCommunity(next, emotions, ensureShow(), 'score');
  };
  /*
   * THE SAME STAR AGAIN TAKES IT BACK. Every other control on this screen
   * toggles — the emotions do, the favourite does — and a rating you could
   * change but never undo was the odd one out. Somebody who taps four by
   * accident had no way back short of picking a score they do not mean.
   *
   * A TAP IS STILL A WHOLE STAR (2.0.0), as on films: tapping the fourth star
   * on a 3.5 makes it a 4, and only tapping the fourth on a 4 takes it back.
   */
  const rate = (i: number) => {
    const whole = ratingForTap(i);
    setRating(stars === whole ? null : whole);
  };
  const feel = (i: number) => {
    const next = new Set(emotions);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setEmotions(next);
    try {
      const s = ensureShow();
      if (s) toggleEpisodeEmotion(s.tvdbId, season, ep, i);
    } catch {}
    tellCommunity(stars, next, ensureShow(), 'emotions');
  };
  const pickCharacter = (name: string) => {
    const target = ensureShow();
    if (!target) return;
    tapSelection();
    // write first, then read back — the check must show what the db actually
    // holds, never an optimistic guess ("sometimes voting doesn't save")
    try {
      setCharacterVote(target.tvdbId, season, ep, name);
    } catch {}
    const now = getCharacterVote(target.tvdbId, season, ep)?.name ?? null;
    setFavChar(now);
    // Both directions reach the server. The community question is per SHOW, so
    // clearing here withdraws this person's favourite for the whole show —
    // which is what the local toggle just did too.
    if (now) {
      postCharacterVote({
        source: 'tvdb',
        key: String(target.tvdbId),
        character: now,
        season,
        episode: ep,
        title: target.name,
      });
    } else {
      clearCharacterVote('tvdb', String(target.tvdbId), { season, episode: ep });
    }
  };

  /**
   * The show, adding it to the library first if this is a title the user has
   * only browsed to.
   *
   * WHY IT HAS TO EXIST. Every control on this page — the watched check, the
   * stars, the feelings, the favourite — is guarded on `show`, and `show` is
   * only ever the row in the local `shows` table. Open an episode of something
   * you have not tracked (from search, from a list, from a comment) and the
   * page renders perfectly from cached metadata while doing NOTHING: taps fell
   * into `if (!show) return` and the user was told nothing at all.
   *
   * Marking an episode watched is the moment to start tracking the show — the
   * film screen has always worked that way, and TV Time does too. The other
   * controls do not add anything on their own: rating an episode you have not
   * marked is a stranger act, and they become live the moment the show exists.
   */
  const ensureShow = (): Show | null => {
    if (show) return show;
    if (!tvdbId) return null;
    const meta = showMeta(tvdbId);
    const name = meta?.name;
    if (!name) return null;   // nothing known about it — adding a nameless row helps nobody
    try {
      addShow(tvdbId, name, meta?.poster ?? null);
    } catch {
      return null;
    }
    onAdded();
    return { tvdbId, name };
  };

  const toggleWatched = () => {
    // `target`, not `show`: shadowing the prop here is what made React Compiler
    // give up on this whole component.
    const target = ensureShow();
    if (!target) return;
    if (watched) {
      router.push(`/mark-as?show=${target.tvdbId}&s=${season}&e=${ep}`);
    } else {
      markWatchedWithPrompt(target.tvdbId, season, ep, () => {
        // re-read: Cancel in the prompt reverts the mark
        const w = getWatch(target.tvdbId, season, ep);
        setWatched(w != null);
        setWatchedAt(w?.watchedAt ?? null);
      });
    }
  };

  /**
   * What everyone else thought — REVEALED BY YOUR OWN VOTE, not before it.
   *
   * Showing the percentages on arrival made the screen read as though it were
   * telling you the answer before asking the question, and it biases the
   * answer: a row of numbers under the stars is a suggestion. TV Time asked
   * first and showed the room afterwards, and this is the same bargain — you
   * say what you thought, and then you find out what everybody else did.
   *
   * IT ALSO MAKES THE REVEAL INSTANT. The gate is local state, flipped by the
   * tap itself, so the percentages appear on the same frame as the star fills
   * rather than waiting on the round trip that updates them.
   */
  const voted = stars != null || emotions.size > 0;
  // which labelled star is "yours" in the legend: a 3.5 stands under the
  // fourth, as its share does in `starPercents`
  const myStar = stars != null ? (wholeStars(stars) ?? 0) - 1 : null;
  // CALCULATE, THEN SHOW. While the vote just cast is still in the air the
  // rollup on this device is the one from BEFORE it — a single voter reads as
  // "100%", which then corrects itself to "50%" under the reader's eye. The
  // first number was never true and it is the one that sticks, so nothing is
  // shown until the figure has settled. See `useVoteSettling`.
  // Community percentages belong to the EPISODE, not to whether this phone
  // tracks it — someone reading a comment about a show they have never seen is
  // exactly who wants to know what everyone else thought.
  const settling = useVoteSettling('tvdb', tvdbId ? String(tvdbId) : null, season, ep);
  const percents = voted ? communityPercents(agg) : { stars: null, emotions: {} as Record<string, number> };
  /**
   * BLANK ONLY WHEN THERE IS NOTHING TRUE TO SHOW.
   *
   * The rollup on the device during a vote is the one from BEFORE it, and that
   * matters in exactly one case: the first time this person votes on this
   * episode, where it does not count them and reads "100%" for a lone voter
   * before correcting itself. Every LATER change — a fourth star instead of a
   * fifth — is a figure that already includes them and is merely a little out
   * of date, so hiding it is a blink that loses information rather than
   * protecting anyone from a wrong one.
   *
   * So: hold the number back on the first vote of each half, and after that
   * leave it up and let it change in place.
   */
  // "Had" means SETTLED ONCE ON THIS VISIT too, not only on arrival (22 Oct):
  // a first rating and then a change on the same visit blanked the figures
  // again, because the flag was frozen at mount.
  const [hadScore, setHadScore] = useState(() => vote.stars != null);
  const [hadEmotions, setHadEmotions] = useState(() => vote.emotions.length > 0);
  if (!hadScore && stars != null && !settling.score) setHadScore(true);
  if (!hadEmotions && emotions.size > 0 && !settling.emotions) setHadEmotions(true);
  const starPct = settling.score && !hadScore ? null : percents.stars;
  const emoPct = settling.emotions && !hadEmotions ? ({} as Record<string, number>) : percents.emotions;

  // The favourite is asked per episode and counted per SHOW, so one rollup
  // serves every episode of the series. {} until somebody with a NAMED vote has
  // been counted — archive votes carry no name and cannot be.
  //
  // ONLY FOR THE PAGE ON SCREEN. The pager keeps its neighbours mounted
  // (windowSize 5), and this endpoint has no list form, so opening an episode
  // was five requests for one visible poll. A neighbour asks once it is
  // swiped to; the five-minute cache makes swiping back free.
  const charVotes = useCharacterVotes(
    'tvdb',
    show && !offscreen ? String(show.tvdbId) : null,
    // THE EPISODE'S OWN VOTES. Asking for the show's gave the same two faces
    // and the same two percentages under every episode of a series, which is
    // what was reported — twice.
    { season, episode: ep },
  );
  /*
   * AND THE SAME BARGAIN AS THE STARS, which this poll was not keeping.
   *
   * The rule is written out above for the score and the emotions — you say
   * what you thought, and then you find out what everybody else did — and the
   * character poll showed its percentages to everyone on arrival. So a reader
   * who had chosen nobody was told Jinx and Vi were on fifty each, which is
   * both a suggestion before the question and, read quickly, looks like a vote
   * they do not remember casting.
   *
   * Gated on the CHARACTER vote specifically rather than on `voted`: rating an
   * episode five stars is not an answer to "who was your favourite".
   */
  /*
   * NOT UNTIL THE ROLLUP KNOWS ABOUT YOUR VOTE.
   *
   * The rollup on the device is the one from BEFORE the vote just cast, so
   * choosing Marceline showed "100%" under FINN for a moment — the previous
   * answer, attached to the wrong face, on the frame the reader is looking
   * hardest at. The stars solved this with `useVoteSettling`; this poll had
   * nothing.
   *
   * The test is the honest one and needs no timer: a rollup that does not yet
   * count your favourite is a rollup from before you voted. When it does, it
   * is current, and every later change is a figure that already includes you
   * and is merely a little out of date — which is worth showing.
   */
  const charAll = favChar != null ? characterPercents(charVotes?.items, charVotes?.total) : {};
  const charPct = favChar == null || charAll[favChar] != null ? charAll : {};

  const code = `S${String(season).padStart(2, '0')} | E${String(ep).padStart(2, '0')}`;
  const absRaw = tvdbId ? absoluteEpisode(tvdbId, season, ep) : undefined;
  // The catalogue can name a show the library has never heard of, which is the
  // difference between "Tom Clancy's Jack Ryan" and "this show".
  const showName = show?.name ?? showMeta(tvdbId)?.name ?? t('episode.genericShowLabel');
  // THE ROUTE'S ID, NOT THE LIBRARY ROW — the same reason the fetch above uses
  // it. Keyed on `show`, this was undefined for every title nobody here tracks,
  // so the page could not read the metadata it had just fetched: the title, the
  // still and the synopsis were all sitting in the cache, and the render was
  // still asking whether the show was in the library.
  const em = tvdbId ? episodeMeta(tvdbId, season, ep) : undefined;
  const sm = show ? showMeta(show.tvdbId) : undefined;
  // A sharper still from TMDB, when it has one for this same episode — see
  // `tmdbStillFor`. The page never waits for it: the cached still shows first.
  const stillTmdbId = tvdbId ? showMeta(tvdbId)?.tmdbId : undefined;
  // Keyed by episode, so a swipe to the next page never shows the last one's.
  const stillKey = `${stillTmdbId}:${season}:${ep}`;
  const [bigStill, setBigStill] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!stillTmdbId || !em?.air) return;
    let alive = true;
    const known = BIG_STILLS.get(stillKey);
    (known !== undefined
      ? Promise.resolve(known)
      : tmdb<{ air_date?: string | null; still_path?: string | null }>(`/tv/${stillTmdbId}/season/${season}/episode/${ep}`).then((d) => {
          const url = tmdbStillFor(d, em.air);
          BIG_STILLS.set(stillKey, url);
          return url;
        })
    )
      .then((url) => {
        if (alive) setBigStill({ key: stillKey, url });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [stillTmdbId, stillKey, season, ep, em?.air]);
  const still = (bigStill?.key === stillKey ? bigStill.url : null) ?? sharperStill(em?.still);
  // the overall episode number only helps where fans actually count that way —
  // anime with continuous numbering. On other shows it repeats the episode
  // number (S01E05 "(E05)") and reads as clutter, so it stays hidden there.
  const abs = absRaw != null && absRaw !== ep && (sm?.genres ?? []).includes('Animation') ? absRaw : undefined;
  // every rewatch keeps its own date — listed under the first-watch date
  const rwDates = show && rewatches > 0 ? getRewatchDates(show.tvdbId, season, ep) : [];

  // "where did you watch" tiles: your region's providers + Computer/TV/Other/Unofficial.
  // `name` is the value persisted to the database (setEpisodeWatchedOn) — it
  // must stay a stable English identifier across locales; `labelKey` is what's shown.
  const watchTiles: { name: string; logo?: string | null; icon: string | null; labelKey?: Parameters<typeof t>[0] }[] = [
    ...(sm?.providers ?? []).map((p) => ({ name: p.name ?? '?', logo: p.logo, icon: null as string | null })),
    { name: 'Computer', logo: null, icon: 'desktop-outline', labelKey: 'episode.watchTiles.computer' as const },
    { name: 'TV', logo: null, icon: 'tv-outline', labelKey: 'episode.watchTiles.tv' as const },
    { name: 'Other', logo: null, icon: 'ellipsis-horizontal-circle-outline', labelKey: 'media.watchTiles.other' as const },
    { name: 'Unofficial', logo: null, icon: 'skull-outline', labelKey: 'media.watchTiles.unofficial' as const },
  ];
  // a saved source must always be visible, even when the provider list for
  // this show doesn't include it (imported data, changed catalogs)
  if (watchedOn && !watchTiles.some((tile) => tile.name === watchedOn)) {
    watchTiles.unshift({ name: watchedOn, logo: null, icon: 'tv-outline' });
  }

  /**
   * ONE comments destination.
   *
   * The archive and the community thread hold the SAME comments — the archive
   * is what this phone imported, and seeding puts it on the server. This screen
   * offered both as separate rows, which asked the reader to hold a distinction
   * that is ours and not theirs.
   *
   * Joined → the thread, which contains the archive and can be written to. Not
   * joined → the archive, because that user has no server and must not acquire
   * one by tapping Comments.
   */
  const openComments = () => {
    if (joined) {
      // ASK FIRST, THEN OPEN (22 Oct, Mahmood): the question used to be asked
      // by the thread screen after it had already slid in. Asked here it is
      // the film's alert on the film's terms — before anything moves.
      if (!watched && tvdbId) {
        const target = { source: 'tvdb' as const, key: String(tvdbId), season, episode: ep };
        Alert.alert(t('movie.spoilersTitle'), t('episode.spoilersBody'), [
          {
            text: t('movie.displayAnyway'),
            onPress: () => {
              revealEpisode(target);
              openCommunityThread();
            },
          },
          {
            text: t('episode.watchedThisEpisode'),
            onPress: () => {
              const into = ensureShow();
              if (!into) return;
              markWatchedWithPrompt(into.tvdbId, season, ep, () => {
                const w = getWatch(into.tvdbId, season, ep);
                setWatched(w != null);
                setWatchedAt(w?.watchedAt ?? null);
                // Cancel in the previous-episodes prompt undoes the mark: stay.
                if (w) openCommunityThread();
              });
            },
          },
          { text: t('common.cancel'), style: 'cancel' },
        ]);
        return;
      }
      openCommunityThread();
      return;
    }
    router.push(`/comments?title=${encodeURIComponent(showName)}`);
  };

  /**
   * The COMMUNITY thread for this episode — a different thing from the row
   * above, which is this user's own imported TV Time comments. Kept as two
   * rows on purpose: one is their archive, the other is everyone else.
   *
   * Reached from `openComments` once the reader has joined. Reading a thread
   * needs no account, but somebody who has not joined has no server at all, so
   * they are shown the local archive instead — see `openComments`.
   */
  const openCommunityThread = () => {
    // `tvdbId`, not `show`: a thread belongs to the EPISODE, and the reader who
    // most wants to open one is the reader who does not track the show — they
    // arrived from somebody's comment about it. Guarded on the library row,
    // this returned silently and the Comments row did nothing at all.
    if (!tvdbId) return;
    tapSelection();
    // One template literal, not a concatenation: expo-router's typed routes
    // only recognise `/thread?${string}` as a route when the whole string is
    // built in one piece.
    // The EPISODE's own name in the header, not the series'. This thread is
    // about one episode, and titling it with the show made every episode's
    // comments look like the same screen — and indistinguishable from the
    // show-level thread, which really is titled with the series.
    const name = em?.title ?? (ep === 0 ? t('show.episodeUnknownTitle') : null);
    const label = name ? `${name} · S${season}E${ep}` : `${showName} S${season}E${ep}`;
    router.push(
      // `name` is the SHOW's own name, for the server to file the key under.
      // `label` is this screen's heading and carries the episode, so it is not
      // the name of the thing `key` addresses. One template literal, because
      // of the note above.
      `/thread?source=tvdb&key=${tvdbId}&season=${season}&episode=${ep}&title=${encodeURIComponent(label)}&name=${encodeURIComponent(showName)}`,
    );
  };

  // live width, so a page is sized for the CURRENT orientation rather than the
  // one the module happened to load in
  // the pane's width when beside the list, the window's otherwise
  const W = usePageWidth();
  // Opened wide, the thread is already beside the page: no door to it here.
  const split = useCommentsSplit();

  return (
    <View style={{ width: W, flex: 1 }} {...a11yHidden(!!offscreen)}>
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: watched ? 96 : 30 }}
        showsVerticalScrollIndicator={false}
        simultaneousHandlers={simRef}
        onScroll={onScroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onScrollSettled}
        onMomentumScrollEnd={onScrollSettled}
        scrollEventThrottle={32}
        bounces>
        {/* black episode card on the grey page surface */}
        <View style={[styles.card, { padding: 0 }]}>
          <View style={styles.still}>
            {/* The episode's own still, or the SHOW's backdrop behind a scrim.
                An episode the catalogue never listed has no picture and never
                will, and a flat black rectangle where every other episode has
                artwork reads as a broken page rather than a missing record. */}
            {still ? (
              <Image source={{ uri: still }} placeholder={em?.still ? { uri: em.still } : undefined} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" transition={150} />
            ) : sm?.backdrop ? (
              <>
                <Image
                  source={{ uri: sm.backdrop }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="disk"
                />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
              </>
            ) : null}
            {/* `tvdbId`, not `show`: the show screen already renders a title
                that is not in the library — it falls back to fetched metadata —
                so guarding on the library row here made the pill inert for
                exactly the shows somebody most wants to look up. */}
            <Pressable style={styles.showPill} onPress={() => tvdbId && openShow(`/show/${tvdbId}`)} accessibilityRole="button" accessibilityLabel={showName}>
              <Text style={styles.showPillText} numberOfLines={1}>
                {showName.toUpperCase()} ›
              </Text>
            </Pressable>
            <Pressable
              hitSlop={10}
              style={{ position: 'absolute', top: 12, end: 12 }}
              accessibilityRole="button"
              accessibilityLabel={t('common.share')}
              onPress={() =>
                show && router.push(`/share-card?type=episode&id=${show.tvdbId}&season=${season}&episode=${ep}`)
              }>
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </Pressable>
            {/* TV Time overlays the code + title on the still's bottom edge */}
            <View style={styles.titleOverlay}>
              <Text
                style={styles.code}
                // "Season 1, episode 5", not "S01 | E05" read letter by letter
                accessibilityLabel={[
                  t('a11y.seasonEpisode', { season, episode: ep }),
                  abs != null ? t('a11y.episode', { n: abs }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}>
                {code}
                {abs != null ? ` (E${String(abs).padStart(2, '0')})` : ''}
              </Text>
              {/* An episode the catalogues do not have. TV Time files the
                  broadcast that precedes a season's first episode at position
                  zero, and neither TheTVDB nor TMDB carries it — so there is no
                  title, no still and no air date, and "Episode 0" over an empty
                  page reads as a bug in the app rather than a gap in the data.

                  "Unknown" and not "Special" because that is what is actually
                  known: the app cannot tell what the broadcast was, only that
                  the user watched something the catalogue has no record of.
                  Only when the catalogue offers nothing — a listed special
                  keeps its own name. */}
              <Text style={styles.epTitle}>
                {em?.title ?? (ep === 0 ? t('show.episodeUnknownTitle') : t('show.episodeFallbackTitle', { n: ep }))}
              </Text>
              {/* WHY THIS PAGE IS BARE, said once. TV Time knew this broadcast
                  and neither TheTVDB nor TMDB carries it, so there is no title,
                  no still and no synopsis to fetch — the page holds the user's
                  own watch, rating, feelings and comments and nothing else.
                  Without the line it reads as the app having lost the data it
                  is in fact the only place still keeping. */}
              {!em?.title && !em?.still && (
                <Text style={styles.notInCatalogue}>{t('show.episodeNotInCatalogue')}</Text>
              )}
            </View>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={16} color={colors.dim} />
            {/* The calendar and the eye are what say which date is which, and
                icons are not read — so each date says it in words. */}
            <Text style={styles.metaText} accessibilityLabel={em?.air ? t('a11y.aired', { date: shortDate(em.air) }) : undefined}>
              {em?.air ? shortDate(em.air) : '—'}
            </Text>
            <Ionicons name="eye-outline" size={17} color={colors.dim} style={{ marginStart: 10 }} />
            {/* first watch, with every rewatch date stacked directly beneath it */}
            <View style={{ flex: 1, marginStart: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={styles.metaText} accessibilityLabel={watchedAt ? t('show.watchedOnDate', { date: shortDate(watchedAt) }) : undefined}>
                  {watchedAt ? shortDate(watchedAt) : t('media.notWatched')}
                </Text>
                {rewatches > 0 && (
                  <Text style={[styles.metaText, { color: colors.yellow }]} accessibilityLabel={t('a11y.rewatches', { count: rewatches })}>
                    {`↻ ×${rewatches}`}
                  </Text>
                )}
              </View>
              {rwDates.length > 0 && (
                <Text style={[styles.metaText, { color: colors.yellow, marginTop: 3 }]}>
                  {rwDates.map(shortDate).join(' · ')}
                </Text>
              )}
            </View>
            <View style={{ marginStart: 'auto' }}>
              <CheckCircle
                watched={watched}
                onPress={toggleWatched}
                size={42}
                opensMarkAs
                what={t('a11y.seasonEpisode', { season, episode: ep })}
              />
            </View>
          </View>
          {/* The live room on its air night — renders nothing on any other. */}
          <RoomPill tvdbId={tvdbId} season={season} episode={ep} watched={watched} showName={showName} />
        </View>

        {/* A private note, watched or not — it is yours, not a tracking
            question. On this phone only; see components/note-row.tsx. */}
        <View style={[styles.card, { paddingVertical: 0 }]}>
          <NoteRow showId={tvdbId} season={season} episode={ep} inset={false} />
        </View>

        {/* the tracking questions only exist once you've watched it, like the real app */}
        {watched && (
          <View style={styles.card}>
            <Text style={styles.label} accessibilityRole="header">{t('media.whereDidYouWatchPoll')}</Text>
            <ScrollView keyboardShouldPersistTaps="handled"
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, flexGrow: 1, justifyContent: 'center' }}>
              {watchTiles.map((tile, i) => (
                <Pressable
                  key={tile.name}
                  style={{ width: 82, alignItems: 'center' }}
                  accessibilityRole="radio"
                  accessibilityLabel={tile.labelKey ? t(tile.labelKey) : tile.name}
                  accessibilityState={{ selected: watchedOn === tile.name }}
                  onPress={() => {
                    const next = watchedOn === tile.name ? null : tile.name;
                    setWatchedOn(next);
                    if (show) setEpisodeWatchedOn(show.tvdbId, season, ep, next);
                  }}>
                  <View style={[styles.provTile, watchedOn === tile.name && { borderWidth: 1.5, borderColor: colors.yellow }]}>
                    {tile.logo && !badLogos.includes(tile.logo) ? (
                      <Image
                        source={{ uri: tile.logo }}
                        style={{ width: 34, height: 34, borderRadius: 8 }}
                        cachePolicy="disk"
                        onError={() => setBadLogos((b) => [...b, tile.logo!])}
                      />
                    ) : tile.icon == null ? (
                      // A service with no logo — or one that will not load — is its
                      // initials, as TV Time drew it, never an empty box (8 Oct).
                      <Text style={styles.provInitials} numberOfLines={1}>
                        {tile.name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 3)
                          .toUpperCase()}
                      </Text>
                    ) : (
                      <Ionicons
                        name={(tile.icon ?? 'ellipsis-horizontal') as 'ellipsis-horizontal'}
                        size={30}
                        color={tile.name === 'Unofficial' ? '#E4364C' : colors.text}
                      />
                    )}
                  </View>
                  <Text style={styles.provLabel} numberOfLines={2}>
                    {(tile.labelKey ? t(tile.labelKey) : tile.name).toLocaleUpperCase(currentLocale())}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.hair} />
            <Text style={styles.label} accessibilityRole="header">
              {t('episode.ratePollLabel')}
              {/* the value, so a half star is read and not squinted at: live
                  under a sliding finger, then what was given */}
              {(starPreview ?? stars) != null && <Text style={styles.ratingValue}>{`  ${starNumber(starPreview ?? stars ?? 0)}`}</Text>}
            </Text>
            {/* THE COMMUNITY'S AVERAGE AND ITS ›, right under the question it
                answers. It sat at the bottom in "Episode info", where TV Time
                printed its 4.9/5, and nobody found the breakdown there (14 Oct,
                the developer: "the arrow should be next to Rate this episode").
                Shown with the percentages, by the same rule. */}
            {starPct != null && (
              <View style={styles.communityLine}>
                <CommunityRating counts={agg?.score_counts} mine={stars} />
              </View>
            )}
            {/* stars in the box, names and figures under it — the design's
                layout (design/referance/12-episode-page-top.png), and the only
                one that leaves room for a percentage per column. The film
                screen's control: a tap is a whole star, a slide gives halves.
                A slide here also has to beat the episode pager — see
                `starsHeld` in the screen below. */}
            <HalfStarControl
              value={stars}
              size={29}
              on={colors.brand}
              off={colors.pillGrey}
              style={styles.rateBox}
              cellStyle={styles.starCell}
              // "Your rating, 3.5 out of 5 stars, SUPER": one adjustable
              // element, half a star per swipe, with the legend's word said
              label={t('halfStars.label')}
              valueText={
                stars == null
                  ? t('halfStars.unrated')
                  : `${t('halfStars.value', { value: starNumber(stars), max: 5 })}, ${t(STARS[myStar ?? 0])}`
              }
              onTap={rate}
              onSlide={setRating}
              onPreview={setStarPreview}
              onHold={onStarsHeld}
            />
            {/* SAID ONCE, OR NOT AT ALL. Until there are figures the words
                only repeat what the slider already says ("2.5 out of 5 stars,
                GOOD"), and the held blank lines below were focusable spaces —
                so the legend is hidden. With figures it is one sentence. */}
            <View
              style={styles.starLegend}
              {...(starPct != null
                ? { accessible: true, accessibilityLabel: STARS.map((k, i) => `${t(k)}, ${starPct[i] ?? 0}%`).join('; ') }
                : a11yHidden())}>
              {STARS.map((lblKey, i) => (
                // the label keeps its own colour until there are figures to
                // rank it against — an unrated episode must look exactly as it
                // did before any of this existed
                <View key={lblKey} style={styles.starCell}>
                  <Text style={[styles.starLabel, starPct != null && (i === myStar ? styles.starLabelMine : styles.starLabelOther)]}>
                    {t(lblKey)}
                  </Text>
                  {/* ALWAYS RENDERED, empty until there is a figure. A row
                      that only exists once the number arrives changes the
                      height of everything under it the moment a vote settles,
                      so the feelings grid jumps up the screen as you read it.
                      A blank line of the same size holds the place. */}
                  <Text style={[styles.starPct, i === myStar && styles.starPctMine]}>
                    {starPct != null ? `${starPct[i] ?? 0}%` : ' '}
                  </Text>
                  {/* A HALF SAYS SO IN ITS COLUMN: 3.5 stands under the fourth
                      star, and without the figure it reads as a four. A line
                      always held for the same reason as the one above. */}
                  <Text style={styles.starHalf}>{i === myStar && stars != null && stars % 2 === 1 ? starNumber(stars) : ' '}</Text>
                </View>
              ))}
            </View>
            {/* ALWAYS SHOWN, as on the film screen: a slide is invisible and a
                tap looks exactly like 1.7's whole stars. */}
            <HalfStarHint color={colors.dim} />

            <View style={styles.hair} />
            <Text style={styles.label} accessibilityRole="header">{t('media.howDidYouFeelPoll')}</Text>
            <View style={styles.emoGrid}>
              {EMOTIONS.map((e, i) => {
                // a tile shows a figure only where the community has one: an
                // emotion nobody picked is absent from the blob, and printing
                // "0%" under all twelve is noise, not information
                const name = SERVER_EMOTION[i];
                const pct = name != null ? emoPct[name] : undefined;
                return (
                  <Pressable
                    key={e.label}
                    style={[styles.emo, emotions.has(i) && { backgroundColor: colors.brand }]}
                    accessibilityRole="checkbox"
                    // The word, not the emoji's own name, and the share when there is one.
                    accessibilityLabel={pct != null ? `${t(e.label)}, ${pct}%` : t(e.label)}
                    accessibilityState={{ checked: emotions.has(i) }}
                    onPress={() => feel(i)}>
                    <Text style={{ fontSize: 24 }}>{e.face}</Text>
                    <Text style={[styles.emoLabel, emotions.has(i) && { color: colors.onBrand }]}>{t(e.label)}</Text>
                    {/* blank rather than absent, for the reason the stars
                        give above: twelve tiles that grow a line each would
                        re-flow the whole grid. */}
                    <Text style={[styles.emoPct, emotions.has(i) && { color: colors.onBrand }]}>
                      {pct != null ? `${pct}%` : ' '}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* real character art where we have it (anime); cast photos otherwise */}
            {!!(sm?.characters?.length || sm?.cast?.length) && (
              <>
                <View style={styles.hair} />
                <Text style={styles.label} accessibilityRole="header">{t('media.whoWasFavoritePoll')}</Text>
                <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {sm?.characters?.length
                    ? orderPollCast(sm.characters.slice(0, 20), charPct).map((c, i, row) => {
                        const picked = favChar === c.name;
                        // Everyone else steps back once an answer exists — same
                        // rule as the film screen's poll.
                        const dimmed = favChar != null && !picked;
                        return (
                          <Pressable
                            // THE NAME ALONE, NEVER THE INDEX. This row re-sorts
                            // by vote share, so a card's position changes the
                            // moment somebody picks — and an index in the key
                            // makes that a different key, which tears the card
                            // down and builds a new one instead of moving it.
                            // The image remounts mid-flight and the card is left
                            // showing its own grey. Pick then unpick and half the
                            // row goes blank. The name is already the identity:
                            // `favChar === c.name` is how picking works at all.
                            // Repeated names get a suffix (`pollKeys`).
                            key={pollKeys(row.map((x) => x.name))[i]}
                            style={[{ width: 96, alignItems: 'center' }, dimmed && styles.charDim]}
                            accessibilityRole="radio"
                            accessibilityLabel={charPct[c.name] != null ? `${c.name}, ${charPct[c.name]}%` : c.name}
                            accessibilityState={{ selected: picked }}
                            onPress={() => pickCharacter(c.name)}>
                            <View style={[styles.charCard, picked && styles.charPicked]}>
                              <Image source={{ uri: c.image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                              {picked && (
                                <View style={styles.charCheck}>
                                  <Ionicons name="checkmark" size={14} color={colors.onYellow} />
                                </View>
                              )}
                            </View>
                            <Text style={[styles.charName, picked && { color: colors.yellow }]} numberOfLines={1}>
                              {c.name.toUpperCase()}
                            </Text>
                            {charPct[c.name] != null && <Text style={styles.charPct}>{`${charPct[c.name]}%`}</Text>}
                          </Pressable>
                        );
                      })
                    : orderPollCast(sm!.cast!.slice(0, 20), charPct).map((c, i, row) => {
                        const label = pollLabel(c);
                        // The CHARACTER's face, the performer's only as a
                        // fallback — this row asks who your favourite CHARACTER
                        // was, and used to answer it with a headshot of the
                        // voice actor.
                        const face = characterFace(c);
                        const picked = !!label && favChar === label;
                        const dimmed = favChar != null && !picked;
                        return (
                          <Pressable
                            // Same reorder, same rule — the label is what a vote
                            // is recorded against, so it is the identity here.
                            // "Correspondent" x12 (The Daily Show): `pollKeys`.
                            key={pollKeys(row.map((x) => pollLabel(x) || (x.name ?? '')))[i]}
                            style={[{ width: 96, alignItems: 'center' }, dimmed && styles.charDim]}
                            accessibilityRole="radio"
                            accessibilityLabel={charPct[label] != null ? `${label}, ${charPct[label]}%` : label}
                            accessibilityState={{ selected: picked }}
                            onPress={() => label && pickCharacter(label)}>
                            <View style={[styles.charCard, picked && styles.charPicked]}>
                              {face ? (
                                <Image source={{ uri: face }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                              ) : (
                                <Ionicons name="person" size={30} color="#B9B9C0" />
                              )}
                              {picked && (
                                <View style={styles.charCheck}>
                                  <Ionicons name="checkmark" size={14} color={colors.onYellow} />
                                </View>
                              )}
                            </View>
                            <Text style={[styles.charName, picked && { color: colors.yellow }]} numberOfLines={1}>
                              {label.toUpperCase()}
                            </Text>
                            {charPct[label] != null && <Text style={styles.charPct}>{`${charPct[label]}%`}</Text>}
                          </Pressable>
                        );
                      })}
                </ScrollView>
              </>
            )}
          </View>
        )}

        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.h2} accessibilityRole="header">{t('media.whereToWatch')}</Text>
            <Ionicons name="settings-outline" size={18} color={colors.dim} />
          </View>
          {sm?.providers?.length ? (
            // same lines as the film page: the kind leads its line quietly
            providerLines(sm.providers).map(([kind, names], i) => (
              <Text key={kind ?? `any${i}`} style={{ color: colors.text, fontSize: 15, marginTop: i === 0 ? 10 : 2 }}>
                {kind ? <Text style={{ color: colors.dim, fontSize: 12.5, fontWeight: '600' }}>{t(`watchKind.${kind}`)}  </Text> : null}
                {names.join(' · ')}
              </Text>
            ))
          ) : (
            <Text style={{ color: colors.text, fontSize: 15, marginTop: 10 }}>{t('media.providersUnavailable')}</Text>
          )}
          <InMyLibrary
            show={tvdbId}
            season={season}
            episode={ep}
            style={{ color: colors.text, fontSize: 15, marginTop: 2 }}
            kindStyle={{ color: colors.dim, fontSize: 12.5, fontWeight: '600' }}
          />

          <View style={styles.hair} />
          <Text style={styles.h2} accessibilityRole="header">{t('episode.episodeInfoTitle')}</Text>
          {/* the only prose paragraph on this screen — capped so a 1366pt
              iPad doesn't render the synopsis as one enormous line; the rest
              of this page (rows, controls, rating/emotion pickers) is full width */}
          <ContentColumn>
            <Text style={styles.synopsis}>
              {em?.overview ?? t('episode.noSynopsis')}
            </Text>
          </ContentColumn>
        </View>

        {/* unwatched: plain comments row card, like the real app. When watched
            the blue pill below is the entry instead, so this must not also
            render or the screen has two doors to one place. */}
        {!watched && !split && (
          <Pressable
            style={[styles.card, styles.commentsRow]}
            onPress={openComments}
            accessibilityRole="button"
            // Without this the › at the end is read out as a bracket.
            accessibilityLabel={joined ? `${t('show.commentsTitle')}, ${t('community.comments.rowSub')}` : t('show.commentsTitle')}>
            <View style={{ flex: 1 }}>
              <Text style={styles.h2}>{t('show.commentsTitle')}</Text>
              {joined && (
                <Text style={{ color: colors.dim, fontSize: 13, marginTop: 3 }}>
                  {t('community.comments.rowSub')}
                </Text>
              )}
            </View>
            <Text style={{ color: colors.dim, fontSize: 16 }}>›</Text>
          </Pressable>
        )}
      </ScrollView>

      {/* watched: the blue comments pill floats over the content */}
      {watched && !split && (
        <Pressable style={[styles.commentsPillFloat, { bottom: 20 + (process.env.EXPO_OS === 'android' ? insets.bottom : 0) }]} onPress={openComments} accessibilityRole="button">
          <Text style={styles.commentsText}>{t('media.commentsPill')}</Text>
          <Ionicons name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color="#FFF" />
        </Pressable>
      )}
    </View>
  );
}

export default function EpisodePagerScreen() {
  // the pane's width when beside the list, the window's otherwise
  const W = usePageWidth();
  const split = useCommentsSplit();
  // In the Duo's right half the id comes from the page beside it, not the route.
  const pane = useDetailPane();
  const params = useLocalSearchParams<{ id: string }>();
  const id = pane?.id ?? params.id;

  // ids look like "72454-s1e2" — resolve the show from the library first
  // (imported/added shows), falling back to the bundled seed (demo library)
  const m = /^(\d+)-s(\d+)e(\d+)$/.exec(id ?? '');
  const tvdbId = m ? Number(m[1]) : 0;
  const show: Show | undefined =
    (m &&
      (db.getFirstSync<{ tvdbId: number; name: string }>('SELECT tvdbId, name FROM shows WHERE tvdbId = ?', [tvdbId]) ??
        seed.shows.find((s) => s.tvdbId === tvdbId))) ||
    undefined;
  const season = m ? Number(m[2]) : 1;
  const startEp = m ? Number(m[3]) : 1;
  // Bumped when a page adds the show, so the line above re-runs and `show`
  // stops being undefined — otherwise the controls would stay inert until the
  // screen was closed and reopened.
  const [, bumpLibrary] = useReducer((n: number) => n + 1, 0);

  // pager length: the real season length from metadata when we have it; for
  // shows without metadata, at least every episode you've watched is reachable
  // ONE read of the season's watches, not two: this runs on every swipe (the
  // index is state here), and on a 293-episode anime season each read groups
  // every watch row of it.
  const seasonWatches = show ? getSeasonEpisodes(show.tvdbId, season) : [];
  const watchedMax = Math.max(0, ...seasonWatches.map((e) => e.episode));
  const watchedZero = seasonWatches.some((e) => e.episode === 0);
  const total = Math.max(show ? (seasonTotal(show.tvdbId, season) ?? 0) : 0, watchedMax, startEp);
  /**
   * A SEASON CAN START AT ZERO.
   *
   * This pager was built as 1…total and its index as `startEp - 1`, so a link
   * to episode 0 asked for index -1 — invalid, and React Native said so in the
   * log — and the screen quietly showed episode 1 instead. Opening a comment
   * on S4E0 landed on S4E1 and reported no comments, which is true of E1 and
   * says nothing about the episode that was asked for.
   *
   * TV Time files a special that precedes a season's first episode as episode
   * zero (the reference export has one: the Attack on Titan recap that ran the
   * day before Final Season Part 2). TheTVDB does not list it, so `seasonTotal`
   * cannot know about it — the ONLY evidence is that something links to it or
   * that it was watched. Both are checked, so a season only gains a zero when
   * one genuinely exists.
   */
  const first = startEp === 0 || watchedZero ? 0 : 1;
  const episodes = Array.from({ length: Math.max(0, total - first + 1) }, (_, i) => i + first);
  // The POSITION of the requested episode, not the number: they differ by one
  // exactly when the season starts at zero, and that difference was the bug.
  const [index, setIndex] = useState(() => Math.max(0, startEp - first));

  // One request for the whole season, issued here rather than inside each page:
  // the pager mounts every episode's page as you swipe, so a per-page fetch
  // would be one call per episode and a visible pop-in on each swipe. Empty
  // when not joined — which is what makes the community row disappear entirely
  // for people who never joined, with no branch in the page itself.
  // `tvdbId`, not `show?.tvdbId`: what a season's viewers scored is a fact about
  // the season, and withholding it from somebody who does not track the show
  // means the community numbers are missing exactly where they are most useful.
  const aggregates: SeasonAggregates = useSeasonAggregates(tvdbId || undefined, season);

  // page-control style dots: a 5-dot window that follows the current episode,
  // with a smaller edge dot whenever more episodes exist past the window
  const dotCount = Math.min(episodes.length, 5);
  const dotStart = Math.min(Math.max(index - 2, 0), Math.max(episodes.length - dotCount, 0));

  const insets = useSafeAreaInsets();
  const { gesture, headerGesture, animatedStyle, onScroll, onScrollBeginDrag, onScrollSettled, setAtTop } = useSwipeDown({ native: true, off: pane != null });
  // on a wide screen this screen sits beside the list instead of covering it
  const paneStyle = useDetailPaneStyle();

  // the pager and the page scroll views are native scrolls that grab vertical
  // drags and would cancel the dismiss pan before it activates — they list the
  // pan (via its ref) as a simultaneous handler so both can recognize together
  const panRef = useRef<GestureType | undefined>(undefined);
  const pan = useMemo(() => gesture.withRef(panRef), [gesture]);

  /*
   * A SIDEWAYS SLIDE ON THE STARS RATES; ANYWHERE ELSE IT TURNS THE PAGE.
   *
   * The stars (`HalfStarControl`) slide sideways for half stars, and they sit
   * inside a pager that ALSO moves on a sideways drag: in LTR a horizontal
   * paging FlatList — a real native UIScrollView / HorizontalScrollView — and
   * in RTL the `hGesture` pan below. Two things win the stars that drag:
   *
   * 1. THEY ACTIVATE FIRST. The stars' pan goes active after 6 points of
   *    sideways travel. A native scroll view starts dragging only past its
   *    touch slop (about 10 points on iOS, 8dp on Android) and `hGesture`
   *    past 16. Neither side lets the other recognise simultaneously, so the
   *    first to activate takes the touch: UIKit fails the other recognisers on
   *    iOS, RNGH's orchestrator cancels the other handlers on Android.
   *
   * 2. THE PAGER IS SWITCHED OFF WHILE A FINGER IS ON THE STARS, so (1) is not
   *    a race left to luck on a fast flick, where one touch event can cross
   *    both thresholds at once. The stars' pan reports BEGAN the moment the
   *    finger lands — before it has moved — and `onHold(true)` sets
   *    `starsHeld`, which turns into `scrollEnabled={false}` on the FlatList
   *    (UIScrollView disables its own pan recogniser; Android's scroll view
   *    stops intercepting) and `.enabled(false)` on `hGesture`. That lands a
   *    frame or two later, long before a finger has travelled ten points.
   *    The pan's finalize — lift, cancel or fail — gives the pager back.
   *
   * Why not RNGH's `blocksExternalGesture` / `waitFor`: on iOS those relations
   * attach to RNGH's own stand-in recogniser for a native scroll view, not to
   * UIScrollView's pan, so they would not stop the page turning — and a
   * FlatList's ref is not a handler ref to begin with.
   *
   * WHAT IS UNTOUCHED. A swipe that starts anywhere else never reaches the
   * stars, so `starsHeld` stays false and the pager works as before. The
   * stars' pan fails on 12 points of vertical travel, before the dismiss pan
   * (16) or the page's vertical scroll take a drag that started on them, and
   * neither of those is the pager, so neither is switched off.
   */
  const [starsHeld, setStarsHeld] = useState(false);

  // each page keeps its own scroll offset; on page change no scroll event
  // fires, so remember offsets and re-sync the atTop flag ourselves
  const pageOffsets = useRef<Record<number, number>>({});

  // THE PAGE WIDTH CAN CHANGE UNDER AN OPEN PAGER: unfolding an iPhone Duo,
  // rotating or resizing an iPad. The pager's offset is in the OLD width, so
  // the page on screen would slide half off; put it back on its page.
  const listRef = useRef<FlatList<number>>(null);
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: W * index, animated: false });
    // Only a new width moves it; a new index came from the pager itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W]);

  // scrolled into the page → the dots give way to "Show S05 | E35"
  const [titleMode, setTitleMode] = useState(false);
  // The episode NUMBER at this position, not the position plus one: in a season
  // that starts at zero those differ, and the header would name the wrong
  // episode all the way along.
  const headerCode = `S${String(season).padStart(2, '0')} | E${String(episodes[index] ?? startEp).padStart(2, '0')}`;

  // RTL only: stop depending on React Native's RTL horizontal-scroll geometry
  // entirely rather than modelling it. Five earlier commits tried mirroring
  // offsets / `direction: 'ltr'` pins / index-based scrollTo APIs and each was
  // verified wrong on a physical iPhone in a way that never reproduced on a
  // simulator (see 6e824e2, which reverted all of them). Under RTL this
  // screen renders exactly one page and steps `index` with a plain swipe
  // gesture instead — no contentOffset, no getItemLayout, no
  // initialScrollIndex, nothing whose correctness depends on how RN's RTL
  // scroll maths works. The LTR FlatList below is untouched.
  //
  // Direction is NOT flipped for RTL: a physical left swipe steps forward
  // (direction 1) exactly as it does in the LTR pager below. Reversing it
  // would reintroduce the same direction-dependent reasoning that produced
  // five wrong fixes; if the owner wants RTL swipe direction mirrored, that
  // is a separate, deliberate decision to make on a device that can verify it.
  const dragX = useSharedValue(0);
  const pageAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.value }] }));

  // same side effects onMomentumScrollEnd runs for the LTR FlatList below:
  // land on the new page's cached scroll offset and resync titleMode/atTop,
  // since changing `index` this way fires no scroll event of its own.
  const applyPagerStep = useCallback(
    (direction: 1 | -1) => {
      setIndex((prev) => {
        const next = nextPage(prev, episodes.length, direction);
        const y = pageOffsets.current[next] ?? 0;
        setAtTop(y <= 2);
        setTitleMode(y > 60);
        return next;
      });
    },
    [episodes.length, setAtTop],
  );

  // activeOffsetX / failOffsetY mirror the vertical dismiss pan's own
  // activeOffsetY / failOffsetX (see useSwipeDown) so the two axes stay
  // mutually exclusive and neither gesture can swallow the other's touch.
  const hGesture = useMemo(
    () =>
      Gesture.Pan()
        // off while a finger is on the stars — see `starsHeld`
        .enabled(!starsHeld)
        .activeOffsetX([-16, 16])
        .failOffsetY([-15, 15])
        .onUpdate((e) => {
          dragX.value = e.translationX;
        })
        .onEnd((e) => {
          const dir = swipeDirection(e.translationX, e.velocityX, W, I18nManager.isRTL);
          dragX.value = withTiming(0, { duration: 150 });
          if (dir !== 0) runOnJS(applyPagerStep)(dir);
        }),
    [W, dragX, applyPagerStep, starsHeld],
  );

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top - barTuck(insets.top) }, animatedStyle, paneStyle, split && splitRow]}>
        <SplitPage split={split}>
        {/* Native, transparent: its close button goes into the iPhone Duo's strip.
            The pager dots below stay in the same row, centred under it. */}
        <PaneBar />
        {!pane && (
        <ScreenOptions
          options={{
            headerShown: true,
            headerTransparent: true,
            title: '',
            ...headerItems({ left: [closeItem()] }),
          }}
        />
        )}
        {/* header right under the status bar: close + pager dots — it never
            scrolls, so dragging it down always dismisses */}
        <GestureDetector gesture={headerGesture}>
        <View style={styles.header}>
          {titleMode ? (
            <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
              {show?.name ?? ''} {headerCode}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {dotStart > 0 && <View style={[styles.dot, styles.dotMini]} />}
              {Array.from({ length: dotCount }, (_, i) => dotStart + i).map((d) => (
                <View key={d} style={[styles.dot, d === index && { backgroundColor: colors.yellow }]} />
              ))}
              {dotStart + dotCount < episodes.length && <View style={[styles.dot, styles.dotMini]} />}
            </View>
          )}
        </View>
        </GestureDetector>

        {/* swipe left/right = previous/next episode; grey page surface like the real app */}
        {!I18nManager.isRTL && (
          <FlatList keyboardShouldPersistTaps="handled"
            ref={listRef}
            style={{ backgroundColor: colors.bg }}
            horizontal
            pagingEnabled
            // off while a finger is on the stars — see `starsHeld`
            scrollEnabled={!starsHeld}
            showsHorizontalScrollIndicator={false}
            simultaneousHandlers={panRef}
            data={episodes}
            // The community numbers arrive AFTER the first paint — one request
            // per season, resolved a few hundred ms in. FlatList caches its
            // rendered items and will not call renderItem again just because
            // the parent re-rendered, so without this the percentages only
            // appeared on a SECOND visit, once the cache was warm enough to be
            // read synchronously during the first render.
            // `index` too: which page is hidden from VoiceOver changes with it
            extraData={[aggregates, index]}
            keyExtractor={(n) => String(n)}
            // The position, never `startEp - 1`: in a season with an episode
            // zero that lands one page early (tapping S4E13 of Attack on Titan
            // opened E12 while the header said E13).
            initialScrollIndex={Math.max(0, Math.min(startEp - first, episodes.length - 1))}
            contentOffset={{ x: W * Math.max(0, Math.min(startEp - first, episodes.length - 1)), y: 0 }}
            getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
            /*
             * ONE PAGE FIRST, NEIGHBOURS AFTER (14 Oct). FlatList's defaults —
             * ten items up front, a window of ten screens either side — made
             * opening an episode render up to ten whole episode pages, each
             * with its own SQLite reads, before the first frame: the "I press
             * an episode and nothing happens" delay. Measured on the simulator
             * the open cost grew with the number of pages mounted (one: 45ms,
             * eight: 130ms), and a phone pays several times that. Now the page
             * asked for is drawn alone, and two either side follow one per
             * batch once it is on screen — enough that a swipe never lands on
             * a blank page.
             */
            initialNumToRender={1}
            maxToRenderPerBatch={1}
            windowSize={5}
            onMomentumScrollEnd={(e) => {
              const page = Math.round(e.nativeEvent.contentOffset.x / W);
              setIndex(page);
              const y = pageOffsets.current[page] ?? 0;
              setAtTop(y <= 2);
              setTitleMode(y > 60);
            }}
            renderItem={({ item, index: i }) => (
              <EpisodePage
                show={show}
                tvdbId={tvdbId}
                onAdded={bumpLibrary}
                season={season}
                ep={item}
                agg={aggregates[item]}
                simRef={panRef}
                onStarsHeld={setStarsHeld}
                // Only the page on screen is read. The pager keeps a few
                // neighbours mounted, and every one of them was in VoiceOver's
                // order — ten COMMENTS buttons, whole episodes off the edge.
                offscreen={i !== index}
                onScroll={(e) => {
                  const y = e.nativeEvent.contentOffset.y;
                  pageOffsets.current[i] = y;
                  if (i === index) setTitleMode(y > 60);
                  onScroll(e);
                }}
                onScrollBeginDrag={onScrollBeginDrag}
                onScrollSettled={(e) => {
                  const y = e.nativeEvent.contentOffset.y;
                  pageOffsets.current[i] = y;
                  if (i === index) setTitleMode(y > 60);
                  onScrollSettled(e);
                }}
              />
            )}
          />
        )}

        {/* RTL: a single rendered page, stepped by index — see the comment
            above `dragX` for why this does not use a scrolling FlatList */}
        {I18nManager.isRTL && (
          <GestureDetector gesture={hGesture}>
            <Animated.View style={[{ flex: 1, backgroundColor: colors.bg }, pageAnimatedStyle]}>
              <EpisodePage
                show={show}
                tvdbId={tvdbId}
                onAdded={bumpLibrary}
                season={season}
                ep={episodes[index] ?? startEp}
                agg={aggregates[episodes[index] ?? startEp]}
                simRef={panRef}
                onStarsHeld={setStarsHeld}
                onScroll={(e) => {
                  const y = e.nativeEvent.contentOffset.y;
                  pageOffsets.current[index] = y;
                  setTitleMode(y > 60);
                  onScroll(e);
                }}
                onScrollBeginDrag={onScrollBeginDrag}
                onScrollSettled={(e) => {
                  const y = e.nativeEvent.contentOffset.y;
                  pageOffsets.current[index] = y;
                  setTitleMode(y > 60);
                  onScrollSettled(e);
                }}
              />
            </Animated.View>
          </GestureDetector>
        )}
        </SplitPage>
        {/* The episode on screen, following the pager as it turns. */}
        <SideThread
          split={split}
          padTop={false}
          target={{ source: 'tvdb', key: String(tvdbId), season, episode: episodes[index] ?? startEp, title: show?.name ?? showMeta(tvdbId)?.name }}
        />
      </Animated.View>
    </GestureDetector>
  );
}

/** The open iPhone Duo held upright puts a 48 pt bar under the status bar
 *  (an 84 pt top inset), and the dots row stacked under it made a tall black
 *  band (Mahmood, 1 Nov). There the dots ride in the bar's row, beside close. */
const barTuck = (top: number) => (top >= 80 ? 48 : 0);

const styles = StyleSheet.create({
  header: { height: 46, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: '600', maxWidth: '68%' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.pillGrey },
  dotMini: { width: 5, height: 5, borderRadius: 2.5 },
  // black cards on the grey page, like the real app
  card: {
    // A card on the page's own colour: black on black reads by its shadow
    // and its thumbnail, white on white reads as nothing. On paper it sinks.
    backgroundColor: appliedLight() ? colors.card : colors.bg,
    borderRadius: radius.card,
    marginHorizontal: 10,
    marginTop: 12,
    padding: 14,
    overflow: 'hidden',
  },
  hair: { height: 1, backgroundColor: colors.line, marginVertical: 16, marginHorizontal: -14 },
  still: {
    // slightly taller than 16:9 so the title overlay has room, like the real card
    aspectRatio: 1.6,
    backgroundColor: colors.card,
    justifyContent: 'flex-end',
  },
  titleOverlay: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    paddingTop: 44,
    experimental_backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0))',
  },
  showPill: {
    position: 'absolute',
    top: 12,
    start: 12,
    borderWidth: 1,
    borderColor: colors.onArt,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(0,0,0,.45)',
    maxWidth: '72%',
  },
  showPillText: { color: colors.onArt, fontSize: 11, fontWeight: '700', letterSpacing: ls(0.8) },
  code: { color: colors.onArt, fontSize: 20, fontWeight: '700' },
  notInCatalogue: { color: colors.dim, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  // On the episode still — see `colors.onArt`.
  epTitle: { color: colors.onArtDim, fontSize: 14.5, marginTop: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 11 },
  metaText: { color: colors.dim, fontSize: 14 },
  // TV Time: WHERE DID YOU WATCH? etc. in white, smaller and tighter.
  label: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: ls(0.6),
    textAlign: 'center',
    marginBottom: 14,
  },
  provTile: {
    width: 82,
    height: 62,
    borderRadius: 8,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  provInitials: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: ls(0.5) },
  provLabel: {
    color: colors.dim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: ls(0.5),
    textAlign: 'center',
    marginTop: 7,
  },
  ratingValue: { color: colors.brand, fontWeight: '800' },
  rateBox: {
    backgroundColor: colors.panel,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '72%',
    alignSelf: 'center',
  },
  /** Shared by the star row and the legend under it so the two line up: equal
   *  flex columns, not two lots of space-around over different content widths. */
  starCell: { flex: 1, alignItems: 'center', gap: 3 },
  starLegend: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    width: '72%',
    alignSelf: 'center',
    marginTop: 6,
  },
  starLabel: { color: colors.dim, fontSize: 9.5, fontWeight: '700', letterSpacing: ls(0.5) },
  /** Your own star is the one the eye should find first. */
  starLabelMine: { color: colors.text, fontWeight: '800' },
  starLabelOther: { color: colors.faint },
  starPct: { color: colors.dim, fontSize: 11, fontWeight: '600' },
  starPctMine: { color: colors.text, fontWeight: '800' },
  starHalf: { color: colors.brand, fontSize: 10.5, fontWeight: '800' },
  emoPct: { color: colors.dim, fontSize: 9, fontWeight: '700' },
  emoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'space-between' },
  emo: {
    width: '22%',
    backgroundColor: colors.card,
    borderRadius: radius.card,
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  emoLabel: { color: colors.dim, fontSize: 9, fontWeight: '700', letterSpacing: ls(0.4), textTransform: 'uppercase' },
  charCard: {
    width: 96,
    height: 110,
    borderRadius: 6,
    backgroundColor: '#E9E9EC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  charPicked: { borderWidth: 2, borderColor: colors.yellow },
  charCheck: {
    position: 'absolute',
    top: 5,
    end: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  charName: { color: colors.dim, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(0.6), marginTop: 7 },
  // The community's share of the vote, exactly the figure under a feelings
  // tile: same size, same weight, same colour. Rendered only when there IS a
  // number — never a 0% and never a placeholder.
  charPct: { color: colors.dim, fontSize: 9, fontWeight: '700', marginTop: 2 },
  // Dimmed, not hidden: the others stay legible and stay tappable, because
  // changing your mind is one tap and must not feel like undoing something.
  charDim: { opacity: 0.4 },
  // TV Time's section title: ~18pt, medium weight (17 Oct 2026).
  h2: { color: colors.text, fontSize: 18, fontWeight: '600' },
  communityLine: { alignItems: 'center', marginTop: 4, marginBottom: 10 },
  synopsis: { color: colors.text, fontSize: 15.5, lineHeight: 22, marginTop: 10 },
  commentsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 18 },
  commentsPillFloat: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.blue,
    borderRadius: radius.pill,
    paddingVertical: 13,
    paddingHorizontal: 28,
  },
  commentsText: { color: '#FFF', fontSize: 13.5, fontWeight: '700', letterSpacing: ls(1) },
});
