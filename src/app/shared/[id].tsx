/**
 * One shared list.
 *
 * THIS SCREEN FETCHES, and it is one of the very few here that may. Nothing on
 * it is yours alone: the list belongs to everybody in it, so there is no local
 * copy that could be authoritative. Every screen showing YOUR shows, films,
 * history or stats still reads SQLite and still must.
 *
 * WHO ADDED WHAT IS THE POINT, not decoration. A bag of titles nobody is
 * attached to is a bookmark folder. "Sara added this" is why somebody opens the
 * app on a Tuesday, so it is on every row, and the members strip shows how far
 * each person has got — which is the small, friendly pressure that makes a
 * shared list a plan instead of an archive.
 *
 * ONE LAYOUT FOR EVERY LIST (2.4.3: "Watching together" folded in). Films
 * carry ticks. Shows carry ticks too — until I turn on "Show which episode
 * I'm on" for this list: then a show's answer is where each of us is, not
 * whether we have seen it, so its tile drops the tick for the one line about
 * who is ahead among the members who share theirs. Nobody's episode is shown
 * to me unless I share mine (the server does not even send it).
 *
 * TICKING SOMETHING OFF IS NOT MARKING IT WATCHED. It says "I have seen this
 * one, in this list, for these people" and reaches nothing else: not the
 * library, not the history, not the profile. The server has no watch history
 * and this does not give it one.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Pressable, RefreshControl, Share, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/text';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { PromptModal } from '@/components/prompt-modal';
import { TitlePicker } from '@/components/title-picker';
import { MenuRow, NavHeader, PillButton, Screen, ScreenOptions, moreMenuItem, useScreenWidth } from '@/components/ui';
import { track } from '@/analytics';
import { communityErrorText } from '@/community-error-text';
import {
  cachedTogether,
  forgetTogether,
  noteSharedRenamed,
  noteTogetherDetail,
  onTogetherChange,
  setTogetherMarkTogether,
  setTracking,
  togetherShowState,
} from '@/community-together';
import { MemberDot, MembersStrip, memberName } from '@/components/shared-members';
import { positionText, togetherSummaryText } from '@/components/together-strip';
import { memberLabel, tracksIn } from '@/together-pure';
import { addShow, listAddChoices } from '@/db';
import { a11yAction } from '@/a11y';
import { Poster, posterSpeech } from '@/components/poster';
import { gridGeometry } from '@/pure';
import {
  addSharedItem,
  fetchSharedList,
  leaveOrDeleteSharedList,
  removeSharedItem,
  renameSharedList,
  rotateSharedInvite,
  setSharedItemWatched,
  type SharedItem,
  type SharedListDetail,
} from '@/community-shared-lists';
import { tapLight, tapSelection } from '@/haptics';
import { t } from '@/i18n';
import { colors, radius, space, ls } from '@/theme';
import { getHandle } from '@/community-session';
import { withLink } from '@/share-link';
import { oneAtATime } from '@/one-at-a-time';

/**
 * WHILE PICKING, BACK MEANS "STOP PICKING" (16 Nov). The picker replaces the
 * page in place, so the native ‹ and the swipe used to leave the whole list:
 * two different exits beside the ✕, one of them a step too far. Picking hides
 * the ‹ and the swipe; the ✕ (and Android's back) closes the picker.
 */
const PICKING_OPTIONS = { headerBackVisible: false, gestureEnabled: false };
const PAGE_OPTIONS = { headerBackVisible: true, gestureEnabled: true };

