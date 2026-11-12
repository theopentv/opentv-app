import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';

import { tabA11y } from '@/a11y';
import { FeedList } from '@/components/feed-list';
import { PuzzleCard } from '@/components/puzzle-card';
import { LibrarySuggestions } from '@/components/library-suggestions';
import { ContentColumn, EmptyState, Screen, guardPress, pageDrag } from '@/components/ui';
import db, { addMovieToWatchlist, addShow, deleteMovie, deleteShow, getMeta, getMovie, inLibrary, setMeta, showWatchCount, trackedShowIds } from '@/db';
import { dayCacheState, parseDayCache } from '@/feed-cache';
import { trendingFeed, tvdbIdFor, type CatalogItem } from '@/catalog';
import { alertNotOnTvdb } from '@/not-on-tvdb';
import { localDayStamp, movieRoute } from '@/pure';
import { colors, radius, space, ls } from '@/theme';
import { tapSelection } from '@/haptics';
import { compactCount } from '@/compact-count';
import { currentLocale, plotTvdbCodes, t } from '@/i18n';

type FeedItem = CatalogItem;

const countLabel = (n: number): string => compactCount(n, currentLocale());

/**
 * This week's trending shows + movies — TheTVDB first, TMDB as fallback.
 *
 * WITHOUT WHAT YOU ALREADY WATCH. Discover showed the same trending list to
 * everybody and merely ticked the rows you already had, so somebody tracking
 * two hundred shows opened it to a page of their own library. Reported as
 * exactly that: "shows already added or currently watching shouldn't be shown
 * again -- it should show new shows instead of the same again and again."
 *
 * FILTERED AS IT IS FETCHED, rather than filtered and left short. Trending is
 * only so long, and a heavy library could remove most of it, so the feed keeps
 * walking trending (up to twice the target, see `tvdbFeed`) until the page is
 * full for the people whose libraries caused the problem in the first place --
 * and stops there, instead of always fetching 36. If it still comes up short,
 * short is the honest answer -- padding it back out with things they watch
 * would be the bug again.
 */
const FEED_TARGET = 12;
const notInLibrary = (it: FeedItem): boolean =>
  !inLibrary({
    kind: it.kind === 'movie' ? 'movie' : 'show',
    name: it.title,
    tvdbId: it.tvdbId,
    tmdbId: it.tmdbId,
    year: it.sub,
  });

/*
 * TODAY'S FEED IS BUILT ONCE (22 Oct). It cost one TheTVDB request per card and
 * showed a spinner until the last landed, on every launch. Now the built cards
 * sit in `meta` for the local day: opening the tab again draws them at once, and
 * a build more than a few hours old is redone quietly for the next launch rather
 * than swapped under somebody's thumb. Keyed by language, because titles and
 * plots are translated into the cards. The library filter runs again on every
 * serve — that is the part that changes between opens.
 */
const FEED_CACHE = 'exploreFeedCache';
const FEED_REFRESH_MS = 4 * 3600_000;
const feedCacheKey = () => `${currentLocale()}|${plotTvdbCodes().join(',')}`;
const cachedFeed = () => {
  const entry = parseDayCache<FeedItem>(getMeta(FEED_CACHE));
  return { entry, state: dayCacheState(entry, new Date(), feedCacheKey(), FEED_REFRESH_MS) };
};
const buildFeed = async (onProgress?: (ready: FeedItem[]) => void): Promise<FeedItem[]> => {
  const key = feedCacheKey();
  const items = await trendingFeed({ target: FEED_TARGET, keep: notInLibrary, onProgress });
  if (items.length) setMeta(FEED_CACHE, JSON.stringify({ day: localDayStamp(new Date()), at: Date.now(), key, items }));
  return items;
};

const PILLS = ['Feed', 'Discover', 'Groups', 'Activity'] as const;
type Pill = (typeof PILLS)[number];
const PILL_LABEL_KEYS = {
  Feed: 'explore.pills.feed',
  Discover: 'explore.pills.discover',
  Groups: 'explore.pills.groups',
  Activity: 'explore.pills.activity',
} as const;

