/**
 * An actor: who they are, and everything they are in.
 *
 * REPORTED, NOT INVENTED. "When I click on the actors' names or photos, it
 * doesn't work — usually it displays a brief bio and all the movies and TV
 * shows associated with them." The Cast row on a show has been a row of plain
 * Views since it was built, so every tap on it did nothing, and the thing a
 * tap should open did not exist. This is it.
 *
 * WHY THETVDB AND NOT TMDB. The cast shown on a show page comes from TheTVDB —
 * that is what made anime credit the character's actual performer instead of a
 * voice actor — so the ids in hand are TheTVDB's, and following them keeps one
 * source answering one question. `/people/{id}/extended` carries the biography
 * and the credits in a single request.
 *
 * NOT EVERY CARD CAN OPEN. Cast cached before `personId` existed has no id to
 * follow. Those cards stay flat rather than opening a screen that would have
 * nothing to fetch — and `showMetaIsStale` forces one refetch per show, so they
 * heal on their own.
 *
 * A FLATLIST, NOT A SCROLLVIEW, AND NOT AN OPINION. Bob Odenkirk came back with
 * 121 credits on the first real device test and a working actor has several
 * hundred; `.map()` into a ScrollView builds every row before the first one
 * paints, which is the same failure as the 1207-episode crash. The biography
 * rides in `ListHeaderComponent` so the page is still one scroll.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { getWatchedLibraryIds } from '@/db';
import { NavHeader, Screen } from '@/components/ui';
import { currentLocale, t } from '@/i18n';
import { artworkUrl, movieRoute, personCredits, personLife, personWatchedProgress, pickBiography, type PersonCredit } from '@/pure';
import { colors, radius, space } from '@/theme';
import { tvdbPerson, type TvdbPerson } from '@/tvdb';

export default function PersonScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const personId = Number(id);

  const [person, setPerson] = useState<TvdbPerson | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const p = await tvdbPerson(personId);
      if (!alive) return;
      setPerson(p);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [personId]);

  // The name from the card we came from, shown while the request is in flight
  // so the header is never a spinner over an empty title.
  const title = person?.name ?? name ?? '';
  // The reader's language first (15 Oct): this passed no locale, so the
  // default 'en' won and every biography was English in every language.
  const bio = pickBiography(person?.biographies ?? [], currentLocale());
  const life = personLife(person ?? {});
  const credits = personCredits(person?.characters ?? []);
  // Read on focus into state, never during render (React Compiler memoises it).
  const [owned, setOwned] = useState(getWatchedLibraryIds);
  useFocusEffect(useCallback(() => setOwned(getWatchedLibraryIds()), []));
  const progress = personWatchedProgress(credits, owned.movies, owned.shows);

  return (
    <Screen>
      <NavHeader title={title} />
      {loading ? (
        <View style={styles.centre}>
          <ActivityIndicator color={colors.yellow} />
        </View>
      ) : !person ? (
        <View style={styles.centre}>
          <Ionicons name="person-outline" size={34} color={colors.faint} />
          <Text style={styles.empty}>{t('person.unavailable')}</Text>
        </View>
      ) : (
        <FlatList
          data={credits}
          keyExtractor={(c) => `${c.kind}-${c.id}-${c.role ?? ''}`}
          contentContainerStyle={{ paddingBottom: 60 }}
          ListHeaderComponent={
            <>
              <View style={styles.head}>
                <View style={styles.photo}>
                  {person.image ? (
                    <Image source={{ uri: artworkUrl(person.image) ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                  ) : (
                    <Ionicons name="person" size={40} color="#5A5A60" />
                  )}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.name}>{title}</Text>
                  {life ? <Text style={styles.life}>{life}</Text> : null}
                  {person.birthPlace ? <Text style={styles.place}>{person.birthPlace}</Text> : null}
                </View>
              </View>

              {bio ? (
                <View style={styles.section}>
                  <Text style={styles.h2}>{t('person.biography')}</Text>
                  <Text style={styles.body}>{bio}</Text>
                </View>
              ) : null}

              {progress ? (
                <View style={styles.progress}>
                  <Text style={styles.progressText}>
                    {t('person.watchedOf', { watched: progress.watched, total: progress.total })} · {progress.percent}%
                  </Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${progress.percent}%` }]} />
                  </View>
                </View>
              ) : null}

              {credits.length > 0 ? (
                <View style={[styles.section, { marginBottom: 10 }]}>
                  <Text style={styles.h2}>{t('person.knownFor', { count: credits.length })}</Text>
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={<Text style={[styles.empty, { marginTop: 30 }]}>{t('person.noCredits')}</Text>}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: space.lg, paddingBottom: 2 }}>
              <CreditRow credit={item} />
            </View>
          )}
        />
      )}
    </Screen>
  );
}

/** One credit, and every one opens (2.4.5). Films used to be listed and not
 *  pressable, on the belief that no film screen took a TheTVDB id; the film
 *  page does (`tvdbId`, the same way a TheTVDB search result opens it), and a
 *  list you cannot tap was the first thing a tester asked about. */
function CreditRow({ credit }: { credit: PersonCredit }) {
  const openable = credit.id > 0;
  return (
    <Pressable accessibilityRole="button"
      style={styles.row}
      disabled={!openable}
      onPress={() =>
        router.push(
          (credit.kind === 'series'
            ? `/show/${credit.id}`
            : movieRoute(credit.name, { tvdbId: credit.id, poster: artworkUrl(credit.image), year: credit.year })) as never,
        )
      }>
      <View style={styles.thumb}>
        {credit.image ? (
          <Image source={{ uri: artworkUrl(credit.image) ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
        ) : (
          <Ionicons name={credit.kind === 'movie' ? 'film-outline' : 'tv-outline'} size={18} color={colors.faint} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {credit.name}
        </Text>
        {credit.role ? (
          <Text style={styles.rowRole} numberOfLines={1}>
            {credit.role}
          </Text>
        ) : null}
      </View>
      {credit.year ? <Text style={styles.rowYear}>{credit.year}</Text> : null}
      {/* a credit without an id keeps the chevron's 16pt so the years align */}
      {openable ? <Ionicons name="chevron-forward" size={16} color={colors.faint} /> : <View style={{ width: 16 }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  empty: { color: colors.dim, fontSize: 14, textAlign: 'center', paddingHorizontal: space.lg },
  head: { flexDirection: 'row', gap: 14, paddingHorizontal: space.lg, paddingTop: 6, alignItems: 'center' },
  photo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  name: { color: colors.text, fontSize: 22, fontWeight: '800' },
  life: { color: colors.dim, fontSize: 13.5 },
  place: { color: colors.faint, fontSize: 13 },
  section: { paddingHorizontal: space.lg, marginTop: 24, gap: 10 },
  h2: { color: colors.text, fontSize: 16, fontWeight: '800' },
  body: { color: colors.dim, fontSize: 14.5, lineHeight: 21 },
  progress: {
    marginHorizontal: space.lg,
    marginTop: 20,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
  },
  progressText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.panel, overflow: 'hidden' },
  // starts at the leading edge, so Arabic fills from the right on its own
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.green },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  thumb: {
    width: 40,
    height: 58,
    borderRadius: 6,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowRole: { color: colors.faint, fontSize: 12.5, marginTop: 2 },
  rowYear: { color: colors.dim, fontSize: 13, fontVariant: ['tabular-nums'] },
});
