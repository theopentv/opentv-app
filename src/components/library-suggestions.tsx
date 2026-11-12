/**
 * "Suggested from your library" on Explore → Feed (2.4.1). The deciding is
 * `library-suggestions.ts`; this reads the library and the cached metadata,
 * once per focus, and draws one rail. Nothing is fetched to build it.
 *
 * READ IN A CALLBACK, held in state — never a render-time read of SQLite,
 * which the React Compiler would memoise away (CLAUDE.md).
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { showTvdbIdForTmdb } from '@/catalog';
import { Poster, posterSpeech } from '@/components/poster';
import { Text } from '@/components/text';
import { getMeta, suggestionSeedFacts, trackedShowIds } from '@/db';
import { t } from '@/i18n';
import { MIN_SUGGESTIONS, pickSeeds, rankSuggestions, suggestionsTitle, type Suggestion } from '@/library-suggestions';
import { showMeta, tvdbIdForTmdb } from '@/metadata';
import { localDayStamp } from '@/pure';
import { colors, ls, space } from '@/theme';

/** The Settings switch, on unless turned off. */
export const LIBRARY_SUGGESTIONS_KEY = 'librarySuggestions';
export const librarySuggestionsOn = (): boolean => getMeta(LIBRARY_SUGGESTIONS_KEY) !== '0';

function buildSuggestions(): Suggestion[] {
  const { facts, libraryTmdb } = suggestionSeedFacts();
  const tracked = trackedShowIds();
  const seeds = pickSeeds(facts, localDayStamp(new Date())).map((f) => ({
    name: f.name,
    similar: showMeta(f.tvdbId)?.similar ?? [],
  }));
  return rankSuggestions(seeds, (tmdbId) => {
    if (libraryTmdb.has(tmdbId)) return true;
    const tvdb = tvdbIdForTmdb(tmdbId);
    return tvdb != null && tracked.has(tvdb);
  });
}

export function LibrarySuggestions() {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [opening, setOpening] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      try {
        setItems(librarySuggestionsOn() ? buildSuggestions() : []);
      } catch {
        setItems([]);
      }
    }, []),
  );

  if (items.length < MIN_SUGGESTIONS) return null;
  const title = suggestionsTitle(items);

  const open = async (s: Suggestion) => {
    if (opening != null) return;
    setOpening(s.tmdbId);
    try {
      const tvdb = tvdbIdForTmdb(s.tmdbId) ?? (await showTvdbIdForTmdb(s.tmdbId));
      if (tvdb) router.push(`/show/${tvdb}`);
      else Alert.alert(s.name ?? '', t('show.notOnTvdb'));
    } catch {
      Alert.alert(s.name ?? '', t('show.notOnTvdb'));
    } finally {
      setOpening(null);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title} accessibilityRole="header">
        {title.kind === 'because' ? t('suggestions.because', { name: title.name }) : t('suggestions.title')}
      </Text>
      <Text style={styles.sub}>{t('suggestions.sub')}</Text>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(s) => String(s.tmdbId)}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.md, gap: 10 }}
        renderItem={({ item }) => (
          <Pressable
            style={[styles.card, opening === item.tmdbId && { opacity: 0.5 }]}
            onPress={() => void open(item)}
            accessibilityRole="button"
            accessibilityLabel={posterSpeech(item.name ?? '')}>
            <Poster name={item.name ?? ''} uri={item.poster} />
            <Text style={styles.name} numberOfLines={1}>
              {item.name}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 18, paddingBottom: 6, gap: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: '800', paddingHorizontal: space.md },
  sub: { color: colors.faint, fontSize: 12, letterSpacing: ls(0.2), paddingHorizontal: space.md, marginBottom: 8 },
  card: { width: 104, gap: 5 },
  name: { color: colors.dim, fontSize: 12, fontWeight: '600' },
});