export default function SharedListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [list, setList] = useState<SharedListDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState<SharedItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Each show in the list on this phone, by item — set in the callback, never read in render. */
  const [showStates, setShowStates] = useState<Record<string, 'local' | 'absent' | 'unreadable'>>({});
  /** The "Mark it for both of us" switch while its request is out. */
  const [marking, setMarking] = useState(false);
  /** "Show which episode I'm on" while its request is out. */
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  /*
   * ADDING FROM THE LIST ITSELF, as well as from a title's own page.
   *
   * The show page answers "Ali would like this" and this answers "what shall
   * we watch"; they are the same act arriving from two different thoughts, and
   * a list with no way to add to it reads as a list somebody else fills in.
   */
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (!picking) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicking(false);
      return true;
    });
    return () => sub.remove();
  }, [picking]);
  const [adding, setAdding] = useState(false);
  /** Remove-mode, the same two-state toggle `/lists/[id]` uses. Never a drag:
   *  a shared list has no single owner to decide its order. */
  const [editing, setEditing] = useState(false);
  // The same column count the personal list derives, so the two lay out
  // identically on a rotated tablet.
  const cols = gridGeometry(useScreenWidth(), space.md, 3).cols;
  const choices = useMemo(() => listAddChoices().map((c) => ({ key: c.ref, name: c.name, poster: c.uri })), []);

  const addChoice = async (ref: string, name: string, poster: string | null) => {
    if (adding) return;
    setAdding(true);
    try {
      // The ref carries what it is as well as which one, so nothing here has to
      // guess a kind from a name.
      const isMovie = ref.startsWith('movie:');
      await addSharedItem(id, {
        source: isMovie ? 'movie' : 'tvdb',
        key: ref.slice(ref.indexOf(':') + 1),
        title: name,
        poster,
      });
      tapLight();
      setPicking(false);
      await load();
    } catch (e) {
      Alert.alert(t('shared.title'), communityErrorText(e));
    } finally {
      setAdding(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const d = await fetchSharedList(String(id));
      setList(d);
      setError(null);
      // The show page's strip reads this cache; every open refreshes it.
      noteTogetherDetail(d);
      setShowStates(
        Object.fromEntries(d.items.filter((i) => i.target_source === 'tvdb').map((i) => [i.id, togetherShowState(Number(i.target_key))])),
      );
    } catch (e) {
      setError(communityErrorText(e));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  /*
   * FOLLOW THE CACHE (13 Nov). A catch-up marks my episodes and my new
   * position goes up a moment later; the cached detail moves with it, but
   * this screen held the copy it fetched, so it said "You: Not started" until
   * it was opened again.
   */
  useEffect(
    () =>
      onTogetherChange(() => {
        const c = cachedTogether(String(id));
        if (!c) return;
        // Only what the cache is the fresher source of — positions, the
        // switch, who tracks — so an optimistic tick here is never undone.
        setList((l) =>
          l && l.id === c.id
            ? {
                ...l,
                mark_together: c.mark_together,
                members: l.members.map((m) => ({ ...m, tracking: c.members.find((x) => x.id === m.id)?.tracking ?? m.tracking })),
                items: l.items.map((i) => ({ ...i, positions: c.items.find((x) => x.id === i.id)?.positions ?? i.positions })),
              }
            : l,
        );
      }),
    [id],
  );

  /** "Show which episode I'm on": the server answer, then this screen re-read with what it now may see. */
  const changeTracking = async (on: boolean, from: 'prompt' | 'switch') => {
    if (trackingBusy) return;
    setTrackingBusy(true);
    try {
      await setTracking(String(id), on, from);
      tapSelection();
      await load();
    } catch (e) {
      Alert.alert(t('shared.title'), communityErrorText(e));
    } finally {
      setTrackingBusy(false);
    }
  };

  const toggleMarkTogether = async (on: boolean) => {
    if (marking) return;
    setMarking(true);
    try {
      const mark = await setTogetherMarkTogether(String(id), on);
      tapSelection();
      setList((l) => (l ? { ...l, mark_together: mark } : l));
    } catch (e) {
      Alert.alert(t('together.title'), communityErrorText(e));
    } finally {
      setMarking(false);
    }
  };

  const me = useMemo(() => list?.members.find((m) => m.is_me) ?? null, [list]);
  // Shape only, once per open: that a shared list was looked at, never which.
  useEffect(() => {
    track('shared_open');
  }, []);

  const toggleWatched = async (item: SharedItem) => {
    if (!me || busy) return;
    const on = item.watched_by.includes(me.id);
    setBusy(item.id);
    // Optimistic: the tick is the most-tapped control here and a round trip
    // before it moves makes the whole list feel broken.
    setList((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((i) =>
              i.id === item.id
                ? { ...i, watched_by: on ? i.watched_by.filter((w) => w !== me.id) : [...i.watched_by, me.id] }
                : i,
            ),
            members: prev.members.map((m) =>
              m.id === me.id ? { ...m, watched: m.watched + (on ? -1 : 1) } : m,
            ),
          }
        : prev,
    );
    tapSelection();
    try {
      await setSharedItemWatched(String(id), item.id, !on);
    } catch {
      // Put it back rather than leave a tick that is not true on the server.
      await load();
    } finally {
      setBusy(null);
    }
  };

  const openItem = (item: SharedItem) => {
    if (item.target_source === 'tvdb') router.push(`/show/${item.target_key}`);
    else router.push(`/movie/${encodeURIComponent(item.target_key)}`);
  };

  const shareInvite = async () => {
    if (!list?.invite_code) return;
    const message = t('shared.inviteMessage', { name: list.name, code: list.invite_code });
    // The link is a JOIN page (theopentv.com/together/<code>) for every shared
    // list (2.4.3): it opens the app on the code, or the store for a friend
    // without it. The path word is never read by anyone. `from` only names
    // who sent it on that page.
    const handle = getHandle();
    const path = `/together/${list.invite_code}${handle ? `?from=${encodeURIComponent(handle)}` : ''}`;
    await Share.share({ message: withLink(message, path) });
  };

  const addToMyShows = (item: SharedItem | undefined) => {
    const key = Number(item?.target_key);
    if (!item || !Number.isFinite(key)) return;
    addShow(key, item.title ?? '', item.poster);
    tapLight();
    setShowStates((s) => ({ ...s, [item.id]: togetherShowState(key) }));
  };

  const itemActions = (item: SharedItem): SheetAction[] => {
    const mine = me != null && item.added_by === me.id;
    const canRemove = mine || list?.is_owner === true;
    const out: SheetAction[] = [
      { text: t('shared.open'), icon: 'open-outline', onPress: () => { setMenu(null); openItem(item); } },
    ];
    // A show I follow the race in: start tracking it here, or say why its progress can't be read.
    if (member && item.target_source === 'tvdb' && iTrack) {
      if (showStates[item.id] === 'absent')
        out.push({ text: t('together.addToMyShows'), icon: 'add-circle-outline', onPress: () => addToMyShows(item) });
      else if (showStates[item.id] === 'unreadable')
        out.push({ text: t('together.cantRead'), icon: 'alert-circle-outline', disabled: true, onPress: () => {} });
    }
    if (canRemove) {
      out.push({
        text: t('shared.remove'),
        icon: 'trash-outline',
        destructive: true,
        onPress: async () => {
          setMenu(null);
          try {
            await removeSharedItem(String(id), item.id);
            await load();
          } catch (e) {
            Alert.alert(t('shared.title'), communityErrorText(e));
          }
        },
      });
    }
    return out;
  };

  const confirmLeave = () => {
    /*
     * THE OWNER LEAVING A LIST OTHERS ARE IN HANDS IT ON (2.4.1): the server
     * passes it to whoever has been in it longest, so it is a leave, not a
     * delete, and the sheet says who keeps it.
     */
    const heir = list?.is_owner ? list.members.find((m) => !m.is_me) : undefined;
    const owner = list?.is_owner === true && heir == null;
    Alert.alert(
      owner ? t('shared.deleteTitle') : t('shared.leaveTitle'),
      owner ? t('shared.deleteBody') : heir ? t('shared.handOverBody', { name: memberName(heir) }) : t('shared.leaveBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: owner ? t('shared.deleteAction') : t('shared.leaveAction'),
          style: 'destructive',
          onPress: async () => {
            try {
              await leaveOrDeleteSharedList(String(id));
              forgetTogether(String(id));
              router.back();
            } catch (e) {
              Alert.alert(t('shared.title'), communityErrorText(e));
            }
          },
        },
      ],
    );
  };

  const rotate = () => {
    Alert.alert(t('shared.rotateTitle'), t('shared.rotateBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('shared.rotateAction'),
        style: 'destructive',
        onPress: async () => {
          try {
            await rotateSharedInvite(String(id));
            await load();
            tapLight();
          } catch (e) {
            Alert.alert(t('shared.title'), communityErrorText(e));
          }
        },
      },
    ]);
  };

  if (list == null) {
    return (
      <Screen>
        <NavHeader title={t('shared.title')} />
        <View style={styles.centre}>
          {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={colors.yellow} />}
        </View>
      </Screen>
    );
  }

  /**
   * A VISITOR READS; A MEMBER TAKES PART.
   *
   * This screen is now reachable from a profile by somebody who was never
   * invited, because the list is on its members' profiles. They see what the
   * list is and who is in it -- and none of the controls, because every one of
   * them is a write the server would refuse anyway. Showing a button that
   * cannot work is a worse answer than not showing it.
   *
   * An older server sends no `is_member`, and every reader it answers at all is
   * a member -- so an absent field means yes, and existing screens are
   * unchanged.
   */
  const member = list.is_member !== false;
  /** Whether I share my episode here — and so see everybody else's who does. */
  const iTrack = member && tracksIn(list);
  const hasShow = list.items.some((i) => i.target_source === 'tvdb');
  /** My answer: null = never asked (the one-time card), undefined = a server too old to ask. */
  const myTracking = me?.tracking;

  /** The ⋯ menu: everything about the LIST rather than a title inside it. */
  const listActions = (): SheetAction[] => [
    ...(list?.invite_code
      ? [
          { text: t('shared.shareInvite'), icon: 'share-outline' as const, onPress: () => void oneAtATime('share', shareInvite) },
          { text: t('shared.newCode'), icon: 'refresh-outline' as const, onPress: () => void rotate() },
        ]
      : []),
    // The owner names it: a former together arrives named after its show (2.4.3).
    ...(list?.is_owner ? [{ text: t('shared.rename'), icon: 'create-outline' as const, onPress: () => setRenaming(true) }] : []),
    {
      // An owner with others in it hands it on, so for them it is a leave too (2.4.1).
      text: list?.is_owner && list.members.length < 2 ? t('shared.deleteList') : t('shared.leaveList'),
      icon: (list?.is_owner && list.members.length < 2 ? 'trash-outline' : 'exit-outline') as SheetAction['icon'],
      destructive: true,
      onPress: confirmLeave,
    },
  ];

  /*
   * INVITE FIRST. A shared list with only you in it is not shared yet, and
   * inviting is the first thing to do — it used to be the last item in the ⋯
   * menu while the one big button offered "Add shows & movies" (item 19). The
   * code is only ever sent to the owner, so only the owner sees the card.
   */
  const inviteFirst = member && list.invite_code != null && list.members.length < 2;

  /** Who added it, by name — the reason anybody opens a shared list on a Tuesday. */
  const addedByText = (i: SharedItem): string => {
    const adder = list.members.find((m) => m.id === i.added_by);
    if (adder?.is_me) return t('shared.addedByYou');
    return adder ? t('shared.addedBy', { who: memberName(adder) }) : t('shared.addedBySomeone');
  };

  const header = (
    <View style={{ paddingHorizontal: space.lg, gap: 14, paddingBottom: 14 }}>
      <Text accessibilityRole="header" style={styles.bigTitle}>
        {list.name}
      </Text>

      {inviteFirst ? (
        <View style={styles.inviteCard}>
          <Text style={styles.inviteTitle}>{t('sharedLists.inviteTitle')}</Text>
          <Text style={styles.inviteBody}>{t('sharedLists.inviteBody')}</Text>
          <Text style={styles.code} accessibilityLabel={`${t('shared.inviteLabel')}: ${list.invite_code?.split('').join(' ')}`}>
            {list.invite_code}
          </Text>
          <PillButton label={t('sharedLists.inviteAction')} onPress={() => void oneAtATime('share', shareInvite)} trackId="shared_invite_first" />
        </View>
      ) : null}

      {/* "SHOW WHICH EPISODE I'M ON" (2.4.3, D9), asked ONCE: answered on the
          server, so "Not now" is remembered on every device. Only where there is
          a show, and only when this server knows the question (undefined = old). */}
      {member && hasShow && myTracking === null && (
        <View style={styles.inviteCard}>
          <Text style={styles.inviteTitle}>{t('shared.trackTitle')}</Text>
          <Text style={styles.inviteBody}>{t('shared.trackBody')}</Text>
          <View style={styles.trackButtons}>
            <PillButton label={t('shared.trackOn')} onPress={() => void changeTracking(true, 'prompt')} />
            <Pressable accessibilityRole="button" hitSlop={8} disabled={trackingBusy} onPress={() => void changeTracking(false, 'prompt')}>
              <Text style={styles.link}>{t('shared.trackNotNow')}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* WHO IS HERE, with names and how far each has got. The owner's "+" at
          the end keeps inviting one tap away once the card above is gone. */}
      <MembersStrip
        rows={list.members.map((m) => {
          const l = member ? memberLabel(list.items, m, iTrack, list.kind) : ({ kind: 'none' } as const);
          return {
            member: m,
            label:
              l.kind === 'position'
                ? positionText(l.position)
                : l.kind === 'count'
                  ? t('shared.memberProgress', { done: l.done, total: l.total })
                  : '',
          };
        })}
        onInvite={!inviteFirst && list.invite_code != null ? () => void oneAtATime('share', shareInvite) : undefined}
      />

      {member && hasShow && myTracking !== undefined && (
        <View style={{ gap: 10 }}>
          {/* The way to turn it on later, or off any time. Off asks nothing:
              it is immediate, and the server forgets my positions here. */}
          <MenuRow
            title={t('shared.trackTitle')}
            sub={t('shared.trackSub')}
            right={
              <Switch
                value={myTracking === true}
                disabled={trackingBusy}
                onValueChange={(on) => void changeTracking(on, 'switch')}
                trackColor={{ true: colors.green }}
              />
            }
          />
          {/* "MARK IT FOR BOTH OF US" (2.4.0): one phone does the ticking for
              everybody who shares their episode, but only once ALL of them have
              said yes — it writes into their libraries. Free at every tier. */}
          {iTrack && list.mark_together != null && (
            <MenuRow
              title={t('together.markBoth')}
              sub={
                list.mark_together.all
                  ? t('together.markBothOn')
                  : list.mark_together.me
                    ? t('together.markBothWaiting')
                    : t('together.markBothSub')
              }
              right={
                <Switch
                  value={list.mark_together.me}
                  disabled={marking}
                  onValueChange={(on) => void toggleMarkTogether(on)}
                  trackColor={{ true: colors.green }}
                />
              }
            />
          )}
        </View>
      )}

      {member && (
        <PillButton
          label={t('listDetail.addShowsMovies')}
          // Second to the invite while nobody else is here.
          variant={inviteFirst ? 'outline' : 'yellow'}
          onPress={() => setPicking(true)}
        />
      )}
      {editing && <Text style={styles.hint}>{t('listDetail.editHint')}</Text>}
    </View>
  );

  return (
    <Screen>
      {/*
       * A SHARED LIST IS A LIST, AND SHOULD READ AS ONE: header actions, big
       * title, a three-up poster grid, a count at the bottom — `/lists/[id]`'s
       * layout. What differs is what makes it shared: the people, by name, with
       * how far each has got; who added each title; who has seen it.
       *
       * The "Sort by: added" line is gone (item 19). It was blue and did
       * nothing; the server keeps newest first and there is nothing to choose.
       */}
      {/* Native items so iOS can move them into the iPhone Duo's strip. The
          list's own menu (the invite code, a new code, and the way out) is a
          native ⋯ menu now rather than a sheet: each one is about the LIST
          rather than about a title in it. */}
      <ScreenOptions options={picking ? PICKING_OPTIONS : PAGE_OPTIONS} />
      <NavHeader
        // PICKING TAKES THE HEADER (13 Nov): its title and a ✓ to close, in the
        // bar itself. An overlay drawing its own title row put it under the
        // native back and ⋯ buttons.
        title={picking ? t('shared.addTitle') : undefined}
        items={
          picking
            ? [{ type: 'button', label: t('a11y.close'), icon: { type: 'sfSymbol', name: 'xmark' }, onPress: () => setPicking(false) }]
            : !member
            ? undefined
            : editing
              ? [
                  // The ⋯ stays, disabled: the same buttons in the same places.
                  { type: 'button', label: t('common.done'), icon: { type: 'sfSymbol', name: 'checkmark' }, onPress: () => setEditing(false) },
                  { type: 'button', label: t('a11y.more'), icon: { type: 'sfSymbol', name: 'ellipsis' }, disabled: true, onPress: () => {} },
                ]
              : [
                  ...(list.items.length > 0
                    ? [{ type: 'button' as const, label: t('profile.edit'), icon: { type: 'sfSymbol' as const, name: 'pencil' as const }, onPress: () => setEditing(true) }]
                    : []),
                  moreMenuItem(listActions()),
                ]
        }
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* The picker IN PLACE OF the page, not over it: it starts where the
          page does, under whatever header this phone draws. */}
      {picking ? (
        <View style={{ flex: 1 }}>
          {adding && <ActivityIndicator color={colors.dim} style={{ paddingBottom: 8 }} />}
          <TitlePicker
            items={choices}
            empty={t('shared.addEmpty')}
            onPick={(c) => void addChoice(c.key, c.name, c.poster ?? null)}
          />
        </View>
      ) : (
      <FlatList
        key={cols}
        data={list.items}
        keyExtractor={(i) => i.id}
        numColumns={cols}
        columnWrapperStyle={{ gap: 3 }}
        contentContainerStyle={{ paddingHorizontal: space.md, gap: 10, paddingBottom: 40 }}
        ListHeaderComponent={<View style={{ marginHorizontal: -space.md }}>{header}</View>}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={colors.dim}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{t('shared.noItemsTitle')}</Text>
            <Text style={styles.blurb}>{t('shared.noItemsBody')}</Text>
          </View>
        }
        ListFooterComponent={
          list.items.length > 0 ? (
            <Text style={styles.note}>{t('listDetail.itemsCountFull', { count: list.items.length })}</Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          /*
           * A SHOW WHILE I SHARE MY EPISODE: no tick, no "seen it" — where we
           * are is the answer, in one line (E7). Otherwise a tile like a film's.
           */
          const raced = iTrack && item.target_source === 'tvdb';
          const summary = raced ? togetherSummaryText(list, item) : null;
          const ticked = !raced && me != null && item.watched_by.includes(me.id);
          // Everybody who has seen it, not only you — yours is the tick.
          const seers = raced ? [] : list.members.filter((m) => item.watched_by.includes(m.id));
          const added = addedByText(item);
          return (
            <Pressable
              style={{ flex: 1 / cols }}
              onPress={() => (editing ? undefined : openItem(item))}
              accessibilityRole="button"
              accessibilityLabel={[
                posterSpeech(item.title ?? ''),
                summary,
                added,
                seers.length > 0 ? t('shared.seenByCount', { count: seers.length }) : null,
                ticked ? t('a11y.watched') : null,
              ]
                .filter(Boolean)
                .join(', ')}
              // A long press has no screen-reader gesture; the menu is offered as an action instead.
              {...(member ? a11yAction('menu', t('a11y.more'), () => setMenu(item)) : null)}
              onLongPress={() => {
                if (!member) return;
                tapLight();
                setMenu(item);
              }}
              delayLongPress={300}>
              <View>
                <Poster name={item.title ?? ''} uri={item.poster} />

                {/* WHO HAS SEEN IT, bottom-leading over the poster's darkest corner. */}
                {seers.length > 0 && (
                  <View style={styles.seers}>
                    {seers.slice(0, 3).map((m, k) => (
                      <View key={m.id} style={[styles.seer, k > 0 && { marginStart: -6 }]}>
                        <MemberDot member={m} size={18} />
                      </View>
                    ))}
                    {seers.length > 3 && <Text style={styles.seerMore}>+{seers.length - 3}</Text>}
                  </View>
                )}

                {member && !raced && (
                  <Pressable accessibilityRole="checkbox" accessibilityLabel={t('a11y.watched')} accessibilityState={{ checked: ticked }}
                    style={[styles.gridTick, ticked && styles.gridTickOn]}
                    hitSlop={6}
                    disabled={busy === item.id}
                    onPress={() => toggleWatched(item)}>
                    <Ionicons name="checkmark" size={13} color={ticked ? colors.onYellow : '#FFF'} />
                  </Pressable>
                )}

                {editing && (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('common.remove')} style={styles.remove} hitSlop={8} onPress={() => setMenu(item)}>
                    <Ionicons name="close" size={13} color="#000" />
                  </Pressable>
                )}
              </View>
              {summary != null && (
                <Text style={styles.tileSummary} numberOfLines={2}>
                  {summary}
                </Text>
              )}
              <Text style={styles.addedBy} numberOfLines={1}>
                {added}
              </Text>
            </Pressable>
          );
        }}
      />
      )}

      <ActionSheet
        visible={menu != null}
        title={menu?.title ?? ''}
        actions={menu ? itemActions(menu) : []}
        onClose={() => setMenu(null)}
      />
      <PromptModal
        visible={renaming}
        title={t('shared.rename')}
        initial={list.name}
        onCancel={() => setRenaming(false)}
        onSubmit={(v) => {
          const name = v.trim();
          if (!name) return false;
          setRenaming(false);
          renameSharedList(String(id), name)
            .then(() => {
              noteSharedRenamed(String(id), name);
              return load();
            })
            .catch((e: unknown) => Alert.alert(t('shared.title'), communityErrorText(e)));
          return true;
        }}
      />
      {/*
        THE SAME PICKER THE ARTWORK AND GIF FLOWS USE. A third searchable list
        of somebody's own library would be a third place for it to behave
        differently — and this one already handles the search, the empty state
        and the rows.

        AN OVERLAY RATHER THAN A PUSHED SCREEN: this list is a transparent
        modal, and anything pushed on top of one renders underneath it. That is
        the same trap the widget preview hit, twice.
      */}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bigTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  link: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  trackButtons: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 4 },
  tileSummary: { color: colors.dim, fontSize: 11.5, marginTop: 4, lineHeight: 15 },
  hint: { color: colors.dim, fontSize: 12, fontWeight: '700', letterSpacing: ls(1) },
  note: { color: colors.faint, fontSize: 12.5, textAlign: 'center', marginTop: 14 },
  inviteCard: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 8, alignItems: 'center' },
  inviteTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  inviteBody: { color: colors.dim, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  code: { color: colors.yellow, fontSize: 24, fontWeight: '800', letterSpacing: ls(4), marginVertical: 4 },
  addedBy: { color: colors.faint, fontSize: 11, marginTop: 4 },
  seers: { position: 'absolute', bottom: 5, start: 5, flexDirection: 'row', alignItems: 'center' },
  seer: { borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.55)' },
  seerMore: { color: '#FFF', fontSize: 10, fontWeight: '800', marginStart: 3, textShadowColor: '#000', textShadowRadius: 4 },
  gridTick: {
    position: 'absolute',
    top: 5,
    end: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTickOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  remove: {
    position: 'absolute',
    top: 4,
    start: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E8E8EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  error: { color: colors.danger, fontSize: 13.5, textAlign: 'center' },
  blurb: { color: colors.dim, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 30, paddingHorizontal: space.md },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
