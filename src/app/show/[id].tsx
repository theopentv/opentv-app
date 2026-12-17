import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated as RNAnimated, Easing as RNEasing, FlatList, I18nManager, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';
import { Gesture, GestureDetector, LegacyScrollView as ScrollView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  runOnJS,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';

import { a11yAction, a11yHidden } from '@/a11y';
import { NoteRow } from '@/components/note-row';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { posterSpeech } from '@/components/poster';
import { PaneBar } from '@/components/pane-bar';
import { useSwipeDown } from '@/components/swipe-down';
import { StatusBarOnCover } from '@/components/profile-template';
import { RatingsGrid } from '@/components/ratings-grid';
import { SideThread, SplitPage, splitRow, useCommentsSplit, usePageWidth } from '@/components/side-thread';
import { CheckCircle, closeItem, ContentColumn, moreMenuItem, TopTabs, pageDrag, useDetailPane, useDetailPaneStyle, useDetailRouter, useDetailWidth, headerItems, ScreenOptions } from '@/components/ui';
import seed from '@/seed';
import db, { getShowRatings, getInterest, setInterest as saveInterest, addShow, deleteShow, getMeta, showWatchCount, trackedShowIds, getSeasonEpisodes, getSeasons, getWatchedSet, markWatchedMany, setFollowing, setShowArchived, setShowFavorited, setShowFinished, type EpisodeWatch } from '@/db';
import { confirmUnmark } from '@/unmark';
import { tapLight, tapSelection } from '@/haptics';
import { InMyLibrary } from '@/components/in-my-library';
import { markWatchedWithPrompt } from '@/mark';
import { showTvdbIdForTmdb } from '@/catalog';
import { absoluteEpisode, episodeMeta, onShowMetaChange, seasonTotal, showMeta, tvdbIdForTmdb, type EpisodeMeta, type ShowMeta, type SimilarMeta, orderedEpisodes } from '@/metadata';
import { airCountdown, ratingSeries, characterFace } from '@/pure';
import { filledStarText } from '@/star-rating';
import { fetchSeasonAggregates, useSeasonAggregatesAnswer, type SeasonAggregates } from '@/community-ratings';
import { chartPages } from '@/rating-chart';
import { useJoined } from '@/community-session';
import { airedTotalOf, regularSeen, showIsOver } from '@/show-status';
import { fetchShowMeta, providersLackKind } from '@/show-meta-fetch';
import { appliedLight, colors, radius, space, ls } from '@/theme';
import { SeasonEffect } from '@/components/season-effect';
import { currentLook } from '@/season';
import { isPlus, plusUiVisible, requirePlus } from '@/plus';
import { currentLocale, fmtDecimal, genreText, statusText, t } from '@/i18n';
import { useRemoteChange } from '@/device-sync';
import { SharedListsBand } from '@/components/poster-band';
import { TogetherStrip } from '@/components/together-strip';
import { intlTag } from '@/locale-resolve';

/** The page's scroll views, animated so the banner reads their offset on the UI thread. */
const PageScroll = Animated.createAnimatedComponent(ScrollView);

const TABS = ['About', 'Episodes'] as const;

const INTERESTS = [
  'media.interests.cast',
  'media.interests.premise',
  'media.interests.creators',
  'show.interests.network',
  'media.interests.franchise',
  'media.interests.other',
] as const;

/**
 * The count in the locale's own digits (15 Oct): "11.1K" was English in every
 * language. Hermes on iOS ignores `notation: 'compact'` and prints it whole —
 * "11,080", "11.080" — which reads right everywhere, so no suffix table of our own.
 */
function countLabel(n: number): string {
  return n.toLocaleString(intlTag(currentLocale()));
}

// carousel geometry, derived per render from the live window width so an iPad
// rotation re-lays the cards out instead of keeping the import-time width.
// The Episodes tab is a list of rows/bands, not prose, so it runs full width
// (not ContentColumn-capped) — this sizes against the raw window width.
const cardWidth = (w: number) => Math.round(w * 0.7);
const cardSide = (w: number) => Math.round((w - cardWidth(w)) / 2);
// equal side insets so every card (first and last included) centers on screen

type CarItem =
  | { kind: 'ep'; season: number; episode: number; watched: boolean }
  | { kind: 'finished' };

function shortDate(iso: string): string {
  const d = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(intlTag(currentLocale()), { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ShowScreen() {
  // the pane's width when this screen sits beside the list, else the window's.
  // The carousel and the ratings chart both page against this, so measuring the
  // window instead would make every page wider than its own container.
  const W = usePageWidth();
  // Opened wide (iPhone Duo), the show's thread sits beside the page.
  const split = useCommentsSplit();
  // the community-ratings chart is a full-width band, not capped prose — it
  // sizes against the raw window width
  const CHART_W = W;
  const CARD_W = cardWidth(W);
  const CARD_SIDE = cardSide(W);
  const insets = useSafeAreaInsets();
  const winW = useDetailWidth();
  // Read once per page: the season does not change while a page is open.
  const [season] = useState(() => currentLook(isPlus()));
  // In the Duo's right half the id comes from the list beside it, not the route.
  const pane = useDetailPane();
  const params = useLocalSearchParams<{ id: string; tmdbId?: string }>();
  const id = pane?.id ?? params.id;
  const tmdbId = pane ? undefined : params.tmdbId;
  const detail = useDetailRouter();
  const tvdbId = Number(id);

  // metadata for shows outside the bundle arrives from TMDB at runtime
  const [metaState, setMetaState] = useState<'ready' | 'loading' | 'failed'>(() =>
    showMeta(tvdbId) != null ? 'ready' : 'loading',
  );
  useEffect(() => {
    // runs even when metadata exists: a stale entry refreshes in the
    // background (new seasons appear), a fresh one resolves instantly
    fetchShowMeta(tvdbId, tmdbId ? Number(tmdbId) : null, providersLackKind(showMeta(tvdbId))).then((m) => setMetaState(m ? 'ready' : 'failed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the show itself: your library row first, seed as fallback, and for
  // untracked previews a stub built from the fetched metadata
  const dbShow = db.getFirstSync<{ tvdbId: number; name: string; episodesSeen: number; followed: number; favorited: number; archived: number; finished: number; addedAt: string | null }>(
    'SELECT tvdbId, name, episodesSeen, followed, favorited, archived, finished, addedAt FROM shows WHERE tvdbId = ?',
    [tvdbId],
  );
  // a show fix-matched to a different (current) TVDB id leaves a breadcrumb at
  // the old id — if we landed on that orphaned id, forward to the real one so
  // the page never shows "Add show" for a show that's actually tracked
  useEffect(() => {
    if (dbShow) return;
    const to = Number(getMeta(`showRemap:${tvdbId}`));
    if (Number.isFinite(to) && to > 0 && to !== tvdbId) router.replace(`/show/${to}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const seedShow = seed.shows.find((s) => String(s.tvdbId) === id);
  const fetched = showMeta(tvdbId);
  const show =
    dbShow ??
    seedShow ??
    (fetched ? { tvdbId, name: fetched.name ?? '', episodesSeen: 0, followed: 0 } : undefined);
  const [tab, setTab] = useState<(typeof TABS)[number]>('About');
  // seasons stay open independently: opening one no longer closes the last,
  // so you can compare two seasons without losing your place
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  // cap how many episode rows render at once — a plain ScrollView can't
  // virtualize, so expanding a mega-season (Detective Conan = 1207 eps) would
  // otherwise mount thousands of rows and crash. Normal shows never hit it.
  //
  // PER SEASON, not shared: with several open, one "Show more" would otherwise
  // raise the cap on every open season at once and mount the very thousands of
  // rows this exists to prevent.
  const [epLimits, setEpLimits] = useState<Readonly<Record<number, number>>>({});
  const limitFor = (season: number) => epLimits[season] ?? 120;
  // Settings → Hide watched episodes. Read once when the page opens: a
  // render-time meta read would be memoised by the React Compiler.
  const [hideWatched] = useState(() => getMeta('hideWatched') === '1');
  const [interest, setInterest] = useState<number | null>(null);
  /*
   * READ ON FOCUS, NOT DURING RENDER. The React Compiler memoises render-time
   * calls against their arguments, so a `getInterest(...)` in the body would be
   * computed once and kept — including across the write below. State React sets
   * is the only invalidation that survives it.
   */
  useFocusEffect(
    useCallback(() => {
      setInterest(getInterest('show', tvdbId));
    }, [tvdbId]),
  );

  /*
   * THE RATING CHART'S DATA, HELD IN STATE RATHER THAN READ WHILE RENDERING.
   *
   * `getShowRatings(tvdbId)` takes only the show id, so the React Compiler is
   * free to memoise it against that id and never call it again — and a rating
   * is given on the EPISODE screen, so the number this chart draws would stay
   * whatever it was the first time the show was opened. Reading it in the
   * focus effect makes it state React itself set, which is the one form of
   * invalidation the compiler cannot fold away (see CLAUDE.md).
   */
  const [myRatings, setMyRatings] = useState<Map<number, { episode: number; value: number }[]>>(new Map());
  /*
   * THE GRID NEEDS THE WHOLE SHOW, not only the seasons with ratings in them:
   * a season you rated nothing of is a column of empty cells, and leaving it
   * out would quietly renumber every season to its right.
   */
  const [gridEpisodes, setGridEpisodes] = useState<{ season: number; episode: number }[]>([]);
  const [gridRatings, setGridRatings] = useState<Map<string, number>>(new Map());
  useFocusEffect(
    useCallback(() => {
      const flat = getShowRatings(tvdbId);
      const by = new Map<number, { episode: number; value: number }[]>();
      for (const [key, stars] of flat) {
        const [season, episode] = key.split('-').map(Number);
        if (!by.has(season)) by.set(season, []);
        by.get(season)!.push({ episode, value: stars });
      }
      setMyRatings(by);
      setGridRatings(flat);
      setGridEpisodes(orderedEpisodes(tvdbId));
    }, [tvdbId]),
  );

  const pickInterest = (i: number) => {
    const next = interest === i ? null : i;
    setInterest(next);
    saveInterest('show', tvdbId, next);
  };
  // the ⋯ menu: null = closed. Built on open so it reads current follow /
  // favorite / finished state rather than a stale snapshot.
  const [menu, setMenu] = useState<SheetAction[] | null>(null);
  const [chartPage, setChartPage] = useState(0);
  /**
   * WHICH POINT THE READER ASKED ABOUT.
   *
   * The one thing everybody hated about this chart in TV Time is that a dot
   * never told you which episode it was — you could see that something fell
   * apart and never find out what. Cleared on a season change, because a
   * readout naming an episode from the page you just left is worse than none.
   */
  const [picked, setPicked] = useState<{ season: number; episode: number } | null>(null);

  // re-read the database whenever this screen regains focus (e.g. after
  // the Mark as… sheet changes a watch)
  const [tick, setTick] = useState(0);
  // The one "something changed, re-read" the episode rows are handed. Stable,
  // so a memoised row is not redrawn just because its parent was.
  const bump = useCallback(() => setTick((t) => t + 1), []);
  // ⋯ → Refresh show info: this show only (Settings has the all-shows one)
  const [refreshing, setRefreshing] = useState(false);
  const refreshShow = () => {
    if (refreshing) return;
    setRefreshing(true);
    const before = showMeta(tvdbId)?.fetchedAt;
    // fetchShowMeta never rejects; a failed pull hands back the cached copy
    fetchShowMeta(tvdbId, tmdbId ? Number(tmdbId) : null, true)
      .then((m) => {
        // Said out loud: the menu closes at once, and a refresh that changes
        // nothing visible otherwise looks like a tap that did nothing.
        if (m && m.fetchedAt !== before) {
          tapLight();
          Alert.alert(t('show.actions.refreshed'));
        } else Alert.alert(t('show.actions.refreshFailed'));
      })
      .catch(() => Alert.alert(t('show.actions.refreshFailed')))
      .finally(() => {
        setRefreshing(false);
        setTick((t) => t + 1);
      });
  };
  /* An episode ticked on the other device must appear here without leaving
     and coming back — see `onRemoteChange`. Same `setTick` every in-screen
     action already uses, so nothing new has to be kept in step. */
  useRemoteChange(() => setTick((t) => t + 1));
  /* And when THIS show's metadata is replaced while the page is open — the
     plot refetched in a newly chosen language by the background pass. */
  useEffect(() => onShowMetaChange((id) => id === tvdbId && setTick((t) => t + 1)), [tvdbId]);
  useFocusEffect(
    useCallback(() => {
      setTick((t) => t + 1);
      // Fix match may have fetched + cached the metadata behind this screen
      if (showMeta(tvdbId)) setMetaState((s) => (s === 'failed' ? 'ready' : s));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  // every season from metadata (incl. never-started ones) merged with your
  // watched counts from the database
   
  const seasons = useMemo(() => {
    if (!show) return [];
    const db = new Map(getSeasons(show.tvdbId).map((r) => [r.season, r.watched]));
    const m = showMeta(show.tvdbId);
    // numbered seasons ascending; Specials (season 0) always last, like TV Time
    const bySeason = (a: { season: number }, b: { season: number }) =>
      (a.season === 0 ? Number.MAX_SAFE_INTEGER : a.season) - (b.season === 0 ? Number.MAX_SAFE_INTEGER : b.season);
    if (!m) {
      return [...db.entries()].map(([season, watched]) => ({ season, watched })).sort(bySeason);
    }
    const nums = Object.keys(m.seasons)
      .map(Number)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    const list = nums.map((n) => ({ season: n, watched: db.get(n) ?? 0 }));
    for (const [sn, watched] of db) {
      if (sn !== 0 && !nums.includes(sn)) list.push({ season: sn, watched });
    }
    list.sort((a, b) => a.season - b.season);
    // shows that have specials get the row even before any special is watched
    if (m.seasons['0'] != null || db.has(0)) list.push({ season: 0, watched: db.get(0) ?? 0 });
    return list;
  }, [show, tick]);

  const { gesture, headerGesture, animatedStyle, onScroll, onScrollBeginDrag, onScrollSettled, setAtTop } = useSwipeDown({ native: true, off: pane != null });
  // on a wide screen this screen sits beside the list instead of covering it
  const paneStyle = useDetailPaneStyle();
  // the horizontal carousel is a native scroll view that grabs vertical drags
  // too and would cancel the drag-to-dismiss pan — let them recognize together;
  // the content scrolls also list the pan (via ref) as a simultaneous partner
  const panRef = useRef<GestureType | undefined>(undefined);
  // the "Continue tracking" carousel, so the jump-to-next-episode button can
  // scroll it back to where the user actually is
  const carouselRef = useRef<FlatList<CarItem>>(null);
  // set by the first drag: from then on the carousel's position is the user's
  const carouselTouched = useRef(false);
  const carouselNative = useMemo(() => Gesture.Native(), []);
  const pan = useMemo(
    () => gesture.withRef(panRef).simultaneousWithExternalGesture(carouselNative),
    [gesture, carouselNative],
  );
  const meta = show ? showMeta(show.tvdbId) : undefined;
  // a user-chosen backdrop (Customize) wins over the metadata one; when there's
  // no backdrop at all (e.g. a TheTVDB-only show with just a poster) fall back
  // to the poster so the banner isn't a blank block
  const backdropUri =
    (show ? getMeta(`backdropOverride:${show.tvdbId}`) : null) ??
    meta?.backdrop ??
    meta?.poster ??
    (show ? getMeta(`posterOverride:${show.tvdbId}`) : null);

  // Specials out of both sides, as everywhere else — see `regularSeen`.
  const specialsSeen = seasons.find((s) => s.season === 0)?.watched ?? 0;
  const seen = regularSeen({ watched: seasons.reduce((n, s) => n + s.watched, 0), episodesSeen: show?.episodesSeen ?? 0, specials: specialsSeen });
  const isFinished = !!dbShow?.finished;
  const progress = isFinished ? 1 : meta?.totalEpisodes ? Math.min(seen / meta.totalEpisodes, 1) : Math.min(seen / 200, 1);

  // bar color = TV Time status: caught up + ended = purple, caught up +
  // running = green, otherwise yellow. a manual "finished" mark forces purple.
  const caughtUp = meta?.totalEpisodes != null && meta.totalEpisodes > 0 && seen >= meta.totalEpisodes;
  /*
   * THE BRAND, NOT THE ACCENT-AS-INK. `colors.yellow` turns black on paper so
   * that every filled CONTROL reads as black-on-white — right for a button and
   * wrong for a bar, which is a surface reporting a status. A black stripe
   * across a show's backdrop reads as damage rather than progress, and it
   * ignores the profile theme the rest of the page is painted in.
   */
  const barColor = isFinished
    ? colors.status.finished
    : caughtUp
      ? (meta?.inProduction ? colors.green : colors.status.finished)
      : colors.brand;

  // "catch-up time": unwatched AIRED episodes × per-episode runtime
  const catchUpMins =
    show && meta?.runtime
      ? (() => {
          const aired = airedTotalOf(show.tvdbId);
          const left = aired ? aired - seen : 0;
          return left > 0 ? left * meta.runtime : null;
        })()
      : null;
  const catchUpText =
    catchUpMins == null
      ? null
      : catchUpMins < 60
        ? t('show.catchUpMinutes', { m: catchUpMins })
        : Math.round(catchUpMins / 60) < 24
          ? t('show.catchUpHours', { h: Math.round(catchUpMins / 60) })
          : t('show.catchUpDaysHours', { d: Math.floor(catchUpMins / 1440), h: Math.round(catchUpMins / 60) % 24 });

  // the bar fills from 0 to its value every time the show opens — the delay
  // lets the page's slide-in transition finish first so the fill is visible.
  //
  // ON THE NATIVE DRIVER, as a scale of a full-width bar rather than a width
  // (14 Oct). Width cannot be animated natively, so the JS thread used to run
  // this frame by frame: ~300ms of JS work in the second after every show page
  // opened (measured on the simulator), exactly when the next tap — an
  // episode, a season — is made, and waits behind it. The bar is a square
  // stripe, so a scale draws exactly what the width did.
  const [barAnim] = useState(() => new RNAnimated.Value(0));
  useEffect(() => {
    barAnim.setValue(0);
    RNAnimated.timing(barAnim, {
      toValue: progress,
      duration: 900,
      delay: 450,
      easing: RNEasing.out(RNEasing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, barAnim]);

  // Continue-tracking carousel: EVERY episode of the show, like the real app —
  // it opens on the next unwatched one and you can swipe back through all the
  // previous episodes to the very first; the "Finished" card closes the line
   
  const carousel = useMemo<CarItem[]>(() => {
    if (!show || !meta) return [];
    const watchedSet = getWatchedSet(show.tvdbId);
    const items: CarItem[] = [];
    for (const [sn, sm] of Object.entries(meta.seasons).sort((a, b) => Number(a[0]) - Number(b[0]))) {
      const sNum = Number(sn);
      if (sNum === 0) continue;
      for (let e = 1; e <= sm.count; e++) {
        items.push({ kind: 'ep', season: sNum, episode: e, watched: watchedSet.has(`${sNum}-${e}`) });
      }
    }
    if (items.length) items.push({ kind: 'finished' });
    return items;
  }, [show, meta, tick]);
  // in-progress → open on the next unwatched episode;
  // completed → open directly on the "Finished" card
  const firstUnwatchedIdx = carousel.findIndex((i) => i.kind === 'ep' && !i.watched);
  const carouselStart = firstUnwatchedIdx === -1 ? Math.max(carousel.length - 1, 0) : firstUnwatchedIdx;
  // The rail follows its start whenever the start moves. It used to follow
  // only a mark made on the rail's own next card, so episodes marked from the
  // season list or an episode page left it parked on a card already watched
  // (Silicon Valley sat on S03E04 with E05 and E06 marked, 17 Dec). A tick on
  // a card ahead never moves the start, so peeking is still not yanked back.
  const lastStart = useRef(carouselStart);
  useEffect(() => {
    if (lastStart.current === carouselStart) return;
    lastStart.current = carouselStart;
    if (carousel.length) carouselRef.current?.scrollToIndex({ index: Math.min(carouselStart, carousel.length - 1), animated: true, viewPosition: 0 });
  }, [carouselStart, carousel.length]);

  // TMDB's per-episode scores (0–5 scale) by season — the fallback series for
  // the chart below, and what it drew from exclusively before the community
  // existed.
  /**
   * THE EPISODE NUMBER TRAVELS WITH THE SCORE, and it did not used to.
   *
   * The chart drew a bare `number[]` and let the array index stand for the
   * episode, which works right up until something else has to line up with it:
   * your own ratings are sparse — you rate four episodes out of eight — so
   * index 2 is your third RATING, not episode 3. Two lines drawn from arrays
   * like that are guaranteed to disagree about where they are, and the drawing
   * would look perfectly plausible while doing it.
   */
  const ratingSeasons = useMemo(() => {
    if (!meta) return [] as { season: number; points: { episode: number; value: number }[] }[];
    const by = new Map<number, { episode: number; value: number }[]>();
    for (const [key, em] of Object.entries(meta.episodes)) {
      if (!em.rating) continue;
      const [s, e] = key.split('-').map(Number);
      if (s === 0) continue;
      if (!by.has(s)) by.set(s, []);
      by.get(s)!.push({ episode: e, value: em.rating / 2 });
    }
    return [...by.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([season, list]) => ({ season, points: list.sort((a, b) => a.episode - b.episode) }));
  }, [meta]);

  /* ── the "Community ratings" chart ──────────────────────────────────────────
   *
   * design/referance/09-show-about-cast-ratings.png: one point per episode
   * across a season, a 0–5 axis, dots on a rule, page dots for the seasons.
   * The drawing was already here and is untouched; what changed is where the
   * numbers come from. It has always said "Community ratings" over TMDB's
   * scores, which are somebody else's community.
   *
   * The server's scale is 1–10 and the app's is five stars, so a score is
   * halved — the exact inverse of the `(starIndex + 1) * 2` the two vote
   * screens send.
   *
   * ONE REQUEST FOR THE SEASON BEING LOOKED AT, AND ONE FOR EACH NEIGHBOUR.
   * `useSeasonAggregates` is a hook and cannot be called per page, so the
   * active season comes from it and the pages either side are fetched ahead
   * of the finger (a fresh cache answers without a request).
   *
   * TMDB WAS THE FALLBACK PER SEASON, AND THAT WAS THE FLICKER. A page whose
   * season had not answered yet drew "TMDB ratings", then turned into
   * "Community ratings" with another line when its request landed. The source
   * is now one per show — community for a member, TMDB otherwise — and a
   * member's unanswered season is a quiet loading page, not TMDB's line. See
   * `chartPages` in rating-chart.ts. The section still disappears entirely
   * when no page has anything to draw.
   */
  const joined = useJoined();
  const chartSeasonNums = useMemo(() => {
    const fromTmdb = ratingSeasons.map((r) => r.season);
    if (fromTmdb.length > 0) return fromTmdb;
    // no TMDB scores at all: the community may still have votes, so offer the
    // show's own seasons rather than nothing. Specials are excluded here for
    // the same reason they are above — season 0 is not a point on this line.
    return seasons.filter((s) => s.season !== 0).map((s) => s.season);
  }, [ratingSeasons, seasons]);

  const activeSeason = chartSeasonNums[Math.min(chartPage, Math.max(chartSeasonNums.length - 1, 0))] ?? 1;
  // the id alone, not the row: `show` is rebuilt on every render, and a memo
  // that depends on it is a memo that never holds
  const chartTvdbId = show?.tvdbId;
  const active = useSeasonAggregatesAnswer(chartTvdbId, activeSeason);
  /**
   * EVERY SEASON THAT HAS ANSWERED, HELD IN STATE — the pages either side of
   * the one being looked at, fetched before the finger gets there, and every
   * page already visited. A paging ScrollView shows the next page while it is
   * being dragged in, so a neighbour that waits for its own request is a page
   * that appears blank and then fills in under the reader's thumb.
   *
   * State, not a render-time cache read plus a counter: React Compiler
   * memoises the read against its arguments and the counter compiles away
   * (CLAUDE.md, "React Compiler is on").
   */
  const [answered, setAnswered] = useState<{ show?: number; seasons: Record<number, SeasonAggregates> }>({ seasons: {} });
  const activeAnswered = active.answered;
  const activeData = active.data;
  // the active season joins the held set DURING RENDER (React's pattern for
  // state that follows other state), so the page just swiped away from never
  // spends a frame unanswered on its way off-screen
  if (
    joined &&
    chartTvdbId != null &&
    activeAnswered &&
    (answered.show !== chartTvdbId || answered.seasons[activeSeason] !== activeData)
  ) {
    setAnswered((a) => ({
      show: chartTvdbId,
      seasons: { ...(a.show === chartTvdbId ? a.seasons : {}), [activeSeason]: activeData },
    }));
  }
  useEffect(() => {
    if (!joined || chartTvdbId == null) return;
    let alive = true;
    const i = chartSeasonNums.indexOf(activeSeason);
    for (const season of [chartSeasonNums[i - 1], chartSeasonNums[i + 1]]) {
      if (season == null) continue;
      // a fresh cache answers without a request; a failure answers with
      // whatever is cached, or nothing — either way the page stops waiting
      void fetchSeasonAggregates(chartTvdbId, season).then((data) => {
        if (!alive) return;
        setAnswered((a) => ({
          show: chartTvdbId,
          seasons: { ...(a.show === chartTvdbId ? a.seasons : {}), [season]: data ?? {} },
        }));
      });
    }
    return () => {
      alive = false;
    };
  }, [joined, chartTvdbId, activeSeason, chartSeasonNums]);

  const ratingSeasonsShown = useMemo(
    () =>
      /*
       * EVERY SEASON IS A PAGE, even one nobody has voted on.
       *
       * This filtered empty seasons out, which on a real show meant the pager
       * had ONE page and no dots: Avatar has community votes on season one
       * only, so seasons two and three vanished and the chart looked stuck.
       * A season with nothing in it is a page that says so — which is an
       * answer — where a missing page is just a control that does not work.
       *
       * The SECTION still disappears when no season anywhere has anything;
       * that guard is at the render site.
       *
       * ONE SOURCE FOR THE WHOLE SHOW — see `chartPages` in rating-chart.ts
       * for why a page no longer picks its own.
       */
      chartPages({
        seasons: chartSeasonNums,
        joined,
        tmdb: new Map(ratingSeasons.map((r) => [r.season, r.points])),
        /*
         * YOUR OWN LINE, ALWAYS, whether or not anybody else has voted. It is
         * the only line most people will ever have: the community is small and
         * `EpisodeMeta.rating` is never populated, so a chart that needed one
         * of those two to exist showed nothing at all for nearly everybody.
         */
        mine: myRatings,
        community: (season) =>
          season === activeSeason
            ? activeAnswered
              ? activeData
              : null
            : answered.show === chartTvdbId
              ? (answered.seasons[season] ?? null)
              : null,
      }),
    [chartSeasonNums, ratingSeasons, joined, chartTvdbId, activeSeason, activeAnswered, activeData, answered, myRatings],
  );

  /**
   * WHAT IS ACTUALLY IN THE LIBRARY, read from the database and re-read on
   * focus.
   *
   * This was `seed.shows`, computed once at mount -- the BUNDLED seed, which
   * public builds ship EMPTY. So for every real user the set was empty: the
   * tick never lit for a show they genuinely tracked, never cleared when they
   * removed one, and reflected nothing but what had been added in that session.
   * Both halves of the bug reported on the first device test come from that one
   * line.
   */
  const [trackedSet, setTrackedSet] = useState<Set<number>>(trackedShowIds);
  useFocusEffect(
    useCallback(() => {
      setTrackedSet(trackedShowIds());
    }, []),
  );

  /**
   * OPENING AND ADDING A RECOMMENDATION.
   *
   * These cards used to resolve their TheTVDB id from a map built out of the
   * library, which cannot contain a show you do not track — so every tap in
   * the one section devoted to shows you do not track did nothing at all, and
   * the `+` was a drawing rather than a control. `showTvdbIdForTmdb` asks the
   * map first and TMDB second, so the id is found either way.
   *
   * Keyed by TMDB id in state rather than re-read from the database: the
   * library is loaded once on mount here, and a card that has just been added
   * has to say so immediately, on the same screen, without a refocus.
   */
  const [busySimilar, setBusySimilar] = useState<number | null>(null);
  /** TMDB id -> the TheTVDB id we resolved for it, so the tick can be answered
   *  from `trackedSet` without asking the network twice for the same card. */
  const [resolvedTvdb, setResolvedTvdb] = useState<Record<number, number>>({});

  const similarTvdbId = (sim: SimilarMeta): number | null =>
    resolvedTvdb[sim.tmdbId] ?? tvdbIdForTmdb(sim.tmdbId) ?? null;

  const isSimilarTracked = (sim: SimilarMeta): boolean => {
    const local = similarTvdbId(sim);
    return local != null && trackedSet.has(local);
  };

  const openSimilar = async (sim: SimilarMeta) => {
    if (busySimilar != null) return;
    setBusySimilar(sim.tmdbId);
    try {
      const tvdb = await showTvdbIdForTmdb(sim.tmdbId);
      // TheTVDB genuinely may not carry it — say so rather than absorb the tap
      // a second time, which is the bug this whole block replaces.
      if (tvdb) router.push(`/show/${tvdb}`);
      else Alert.alert(sim.name ?? '', t('show.notOnTvdb'));
    } finally {
      setBusySimilar(null);
    }
  };

  /**
   * The tick TOGGLES, and taking a show back out is not a silent delete.
   *
   * `deleteShow` drops the watches, the ratings, the emotions and the character
   * votes with it. That is right for undoing an add made ten seconds ago and
   * catastrophic for a show somebody has been watching for six years, and one
   * badge cannot tell those apart on its own -- so it asks the database how
   * much history is at stake and only confirms when there is any.
   */
  const toggleSimilar = async (sim: SimilarMeta) => {
    if (busySimilar != null) return;
    setBusySimilar(sim.tmdbId);
    try {
      const tvdb = await showTvdbIdForTmdb(sim.tmdbId);
      if (!tvdb) {
        Alert.alert(sim.name ?? '', t('show.notOnTvdb'));
        return;
      }
      setResolvedTvdb((prev) => ({ ...prev, [sim.tmdbId]: tvdb }));

      if (trackedSet.has(tvdb)) {
        const watched = showWatchCount(tvdb);
        if (watched > 0) {
          Alert.alert(sim.name ?? '', t('show.removeWithHistory', { count: watched }), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('show.removeAnyway'),
              style: 'destructive',
              onPress: () => {
                deleteShow(tvdb);
                tapSelection();
                setTrackedSet(trackedShowIds());
              },
            },
          ]);
          return;
        }
        deleteShow(tvdb);
        tapSelection();
        setTrackedSet(trackedShowIds());
        return;
      }

      addShow(tvdb, sim.name ?? '', sim.poster);
      tapSelection();
      setTrackedSet(trackedShowIds());
    } finally {
      setBusySimilar(null);
    }
  };

  // TV Time's collapsing banner: scrolling shrinks it to a compact title bar,
  // freeing the screen for the seasons — like the profile cover
  const FULLH = insets.top + 180;
  const BARH = insets.top + 54;
  // The banner shrinks by exactly what the finger scrolls, and the content is
  // held against its bottom edge while it does (`glue`), so banner, tabs and
  // episodes move as ONE piece at the finger's speed. Before, the banner shrank
  // 126pt over 140pt of scroll while the content scrolled too: the list ran at
  // about twice the finger and the header at its own pace (Mahmood, 17 Dec).
  // The offset is read on the UI thread (useScrollOffset), not set from the JS
  // onScroll, so the banner no longer trails the list by a frame.
  const COLLAPSE = FULLH - BARH;
  const scrollY = useSharedValue(0);
  const aboutRef = useAnimatedRef();
  const episodesRef = useAnimatedRef();
  useScrollOffset(aboutRef, scrollY);
  useScrollOffset(episodesRef, scrollY);
  const glue = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.min(Math.max(scrollY.value, 0), COLLAPSE) }],
  }));
  // The film page's fix (4 Dec), which the show page never got: with less
  // than COLLAPSE of scroll room (seasons closed, or an open season whose rows
  // are still mounting) collapsing the banner grows the scroll view, iOS pulls
  // the offset back, the banner reopens, round again — the page jumps back to
  // the top (Silicon Valley, 17 Dec). Window + COLLAPSE always leaves room.
  const minContent = useWindowDimensions().height + COLLAPSE;
  const bannerStyle = useAnimatedStyle(() => ({
    height: interpolate(scrollY.value, [0, COLLAPSE], [FULLH, BARH], Extrapolation.CLAMP),
  }));
  const metaFade = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE * 0.55], [1, 0], Extrapolation.CLAMP),
  }));
  const barTitleFade = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE * 0.5, COLLAPSE], [0, 1], Extrapolation.CLAMP),
  }));
  /** the settled variants keep the same extra bookkeeping onContentScroll does */
  const onContentScrollSettled = (e: Parameters<typeof onScroll>[0]) => {
    onContentScroll(e);
    onScrollSettled(e);
  };

  const onContentScroll = (e: Parameters<typeof onScroll>[0]) => {
    onScroll(e);
  };

  if (!show) {
    // untracked show, metadata still on its way from TMDB (or unreachable)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        {metaState === 'failed' ? (
          <>
            <Text style={{ fontSize: 34 }}>📡</Text>
            <Text style={{ color: colors.dim, fontSize: 14.5, textAlign: 'center', paddingHorizontal: 40 }}>
              {t('show.loadFailed')}
            </Text>
            <Pressable onPress={() => setMetaState('loading')} hitSlop={10} accessibilityRole="button">
              <Text style={{ color: colors.blue, fontSize: 15, fontWeight: '600' }}>{t('show.retry')}</Text>
            </Pressable>
          </>
        ) : (
          <RNAnimated.View>
            <Text style={{ color: colors.dim, fontSize: 14.5 }}>{t('show.loading')}</Text>
          </RNAnimated.View>
        )}
        {/* The same native close as the loaded page, so it does not jump from
            the iPhone Duo's strip to the top-left while the show loads. */}
        {!pane && <ScreenOptions
          options={{ headerShown: true, headerTransparent: true, title: '', headerTintColor: colors.onArt, ...headerItems({ left: [closeItem()] }) }}
        />}
      </View>
    );
  }

  /** The ⋯ actions: one list, shown as Apple's native menu (into the Duo's strip). */
  const showActions = (): SheetAction[] => {
    const following = !!dbShow?.followed;
    const favorited = !!dbShow?.favorited;
    const archived = !!dbShow?.archived;
    const finished = !!dbShow?.finished;
    const refresh = () => setTick((t) => t + 1);
    // An untracked preview has no row to flag. Following one is how TV
    // Time adds a show, so Follow does exactly what ADD SHOW does;
    // favourite and stop-watching have nothing to act on until then.
    const tracked = !!dbShow;
    const actions: SheetAction[] = [
      ...(tracked ? [{
        icon: (favorited ? 'heart-dislike-outline' : 'heart-outline') as SheetAction['icon'],
        text: favorited ? t('media.actions.removeFavorite') : t('media.actions.addFavorite'),
        onPress: () => {
          setShowFavorited(show.tvdbId, !favorited);
          refresh();
        },
      }] : []),
      {
        icon: following ? 'eye-off-outline' : 'eye-outline',
        text: following ? t('show.actions.stopFollowing') : t('show.actions.follow'),
        onPress: () => {
          if (tracked) setFollowing(show.tvdbId, !following);
          else addShow(tvdbId, fetched?.name ?? show.name, fetched?.poster ?? null);
          refresh();
        },
      },
      ...(tracked ? [{
        icon: (archived ? 'play-circle-outline' : 'pause-circle-outline') as SheetAction['icon'],
        text: archived ? t('show.actions.resumeWatching') : t('show.actions.stopWatching'),
        onPress: () => {
          setShowArchived(show.tvdbId, !archived);
          refresh();
        },
      }] : []),
      {
        icon: finished ? 'refresh-outline' : 'checkmark-done-outline',
        text: finished ? t('show.actions.markNotFinished') : t('show.actions.markFinished'),
        onPress: () => {
          if (!finished) {
            // mark every aired, non-special episode watched (same rule
            // as the "mark all" checkmark) so "finished" actually
            // completes the show — specials stay optional, like TV Time
            const m = showMeta(show.tvdbId);
            if (m) {
              const today = new Date().toISOString().slice(0, 10);
              const seen = getWatchedSet(show.tvdbId);
              const todo: { season: number; episode: number }[] = [];
              for (const [sn, sv] of Object.entries(m.seasons)) {
                const s = Number(sn);
                if (s < 1) continue;
                for (let e = 1; e <= (sv?.count ?? 0); e++) {
                  const air = m.episodes[`${s}-${e}`]?.air;
                  if ((!air || air <= today) && !seen.has(`${s}-${e}`)) todo.push({ season: s, episode: e });
                }
              }
              markWatchedMany(show.tvdbId, todo);
            }
          }
          // flag it too, so returning shows / off-TMDB shows (nothing
          // to mark) still read as complete
          setShowFinished(show.tvdbId, !finished);
          refresh();
        },
      },
      {
        icon: 'create-outline',
        text: t('show.actions.customizePosterBackdrop'),
        onPress: () =>
          router.push(
            `/poster-picker?tvdbId=${show.tvdbId}&tmdbId=${meta?.tmdbId ?? ''}&name=${encodeURIComponent(show.name)}`,
          ),
      },
      {
        icon: 'list-outline',
        text: t('media.actions.addToList'),
        onPress: () => router.push(`/add-to-list?type=show&id=${show.tvdbId}`),
      },
      // WATCH TOGETHER (back, 16 Nov) and ADD TO SHARED LIST (2.4.3). Both
      // open the shared-lists picker; Watch together also turns my "Show
      // which episode I'm on" on in the list picked — that is the consent.
      // Adding never changes it. Adding is never Plus; only creating past
      // the free one can be. Joined members only.
      ...(joined
        ? [
            {
              icon: 'tv-outline' as const,
              text: t('shared.watchMenu'),
              onPress: () => router.push(`/add-to-list?type=show&id=${show.tvdbId}&together=1`),
            },
            {
              icon: 'people-outline' as const,
              text: t('shared.addToSharedMenu'),
              onPress: () => router.push(`/add-to-list?type=show&id=${show.tvdbId}&shared=1`),
            },
          ]
        : []),
      // SMART REMINDERS for this one show (2.0.0, PLUS) — only for a
      // followed show, the only kind that gets reminders at all.
      ...(following && plusUiVisible()
        ? [
            {
              icon: 'notifications-outline' as const,
              text: isPlus() ? t('smartReminders.forShow') : t('smartReminders.forShowPlus'),
              onPress: () => {
                if (requirePlus('smart_reminders_show'))
                  router.push(`/smart-reminders?show=${show.tvdbId}&name=${encodeURIComponent(show.name)}`);
              },
            },
          ]
        : []),
      {
        icon: 'share-outline',
        text: t('media.actions.share'),
        onPress: () => router.push(`/share-card?type=show&id=${show.tvdbId}`),
      },
      // the banner only appears while unmatched; re-matching an
      // already-matched show belongs here, not in a standing bar
      {
        icon: 'refresh-outline',
        text: refreshing ? t('show.actions.refreshing') : t('show.actions.refresh'),
        disabled: refreshing,
        onPress: refreshShow,
      },
      {
        icon: 'link-outline',
        text: t('media.actions.changeMatch'),
        onPress: () =>
          router.push(`/fix-match?type=show&id=${tvdbId}&name=${encodeURIComponent(show.name)}`),
      },
      {
        icon: 'trash-outline',
        text: t('media.actions.removeFromLibrary'),
        destructive: true,
        onPress: () =>
          Alert.alert(
            t('media.removeConfirmTitle', { title: show.name }),
            t('show.removeConfirmBody'),
            [
              {
                text: t('common.remove'),
                style: 'destructive',
                onPress: () => {
                  deleteShow(show.tvdbId);
                  detail.leave();
                },
              },
              { text: t('common.cancel'), style: 'cancel' },
            ],
          ),
      },
    ];
    return actions;
  };

  return (
    <GestureDetector gesture={pan}>
    <Animated.View style={[{ flex: 1, backgroundColor: colors.bg }, animatedStyle, paneStyle, split && splitRow]}>
      <SplitPage split={split}>
      {/* Native, transparent over the backdrop: close and ⋯ go into the iPhone Duo's strip. */}
      <PaneBar actions={showActions()} />
      {!pane && (
        <ScreenOptions
          options={{
            headerShown: true,
            headerTransparent: true,
            title: '',
            headerTintColor: colors.onArt,
            ...headerItems({ left: [closeItem()], right: [moreMenuItem(showActions())] }),
          }}
        />
      )}
      {/* The backdrop runs under the status bar, so its glyphs follow the
          artwork rather than the page — dark-on-dark otherwise. */}
      <StatusBarOnCover />
      {/* full-bleed backdrop behind the status bar, like the real app —
          it never scrolls, so dragging it down always dismisses; scrolling the
          content collapses it to a compact title bar */}
      <GestureDetector gesture={headerGesture}>
      <Animated.View style={[styles.backdrop, bannerStyle]}>
        {backdropUri && (
          <>
            <Image source={{ uri: backdropUri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
          </>
        )}
            {/* The season's bats or snow, once, as the page opens. */}
            {season && (
              <>
                <SeasonEffect emoji={season.effect} width={winW} height={insets.top + 260} playing repeatMs={0} count={6} />
              </>
            )}
        {/* Where the drawn close/⋯ row was (the 26pt chevron under the status bar):
            the native header now sits over it, the title stays where it was. */}
        <View style={{ height: insets.top + 4 + 26 }} />
        <Animated.View style={[styles.backdropMeta, metaFade]}>
          <View style={{ flex: 1 }}>
            {/* LONG TITLES SHRINK RATHER THAN TRUNCATE. Two lines at a fixed
                25pt cut "I Was Reincarnated as the 7th Prince…" down to four
                words while a short title rendered in full, which read as the
                app being careless with some shows and not others (reported
                with screenshots). Scaling down to 65% buys roughly half a line
                of characters again and costs nothing in layout — the header is
                still at most two lines, so nothing below it moves. */}
            <Text selectable style={styles.title} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65} accessibilityRole="header">
              {show.name}
            </Text>
            <Text style={styles.meta}>
              {meta
                ? // the season count is absent until TheTVDB structure lands —
                  // the bundled metadata carries enrichment only since 1.2.0 —
                  // so omit that clause rather than printing "undefined seasons"
                  [
                    typeof meta.totalSeasons === 'number' && meta.totalSeasons > 0
                      ? t('show.seasonsCount', { count: meta.totalSeasons })
                      : null,
                    meta.status ? statusText(meta.status) : '—',
                    meta.network ?? '—',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : `${t('show.episodesWatchedCount', { count: show.episodesSeen })} · ${show.followed ? t('show.following') : t('show.notFollowing')}`}
            </Text>
            {/* WHEN IT WENT ON THE LIST, which the database has always known
                and the app has never said. `addedAt` is written by the importer
                and by every in-app add, and was read only by the "last added"
                sort — so the one question it can answer, "how long has this
                been sitting here", was the one nobody could ask.

                Shown whether or not anything has been watched: the
                interesting fact is the GAP between adding and starting, and
                that sentence only exists once both dates do. */}
            {!!dbShow?.addedAt && (
              <Text style={styles.metaSourceNote}>
                {t('media.addedOn', { date: shortDate(dbShow.addedAt) })}
              </Text>
            )}
            {/* the episode list is only ever TMDB-shaped when TheTVDB couldn't
                be reached — say so, because the numbering may not line up with
                what was imported */}
            {meta?.structureSource === 'tmdb' && (
              <Text style={styles.metaSourceNote}>{t('show.tmdbStructureNote')}</Text>
            )}
          </View>
          {/* always rendered so favoriting never reflows/squeezes the title */}
          <View style={[styles.favBadge, !dbShow?.favorited && { opacity: 0 }]}>
            <Ionicons name="heart" size={20} color="#fff" />
          </View>
          {/*
            THE NUMBER IS THEIRS, AND IT USED TO BE INVENTED.

            This read `99%` -- a literal, on every show, for every reader, since
            the screen was built from the design. It is TheTVDB's score (the T),
            so it is now TheTVDB's score: `rating` is out of ten and this is the
            same figure as a percentage.

            AND IT IS ABSENT WHEN THERE IS NO SCORE, rather than falling back to
            a dash or a zero. A badge that says nothing is worse than no badge,
            and a fabricated one is worse than both.
          */}
          {meta?.rating != null && meta.rating > 0 && (
            // One stop, "TheTVDB score, 77%": the badge's T alone was read as
            // a letter, and the figure after it as a number from nowhere.
            <View style={styles.match} accessible accessibilityLabel={t('a11y.tvdbScore', { percent: Math.round(meta.rating * 10) })}>
              <View style={styles.tBadgeSm}>
                <Text style={{ fontWeight: '800', color: colors.onYellow, fontSize: 12 }}>T</Text>
              </View>
              {/* On the backdrop, beside the badge — so it takes `onArt`, which is
                  white in both themes because only one colour is ever safe over
                  an unknown image. */}
              <Text style={{ color: colors.onArt, fontWeight: '800', fontSize: 15 }}>
                {Math.round(meta.rating * 10)}%
              </Text>
            </View>
          )}
        </Animated.View>
      </Animated.View>
      </GestureDetector>
      {/* status-colored watched-progress line, animated on open */}
      <View style={[styles.progressTrack, { backgroundColor: barColor + '40' }]}>
        <RNAnimated.View
          style={[
            styles.progressFill,
            {
              backgroundColor: barColor,
              // grows from the reading START, which is the right edge in RTL
              transformOrigin: I18nManager.isRTL ? 'right' : 'left',
              transform: [{ scaleX: barAnim }],
            },
          ]}
        />
      </View>
      <TogetherStrip tvdbId={tvdbId} />
      {/* only while the show is genuinely unmatched — see the movie screen */}
      {dbShow && metaState === 'failed' && meta?.tmdbId !== 0 && (
        <Pressable
          style={styles.fixMatch}
          accessibilityRole="button"
          onPress={() => router.push(`/fix-match?type=show&id=${tvdbId}&name=${encodeURIComponent(show.name)}`)}>
          <Ionicons name="link-outline" size={20} color={colors.onYellow} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.fixMatchTitle}>{t('show.fixMatchTitle')}</Text>
            <Text style={styles.fixMatchSub}>{t('show.fixMatchSub')}</Text>
          </View>
          <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.onYellow} />
        </Pressable>
      )}

      {/* a fresh tab's scroll view starts at the top but fires no scroll
          event, so re-arm the drag-to-dismiss on every switch */}
      <TopTabs
        tabs={TABS}
        labels={{ About: t('show.tabs.about'), Episodes: t('show.tabs.episodes') }}
        active={tab}
        onChange={(t) => {
          setTab(t);
          setAtTop(true);
          scrollY.value = 0;
        }}
      />

      {tab === 'About' ? (
        <PageScroll ref={aboutRef} disableScrollViewPanResponder keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 + COLLAPSE + (dbShow ? 0 : 80), paddingTop: 12, minHeight: minContent }}
          simultaneousHandlers={panRef}
          onScroll={onContentScroll}
          onScrollBeginDrag={() => { pageDrag.onScrollBeginDrag(); onScrollBeginDrag(); }}
          onScrollEndDrag={(e) => { pageDrag.onScrollEndDrag(); onContentScrollSettled(e); }}
          onMomentumScrollEnd={(e) => { pageDrag.onMomentumScrollEnd(); onContentScrollSettled(e); }}
          scrollEventThrottle={16}
          bounces>
          <Animated.View style={glue}>
          {/* IN YOUR SHARED LISTS (2.4.3): first on the About tab, before where to watch. */}
          <SharedListsBand title={{ kind: 'show', tvdbId: show.tvdbId }} divider={<View style={styles.divider} />} />
          <View style={styles.rowBetween}>
            <Text style={styles.h2} accessibilityRole="header">{t('media.whereToWatch')}</Text>
          </View>
          <View style={styles.providers}>
            {(meta?.providers ?? []).map((p, i) => (
              <View
                key={p.name ?? i}
                style={[styles.provider, i === 0 ? { backgroundColor: '#F47521' } : styles.providerDark]}
                accessible
                accessibilityLabel={p.kind ? `${p.name ?? ''}, ${t(`watchKind.${p.kind}`)}` : (p.name ?? '')}>
                <Ionicons name="play-circle-outline" size={20} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13, letterSpacing: ls(0.5) }}>
                  {(p.name ?? '').toUpperCase()}
                </Text>
                {/* Which KIND of way to watch — subscription, rental… — only
                    when TMDB said so. A provider cached before the kind was
                    kept shows its name alone rather than a guessed label. */}
                {p.kind ? <Text style={styles.providerKind}>{t(`watchKind.${p.kind}`)}</Text> : null}
              </View>
            ))}
            {!meta?.providers?.length && <Text style={styles.caption2}>{t('show.providersUnavailable')}</Text>}
          </View>
          <InMyLibrary
            show={show.tvdbId}
            seasons={meta?.seasons}
            style={{ color: colors.text, fontSize: 15, marginTop: 10 }}
            kindStyle={styles.caption2}
          />

          {/* interests poll, like the real app (kept on-device) */}
          <View style={styles.divider} />
          <Text style={styles.pollLabel} accessibilityRole="header">{t('show.interestsPollLabel')}</Text>
          <View style={styles.interestRow}>
          {INTERESTS.map((labelKey, i) => (
            <Pressable
              key={labelKey}
              style={[styles.interestBtn, interest === i && { backgroundColor: colors.brand }]}
              accessibilityRole="radio"
              accessibilityState={{ selected: interest === i }}
              onPress={() => pickInterest(i)}>
              <Text style={[styles.interestText, interest === i && { color: colors.onBrand }]}>
                {t(labelKey)}
              </Text>
            </Pressable>
          ))}
          </View>

          {/* Private, on this phone only — see components/note-row.tsx. */}
          <View style={[styles.divider, { marginTop: 18, marginBottom: 0 }]} />
          <NoteRow showId={tvdbId} />

          {meta?.similar?.[0] && (
            <>
              <View style={[styles.divider, { marginTop: 18 }]} />
              <Pressable style={styles.similarRow} onPress={() => openSimilar(meta.similar![0]!)} accessibilityRole="button">
                <View style={styles.similarThumb}>
                  {meta.similar[0].poster && (
                    <Image source={{ uri: meta.similar[0].poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.h2}>{t('show.similarTo')}</Text>
                  <Text style={[styles.caption2, { marginTop: 2, fontSize: 15 }]}>{meta.similar[0].name}</Text>
                </View>
              </Pressable>
            </>
          )}

          <View style={styles.divider} />
          <Text style={[styles.h2, { paddingHorizontal: space.lg }]} accessibilityRole="header">{t('show.showInfoTitle')}</Text>
          <Text style={styles.caption}>
            {meta
              ? `${meta.year ?? '—'}${meta.endYear && meta.endYear !== meta.year ? ` - ${meta.endYear}` : ''} · ${meta.genres.map(genreText).join(', ') || '—'}`
              : t('show.metadataUnavailable')}
          </Text>
          {/* ONE SENTENCE, "TheTVDB rating, 3.9 out of 5". Read piece by
              piece it was "T", then "black star" five times, then "3.9/5". */}
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, marginTop: 8 }}
            accessible
            accessibilityLabel={meta?.rating ? t('a11y.tvdbRating', { score: fmtDecimal(meta.rating / 2), max: 5 }) : t('a11y.tvdbUnrated')}>
            <View style={styles.tBadge}>
              <Text style={{ fontWeight: '800', color: colors.onYellow, fontSize: 13 }}>T</Text>
            </View>
            {/* FIVE FILLED STARS, ALWAYS, beside a number that said 4.0/5 --
                the row contradicted itself. The stars are drawn from the same
                `rating` the figure is, and the unfilled ones stay to carry the
                denominator, which is why the score does not need to repeat it. */}
            <Text style={{ letterSpacing: ls(2) }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Text
                  key={i}
                  style={{
                    color:
                      meta?.rating != null && i <= Math.round(meta.rating / 2) ? colors.yellow : colors.faint,
                  }}>
                  ★
                </Text>
              ))}
            </Text>
            <Text style={styles.caption2}>{`${meta?.rating ? fmtDecimal(meta.rating / 2) : '—'}/${(5).toLocaleString(intlTag(currentLocale()))}`}</Text>
          </View>
          {/* the only prose paragraph on this screen — capped so a 1366pt iPad
              doesn't render the overview as one enormous line; everything
              else on this tab is a row/band and runs full width */}
          <ContentColumn>
            <Text style={[styles.body, { paddingHorizontal: space.lg, marginTop: 10 }]}>
              {meta?.overview ?? t('show.progressSeen', { count: show.episodesSeen })}
            </Text>
          </ContentColumn>

          <View style={[styles.divider, { marginTop: 16, marginHorizontal: space.lg }]} />
          {/* The meaning of these two is in their icons, which are not read:
              "Thu" and "56m" alone say nothing. Each fact says what it is. */}
          <View style={styles.factsRow}>
            <View
              style={styles.fact}
              accessible
              accessibilityLabel={
                meta?.lastAir
                  ? t('a11y.airDay', { day: new Date(`${meta.lastAir}T12:00:00`).toLocaleDateString(intlTag(currentLocale()), { weekday: 'long' }) })
                  : undefined
              }>
              <Ionicons name="time-outline" size={22} color={colors.text} />
              <Text style={styles.factText}>
                {meta?.lastAir
                  ? new Date(`${meta.lastAir}T12:00:00`).toLocaleDateString(intlTag(currentLocale()), { weekday: 'short' })
                  : '—'}
              </Text>
            </View>
            <View
              style={styles.fact}
              accessible
              accessibilityLabel={meta?.runtime ? t('a11y.runtime', { count: meta.runtime }) : undefined}>
              <Ionicons name="stopwatch-outline" size={22} color={colors.text} />
              <Text style={styles.factText}>{meta?.runtime ? t('duration.minutesOnly', { m: meta.runtime }) : '—'}</Text>
            </View>
          </View>
          {meta?.votes != null && meta.votes > 0 && (
            <View style={[styles.fact, { paddingHorizontal: space.lg, marginTop: 10 }]}>
              <Ionicons name="people-outline" size={22} color={colors.text} />
              <Text style={styles.factText}>{t('show.addedCount', { count: countLabel(meta.votes) })}</Text>
            </View>
          )}

          {!!meta?.cast?.length && (
            <>
              <View style={[styles.divider, { marginTop: 18 }]} />
              <Text style={[styles.h2, { paddingHorizontal: space.lg, marginBottom: 12 }]} accessibilityRole="header">{t('media.castTitle')}</Text>
              <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: 10 }}>
                {meta.cast.map((c, i) => (
                  // Pressable ONLY when there is an id to follow. Cast cached
                  // before `personId` existed has none, and a card that
                  // responds to a tap by doing nothing is the exact bug this
                  // replaces -- so those stay visibly flat until the one
                  // forced refetch fills them in.
                  <Pressable
                    key={`${c.name}-${i}`}
                    style={styles.castCard}
                    disabled={!c.personId}
                    accessibilityRole="button"
                    onPress={() => {
                      const pid = c.personId;
                      if (pid) router.push(`/person/${pid}?name=${encodeURIComponent(c.name ?? '')}`);
                    }}>
                    <View style={styles.castPhoto}>
                      {/*
                        * THE CHARACTER, WHEN THERE IS ONE.
                        *
                        * This drew the PERFORMER's headshot, which for animation
                        * is a row of photographs of adults nobody recognises
                        * standing in for Aang and Katara — reported as a problem
                        * across every anime and cartoon in the library, and it
                        * is. `characterFace` already existed for exactly this
                        * and was only being used by the favourite poll: the
                        * character as they appear in the work, falling back to
                        * the performer when TheTVDB has no picture of them.
                        */}
                      {characterFace(c) ? (
                        <Image
                          source={{ uri: characterFace(c)! }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="disk"
                        />
                      ) : (
                        <Ionicons name="person" size={34} color="#5A5A60" />
                      )}
                    </View>
                    <Text style={styles.castName} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.castChar} numberOfLines={1}>
                      {(c.character ?? '').replace(/\s*\(voice\)$/i, '').toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          {!!meta?.similar?.length && (
            <>
              <View style={[styles.divider, { marginTop: 18 }]} />
              <Text style={[styles.h2, { paddingHorizontal: space.lg, marginBottom: 12 }]} accessibilityRole="header">{t('show.peopleAlsoWatched')}</Text>
              <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: 10 }}>
                {meta.similar.map((sim) => {
                  const tracked = isSimilarTracked(sim);
                  const busy = busySimilar === sim.tmdbId;
                  return (
                    <Pressable
                      key={sim.tmdbId}
                      style={styles.alsoCard}
                      onPress={() => openSimilar(sim)}
                      accessibilityRole="button"
                      accessibilityLabel={posterSpeech(sim.name ?? '')}
                      // The badge is inside this element, so adding is offered as its action — see `a11y.ts`.
                      {...a11yAction('library', t(tracked ? 'a11y.removeFromLibrary' : 'a11y.addToLibrary'), () => toggleSimilar(sim))}>
                      {sim.poster && (
                        <Image source={{ uri: sim.poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                      )}
                      {/* ITS OWN PRESSABLE, and a big enough one. This was a
                          View drawn over the poster: it looked like a control,
                          was reported as a broken control, and had never been
                          wired to anything. Adding is now what it does, and
                          the card underneath still opens the show. */}
                      <Pressable
                        hitSlop={8}
                        disabled={busy}
                        accessibilityRole="checkbox"
                        accessibilityLabel={t('a11y.inLibrary')}
                        accessibilityState={{ checked: tracked, disabled: busy }}
                        onPress={() => toggleSimilar(sim)}
                        style={[
                          styles.alsoBadge,
                          /* On a poster, behind a black scrim: ink here is an
                             invisible ring around an invisible glyph. */
                          !tracked && { backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1.5, borderColor: colors.onArt },
                        ]}>
                        <Ionicons
                          name={tracked ? 'checkmark' : busy ? 'ellipsis-horizontal' : 'add'}
                          size={15}
                          color={tracked ? colors.onYellow : colors.onArt}
                        />
                      </Pressable>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          )}

          {ratingSeasonsShown.some((r) => r.points.length > 0 || r.mine.length > 0 || r.state === 'thin') && (
            <>
              <View style={[styles.divider, { marginTop: 18 }]} />
              {/* BREATHING ROOM ABOVE THE HEADING. On a phone this sat directly
                  under the rail above it and read as part of it. */}
              <View style={{ height: 10 }} />
              {/* THE HEADING NAMES ITS SOURCE. Same chart, two possible sets
                  of numbers, and only one of them is this app's community —
                  saying "Community ratings" over TMDB's scores is a claim
                  about people who have not voted. */}
              {(() => {
                const shown = ratingSeasonsShown[Math.min(chartPage, ratingSeasonsShown.length - 1)];
                if (!shown) return null;
                return (
                  <>
                    <View style={styles.rowBetween}>
                      <Text style={styles.h2} accessibilityRole="header">
                        {t(shown.community ? 'show.communityRatings' : 'show.tmdbRatings')}
                      </Text>
                      <Text style={styles.caption2}>{t('show.season', { n: shown.season })}</Text>
                    </View>
                    {/* THE LINE IS KEPT EVEN WHEN IT IS BLANK, so a season's
                        vote count arriving — or a swipe to a season nobody
                        voted on — does not move the chart under the finger */}
                    {shown.community && (
                      <Text style={[styles.caption2, { paddingHorizontal: space.lg, marginTop: 2 }]}>
                        {shown.votes > 0
                          ? t('show.communityVotes', { avg: fmtDecimal(shown.avg), count: shown.votes, max: 5 })
                          : ' '}
                      </Text>
                    )}
                  </>
                );
              })()}
              <ScrollView keyboardShouldPersistTaps="handled"
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                /*
                 * THE HEADING FOLLOWS THE FINGER, not the end of the scroll.
                 *
                 * This only updated on `onMomentumScrollEnd`, so swiping from
                 * season one to season two drew season two's line under season
                 * one's heading and vote count until the scroll settled — and
                 * then snapped. It read as the chart loading the wrong season
                 * and correcting itself, which is worse than a slow chart.
                 *
                 * Throttled to four frames: this only picks a page NUMBER, and
                 * a page number cannot change more often than a page.
                 */
                scrollEventThrottle={64}
                onScroll={(e) => {
                  const page = Math.round(e.nativeEvent.contentOffset.x / (CHART_W - 2 * space.lg));
                  setChartPage((p) => {
                    if (p === page) return p;
                    setPicked(null);
                    return page;
                  });
                }}
                onMomentumScrollEnd={(e) => setChartPage(Math.round(e.nativeEvent.contentOffset.x / (CHART_W - 2 * space.lg)))}
                style={{ marginHorizontal: space.lg }}>
                {ratingSeasonsShown.map((rs) => {
                  /*
                   * TOO FEW VOTES FOR A LINE, AND NOTHING OF YOURS: the page
                   * says how many votes there are instead of drawing a plot.
                   * Four single votes drawn as a curve read as a community
                   * verdict that does not exist — see `MIN_EPISODE_VOTES` in
                   * rating-chart.ts. Same height as a plot, so the pager does
                   * not change size under the finger.
                   */
                  if (rs.state === 'thin' && rs.mine.length === 0) {
                    return (
                      <View
                        key={rs.season}
                        style={{ width: CHART_W - 2 * space.lg, height: 150, justifyContent: 'center' }}>
                        <Text style={styles.chartHint}>{t('show.chartThin', { count: rs.seasonVotes })}</Text>
                      </View>
                    );
                  }
                  const plotW = CHART_W - 2 * space.lg - 34;
                  /*
                   * THE AXIS IS THE SEASON, NOT THE RATINGS ON IT.
                   *
                   * It used to be built from the episodes that HAD a rating, so
                   * three votes on a season of a thousand episodes stretched
                   * across the entire width and read as "the whole season is
                   * five" — Detective Conan, three votes, a flat line end to
                   * end. An unrated episode still takes up its place on the
                   * axis; it simply has no mark on it.
                   *
                   * Falls back to the rated episodes only when metadata has no
                   * season length, which is the one case where there is nothing
                   * better to measure against.
                   */
                  const total = seasonTotal(show.tvdbId, rs.season) ?? 0;
                  const axis =
                    total > 0
                      ? Array.from({ length: total }, (_, i) => i + 1)
                      : [...new Set([...rs.points, ...rs.mine].map((p) => p.episode))].sort(
                          (a, b) => a - b,
                        );
                  const xOf = (episode: number) => {
                    const i = axis.indexOf(episode);
                    return 26 + (axis.length > 1 ? (i / (axis.length - 1)) * plotW : plotW / 2);
                  };
                  const yOf = yFor;
                  const place = (list: { episode: number; value: number }[]) =>
                    list.map((p) => ({ ...p, x: xOf(p.episode), y: yOf(p.value) }));
                  /*
                   * THEIR LINE BREAKS AT A GAP TOO, for the same reason yours
                   * does. An episode nobody scored is not a low score — it is
                   * an absence — and a line run straight across it invents a
                   * number for an episode the community never rated.
                   */
                  const theirRuns = ratingSeries(
                    axis.map((episode) => ({ season: rs.season, episode })),
                    (_, episode) => rs.points.find((m) => m.episode === episode)?.value ?? null,
                  ).runs.map((run) => place(run.map((p) => ({ episode: p.episode, value: p.value! }))));
                  const theirs = place(rs.points);
                  /*
                   * YOUR LINE BREAKS AT AN EPISODE YOU NEVER RATED rather than
                   * running through it — an unrated episode is silence, not a
                   * score, and a line drawn across it invents a rating you did
                   * not give. `ratingSeries` owns that rule and is tested.
                   */
                  const mineRuns = ratingSeries(
                    axis.map((episode) => ({ season: rs.season, episode })),
                    (_, episode) => rs.mine.find((m) => m.episode === episode)?.value ?? null,
                  ).runs.map((run) => place(run.map((p) => ({ episode: p.episode, value: p.value! }))));

                  const seg = (
                    a: { x: number; y: number },
                    b: { x: number; y: number },
                    key: string,
                    color: string,
                    thickness: number,
                  ) => {
                    const len = Math.hypot(b.x - a.x, b.y - a.y);
                    const ang = Math.atan2(b.y - a.y, b.x - a.x);
                    return (
                      <View
                        key={key}
                        style={{
                          position: 'absolute',
                          left: (a.x + b.x) / 2 - len / 2,
                          top: (a.y + b.y) / 2 - thickness / 2,
                          width: len,
                          height: thickness,
                          backgroundColor: color,
                          transform: [{ rotate: `${ang}rad` }],
                        }}
                      />
                    );
                  };

                  return (
                    <View key={rs.season} style={{ width: CHART_W - 2 * space.lg, height: 150 }}>
                      {[5, 4, 3, 2, 1, 0].map((v) => (
                        <View key={v} style={[styles.chartLine, { top: yFor(v) }]}>
                          <Text style={styles.chartAxis}>{v}</Text>
                          <View style={styles.chartRule} />
                        </View>
                      ))}
                      {/* everybody else, drawn first and quietly, so it reads as
                          the backdrop your own line sits against */}
                      {theirRuns.map((run, ri) =>
                        run.slice(1).map((p, i) => seg(run[i], p, `t${ri}-${i}`, colors.dim, 1.5)),
                      )}
                      {theirs.map((p, i) => (
                        <View key={`td${i}`} style={[styles.chartDot, { left: p.x - 3, top: p.y - 3 }]} />
                      ))}
                      {/*
                        * A TOUCH TARGET PER EPISODE, the full height of the
                        * plot and as wide as the spacing allows.
                        *
                        * The dots are six points across. Nobody can hit a dot,
                        * and a chart you cannot interrogate is the exact
                        * complaint this whole section exists to answer — so the
                        * target is the COLUMN, not the mark in it. Invisible,
                        * drawn under the marks, and at least 18 points wide so
                        * a long season is still reachable.
                        */}
                      <ScrubLayer axis={axis} season={rs.season} plotW={plotW} onPick={setPicked} />
                      {/* the picked column, marked so the readout below has an
                          anchor the eye can find */}
                      {picked?.season === rs.season && axis.includes(picked.episode) && (
                        <View
                          style={{
                            position: 'absolute',
                            left: xOf(picked.episode) - 1,
                            top: 0,
                            width: 2,
                            height: 132,
                            backgroundColor: 'rgba(255,255,255,0.22)',
                          }}
                        />
                      )}
                      {/* yours, in the colour that acts */}
                      {mineRuns.map((run, ri) =>
                        run.slice(1).map((p, i) => seg(run[i], p, `m${ri}-${i}`, colors.yellow, 2.5)),
                      )}
                      {mineRuns.map((run, ri) =>
                        run.map((p, i) => (
                          <View
                            key={`md${ri}-${i}`}
                            style={[
                              styles.chartDot,
                              { left: p.x - 4, top: p.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.yellow },
                            ]}
                          />
                        )),
                      )}
                      {/*
                        * THE SEASON'S HIGH AND LOW, MARKED ON THE LINE — the
                        * green + and red − from the original TV Time chart in
                        * design/referance/09-show-about-cast-ratings.png.
                        *
                        * On YOUR line when you rated the season, otherwise on
                        * everybody else's: the mark belongs to whichever line
                        * is actually drawn, and marking a line that is not
                        * there would point at nothing.
                        */}
                      {(() => {
                        /*
                         * MARK A LINE THAT ACTUALLY HAS A HIGH AND A LOW.
                         *
                         * Preferring your line whenever it had two points put
                         * the green + and the red − on a SEASON YOU RATED FIVE
                         * TWICE: both extremes were five, so both marks sat on
                         * the top rail at opposite ends of the axis, nowhere
                         * near the community line everybody was actually
                         * looking at. A tie has no high point. Your line is
                         * still preferred — but only when it varies, and
                         * otherwise the marks go on the line that does.
                         */
                        const varies = (list: { value: number }[]) =>
                          list.length > 1 && new Set(list.map((p) => p.value)).size > 1;
                        const src = varies(rs.mine) ? rs.mine : varies(rs.points) ? rs.points : null;
                        if (!src) return null;
                        const sorted = src.slice().sort((a, b) => b.value - a.value || a.episode - b.episode);
                        const hi = sorted[0]!;
                        const lo = sorted[sorted.length - 1]!;
                        if (hi.episode === lo.episode) return null;
                        return ([
                          ['hi', hi, colors.green, '+'],
                          ['lo', lo, colors.danger, '−'],
                        ] as const).map(([k, p, colour, glyph]) => (
                          <View
                            key={k}
                            style={[
                              styles.chartEdge,
                              { left: xOf(p.episode) - 6, top: yOf(p.value) - 6, backgroundColor: colour },
                            ]}>
                            <Text style={styles.chartEdgeGlyph}>{glyph}</Text>
                          </View>
                        ));
                      })()}
                    </View>
                  );
                })}
              </ScrollView>
              {/*
                * WHAT THE READER JUST TAPPED, in words.
                *
                * The whole point of the touch columns above: a dot that cannot
                * name itself is a shape, not information. Tapping this opens
                * the episode, so the chart becomes a way INTO the show rather
                * than a picture of it. When nothing is picked the row is a
                * one-line hint instead, because an affordance nobody knows
                * about is not an affordance.
                */}
              {/*
                * A KEY, BECAUSE TWO LINES WITHOUT ONE IS A PUZZLE. Somebody
                * looking at their own flat line at five and the community's
                * line below it has no way to know which is which — and the
                * accent colour is themeable, so "the yellow one" is not even
                * true for everybody.
                */}
              {(() => {
                const shown = ratingSeasonsShown[Math.min(chartPage, ratingSeasonsShown.length - 1)];
                if (!shown || (shown.mine.length === 0 && shown.points.length === 0)) return null;
                return (
                  <View style={styles.chartKey}>
                    {shown.mine.length > 0 && (
                      <View style={styles.chartKeyItem}>
                        <View style={[styles.chartKeyDash, { backgroundColor: colors.yellow }]} />
                        <Text style={styles.chartKeyText}>{t('show.chartKeyYou')}</Text>
                      </View>
                    )}
                    {shown.points.length > 0 && (
                      <View style={styles.chartKeyItem}>
                        <View style={[styles.chartKeyDash, { backgroundColor: colors.dim }]} />
                        <Text style={styles.chartKeyText}>
                          {t(shown.community ? 'show.chartKeyCommunity' : 'show.chartKeyTmdb')}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })()}
              {(() => {
                const shown = ratingSeasonsShown[Math.min(chartPage, ratingSeasonsShown.length - 1)];
                if (!shown) return null;
                /*
                 * NO TAP HINT OVER AN EMPTY GRID. A page still waiting on its
                 * season says so quietly; a page with nothing to draw says
                 * nobody rated it — an answer, where "tap the chart" over a
                 * blank grid promised something that was not there.
                 */
                if (shown.state === 'loading' && shown.mine.length === 0) {
                  return <Text style={styles.chartHint}>{t('show.loading')}</Text>;
                }
                if (shown.state === 'empty') {
                  return <Text style={styles.chartHint}>{t('show.chartNoRating')}</Text>;
                }
                // a thin season: the count is said once — inside the page when
                // there is no plot, here when your own line is drawn above
                if (shown.state === 'thin') {
                  return (
                    <Text style={styles.chartHint}>
                      {shown.mine.length > 0 ? t('show.chartThin', { count: shown.seasonVotes }) : ' '}
                    </Text>
                  );
                }
                if (!picked || picked.season !== shown.season) {
                  return <Text style={styles.chartHint}>{t('show.chartHint')}</Text>;
                }
                const em = episodeMeta(show.tvdbId, picked.season, picked.episode);
                const mine = shown.mine.find((m) => m.episode === picked.episode)?.value ?? null;
                const theirs = shown.points.find((m) => m.episode === picked.episode)?.value ?? null;
                return (
                  <Pressable
                    style={styles.chartPick}
                    accessibilityRole="button"
                    accessibilityLabel={[t('a11y.seasonEpisode', { season: picked.season, episode: picked.episode }), em?.title].filter(Boolean).join(', ')}
                    onPress={() => {
                      tapSelection();
                      detail.push(`/episode/${show.tvdbId}-s${picked.season}e${picked.episode}`);
                    }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.chartPickCode}>
                        {`S${String(picked.season).padStart(2, '0')} | E${String(picked.episode).padStart(2, '0')}`}
                      </Text>
                      {!!em?.title && (
                        <Text style={styles.chartPickTitle} numberOfLines={1}>
                          {em.title}
                        </Text>
                      )}
                    </View>
                    {/*
                      * SILENCE IS SAID OUT LOUD. Tapping an episode nobody has
                      * rated used to give a row with a title and no numbers at
                      * all, which reads as the readout failing rather than as
                      * an answer — and this chart now has real gaps in it by
                      * design, so that row is a normal thing to land on.
                      */}
                    {mine == null && theirs == null ? (
                      <Text style={styles.chartPickNone}>{t('show.chartNoRating')}</Text>
                    ) : (
                      <>
                        {/* stars, halves included since 2.0.0 (`getShowRatings`) */}
                        {mine != null && <Text style={styles.chartPickMine}>{filledStarText(mine * 2)}</Text>}
                        {theirs != null && (
                          <Text style={styles.chartPickTheirs}>{fmtDecimal(theirs)}</Text>
                        )}
                      </>
                    )}
                    <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                  </Pressable>
                );
              })()}
              {/*
                * DOTS FOR A FEW SEASONS, A COUNTER FOR MANY.
                *
                * Detective Conan has thirty-four of them, and thirty-four page
                * dots are a grey smear: too small to count, too small to aim
                * at, and they say nothing about where you are. Past a dozen the
                * position is written out instead, which is shorter AND more
                * precise.
                */}
              {ratingSeasonsShown.length > 1 && ratingSeasonsShown.length <= 12 && (
                <View style={styles.chartDots}>
                  {ratingSeasonsShown.map((rs, i) => (
                    <View key={rs.season} style={[styles.pageDot, i === chartPage && { backgroundColor: colors.yellow }]} />
                  ))}
                </View>
              )}
              {ratingSeasonsShown.length > 12 && (
                <Text style={styles.chartCount}>
                  {`${Math.min(chartPage, ratingSeasonsShown.length - 1) + 1} / ${ratingSeasonsShown.length}`}
                </Text>
              )}
              {/*
                * ONE ROW, NOT TWO FOLDED SECTIONS. The best/worst pair and the
                * grid used to live here behind chevrons, at the bottom of a tab
                * that already carries six other things — and on a real phone
                * they were simply never found. They have their own page now;
                * this is the door to it.
                */}
              <Pressable
                style={styles.rowBetween}
                accessibilityRole="button"
                onPress={() => {
                  tapSelection();
                  router.push(`/ratings/${show.tvdbId}`);
                }}>
                <View>
                  <Text style={styles.h2}>{t('ratings.entry')}</Text>
                  <Text style={[styles.caption2, { paddingHorizontal: 0 }]}>{t('ratings.entrySub')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.dim} />
              </Pressable>
            </>
          )}

          {/* ONE comments row, not two.
              This screen used to offer the archive AND the community thread as
              separate rows, one under the other, which asked the user to hold a
              distinction that is ours and not theirs: they are the same
              comments, and seeding is what moves the archive onto the server.

              No season or episode in the query: the server reads a missing
              season as -1 and matches the rows whose season IS NULL, which is
              this show's own thread rather than season zero. Readable without
              an account — joining is what buys the composer. Somebody who has
              NOT joined gets the archive instead, because they have no server
              and must not acquire one by tapping Comments. */}
          {/* Opened wide, the thread is beside the page: no door to it. */}
          {!split && (<>
          <View style={[styles.divider, { marginTop: 18 }]} />
          <Pressable
            style={styles.rowBetween}
            accessibilityRole="button"
            onPress={() => {
              tapSelection();
              if (joined) {
                router.push(`/thread?source=tvdb&key=${show.tvdbId}&title=${encodeURIComponent(show.name)}`);
              } else {
                router.push(`/comments?title=${encodeURIComponent(show.name)}`);
              }
            }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.h2}>{t('show.commentsTitle')}</Text>
              {joined && (
                <Text style={{ color: colors.dim, fontSize: 13, marginTop: 3 }}>
                  {t('community.comments.rowSub')}
                </Text>
              )}
            </View>
            {/* drawn, not said: "Comments, ›" */}
            <Text style={{ color: colors.dim, fontSize: 15 }} {...a11yHidden()}>›</Text>
          </Pressable>
          </>)}
          </Animated.View>
        </PageScroll>
      ) : (
        <PageScroll ref={episodesRef} keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: colors.panel }}
          contentContainerStyle={{ paddingBottom: 24 + COLLAPSE + (dbShow ? 0 : 80), minHeight: minContent }}
          simultaneousHandlers={panRef}
          onScroll={onContentScroll}
          onScrollBeginDrag={onScrollBeginDrag}
          onScrollEndDrag={onContentScrollSettled}
          onMomentumScrollEnd={onContentScrollSettled}
          scrollEventThrottle={16}
          bounces>
          <Animated.View style={glue}>
          {/* Episodes tab is grey with black cards, like the real app */}
          <View style={styles.trackPanel}>
          <View style={styles.rowBetween}>
            <Text style={styles.h2} accessibilityRole="header">{t('show.continueTracking')}</Text>
            {/* jump the carousel back to the next episode to watch — handy after
                scrolling ahead to peek at later episodes without marking any */}
            <Pressable
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('a11y.backToNext')}
              onPress={() => {
                if (!carousel.length) return;
                const target = Math.min(carouselStart, carousel.length - 1);
                try {
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  void (require('expo-haptics') as typeof import('expo-haptics')).selectionAsync();
                } catch {
                  // haptics are best-effort
                }
                carouselRef.current?.scrollToIndex({ index: target, animated: true, viewPosition: 0 });
              }}>
              <Ionicons name="refresh" size={18} color={colors.dim} />
            </Pressable>
          </View>
          {catchUpText && (
            <Text style={{ color: colors.dim, fontSize: 13, marginTop: 2, marginBottom: 6, paddingHorizontal: space.lg }}>
              {catchUpText}
            </Text>
          )}
          <GestureDetector gesture={carouselNative}>
          <FlatList keyboardShouldPersistTaps="handled"
            ref={carouselRef}
            style={{ width: '100%' }}
            horizontal
            data={carousel}
            keyExtractor={(it) => (it.kind === 'ep' ? `${it.season}-${it.episode}` : 'finished')}
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + 10}
            snapToAlignment="start"
            disableIntervalMomentum
            decelerationRate="fast"
            /*
             * OPEN WITH THE CARD BEFORE ALREADY DRAWN. The list draws from
             * `initialScrollIndex` onwards and then freezes its window until a
             * scroll event arrives, which on open it never does, so the watched
             * card peeking on the left stayed blank until the first drag
             * (Silicon Valley, 17 Dec). Start the drawing one card earlier and
             * put the rail on the next episode with `contentOffset` instead.
             * RTL keeps the old path: its re-anchor below scrolls for real.
             */
            initialScrollIndex={Math.max(Math.min(carouselStart, carousel.length - 1) - (I18nManager.isRTL ? 0 : 1), 0)}
            contentOffset={I18nManager.isRTL ? undefined : { x: (CARD_W + 10) * Math.min(carouselStart, Math.max(carousel.length - 1, 0)), y: 0 }}
            getItemLayout={(_, i) => ({ length: CARD_W + 10, offset: (CARD_W + 10) * i, index: i })}
            // Every episode of the show is in this rail — 293 on Boruto — and
            // the default window keeps ten screens either side mounted, ~60
            // cards redrawn on every return to the page. Two either side is
            // more than a fling reaches before the next batch lands.
            windowSize={5}
            onScrollBeginDrag={() => {
              carouselTouched.current = true;
            }}
            /*
             * RTL: KEEP THE START IN VIEW AS THE CONTENT GROWS. In RTL the first
             * card sits at the RIGHT end of the content, but iOS holds the
             * scroll offset from the LEFT. Anything that widens the content after
             * the first layout (cells rendering in, metadata landing) pushes
             * S01E01 off the right edge, and the rail opened on E03/E04. Index 0
             * also never scrolls at all (`initialScrollIndex` ignores 0), so
             * nothing corrected it. Re-anchor on every size change until the
             * user drags; `scrollToIndex` is RTL-aware. LTR anchors natively.
             */
            onContentSizeChange={() => {
              if (!I18nManager.isRTL || carouselTouched.current || !carousel.length) return;
              carouselRef.current?.scrollToIndex({ index: Math.min(carouselStart, carousel.length - 1), animated: false });
            }}
            onScrollToIndexFailed={(info) => {
              // getItemLayout should prevent this, but guard: scroll by offset
              carouselRef.current?.scrollToOffset({ offset: (CARD_W + 10) * info.index, animated: true });
            }}
            contentContainerStyle={{ paddingHorizontal: CARD_SIDE, gap: 10, paddingBottom: 18 }}
            renderItem={({ item }) => {
              if (item.kind === 'finished') {
                return (
                  // one stop: "Finished, That's all, folks!", and only for a show
                  // that is over. One still running is up to date (30 Oct).
                  <View style={[styles.carCard, { width: CARD_W, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: space.md }]} accessible>
                    {backdropUri && (
                      <>
                        <Image source={{ uri: backdropUri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
                      </>
                    )}
                    <Text style={{ color: colors.yellow, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t(showIsOver(show.tvdbId) ? 'show.finishedCardTitle' : 'filters.progressUpToDate')}</Text>
                    <Text style={{ color: colors.dim, fontSize: 14, marginTop: 2, textAlign: 'center' }}>{t(showIsOver(show.tvdbId) ? 'show.finishedCardSub' : 'show.upToDateCardSub')}</Text>
                  </View>
                );
              }
              const em = episodeMeta(show.tvdbId, item.season, item.episode);
              return (
                // Not one element: the circle inside is its own checkbox and
                // the text block is the button — see `a11y.ts`.
                <Pressable
                  style={[styles.carCard, { width: CARD_W }]}
                  accessible={false} importantForAccessibility="no"
                  onPress={() => detail.push(`/episode/${show.tvdbId}-s${item.season}e${item.episode}`)}>
                  <View style={styles.carThumb} {...a11yHidden()}>
                    {em?.still ? (
                      <Image source={{ uri: em.still }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                    ) : (
                      <Text style={{ color: colors.dim, fontWeight: '800', fontSize: 13 }}>
                        E{String(item.episode).padStart(2, '0')}
                      </Text>
                    )}
                  </View>
                  <View
                    style={{ flex: 1, minWidth: 0, paddingHorizontal: 10 }}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={[
                      t('a11y.seasonEpisode', { season: item.season, episode: item.episode }),
                      em?.title ?? t('show.episodeFallbackTitle', { n: item.episode }),
                    ].join(', ')}>
                    <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>
                      S{String(item.season).padStart(2, '0')} | E{String(item.episode).padStart(2, '0')}
                    </Text>
                    <Text style={{ color: colors.dim, fontSize: 12 }} numberOfLines={2}>
                      {em?.title ?? t('show.episodeFallbackTitle', { n: item.episode })}
                    </Text>
                  </View>
                  <View style={{ paddingEnd: 10 }}>
                    <CheckCircle
                      size={36}
                      watched={item.watched}
                      opensMarkAs
                      what={t('a11y.seasonEpisode', { season: item.season, episode: item.episode })}
                      onPress={() => {
                        if (item.watched) {
                          router.push(`/mark-as?show=${show.tvdbId}&s=${item.season}&e=${item.episode}`);
                        } else {
                          // The rail slides on by itself when this moves its start
                          // (the effect on carouselStart). Un-marking goes through
                          // /mark-as and never gets here.
                          markWatchedWithPrompt(show.tvdbId, item.season, item.episode, () => {
                            setTick((t) => t + 1);
                          });
                        }
                      }}
                    />
                  </View>
                </Pressable>
              );
            }}
          />
          </GestureDetector>
          </View>

          {/* hairline separating the tracking block from All episodes */}
          <View style={styles.trackDivider} />

          <View style={[styles.rowBetween, { marginTop: 18, marginBottom: 8 }]}>
            <Text style={[styles.h2, { fontSize: 16 }]} accessibilityRole="header">
              {t('show.allEpisodesTitle')}
            </Text>
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('a11y.markAll')}
              onPress={() => {
                // mark/unmark the whole show — only verified aired episodes
                const m = showMeta(show.tvdbId);
                if (!m) return;
                const today = new Date().toISOString().slice(0, 10);
                const all: { s: number; e: number }[] = [];
                for (const [sn, sv] of Object.entries(m.seasons)) {
                  const s = Number(sn);
                  if (s < 1) continue;
                  for (let e = 1; e <= (sv?.count ?? 0); e++) {
                    const air = m.episodes[`${s}-${e}`]?.air;
                    if (!air || air <= today) all.push({ s, e });
                  }
                }
                if (all.length === 0) return;
                const seen = getWatchedSet(show.tvdbId);
                const missing = all.filter((x) => !seen.has(`${x.s}-${x.e}`));
                if (missing.length > 0) {
                  Alert.alert(t('show.markAllTitle', { title: show.name }), t('show.markAllBody', { count: missing.length }), [
                    {
                      text: t('show.markAll'),
                      onPress: () => {
                        markWatchedMany(show.tvdbId, missing.map((x) => ({ season: x.s, episode: x.e })));
                        setTick((t) => t + 1);
                      },
                    },
                    { text: t('common.cancel'), style: 'cancel' },
                  ]);
                } else {
                  confirmUnmark(show.tvdbId, all.map((x) => ({ season: x.s, episode: x.e })), bump, {
                    title: t('show.unmarkAllTitle', { title: show.name }),
                    body: t('show.unmarkAllBody'),
                    button: t('show.unmarkAll'),
                  });
                }
              }}>
              <Ionicons name="checkmark-circle-outline" size={22} color={colors.dim} />
            </Pressable>
          </View>
          {seasons.map((sr) => {
            const total = seasonTotal(show.tvdbId, sr.season);
            const complete = total != null && total > 0 && sr.watched >= total;
            const isOpen = expanded.has(sr.season);
            const epLimit = limitFor(sr.season);
            const watchedMap = isOpen
              ? new Map(getSeasonEpisodes(show.tvdbId, sr.season).map((e) => [e.episode, e]))
              : null;
            const epCount = total ?? (watchedMap ? Math.max(0, ...watchedMap.keys()) : 0);
            return (
              /**
               * NO LAYOUT TRANSITION ON THE SEASON ROWS, and this is the whole
               * SmackDown bug.
               *
               * `layout={CurvedTransition}` animates a view from where it was
               * to where it now belongs. Opening a season inserts up to 120
               * episode rows, so EVERY season below it is handed a new
               * position — and for the length of that animation they are drawn
               * at the old one, over the episodes that just appeared. With
               * three seasons the shift is small and it settles before you can
               * see it. With 28 (SmackDown, and it goes higher) the rows below
               * are drawn on top of the list for a quarter of a second, and if
               * the ScrollView re-measures mid-flight they can stay there.
               *
               * The expanding block keeps its own fade — that one animates
               * opacity in place and moves nothing.
               */
              <View key={sr.season}>
                {/* Not one element — the season's circle is inside it. The
                    name is the button that opens the season (a double-tap
                    lands on this Pressable) and carries the count. */}
                <Pressable
                  style={styles.seasonCard}
                  accessible={false} importantForAccessibility="no"
                  onPress={() => {
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (isOpen) next.delete(sr.season);
                      else next.add(sr.season);
                      return next;
                    });
                    // reopening a season starts from the top of its list again
                    if (isOpen) setEpLimits((prev) => ({ ...prev, [sr.season]: 120 }));
                  }}>
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                    accessible
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={[
                      sr.season === 0 ? t('show.specials') : t('show.season', { n: sr.season }),
                      // "2 of 8 watched" — "2/8" was read "2 slash 8"
                      total != null ? t('a11y.ofWatched', { n: sr.watched, total }) : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}>
                    <Text style={styles.seasonName}>{sr.season === 0 ? t('show.specials') : t('show.season', { n: sr.season })}</Text>
                    <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text style={styles.seasonCount} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      {sr.watched}/{total ?? '—'}
                    </Text>
                    <CheckCircle
                      size={36}
                      iconSize={18}
                      what={sr.season === 0 ? t('show.specials') : t('show.season', { n: sr.season })}
                      watched={complete || (total == null && sr.watched > 0)}
                      onPress={() => {
                        if (!total) return;
                        const label = sr.season === 0 ? t('show.specials') : t('show.season', { n: sr.season });
                        if (complete) {
                          confirmUnmark(show.tvdbId, Array.from({ length: total }, (_, i) => ({ season: sr.season, episode: i + 1 })), bump, {
                            title: t('show.unmarkSeasonTitle', { label }),
                            body: t('show.unmarkSeasonBody'),
                            button: t('show.unmarkSeason'),
                          });
                        } else {
                          /**
                           * A SEASON MARK STOPS AT WHAT HAS AIRED.
                           *
                           * Marking a part-aired season used to tick every
                           * episode the catalogue lists, including the three
                           * that have not been made yet — so a viewer caught up
                           * on Silo was recorded as having watched next month's
                           * finale, and the show left their Watch Next.
                           *
                           * `airCountdown` is the same test the episode rows
                           * use to draw a countdown instead of a checkmark, so
                           * the row and the season button cannot disagree about
                           * what has aired. A missing date still counts as
                           * aired, which is right for the old shows whose
                           * catalogue entries never had one.
                           */
                          const now = Date.now();
                          const seen = getWatchedSet(show.tvdbId);
                          const pending: number[] = [];
                          let upcoming = 0;
                          for (let e = 1; e <= total; e++) {
                            if (seen.has(`${sr.season}-${e}`)) continue;
                            if (airCountdown(episodeMeta(show.tvdbId, sr.season, e)?.air, now)) upcoming++;
                            else pending.push(e);
                          }
                          if (pending.length === 0) return;

                          /*
                           * EVERYTHING BEFORE IT, OFFERED — reported by Loverank:
                           * a show with twenty seasons, and catching up meant
                           * pressing the same button twenty times.
                           *
                           * OFFERED, NOT ASSUMED. Somebody may genuinely be
                           * marking one season of a show they watch out of
                           * order, and silently ticking nineteen others would
                           * be unrecoverable in one press. So it is a choice,
                           * and the plain single-season button stays first.
                           *
                           * Specials are excluded from "everything before":
                           * season zero is not part of the run, and nobody
                           * catching up on season eighteen means the specials.
                           * The same aired-only rule applies throughout — the
                           * point is to record what somebody watched, and an
                           * episode that has not aired is not that.
                           */
                          const earlier: { season: number; episode: number }[] = [];
                          for (const other of seasons) {
                            if (other.season === 0 || other.season >= sr.season) continue;
                            const count = seasonTotal(show.tvdbId, other.season) ?? 0;
                            for (let e = 1; e <= count; e++) {
                              if (seen.has(`${other.season}-${e}`)) continue;
                              if (airCountdown(episodeMeta(show.tvdbId, other.season, e)?.air, now)) continue;
                              earlier.push({ season: other.season, episode: e });
                            }
                          }

                          const finish = () => {
                            setTick((t) => t + 1);
                            // Said once, afterwards: the episodes are not
                            // missing, they have not happened.
                            if (upcoming > 0) {
                              Alert.alert(t('show.upcomingLeftTitle'), t('show.upcomingLeftBody'));
                            }
                          };

                          const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [
                            {
                              text: t('show.markSeason'),
                              onPress: () => {
                                markWatchedMany(show.tvdbId, pending.map((e) => ({ season: sr.season, episode: e })));
                                finish();
                              },
                            },
                          ];
                          if (earlier.length > 0) {
                            buttons.push({
                              text: t('show.markThrough', { count: earlier.length + pending.length }),
                              onPress: () => {
                                markWatchedMany(show.tvdbId, [...earlier, ...pending.map((e) => ({ season: sr.season, episode: e }))]);
                                finish();
                              },
                            });
                          }
                          buttons.push({ text: t('common.cancel'), style: 'cancel' });

                          Alert.alert(
                            t('show.markSeasonTitle', { label }),
                            earlier.length > 0
                              ? t('show.markSeasonBodyEarlier', {
                                  count: pending.length,
                                  earlier: earlier.length,
                                })
                              : t('show.markSeasonBody', { count: pending.length }),
                            buttons,
                          );
                        }
                      }}
                    />
                  </View>
                  <View
                    style={[
                      styles.seasonLine,
                      complete
                        ? { backgroundColor: colors.green }
                        : /* A bar, not a button — see `barColor`. */
                          sr.watched > 0 && {
                            backgroundColor: colors.brand,
                            width: total ? `${Math.min((sr.watched / total) * 100, 100)}%` : '50%',
                          },
                    ]}
                  />
                </Pressable>
                {isOpen && watchedMap && (
                  <SeasonEpisodes
                    tvdbId={show.tvdbId}
                    season={sr.season}
                    meta={meta}
                    watched={watchedMap}
                    count={epCount}
                    limit={epLimit}
                    hideWatched={hideWatched}
                    onMarked={bump}
                    onShowMore={() => setEpLimits((prev) => ({ ...prev, [sr.season]: epLimit + 200 }))}
                  />
                )}
              </View>
            );
          })}
          {seasons.length === 0 && (
            <Text style={[styles.caption, { textAlign: 'center', marginTop: 6 }]}>
              {t('show.noEpisodeData')}
            </Text>
          )}
          </Animated.View>
        </PageScroll>
      )}
      {/* untracked preview: same yellow add bar as the movie page */}
      {!dbShow && (
        <Pressable
          style={[styles.addBar, { paddingBottom: insets.bottom + 14 }]}
          accessibilityRole="button"
          accessibilityLabel={t('show.addShowButton')}
          onPress={() => {
            addShow(tvdbId, fetched?.name ?? show.name, fetched?.poster ?? null);
            setTick((t) => t + 1);
          }}>
          <Ionicons name="add" size={22} color={colors.onYellow} />
          <Text style={styles.addBarText}>{t('show.addShowButton')}</Text>
        </Pressable>
      )}
      <ActionSheet
        visible={menu != null}
        title={show.name}
        actions={menu ?? []}
        onClose={() => setMenu(null)}
      />
      </SplitPage>
      <SideThread split={split} target={{ source: 'tvdb', key: String(show.tvdbId), season: null, episode: null, title: show.name }} />
    </Animated.View>
    </GestureDetector>
  );
}

/**
 * One end of a season: the episode you rated highest, or lowest.
 *
 * A trophy and a thumb rather than two identical rows — the pair is only
 * useful if which is which can be read without comparing the numbers, and the
 * numbers are often one star apart.
 */
/** How far apart two neighbouring episodes sit on the chart. One place, so
 *  the touch layer and the line can never disagree about it. */
/**
 * AN OPEN SEASON'S EPISODES, MOUNTED A FEW AT A TIME (2.0.3).
 *
 * Boruto is one season of 293 episodes, and opening it mounted 120 full rows
 * in one frame — the tap that "does nothing" for a second on Android (Arabic
 * channel admin, 26 Oct). The rows now arrive `SEASON_STEP` per frame up to the
 * same cap, so the first screenful is drawn at once and the rest, which is
 * below the fold anyway, follows. Nothing on screen differs once it settles.
 *
 * The cap itself and "Show more" are unchanged: the page is one ScrollView
 * (the swipe-down and the carousel both depend on that), so this is not a
 * virtualised list, and the cap is still what keeps a 1207-episode season from
 * mounting a thousand rows.
 */
const SEASON_STEP = 30;

function SeasonEpisodes({
  tvdbId,
  season,
  meta,
  watched,
  count,
  limit,
  hideWatched,
  onMarked,
  onShowMore,
}: {
  tvdbId: number;
  season: number;
  meta: ShowMeta | undefined;
  watched: ReadonlyMap<number, EpisodeWatch>;
  count: number;
  limit: number;
  hideWatched: boolean;
  onMarked: () => void;
  onShowMore: () => void;
}) {
  const cap = Math.min(count, limit);
  const [shown, setShown] = useState(() => Math.min(cap, SEASON_STEP));
  // "Now" for the air countdowns, taken when the season opens: a clock read
  // while rendering is impure to the React Compiler, and a per-render one
  // would also hand every memoised row a new prop on every tick.
  const [now] = useState(() => Date.now());
  useEffect(() => {
    if (shown >= cap) return;
    const raf = requestAnimationFrame(() => setShown((n) => Math.min(cap, n + SEASON_STEP)));
    return () => cancelAnimationFrame(raf);
  }, [shown, cap]);
  // overall number only where fans count that way (anime). Worked out once for
  // the season — `absoluteEpisode` walks every earlier season, and calling it
  // per row did that walk 120 times on every render.
  const absBase = (meta?.genres ?? []).includes('Animation') ? absoluteEpisode(tvdbId, season, 1) : undefined;
  return (
    <Animated.View entering={FadeIn.duration(200).delay(40)} exiting={FadeOut.duration(130)}>
      {Array.from({ length: Math.min(shown, cap) }, (_, i) => i + 1).map((epNum) => {
        const w = watched.get(epNum);
        if (hideWatched && w) return null;
        // only when it differs — "(E05)" next to E05 is just noise
        const absRaw = absBase != null ? absBase - 1 + epNum : undefined;
        return (
          <EpisodeRow
            key={epNum}
            tvdbId={tvdbId}
            season={season}
            ep={epNum}
            em={meta?.episodes[`${season}-${epNum}`]}
            abs={absRaw != null && absRaw !== epNum ? absRaw : undefined}
            watchedAt={w?.watchedAt ?? null}
            rewatch={w?.rewatch ?? 0}
            rewatches={w?.rewatches ?? 0}
            now={now}
            onMarked={onMarked}
          />
        );
      })}
      {shown >= cap && count > limit && (
        <Pressable onPress={onShowMore} accessibilityRole="button" style={{ paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ color: colors.yellow, fontWeight: '800', fontSize: 13.5 }}>
            {t('show.showMoreLeft', { count: count - limit })}
          </Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

/**
 * ONE EPISODE ROW, AND ONLY PRIMITIVES IN.
 *
 * `memo` by hand, because the React Compiler memoises a `.map` as one block:
 * any change to the season — one tick — rebuilt every row's element and
 * re-rendered all 120. That is what left the page blank for seconds when
 * coming back from an episode: the focus re-read re-rendered the whole open
 * season to change one checkmark. With the watch passed as its three fields
 * (the row object is new on every read) only the row that changed redraws.
 */
const EpisodeRow = memo(function EpisodeRow({
  tvdbId,
  season,
  ep,
  em,
  abs,
  watchedAt,
  rewatch,
  rewatches,
  now,
  onMarked,
}: {
  tvdbId: number;
  season: number;
  ep: number;
  em: EpisodeMeta | undefined;
  abs: number | undefined;
  watchedAt: string | null;
  rewatch: number;
  rewatches: number;
  now: number;
  onMarked: () => void;
}) {
  const w = watchedAt != null;
  // not out yet — TV Time shows the wait, not a checkbox you
  // could tick by accident. Already-watched rows keep their
  // control regardless (a date can be wrong; history isn't).
  const soon = w ? null : airCountdown(em?.air, now);
  const detail = useDetailRouter();
  return (
    // The same shape as every card with a circle in it: the
    // row is not an element, the text block is the button.
    <Pressable
      style={styles.epRow}
      accessible={false} importantForAccessibility="no"
      onPress={() => detail.push(`/episode/${tvdbId}-s${season}e${ep}`)}>
      <View style={styles.epThumb} {...a11yHidden()}>
        {em?.still ? (
          <Image source={{ uri: em.still }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
        ) : (
          <Text style={{ color: colors.faint, fontWeight: '800', fontSize: 11 }}>
            E{String(ep).padStart(2, '0')}
          </Text>
        )}
      </View>
      <View
        style={{ flex: 1, paddingVertical: 13 }}
        accessible
        accessibilityRole="button"
        accessibilityLabel={[
          t('a11y.seasonEpisode', { season, episode: ep }),
          em?.title ?? t('show.episodeFallbackTitle', { n: ep }),
          watchedAt != null ? t('show.watchedOnDate', { date: shortDate(watchedAt) }) : em?.air ? shortDate(em.air) : null,
          rewatch ? t('a11y.rewatches', { count: rewatches || 1 }) : null,
          soon != null ? (soon.key === 'airIn.days' ? t('a11y.airsInDays', { count: soon.count }) : t(soon.key, { count: soon.count })) : null,
        ]
          .filter(Boolean)
          .join(', ')}>
        <Text style={styles.epCode}>
          S{String(season).padStart(2, '0')} | E{String(ep).padStart(2, '0')}
          {abs != null ? ` (E${String(abs).padStart(2, '0')})` : ''}
          {rewatch ? `  ↻${rewatches > 1 ? ` ${rewatches}` : ''}` : ''}
        </Text>
        <Text style={styles.epTitle} numberOfLines={2}>
          {em?.title ?? t('show.episodeFallbackTitle', { n: ep })}
        </Text>
        <Text style={[styles.epWatched, soon != null && styles.epUpcoming]}>
          {watchedAt != null ? t('show.watchedOnDate', { date: shortDate(watchedAt) }) : em?.air ? shortDate(em.air) : ' '}
        </Text>
      </View>
      {soon != null ? (
        // Said in the row's label, in words; the bare number here is not.
        <View style={styles.epCountdown} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.epCountdownText} numberOfLines={2}>
            {t(soon.key, { count: soon.count })}
          </Text>
        </View>
      ) : (
        <CheckCircle
          size={43}
          iconSize={22}
          watched={w}
          opensMarkAs
          what={t('a11y.seasonEpisode', { season, episode: ep })}
          onPress={() => {
            if (w) {
              router.push(`/mark-as?show=${tvdbId}&s=${season}&e=${ep}`);
            } else {
              markWatchedWithPrompt(tvdbId, season, ep, onMarked);
            }
          }}
        />
      )}
    </Pressable>
  );
});

function stepOf(count: number, plotW: number): number {
  return count > 1 ? plotW / (count - 1) : plotW;
}

/** Where the plot starts, past the 0-5 labels down the left. */
const PLOT_LEFT = 26;
const PLOT_H = 132;
/**
 * AIR ABOVE THE TOP RAIL. Five used to sit at y = 0, so anything drawn ON a
 * five — a dot, and especially the round + marking the season's best — was cut
 * in half by the top of the plot. Ten points is enough for the largest mark
 * and costs the chart nothing.
 */
const PLOT_TOP = 10;
/** Value (0-5) to a y inside the plot. The rails, the lines and the marks all
 *  come through here so they cannot drift apart. */
function yFor(value: number): number {
  return PLOT_TOP + (1 - value / 5) * (PLOT_H - PLOT_TOP);
}

/**
 * Running a finger along the chart to read it.
 *
 * WHY A HOLD FIRST. A horizontal drag on this view already means something —
 * it pages the seasons — so a scrub that grabbed every horizontal movement
 * would take the pager away. `activateAfterLongPress` splits them the way the
 * hardware already suggests: flick and you change season, press and move and
 * you read episodes. A plain tap still picks one, so nothing has to be
 * discovered to use it at all.
 *
 * NEAREST COLUMN, NOT THE ONE UNDER THE FINGER: a fingertip is wider than the
 * spacing on a long season, so the answer is whichever episode is closest to
 * where the touch is, clamped to the ends. Dragging past the edge holds the
 * last episode rather than losing the readout.
 */
function ScrubLayer({
  axis,
  season,
  plotW,
  onPick,
}: {
  axis: number[];
  season: number;
  plotW: number;
  onPick: React.Dispatch<React.SetStateAction<{ season: number; episode: number } | null>>;
}) {
  const step = stepOf(axis.length, plotW);

  /**
   * `toggle` is true for a TAP and false for a DRAG, and the difference
   * matters: tapping the episode already showing should put the readout away,
   * but running a finger back over it mid-scrub must not — a scrub that
   * cleared itself every time it crossed the same column would flicker.
   */
  const at = (x: number, toggle: boolean) => {
    const i = Math.round((x - PLOT_LEFT) / (step || 1));
    const episode = axis[Math.max(0, Math.min(axis.length - 1, i))];
    if (episode == null) return;
    onPick((cur) =>
      toggle && cur && cur.season === season && cur.episode === episode
        ? null
        : { season, episode },
    );
  };

  /*
   * `onStart`, NOT `onBegin`, and the difference is the whole bug.
   *
   * `onBegin` fires the moment a finger lands, BEFORE the long press has been
   * held and before the gesture has claimed anything — so every touch picked an
   * episode, including the first frame of a swipe meant for the season pager.
   * Adding a distance limit to the tap did not help, because it was never the
   * tap doing it. `onStart` fires when the gesture actually activates, which is
   * after the hold, which is the thing the user meant.
   */
  const scrub = Gesture.Pan()
    .activateAfterLongPress(180)
    .onStart((e) => runOnJS(at)(e.x, false))
    .onUpdate((e) => runOnJS(at)(e.x, false));

  /*
   * A TAP THAT MOVED IS NOT A TAP. Without this, starting a season swipe here
   * picked an episode first and then paged — two things happening for one
   * gesture, and the readout naming an episode from the season you were
   * leaving. Ten points is about the slop of a finger held still.
   */
  const tap = Gesture.Tap()
    .maxDistance(10)
    .onEnd((e, success) => {
      if (!success) return;
      runOnJS(tapSelection)();
      runOnJS(at)(e.x, true);
    });

  return (
    <GestureDetector gesture={Gesture.Exclusive(scrub, tap)}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: PLOT_H }} />
    </GestureDetector>
  );
}

function ExtremeRow({
  kind,
  showId,
  season,
  episode,
  stars,
  title,
  air,
  still,
}: {
  kind: 'best' | 'worst';
  showId: number;
  season: number;
  episode: number;
  stars: number;
  title: string;
  air?: string | null;
  still?: string | null;
}) {
  const detail = useDetailRouter();
  return (
    <Pressable
      style={styles.extremeRow}
      accessibilityRole="button"
      // Spelled out: a run of ★ reads as "star star star".
      accessibilityLabel={[
        t(kind === 'best' ? 'a11y.bestEpisode' : 'a11y.worstEpisode'),
        t('a11y.seasonEpisode', { season, episode }),
        title || null,
        t('a11y.stars', { count: stars }),
        air ? shortDate(air) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={() => {
        tapSelection();
        detail.push(`/episode/${showId}-s${season}e${episode}`);
      }}>
      {/* THE STILL, because a season's best episode is recognised before it is
          read. A show whose artwork never downloaded gets the badge alone
          rather than a grey rectangle pretending to be a picture. */}
      {still ? (
        <Image source={{ uri: still }} style={styles.extremeStill} contentFit="cover" transition={120} />
      ) : (
        <View style={[styles.extremeStill, styles.extremeStillEmpty]}>
          <Ionicons name={kind === 'best' ? 'trophy' : 'thumbs-down'} size={16} color={colors.faint} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={styles.extremeCodeRow}>
          <View style={[styles.extremeBadge, { backgroundColor: kind === 'best' ? colors.green : colors.danger }]}>
            <Ionicons name={kind === 'best' ? 'trophy' : 'thumbs-down'} size={11} color="#000" />
          </View>
          <Text style={styles.extremeCode}>
            {`S${String(season).padStart(2, '0')} | E${String(episode).padStart(2, '0')}`}
          </Text>
        </View>
        {!!title && (
          <Text style={styles.extremeTitle} numberOfLines={1}>
            {title}
          </Text>
        )}
        <View style={styles.extremeFoot}>
          <Text style={styles.extremeStars}>{'★'.repeat(stars)}</Text>
          {!!air && <Text style={styles.extremeDate}>{shortDate(air)}</Text>}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

/** A whole season at its average — the other half of the same question. */
function ExtremeSeason({
  kind,
  season,
  average,
  rated,
}: {
  kind: 'best' | 'worst';
  season: number;
  average: number;
  rated: number;
}) {
  return (
    <View style={styles.extremeRow}>
      <View style={[styles.extremeStill, styles.extremeStillEmpty]}>
        <Text style={styles.extremeSeasonNum}>{season === 0 ? '★' : season}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.extremeCodeRow}>
          <View style={[styles.extremeBadge, { backgroundColor: kind === 'best' ? colors.green : colors.danger }]}>
            <Ionicons name={kind === 'best' ? 'trophy' : 'thumbs-down'} size={11} color="#000" />
          </View>
          <Text style={styles.extremeCode}>{t(kind === 'best' ? 'show.extremes.best' : 'show.extremes.worst')}</Text>
        </View>
        <Text style={styles.extremeTitle} numberOfLines={1}>
          {t('show.season', { n: season })}
        </Text>
        <View style={styles.extremeFoot}>
          <Text style={styles.extremeStars}>{fmtDecimal(average)}</Text>
          <Text style={styles.extremeDate}>{t('show.extremes.episodes', { count: rated })}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartEdge: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartEdgeGlyph: { color: '#000', fontSize: 10, fontWeight: '900', lineHeight: 11 },
  chartKey: { flexDirection: 'row', justifyContent: 'center', gap: 18, paddingTop: 10 },
  chartKeyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chartKeyDash: { width: 14, height: 2.5, borderRadius: 2 },
  chartKeyText: { color: colors.dim, fontSize: 11.5, fontWeight: '700' },
  chartCount: { color: colors.faint, fontSize: 11.5, fontWeight: '800', textAlign: 'center', paddingTop: 10 },
  chartHint: { color: colors.faint, fontSize: 12, textAlign: 'center', paddingTop: 8, paddingHorizontal: space.lg },
  chartPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: space.lg,
    marginTop: 8,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chartPickCode: { color: colors.text, fontSize: 13, fontWeight: '800' },
  chartPickTitle: { color: colors.dim, fontSize: 12, marginTop: 2 },
  chartPickNone: { color: colors.faint, fontSize: 11.5, flexShrink: 1, textAlign: 'right' },
  chartPickMine: { color: colors.yellow, fontSize: 12, letterSpacing: ls(1) },
  chartPickTheirs: { color: colors.dim, fontSize: 13, fontWeight: '800' },
  extremeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.card, padding: 10 },
  extremeStill: { width: 72, height: 44, borderRadius: 6, backgroundColor: colors.panel },
  extremeStillEmpty: { alignItems: 'center', justifyContent: 'center' },
  extremeSeasonNum: { color: colors.dim, fontSize: 18, fontWeight: '900' },
  extremeCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  extremeBadge: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  extremeCode: { color: colors.text, fontSize: 13, fontWeight: '800' },
  extremeTitle: { color: colors.dim, fontSize: 12, marginTop: 2 },
  extremeFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  extremeStars: { color: colors.yellow, fontSize: 12, letterSpacing: ls(1) },
  extremeDate: { color: colors.faint, fontSize: 11 },
  fixMatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.yellow,
    borderRadius: radius.card,
    marginHorizontal: space.lg,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fixMatchTitle: { color: colors.onYellow, fontSize: 14.5, fontWeight: '800' },
  fixMatchSub: { color: colors.onYellow, fontSize: 12.5, opacity: 0.75 },
  backdrop: { backgroundColor: colors.card, justifyContent: 'space-between', overflow: 'hidden' },
  backdropBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  barTitle: {
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: 10,
    // Beside the chevron, on the backdrop — see `colors.onArt`.
    color: colors.onArt,
    fontSize: 18,
    fontWeight: '700',
  },
  backdropMeta: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space.lg,
    paddingBottom: 12,
    gap: 10,
  },
  favBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  match: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 4 },
  tBadgeSm: { backgroundColor: colors.yellow, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1 },
  progressTrack: { height: 6, backgroundColor: colors.pillGrey },
  progressFill: { width: '100%', height: '100%', backgroundColor: colors.yellow },
  // On the backdrop, with the meta line below it.
  title: { color: colors.onArt, fontSize: 25, fontWeight: '800' },
  // Sits on the backdrop image — see `colors.onArt`.
  meta: { color: colors.onArtDim, fontSize: 14, marginTop: 3 },
  metaSourceNote: { color: colors.faint, fontSize: 12, marginTop: 3 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: 8,
  },
  // TV Time's section title: ~18pt, medium weight (17 Oct 2026).
  h2: { color: colors.text, fontSize: 18, fontWeight: '600' },
  providers: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: space.lg, marginBottom: 14, alignItems: 'center' },
  provider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.pill,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  providerDark: { backgroundColor: 'transparent', paddingHorizontal: 8 },
  providerKind: { color: '#FFF', opacity: 0.7, fontSize: 11.5, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.line, marginBottom: 14 },
  pollLabel: {
    color: colors.text,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: ls(0.5),
    textAlign: 'center',
    marginBottom: 10,
  },
  // One wrapped row of chips, not six full-width buttons (8 Oct).
  interestRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: space.lg },
  interestBtn: { backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  interestText: { color: colors.text, fontSize: 13.5, fontWeight: '600' },
  similarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: space.lg,
    marginBottom: 4,
  },
  similarThumb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.raise,
    overflow: 'hidden',
  },
  factsRow: { flexDirection: 'row', gap: 48, paddingHorizontal: space.lg, marginTop: 14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  factText: { color: colors.text, fontSize: 16 },
  castCard: { width: 118 },
  castPhoto: {
    width: 118,
    height: 130,
    borderRadius: 4,
    backgroundColor: colors.raise,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  castName: { color: colors.text, fontSize: 14.5, marginTop: 7 },
  castChar: { color: colors.dim, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(0.5), marginTop: 2 },
  alsoCard: {
    width: 118,
    aspectRatio: 2 / 3,
    borderRadius: 4,
    backgroundColor: colors.raise,
    overflow: 'hidden',
  },
  alsoBadge: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartLine: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chartAxis: { color: colors.dim, fontSize: 11, width: 14, textAlign: 'right' },
  chartRule: { flex: 1, height: 1, backgroundColor: colors.line },
  chartDot: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: colors.dim },
  chartDotStart: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E4364C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartDotEnd: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#3FA845',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartDotGlyph: { color: colors.onArt, fontSize: 9, fontWeight: '800', lineHeight: 11 },
  chartDots: { flexDirection: 'row', gap: 7, alignSelf: 'center', marginTop: 10 },
  pageDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.pillGrey },
  caption: { color: colors.dim, fontSize: 13.5, paddingHorizontal: space.lg, marginTop: 4 },
  addBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.yellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 18,
  },
  addBarText: { color: colors.onYellow, fontSize: 16, fontWeight: '900', letterSpacing: ls(1.5) },
  caption2: { color: colors.dim, fontSize: 13.5 },
  body: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  tBadge: { backgroundColor: colors.yellow, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1 },
  statusCard: {
    marginHorizontal: space.lg,
    marginBottom: 18,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    alignItems: 'center',
    padding: 16,
  },
  seasonCard: {
    marginHorizontal: space.lg,
    marginBottom: 12,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    overflow: 'hidden',
  },
  seasonName: { color: colors.text, fontSize: 18.5, fontWeight: '800' },
  seasonCount: { color: colors.dim, fontSize: 12, fontVariant: ['tabular-nums'] },
  seasonLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: colors.pillGrey },
  epRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    // One row has to end where the next begins. On black, panel is a shade
    // above the page and that is enough; on paper it is a shade the eye
    // cannot find, so the row sinks to a card instead.
    backgroundColor: appliedLight() ? colors.card : colors.panel,
    borderRadius: radius.card - 1,
    marginHorizontal: space.lg,
    marginBottom: 10,
    paddingEnd: 10,
    overflow: 'hidden',
  },
  // flush against the card's left/top/bottom edges — no inset
  epThumb: {
    width: 70,
    alignSelf: 'stretch',
    backgroundColor: colors.raise,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  trackPanel: { paddingTop: 18, paddingBottom: 10 },
  trackDivider: { height: 1, backgroundColor: colors.line, marginTop: 2 },
  carCard: {
    height: 87,
    borderRadius: radius.card,
    // A card on the page's own colour: black on black reads by its shadow
    // and its thumbnail, white on white reads as nothing. On paper it sinks.
    backgroundColor: appliedLight() ? colors.card : colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  carThumb: {
    width: 99,
    height: '100%',
    backgroundColor: colors.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  epCode: { color: colors.text, fontSize: 18.5, fontWeight: '800' },
  epTitle: { color: colors.dim, fontSize: 15.5, marginTop: 2 },
  epWatched: { color: colors.faint, fontSize: 14, marginTop: 2 },
  // an unaired episode reads as "waiting", not "unwatched" — yellow ACTS, so
  // the countdown stays dim; it is information, not something to tap
  epUpcoming: { color: colors.dim },
  epCountdown: { width: 74, alignItems: 'flex-end', justifyContent: 'center', paddingEnd: 2 },
  epCountdownText: { color: colors.dim, fontSize: 12.5, fontWeight: '700', textAlign: 'auto' },
});
