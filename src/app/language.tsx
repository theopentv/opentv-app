import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { ContentColumn, NavHeader, Screen } from '@/components/ui';
import { currentLocale, hasLocaleOverride, plotLanguage, setLocale, setPlotLanguage, t } from '@/i18n';
import type { PlotLanguage } from '@/pure';
import { SUPPORTED, type Locale } from '@/locale-resolve';
import { cacheAllShowMetadata } from '@/show-meta-fetch';
import { colors, radius, space } from '@/theme';

/** Each language named in itself — a Spanish speaker looks for "Español". */
export const NAMES: Record<Locale, string> = {
  en: 'English',
  ar: 'العربية',
  it: 'Italiano',
  es: 'Español',
  'pt-BR': 'Português (Brasil)',
  'pt-PT': 'Português (Portugal)',
  fr: 'Français',
  de: 'Deutsch',
  tr: 'Türkçe',
  pl: 'Polski',
  nl: 'Nederlands',
  ja: '日本語',
  ko: '한국어',
  'zh-Hant': '繁體中文',
  ru: 'Русский',
  uk: 'Українська',
  sv: 'Svenska',
  da: 'Dansk',
  nb: 'Norsk bokmål',
  fi: 'Suomi',
  cs: 'Čeština',
  hu: 'Magyar',
  ro: 'Română',
  el: 'Ελληνικά',
  he: 'עברית',
  id: 'Bahasa Indonesia',
  vi: 'Tiếng Việt',
  th: 'ไทย',
  hi: 'हिन्दी',
  ca: 'Català',
};

export default function LanguageScreen() {
  // NOT MEMOISED (15 Oct): the React Compiler caches every `t()` here against
  // arguments that never change, so the screen you had just switched the
  // language on went on reading the old one until you left it.
  'use no memo';
  const [active, setActive] = useState<Locale>(currentLocale());
  const [isSystem, setIsSystem] = useState<boolean>(() => !hasLocaleOverride());
  const [plot, setPlot] = useState<PlotLanguage>(plotLanguage);

  /* Every cached plot carries the language it was asked in, and
     `showMetaIsStale` / `tvdbMovieDetail` compare it with this choice. The
     setters clear the library pass's "complete" stamp, and the pass starts
     NOW rather than at the next launch — old text on screen until the new
     arrives, and an open show page redraws when its record lands. */
  const pickPlot = (v: PlotLanguage) => {
    setPlotLanguage(v);
    setPlot(v);
    void cacheAllShowMetadata();
  };

  const pick = (locale: Locale | null) => {
    const { needsRestart } = setLocale(locale);
    if (plotLanguage() === 'app') void cacheAllShowMetadata();
    setActive(currentLocale());
    setIsSystem(locale === null);
    if (!needsRestart) return;
    // crossing into or out of Arabic: React Native only flips direction at
    // startup, so say so rather than appearing to have done nothing. Shown
    // immediately, synchronously with the tap — before the user can navigate
    // away and forget the app is now in a half-changed state.
    Alert.alert(t('language.restartTitle'), t('language.restartBody'), [
      { text: t('language.restartConfirm'), onPress: () => router.back() },
    ]);
  };

  return (
    <Screen>
      <NavHeader title={t('language.title')} />
      <ScrollView contentContainerStyle={{ paddingVertical: 12 }}>
        <ContentColumn>
          <Pressable style={styles.row} onPress={() => pick(null)} accessibilityRole="radio" accessibilityState={{ selected: isSystem }}>
            <Text style={styles.name}>{t('language.system')}</Text>
            {isSystem && <Ionicons name="checkmark" size={20} color={colors.yellow} />}
          </Pressable>
          {SUPPORTED.map((locale) => (
            <Pressable
              key={locale}
              style={styles.row}
              onPress={() => pick(locale)}
              accessibilityRole="radio"
              accessibilityState={{ selected: !isSystem && active === locale }}>
              <Text style={styles.name}>{NAMES[locale]}</Text>
              {!isSystem && active === locale && <Ionicons name="checkmark" size={20} color={colors.yellow} />}
            </Pressable>
          ))}
          <Text accessibilityRole="header" style={styles.section}>{t('plotLanguage.title')}</Text>
          {(['app', 'eng'] as const).map((v) => (
            <Pressable
              key={v}
              style={styles.row}
              onPress={() => pickPlot(v)}
              accessibilityRole="radio"
              accessibilityState={{ selected: plot === v }}>
              <Text style={styles.name}>{v === 'eng' ? t('plotLanguage.english') : t('plotLanguage.app')}</Text>
              {plot === v && <Ionicons name="checkmark" size={20} color={colors.yellow} />}
            </Pressable>
          ))}
          <Text style={styles.hint}>{t('plotLanguage.hint')}</Text>
        </ContentColumn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.card,
    marginHorizontal: space.lg,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  section: { color: colors.dim, fontSize: 13, fontWeight: '700', marginHorizontal: space.lg, marginTop: 20, marginBottom: 8 },
  hint: { color: colors.faint, fontSize: 13, marginHorizontal: space.lg, marginTop: 2 },
});
