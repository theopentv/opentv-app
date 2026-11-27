import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { searchUsers, type UserSearchResult } from '@/community-profiles';
import { FollowChip, PersonRow } from '@/components/person-row';
import { Screen, TopTabs } from '@/components/ui';
import { clearSearchHistory, forgetSearch, getSearchHistory, rememberSearch } from '@/search-history';
import db, {
  addMovieToWatchlist,
  addShow,
  deleteMovie,
  deleteShow,
  getMeta,
  getMovie,
  libraryKeys,
  libraryMatch,
  setMovieFavorite,
  setShowFavorited,
  showWatchCount,
} from '@/db';
import { searchCatalog, tvdbIdFor, type CatalogItem } from '@/catalog';
import { showMeta } from '@/metadata';
import { useJoined } from '@/community-session';
import { tapLight } from '@/haptics';
import { alertNotOnTvdb } from '@/not-on-tvdb';
import { avatarUri } from '@/community-comments';
import { displayTitle, libraryKeyFor, movieRoute, movieYear, oneTickPerRow, recentShowNeedsResolve, type SearchHistoryEntry } from '@/pure';
import { colors, space, ls } from '@/theme';
import { a11yAction } from '@/a11y';
import { currentLocale, t } from '@/i18n';
import { oneAtATime } from '@/one-at-a-time';

const TABS = ['Shows & Movies', 'Users', 'Groups'] as const;
/*
 * WHAT A DEVICE THAT DECLINED THE COMMUNITY IS OFFERED.
 *
 * All three tabs were drawn for everybody, so a person who had said no to the
 * community was given a people search — and typing in it sent a query to our
 * server, which is exactly what the About screen promises never happens.
 * `searchUsers` now refuses at the boundary, but a tab that answers every
 * search with "nobody" is a worse bug than the one it replaced: it looks
 * broken, and it advertises a community to somebody who already declined it.
 *
 * So the tabs themselves are the offer, and the offer depends on the answer.
 */
const LOCAL_TABS = ['Shows & Movies'] as const;

type Result = {
  key: string;
  kind: 'show' | 'movie';
  name: string;
  poster: string | null;
  year: string | null;
  tmdbId: number | null;
  tvdbId: number | null; // known for library shows; resolved on add for TMDB ones
  inLibrary: boolean;
  /** What the row SAYS, for a library film: its name in the reader's language
   *  (`displayTitle`). `name` stays the key every action below uses. */
  title?: string;
};

