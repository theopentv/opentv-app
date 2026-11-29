/**
 * A crew person — director, writer or producer — and the films they made.
 *
 * WHY TMDB, NOT THETVDB (2.4.9). The actor page next door runs on TheTVDB,
 * whose crew is empty for most films outside the English-language mainstream
 * (every Kuwaiti and Gulf film a tester reported had none). TMDB carries the
 * crew the movie screen already fetches, so a director's page is reachable
 * where TheTVDB's would be blank. One request — `/person/{id}` with
 * `movie_credits` appended — brings the biography and the filmography together.
 *
 * FILMS ONLY. A director's body of work is films; TV crew is a different shape
 * (`created_by`) left for a later pass, like the actor page's own limits.
 *
 * A FLATLIST, NOT A SCROLLVIEW: a prolific director has hundreds of credits,
 * and `.map()` into a ScrollView builds every row before the first paints — the
 * same failure the actor page was careful to avoid.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { getWatchedMovieTmdbIds } from '@/db';
import { NavHeader, Screen } from '@/components/ui';
import { currentLocale, t } from '@/i18n';
import { crewWatchedProgress, movieRoute, personFilmsInRole, pickBiography, type CrewFilm, type CrewRole, type TmdbCrewCredit } from '@/pure';
import { colors, radius, space } from '@/theme';
import { tmdb } from '@/tmdb';

type PersonDetail = {
  name?: string;
  profile_path?: string | null;
  place_of_birth?: string | null;
  biography?: string | null;
  // append_to_response=movie_credits,translations
  movie_credits?: { crew?: TmdbCrewCredit[] };
  translations?: { translations?: { iso_639_1?: string; data?: { biography?: string } }[] };
};

const isRole = (v: string): v is CrewRole => v === 'director' || v === 'writer' || v === 'producer';

export default function CrewPersonScreen() {
  const { id, name, role: roleParam } = useLocalSearchParams<{ id: string; name?: string; role?: string }>();
  const personId = Number(id);
  const role: CrewRole = roleParam && isRole(roleParam) ? roleParam : 'director';

  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const p = await tmdb<PersonDetail>(`/person/${personId}?append_to_response=movie_credits,translations`);
        if (alive) setPerson(p);
      } catch {
        if (alive) setPerson(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [personId]);

  const title = person?.name ?? name ?? '';
  // The reader's-language biography where TMDB has one, else the default.
  const bio =
    pickBiography(
      (person?.translations?.translations ?? []).map((tr) => ({ biography: tr.data?.biography ?? null, language: tr.iso_639_1 ?? null })),
      currentLocale(),
    ) ||
    (person?.biography ?? '').trim();
  const films = personFilmsInRole(person?.movie_credits?.crew ?? [], role);

  // Read on focus into state, never during render (React Compiler memoises it).
  const [owned, setOwned] = useState(getWatchedMovieTmdbIds);
  useFocusEffect(useCallback(() => setOwned(getWatchedMovieTmdbIds()), []));
  const progress = crewWatchedProgress(films, owned);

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
          data={films}
          keyExtractor={(f) => String(f.tmdbId)}
          contentContainerStyle={{ paddingBottom: 60 }}
          ListHeaderComponent={
            <>
              <View style={styles.head}>
                <View style={styles.photo}>
                  {person.profile_path ? (
                    <Image source={{ uri: `https://image.tmdb.org/t/p/w342${person.profile_path}` }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                  ) : (
                    <Ionicons name="person" size={40} color="#5A5A60" />
                  )}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.name}>{title}</Text>
                  <Text style={styles.roleTag}>{t(`crew.${role}`)}</Text>
                  {person.place_of_birth ? <Text style={styles.place}>{person.place_of_birth}</Text> : null}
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

              {films.length > 0 ? (
                <View style={[styles.section, { marginBottom: 10 }]}>
                  <Text style={styles.h2}>{t('crew.films', { count: films.length })}</Text>
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={<Text style={[styles.empty, { marginTop: 30 }]}>{t('person.noCredits')}</Text>}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: space.lg, paddingBottom: 2 }}>
              <FilmRow film={item} />
            </View>
          )}
        />
      )}
    </Screen>
  );
}

function FilmRow({ film }: { film: CrewFilm }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.row}
      onPress={() => router.push(movieRoute(film.name, { tmdbId: film.tmdbId, poster: film.poster, year: film.year }) as never)}>
      <View style={styles.thumb}>
        {film.poster ? (
          <Image source={{ uri: film.poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
        ) : (
          <Ionicons name="film-outline" size={18} color={colors.faint} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {film.name}
        </Text>
      </View>
      {film.year ? <Text style={styles.rowYear}>{film.year}</Text> : null}
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  empty: { color: colors.dim, fontSize: 14, textAlign: 'center', paddingHorizontal: space.lg },
  head: { flexDirection: 'row', gap: 14, paddingHorizontal: space.lg, paddingTop: 6, alignItems: 'center' },
  photo: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { color: colors.text, fontSize: 22, fontWeight: '800' },
  roleTag: { color: colors.yellow, fontSize: 13.5, fontWeight: '700' },
  place: { color: colors.faint, fontSize: 13 },
  section: { paddingHorizontal: space.lg, marginTop: 24, gap: 10 },
  h2: { color: colors.text, fontSize: 16, fontWeight: '800' },
  body: { color: colors.dim, fontSize: 14.5, lineHeight: 21 },
  progress: { marginHorizontal: space.lg, marginTop: 20, backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 10 },
  progressText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.panel, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.green },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, paddingVertical: 9, paddingHorizontal: 10 },
  thumb: { width: 40, height: 58, borderRadius: 6, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowYear: { color: colors.dim, fontSize: 13, fontVariant: ['tabular-nums'] },
});
