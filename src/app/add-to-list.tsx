import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';

import { PromptModal } from '@/components/prompt-modal';
import { NavHeader, Screen } from '@/components/ui';
import {
  addToList,
  createList,
  getCustomLists,
  getMovie,
  getShowBrief,
  removeFromList,
  type CustomListItem,
} from '@/db';
import { listsChanged } from '@/community-publish';
import { communityErrorText } from '@/community-error-text';
import { useJoined } from '@/community-session';
import { addSharedItem, createSharedList, fetchSharedLists, type SharedListRow } from '@/community-shared-lists';
import { cachedSharedIndex, noteTogetherIndex, useSharedListsWith, watchTogether } from '@/community-together';
import { startedAny } from '@/together-pure';
import { track } from '@/analytics';
import { ApiError } from '@/api';
import { PLUS_AVAILABLE, usePlus } from '@/plus';
import { tapLight } from '@/haptics';
import { colors, space, ls } from '@/theme';
import { t } from '@/i18n';

export default function AddToListScreen() {
  const {
    type,
    id,
    name,
    shared: sharedParam,
    together: togetherParam,
  } = useLocalSearchParams<{ type?: string; id?: string; name?: string; shared?: string; together?: string }>();
  /** "Add to shared list" from a title's ⋯ (2.4.3): the shared lists only, as the whole screen. */
  const sharedOnly = sharedParam === '1' || togetherParam === '1';
  const [, setTick] = useState(0);
  const [prompt, setPrompt] = useState(false);
  const refresh = () => setTick((n) => n + 1);

  // build the item to add from the show/movie the user came from
  const item: CustomListItem | null = (() => {
    if (type === 'movie' && name) {
      const m = getMovie(decodeURIComponent(name));
      return m ? { kind: 'movie', name: m.name, poster: m.poster } : null;
    }
    const tvdbId = Number(id) || 0;
    const s = getShowBrief(tvdbId);
    return s ? { kind: 'show', name: s.name, poster: s.poster, tvdbId } : null;
  })();

  const lists = getCustomLists();

  /**
   * THE SHARED LISTS THIS PERSON IS IN, if any.
   *
   * Fetched, unlike everything else on this screen, because a shared list is
   * not on this phone -- see `community-shared-lists.ts`. Loaded quietly and
   * shown only when there is something to show: somebody with no shared lists
   * gets exactly the screen they had before, with no empty heading advertising
   * a feature at them mid-task.
   *
   * ADDING HERE IS ONE-WAY. The row says "add", not "toggle", because removing
   * a title from a shared list is a thing you do to other people, and it
   * belongs on the list itself where you can see whose suggestion it was.
   */
  const joined = useJoined();
  // A hook, not a render-time isPlus(): the React Compiler would keep the first answer.
  const plus = usePlus();
  // Every kind (2.4.3): a together is a shared list like any other now.
  const [shared, setShared] = useState<SharedListRow[]>(() => (joined ? cachedSharedIndex() : []));
  const [sending, setSending] = useState<string | null>(null);
  const [addedTo, setAddedTo] = useState<Set<string>>(new Set());
  const [sharedPrompt, setSharedPrompt] = useState(false);
  // Already holding it, from the cached index's refs; moves when the index is re-read.
  const holding = useSharedListsWith(
    item?.kind === 'show' ? { kind: 'show', tvdbId: item.tvdbId ?? 0 } : { kind: 'film', name: item?.name ?? '' },
  );
  const holds = (listId: string) => addedTo.has(listId) || holding.some((r) => r.id === listId);

  /** Re-read the index into the cache, so the band and the strip move with the add. */
  const reloadShared = useCallback(
    () =>
      fetchSharedLists()
        .then((rows) => {
          noteTogetherIndex(rows);
          setShared(rows);
        })
        // Silent: this is a secondary section on somebody else's task. A failure
        // means it does not appear, which is the same as having none.
        .catch(() => {}),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      if (joined) void reloadShared();
    }, [joined, reloadShared]),
  );

  const sharedItem = () =>
    item && {
      source: item.kind === 'movie' ? ('movie' as const) : ('tvdb' as const),
      key: item.kind === 'movie' ? item.name : String(item.tvdbId ?? 0),
      title: item.name,
      poster: item.poster,
    };

  const addToShared = async (list: SharedListRow) => {
    const it = sharedItem();
    if (!it || sending) return;
    setSending(list.id);
    try {
      await addSharedItem(list.id, it);
      tapLight();
      setAddedTo((prev) => new Set(prev).add(list.id));
      if (sharedOnly) track('shared_add_from_title', { kind: item?.kind === 'movie' ? 'film' : 'show', lists: 1 });
      void reloadShared();
    } catch (e) {
      Alert.alert(t('shared.title'), communityErrorText(e));
    } finally {
      setSending(null);
    }
  };

  /**
   * "New shared list" with this title in it. The first one is free; past it the
   * server says `plus_required` and that is the paywall, the `shared/create`
   * pattern. A list made whose first add then failed is an empty list the
   * person can see and use — nothing is half-written on the phone.
   */
  const createSharedAndAdd = async (value: string): Promise<boolean> => {
    const nm = value.trim();
    const it = sharedItem();
    if (!nm || !it) return false;
    setSharedPrompt(false);
    setSending('new');
    try {
      const list = await createSharedList(nm);
      track('shared_create', { from: 'title' });
      setAddedTo((prev) => new Set(prev).add(list.id));
      await addSharedItem(list.id, it);
      track('shared_add_from_title', { kind: item?.kind === 'movie' ? 'film' : 'show', lists: 1 });
      tapLight();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'plus_required') {
        if (PLUS_AVAILABLE) router.push('/paywall?from=shared_list');
        else Alert.alert(t('shared.title'), t('shared.plusSoon'));
      } else {
        Alert.alert(t('shared.title'), communityErrorText(e));
      }
    } finally {
      setSending(null);
      void reloadShared();
    }
    return true;
  };
  // "· Plus" past the free one, as far as this phone can tell (`startedAny`), from state React sets.
  const newSharedPlus = !plus && startedAny(shared);

  /**
   * "WATCH TOGETHER" (a show's ⋯, 16 Nov): the same picker, but a pick puts
   * the show in that list AND turns my "Show which episode I'm on" on there,
   * then opens the list. Creating names the list after the show and opens it
   * on its invite card. Shows only.
   */
  const watching = togetherParam === '1' && item?.kind === 'show';
  const goWatch = async (listId: string | null) => {
    if (!item || item.kind !== 'show' || sending) return;
    setSending(listId ?? 'new');
    try {
      const at = await watchTogether(listId, { tvdbId: item.tvdbId ?? 0, title: item.name, poster: item.poster });
      if (listId == null) track('shared_create', { from: 'title' });
      tapLight();
      void reloadShared();
      router.replace(`/shared/${encodeURIComponent(at)}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'plus_required') {
        if (PLUS_AVAILABLE) router.push('/paywall?from=shared_list');
        else Alert.alert(t('shared.title'), t('shared.plusSoon'));
      } else {
        Alert.alert(t('shared.title'), communityErrorText(e));
      }
    } finally {
      setSending(null);
    }
  };

  const sharedRow = (l: SharedListRow) => {
    const done = holds(l.id);
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        key={l.id}
        style={styles.row}
        // Watching together into a list that already holds it still turns tracking on.
        disabled={(done && !watching) || sending != null}
        onPress={() => (watching ? void goWatch(l.id) : addToShared(l))}>
        <Ionicons name="people-outline" size={17} color={colors.yellow} />
        <Text style={[styles.name, { flex: 1, marginLeft: 10 }]} numberOfLines={1}>
          {l.name}
        </Text>
        {sending === l.id ? (
          <ActivityIndicator size="small" color={colors.yellow} />
        ) : (
          <View style={[styles.check, done && styles.checkOn]}>
            {done && <Ionicons name="checkmark" size={16} color={colors.onYellow} />}
          </View>
        )}
      </Pressable>
    );
  };

  if (sharedOnly) {
    return (
      <Screen>
        <NavHeader
          title={watching ? t('shared.watchTitle') : t('shared.addToSharedTitle')}
          items={[{ type: 'button', label: t('common.done'), icon: { type: 'sfSymbol', name: 'checkmark' }, onPress: () => router.back() }]}
        />
        {item && <Text style={styles.subject} numberOfLines={1}>{item.name}</Text>}
        {watching && <Text style={styles.hint}>{t('shared.watchHint')}</Text>}
        <FlatList
          data={shared}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40 }}
          ListHeaderComponent={
            <Pressable
              accessibilityRole="button"
              style={[styles.row, styles.newRow]}
              disabled={!item || sending != null}
              onPress={() => (watching ? void goWatch(null) : setSharedPrompt(true))}>
              <Ionicons name="add" size={22} color={colors.yellow} />
              <Text style={[styles.name, { color: colors.yellow }]}>
                {watching
                  ? newSharedPlus
                    ? t('shared.watchCreatePlus')
                    : t('shared.watchCreate')
                  : newSharedPlus
                    ? t('shared.newSharedPlus')
                    : t('shared.newShared')}
              </Text>
              {sending === 'new' && <ActivityIndicator size="small" color={colors.yellow} />}
            </Pressable>
          }
          renderItem={({ item: l }) => sharedRow(l)}
        />
        <PromptModal
          visible={sharedPrompt}
          title={t('shared.newShared')}
          initial={item?.name ?? ''}
          onCancel={() => setSharedPrompt(false)}
          onSubmit={(v) => {
            if (!v.trim()) return false;
            void createSharedAndAdd(v);
            return true;
          }}
        />
      </Screen>
    );
  }
  const inList = (listName: string) =>
    !!item && lists.find((l) => l.name === listName)?.items.some((it) => it.kind === item.kind && it.name === item.name);

  const toggle = (listName: string) => {
    if (!item) return;
    if (inList(listName)) removeFromList(listName, item.name);
    else addToList(listName, item);
    listsChanged();
    refresh();
  };

  const createAndAdd = (value: string): boolean => {
    const nm = value.trim();
    if (!nm) return false;
    if (!createList(nm)) {
      Alert.alert(t('addToList.nameTakenTitle'), t('addToList.nameTakenBody'));
      return false;
    }
    if (item) addToList(nm, item);
    listsChanged();
    refresh();
    return true;
  };

  return (
    <Screen>
      <NavHeader
        title={t('addToList.title')}
        // A native item so iOS can move it into the iPhone Duo's strip.
        items={[{ type: 'button', label: t('common.done'), icon: { type: 'sfSymbol', name: 'checkmark' }, onPress: () => router.back() }]}
      />
      {item && <Text style={styles.subject} numberOfLines={1}>{item.name}</Text>}
      <FlatList
        data={lists}
        keyExtractor={(l) => l.name}
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40 }}
        ListHeaderComponent={
          <Pressable accessibilityRole="button" style={[styles.row, styles.newRow]} onPress={() => setPrompt(true)}>
            <Ionicons name="add" size={22} color={colors.yellow} />
            <Text style={[styles.name, { color: colors.yellow }]}>{t('addToList.createNewList')}</Text>
          </Pressable>
        }
        renderItem={({ item: l }) => {
          const on = inList(l.name);
          return (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.row} onPress={() => toggle(l.name)}>
              <Text style={styles.name} numberOfLines={1}>
                {l.name}
              </Text>
              <View style={[styles.check, on && styles.checkOn]}>
                {on && <Ionicons name="checkmark" size={16} color={colors.onYellow} />}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>{t('addToList.emptyLists')}</Text>}
        ListFooterComponent={
          shared.length > 0 ? (
            <View style={{ marginTop: 22, gap: 8 }}>
              <Text style={sharedSection.label}>{t('shared.addToShared')}</Text>
              {shared.map(sharedRow)}
            </View>
          ) : undefined
        }
      />
      <PromptModal
        visible={prompt}
        title={t('addToList.newListTitle')}
        initial=""
        onCancel={() => setPrompt(false)}
        onSubmit={(v) => {
          const ok = createAndAdd(v);
          if (ok) setPrompt(false);
          return ok;
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  subject: { color: colors.dim, fontSize: 14, paddingHorizontal: space.lg, paddingBottom: 8 },
  hint: { color: colors.faint, fontSize: 13, paddingHorizontal: space.lg, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  newRow: { borderBottomWidth: 1 },
  name: { flex: 1, color: colors.text, fontSize: 16 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.faint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  empty: { color: colors.faint, fontSize: 13.5, textAlign: 'center', marginTop: 24 },
});

/** The shared-list section's own label, kept apart so the addition is obvious. */
const sharedSection = StyleSheet.create({
  label: { color: colors.dim, fontSize: 11.5, letterSpacing: ls(0.8), textTransform: 'uppercase', fontWeight: '700' },
});