// library matches first, then live TMDB results for everything else
function searchLibrary(q: string): Result[] {
  const like = `%${q}%`;
  const shows = db
    .getAllSync<{ tvdbId: number; name: string; posterUrl: string | null; tmdbId: number | null }>(
      'SELECT tvdbId, name, posterUrl, tmdbId FROM shows WHERE name LIKE ? LIMIT 10',
      [like],
    )
    .map((s) => ({
      key: `lib-s-${s.tvdbId}`,
      kind: 'show' as const,
      name: s.name,
      poster: s.posterUrl,
      // From the cached metadata: a library row with no year never matched a
      // catalogue row by name+year, and a show could be listed twice (11 Nov).
      year: showMeta(s.tvdbId)?.year ?? null,
      // 0 is "matched on TheTVDB, no TMDB id" — not an id to match on.
      // The column, else the link learned on add, else the cached metadata's.
      tmdbId: s.tmdbId || Number(getMeta(`showTmdbHint:${s.tvdbId}`)) || showMeta(s.tvdbId)?.tmdbId || null,
      tvdbId: s.tvdbId,
      inLibrary: true,
    }));
  /*
   * THE OTHER NAMES COUNT TOO.
   *
   * A library imported from TV Time holds ONE title per film, and often not in
   * the language of the person searching: one real library stores "La Tortue
   * rouge", so typing "The Red Turtle" found nothing at all and the film looked
   * missing. `alt-titles.ts` fills `altTitles` with the English, original and
   * local names, and matching them here is what makes the search find a film by
   * the name its owner actually knows.
   *
   * LIKE over the stored JSON rather than a join: the column holds three short
   * strings, the table is a few hundred rows, and a false positive from a name
   * appearing inside the JSON punctuation is not possible for any query a
   * person would type.
   */
  const movies = db
    .getAllSync<{ name: string; poster: string | null; year: string | null; tmdbId: number | null; altTitles: string | null }>(
      'SELECT name, poster, year, tmdbId, altTitles FROM movies WHERE name LIKE ? OR altTitles LIKE ? LIMIT 10',
      [like, like],
    )
    .map((m) => ({
      key: `lib-m-${m.name}`,
      kind: 'movie' as const,
      name: m.name,
      title: displayTitle(m.name, m.altTitles, currentLocale()),
      poster: m.poster,
      year: m.year,
      tmdbId: m.tmdbId,
      tvdbId: null,
      inLibrary: true,
    }));
  return [...shows, ...movies];
}

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<SearchHistoryEntry[]>(getSearchHistory);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Shows & Movies');
  /* Drives which tabs exist at all — see LOCAL_TABS. Reactive rather than read
     once, so joining from another screen puts them there without a remount. */
  const joined = useJoined();
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  // bump on focus so returning from a detail screen (where the item may have
  // been removed or added) re-checks library membership
  const [libTick, setLibTick] = useState(0);
  // LEAVING TAKES THE KEYBOARD WITH IT. A result tap keeps the field focused
  // (`keyboardShouldPersistTaps`), and iOS hands focus back to it whenever an
  // alert closes — so marking a season on the show opened from here popped
  // this screen's keyboard up over the show.
  useFocusEffect(
    useCallback(() => {
      setLibTick((t) => t + 1);
      return () => Keyboard.dismiss();
    }, []),
  );

  // keys of results currently in the library — derived fresh from the DB, so
  // the ✓/＋ always reflects reality (recomputes on new results or on focus)
  const { libSet, seenSet } = useMemo(() => {
    const seenSet = new Set<string>();
    if (!results.length) return { libSet: new Set<string>(), seenSet };
    // ONE ANSWER, from `inLibrary` in db.ts — see the note there for what four
    // disagreeing answers cost. This screen held its own copy of the rule: a
    // name compare for shows and the identity matcher for films.
    //
    // ONE TICK PER LIBRARY ROW (Raul, 4 Nov): adding the series "Casino" also
    // ticked a second, different series "Casino", because the show fallback
    // matches on the title. A row the list holds by its exact id belongs to
    // that result; otherwise the first (best-ranked) title match takes it.
    const hits = results.map((r) => ({ key: r.key, tvdbId: r.tvdbId, hit: libraryMatch(r) }));
    const libSet = oneTickPerRow(hits);
    // WATCHED OR ONLY SAVED (Raul, 4 Nov): one yellow ✓ for both read as
    // "watched". A film only on the watchlist gets a bookmark; a watched one
    // gets the green ✓ its own page shows (green CONFIRMS).
    for (const { key, hit } of hits) {
      if (libSet.has(key) && hit && 'movie' in hit && getMovie(hit.movie)?.watchedAt != null) seenSet.add(key);
    }
    return { libSet, seenSet };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, libTick]);

  /** Rows a connected Plex / Jellyfin holds: one query for the whole list, and
   *  an empty index (nobody connected) answers without touching a row. */
  const onServer = useMemo(
    () => libraryKeys(results.flatMap((r) => libraryKeyFor(r.kind, r.tmdbId, r.tvdbId) ?? [])),
    [results],
  );

  /** Which of the rows on screen are already favourited. Same tick, same read. */
  const favSet = useMemo(() => {
    const next = new Set<string>();
    if (!results.length) return next;
    const favShows = new Set(
      db.getAllSync<{ tvdbId: number }>('SELECT tvdbId FROM shows WHERE favorited = 1').map((r) => r.tvdbId),
    );
    const favMovies = new Set(
      db
        .getAllSync<{ name: string }>('SELECT name FROM movies WHERE favorited = 1')
        .map((r) => r.name.toLowerCase()),
    );
    for (const r of results) {
      const fav =
        r.kind === 'movie' ? favMovies.has(r.name.trim().toLowerCase()) : r.tvdbId != null && favShows.has(r.tvdbId);
      if (fav) next.add(r.key);
    }
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, libTick]);
  const seq = useRef(0);

  // debounce, and drop responses that arrive after a newer query
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    const mine = ++seq.current;
    const local = searchLibrary(q);
    setResults(local);
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const hits = await searchCatalog(q);
        if (seq.current !== mine) return;
        // Identity, not name: a remote result that merely SHARES a title with
        // something in the library is a different film and must survive. Keyed
        // on name+year so "Amado" (2011) is not swallowed by "Amado" (2022)
        // sitting in the library — that would drop it from the results
        // entirely and leave no way to add it at all.
        const localKey = (kind: string, name: string, year: string | null) =>
          `${kind}:${name.trim().toLowerCase()}:${movieYear(year) ?? ''}`;
        const localNames = new Set(local.map((r) => localKey(r.kind, r.name, r.year)));
        // And by id, which is identity: a library show whose year never got
        // cached keys as "name:" and missed "name:2015", so Better Call Saul
        // was listed twice, once ticked and once with a + (11 Nov).
        const localShowIds = new Set(local.flatMap((r) => (r.kind === 'show' && r.tvdbId ? [r.tvdbId] : [])));
        // A TMDB-only row has no TheTVDB id at all: TheTVDB's own search left
        // Better Call Saul out of "Better", so only TMDB's copy came back.
        const localShowTmdb = new Set(local.flatMap((r) => (r.kind === 'show' && r.tmdbId ? [r.tmdbId] : [])));
        const remote: Result[] = hits
          .map((h) => {
            const kind = h.kind === 'tv' ? ('show' as const) : ('movie' as const);
            const name = h.title.trim();
            return {
              key: h.key,
              kind,
              name,
              poster: h.poster,
              year: (h.sub.match(/\b(\d{4})\b/) ?? [])[1] ?? null,
              tmdbId: h.tmdbId,
              tvdbId: h.tvdbId,
              inLibrary: localNames.has(localKey(kind, name, (h.sub.match(/\b(\d{4})\b/) ?? [])[1] ?? null)),
            };
          })
          .filter((r) => r.name && !localNames.has(localKey(r.kind, r.name, r.year)) && !(r.kind === 'show' && ((r.tvdbId && localShowIds.has(r.tvdbId)) || (r.tmdbId && localShowTmdb.has(r.tmdbId)))))
          .slice(0, 20);
        setResults([...local, ...remote]);
      } catch {
        // offline or rate-limited: library results stay on screen
      } finally {
        if (seq.current === mine) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  // ── the Users tab ─────────────────────────────────────────────────────────
  //
  // AN EXACT-HANDLE LOOKUP, NOT A SEARCH, and the copy on screen says so. The
  // Worker publishes `/v1/profiles/:handle` and no query endpoint at all — no
  // prefix match, no display-name match, no directory (verified against every
  // route in `backend/src/index.ts`). Inventing a search URL would ship a tab
  // that 404s on every keystroke, so this asks the one question the server can
  // answer: is there somebody with exactly this handle?
  //
  // `searchUsers` never throws and validates the handle locally first, so a
  // half-typed or non-handle query costs no request. It returns zero or one
  // rows, which is why this is still a list.
  //
  // ONE PIECE OF STATE, holding the query it answers. Everything else on screen
  // — which rows to show, whether the spinner is up — is derived from comparing
  // that query with the live one, so there is no "clear the results" setState in
  // the effect body (a cascading render, and the rule `react-hooks/set-state-in-
  // effect` is about) and no window where yesterday's person is shown under
  // today's search box.
  const [users, setUsers] = useState<{ query: string; items: UserSearchResult[] }>({ query: '', items: [] });
  const userSeq = useRef(0);

  /** Keep the words only when nothing was opened from them — see `open`. */
  const rememberQuery = () => {
    const q = query.trim();
    if (q.length >= 2) setHistory(rememberSearch({ kind: 'query', label: q, value: q }));
  };

  const userQuery = tab === 'Users' ? query.trim() : '';
  const userResults = users.query === userQuery ? users.items : [];
  const usersLoading = userQuery !== '' && users.query !== userQuery;

  useEffect(() => {
    const q = tab === 'Users' ? query.trim() : '';
    if (!q) return;
    const mine = ++userSeq.current;
    // Same 350ms as the catalogue search above, for the same reason: one
    // request per pause, not one per keystroke.
    const timer = setTimeout(() => {
      void searchUsers(q).then((found) => {
        // Drop a response that arrives after a newer query.
        if (userSeq.current !== mine) return;
        setUsers({ query: q, items: found });
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [query, tab]);

  const remember = (item: Result, value: string) =>
    setHistory(
      rememberSearch({
        kind: item.kind === 'movie' ? 'movie' : 'show',
        label: item.name,
        value,
        poster: item.poster ?? null,
        // The same identity the push below uses. A remembered film must reopen
        // the film that was opened, not another one sharing a title.
        tmdbId: item.tmdbId,
        tvdbId: item.tvdbId,
        year: item.year,
      }),
    );

  const open = async (item: Result) => {
    // The THING, not the query. Somebody who typed "sev" and opened Severance
    // wants Severance back; the letters were only how they got there.
    // A TMDB-only show is remembered AFTER its TheTVDB id is resolved below:
    // saved by name, Recent pushed /show/<name> and it never loaded.
    if (item.kind === 'movie') remember(item, item.name);
    else if (item.tvdbId != null) remember(item, String(item.tvdbId));
    if (item.kind === 'movie') {
      // tmdbId is real identity — pass it whenever the result has one, not
      // only when no row exists yet. Title alone can't tell two different
      // films apart once they share a display name (see movie/[name].tsx).
      // poster + year ride along too: this row is often the ONLY place that
      // data exists (TheTVDB gives movies no tmdbId, so the detail screen has
      // nothing else to fetch it from) — dropping them here left the preview
      // blank even though the row we just tapped was showing both.
      router.push(movieRoute(item.name, { tmdbId: item.tmdbId, tvdbId: item.tvdbId, poster: item.poster, year: item.year }) as never);
      return;
    }
    if (item.tvdbId != null) {
      router.push(`/show/${item.tvdbId}`);
      return;
    }
    // TMDB-fallback result: resolve the TVDB id, open in preview — the show
    // page fetches its metadata on its own
    const tvdbId = await tvdbIdFor({ kind: 'tv', tvdbId: item.tvdbId, tmdbId: item.tmdbId } as CatalogItem);
    if (tvdbId) {
      remember(item, String(tvdbId));
      router.push(`/show/${tvdbId}?tmdbId=${item.tmdbId}`);
      return;
    }
    alertNotOnTvdb(item.name);
  };



  /**
   * Favourite without leaving search.
   *
   * Requested on Reddit, and the reason it matters is the cap: a free profile
   * publishes twenty favourites in the owner's drag order, so choosing them is
   * a deliberate sitting-down job. Until now the only route was open the show,
   * find the menu, favourite, go back — twenty times. Search is how anybody
   * finds a specific title, so the heart belongs here.
   *
   * Library rows only. Favouriting something that is not yours yet would have
   * to add it first, and a heart that silently adds a show is a heart nobody
   * trusts.
   */
  const toggleFavourite = (item: Result) => {
    if (!libSet.has(item.key)) return;
    tapLight();
    if (item.kind === 'movie') setMovieFavorite(item.name, !favSet.has(item.key));
    else if (item.tvdbId != null) setShowFavorited(item.tvdbId, !favSet.has(item.key));
    setLibTick((t) => t + 1);
  };

  const add = async (item: Result) => {
    if (libSet.has(item.key)) return;
    if (item.kind === 'movie') {
      addMovieToWatchlist(item.name, item.poster, item.year, item.tmdbId, item.tvdbId);
      setLibTick((t) => t + 1); // re-derive → ✓ appears
      return;
    }
    try {
      // shows key on TVDB ids everywhere — a TheTVDB result already carries
      // one, so only a TMDB-fallback row costs a lookup
      const tvdbId = await tvdbIdFor({ kind: 'tv', tvdbId: item.tvdbId, tmdbId: item.tmdbId } as CatalogItem);
      if (tvdbId) {
        addShow(tvdbId, item.name, item.poster);
        setLibTick((t) => t + 1);
        return;
      }
      // TMDB knows this show but carries no TheTVDB id for it, so there is
      // nothing to key the library row on. Silence here read as a dead button.
      alertNotOnTvdb(item.name);
    } catch {
      // the lookup itself failed — a different problem, and a retry may work
      Alert.alert(t('search.addFailedTitle'), t('search.addFailedBody'), [{ text: t('common.ok') }]);
    }
  };

  /*
   * THE TICK TAKES IT BACK OUT (Raul, 4 Nov): it was a plain icon, so a film
   * added by mistake could only be removed from its own page. Same rule as the
   * Explore tick: nothing watched → one tap; any history → ask first, because
   * deleteShow/deleteMovie take the watches and ratings with them.
   */
  const remove = (item: Result) => {
    const hit = libraryMatch(item);
    const done = () => setLibTick((n) => n + 1);
    if (!hit) return done();
    if ('movie' in hit) {
      const go = () => {
        deleteMovie(hit.movie);
        done();
      };
      if (getMovie(hit.movie)?.watchedAt == null) return go();
      Alert.alert(t('media.removeConfirmTitle', { title: item.title ?? item.name }), t('movie.removeConfirmBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.remove'), style: 'destructive', onPress: go },
      ]);
      return;
    }
    const go = () => {
      deleteShow(hit.showId);
      done();
    };
    const watched = showWatchCount(hit.showId);
    if (watched === 0) return go();
    Alert.alert(item.title ?? item.name, t('show.removeWithHistory', { count: watched }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('show.removeAnyway'), style: 'destructive', onPress: go },
    ]);
  };

  return (
    <Screen>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={17} color={colors.faint} />
        <TextInput
          style={styles.input}
          placeholder={t('search.placeholder')}
          accessibilityLabel={t('search.placeholder')}
          placeholderTextColor={colors.faint}
          value={query}
          onChangeText={setQuery}
          // A search somebody actually submitted is worth keeping even when it
          // found nothing to open — the words were the point then.
          onSubmitEditing={rememberQuery}
          returnKeyType="search"
          autoFocus
          autoCorrect={false}
        />
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <Text style={{ color: colors.blue, fontSize: 16 }}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
      <TopTabs
        // Groups hidden until groups exist — it only said "coming soon".
        tabs={joined ? TABS.filter((x) => x !== 'Groups') : LOCAL_TABS}
        labels={{
          'Shows & Movies': t('search.tabs.showsMovies'),
          Users: t('search.tabs.users'),
          Groups: t('search.tabs.groups'),
        }}
        active={tab}
        onChange={setTab}
      />
      {/* RECENT, while the box is empty. A search screen opened with nothing
          typed is a person who came back for something they already found once;
          an empty screen makes them retype it. */}
      {query.trim() === '' && history.length > 0 ? (
        <FlatList
          data={history}
          keyExtractor={(h) => `${h.kind}:${h.value}`}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.recentHead}>
              <Text style={styles.recentTitle}>{t('search.recent')}</Text>
              <Pressable accessibilityRole="button"
                hitSlop={10}
                onPress={() => {
                  clearSearchHistory();
                  setHistory([]);
                }}>
                <Text style={{ color: colors.blue, fontSize: 14 }}>{t('search.clear')}</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              accessibilityRole="button"
              // The ✕ inside is offered as the row's action too — see `a11y.ts`.
              {...a11yAction('forget', t('common.remove'), () => setHistory(forgetSearch(item.kind, item.value)))}
              onPress={async () => {
                if (item.kind === 'query') {
                  setQuery(item.value);
                  return;
                }
                if (item.kind === 'profile') {
                  router.push(`/profile/${encodeURIComponent(item.value)}`);
                  return;
                }
                if (item.kind === 'movie') {
                  router.push(
                    movieRoute(item.value, {
                      tmdbId: item.tmdbId,
                      tvdbId: item.tvdbId,
                      poster: item.poster,
                      year: item.year,
                    }) as never,
                  );
                  return;
                }
                if (recentShowNeedsResolve(item)) {
                  // saved by name before 2.4.0: resolve the TheTVDB id now
                  const id = await tvdbIdFor({ kind: 'tv', tmdbId: item.tmdbId } as CatalogItem);
                  if (id) router.push(`/show/${id}?tmdbId=${item.tmdbId}`);
                  else alertNotOnTvdb(item.label);
                  return;
                }
                router.push(`/show/${item.value}`);
              }}>
              {/* A FACE IS ROUND AND A POSTER IS NOT. The same rectangle for both
                  made a remembered person look like a film with the wrong
                  artwork; a circle is the shape every other avatar in this app
                  already wears. */}
              {item.poster ? (
                <Image
                  source={{ uri: item.poster }}
                  style={item.kind === 'profile' ? styles.avatarThumb : styles.thumb}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    item.kind === 'profile' ? styles.avatarThumb : styles.thumb,
                    { alignItems: 'center', justifyContent: 'center' },
                  ]}>
                  <Ionicons
                    name={
                      item.kind === 'query'
                        ? 'time-outline'
                        : item.kind === 'profile'
                          ? 'person-outline'
                          : item.kind === 'movie'
                            ? 'film-outline'
                            : 'tv-outline'
                    }
                    size={18}
                    color={colors.dim}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.label}
                </Text>
              </View>
              <Pressable
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('common.remove')}
                onPress={() => setHistory(forgetSearch(item.kind, item.value))}>
                <Ionicons name="close" size={16} color={colors.faint} />
              </Pressable>
            </Pressable>
          )}
        />
      ) : tab === 'Shows & Movies' ? (
        <FlatList
          data={results}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const inLib = libSet.has(item.key);
            return (
              <Pressable
                style={styles.row}
                onPress={() => open(item)}
                accessibilityRole="button"
                accessibilityLabel={[
                  item.title ?? item.name,
                  `${item.kind === 'show' ? t('search.kindSeries') : t('search.kindMovie')}${item.year ? ` · ${item.year}` : ''}`,
                  inLib ? t('a11y.inLibrary') : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                // The control on the right is inside this element: offered as its action — see `a11y.ts`.
                {...(inLib
                  ? a11yAction('favourite', t(favSet.has(item.key) ? 'media.actions.removeFavorite' : 'media.actions.addFavorite'), () => toggleFavourite(item))
                  : a11yAction('add', t('a11y.addToLibrary'), () => add(item)))}>
                {item.poster ? (
                  <Image source={{ uri: item.poster }} style={styles.thumb} contentFit="cover" />
                ) : (
                  <View style={[styles.thumb, { alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name={item.kind === 'show' ? 'tv-outline' : 'film-outline'} size={18} color={colors.dim} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.title ?? item.name}
                  </Text>
                  <Text style={styles.sub}>
                    {item.kind === 'show' ? t('search.kindSeries') : t('search.kindMovie')}
                    {item.year ? ` · ${item.year}` : ''}
                    {onServer.has(libraryKeyFor(item.kind, item.tmdbId, item.tvdbId) ?? '') ? (
                      <Text accessibilityLabel={t('media.inMyLibrary')}>
                        {'  '}
                        <Ionicons name="server-outline" size={12} color={colors.faint} />
                      </Text>
                    ) : null}
                  </Text>
                </View>
                {inLib ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <Pressable
                      hitSlop={10}
                      onPress={() => toggleFavourite(item)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={t('a11y.favourite')}
                      accessibilityState={{ checked: favSet.has(item.key) }}>
                      <Ionicons
                        name={favSet.has(item.key) ? 'heart' : 'heart-outline'}
                        size={24}
                        color={favSet.has(item.key) ? colors.yellow : colors.dim}
                      />
                    </Pressable>
                    <Pressable hitSlop={10} onPress={() => remove(item)} accessibilityRole="button" accessibilityLabel={t('common.remove')}>
                      {item.kind === 'movie' && !seenSet.has(item.key) ? (
                        <Ionicons name="bookmark" size={24} color={colors.yellow} />
                      ) : (
                        <Ionicons name="checkmark-circle" size={26} color={seenSet.has(item.key) ? colors.green : colors.yellow} />
                      )}
                    </Pressable>
                  </View>
                ) : (
                  <Pressable hitSlop={10} onPress={() => void oneAtATime(`add:${item.key}`, () => add(item))} accessibilityRole="button" accessibilityLabel={t('a11y.addToLibrary')}>
                    <Ionicons name="add-circle-outline" size={26} color={colors.text} />
                  </Pressable>
                )}
              </Pressable>
            );
          }}
          ListFooterComponent={loading ? <ActivityIndicator color={colors.yellow} style={{ margin: 18 }} /> : undefined}
          ListEmptyComponent={
            !loading ? (
              <Text style={styles.note}>{query ? t('search.noMatches') : t('search.emptyHint')}</Text>
            ) : undefined
          }
        />
      ) : tab === 'Users' ? (
        <FlatList
          data={userResults}
          keyExtractor={(u) => u.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <PersonRow
              person={item}
              // The Users tab is where somebody goes to find a person they
              // already have in mind. Making them open the profile to act on
              // finding them is a step with nothing in it.
              // `GET /v1/users` carries `is_private`, so the chip can say
              // Request from the first frame rather than correcting itself.
              right={<FollowChip id={item.id} isPrivate={item.is_private} />}
              onPress={() => {
                setHistory(
                  rememberSearch({
                    kind: 'profile',
                    label: `@${item.handle}`,
                    value: item.handle,
                    // THE FACE, NOT A GREY OUTLINE. Recent people were the only
                    // rows in this list drawn without a picture — the entry
                    // recorded the handle and dropped the avatar, so a list
                    // whose whole job is "the person you were just looking at"
                    // showed five identical placeholders.
                    poster: avatarUri(item.avatar_key),
                  }),
                );
                router.push(`/profile/${encodeURIComponent(item.handle)}`);
              }}
            />
          )}
          ListFooterComponent={
            usersLoading ? <ActivityIndicator color={colors.yellow} style={{ margin: 18 }} /> : undefined
          }
          ListEmptyComponent={
            !usersLoading ? (
              <Text style={styles.note}>
                {userQuery ? t('search.users.noMatch') : t('search.users.hint')}
              </Text>
            ) : undefined
          }
        />
      ) : (
        <Text style={styles.note}>
          {t('search.comingSoon', { tab: t('search.tabs.groups') })}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  recentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: 14,
    paddingBottom: 6,
  },
  recentTitle: { color: colors.dim, fontSize: 12, fontWeight: '700', letterSpacing: ls(1) },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space.lg,
    paddingVertical: 8,
  },
  input: { color: colors.text, fontSize: 16, flex: 1, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: space.lg,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1B1B1E',
  },
  thumb: { width: 42, height: 60, borderRadius: 4, backgroundColor: colors.raise },
  // Same footprint as a poster so the rows keep their rhythm, drawn as a circle.
  avatarThumb: { width: 42, height: 42, borderRadius: 21, marginVertical: 9, backgroundColor: colors.raise },
  name: { color: colors.text, fontSize: 15.5, fontWeight: '600' },
  sub: { color: colors.faint, fontSize: 12.5, marginTop: 2 },
  note: { color: colors.faint, fontSize: 13, textAlign: 'center', margin: 24 },
});
