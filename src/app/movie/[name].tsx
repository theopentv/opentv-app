import { PaneBar } from '@/components/pane-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, I18nManager, Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { NoteRow } from '@/components/note-row';
import { Text } from '@/components/text';
import type { GestureType } from 'react-native-gesture-handler';
import { GestureDetector, LegacyScrollView as ScrollView } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedRef, useAnimatedStyle, useScrollOffset, useSharedValue } from 'react-native-reanimated';

/** The page's scroll view, animated so the banner reads its offset on the UI thread. */
const PageScroll = Animated.createAnimatedComponent(ScrollView);
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useSwipeDown } from '@/components/swipe-down';
import { StatusBarOnCover } from '@/components/profile-template';
import { SideThread, SplitPage, splitRow, useCommentsSplit } from '@/components/side-thread';
import { CheckCircle, closeItem, ContentColumn, moreMenuItem, TopTabs, useDetailPane, useDetailPaneStyle, useDetailRouter, useDetailWidth, headerItems, ScreenOptions } from '@/components/ui';
import {
  addMovieToWatchlist,
  deleteMovie,
  getInterest,
  getMovieCharacterVote,
  getMovieEmotions,
  getMovieForRoute,
  getMovieRewatchDates,
  getMovies,
  movieBackdropOverride,
  setInterest as saveInterest,
  setMovieCharacterVote,
  setMovieFavorite,
  setMoviePoster,
  clearMovieStars,
  setMovieStars,
  setMovieTvdbId,
  setMovieWatched,
  setMovieWatchedOn,
  toggleMovieEmotion,
} from '@/db';
import { runtimeLabel } from '@/duration';
import { tapSelection } from '@/haptics';
import type { CastMeta } from '@/metadata';
import { movieMeta, type MovieMeta, type MovieProvider } from '@/movie-metadata';
import { PosterBand, SharedListsBand } from '@/components/poster-band';
import { InMyLibrary } from '@/components/in-my-library';
import { franchiseRows, nextUp, progress, type Row } from '@/franchise';
import { cachedFranchise, fetchFranchise, type Franchise } from '@/franchise-fetch';
import { useMovieTvdbRevision } from '@/movie-tvdb-match';
import { castNameKey, castPersonIdsByName, characterFace, characterPercents, emotionNames, emotionPercents, filmCrewRoles, firstPlot, mergeCastForPoll, movieMatchState, movieRoute, movieYear, orderPollCast, pollLabel, starPercents, targetKey, providerLines, watchOptions, type CrewPerson, type CrewRole, type WatchKind } from '@/pure';
import { useJoined } from '@/community-session';
import {
  clearCharacterVote,
  COMMUNITY_EMOTIONS,
  postCharacterVote,
  postRating,
  useCharacterVotes,
  useTargetAggregate,
  useVoteSettling,
} from '@/community-ratings';
import { fillMovieRuntimes, watchRegion } from '@/show-meta-fetch';
import { tmdb } from '@/tmdb';
import type { TvdbMovieMeta } from '@/tvdb';
import { colors, radius, space, ls } from '@/theme';
import { SeasonEffect } from '@/components/season-effect';
import { currentLook } from '@/season';
import { isPlus } from '@/plus';
import { currentLocale, fmtDecimal, genreText, plotTmdbCode, t } from '@/i18n';
import { a11yHidden } from '@/a11y';
import { HalfStarControl, HalfStarHint } from '@/components/half-stars';
import { CommunityRating } from '@/components/rating-breakdown';
import { ratingForTap, starsValue, wholeStars } from '@/star-rating';
import { intlTag } from '@/locale-resolve';

const TABS = ['About', 'More'] as const;

/** A rating out of ten as stars in the reader's own digits: 7 → "3.5", "3,5" in French. */
const starNumber = (ten: number) => starsValue(ten).toLocaleString(intlTag(currentLocale()));

const STARS = ['media.stars.bad', 'media.stars.ok', 'media.stars.good', 'media.stars.super', 'media.stars.wow'] as const;

// `name` is the value persisted to the database (setMovieWatchedOn) — it must
// stay a stable English identifier across locales; `labelKey` is what's shown.
const WATCH_TILES = [
  { name: 'Theater', labelKey: 'movie.watchTiles.theater' as const, icon: 'ticket' as const, tint: colors.yellow },
  { name: 'Other', labelKey: 'media.watchTiles.other' as const, icon: 'ellipsis-horizontal-circle-outline' as const, tint: colors.text },
  { name: 'Unofficial', labelKey: 'media.watchTiles.unofficial' as const, icon: 'skull-outline' as const, tint: '#E4364C' },
];
const INTERESTS = [
  'media.interests.cast',
  'media.interests.premise',
  'media.interests.creators',
  'movie.interests.studio',
  'media.interests.franchise',
  'media.interests.other',
] as const;
const IMG = 'https://image.tmdb.org/t/p';

// the full 12-emotion set — indexes line up with the imported vote ids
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

function shortDate(iso: string): string {
  const d = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(intlTag(currentLocale()), { month: 'short', day: 'numeric', year: 'numeric' });
}

/** In the locale's own digits, whole — see the show page's countLabel. */
function countLabel(n: number): string {
  return n.toLocaleString(intlTag(currentLocale()));
}

type RemoteMeta = MovieMeta & { poster: string | null };

type FilmPage = {
  runtime?: number;
  genres?: { name: string }[];
  release_date?: string;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  backdrop_path?: string;
  poster_path?: string;
  belongs_to_collection?: { id?: number } | null;
  credits?: { cast?: { name?: string; character?: string; profile_path?: string }[]; crew?: { id?: number; name?: string; job?: string }[] };
  'watch/providers'?: { results?: Record<string, Partial<Record<WatchKind, { provider_name?: string; logo_path?: string | null }[]>>> };
  videos?: { results?: { site?: string; type?: string; key?: string; official?: boolean }[] };
};
/** Per session and per region (the providers are one country's). A failure
 *  is forgotten, so the next open asks again. */
const filmPages = new Map<string, Promise<FilmPage>>();
function filmPage(tmdbId: number): Promise<FilmPage> {
  const key = `${tmdbId}|${watchRegion()}`;
  let p = filmPages.get(key);
  if (!p) {
    p = tmdb<FilmPage>(`/movie/${tmdbId}?append_to_response=credits,watch/providers,videos`);
    p.catch(() => filmPages.delete(key));
    filmPages.set(key, p);
  }
  return p;
}

