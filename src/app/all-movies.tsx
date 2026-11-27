import { FoldSplit } from '@/components/fold-split';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import { Poster, posterSpeech } from '@/components/poster';
import { NavHeader, Screen, useDetailRouter, useScreenWidth } from '@/components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getMovies, type MovieRow, getRecentMovies } from '@/db';
import { movieFacts } from '@/filter-facts';
import { useFilters } from '@/filters-store';
import { activeFilterCount, compareTitles, gridGeometry, lastWatchedKey, matchesFilters } from '@/pure';
import { colors, radius, space, ls } from '@/theme';
import { tapLight } from '@/haptics';
import { t } from '@/i18n';

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export default function AllMovies() {
  return (
    <FoldSplit>
      <AllMoviesScreen />
    </FoldSplit>
  );
}

function AllMoviesScreen() {
  const detail = useDetailRouter();
  // live from the database — un/marking a movie elsewhere updates the grids
  const [movies, setMovies] = useState(getMovies());
  useFocusEffect(
    useCallback(() => {
      setMovies(getMovies());
    }, []),
  );
  // Leaving takes the filter's keyboard with it: iOS hands focus back to the
  // field when an alert on the opened title closes (see search.tsx).
  useFocusEffect(useCallback(() => () => Keyboard.dismiss(), []));
  // filters PERSIST now — read from meta on first use, alive across relaunches
  const filters = useFilters('movie');
  // type-to-filter your own movies by name, so a big collection is findable
  // without scrolling
  const [query, setQuery] = useState('');

  const active = activeFilterCount(filters);

  const insets = useSafeAreaInsets();
  // rows of N posters, N following the viewport — 3 on a phone, more on a tablet
  const cols = gridGeometry(useScreenWidth(), space.md, 3).cols;

  // The expensive half — a metadata lookup per film, for genres and length —
  // depends on (library, filters) alone, so typing in the search box does not
  // re-resolve the whole collection on every keystroke.
  const kept = useMemo(() => {
    const facts = movieFacts(movies);
    return movies.filter((_, i) => matchesFilters(facts[i], filters));
  }, [movies, filters]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    // BOTH, or the search fails on the name it is showing you. The row
    // displays `title` and is keyed by `name`, and somebody typing what they
    // can see must find it — as must somebody who knows the original.
    const base = q
      ? kept.filter((m) => m.name.toLowerCase().includes(q) || m.title.toLowerCase().includes(q))
      : kept;
    const bySort = (list: MovieRow[]) => {
      const l = [...list];
      if (filters.sort === 'alpha') l.sort((a, b) => compareTitles(a.name, b.name));
      else if (filters.sort === 'lastAdded') l.sort((a, b) => (b.addedAt ?? b.watchedAt ?? '').localeCompare(a.addedAt ?? a.watchedAt ?? ''));
      // The latest of the first watch and the latest rewatch — see lastWatchedKey.
      else l.sort((a, b) => lastWatchedKey(b).localeCompare(lastWatchedKey(a)));
      return l;
    };
    const watched = bySort(base.filter((m) => m.watchedAt != null));
    const planned = bySort(base.filter((m) => m.watchedAt == null));

    // the progress axis has already removed whichever half was excluded, so a
    // section is absent because it is empty, never because it was suppressed
    const out: { title: string; data: MovieRow[][] }[] = [];
    if (watched.length) out.push({ title: t('allMovies.sectionWatched'), data: chunk(watched, cols) });
    if (planned.length) out.push({ title: t('allMovies.sectionNotWatched'), data: chunk(planned, cols) });
    return out;
  }, [kept, filters.sort, query, cols]);

  // applying filters jumps back to the top of the list
  const listRef = useRef<SectionList<MovieRow[]>>(null);
  useEffect(() => {
    if (sections.length) {
      listRef.current?.scrollToLocation({ sectionIndex: 0, itemIndex: 0, viewOffset: 44, animated: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  /* Only whether there are enough to make a grid — the card reads the
     shelf itself. */
  const [watchedCount] = useState(() => getRecentMovies().length);

  return (
    <Screen>
      <NavHeader title={t('allMovies.title')} />
      {/* THE OTHER SHELF WORTH POSTING. Favourites are curation and change
          once a year; what you have just watched changes every week, which is
          what makes it worth a card. Hidden under two, because no grid tiles
          one poster. */}
      {watchedCount >= 2 && (
        <Pressable accessibilityRole="button"
          style={styles.shareRow}
          onPress={() => {
            tapLight();
            router.push('/share-favorites?type=movies&source=recent');
          }}>
          <Ionicons name="share-outline" size={17} color={colors.blue} />
          <Text style={styles.shareText}>{t('favorites.shareRecent')}</Text>
        </Pressable>
      )}
      <View style={styles.searchRow}>
        <Ionicons name="search" size={17} color={colors.faint} />
        <TextInput accessibilityLabel={t('allMovies.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          placeholder={t('allMovies.searchPlaceholder')}
          placeholderTextColor={colors.faint}
          style={styles.searchInput}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.clearSearch')} hitSlop={8} onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={17} color={colors.faint} />
          </Pressable>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <SectionList
          ref={listRef}
          sections={sections}
          keyExtractor={(row) => row.map((m) => m.name).join('|')}
          stickySectionHeadersEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            query.trim() ? <Text style={styles.empty}>{t('allMovies.noMatches', { query: query.trim() })}</Text> : undefined
          }
          contentContainerStyle={{ paddingBottom: 70 }}
          renderSectionHeader={({ section }) => (
            // the pill stays stuck at the top until the next section takes over
            <View style={styles.pillRow} pointerEvents="none">
              <Text style={styles.sectionPill}>{section.title}</Text>
            </View>
          )}
          renderItem={({ item: row }) => (
            <View style={styles.gridRow}>
              {row.map((m) => (
                <Pressable
                  key={m.name}
                  style={{ flex: 1 }}
                  onPress={() => detail.push(`/movie/${encodeURIComponent(m.name)}`)}
                  accessibilityRole="button"
                  accessibilityLabel={posterSpeech(m.title)}>
                  <Poster name={m.title} uri={m.poster} />
                </Pressable>
              ))}
              {row.length < cols && Array.from({ length: cols - row.length }).map((_, i) => <View key={i} style={{ flex: 1 }} />)}
            </View>
          )}
        />
        {/* floating yellow FILTERS pill, like the real app */}
        <Pressable accessibilityRole="button" style={[styles.filtersPill, { bottom: 40 + (process.env.EXPO_OS === 'android' ? insets.bottom : 0) }]} onPress={() => router.push('/movie-filters')}>
          <Ionicons name="filter" size={16} color={colors.onYellow} />
          <Text style={styles.filtersText}>{t('allMovies.filters')}</Text>
          {/* persistent filters have to announce themselves — see all-shows */}
          {active > 0 ? <Text style={styles.filtersBadge}>{active}</Text> : null}
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 10 },
  shareText: { color: colors.blue, fontSize: 14, fontWeight: '700' },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: space.md,
    marginTop: 2,
    marginBottom: 4,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, padding: 0 },
  empty: { color: colors.dim, fontSize: 14, textAlign: 'center', marginTop: 40 },
  pillRow: { alignItems: 'center', paddingVertical: 10 },
  sectionPill: {
    backgroundColor: colors.pillGrey,
    color: colors.text,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: ls(0.5),
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  gridRow: { flexDirection: 'row', gap: 3, marginHorizontal: space.md, marginBottom: 3 },
  filtersPill: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.yellow,
    borderRadius: radius.pill,
    paddingVertical: 11,
    paddingHorizontal: 22,
    // A RING IN THE PAGE'S OWN COLOUR, and a shadow (u/AnonP_Alt, 12 Nov): the
    // pill floats over posters, and a dark pill on a dark poster vanished.
    // Whatever the artwork, the ring separates it from it.
    borderWidth: 2,
    borderColor: colors.bg,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  filtersText: { color: colors.onYellow, fontSize: 12.5, fontWeight: '800', letterSpacing: ls(1) },
  filtersBadge: {
    color: colors.yellow,
    backgroundColor: colors.onYellow,
    fontSize: 11,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
    borderRadius: 9,
    paddingVertical: 1,
    paddingHorizontal: 5,
    overflow: 'hidden',
  },
});
