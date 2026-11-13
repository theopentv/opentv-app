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
 * A TOGETHER IS THIS SCREEN WITH THREE DIFFERENCES (2.0.0): the header is the
 * show rather than a list name, each face carries an episode ("S2E4") instead
 * of a count, and there is no grid and no tick — the show is the header and the
 * position is the tick. Since 2.4.1 a together may hold several shows: then
 * each one is a row with everybody's episode, under one invite. Invites, leave, rotate and report are
 * the shared list's own, which is the point: one family, not two features.
 *
 * TICKING SOMETHING OFF IS NOT MARKING IT WATCHED. It says "I have seen this
 * one, in this list, for these people" and reaches nothing else: not the
 * library, not the history, not the profile. The server has no watch history
 * and this does not give it one.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Share, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/text';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { TitlePicker } from '@/components/title-picker';
import { MenuRow, NavHeader, PillButton, Screen, moreMenuItem, useScreenWidth } from '@/components/ui';
import { track } from '@/analytics';
import { communityErrorText } from '@/community-error-text';
import { cachedTogether, forgetTogether, noteTogetherDetail, onTogetherChange, setTogetherMarkTogether, togetherShowState } from '@/community-together';
import { ApiError } from '@/api';
import { PLUS_AVAILABLE } from '@/plus';
import { MemberDot, MembersStrip, memberName } from '@/components/shared-members';
import { positionText, togetherMembers, togetherSummaryText } from '@/components/together-strip';
import { addShow, listAddChoices } from '@/db';
import { a11yAction } from '@/a11y';
import { Poster, posterSpeech } from '@/components/poster';
import { gridGeometry } from '@/pure';
import {
  addSharedItem,
  fetchSharedList,
  leaveOrDeleteSharedList,
  removeSharedItem,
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

export default function SharedListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [list, setList] = useState<SharedListDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState<SharedItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Each of the together's shows on this phone, by item — set in the callback, never read in render. */
  const [showStates, setShowStates] = useState<Record<string, 'local' | 'absent' | 'unreadable'>>({});
  /** The "Mark it for both of us" switch while its request is out. */
  const [marking, setMarking] = useState(false);
  /*
   * ADDING FROM THE LIST ITSELF, as well as from a title's own page.
   *
   * The show page answers "Ali would like this" and this answers "what shall
   * we watch"; they are the same act arriving from two different thoughts, and
   * a list with no way to add to it reads as a list somebody else fills in.
   */
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  /** Remove-mode, the same two-state toggle `/lists/[id]` uses. Never a drag:
   *  a shared list has no single owner to decide its order. */
  const [editing, setEditing] = useState(false);
  // The same column count the personal list derives, so the two lay out
  // identically on a rotated tablet.
  const cols = gridGeometry(useScreenWidth(), space.md, 3).cols;
  const choices = useMemo(() => listAddChoices().map((c) => ({ key: c.ref, name: c.name, poster: c.uri })), []);
  // A together takes shows only, and not one it already holds (2.4.1).
  const showChoices = useMemo(
    () => choices.filter((c) => c.key.startsWith('show:') && !list?.items.some((i) => `show:${i.target_key}` === c.key)),
    [choices, list],
  );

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
      // A together past its free shows: the owner's Plus (2.4.1). The owner
      // meets the paywall; anybody else is told whose Plus it is.
      if (e instanceof ApiError && e.code === 'plus_required' && list?.kind === 'together') {
        setPicking(false);
        if (list.is_owner && PLUS_AVAILABLE) router.push('/paywall?from=together');
        else {
          const owner = list.members.find((m) => m.role === 'owner');
          Alert.alert(t('together.title'), t('together.ownerPlus', { name: owner ? memberName(owner) : '' }));
        }
      } else Alert.alert(t('shared.title'), communityErrorText(e));
    } finally {
      setAdding(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const d = await fetchSharedList(String(id));
      setList(d);
      setError(null);
      if (d.kind === 'together') {
        // The show page's strip reads this cache; every open refreshes it.
        noteTogetherDetail(d);
        setShowStates(Object.fromEntries(d.items.map((i) => [i.id, togetherShowState(Number(i.target_key))])));
      }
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
        if (c) setList((l) => (l?.kind === 'together' ? c : l));
      }),
    [id],
  );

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
  const together = list?.kind === 'together';
  // Shape only, once per open: that a together was looked at, never which.
  useEffect(() => {
    if (together) track('together_open');
  }, [together]);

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
    const message = together
      ? t('together.inviteMessage', { show: list.items[0]?.title ?? list.name, code: list.invite_code })
      : t('shared.inviteMessage', { name: list.name, code: list.invite_code });
    // A together's link is a JOIN page (theopentv.com/together/<code>): it
    // opens the app on the code, or the store for a friend without it. `from`
    // only names who sent it on that page.
    const handle = getHandle();
    const path = together
      ? `/together/${list.invite_code}${handle ? `?from=${encodeURIComponent(handle)}` : ''}`
      : undefined;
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
              // A together lands on its own screen, wherever it was opened
              // from (22 Oct); dismissTo pops back to it, or replaces.
              if (together) router.dismissTo('/together');
              else router.back();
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

  /** The ⋯ menu: everything about the LIST rather than a title inside it. */
  const listActions = (): SheetAction[] => [
    ...(list?.invite_code
      ? [
          { text: t('shared.shareInvite'), icon: 'share-outline' as const, onPress: () => void oneAtATime('share', shareInvite) },
          { text: t('shared.newCode'), icon: 'refresh-outline' as const, onPress: () => void rotate() },
        ]
      : []),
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
  // The show it started with: the server sends newest first.
  const item0 = list.items[list.items.length - 1] ?? null;
  const total = list.items.length;
  /** A together of several shows (2.4.1): a row per show, oldest first. */
  const several = together && total > 1;
  const shows = several ? [...list.items].reverse() : [];

  /** Who added it, by name — the reason anybody opens a shared list on a Tuesday. */
  const addedByText = (i: SharedItem): string => {
    const adder = list.members.find((m) => m.id === i.added_by);
    if (adder?.is_me) return t('shared.addedByYou');
    return adder ? t('shared.addedBy', { who: memberName(adder) }) : t('shared.addedBySomeone');
  };

  const header = (
    <View style={{ paddingHorizontal: space.lg, gap: 14, paddingBottom: 14 }}>
      {together && item0 ? (
        /* The show IS the header: its poster and name, not a list name. */
        <Pressable
          style={styles.showHead}
          accessibilityRole="button"
          accessibilityLabel={`${t('together.title')}, ${item0.title ?? list.name}`}
          onPress={() => (several ? undefined : openItem(item0))}>
          <View style={{ width: 70 }}>
            <Poster name={item0.title ?? list.name} uri={item0.poster} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.kicker}>{t('together.title')}</Text>
            <Text style={styles.bigTitle} numberOfLines={2}>
              {several ? `${item0.title ?? list.name} +${total - 1}` : (item0.title ?? list.name)}
            </Text>
          </View>
        </Pressable>
      ) : (
        <Text accessibilityRole="header" style={styles.bigTitle}>
          {list.name}
        </Text>
      )}

      {inviteFirst ? (
        <View style={styles.inviteCard}>
          <Text style={styles.inviteTitle}>{t('sharedLists.inviteTitle')}</Text>
          <Text style={styles.inviteBody}>{together ? t('together.inviteBody') : t('sharedLists.inviteBody')}</Text>
          <Text style={styles.code} accessibilityLabel={`${t('shared.inviteLabel')}: ${list.invite_code?.split('').join(' ')}`}>
            {list.invite_code}
          </Text>
          <PillButton label={t('sharedLists.inviteAction')} onPress={() => void oneAtATime('share', shareInvite)} trackId="shared_invite_first" />
        </View>
      ) : null}

      {/* WHO IS HERE, with names and how far each has got. The owner's "+" at
          the end keeps inviting one tap away once the card above is gone. */}
      <MembersStrip
        rows={
          together
            ? togetherMembers(list, item0 ?? undefined).map((r) => ({ member: r.member, label: member && !several ? positionText(r.position) : '' }))
            : list.members.map((m) => ({
                member: m,
                label: member ? t('shared.memberProgress', { done: m.watched, total }) : '',
              }))
        }
        onInvite={!inviteFirst && list.invite_code != null ? () => void oneAtATime('share', shareInvite) : undefined}
      />

      {together && member && (
        <View style={{ gap: 10 }}>
          {!several && item0 && (
            <>
              <Text style={styles.summary}>{togetherSummaryText(list, item0)}</Text>
              {showStates[item0.id] === 'unreadable' && <Text style={styles.dim}>{t('together.cantRead')}</Text>}
              {/* The invitee who does not track the show yet: one tap, and their
                  ticks start moving their face. Until then they are "Not started". */}
              {showStates[item0.id] === 'absent' && (
                <PillButton label={t('together.addToMyShows')} onPress={() => addToMyShows(item0)} trackId="together_add_show" />
              )}
            </>
          )}
          {/* "MARK IT FOR BOTH OF US" (2.4.0): one phone does the ticking for
              everybody, but only once EVERYBODY has said yes — it writes into
              their libraries. Absent from an older server: no switch, since
              it could not be kept. Free at every tier. */}
          {list.mark_together != null && (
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
          {/* MORE SHOWS UNDER THE SAME INVITE (2.4.1). As many free as people
              here; past that the owner's Plus, which the server decides. */}
          <PillButton label={t('together.addShow')} variant="outline" onPress={() => setPicking(true)} trackId="together_add_more" />
        </View>
      )}

      {!together && member && (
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
      <NavHeader
        // PICKING TAKES THE HEADER (13 Nov): its title and a ✓ to close, in the
        // bar itself. An overlay drawing its own title row put it under the
        // native back and ⋯ buttons.
        title={picking ? (together ? t('together.addShowTitle') : t('shared.addTitle')) : undefined}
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
                  // A together holds one show; there is nothing to edit out of it.
                  ...(!together && list.items.length > 0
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
            items={together ? showChoices : choices}
            empty={together ? t('together.addShowEmpty') : t('shared.addEmpty')}
            onPick={(c) => void addChoice(c.key, c.name, c.poster ?? null)}
          />
        </View>
      ) : (
      <FlatList
        key={together ? 'together' : cols}
        data={together ? shows : list.items}
        keyExtractor={(i) => i.id}
        numColumns={together ? 1 : cols}
        columnWrapperStyle={together ? undefined : { gap: 3 }}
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
          together ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t('shared.noItemsTitle')}</Text>
              <Text style={styles.blurb}>{t('shared.noItemsBody')}</Text>
            </View>
          )
        }
        ListFooterComponent={
          !together && list.items.length > 0 ? (
            <Text style={styles.note}>{t('listDetail.itemsCountFull', { count: list.items.length })}</Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          if (together) {
            // One show of several: its poster, everybody's episode, and the one line.
            const rows = togetherMembers(list, item);
            const state = showStates[item.id];
            return (
              <Pressable
                style={styles.showRow}
                onPress={() => openItem(item)}
                accessibilityRole="button"
                accessibilityLabel={[item.title ?? '', ...rows.map((r) => `${memberName(r.member)}, ${positionText(r.position)}`)].join('. ')}
                {...(member ? a11yAction('menu', t('a11y.more'), () => setMenu(item)) : null)}
                onLongPress={() => {
                  if (!member) return;
                  tapLight();
                  setMenu(item);
                }}
                delayLongPress={300}>
                <View style={{ width: 54 }}>
                  <Poster name={item.title ?? ''} uri={item.poster} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.showRowTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  {member && (
                    <Text style={styles.showRowPos} numberOfLines={1}>
                      {rows.map((r) => `${memberName(r.member)} ${positionText(r.position)}`).join(' · ')}
                    </Text>
                  )}
                  {member && <Text style={styles.dim} numberOfLines={2}>{togetherSummaryText(list, item)}</Text>}
                  {member && state === 'absent' && (
                    <Pressable accessibilityRole="button" hitSlop={6} onPress={() => addToMyShows(item)}>
                      <Text style={styles.link}>{t('together.addToMyShows')}</Text>
                    </Pressable>
                  )}
                  {member && state === 'unreadable' && <Text style={styles.dim}>{t('together.cantRead')}</Text>}
                </View>
              </Pressable>
            );
          }
          const ticked = me != null && item.watched_by.includes(me.id);
          // Everybody who has seen it, not only you — yours is the tick.
          const seers = list.members.filter((m) => item.watched_by.includes(m.id));
          const added = addedByText(item);
          return (
            <Pressable
              style={{ flex: 1 / cols }}
              onPress={() => (editing ? undefined : openItem(item))}
              accessibilityRole="button"
              accessibilityLabel={[
                posterSpeech(item.title ?? ''),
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

                {member && (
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
  kicker: { color: colors.yellow, fontSize: 11.5, fontWeight: '800', letterSpacing: ls(0.8), textTransform: 'uppercase' },
  showHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  showRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.sm },
  showRowTitle: { color: colors.text, fontSize: 15.5, fontWeight: '700' },
  showRowPos: { color: colors.dim, fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  link: { color: colors.blue, fontSize: 13, fontWeight: '600' },
  summary: { color: colors.text, fontSize: 15, fontWeight: '600' },
  dim: { color: colors.faint, fontSize: 12.5 },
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
