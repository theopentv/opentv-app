/**
 * Saved images: how much space pictures take, how long they are kept, and
 * clearing them all or one show at a time, the way Telegram does (Ans, 14 Dec).
 * See `image-cache.ts` for why each piece exists.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Text, View } from 'react-native';

import { MenuRow, NavHeader, Screen } from '@/components/ui';
import { ActionSheet } from '@/components/action-sheet';
import { Poster } from '@/components/poster';
import { PromptModal } from '@/components/prompt-modal';
import {
  FOREVER,
  KEEP_CHOICES,
  clearImageCache,
  clearShowImages,
  formatMB,
  imageCacheBytes,
  imagesByShow,
  keepDays,
  parseKeepDays,
  setKeepDays,
  type ShowImages,
} from '@/image-cache';
import { currentLocale, t } from '@/i18n';
import { intlTag } from '@/locale-resolve';
import { colors } from '@/theme';

export default function SavedImagesScreen() {
  const tag = intlTag(currentLocale());
  const [total, setTotal] = useState<number | null>(null);
  const [keep, setKeep] = useState(keepDays);
  const [typing, setTyping] = useState(false);
  const [picking, setPicking] = useState(false);
  const [shows, setShows] = useState<ShowImages[] | null>(null);

  const reload = useCallback(() => {
    setTotal(imageCacheBytes());
    setShows(null);
    imagesByShow()
      .then(setShows)
      .catch(() => setShows([]));
  }, []);
  useFocusEffect(reload);

  // 30, 60, 180… read as months; anything else as days
  const keepLabel = (d: number) =>
    d === FOREVER
      ? t('savedImages.keepForever')
      : d >= 30 && d % 30 === 0 ? t('savedImages.keepMonths', { count: d / 30 }) : t('savedImages.keepDays', { count: d });

  const applyKeep = (d: number) => {
    setKeepDays(d);
    setKeep(d);
    reload();
  };

  // A sheet, not an Alert: Android's Alert shows at most three buttons.
  const keepActions = [
    ...KEEP_CHOICES.map((d) => ({ text: keepLabel(d), icon: d === FOREVER ? ('infinite-outline' as const) : ('time-outline' as const), selected: d === keep, onPress: () => applyKeep(d) })),
    {
      text: (KEEP_CHOICES as readonly number[]).includes(keep) ? t('savedImages.keepOther') : `${t('savedImages.keepOther')} (${keepLabel(keep)})`,
      icon: 'create-outline' as const,
      selected: !(KEEP_CHOICES as readonly number[]).includes(keep),
      onPress: () => setTyping(true),
    },
  ];

  const clearAll = () =>
    Alert.alert(t('settings.data.savedImagesTitle'), t('settings.data.savedImagesBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.data.savedImagesClear'),
        style: 'destructive',
        onPress: () => void clearImageCache().catch(() => {}).finally(reload),
      },
    ]);

  const clearOne = (s: ShowImages) =>
    Alert.alert(t('savedImages.showTitle', { name: s.name }), t('settings.data.savedImagesBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.data.savedImagesClear'),
        style: 'destructive',
        onPress: () => void clearShowImages(s.tvdbId, s.posterUrl).catch(() => {}).finally(reload),
      },
    ]);

  return (
    <Screen>
      <NavHeader title={t('settings.data.savedImages')} />
      <FlatList
        data={shows ?? []}
        keyExtractor={(s) => String(s.tvdbId)}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListHeaderComponent={
          <>
            <MenuRow
              trackId="savedImages.total"
              title={t('savedImages.total')}
              sub={t('settings.data.savedImagesSub')}
              value={total != null ? formatMB(total, tag) : undefined}
            />
            <MenuRow trackId="savedImages.keep" title={t('savedImages.keepTitle')} value={keepLabel(keep)} sub={t('savedImages.keepBody')} onPress={() => setPicking(true)} />
            <MenuRow trackId="savedImages.clearAll" title={t('savedImages.clearAll')} danger onPress={clearAll} />
            <Text style={{ color: colors.dim, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 6, marginHorizontal: 20 }}>
              {t('savedImages.byShow')}
            </Text>
            {shows == null && <ActivityIndicator color={colors.dim} style={{ marginTop: 16 }} />}
            {shows?.length === 0 && (
              <Text style={{ color: colors.faint, marginHorizontal: 20, marginTop: 8 }}>{t('savedImages.none')}</Text>
            )}
          </>
        }
        renderItem={({ item }) => (
          <MenuRow
            trackId="savedImages.show"
            title={item.name}
            value={formatMB(item.bytes, tag)}
            icon={
              <View style={{ width: 32 }}>
                <Poster name={item.name} uri={item.posterUrl} />
              </View>
            }
            onPress={() => clearOne(item)}
          />
        )}
      />
      <ActionSheet visible={picking} title={t('savedImages.keepTitle')} actions={keepActions} onClose={() => setPicking(false)} />
      <PromptModal
        visible={typing}
        title={t('savedImages.keepTitle')}
        hint={t('savedImages.keepOtherHint')}
        initial={String(keep)}
        keyboardType="number-pad"
        maxLength={4}
        onCancel={() => setTyping(false)}
        onSubmit={(v) => {
          const d = parseKeepDays(v);
          if (d == null) return false;
          setTyping(false);
          applyKeep(d);
          return true;
        }}
      />
    </Screen>
  );
}
