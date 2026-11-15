/**
 * GENRES TO HIDE FROM SUGGESTIONS (2.4.4, Henrike 15 Nov). TV Time asked you to
 * swipe each unwanted card away and then went on suggesting the same genres;
 * here a genre is ruled out once, for good, and Discover never shows it. Your
 * library and search are untouched: this only shapes what is suggested.
 */
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch } from 'react-native';

import { Text } from '@/components/text';
import { MenuRow, NavHeader, Screen } from '@/components/ui';
import { getMeta, setMeta } from '@/db';
import { GENRES, HIDDEN_GENRES_KEY, parseHidden, type GenreKey } from '@/discover-filters';
import { genreText, t } from '@/i18n';
import { colors, space } from '@/theme';

export default function HiddenGenresScreen() {
  const [hidden, setHidden] = useState<GenreKey[]>(() => parseHidden(getMeta(HIDDEN_GENRES_KEY)));
  const toggle = (key: GenreKey, hide: boolean) => {
    const next = hide ? [...hidden, key] : hidden.filter((k) => k !== key);
    setHidden(next);
    setMeta(HIDDEN_GENRES_KEY, next.join(','));
  };
  return (
    <Screen>
      <NavHeader title={t('hiddenGenres.title')} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Text style={styles.lede}>{t('hiddenGenres.lede')}</Text>
        {GENRES.map((g) => (
          <MenuRow
            key={g.key}
            trackId="settings.hiddenGenres.toggle"
            title={genreText(g.raw)}
            right={
              <Switch
                value={hidden.includes(g.key)}
                onValueChange={(v) => toggle(g.key, v)}
                trackColor={{ true: colors.green }}
                accessibilityLabel={genreText(g.raw)}
              />
            }
          />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { color: colors.dim, fontSize: 14, lineHeight: 20, marginHorizontal: space.lg, marginVertical: space.md },
});