// `id` is the stable route segment (/group/<id>) — `nameKey` is what's shown.
const GROUPS = [
  { id: 'anime', nameKey: 'explore.groups.anime' as const, members: '54.9K', topics: '2.7K', hue: 275 },
  { id: 'kdrama', nameKey: 'explore.groups.kdrama' as const, members: '47.4K', topics: '2.41K', hue: 210 },
  { id: 'horror', nameKey: 'explore.groups.horror' as const, members: '30.4K', topics: '1.08K', hue: 0 },
  { id: 'sitcoms', nameKey: 'explore.groups.sitcoms' as const, members: '25.2K', topics: '806', hue: 45 },
  { id: 'romcom', nameKey: 'explore.groups.romcom' as const, members: '12K', topics: '339', hue: 330 },
  { id: 'disney', nameKey: 'explore.groups.disney' as const, members: '8.84K', topics: '283', hue: 140 },
];

function FeedCard({ item }: { item: FeedItem }) {
  // READ THE DATABASE, don't assume false.
  //
  // This was `useState(false)`, so the "+" on every card started wrong on every
  // mount whatever the library held, and only became a tick if you tapped it in
  // that session. Reported as "the outside + is not correct" — it was never
  // correct. Same shape as the "People also watched" tick fixed in 1.4.0.
  //
  // A LAZY INITIALISER rather than a render-time read: React Compiler is on and
  // memoises a render-time call to an external store against its arguments,
  // which is how a counter meant to force a re-read gets compiled away.
  // `useState(fn)` runs once and the compiler leaves it alone.
  const readAdded = useCallback(
    () =>
      inLibrary({
        kind: item.kind === 'movie' ? 'movie' : 'show',
        name: item.title,
        tvdbId: item.tvdbId,
        tmdbId: item.tmdbId,
        year: item.sub,
      }),
    [item.kind, item.title, item.tvdbId, item.tmdbId, item.sub],
  );
  const [added, setAdded] = useState(readAdded);
  /*
   * AND RE-READ IT WHEN THE TAB COMES BACK.
   *
   * The initialiser above runs ONCE. This tab is never unmounted, so opening a
   * title, removing it from the library and coming back left the tick showing
   * for a film that is no longer there -- for the rest of the session, and
   * tapping it did nothing a person could see. Reported exactly that way.
   *
   * In a focus callback rather than in render on purpose: React Compiler is on
   * and memoises a render-time read of an external store, which is the trap
   * documented in CLAUDE.md. A callback React itself runs is one of the two
   * shapes that survive it.
   */
  useFocusEffect(
    useCallback(() => {
      setAdded(readAdded());
    }, [readAdded]),
  );

  const open = async () => {
    if (item.kind === 'movie') {
      // untracked movies open in preview mode with the ADD MOVIE bar —
      // poster + year ride along so the preview isn't blank (see movieRoute)
      router.push(movieRoute(item.title, { tmdbId: item.tmdbId, tvdbId: item.tvdbId, poster: item.poster, year: item.sub }) as never);
      return;
    }
    // tracked shows open instantly; anything else resolves its TVDB id and
    // opens in preview — the show page fetches its metadata on its own
    const row = db.getFirstSync<{ tvdbId: number }>('SELECT tvdbId FROM shows WHERE LOWER(name) = ?', [
      item.title.toLowerCase(),
    ]);
    if (row) {
      router.push(`/show/${row.tvdbId}`);
      return;
    }
    const tvdbId = await tvdbIdFor(item);
    if (tvdbId) {
      router.push(`/show/${tvdbId}${item.tmdbId ? `?tmdbId=${item.tmdbId}` : ''}`);
      return;
    }
    alertNotOnTvdb(item.title);
  };

  /*
   * THE TICK TOGGLES, AND TAKING SOMETHING BACK OUT IS NOT A SILENT DELETE.
   *
   * It only ever added: tapping the tick called `addMovieToWatchlist` on a
   * film that was already there and set a flag that was already true, so the
   * button was a one-way door. "I add a movie and I cannot un-add it."
   *
   * Removing is not symmetrical with adding, though, and that is why this is
   * longer than the add it replaces. `deleteShow` takes the watches, the
   * ratings, the emotions and the character votes with it; `deleteMovie` takes
   * the rating and the emotions. That is right for undoing an add made ten
   * seconds ago and catastrophic for a show somebody has been watching for six
   * years -- and one badge cannot tell those two apart on its own. So it asks
   * the database how much history is at stake and confirms only when there is
   * any, which is the rule `toggleSimilar` on the show screen already follows.
   */
  const add = async () => {
    try {
      if (item.kind === 'movie') {
        if (added) {
          const row = getMovie(item.title);
          if (!row) {
            setAdded(false);
            return;
          }
          const remove = () => {
            deleteMovie(row.name);
            setAdded(false);
          };
          // A film that was only ever on the watchlist has nothing to lose, so
          // undoing an add stays one tap. A watched one is asked about.
          if (row.watchedAt == null) {
            remove();
            return;
          }
          Alert.alert(t('media.removeConfirmTitle', { title: item.title }), t('movie.removeConfirmBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('common.remove'), style: 'destructive', onPress: remove },
          ]);
          return;
        }
        addMovieToWatchlist(item.title, item.poster, null, item.tmdbId, item.tvdbId);
        setAdded(true);
        return;
      }
      // shows are keyed by TVDB id — TheTVDB rows already carry it, so this
      // is usually free; only a TMDB-fallback row costs a lookup
      const tvdbId = await tvdbIdFor(item);
      if (!tvdbId) {
        alertNotOnTvdb(item.title);
        return;
      }
      if (added && trackedShowIds().has(tvdbId)) {
        const remove = () => {
          deleteShow(tvdbId);
          setAdded(false);
        };
        const watched = showWatchCount(tvdbId);
        if (watched === 0) {
          remove();
          return;
        }
        Alert.alert(item.title, t('show.removeWithHistory', { count: watched }), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('show.removeAnyway'), style: 'destructive', onPress: remove },
        ]);
        return;
      }
      addShow(tvdbId, item.title, item.poster);
      setAdded(true);
    } catch {}
  };

  return (
    // Not one element — the "+" inside has to be reachable (see `a11y.ts`), so
    // the title block is the button that opens the title.
    <Pressable style={styles.bigCard} onPress={guardPress(open)} accessible={false} importantForAccessibility="no">
      <View style={styles.bigArt}>
        {/* the feed only keeps rows that have landscape art, so this is set in
            practice — fall back to the poster rather than render a hole */}
        <Image
          source={{ uri: item.backdrop ?? item.poster ?? undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />
        {item.kind === 'movie' && (
          <View style={styles.playCircle}>
            <Ionicons name="play" size={26} color="#FFF" style={{ marginLeft: 3 }} />
          </View>
        )}
        <Pressable
          style={[styles.addBtn, added && { backgroundColor: colors.yellow }]}
          onPress={add}
          hitSlop={8}
          accessibilityRole="checkbox"
          accessibilityLabel={t('a11y.inLibrary')}
          accessibilityState={{ checked: added }}>
          <Ionicons name={added ? 'checkmark' : 'add'} size={20} color={added ? colors.onYellow : colors.yellow} />
        </Pressable>
        <View
          style={styles.bigMeta}
          accessible
          accessibilityRole="button"
          accessibilityLabel={[item.title, item.sub, t(item.kind === 'tv' ? 'a11y.show' : 'a11y.movie')].join(', ')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name={item.kind === 'tv' ? 'tv-outline' : 'film-outline'} size={19} color={colors.text} />
            <Text style={styles.bigTitle} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <Text style={styles.bigSub}>{item.sub}</Text>
        </View>
      </View>
      {item.kind === 'movie' ? (
        <View style={styles.bigDesc}>
          <Text style={{ color: colors.dim, fontSize: 14.5, lineHeight: 20 }} numberOfLines={2}>
            {item.overview}
          </Text>
        </View>
      ) : (
        // One sentence, "Watched by 83.4K people", not a label and then a
        // bare "+83.4K" as a second stop.
        <View style={styles.watchedBy} accessible accessibilityLabel={t('a11y.watchedBy', { count: item.votes, n: countLabel(item.votes) })}>
          <Text style={styles.watchedByLabel}>{t('explore.watchedBy')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 8 }}>
            <View style={styles.watcherCircle}>
              <Ionicons name="person" size={16} color={colors.dim} />
            </View>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>+{countLabel(item.votes)}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

export default function ExploreScreen() {
  // The native tab bar floats over the lists; its height is in the bottom inset.
  const tabBarSpace = useSafeAreaInsets().bottom;
  // `?pill=Activity` from the Activity intro. This tab is never unmounted, so
  // the initial state alone would miss it: follow the param when it changes
  // (React's "adjust state on a changed prop" pattern, no effect).
  const { pill: wanted } = useLocalSearchParams<{ pill?: string }>();
  const [pill, setPill] = useState<Pill>(wanted === 'Activity' ? 'Activity' : 'Feed');
  const [seenWanted, setSeenWanted] = useState(wanted);
  if (wanted !== seenWanted) {
    setSeenWanted(wanted);
    if (wanted === 'Activity') setPill('Activity');
  }
  // Today's cards straight from `meta` when there are any — no spinner at all.
  const [feed, setFeed] = useState<FeedItem[] | null>(() => {
    const { entry, state } = cachedFeed();
    return state === 'miss' ? null : entry!.items.filter(notInLibrary);
  });
  const [feedError, setFeedError] = useState(false);

  useEffect(() => {
    const { state } = cachedFeed();
    if (state === 'fresh') return;
    if (state === 'stale') {
      // for next time; what is on screen stays put
      buildFeed().catch(() => {});
      return;
    }
    let alive = true;
    // Cards appear as they land instead of after the last of them.
    buildFeed((ready) => alive && setFeed(ready))
      .then((items) => alive && setFeed(items))
      .catch(() => alive && setFeedError(true));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Screen>
      <Pressable style={styles.searchLine} onPress={() => router.push('/search')} accessibilityRole="button">
        <Ionicons name="search" size={18} color={colors.faint} />
        <Text style={styles.searchText}>{t('explore.search')}</Text>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, height: 70 }}
        contentContainerStyle={styles.pillRow}>
        {/* GROUPS HIDDEN (5 Oct): a mockup with made-up member counts
            ("54.9K") and a Join that did nothing. Back when groups are real. */}
        {PILLS.filter((p) => p !== 'Groups').map((p, i, shown) => (
          <Pressable
            key={p}
            style={[styles.pill, p === pill && styles.pillActive]}
            // Ticks like every other row of tabs (TopTabs does it in one
            // place); these pills were the one row that switched in silence.
            onPress={() => {
              tapSelection();
              setPill(p);
            }}
            // a tab on iOS too — see `tabA11y`
            {...tabA11y(t(PILL_LABEL_KEYS[p]), i, shown.length, p === pill)}>
            <Text style={[styles.pillText, p === pill && { color: colors.onYellow }]}>{t(PILL_LABEL_KEYS[p])}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {pill === 'Feed' && (
        // disableScrollViewPanResponder: a rail still gliding must not freeze the
        // next one. See the note in `profile-template.tsx`.
        <ScrollView disableScrollViewPanResponder {...pageDrag} contentContainerStyle={{ paddingBottom: 24 + tabBarSpace }}>
          {/* Today's "Guess the show" — local, so it is here before the feed
              has loaded and whether or not it ever does. */}
          <ContentColumn>
            <PuzzleCard />
          </ContentColumn>
          {/* From your own library, worked out on the phone (2.4.1). Draws
              nothing when there is too little to go on, or it is switched off. */}
          <ContentColumn>
            <LibrarySuggestions />
          </ContentColumn>
          {feed === null && !feedError && (
            <View style={{ paddingTop: 80, alignItems: 'center' }}>
              <ActivityIndicator color={colors.yellow} />
            </View>
          )}
          {feedError && (
            <EmptyState
              title={t('explore.feedNeedsInternetTitle')}
              caption={t('explore.feedNeedsInternetCaption')}
            />
          )}
          {/* same reason as discover-more: one column of big artwork cards, so
              the column is capped rather than letting each card grow to fill a
              tablet. The pill row above stays full width. */}
          <ContentColumn>{feed?.map((item) => <FeedCard key={item.key} item={item} />)}</ContentColumn>
        </ScrollView>
      )}

      {pill === 'Discover' && (
        <EmptyState
          title={t('explore.pills.discover')}
          caption={t('explore.discoverCaption')}
          cta={t('explore.openDiscover')}
          onPress={() => router.push('/discover-more')}
        />
      )}

      {pill === 'Groups' && (
        <ScrollView disableScrollViewPanResponder {...pageDrag} contentContainerStyle={{ paddingBottom: tabBarSpace }}>
          <View style={styles.sortRow}>
            <Text style={styles.sortLabel}>
              {t('explore.sortBy')} <Text style={{ color: colors.blue }}>{t('explore.popular')}</Text>
            </Text>
            <Text style={{ color: colors.dim }}>?</Text>
          </View>
          {GROUPS.map((g) => {
            const name = t(g.nameKey);
            return (
              <Pressable key={g.id} style={styles.groupRow} onPress={() => router.push(`/group/${g.id}`)} accessibilityRole="button">
                <View style={[styles.groupThumb, { backgroundColor: `hsl(${g.hue}, 40%, 26%)` }]}>
                  <Text style={{ color: colors.dim, fontWeight: '800' }}>{name.slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.groupName}>{name}</Text>
                  <Text style={styles.groupMeta}>
                    {g.members} 👥 · {g.topics} 💬
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* The friends feed (2.0.0): components/feed-list.tsx. */}
      {pill === 'Activity' && <FeedList />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  searchText: { color: colors.faint, fontSize: 16 },
  pillRow: { gap: 10, paddingHorizontal: space.lg, alignItems: 'center' },
  pill: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.yellow },
  pillText: { color: colors.text, fontSize: 13, fontWeight: '700', letterSpacing: ls(1), textTransform: 'uppercase' },

  bigCard: { marginHorizontal: space.lg, marginBottom: 14, borderRadius: radius.card, overflow: 'hidden' },
  bigArt: { aspectRatio: 1.8, backgroundColor: colors.card, justifyContent: 'flex-end' },
  playCircle: {
    position: 'absolute',
    alignSelf: 'center',
    top: '38%',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2.5,
    borderColor: '#FFF',
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* A tint of the accent over the page, not a colour mixed into black.
     '#26220E' is brand yellow at 14% on black: right there, and a dark olive
     slab on white with `colors.text` sitting unreadable on top of it. */
  watchedBy: { backgroundColor: colors.panel, padding: 13 },
  watchedByLabel: { color: colors.text, fontSize: 16.5, fontWeight: '800' },
  watcherCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.pillGrey,
    borderWidth: 1.5,
    borderColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    position: 'absolute',
    top: 12,
    end: 12,
    width: 34,
    height: 34,
    borderWidth: 2,
    borderColor: colors.yellow,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigMeta: { position: 'absolute', start: 14, bottom: 12, end: 60 },
  // On the artwork — see `colors.onArt`.
  bigTitle: { color: colors.onArt, fontSize: 20, fontWeight: '800' },
  bigSub: { color: colors.onArtDim, fontSize: 13 },
  bigDesc: { backgroundColor: colors.panel, padding: 13 },

  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingBottom: 8,
  },
  sortLabel: { color: colors.dim, fontSize: 12, fontWeight: '700', letterSpacing: ls(1) },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  groupThumb: { width: 62, height: 62, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  groupName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  groupMeta: { color: colors.dim, fontSize: 13.5, marginTop: 2 },
});
