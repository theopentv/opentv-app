import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollViewOffset } from 'react-native-reanimated';

import { Poster, posterSpeech } from '@/components/poster';
import { SortablePosterGrid } from '@/components/sortable-poster-grid';
import { NavHeader, PillButton, Screen, useScreenWidth } from '@/components/ui';
import { getCustomLists, removeFromList, setListOrder, type CustomList, type CustomListItem } from '@/db';
import { gridGeometry } from '@/pure';
import seed from '@/seed';
import { isSeedLibrary } from '@/library';
import { takePendingListMode, type ListMode } from '@/list-edit-mode';
import { colors, space, ls } from '@/theme';
import { t } from '@/i18n';

export default function ListDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const name = decodeURIComponent(id ?? '');
  const seedLib = isSeedLibrary();
  // same column count the sortable grid derives, so the demo library and a real
  // one lay out identically on a rotated tablet
  const cols = gridGeometry(useScreenWidth(), space.md, 3).cols;
  const [, setTick] = useState(0);
  // 'edit' = add / remove (✕ badges); 'reorder' = drag posters. Never both.
  const [mode, setMode] = useState<ListMode>('view');
  // scroll ref + live offset drive the grid's drag-to-edge auto-scroll
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollViewOffset(scrollRef);
  const refresh = () => setTick((n) => n + 1);
  // re-read on focus, and pick up a mode requested from the ⋯ menu (Reorder)
  useFocusEffect(
    useCallback(() => {
      setTick((n) => n + 1);
      const pending = takePendingListMode();
      if (pending) setMode(pending);
      // A film that arrived by sync (an assistant's add) has a name and no
      // poster: find it now, where it is being looked at.
      if (!seedLib && getCustomLists().some((l) => l.items.some((it) => it.kind === 'movie' && !it.poster && it.name.trim()))) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { fillMissingListPosters } = require('@/show-meta-fetch') as typeof import('@/show-meta-fetch');
        void fillMissingListPosters().then(() => setTick((n) => n + 1), () => {});
      }
    }, [seedLib]),
  );

  const lists = (seedLib ? seed.lists : getCustomLists()) as unknown as CustomList[];
  const list = lists.find((l) => l.name === name || l.name === (id ?? ''));
  const items = list?.items ?? [];

  /*
   * ROUTED ON `kind`, NOT ON HAVING AN ID. This used to send anything with a
   * `tvdbId` to the show screen, which was true while only shows carried one.
   * Films restored by `list-repair` carry a TheTVDB *movie* id, and the same id
   * means a different title in the two databases — so the old test would have
   * opened a completely unrelated series.
   *
   * The ids ride along in the route because the film is NOT in the library:
   * without them the detail screen has to search by name, draw its first guess
   * and then correct itself, which is what a restored film looked like.
   */
  const open = (item: CustomListItem) => {
    if (item.kind === 'show' && item.tvdbId) return router.push(`/show/${item.tvdbId}`);
    const q = new URLSearchParams();
    if (item.tmdbId) q.set('tmdbId', String(item.tmdbId));
    if (item.tvdbId) q.set('tvdbId', String(item.tvdbId));
    if (item.poster) q.set('poster', item.poster);
    const qs = q.toString();
    router.push(`/movie/${encodeURIComponent(item.name)}${qs ? `?${qs}` : ''}`);
  };

  const removeItem = (item: CustomListItem) => {
    if (seedLib || !list) return;
    Alert.alert(t('listDetail.removeConfirmTitle'), t('listDetail.removeConfirmBody', { item: item.name, list: list.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: () => {
          removeFromList(list.name, item.name);
          refresh();
        },
      },
    ]);
  };

  const reorder = (ordered: CustomListItem[]) => {
    if (!list) return;
    setListOrder(list.name, ordered);
    refresh();
  };

  return (
    <Screen>
      <NavHeader
        // Native items so iOS can move them into the iPhone Duo's strip. ⋯ stays
        // a button: it opens the list-menu sheet route, not an ActionSheet.
        items={
          !seedLib && mode !== 'view'
            ? [
                // The ⋯ stays, disabled, so the strip keeps the same buttons in
                // the same places while editing instead of one vanishing.
                { type: 'button', label: t('common.done'), icon: { type: 'sfSymbol', name: 'checkmark' }, onPress: () => setMode('view') },
                { type: 'button', label: t('a11y.more'), icon: { type: 'sfSymbol', name: 'ellipsis' }, disabled: true, onPress: () => {} },
              ]
            : [
                ...(!seedLib && items.length > 0
                  ? [{ type: 'button' as const, label: t('profile.edit'), icon: { type: 'sfSymbol' as const, name: 'pencil' as const }, onPress: () => setMode('edit') }]
                  : []),
                { type: 'button', label: t('a11y.more'), icon: { type: 'sfSymbol', name: 'ellipsis' }, onPress: () => router.push(`/list-menu?name=${encodeURIComponent(id ?? '')}`) },
              ]
        }
      />
      <View style={{ paddingHorizontal: space.lg, gap: 12, paddingBottom: 12 }}>
        <Text accessibilityRole="header" style={styles.title}>{name}</Text>
        {/* ALWAYS, not only in edit mode. This screen is the owner's own list —
            somebody else's is `/list/[id]` — and adding to it is the thing they
            came here to do. Hiding the only way in behind ⋯ → Edit meant a list
            you had just made offered no way to put anything in it. The design
            reference has it pinned under the title, unconditionally. */}
        <PillButton
          label={t('listDetail.addShowsMovies')}
          onPress={() => router.push(`/lists/add-remove?name=${encodeURIComponent(name)}`)}
        />
        <Text style={styles.sort}>
          {mode === 'reorder'
            ? t('listDetail.dragHint')
            : mode === 'edit'
              ? t('listDetail.editHint')
              : `${t('listDetail.sortBy')} `}
          {mode === 'view' && <Text style={{ color: colors.blue }}>{t('listDetail.userOrder')}</Text>}
        </Text>
      </View>

      {seedLib ? (
        <FlatList
          // remount on a column change — FlatList cannot vary numColumns in place
          key={cols}
          data={items}
          keyExtractor={(it, i) => `${it.name}-${i}`}
          numColumns={cols}
          columnWrapperStyle={{ gap: 3 }}
          contentContainerStyle={{ paddingHorizontal: space.md, gap: 3, paddingBottom: 40 }}
          renderItem={({ item }) => (
            <Pressable style={{ flex: 1 / cols }} onPress={() => open(item)} accessibilityRole="button" accessibilityLabel={posterSpeech(item.name)}>
              <Poster name={item.name} uri={item.poster} />
            </Pressable>
          )}
        />
      ) : (
        <Animated.ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingBottom: 40 }}
          scrollEnabled={mode !== 'reorder'}>
          <SortablePosterGrid
            items={items}
            editing={mode === 'edit'}
            draggable={mode === 'reorder'}
            onOpen={open}
            onRemove={removeItem}
            onReorder={reorder}
            scrollRef={scrollRef}
            scrollY={scrollY}
          />
          <Text style={styles.note}>
            {list?.totalCount && list.totalCount > items.length
              ? t('listDetail.itemsCountPartial', { shown: items.length, total: list.totalCount })
              : t('listDetail.itemsCountFull', { count: items.length })}
          </Text>
        </Animated.ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 24, fontWeight: '800' },
  sort: { color: colors.dim, fontSize: 12, fontWeight: '700', letterSpacing: ls(1) },
  note: { color: colors.faint, fontSize: 12.5, textAlign: 'center', marginTop: 14 },
});