export default function MovieScreen() {
  const insets = useSafeAreaInsets();
  const winW = useDetailWidth();
  // Read once per page: the season does not change while a page is open.
  const [season] = useState(() => currentLook(isPlus()));
  // Which comments screen Comments leads to — see `goComments`.
  const joined = useJoined();
  // In the Duo's right half the name comes from the list beside it, not the route.
  const pane = useDetailPane();
  const detail = useDetailRouter();
  const params = useLocalSearchParams<{ name: string; tmdbId?: string; tvdbId?: string; poster?: string; year?: string }>();
  const {
    name,
    tmdbId: tmdbIdParam,
    tvdbId: tvdbIdParam,
    poster: routePoster,
    year: routeYearParam,
  } = pane ? { name: pane.id, tmdbId: undefined, tvdbId: undefined, poster: undefined, year: undefined } : params;
  // a tmdbId param is real identity — supplied whenever the tap came from a
  // search/catalog result, never for a bare imported title — and it is what
  // tells apart two different films sharing a display name ("Amado" 2011 vs.
  // 2022). Without it, name resolution is unchanged: most rows are GDPR
  // imports with no tmdbId at all.
  const routeTmdbId = tmdbIdParam ? Number(tmdbIdParam) : null;
  const routeTvdbId = tvdbIdParam ? Number(tvdbIdParam) : null;
  // poster/year hints from wherever the tap came from (search result, trending
  // card, etc.) — last-resort fallbacks, used only when nothing better is
  // known yet. A bare imported title carries neither, and that's fine: every
  // fallback below tolerates null.
  const routeYear = movieYear(routeYearParam);
  // re-read the db row on focus — Fix match updates it behind this screen
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  // The film's favourite character. Declared HERE, above the focus effect that
  // fills it, rather than beside the other vote state below: that effect runs
  // on mount as well as on every return, so null is only ever the value for one
  // frame, and reaching backwards into a setter declared later is what the
  // lint rule (rightly) objects to.
  const [favChar, setFavChar] = useState<string | null>(null);
  // The chosen artwork, declared here for the same reason as `favChar` above:
  // the focus effect below fills it, and it runs on mount too. Held in state at
  // all because React Compiler cannot memoise a component that reads the
  // database during render — it reported exactly that and stopped compiling
  // this one.
  const [chosenBackdrop, setChosenBackdrop] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      refresh();
      // the Mark as… sheet may have un-watched or rewatched this movie
      const fresh = name ? getMovieForRoute(routeTmdbId, name, routeYear, routeTvdbId) : null;
      setChosenBackdrop(fresh ? movieBackdropOverride(fresh.name) : null);
      if (fresh) {
        setWatched(fresh.watchedAt != null);
        setWatchedAt(fresh.watchedAt);
        setRewatches(fresh.rewatchCount ?? 0);
        setRwDates(null);
        // the favourite too: the row may not have existed at mount (an
        // untracked film gets one the moment it is marked watched)
        setFavChar(getMovieCharacterVote(fresh.name)?.name ?? null);
      }
       
    }, [name, routeTmdbId, routeYear, routeTvdbId]),
  );
  // the launch backfill (movie-tvdb-match) fills in TheTVDB ids the GDPR
  // export never carried. Subscribing means a film opened WHILE that pass is
  // still running picks up its id the moment it lands — the read below re-runs
  // on the re-render, `tvdbId` stops being null, and the detail effect fetches
  // the cast on its own. Without it the poll would stay on TMDB's headshots
  // until the screen was closed and reopened.
  useMovieTvdbRevision();
  // the database is the source of truth — every change below persists to it
  // resolve by identity, not title: two different films can share a name
  const dbMovie = name ? getMovieForRoute(routeTmdbId, name, routeYear, routeTvdbId) : null;
  /**
   * THE NAME IS THE KEY; THE TITLE IS WHAT YOU READ.
   *
   * `name` is the row's primary key and this route's parameter, so it is
   * whatever the import wrote — which for a film whose TV Time entry carried
   * the original title is `天使のたまご`. 1.6.3 made such films findable under
   * their other names and left them unreadable on the screen that shows them.
   */
  // `title` is computed by `getMovie`, so this screen and every poster agree.
  const title = dbMovie?.title ?? name ?? t('movie.genericLabel');
  const tmdbId = dbMovie?.tmdbId ?? routeTmdbId;
  // TheTVDB is the primary movie catalogue since 1.2.0 — a search/Explore/
  // Discover tap always carries this, and a library row that was found via
  // fillMissingMoviePosters or matched from a community export may carry it
  // too. Used below to fetch real detail for a film TMDB never matched.
  // TheTVDB-by-name preview, held only in state — see the effect below. Never
  // written to the db for a film the user hasn't added; a preview must not
  // create rows. Declared here because the identity below counts it.
  const [preview, setPreview] = useState<TvdbMovieMeta | null>(null);
  /**
   * THE PREVIEW'S ID COUNTS AS IDENTITY, and leaving it out was a bug with two
   * faces.
   *
   * A film reached with no id in the route — from a list, a share link, or an
   * imported row — is looked up on TheTVDB BY NAME, and `tvdbMovieByName` only
   * answers on an unambiguous exact match. The screen then renders that film's
   * poster, backdrop, year and runtime. But the id behind all of it was held
   * in `preview` alone and never read here, so:
   *
   *   - the yellow "we couldn't identify this movie" banner sat on top of art
   *     the app had just fetched for a film it had plainly identified;
   *   - and `ensureInDb` saved the row with no id at all, so marking it watched
   *     made the mismatch permanent.
   *
   * The route and the library still win when they have an id: an explicit
   * choice outranks a name lookup.
   */
  const tvdbId = dbMovie?.tvdbId ?? routeTvdbId ?? preview?.tvdbId ?? null;
  const matchState = movieMatchState(dbMovie?.tmdbId ?? routeTmdbId, tvdbId);
  // The identity actually written to on Mark as watched / rate / feel etc.
  // `title` (a render-time const) can go stale mid-tick right after
  // `ensureInDb` creates a disambiguated row (e.g. "Amado" → "Amado (2022)")
  // — the DB already has the new name, but `title` won't reflect it until
  // the next render. A live re-read is the fix, not a ref: it's always
  // exactly what the DB has *right now*, with no render-timing window at all.
  const currentDbName = (): string => {
    const row = name ? getMovieForRoute(routeTmdbId, name, routeYear, routeTvdbId) : null;
    return row?.name ?? title;
  };
  /** The community address of this film, right now — the same rule as
   *  `communityKey` below, re-read for the same reason `currentDbName` is. */
  const currentCommunityKey = (): string => {
    const row = name ? getMovieForRoute(routeTmdbId, name, routeYear, routeTvdbId) : null;
    return targetKey('title', { title: row?.name ?? name ?? '', year: row ? row.year : routeYear });
  };

  // bundled metadata for library movies; untracked ones fetch live (preview)
  const bundled = movieMeta(tmdbId);
  const [remote, setRemote] = useState<RemoteMeta | null>(null);
  // TheTVDB's cast for this film, kept apart from `mm`. It is the ONLY source
  // that carries a character image, and the favourite poll is the one consumer
  // that needs one — see `castForPoll`. Filled by the TheTVDB detail effect
  // below (same fetch, same cache, no second request), which now runs whenever
  // there is a tvdbId rather than only when TMDB missed the film.
  const [tvdbCast, setTvdbCast] = useState<CastMeta[] | null>(null);
  // Director/writer/producer from TMDB, kept apart from the cached metadata the
  // way tvdbCast is — a lazy read of the same detail request (2.4.9).
  const [crew, setCrew] = useState<{ role: CrewRole; people: CrewPerson[] }[]>([]);
  const [trailer, setTrailer] = useState<string | null>(null);
  /** The synopsis in the reader's language, when TMDB has one. Everything
   *  else in `mm` — the bundled metadata included — is English, and stays the
   *  answer until (or unless) this arrives: offline, or untranslated, the
   *  screen reads exactly as it did. A separate request because `language=`
   *  on the main one would also translate the title. */
  const [localPlot, setLocalPlot] = useState<string | null>(null);
  /*
   * WHERE TO WATCH, ASKED LIVE. The bundle's providers are subscriptions only,
   * for whichever of four countries answered first, and a film outside the
   * bundle had none at all — so "Inception" read as streaming nowhere while it
   * was for rent everywhere. Asked for the phone's own region, every kind, the
   * same way a show's are. Offline it falls back to the bundle, unlabelled,
   * because the bundle never recorded which kind it was.
   */
  const [liveProviders, setLiveProviders] = useState<MovieProvider[] | null>(null);
  const mm: MovieMeta | RemoteMeta | undefined = bundled ?? remote ?? undefined;
  const providers = liveProviders ?? mm?.providers ?? [];
  const providerRows = providerLines(providers);

  // Source precedence, everywhere this screen renders a poster/year/runtime:
  // TMDB metadata (`mm` — bundled, or fetched below when a tmdbId is known)
  // → TheTVDB movie detail (ALSO folded into `mm`, via `remote`, by the
  // second effect below — full runtime/genres/overview/cast for a film with
  // a direct TheTVDB id but no TMDB match) → the library row (`dbMovie`,
  // what the user actually has saved) → the TheTVDB name-search preview
  // (`preview`, filled in by the effect further below for a film with
  // NEITHER a tmdbId NOR a tvdbId — nothing precise enough to fetch by, so
  // it can only guess by title) → the route hints (`routePoster`/`routeYear`,
  // whatever the tap already had on hand). A movie already in the library
  // with a tmdbId hits the first two and never reaches the last two — it is
  // completely unaffected by this chain, exactly as before.
  // Who the favourite poll offers: BOTH catalogues, merged per person. TheTVDB
  // is the only one with a picture of the character, TMDB has the wider and
  // better-illustrated film cast, and either alone leaves holes the other could
  // have filled — see `mergeCastForPoll`. The ABOUT tab's Cast row deliberately
  // keeps reading `mm.cast` and `c.photo`: that row is about the PERFORMERS and
  // prints their names.
  const pollCast = useMemo(() => mergeCastForPoll<CastMeta>(tvdbCast, mm?.cast), [tvdbCast, mm?.cast]);
  // Which cast tiles can open the actor's page: TheTVDB's ids, by name (2.4.5).
  const castPersonIds = useMemo(() => castPersonIdsByName(tvdbCast), [tvdbCast]);
  // A CHOSEN BACKDROP WINS, because the metadata behind it is refreshed on a
  // schedule and the choice is not.
  //
  // HELD IN STATE, NOT READ IN RENDER. React Compiler is on, and a render-time
  // read of the database is exactly what it cannot memoise — it reported this
  // line as "existing memoization could not be preserved" and stopped compiling
  // the component. The picker is a screen away, so the value is refreshed on
  // focus, which is when it can possibly have changed.
  const displayPoster = chosenBackdrop ?? mm?.backdrop ?? dbMovie?.poster ?? preview?.image ?? routePoster;
  const displayYear = dbMovie?.year ?? preview?.year ?? routeYear;
  const displayRuntime = mm?.runtime ?? preview?.runtime ?? null;

  /**
   * What everyone else thought of this film, and the SAME key `tellCommunity`
   * posts to — read and write must address a film identically or the screen
   * shows one row while voting into another.
   *
   * BUILT ONLY FROM WHAT IS KNOWN AT FIRST PAINT: the library row and the route
   * params, both synchronous. NOT from `displayYear`, which falls back through
   * `preview` — a TheTVDB name-guess that arrives hundreds of milliseconds
   * later and, on a film whose row carries no year, MOVES this key from
   * `slug|` to `slug|1999` after the first fetch has already gone out under the
   * first one. That is the "blank until you open it a second time" report: the
   * screen was reading a key nobody had ever written to.
   *
   * It also settles a disagreement that was already there. `community-seed.ts`
   * addresses a film as `targetKey('title', {title: m.name, year: m.year})` —
   * the library row, no preview involved — so an archive seeded under `slug|`
   * was being read back under `slug|1999` and looked empty forever. One rule,
   * one thread: the row if there is one, the route if there is not.
   */
  const communityKey = targetKey('title', {
    title: dbMovie?.name ?? name ?? '',
    year: dbMovie ? dbMovie.year : routeYear,
  });
  const agg = useTargetAggregate('title', communityKey);
  // The favourite-character rollup, addressed exactly as the ratings are.
  const charVotes = useCharacterVotes('title', communityKey);
  const charPct = characterPercents(charVotes?.items, charVotes?.total);

  /*
   * THE SERIES THIS FILM BELONGS TO.
   *
   * Seeded from the cache so the band is there on the first frame, then asked
   * once a month. TMDB maintains these collections; we are only ticking them
   * against the library, which is the half of "watch order" that is a fact
   * rather than an editorial opinion.
   */
  // Asked by the film effect below, from the same `/movie/{id}` answer.
  const [fran, setFran] = useState<Franchise | null>(() => cachedFranchise(tmdbId));

  const franRows: Row[] = useMemo(() => {
    if (!fran) return [];
    return franchiseRows(
      fran.parts,
      getMovies().map((m) => ({ name: m.name, tmdbId: m.tmdbId, watched: !!m.watchedAt })),
      new Date().toISOString().slice(0, 10),
    );
  }, [fran]);

  useEffect(() => {
    if (!tmdbId) return;
    let live = true;
    /*
     * ONE REQUEST FOR THE FILM, where there were four: the detail with its
     * credits, the providers, the videos, and the franchise's own `/movie/{id}`
     * to read one field of the same record. TMDB appends all of it to a
     * single answer. Kept for the session, so reopening a film costs nothing.
     */
    void filmPage(tmdbId)
      .then((d) => {
        if (!live) return;
        setCrew(filmCrewRoles(d.credits?.crew ?? []));
        if (!bundled)
          setRemote({
            runtime: d.runtime ?? null,
            genres: (d.genres ?? []).map((g) => g.name).slice(0, 4),
            release: d.release_date ?? null,
            overview: d.overview ?? null,
            rating: Math.round((d.vote_average ?? 0) * 10) / 10,
            votes: d.vote_count ?? 0,
            backdrop: d.backdrop_path ? `${IMG}/w780${d.backdrop_path}` : null,
            poster: d.poster_path ? `${IMG}/w342${d.poster_path}` : null,
            cast: (d.credits?.cast ?? []).slice(0, 8).map((c) => ({
              name: c.name ?? null,
              character: c.character ?? null,
              photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null,
              // TMDB has no character image at all — stated, not omitted. This
              // list feeds the ABOUT tab's Cast row (performers, correct) and
              // the favourite poll only when TheTVDB has nothing for the film.
              charPhoto: null,
            })),
            providers: [],
          });
        setLiveProviders(watchOptions(d['watch/providers']?.results?.[watchRegion()]));
        const vids = (d.videos?.results ?? []).filter((x) => x.site === 'YouTube' && x.key);
        const pick = vids.find((x) => x.type === 'Trailer' && x.official) ?? vids.find((x) => x.type === 'Trailer') ?? vids[0];
        if (pick?.key) setTrailer(pick.key);
        return fetchFranchise(tmdbId, d.belongs_to_collection ?? null);
      })
      // the film request failed: the franchise may still be cached or askable
      .catch(() => fetchFranchise(tmdbId))
      .then((f) => {
        if (live && f !== undefined) setFran(f);
      });
    // read here, in the effect, not in render: React Compiler (see CLAUDE.md)
    const plotLang = plotTmdbCode();
    if (plotLang) {
      tmdb<{ overview?: string }>(`/movie/${tmdbId}?language=${plotLang}`)
        .then((d) => live && setLocalPlot(firstPlot(d.overview)))
        .catch(() => {});
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tmdbId]);

  // The film's TheTVDB record — one fetch, one cache (`tvdbMovieDetail:{id}`
  // in the meta table), two jobs:
  //
  //  1. ALWAYS, whenever there is a tvdbId: its cast, into `tvdbCast`, for the
  //     favourite poll. TheTVDB is the only database that carries a picture of
  //     the CHARACTER; TMDB has literally no such field, so a poll built from
  //     TMDB shows the performer as they look today (and, for animation, the
  //     voice actor). This used to be skipped the instant a film had a tmdbId,
  //     which is most of the library — hence the wrong faces.
  //  2. Only when TMDB has no match at all: the rest of the record — runtime,
  //     genres, release date, overview, artwork — folded into `mm` via the same
  //     `remote` state the TMDB effect above uses. A film WITH a TMDB match
  //     keeps TMDB's detail exactly as before; only the poll's cast changes.
  useEffect(() => {
    if (!tvdbId) return;
    let cancelled = false;
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { tvdbMovieDetail } = require('@/tvdb') as typeof import('@/tvdb');
      const d = await tvdbMovieDetail(tvdbId);
      if (cancelled || !d) return;
      setTvdbCast(d.cast ?? []);
      if (tmdbId) return; // TMDB already supplies everything below
      setRemote({
        runtime: d.runtime,
        genres: d.genres,
        release: d.release,
        overview: d.overview,
        // TheTVDB's `score` is a popularity count, not a 0-10 rating, and it
        // carries no streaming providers at all — same gap TMDB fills for
        // shows (see fetchTvdbStructure's `rating: 0` and TMDB_GAP_KEYS).
        rating: 0,
        votes: 0,
        backdrop: d.backdrop ?? d.poster,
        poster: d.poster,
        cast: d.cast,
        providers: [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [tmdbId, tvdbId]);

  // Fallback for movies TMDB can't match AND with no TheTVDB id either (a
  // bare imported title): find it on TheTVDB by name and fill in the poster +
  // year + runtime so it stops showing blank. A film with a known tvdbId
  // skips this — the effect above already fetches its real detail directly,
  // which this name-guess can only ever approximate.
  //
  // Runs for two different situations:
  //  - a LIBRARY row with no poster yet → looked up by the db name/year, and
  //    the result is persisted (setMoviePoster) same as before.
  //  - a PREVIEW (nothing in the library at all) → looked up by the route's
  //    name/year instead, since there is no db row to read them from, and the
  //    result is held only in `preview` state. Nothing gets written to the db
  //    for a film the user hasn't added — a preview must not create rows.
  useEffect(() => {
    if (tmdbId) return; // TMDB already has (or will have) everything
    if (tvdbId) return; // the effect above already fetches real detail by id
    // RUNS FOR A MISSING ID, NOT ONLY A MISSING POSTER. This used to stop as
    // soon as the row had artwork — and the branch below stored the artwork
    // while throwing the id away, so a film ended up with a poster, a year and
    // a runtime from TheTVDB and no identity, permanently: the guard that let
    // it heal was the same one the artwork had just satisfied. That is the
    // "we couldn't identify this movie" banner sitting on top of the movie.
    if (dbMovie && dbMovie.poster && dbMovie.tvdbId) return;
    const lookupName = dbMovie?.name ?? name;
    if (!lookupName) return;
    const lookupYear = dbMovie ? dbMovie.year : routeYear;
    let cancelled = false;
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { tvdbFindMovie } = require('@/tvdb') as typeof import('@/tvdb');
      const hit = await tvdbFindMovie(lookupName, lookupYear);
      if (cancelled || !hit?.image || hit.image.includes('/images/missing/')) return;
      if (dbMovie) {
        // runtime from TheTVDB is minutes; this column stores seconds
        if (!dbMovie.poster) {
          setMoviePoster(dbMovie.name, hit.image, hit.runtime != null ? hit.runtime * 60 : null);
        }
        // THE ID, WHICH IS THE POINT. `tvdbFindMovie` only answers on an
        // unambiguous match, so this is an identification and not a guess —
        // the same standard the launch matcher holds itself to. Storing it
        // heals every row already in the library that was written before this,
        // one open at a time, with nothing to tap.
        if (!dbMovie.tvdbId) setMovieTvdbId(dbMovie.name, hit.tvdbId);
        refresh(); // re-reads dbMovie → poster and identity now show
      } else {
        setPreview(hit);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tmdbId, tvdbId, dbMovie?.name, dbMovie?.poster, dbMovie?.tvdbId, name, routeYear]);

  const { gesture, headerGesture, animatedStyle, onScroll, onScrollBeginDrag, onScrollSettled, setAtTop } = useSwipeDown({ native: true, off: pane != null });
  // The show page's collapsing banner, on films too: scrolling shrinks the
  // backdrop to a bar under the close/⋯ and fades the title out with it.
  const FULLH = insets.top + 230;
  const BARH = insets.top + 54;
  // As on the show page (17 Dec): the banner shrinks by exactly what the finger
  // scrolls and `glue` holds the content against its bottom edge meanwhile, so
  // banner, tabs and content move as one piece; the offset is read on the UI
  // thread so the banner never trails the content.
  const COLLAPSE = FULLH - BARH;
  const scrollY = useSharedValue(0);
  const pageRef = useAnimatedRef();
  useScrollOffset(pageRef, scrollY);
  const glue = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.min(Math.max(scrollY.value, 0), COLLAPSE) }],
  }));
  // The banner shook at the bottom of a page with less than COLLAPSE of scroll
  // room: collapsing grows the scroll view, iOS pulls the offset back, the
  // banner reopens a little, round again (Wolfwalkers, 4 Dec). The scroll view
  // is never taller than the window, so window + COLLAPSE always leaves at
  // least COLLAPSE to scroll and the collapse can always finish — as on More,
  // which is always long enough.
  const minContent = useWindowDimensions().height + COLLAPSE;
  const bannerStyle = useAnimatedStyle(() => ({
    height: interpolate(scrollY.value, [0, COLLAPSE], [FULLH, BARH], Extrapolation.CLAMP),
  }));
  const metaFade = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE * 0.55], [1, 0], Extrapolation.CLAMP),
  }));
  const onContentScroll = (e: Parameters<typeof onScroll>[0]) => {
    onScroll(e);
  };
  const onContentScrollSettled = (e: Parameters<typeof onScroll>[0]) => {
    onScrollSettled(e);
  };
  // on a wide screen this screen sits beside the list instead of covering it
  const paneStyle = useDetailPaneStyle();
  // Opened wide (iPhone Duo), the film's thread sits beside the page.
  const split = useCommentsSplit();
  const panRef = useRef<GestureType | undefined>(undefined);
  const pan = useMemo(() => gesture.withRef(panRef), [gesture]);

  const [inDb, setInDb] = useState(dbMovie != null);
  // watched movies open straight on More (your votes); unwatched on About
  const [tab, setTab] = useState<(typeof TABS)[number]>(dbMovie?.watchedAt != null ? 'More' : 'About');
  const [watched, setWatched] = useState(dbMovie?.watchedAt != null);
  const [watchedAt, setWatchedAt] = useState<string | null>(dbMovie?.watchedAt ?? null);
  const [rewatches, setRewatches] = useState<number>(dbMovie?.rewatchCount ?? 0);
  // every viewing, listed on a tap of the date or the ×N; read in the tap, never in render (React Compiler)
  const [rwDates, setRwDates] = useState<string[] | null>(null);
  // OUT OF TEN since 2.0.0 (7 = three and a half stars) — the column's own
  // scale, so nothing converts on the way in or out. See `star-rating.ts`.
  const [stars, setStars] = useState<number | null>(dbMovie?.stars ?? null);
  // the half star under a sliding finger, printed beside the question
  const [starPreview, setStarPreview] = useState<number | null>(null);

  const [emotions, setEmotions] = useState<Set<number>>(new Set(dbMovie ? getMovieEmotions(dbMovie.name) : []));

  // REVEALED BY YOUR OWN VOTE — see the note on the episode screen. Showing
  // the room's answer before asking yours both pre-empts the question and
  // biases it, and gating on local state is what makes the reveal land on the
  // same frame as the tap instead of after the round trip.
  const voted = stars != null || emotions.size > 0;
  // CALCULATE, THEN SHOW — see the note on the episode screen. Hidden while
  // the vote is in the air, so the reader never sees the pre-vote figure.
  const settling = useVoteSettling('title', communityKey);
  // PER HALF, and only on the FIRST vote of each half — see the episode
  // screen. A later change leaves the number up and lets it change in place.
  const [hadScore, setHadScore] = useState(() => dbMovie?.stars != null);
  const [hadEmotions, setHadEmotions] = useState(() => (dbMovie ? getMovieEmotions(dbMovie.name).length > 0 : false));
  // Settled once on this visit counts too — see the episode screen.
  if (!hadScore && stars != null && !settling.score) setHadScore(true);
  if (!hadEmotions && emotions.size > 0 && !settling.emotions) setHadEmotions(true);
  const holdStars = settling.score && !hadScore;
  const holdEmotions = settling.emotions && !hadEmotions;
  const starPct =
    voted && !holdStars && agg && agg.vote_count > 0 ? starPercents(agg.score_counts, agg.vote_count, true) : null;
  // which labelled star is "yours" in the legend: a 3.5 stands under the fourth,
  // as its share does in `starPercents`
  const myStar = stars != null ? (wholeStars(stars) ?? 0) - 1 : null;
  const emoPct = voted && !holdEmotions && agg ? emotionPercents(agg.emotion_counts) : {};
  const [interest, setInterest] = useState<number | null>(null);
  /* Films are keyed by name here, as everywhere else on this screen. Read on
     focus, never in render — see the note on the show screen. */
  useFocusEffect(
    useCallback(() => {
      setInterest(getInterest('movie', name));
    }, [name]),
  );

  const pickInterest = (i: number) => {
    const next = interest === i ? null : i;
    setInterest(next);
    saveInterest('movie', name, next);
  };
  const [menu, setMenu] = useState<SheetAction[] | null>(null);

  // the ⋯ menu — TV Time-style bottom sheet, matching the show screen
  /*
   * THE MENU WORKS ON A FILM THAT IS NOT IN THE LIBRARY YET.
   *
   * It used to open with `if (!dbMovie) return;` -- and a film PREVIEWED from
   * search has no row, which is most of what this screen gets opened for. So
   * the button was drawn at full strength on a screen where pressing it could
   * never do anything. Reported as "I cannot press the three dots". It was
   * pressed. There was nothing on the other side.
   *
   * Hiding the button was the wrong repair: it answers a dead control by
   * removing a control. Every action here needs a ROW, but this screen already
   * knows how to make one -- `ensureInDb()` is what the ADD MOVIE bar and
   * "mark as watched" both call, and it saves the poster and year this screen
   * went to the trouble of finding. So each action creates the row on its way
   * through, exactly as marking something watched from a preview already does.
   * Favouriting a film you have not added, or putting it on a list, plainly
   * means adding it.
   *
   * Remove is the one that cannot: there is nothing to remove until there is a
   * row, so it only appears when there is one.
   */
  /** The ⋯ actions: one list, shown as Apple's native menu (into the Duo's strip). */
  const movieActions = (): SheetAction[] => {
    const favorited = !!dbMovie?.favorited;
    const actions: SheetAction[] = [
      {
        icon: favorited ? 'heart-dislike-outline' : 'heart-outline',
        text: favorited ? t('media.actions.removeFavorite') : t('media.actions.addFavorite'),
        onPress: () => {
          setMovieFavorite(ensureInDb(), !favorited);
          refresh();
        },
      },
      {
        icon: 'list-outline',
        text: t('media.actions.addToList'),
        onPress: () => router.push(`/add-to-list?type=movie&name=${encodeURIComponent(ensureInDb())}`),
      },
      // ADD TO SHARED LIST (2.4.3): the same picker, its shared lists only. Joined members only.
      ...(joined
        ? [
            {
              icon: 'people-outline' as const,
              text: t('shared.addToSharedMenu'),
              onPress: () => router.push(`/add-to-list?type=movie&name=${encodeURIComponent(ensureInDb())}&shared=1`),
            },
          ]
        : []),
      {
        icon: 'share-outline',
        text: t('media.actions.share'),
        /* THE ONE ACTION THAT MUST NOT ADD THE FILM. Favouriting or listing
           something plainly means adding it; showing it to a friend does not,
           and a share that silently put the film on your watchlist is how a
           watchlist stops meaning anything. The card handles a film with no
           row -- it simply draws no badge -- so the poster rides along
           instead, since the row it would have read is the reason it has one. */
        onPress: () =>
          router.push(
            (`/share-card?type=movie&name=${encodeURIComponent(currentDbName())}` +
              (dbMovie ? '' : `&poster=${encodeURIComponent(displayPoster ?? '')}`)) as never,
          ),
      },
      // ARTWORK, the same offer a show has had since 1.1. A film's poster is
      // whichever one TheTVDB or TMDB ranked highest, which is often not the
      // one somebody remembers the film by — and for a film with several
      // releases it can be the wrong language entirely.
      {
        icon: 'image-outline',
        text: t('media.actions.customizeArtwork'),
        onPress: () =>
          router.push(
            `/poster-picker?movie=${encodeURIComponent(ensureInDb())}&tvdbId=${tvdbId ?? ''}&tmdbId=${tmdbId ?? ''}` as never,
          ),
      },
      // the banner only nags while the movie is UNmatched; once it is matched
      // the offer to re-match lives here, where an offer belongs
      {
        icon: 'link-outline',
        text: matchState === 'tmdb' ? t('media.actions.changeMatch') : t('movie.matchToDatabase'),
        onPress: () => router.push(`/fix-match?name=${encodeURIComponent(name ?? title)}`),
      },
    ];
    // Nothing to remove until there is something to remove.
    if (dbMovie) {
      const rowName = dbMovie.name;
      actions.push({
        icon: 'trash-outline',
        text: t('media.actions.removeFromLibrary'),
        destructive: true,
        onPress: () =>
          Alert.alert(
            t('media.removeConfirmTitle', { title }),
            t('movie.removeConfirmBody'),
            [
              { text: t('common.remove'), style: 'destructive', onPress: () => { deleteMovie(rowName); detail.leave(); } },
              { text: t('common.cancel'), style: 'cancel' },
            ],
          ),
      });
    }
    return actions;
  };
  const [watchedOn, setWatchedOn] = useState<number | null>(() => {
    const i = WATCH_TILES.findIndex((wt) => wt.name === dbMovie?.watchedOn);
    return i >= 0 ? i : null;
  });

  // Returns the name of the row this screen actually means, right now — not
  // necessarily `title`. When the movie wasn't in the library yet,
  // `addMovieToWatchlist` may disambiguate it under a different stored name
  // (a same-titled row already exists with a different real tmdbId), and
  // `title` won't reflect that until the next render. Every write below
  // reads this return value (or calls `currentDbName()`) instead of `title`,
  // so a "mark as watched" that follows immediately in the same tick can't
  // land on the wrong row.
  const ensureInDb = (): string => {
    if (inDb) return currentDbName();
    // whatever the screen is showing right now (TMDB, TheTVDB preview, or a
    // route hint) is what gets saved — adding from a preview must not throw
    // away the poster/year this screen went to the trouble of finding
    const releaseYear = (mm?.release ?? '').slice(0, 4) || null;
    addMovieToWatchlist(
      title,
      (remote?.poster ?? displayPoster ?? null) as string | null,
      releaseYear ?? displayYear,
      tmdbId,
      tvdbId,
    );
    setInDb(true);
    return currentDbName();
  };
  const addToWatchlist = () => {
    ensureInDb();
  };

  const markWatchedNow = () => {
    const resolvedName = ensureInDb();
    setWatched(true);
    setWatchedAt(new Date().toISOString());
    /*
     * AND SHOW THE HALF THAT JUST BECAME AVAILABLE.
     *
     * Opening a film already watched lands on More -- the screen knows that
     * is where a watched film's own page is -- but marking one watched left
     * the reader on About, looking at a synopsis and a cast list they had
     * just finished needing. Everything the tick unlocks is on the other tab:
     * the stars, the feelings, the rewatch count, the community percentages
     * that `requireWatched` exists to gate.
     *
     * Same rule as the initial tab, applied at the moment the condition
     * becomes true instead of only when the screen opens.
     */
    setTab('More');
    try {
      setMovieWatched(resolvedName, true);
    } catch {}
    // Its runtime, now: the backfill otherwise waits for the next launch, and
    // until then Stats counts this film as ~100 minutes (Play review, 13 Dec).
    void fillMovieRuntimes();
  };
  const toggleWatched = () => {
    if (!watched) {
      markWatchedNow();
      return;
    }
    // same as episodes: the check on a watched movie opens Mark as…
    // THE ROW KEY, NOT THE TITLE (2.4.6): every Mark as… write matches
    // `name`/`originalName`, and `title` is the display name — "الشريط" for a
    // row stored under its imported title — so a changed date matched nothing.
    router.push(`/mark-as?movie=${encodeURIComponent(currentDbName())}`);
  };

  // votes require the movie to be watched first, like the real app
  const requireWatched = (apply: () => void) => {
    if (watched) {
      apply();
      return;
    }
    Alert.alert(t('movie.requireWatchedTitle'), t('movie.requireWatchedBody'), [
      {
        text: t('movie.markAsWatched'),
        onPress: () => {
          markWatchedNow();
          apply();
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  /**
   * Films had no community vote at all until now: Phase 3 wired only the
   * episode screen, so every star given to a film went no further than this
   * phone and the percentages stayed empty forever.
   *
   * A film is addressed the same way its comments are — `title` + the shared
   * slug|year key — because `movies.name` is the local primary key and a tvdbId
   * is nullable. Getting this wrong forks the thread; `targetKey` is the one
   * rule both sides agree on.
   *
   * Called with the values being written rather than the state variables: both
   * setters are asynchronous, so reading state here sends the previous vote.
   *
   * EVERY SELECTED FEELING GOES, not the lowest-indexed one. This used to walk
   * the twelve tiles and break on the first match, so a film marked SHOCKED and
   * THRILLED sent `shocked` and threw `thrilled` away before it left the phone —
   * which is why the community row read "SHOCKED 100%" with nothing under the
   * other tile. `emotions` is the WHOLE current selection and the server
   * replaces its stored set with it, so an un-tapped face is a deletion and a
   * re-sent identical set is a no-op.
   *
   * The key is re-derived HERE rather than read off the render, for the same
   * reason `currentDbName()` exists: `ensureInDb` may have just created (or
   * disambiguated) the row in this very tick.
   */
  const tellCommunity = (
    nextStars: number | null,
    nextEmotions: ReadonlySet<number>,
    changed?: 'score' | 'emotions',
  ) => {
    postRating({
      source: 'title',
      key: currentCommunityKey(),
      season: null,
      episode: null,
      // already out of ten — the server's scale — half stars included
      score: nextStars,
      emotions: emotionNames(nextEmotions),
      changed,
      // So the server can label this key. See `RatingPost.title`.
      title,
    });
  };

  /*
   * Every way a rating changes ends here: a tap, a slide, a screen reader's
   * swipe. `next` is out of ten, or null to take it back.
   *
   * Undoing writes NULL rather than a zero, for the readers `clearMovieStars`
   * names: unrated and rated-zero are different facts and the stats, the
   * export and every average tell them apart.
   */
  const setRating = (next: number | null) =>
    requireWatched(() => {
      setStars(next);
      try {
        const name = currentDbName();
        if (next == null) clearMovieStars(name);
        else setMovieStars(name, next);
      } catch {}
      tellCommunity(next, emotions, 'score');
    });
  /*
   * THE SAME STAR AGAIN TAKES IT BACK.
   *
   * The episode screen has done this since 11 Sep; this screen never did,
   * so a film was the one thing in the app you could rate and not unrate.
   * Every other control here toggles -- the feelings do, the favourite
   * does, the character does -- and somebody who taps four by accident had
   * no way back except to choose a score they do not mean.
   *
   * A TAP IS STILL A WHOLE STAR (2.0.0): tapping the fourth star on a 3.5
   * makes it a 4, and only tapping the fourth on a 4 takes it back. Halves
   * come from a slide, never from where a fingertip happened to land.
   */
  const rate = (i: number) => {
    const whole = ratingForTap(i);
    setRating(stars === whole ? null : whole);
  };
  const feel = (i: number) =>
    requireWatched(() => {
      const next = new Set(emotions);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      setEmotions(next);
      try {
        toggleMovieEmotion(currentDbName(), i);
      } catch {}
      tellCommunity(stars, next, 'emotions');
    });

  /**
   * The film's favourite. Until now this row was a static strip of faces with
   * no `onPress` at all: the question was asked, tapping did nothing, and the
   * only rows the local table ever held came from the TV Time archive.
   *
   * Same shape as `feel` — behind `requireWatched`, written locally first,
   * read back rather than assumed, and told to the community afterwards. The
   * name is re-derived through `currentDbName()` because marking the film
   * watched may have just created (or disambiguated) the row.
   */
  const pickCharacter = (character: string) => {
    return requireWatched(() => {
      tapSelection();
      const key = currentDbName();
      try {
        setMovieCharacterVote(key, character);
      } catch {
        // A failed write leaves the row as it was, and the read below reports
        // that truthfully rather than lighting a tile nothing is behind.
      }
      const now = getMovieCharacterVote(key)?.name ?? null;
      setFavChar(now);
      // Both directions reach the server, or the bar and the highlight disagree
      // the next time this film is opened.
      const communityKey = currentCommunityKey();
      if (now) {
        postCharacterVote({ source: 'title', key: communityKey, character: now, season: null, episode: null, title });
      } else {
        clearCharacterVote('title', communityKey);
      }
    });
  };

  /**
   * ONE comments destination, not two.
   *
   * The archive screen and the community thread hold the SAME comments — the
   * archive is simply the ones this phone imported, and seeding puts them on
   * the server. Offering both, as this screen and the show screen did, asked
   * the user to understand a distinction that is ours and not theirs, and the
   * pill led to the read-only one, which is why a film looked like a place you
   * could not comment.
   *
   * So: joined → the thread, which already contains the archive and can be
   * written to. Not joined → the archive, because that user has no server and
   * must not acquire one by tapping Comments.
   */
  const goComments = () => {
    if (joined) {
      router.push(
        // The film's TVDB id rides along for the shared board (CommsUni), which
        // addresses films by it; the thread itself stays keyed by title.
        `/thread?source=title&key=${encodeURIComponent(currentCommunityKey())}&title=${encodeURIComponent(title)}${tvdbId ? `&tvdbMovie=${tvdbId}` : ''}`,
      );
      return;
    }
    // Filtered and written by the row key (the archive's entity), labelled
    // with the title the reader can read.
    router.push(`/comments?title=${encodeURIComponent(currentDbName())}&label=${encodeURIComponent(title)}`);
  };
  const openComments = () => {
    if (watched) {
      goComments();
      return;
    }
    Alert.alert(t('movie.spoilersTitle'), t('movie.spoilersBody'), [
      { text: t('movie.displayAnyway'), onPress: goComments },
      {
        text: t('movie.watchedThisMovie'),
        onPress: () => {
          markWatchedNow();
          goComments();
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  // Which cast tile is asking TheTVDB for its performer — see the Cast row.
  const [lookingUp, setLookingUp] = useState<number | null>(null);
  const openPersonByName = async (personName: string, i: number) => {
    setLookingUp(i);
    let id: number | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { tvdbPersonByName } = require('@/tvdb') as typeof import('@/tvdb');
      id = await tvdbPersonByName(personName);
    } catch {
      // offline or no key: the same answer as "not found", which is honest enough
    }
    setLookingUp(null);
    if (id) router.push(`/person/${id}?name=${encodeURIComponent(personName)}`);
    else Alert.alert(personName, t('movie.personNotFound'));
  };

  const rating5 = mm?.rating ? mm.rating / 2 : null;
  const filled = rating5 ? Math.round(rating5) : 0;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ flex: 1, backgroundColor: colors.bg }, animatedStyle, paneStyle, split && splitRow]}>
        <SplitPage split={split}>
        {/* Native, transparent over the backdrop: close and ⋯ go into the iPhone Duo's strip. */}
        <PaneBar actions={movieActions()} />
        {!pane && (
        <ScreenOptions
          options={{
            headerShown: true,
            headerTransparent: true,
            title: '',
            headerTintColor: colors.onArt,
            ...headerItems({ left: [closeItem()], right: [moreMenuItem(movieActions())] }),
          }}
        />
        )}
        {/* The backdrop runs under the status bar, so its glyphs follow the
            artwork rather than the page — dark-on-dark otherwise. */}
        <StatusBarOnCover />
        {/* banner: backdrop with title + runtime · genres overlaid, like the real app */}
        <GestureDetector gesture={headerGesture}>
          <Animated.View style={[styles.backdrop, bannerStyle]}>
            {displayPoster && (
              <>
                <Image
                  source={{ uri: displayPoster }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="disk"
                />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.30)' }]} />
              </>
            )}
            {/* The season's bats or snow, once, as the page opens. */}
            {season && (
              <>
                <SeasonEffect emoji={season.effect} width={winW} height={insets.top + 230} playing repeatMs={0} count={6} />
              </>
            )}
            {/* Where the drawn close/⋯ row was: the native header sits over it now. */}
            <View style={{ height: insets.top + 4 + 26 }} />
            <Animated.View style={[styles.backdropMeta, metaFade]}>
              <View style={{ flex: 1 }}>
                {/* shrinks instead of truncating — same reason as the show
                    header, and long film titles hit it just as hard */}
                <Text selectable style={styles.title} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65} accessibilityRole="header">
                  {title}
                </Text>
                <Text style={styles.subtitle}>
                  {[runtimeLabel(displayRuntime), mm?.genres?.map(genreText).join(', ')].filter(Boolean).join(' • ') || t('movie.genericLabel')}
                </Text>
              </View>
              {/* always rendered so favoriting never reflows/squeezes the title */}
              <View style={[styles.favBadge, !dbMovie?.favorited && { opacity: 0 }]}>
                <Ionicons name="heart" size={20} color="#fff" />
              </View>
            </Animated.View>
          </Animated.View>
        </GestureDetector>

        {/* release date · watch state · check */}
        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={16} color={colors.dim} />
          {/* The calendar and the eye say which date is which, and icons are
              not read — so each date says it in words. */}
          <Text style={styles.metaText} accessibilityLabel={mm?.release ? t('a11y.released', { date: shortDate(mm.release) }) : undefined}>
            {mm?.release ? shortDate(mm.release) : (displayYear ?? '—')}
          </Text>
          <Pressable
            disabled={rewatches === 0}
            onPress={() => {
              tapSelection();
              setRwDates((open) => (open ? null : getMovieRewatchDates(dbMovie?.name ?? name ?? '')));
            }}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="eye-outline" size={17} color={colors.dim} style={{ marginStart: 10 }} />
            <Text style={styles.metaText} accessibilityLabel={watchedAt ? t('show.watchedOnDate', { date: shortDate(watchedAt) }) : undefined}>
              {watchedAt ? shortDate(watchedAt) : t('media.notWatched')}
            </Text>
            {rewatches > 0 && (
              <Text style={[styles.metaText, { color: colors.yellow }]} accessibilityLabel={t('a11y.rewatches', { count: rewatches })}>
                {`↻ ×${rewatches}`}
              </Text>
            )}
          </Pressable>

          <View style={{ marginStart: 'auto' }}>
            <CheckCircle watched={watched} onPress={toggleWatched} size={42} opensMarkAs what={title} />
          </View>
        </View>

        {rwDates && (
          <View style={styles.rwList}>
            {watchedAt && <Text style={styles.metaText}>{shortDate(watchedAt)}</Text>}
            {rwDates.map((d, i) => (
              <Text key={i} style={[styles.metaText, { color: colors.yellow }]}>{`↻ ${shortDate(d)}`}</Text>
            ))}
            {rewatches > rwDates.length && <Text style={[styles.metaText, { color: colors.faint }]}>{`↻ ×${rewatches - rwDates.length} · ${t('movie.rewatchUndated')}`}</Text>}
          </View>
        )}

        {/* WHEN IT WENT ON THE LIST, which the database has always known and
            the app never said. `addedAt` is written by the importer and by
            every in-app add, and was read by exactly one thing: the "last
            added" sort. So the question it can answer -- how long has this
            been sitting here -- was the one nobody could ask.

            SHOWN WHETHER OR NOT IT IS WATCHED, which was wrong the first time.
            The reasoning for hiding it after a watch was that the date beside
            the eye is the one that matters -- but the interesting fact is the
            GAP. "Sat in my watchlist for three years" is a sentence that only
            exists once both dates do, and hiding one of them is hiding the
            story.

            Its own line rather than a third entry in the row above: two dates
            and a 42pt check already fill that row on a narrow phone. */}
        {!!dbMovie?.addedAt && (
          <Text style={styles.addedNote}>{t('media.addedOn', { date: shortDate(dbMovie.addedAt) })}</Text>
        )}

        {/* Only an UNMATCHED movie gets a banner, because only then is there
            something to do. A match that has been made is not a standing task:
            picking a TheTVDB entry used to leave this bar in place, unchanged,
            which read as the tap having failed. Re-matching now lives in the
            ⋯ menu. */}
        {inDb && matchState === 'unmatched' && (
          <Pressable
            style={styles.fixMatch}
            accessibilityRole="button"
            onPress={() => router.push(`/fix-match?name=${encodeURIComponent(name ?? title)}`)}>
            <Ionicons name="link-outline" size={20} color={colors.onYellow} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.fixMatchTitle}>{t('movie.fixMatchTitle')}</Text>
              <Text style={styles.fixMatchSub}>{t('movie.fixMatchSub')}</Text>
            </View>
            <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.onYellow} />
          </Pressable>
        )}

        <TopTabs
          tabs={TABS}
          labels={{ About: t('movie.tabs.about'), More: t('movie.tabs.more') }}
          active={tab}
          onChange={(nextTab) => {
            setTab(nextTab);
            setAtTop(true);
            scrollY.value = 0;
          }}
        />

        <View style={{ flex: 1 }}>
          <PageScroll ref={pageRef} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: (tab === 'More' ? 96 : 30) + COLLAPSE + (inDb ? 0 : 80), paddingTop: 12, minHeight: minContent }}
            simultaneousHandlers={panRef}
            onScroll={onContentScroll}
            onScrollBeginDrag={onScrollBeginDrag}
            onScrollEndDrag={onContentScrollSettled}
            onMomentumScrollEnd={onContentScrollSettled}
            scrollEventThrottle={32}
            bounces>
            <Animated.View style={glue}>
            {tab === 'About' ? (
              <>
                {franRows.length >= 2 && (
                  <>
                    <PosterBand
                      title={fran?.name || t('franchise.title')}
                      caption={t('franchise.progress', progress(franRows))}
                      cards={franRows.map((r) => {
                        const year = r.unreleased ? t('franchise.soon') : r.release.slice(0, 4);
                        return {
                          key: String(r.tmdbId),
                          title: r.title,
                          poster: r.poster ?? null,
                          sub: year,
                          tick: r.watched,
                          a11y: [r.title, year, r.watched ? t('a11y.watched') : null].filter(Boolean).join(', '),
                          onPress: () => {
                            tapSelection();
                            /* A film the library never held opens as a preview by
                               its TMDB id, the way a search result does. The id
                               also keeps a held film from resolving by name alone. */
                            router.push(movieRoute(r.libraryName ?? r.title, { tmdbId: r.tmdbId, poster: r.poster, year: r.release }) as never);
                          },
                        };
                      })}
                      footer={
                        nextUp(franRows) && (
                          <Text style={[styles.caption2, { paddingHorizontal: space.lg, paddingTop: 6 }]}>
                            {t('franchise.nextUp', { name: nextUp(franRows)!.title })}
                          </Text>
                        )
                      }
                    />
                    <View style={styles.divider} />
                  </>
                )}

                {/* IN YOUR SHARED LISTS (2.4.3): after the franchise, before where to watch. */}
                <SharedListsBand title={{ kind: 'film', name: dbMovie?.name ?? name ?? '' }} divider={<View style={styles.divider} />} />

                <View style={styles.rowBetween}>
                  <Text style={styles.h2} accessibilityRole="header">{t('media.whereToWatch')}</Text>
                  <Ionicons name="settings-outline" size={18} color={colors.dim} />
                </View>
                {providers.length ? (
                  // one line per kind, in the order watchOptions already sorts
                  // them (subscription first); the kind leads its line quietly
                  providerRows.map(([kind, names]) => (
                    <Text key={kind ?? 'any'} style={[styles.body, { paddingHorizontal: space.lg, marginTop: 2 }]}>
                      {kind ? <Text style={styles.providerKind}>{t(`watchKind.${kind}`)}  </Text> : null}
                      {names.join(' · ')}
                    </Text>
                  ))
                ) : (
                  <Text style={[styles.body, { paddingHorizontal: space.lg, marginTop: 2 }]}>{t('media.providersUnavailable')}</Text>
                )}
                <InMyLibrary film={tmdbId} style={[styles.body, { paddingHorizontal: space.lg, marginTop: 2 }]} kindStyle={styles.providerKind} />

                {/* Private, on this phone only — see components/note-row.tsx.
                    Keyed by the library name when there is a row, else the
                    route's, which is the name a row would be created under. */}
                <View style={[styles.divider, { marginTop: 18, marginBottom: 0 }]} />
                <NoteRow movie={dbMovie?.name ?? name} />

                {/* the interests poll only shows for movies in your library */}
                {inDb && (
                  <>
                    <View style={styles.divider} />
                    <Text style={styles.pollLabel} accessibilityRole="header">{t('movie.interestsPollLabel')}</Text>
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
                  </>
                )}

                <View style={styles.divider} />
                <Text style={[styles.h2, { paddingHorizontal: space.lg }]} accessibilityRole="header">{t('movie.movieInfoTitle')}</Text>
                {/* One sentence, as on the show screen: "T", "black star" ×5
                    and "3.5/5" were four stops for one rating. */}
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, marginTop: 8 }}
                  accessible
                  accessibilityLabel={[
                    rating5 ? t('a11y.tvdbRating', { score: fmtDecimal(rating5), max: 5 }) : t('a11y.tvdbUnrated'),
                    mm?.votes ? t('movie.ratingsCount', { count: countLabel(mm.votes) }) : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}>
                  <View style={styles.tBadge}>
                    <Text style={{ fontWeight: '800', color: colors.onYellow, fontSize: 13 }}>T</Text>
                  </View>
                  <Text style={{ color: colors.yellow, letterSpacing: ls(2) }}>
                    {'★'.repeat(filled)}
                    {'☆'.repeat(5 - filled)}
                  </Text>
                  <Text style={styles.caption2}>{`${rating5 ? fmtDecimal(rating5) : '—'}/${(5).toLocaleString(intlTag(currentLocale()))}`}</Text>
                  {mm?.votes ? <Text style={styles.caption2}> {t('movie.ratingsCount', { count: countLabel(mm.votes) })}</Text> : null}
                </View>
                {/* the only prose paragraph on this screen — capped so a
                    1366pt iPad doesn't render the synopsis as one enormous
                    line; everything else on this tab is a row/band */}
                <ContentColumn>
                  <Text style={[styles.body, { paddingHorizontal: space.lg, marginTop: 10 }]}>
                    {localPlot ?? mm?.overview ?? t('movie.noSynopsis')}
                  </Text>
                </ContentColumn>

                {trailer && (
                  <>
                    <View style={styles.divider} />
                    <Pressable
                      style={styles.trailerRow}
                      accessibilityRole="link"
                      onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${trailer}`)}>
                      <View style={styles.trailerThumb}>
                        <Image
                          source={{ uri: `https://img.youtube.com/vi/${trailer}/hqdefault.jpg` }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="disk"
                        />
                        <View style={styles.trailerPlay}>
                          <Ionicons name="play" size={16} color="#FFF" style={{ marginLeft: 2 }} />
                        </View>
                      </View>
                      <View>
                        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{t('movie.watchTrailer')}</Text>
                        <Text style={styles.caption2}>YouTube</Text>
                      </View>
                    </Pressable>
                  </>
                )}

                {crew.length > 0 && (
                  <>
                    <View style={styles.divider} />
                    {crew.map(({ role, people }) => (
                      <View key={role} style={styles.crewRow}>
                        <Text style={styles.crewRole}>{t(`crew.${role}`)}</Text>
                        <View style={styles.crewPeople}>
                          {people.map((p, i) => (
                            <Text key={p.id} accessibilityRole="button" style={styles.crewName} onPress={() => router.push(`/person/tmdb/${p.id}?role=${role}&name=${encodeURIComponent(p.name)}`)}>
                              {p.name}
                              {i < people.length - 1 ? ', ' : ''}
                            </Text>
                          ))}
                        </View>
                      </View>
                    ))}
                  </>
                )}

                {!!mm?.cast?.length && (
                  <>
                    <View style={styles.divider} />
                    <Text style={[styles.h2, { paddingHorizontal: space.lg, marginBottom: 12 }]} accessibilityRole="header">{t('media.castTitle')}</Text>
                    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: space.lg }}>
                      {mm.cast.map((c, i) => {
                        // TheTVDB's id when the film's own cast named the performer;
                        // otherwise a tap asks TheTVDB by name (2.4.6) — Arabic films
                        // often have no TheTVDB cast to map from. A tile with no name
                        // has nothing to ask about and stays plain.
                        const pid = ('personId' in c ? (c.personId as number | null | undefined) : null) ?? castPersonIds.get(castNameKey(c.name));
                        const canOpen = !!pid || !!c.name;
                        return (
                        // one stop per actor, "Margot Robbie, Barbie", as on the show screen
                        <Pressable
                          key={`${c.name}-${i}`}
                          style={{ width: 96, opacity: lookingUp === i ? 0.5 : 1 }}
                          disabled={!canOpen || lookingUp != null}
                          accessibilityRole={canOpen ? 'button' : undefined}
                          accessibilityLabel={[c.name, c.character].filter(Boolean).join(', ')}
                          onPress={() => {
                            if (pid) router.push(`/person/${pid}?name=${encodeURIComponent(c.name ?? '')}`);
                            else if (c.name) void openPersonByName(c.name, i);
                          }}>
                          <View style={styles.charCard}>
                            {c.photo ? (
                              <Image source={{ uri: c.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                            ) : (
                              <Ionicons name="person" size={30} color="#B9B9C0" />
                            )}
                          </View>
                          <Text style={styles.castName} numberOfLines={1}>
                            {c.name ?? ''}
                          </Text>
                          <Text style={styles.charName} numberOfLines={1}>
                            {(c.character ?? '').toUpperCase()}
                          </Text>
                        </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                )}
              </>
            ) : (
              <>
                <Text style={styles.pollLabel} accessibilityRole="header">{t('media.whereDidYouWatchPoll')}</Text>
                <View style={styles.provRow}>
                  {WATCH_TILES.map((tile, i) => (
                    <Pressable
                      key={tile.name}
                      style={{ alignItems: 'center', width: 82 }}
                      accessibilityRole="radio"
                      accessibilityLabel={t(tile.labelKey)}
                      accessibilityState={{ selected: watchedOn === i }}
                      onPress={() =>
                        requireWatched(() => {
                          const next = watchedOn === i ? null : i;
                          setWatchedOn(next);
                          try {
                            setMovieWatchedOn(currentDbName(), next == null ? null : WATCH_TILES[next].name);
                          } catch {}
                        })
                      }>
                      <View style={[styles.provTile, watchedOn === i && { borderWidth: 1.5, borderColor: colors.yellow }]}>
                        <Ionicons name={tile.icon} size={30} color={tile.tint} />
                      </View>
                      <Text style={styles.provLabel}>{t(tile.labelKey).toLocaleUpperCase(currentLocale())}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.divider} />
                <Text style={styles.pollLabel} accessibilityRole="header">
                  {t('movie.ratePollLabel')}
                  {/* the value, so a half star is read and not squinted at:
                      live under a sliding finger, then what was given */}
                  {(starPreview ?? stars) != null && <Text style={styles.ratingValue}>{`  ${starNumber(starPreview ?? stars ?? 0)}`}</Text>}
                </Text>
                {/* The community's average and its ›, under the question it
                    answers, as on the episode screen (14 Oct). Held back with
                    the percentages, until you have voted. */}
                {starPct != null && (
                  <View style={styles.communityLine}>
                    <CommunityRating counts={agg?.score_counts} mine={stars} />
                  </View>
                )}
                {/* stars in the box, names and figures under it — the same
                    treatment as the episode screen, from the same design.
                    Films only: a tap is a whole star, a slide gives halves. */}
                <HalfStarControl
                  value={stars}
                  size={30}
                  on={colors.brand}
                  off={colors.pillGrey}
                  style={styles.rateBox}
                  cellStyle={styles.starCell}
                  label={t('halfStars.label')}
                  valueText={stars == null ? t('halfStars.unrated') : t('halfStars.value', { value: starNumber(stars), max: 5 })}
                  onTap={rate}
                  onSlide={setRating}
                  onPreview={setStarPreview}
                />
                {/* said once or not at all — see the episode screen */}
                <View
                  style={styles.starLegend}
                  {...(starPct != null
                    ? { accessible: true, accessibilityLabel: STARS.map((k, i) => `${t(k)}, ${starPct[i] ?? 0}%`).join('; ') }
                    : a11yHidden())}>
                  {STARS.map((lblKey, i) => (
                    <View key={lblKey} style={styles.starCell}>
                      <Text style={[styles.starLabel, starPct != null && (i === myStar ? styles.starLabelMine : styles.starLabelOther)]}>
                        {t(lblKey)}
                      </Text>
                      {/* Always rendered, blank until there is a figure — see
                          the episode screen. A line that appears when the vote
                          settles would push the feelings grid down the screen
                          mid-read. */}
                      <Text style={[styles.starPct, i === myStar && styles.starPctMine]}>
                        {starPct != null ? `${starPct[i] ?? 0}%` : ' '}
                      </Text>
                      {/* a half says so in its column — see the episode screen */}
                      <Text style={styles.starHalf}>{i === myStar && stars != null && stars % 2 === 1 ? starNumber(stars) : ' '}</Text>
                    </View>
                  ))}
                </View>
                {/* ALWAYS SHOWN. A slide is invisible and a tap looks exactly like 1.7's
                    whole stars; it was once-only until the first slide, and the
                    developer asked for it to stay (14 Oct). */}
                <HalfStarHint color={colors.dim} />

                <View style={styles.divider} />
                <Text style={styles.pollLabel} accessibilityRole="header">{t('media.howDidYouFeelPoll')}</Text>
                <View style={styles.emoGrid}>
                  {EMOTIONS.map((e, i) => {
                    // `EMOTIONS` here is index-locked to COMMUNITY_EMOTIONS —
                    // the same lock `tellCommunity` above relies on to name the
                    // emotion it sends
                    const name = COMMUNITY_EMOTIONS[i];
                    const pct = name != null ? emoPct[name] : undefined;
                    return (
                      <Pressable
                        key={e.label}
                        style={[styles.emo, emotions.has(i) && { backgroundColor: colors.brand }]}
                        accessibilityRole="checkbox"
                        accessibilityLabel={pct != null ? `${t(e.label)}, ${pct}%` : t(e.label)}
                        accessibilityState={{ checked: emotions.has(i) }}
                        onPress={() => feel(i)}>
                        <Text style={{ fontSize: 24 }}>{e.face}</Text>
                        <Text style={[styles.emoLabel, emotions.has(i) && { color: colors.onBrand }]}>{t(e.label)}</Text>
                        <Text style={[styles.emoPct, emotions.has(i) && { color: colors.onBrand }]}>
                          {pct != null ? `${pct}%` : ' '}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {!!pollCast.length && (
                  <>
                    <View style={styles.divider} />
                    <Text style={styles.pollLabel} accessibilityRole="header">{t('media.whoWasFavoritePoll')}</Text>
                    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: space.lg }}>
                      {orderPollCast(pollCast, charPct).map((c, i) => {
                        const label = pollLabel(c);
                        // The character as they appear IN THE FILM, falling
                        // back to the performer for THIS entry alone — TheTVDB
                        // has art for most characters in a film but not all
                        // (Shawshank has Andy and Red, not Warden Norton), and
                        // one gap must not drag the whole row back to headshots.
                        const face = characterFace(c);
                        const picked = !!label && favChar === label;
                        // Once a favourite exists, everyone else steps back —
                        // the border alone reads as decoration on a row of
                        // bright faces, and the answer should be the only thing
                        // at full strength.
                        const dimmed = favChar != null && !picked;
                        return (
                          <Pressable
                            key={`${c.name}-${i}`}
                            style={[{ width: 96, alignItems: 'center' }, dimmed && styles.charDim]}
                            accessibilityRole="radio"
                            // The performer after the character: seven tiles read
                            // "Barbie" and nothing else, and could not be told apart.
                            accessibilityLabel={[label, c.character && c.name && c.name !== label ? c.name : null, charPct[label] != null ? `${charPct[label]}%` : null]
                              .filter(Boolean)
                              .join(', ')}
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
              </>
            )}
            </Animated.View>
          </PageScroll>

          {/* comments float over More, spoiler-guarded while unwatched */}
          {tab === 'More' && inDb && !split && (
            <Pressable style={[styles.commentsPill, { bottom: 20 + (process.env.EXPO_OS === 'android' ? insets.bottom : 0) }]} onPress={openComments} accessibilityRole="button">
              <Text style={styles.commentsText}>{t('media.commentsPill')}</Text>
              <Ionicons name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color="#FFF" />
            </Pressable>
          )}

          {/* untracked movies get the full-width add bar, like the real app */}
          {!inDb && (
            <Pressable style={[styles.addBar, { paddingBottom: insets.bottom + 14 }]} onPress={addToWatchlist} accessibilityRole="button">
              <Ionicons name="add" size={24} color={colors.onYellow} />
              <Text style={styles.addBarText}>{t('movie.addMovieButton')}</Text>
            </Pressable>
          )}
        </View>
        <ActionSheet visible={menu != null} title={title} actions={menu ?? []} onClose={() => setMenu(null)} />
        </SplitPage>
        <SideThread
          split={split}
          target={{ source: 'title', key: currentCommunityKey(), season: null, episode: null, title }}
          tvdbMovie={tvdbId}
          spoilerGate={!watched}
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  addedNote: { color: colors.faint, fontSize: 12.5, paddingHorizontal: space.lg, marginTop: -6, marginBottom: 6 },
  fixMatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.yellow,
    borderRadius: radius.card,
    marginHorizontal: space.lg,
    marginBottom: 14,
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
  backdropMeta: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: space.lg, paddingBottom: 14 },
  favBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  /* On the backdrop, with the meta line below it — the same as the show
     screen's, which was fixed and this was not. `onArt` is white in both
     themes because over an unknown image only one colour is ever safe. */
  title: { color: colors.onArt, fontSize: 24, fontWeight: '800' },
  subtitle: { color: colors.onArtDim, fontSize: 14.5, marginTop: 4 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.lg,
    paddingVertical: 11,
  },
  metaText: { color: colors.dim, fontSize: 14 },
  rwList: { paddingHorizontal: space.lg, paddingBottom: 10, gap: 4 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: 8,
  },
  // TV Time's section title: ~18pt, medium weight (17 Oct 2026).
  h2: { color: colors.text, fontSize: 18, fontWeight: '600' },
  body: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  providerKind: { color: colors.dim, fontSize: 12.5, fontWeight: '600' },
  caption2: { color: colors.dim, fontSize: 13.5 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 16 },
  pollLabel: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: ls(0.6),
    textAlign: 'center',
    marginBottom: 13,
  },
  // One wrapped row of chips, not six full-width buttons (8 Oct).
  interestRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: space.lg },
  interestBtn: { backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  interestText: { color: colors.text, fontSize: 13.5, fontWeight: '600' },
  tBadge: { backgroundColor: colors.yellow, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1 },
  provRow: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  provTile: {
    width: 82,
    height: 62,
    borderRadius: 8,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  provLabel: {
    color: colors.dim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: ls(0.5),
    textAlign: 'center',
    marginTop: 7,
  },
  rateBox: {
    backgroundColor: colors.panel,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '78%',
    alignSelf: 'center',
  },
  /** Shared by the star row and the legend under it so the two line up. */
  starCell: { flex: 1, alignItems: 'center', gap: 4 },
  starLegend: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    width: '78%',
    alignSelf: 'center',
    marginTop: 6,
  },
  starLabel: { color: colors.dim, fontSize: 9.5, fontWeight: '700', letterSpacing: ls(0.5) },
  starLabelMine: { color: colors.text, fontWeight: '800' },
  starLabelOther: { color: colors.faint },
  starPct: { color: colors.dim, fontSize: 11, fontWeight: '600' },
  starPctMine: { color: colors.text, fontWeight: '800' },
  starHalf: { color: colors.brand, fontSize: 10.5, fontWeight: '800' },
  communityLine: { alignItems: 'center', marginTop: 4, marginBottom: 10 },
  ratingValue: { color: colors.brand, fontWeight: '800' },
  emoPct: { color: colors.dim, fontSize: 9, fontWeight: '700' },
  emoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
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
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Selection shown exactly as the episode screen shows it, and as the emotion
  // tiles do: yellow.
  charPicked: { borderWidth: 2, borderColor: colors.yellow },
  // Dimmed, not hidden: the others stay legible and stay tappable, because
  // changing your mind is one tap and must not feel like undoing something.
  charDim: { opacity: 0.4 },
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
  castName: { color: colors.text, fontSize: 12.5, marginTop: 6 },
  charName: { color: colors.dim, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(0.6), marginTop: 3 },
  crewRow: { flexDirection: 'row', paddingHorizontal: space.lg, marginBottom: 12, gap: 10 },
  crewRole: { color: colors.faint, fontSize: 13.5, fontWeight: '700', width: 92 },
  crewPeople: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  crewName: { color: colors.blue, fontSize: 14, lineHeight: 20 },
  /** The community's share, rendered only when there is one — no zeroes. */
  charPct: { color: colors.dim, fontSize: 9, fontWeight: '700', marginTop: 2 },
  trailerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: space.lg },
  trailerThumb: {
    width: 118,
    height: 66,
    borderRadius: 8,
    backgroundColor: colors.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailerPlay: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: colors.onArt,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentsPill: {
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
});
