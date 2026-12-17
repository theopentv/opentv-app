import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, I18nManager, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';

import { Image } from 'expo-image';

import { a11yAction, a11yHidden } from '@/a11y';
import { icloudAvailableAsync, icloudSupported } from '@/backup';
import { useRemoteChange } from '@/device-sync';
import { dismissCommunityBanner, useCommunityBannerDismissed } from '@/community-prompt';
import { goalFor, goalShownOnProfile, hasGoal } from '@/yearly-goal';
import { fetchProfile, pushHiddenSections, type PublicProfile } from '@/community-profiles';
import { fetchSharedLists, type SharedListRow } from '@/community-shared-lists';
import { ApiError } from '@/api';
import { publishHeld, releasePublishHold } from '@/community-publish';
import { dismissSignedOutNotice, getHandle, refreshSession, useJoined, useSignedOutByServer } from '@/community-session';
import { Heatmap, monthOf, todayISO } from '@/components/heatmap';
import { MemoryCard } from '@/components/memory-card';
import { SectionHeader } from '@/components/profile-sections';
import { visibleCoverUri } from '@/library';
import { tapLight } from '@/haptics';
import { manualBackupOverdue, shareLibraryExport } from '@/manual-backup';
import { FoldSplit } from '@/components/fold-split';
import { EmptyState, MenuRow, headerItems, useDetailRouter, useScreenWidth, ScreenOptions } from '@/components/ui';
import { asProfileLayout, type ProfileLayout, ProfileTemplate } from '@/components/profile-template';
import {
  normalise,
  onLayoutSaved,
  parseLayout,
  publishableWidgets,
  serialise,
  type Placed,
  type WidgetSpan,
  defaultLayout,
  EVERYTHING_ON_PROFILE_KEY,
  EVERYTHING_SHELF,
  withEverythingShelf,
  withGoalBlock,
  withPuzzleBlock,
  withTogetherBlock,
  SIMPLE_VIEW_HIDES,
} from '@/profile-layout';
import { profileTogetherSnapshot } from '@/community-together';
import { sortableDate, watchedFilms } from '@/everything-view';
import { widgetValue } from '@/components/profile-widgets';
import { pushWidgets } from '@/community-profiles';

/** The shelves this screen passes below, by key. Kept beside the arrangement
 *  because `normalise` has to know which shelf ids are real before it can
 *  decide whether a stored one still exists. */
const SHELF_KEYS = ['shows', 'fav-shows', 'movies', 'fav-movies'] as const;
const BACKUP_SNOOZE_KEY = 'backupBannerSnoozedAt';
const WEEK_MS = 7 * 86_400_000;
/* Out here, not inline in `snoozeBackup`: that handler is now also handed to
   `a11yAction` during render, and the compiler's purity lint cannot tell a
   callback being passed from one being called. */
const snoozeStamp = () => String(Date.now());

/** rev 2: the first version read only `Paths.document` and stamped itself done
 *  on phones whose export lives in iCloud — which is most of them. */
const LIST_UUID_REV = '2';
import seed from '@/seed';
import { getCommentCount, getCustomLists, hasLibrary, getFavoriteMovies, getFavoriteShows, getMeta, getMovies, getProfileLayout as savedArrangement, getShowProgress, isStorageFull, getTotals, setMeta, setProfileLayout as saveArrangement, watchedInMonth, watchedInPeriodSplit } from '@/db';
import { tvdbKeyFailed, userTvdbKey } from '@/tvdb';
import { documentFileUri, isSeedLibrary, profileImageUri } from '@/library';
import { clockOf, computeMovieStats, watchDayCounts } from '@/stats-calc';
import { enableEpisodeNotifications, notificationsEnabled } from '@/notifications';
import { ACTIVITY_BANNER_CLOSED, ACTIVITY_INTRO_ANSWERED, activityBannerShown } from '@/activity-intro';
import { closePuzzleBanner, puzzleBannerNow, puzzleBlockValue, puzzleEntryRoute, puzzleStreakOnProfile, streakInfo, todaysArt, warmTodaysPicture } from '@/puzzle-data';
import { FreeMonthCard } from '@/components/free-month-card';
import { isPlus, markPlusAnnounced, subscribePlus, PLUS_AVAILABLE, plusAnnouncementSeen, requirePlus, usePlus, usePlusUi } from '@/plus';
import { currentDecoration, currentLook } from '@/season';
import { onProfileThemeChanged, useLiveCoverShape } from '@/cover-frame-live';
import { SIMPLE_VIEW_KEY, WRAPPED_MIN_ITEMS, DISCORD_SEEN_KEY, HIDDEN_SECTIONS_KEY, PRIVATE_PROFILE_KEY, RECONNECT_SEEN_KEY, asHiddenSections, halfEnd, lastWatchedKey, mergedFollowTotal, parseCoverFrame, parseHiddenSections, profileAvatarSize, reconnectBannerCount, type RepairableList, sectionHidden, sortLists, topBanner, unresolvedUuids, WRAPPED_SEEN_KEY, WRAPPED_SEEN_YEAR_KEY, WRAPPED_SEEN_FINAL_KEY, wrappedToOffer, wrappedYearToOffer, wrappedFinalToOffer, wrappedYearWorthNudge, mixHex } from '@/pure';
import { lastFriendMatches } from '@/community-seed';
import { appLinks } from '@/links';
import { colors, onAccent, radius, space, ls } from '@/theme';
import { currentLocale, monthYear, t } from '@/i18n';
import { formatCount, formatPeriod } from '@/locale-resolve';

const { profile } = seed;

// your real TV Time cover + avatar, rescued from the export into the bundle
const COVER = require('../../../../assets/profile/cover.jpg');
const AVATAR = require('../../../../assets/profile/avatar.jpg');

// Profile is the one screen NOT wrapped in ContentColumn: it is a dashboard of
// bands and shelves with no prose to protect, so a 700pt column would leave
// half a 13" iPad black while showing FEWER posters than a phone does. The
// geometry that follows from that — poster widths, the list collage, the
// collapsing cover — lives in `components/profile-template.tsx`, which draws
// this screen and everybody else's profile from the same code.

// live from the database — un/marking anything updates these
function movieClockNow() {
  const m = computeMovieStats();
  return { watched: m.watched, ...m.clock };
}

/** The Plus cloud-backup banner, closed for good by its ✕ (the 'off' kind only). */
const PLUS_BACKUP_DISMISSED = 'plusBackupBannerDismissed';

/** What the Plus backup banner should say right now; null for no banner. */
function plusBackupState(): 'off' | 'stalled' | null {
  if (!isPlus()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { backupDestination, lastServerBackupAt, serverBackupFailing } = require('@/cloud-backup') as typeof import('@/cloud-backup');
  if (backupDestination() == null) return getMeta(PLUS_BACKUP_DISMISSED) === '1' ? null : 'off';
  // A DAY OF GRACE. One failed run is a tunnel or a train; the catch-up on open
  // and the 60 s timer retry by themselves, so the banner waits until no copy
  // has landed for a day (14 Oct).
  const last = lastServerBackupAt();
  return last == null || (serverBackupFailing() && Date.now() - last > 24 * 60 * 60 * 1000) ? 'stalled' : null;
}
const GOAL_BANNER_CLOSED = 'goalBannerClosed';
const LIST_HOLES_CLOSED = 'listHolesBannerClosed';
/** Once per launch: the hold question is not worth asking on every tab switch. */
let askedAboutHold = false;

export default function Profile() {
  return (
    <FoldSplit>
      <ProfileScreen />
    </FoldSplit>
  );
}

function ProfileScreen() {
  const detail = useDetailRouter();
  // Shows row: the SAME order as the all-shows grid (most recent watch first),
  // so the two screens never disagree. Shows sharing a watch timestamp break
  // the tie by episode count; shows never watched (no date) fall to the end.
  const recentShows = getShowProgress()
    .filter((sp) => (sp.lastWatchedAt ?? sp.addedAt) != null)
    .sort(
      (a, b) =>
        (b.lastWatchedAt ?? '').localeCompare(a.lastWatchedAt ?? '') ||
        Math.max(b.watched, b.episodesSeen) - Math.max(a.watched, a.episodesSeen),
    );
  // re-read the db each time the tab regains focus (photo/name edits, new watches)
  const [, setTick] = useState(0);
  /*
   * How many list entries still have no name. State React SETS, never a
   * render-time read invalidated by a counter: the React Compiler memoises such
   * a call against its arguments, and naming a counter in a dependency list
   * does not save it because the call never uses it. Refreshed on focus, where
   * every other read on this screen happens.
   */
  const [listHoles, setListHoles] = useState(0);
  // How many holes the ✕ closed: more than this and the banner has news again.
  const [listHolesClosed, setListHolesClosed] = useState(0);
  // UX #4: a fresh start's first real screen is this one, and it led with Plus
  // and Join before there was anything to be Plus or social about. State, not a
  // render-time read — the React Compiler would memoise a bare hasLibrary().
  const [emptyLibrary, setEmptyLibrary] = useState(() => !hasLibrary());
  // gentle nudge when the library has no delete-proof copy — re-checked on
  // focus so it disappears right after the user turns iCloud on
  const [cloudOff, setCloudOff] = useState(false);
  // Android has no iCloud auto-backup — nudge to export instead, only when
  // there's new un-exported data (clears right after an export)
  const [backupOverdue, setBackupOverdue] = useState(false);
  // A Plus subscriber whose cloud backup is off, or has not worked lately —
  // they paid for it, so the profile says so rather than Settings alone.
  const [plusBackup, setPlusBackup] = useState<'off' | 'stalled' | null>(null);
  /** Lazy initialiser, not a render-time read: see the note where it is passed. */
  const [arrangement, setArrangement] = useState<Placed[]>(() =>
    normalise(parseLayout(savedArrangement()), SHELF_KEYS),
  );
  // one-time nudge when the app's shared TheTVDB key stops working and the user
  // hasn't added their own — dismissible, and clears itself if the key recovers
  const [tvdbFailed, setTvdbFailed] = useState(false);
  // reminders off — the third possible banner. Re-read on focus so it clears
  // as soon as they're switched on from Settings.
  const [notifOff, setNotifOff] = useState(false);
  /** Today's puzzle, not played yet — state set on focus, so coming back
   *  from playing it clears the bar (the React Compiler trap, CLAUDE.md). */
  const [puzzleBanner, setPuzzleBanner] = useState<{ streak: number } | null>(null);
  // THE YEARLY GOAL, OFFERED ONCE. It lives in Settings and in the block
  // picker, and arranging blocks is Plus — so a free member never met it.
  // Gone for good on ✕, and gone by itself once a goal for this year exists.
  const [goalOffer, setGoalOffer] = useState(false);
  // "New: Activity" — closed or answered, read on focus (Compiler trap).
  const [activityNews, setActivityNews] = useState({ closed: true, answered: true });
  const [goalOnPage, setGoalOnPage] = useState(false);
  const [puzzleOnPage, setPuzzleOnPage] = useState(false);
  const [puzzleSnap, setPuzzleSnap] = useState('');
  // Watching together (22 Oct): the block's snapshot ('' = not on the page),
  // and whether a Plus owner took it off their arrangement.
  const [togetherSnap, setTogetherSnap] = useState('');
  const [togetherRemoved, setTogetherRemoved] = useState(false);
  const readTogetherRemoved = () => {
    const saved = parseLayout(savedArrangement());
    return saved != null && saved.known.includes('together') && !saved.items.some((p) => p.id === 'together');
  };
  // The backup warning can be put away for a week, never for good: losing a
  // library is the one thing this app must keep saying out loud (8 Oct).
  const [backupSnoozed, setBackupSnoozed] = useState(false);
  // The community half of this screen, when there is one. The handle is read
  // synchronously from `meta` (it is already on the device); the counts are the
  // one thing only the server knows, so they arrive after a round trip and the
  // row simply shows the handle until they do.
  const [community, setCommunity] = useState<PublicProfile | null>(null);
  /**
   * The lists this person builds WITH OTHER PEOPLE.
   *
   * They live on the server, not in SQLite, so they cannot come from
   * `getCustomLists()` with the rest — and leaving them out meant a stranger
   * visiting this profile saw a shared list on it while its own owner, looking
   * at the same profile, was told "no lists yet".
   *
   * Fetched rather than read, so it starts empty and fills in. That is the
   * right way round: the local lists draw immediately and the shared ones join
   * them, instead of the whole shelf waiting on a network call.
   */
  const [sharedLists, setSharedLists] = useState<SharedListRow[]>([]);
  // Read on focus into state, never in render: the Compiler memoises a bare
  // getMeta() against its arguments and the swatch picked in Appearance would
  // not appear here until a full relaunch. See CLAUDE.md.
  /** One-way, like `plusAnnounced`: dismissed once is dismissed for good. */
  const [discordSeen, setDiscordSeen] = useState(() => getMeta(DISCORD_SEEN_KEY) === '1');
  const [themeColor, setThemeColor] = useState<string | null>(() => getMeta('profileThemeColor') || null);
  // State, re-read on focus: coming back from the banner adjuster must redraw.
  const [coverFrame, setCoverFrame] = useState(() => parseCoverFrame(getMeta('coverFrame')));
  // The partner colour, when the artwork had one. See `secondaryAccent`.
  const [themeSecondary, setThemeSecondary] = useState<string | null>(() => getMeta('profileThemeSecondary') || null);
  // A padlock beside the name. The switch is three screens away in Edit
  // profile, so without this the only way to know it is still on is to go and
  // look — which is a poor state for a privacy control to leave somebody in.
  const [isPrivate, setIsPrivate] = useState(() => getMeta(PRIVATE_PROFILE_KEY) === '1');
  // Read on focus, never in render: a walk of every watch date is not a thing
  // to repeat on each re-render, and the Compiler would cache it stale anyway.
  const [dayCounts, setDayCounts] = useState<Map<string, number>>(() => new Map());
  // In state rather than read during render: the lint rule against reading the
  // clock in render is right, and the grid only has to be correct per focus.
  const [today, setToday] = useState(todayISO);
  const [yearSeen, setYearSeen] = useState(() => getMeta(WRAPPED_SEEN_YEAR_KEY));
  const [finalSeen, setFinalSeen] = useState(() => getMeta(WRAPPED_SEEN_FINAL_KEY));
  // Which month the grid is showing. Starts at the current one and is NOT
  // reset on focus — coming back from a show should not throw away the month
  // somebody navigated to.
  // The half of the year today is in — Jan–Jun or Jul–Dec — not "the last six
  // months", which is six months of nothing in particular and slides under the
  // reader every month.
  const [heatEnd, setHeatEnd] = useState(() => halfEnd(monthOf(todayISO())));
  const [profileLayout, setProfileLayout] = useState<ProfileLayout>(() => asProfileLayout(getMeta('profileThemeLayout')));
  /**
   * The reconnection matches and how many of them have been acknowledged, in
   * ONE piece of state so they cannot disagree with each other for a frame.
   *
   * In state and re-read on focus, not read during render, for the reason the
   * swatch above gives: the Compiler memoises a bare `getMeta` against its
   * arguments, and `setTick` does not invalidate it — so a banner dismissed
   * here, or matches found by the screen this banner opens, would go on
   * showing the old answer until a relaunch. See CLAUDE.md.
   */
  const [friendState, setFriendState] = useState(() => ({
    matches: lastFriendMatches(),
    seen: getMeta(RECONNECT_SEEN_KEY),
  }));
  /**
   * ACTIVITY, SWITCHED OFF IN EDIT PROFILE.
   *
   * The one entry in `hidden_sections` that acts here rather than on a
   * visitor's screen, and it has to: the heatmap is never published, so there
   * is no public Activity band for the server to withhold. Hidden means hidden
   * from the only person who can see it — which is exactly what somebody who
   * hands their phone to a friend is asking for.
   *
   * Read on focus into state, never in render, for the reason the swatch above
   * gives: the Compiler memoises a bare `getMeta`.
   */
  const [activityHidden, setActivityHidden] = useState(() =>
    sectionHidden(parseHiddenSections(getMeta(HIDDEN_SECTIONS_KEY)), 'activity'),
  );
  // Everything I watch: off until switched on in Edit profile (27 Oct).
  const [everythingOn, setEverythingOn] = useState(() => getMeta(EVERYTHING_ON_PROFILE_KEY) === '1');
  // Settings → Simple view: counts only, none of the extras (see SIMPLE_VIEW_KEY).
  const [simple, setSimple] = useState(() => getMeta(SIMPLE_VIEW_KEY) === '1');
  // Only for a joined profile: without an account there is no joining date to
  // state, and the local library's age is a different fact.
  // THE JOIN DATE IS REMEMBERED: it never changes, and waiting for the server
  // to say it again made the name block jump on every open. Read once here;
  // written whenever the server answers.
  const [joinedAtSaved] = useState(() => getMeta('communityJoinedAt') || null);
  const joinedAt = community?.created_at ?? joinedAtSaved;
  const joinedLabel = joinedAt ? t('profile.joined', { date: monthYear(joinedAt) }) : null;
  /*
   * THE ADD SHEET CANNOT REACH THE FOCUS EFFECT. It is a transparentModal, so
   * this screen is never blurred while it is open and the effect below does not
   * re-fire when it closes — a widget added there was in SQLite and nowhere on
   * screen. The sheet announces its save instead; see `onLayoutSaved`. The
   * focus re-read stays: it covers everything that is not the sheet.
   */
  useEffect(
    () =>
      onLayoutSaved(() => {
        setArrangement(normalise(parseLayout(savedArrangement()), SHELF_KEYS));
        setTogetherRemoved(readTogetherRemoved());
      }),
    [],
  );
  /* "OpenTV Backup is on" lands while this tab is focused, so the focus
     re-read below never sees it and "isn't backed up" stood under the alert. */
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const backup = require('@/cloud-backup') as typeof import('@/cloud-backup');
    return backup.onBackupDestination(() => {
      if (backup.backupDestination() == null) return;
      setCloudOff(false);
      setBackupOverdue(false);
      setPlusBackup(null);
    });
  }, []);
  /* A screen you never leave never re-queries, and sync lands in SQLite
     without telling anybody. `setTick` is state React sets, which is the only
     kind of invalidation that survives the React Compiler here. */
  useRemoteChange(() => {
    setTick((t) => t + 1);
    // A DESIGN FROM ANOTHER DEVICE lands in `meta` while this tab is open:
    // the same reads the focus refresh does, so it shows without leaving.
    setThemeColor(getMeta('profileThemeColor') || null);
    setThemeSecondary(getMeta('profileThemeSecondary') || null);
    setProfileLayout(asProfileLayout(getMeta('profileThemeLayout')));
    setArrangement(normalise(parseLayout(savedArrangement()), SHELF_KEYS));
    setGoalOnPage(goalShownOnProfile());
  });
  /*
   * A SECOND PHONE THAT STARTED FRESH is holding its library back from the
   * profile (see `libraryLooksSmaller`). Asked here, once per launch: restoring
   * or importing is what they almost certainly want, and "use this phone" is
   * the honest third answer for somebody who really did start over.
   *
   * OR ANOTHER OF THEIR PHONES PUBLISHES THIS PROFILE (backend 0052): the same
   * place, once per launch, and gentler still — nothing is blocked, this phone
   * keeps tracking, commenting and following. Plus makes the question go away
   * (sync: one library on both, and the publisher clears the hold itself, so
   * a subscriber is never asked); "make this phone main" takes publishing
   * over; "not now" is a perfectly good answer.
   */
  useFocusEffect(
    useCallback(() => {
      if (askedAboutHold) return;
      const reason = publishHeld();
      if (!reason || (reason === 'other_device' && isPlus())) return;
      askedAboutHold = true;
      if (reason === 'smaller') {
        Alert.alert(t('publishHold.title'), t('publishHold.body'), [
          { text: t('publishHold.restore'), onPress: () => router.push('/restore') },
          { text: t('publishHold.import'), onPress: () => router.push('/import') },
          { text: t('publishHold.useThis'), style: 'destructive', onPress: releasePublishHold },
        ]);
        return;
      }
      Alert.alert(t('publishOtherDevice.title'), t('publishOtherDevice.body'), [
        // Only where the tier can be bought — the gate `requirePlus` keeps.
        ...(PLUS_AVAILABLE
          ? [{ text: t('publishOtherDevice.seePlus'), onPress: () => router.push('/paywall?from=publish') }]
          : []),
        { text: t('publishOtherDevice.makeMain'), onPress: releasePublishHold },
        { text: t('publishOtherDevice.notNow'), style: 'cancel' as const },
      ]);
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      // AFTER the screen that is closing has finished closing. Re-reading the
      // library is a heavy render; done the instant focus returned, it ran in
      // the middle of a film's swipe-down and froze it for a second (2 Oct).
      const refresh = setTimeout(() => {
        setTick((t) => t + 1);
        setEmptyLibrary(!hasLibrary());
        setCoverFrame(parseCoverFrame(getMeta('coverFrame')));
      }, 380);
      /*
       * ONCE PER INSTALL, HERE, because this is the screen that needs it.
       *
       * A list stored a film it could not NAME as nothing at all, so on a
       * library imported before that was fixed there are no uuids to ask the
       * server about, and the banner below correctly offers nothing. This reads
       * them back out of the preserved export.
       *
       * It lived in the launch chain first and never ran: that chain is one
       * long `await` sequence behind `runAfterInteractions`, and anything that
       * throws earlier in it silently skips everything after it. Put where the
       * result is actually used, it either works or is visibly broken.
       *
       * Async, so the tab paints first and the count arrives after — a banner
       * appearing a moment late is invisible; a frozen tab is not.
       */
      void (async () => {
        try {
          /*
           * VERSIONED, not a boolean. A plain "done" flag is stamped by
           * whatever the recovery was on the day it first ran — including a
           * version that found nothing because the export had not been read
           * properly yet — and then no later fix can ever run, because the
           * flag says the job is finished. Bump this when the recovery learns
           * to find more.
           */
          if (getMeta('listUuidsRecovered') !== LIST_UUID_REV) {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { originalZipBytes } = require('@/migrations') as typeof import('@/migrations');
            const bytes = await originalZipBytes();
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { rebuildImportedListsFromZip } = require('@/importer') as typeof import('@/importer');
            rebuildImportedListsFromZip(bytes && bytes !== 'none' ? bytes : undefined);
            // Stamped whatever the outcome. No ZIP, or nothing missing, must not
            // mean unzipping the whole export on every visit to this tab.
            setMeta('listUuidsRecovered', LIST_UUID_REV);
          }
        } catch {
          // The lists are exactly as they were.
        }
        setListHoles(unresolvedUuids(getCustomLists() as unknown as RepairableList[], 5000).length);
      })();
      setListHolesClosed(Number(getMeta(LIST_HOLES_CLOSED) ?? 0));
      setThemeColor(getMeta('profileThemeColor') || null);
      setThemeSecondary(getMeta('profileThemeSecondary') || null);
      setIsPrivate(getMeta(PRIVATE_PROFILE_KEY) === '1');
      setDayCounts(watchDayCounts());
      setToday(todayISO());
      // Re-read: opening the year from a notification or the picker stamps
      // these too (wrapped.tsx), and the card must not outlive that.
      setYearSeen(getMeta(WRAPPED_SEEN_YEAR_KEY));
      setFinalSeen(getMeta(WRAPPED_SEEN_FINAL_KEY));
      setProfileLayout(asProfileLayout(getMeta('profileThemeLayout')));
      /*
       * RE-READ THE ARRANGEMENT. It was held in state and initialised ONCE, so
       * the Add sheet wrote a new widget to SQLite, came back, and this screen
       * carried on drawing the arrangement it had loaded at startup — adding a
       * widget did visibly nothing.
       *
       * It belongs in this effect for the same reason every other line here
       * does: the screen owns no data, it re-queries on focus, and anything
       * that skips that is a value which silently stops matching the database.
       */
      setArrangement(normalise(parseLayout(savedArrangement()), SHELF_KEYS));
      setActivityHidden(sectionHidden(parseHiddenSections(getMeta(HIDDEN_SECTIONS_KEY)), 'activity'));
      setEverythingOn(getMeta(EVERYTHING_ON_PROFILE_KEY) === '1');
      setSimple(getMeta(SIMPLE_VIEW_KEY) === '1');
      setFriendState({ matches: lastFriendMatches(), seen: getMeta(RECONNECT_SEEN_KEY) });
      setTvdbFailed(tvdbKeyFailed() && !userTvdbKey() && getMeta('tvdbNudgeDismissed') !== '1');
      setNotifOff(!notificationsEnabled() && getMeta('notifyNudgeDismissed') !== '1');
      const banner = puzzleBannerNow();
      setPuzzleBanner(banner);
      // The banner leads to the puzzle: have today's frame on disk before the tap.
      if (banner) void warmTodaysPicture();
      setActivityNews({ closed: getMeta(ACTIVITY_BANNER_CLOSED) === '1', answered: getMeta(ACTIVITY_INTRO_ANSWERED) === '1' });
      setGoalOnPage(goalShownOnProfile());
      setPuzzleOnPage(puzzleStreakOnProfile());
      // A SNAPSHOT, so the block redraws when you come back from a game: it
      // reads meta inside renderWidget, and the compiler keeps that read until
      // one of its arguments changes — this string is that argument.
      setPuzzleSnap(`${JSON.stringify(puzzleBlockValue())}|${JSON.stringify(streakInfo())}|${JSON.stringify(todaysArt())}`);
      setTogetherSnap(profileTogetherSnapshot());
      setTogetherRemoved(readTogetherRemoved());
      // Either year: a goal already set for next year has answered the question.
      setGoalOffer(
        getMeta(GOAL_BANNER_CLOSED) !== '1' &&
          !hasGoal(goalFor(new Date().getFullYear())) &&
          !hasGoal(goalFor(new Date().getFullYear() + 1)),
      );
      setBackupSnoozed(Date.now() - Number(getMeta(BACKUP_SNOOZE_KEY) || 0) < WEEK_MS);
      /*
       * A COPY IS A COPY, WHEREVER IT IS.
       *
       * These two banners ask "is iCloud on" and "have you exported lately",
       * and neither used to know about cloud backup — so somebody who pays for
       * Plus, has it switched on, and whose library is already off the phone
       * was told "Your library isn't backed up" and sent to iCloud. Wrong, and
       * aimed at precisely the people who paid to stop seeing it.
       *
       * `backupDestination()` is set only by a connection that has proved
       * itself: ours uploads on the spot, WebDAV PUTs a real file. So a
       * destination here means a copy exists.
       */
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { backupDestination } = require('@/cloud-backup') as typeof import('@/cloud-backup');
      const offDevice = backupDestination() != null;
      setPlusBackup(plusBackupState());
      if (offDevice) {
        setCloudOff(false);
        setBackupOverdue(false);
      } else if (icloudSupported()) {
        void icloudAvailableAsync()
          .then((on) => setCloudOff(!on))
          .catch(() => {});
      } else {
        setBackupOverdue(manualBackupOverdue());
      }
      // A no-op when not joined: `fetchProfile` needs a handle there is none
      // of, and it never rejects into this screen.
      const handle = getHandle();
      if (handle) {
        void fetchSharedLists()
          .then(setSharedLists)
          .catch(() => {
            // Offline, or not joined. The shelf simply shows the local lists,
            // which is what it did before these existed.
          });
        void fetchProfile(handle)
          .then((p) => {
            setCommunity(p);
            if (p?.created_at) setMeta('communityJoinedAt', p.created_at);
            /**
             * MIRROR WHAT THE SERVER SAYS ABOUT US, so the switches in Edit
             * profile and Settings are right on their first frame — offline
             * included, and on a phone that has just signed in to an account
             * whose privacy was set somewhere else. The server is the
             * authority; these two keys are only its echo.
             */
            setMeta(PRIVATE_PROFILE_KEY, p.is_private ? '1' : '');
            setMeta(HIDDEN_SECTIONS_KEY, JSON.stringify(asHiddenSections(p.hidden_sections)));

            /*
             * AND THE PROFILE'S DESIGN, BUT ONLY WHEN THIS PHONE HAS NONE.
             *
             * The theme colour and the arrangement are on the server -- they
             * have to be, or a visitor could not see them. This screen never
             * asked for them back, so reinstalling the app lost a profile the
             * server was still holding: the colour, the blocks, the lot. Found
             * the hard way, by reinstalling.
             *
             * ONLY WHEN LOCAL IS EMPTY, which is the whole subtlety. Adopting
             * the server's copy on every fetch would fight the person editing:
             * they rearrange, the next focus pulls the old arrangement back,
             * and their change appears to have been rejected. A fresh install
             * has nothing, and that is exactly when the server's copy is the
             * best answer available.
             */
            if (!getMeta('profileThemeColor') && p.theme_color) {
              setMeta('profileThemeColor', p.theme_color);
              setThemeColor(p.theme_color);
            }
            if (!savedArrangement() && p.widgets) {
              saveArrangement(p.widgets);
              setArrangement(normalise(parseLayout(p.widgets), SHELF_KEYS));
            }
          })
          .catch((e: unknown) => {
            /**
             * THE ONLY PLACE A DELETED ACCOUNT CAN BE NOTICED.
             *
             * `signOutLocally()` is otherwise reached only from the `write()`
             * wrappers, on `unauthenticated`. Neither half of that fires when an
             * account is deleted server-side, which is what moderation does:
             * the session token is verified with zero I/O (see
             * backend/src/middleware.ts) so it stays cryptographically valid,
             * and the handler then finds no row and answers `not_found` — which
             * is not `needsSignIn`. Reads swallow it, this catch swallowed it,
             * and the phone went on claiming to be signed in until the token
             * expired. `community-session.ts` says the mismatch "resolves
             * itself"; it does not, and this is where it now does.
             *
             * ONLY FOR YOUR OWN HANDLE, which is what `getHandle()` returns. A
             * 404 for somebody else means they blocked you, you blocked them,
             * or they are gone — none of which says anything about your
             * session, and signing you out for it would be a stranger's account
             * ending yours.
             *
             * Everything else — a tunnel, a captive portal, a 502 — still falls
             * through to the handle alone, which is true and still tappable.
             *
             * AND A 404 FOR YOUR OWN HANDLE IS NOT PROOF EITHER (21 Oct). The
             * handle above was read when this focus began; an email sign-up
             * renames `user_p_…` to the imported name a moment later, so the
             * fetch asks for a name that has just stopped existing and every
             * new email account was signed straight back out. So ask
             * `GET /v1/me`, which is keyed on the session, not the name: a
             * deleted account answers 401 (or `not_found`) and
             * `refreshSession` signs out; a renamed one answers with the new
             * handle, which it stores.
             */
            if (e instanceof ApiError && e.code === 'not_found') void refreshSession().catch(() => {});
          });
      }
      return () => clearTimeout(refresh);
    }, []),
  );

  // Only ONE banner at a time: three stacked yellow bars read as nagging.
  // Ordered by what ignoring it costs — see topBanner.
  const banner = topBanner({
    cloudOff: cloudOff && !backupSnoozed,
    backupOverdue: backupOverdue && !backupSnoozed,
    notificationsOff: notifOff,
    plusBackup,
  });
  const snoozeBackup = () => {
    setMeta(BACKUP_SNOOZE_KEY, snoozeStamp());
    setBackupSnoozed(true);
  };
  // Deliberately NOT part of topBanner's one-at-a-time rule: that rule ranks
  // three warnings about data the user could lose, and this is an invitation.
  // Shown to anyone not already in the community who has not closed it —
  // including someone who tapped "Not now", for whom this is the way back.
  // Both hooks read unconditionally — `&&` between two hook calls would
  // short-circuit the second and break the rules of hooks.
  const joinedCommunity = useJoined();
  const communityDismissed = useCommunityBannerDismissed();
  /* SIGNED OUT BY THE SERVER wins over the invitation, and ignores whether the
     invitation was ever closed: "join us" and "you were signed out" are
     different news, and the second is the one somebody needs to hear. */
  const signedOutByServer = useSignedOutByServer();
  const signedOutBanner = !joinedCommunity && signedOutByServer;
  const communityBanner = !joinedCommunity && !communityDismissed && !signedOutBanner && !emptyLibrary;

  /*
   * THE FILMS THE EXPORT COULD NOT NAME — for libraries imported BEFORE this
   * existed. New imports repair themselves on the way in; everybody already
   * here has lists with holes in them and no way to know it.
   *
   * Counted from what is already in memory, so it costs nothing and needs no
   * network call to decide whether to appear. A tap repairs what the catalogue
   * knows, and the catalogue does not have every film, so its ✕ closes it for
   * this count (30 Oct): a bar that could never go away was a nag, not a fix.
   * More holes than that bring it back.
   */
  const [repairing, setRepairing] = useState(false);
  const repairListsNow = () => {
    tapLight();
    setRepairing(true);
    void (async () => {
      try {
        /*
         * TWO STEPS, ONE TAP. An older importer DROPPED the films it could not
         * name, so on an existing library there is nothing to ask the server
         * about until the uuids are recovered from the preserved ZIP. That read
         * is deliberately here rather than at launch: it is work nobody asked
         * for until they ask for it, and it costs one 50 KB csv rather than the
         * whole-import overlay a REIMPORT_REV bump would have imposed on
         * everybody.
         */
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { rebuildImportedListsFromZip } = require('@/importer') as typeof import('@/importer');
        rebuildImportedListsFromZip();
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { repairLists } = require('@/list-repair') as typeof import('@/list-repair');
        const out = await repairLists();
        if (out.fixed > 0) {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { fillMissingListPosters } = require('@/show-meta-fetch') as typeof import('@/show-meta-fetch');
          await fillMissingListPosters();
        }
        // "Nothing found" is a real answer and must not read as a failure: the
        // catalogue does not have every film, and the banner stays so it can be
        // tried again once it does.
        Alert.alert(
          t('profile.listFixTitle'),
          out.ran
            ? t(out.fixed > 0 ? 'profile.listFixDone' : 'profile.listFixNone', { count: out.fixed })
            : t('profile.listFixOffline'),
        );
      } finally {
        setRepairing(false);
        setListHoles(unresolvedUuids(getCustomLists() as unknown as RepairableList[], 5000).length);
      }
    })();
  };

  const turnOnReminders = () => {
    void enableEpisodeNotifications()
      .then((ok) => {
        if (ok) {
          setNotifOff(false);
          return;
        }
        // iOS already has a "no" on file — the prompt cannot be shown again
        Alert.alert(
          t('settings.app.notificationsOffTitle'),
          t('profile.notifOffBody'),
          [
            { text: t('common.later'), style: 'cancel' },
            { text: t('common.openSettings'), onPress: () => void Linking.openSettings() },
          ],
        );
      })
      .catch(() => {});
  };

  /**
   * The nudge, which now has a better answer than the one it was written for.
   *
   * It existed because exporting by hand was Android's ONLY backup, so "Export
   * now" was the whole offer. Drive backup makes that the second-best answer:
   * an export is a copy of today that goes stale the moment somebody watches
   * anything, and the person who needs a backup most is the least likely to
   * remember to repeat it. So the automatic option leads and the manual one
   * stays for people who want a file in their own hands.
   */
  const exportBackup = () => {
    Alert.alert(
      t('profile.backupTitle'),
      t('profile.backupBody'),
      [
        { text: t('common.later'), style: 'cancel' },
        {
          text: t('profile.exportNow'),
          onPress: () =>
            void shareLibraryExport()
              .then(() => setBackupOverdue(false))
              .catch((err) => Alert.alert(t('settings.data.exportFailedTitle'), err instanceof Error ? err.message : String(err))),
        },
        { text: t('profile.turnOnDrive'), onPress: () => router.push('/backup') },
      ],
    );
  };

  const movieClock = movieClockNow();
  const totals = getTotals();
  const tvClock = clockOf(totals.minutes);
  const recentMovies = watchedFilms(getMovies());
  // Everything I watch: the Shows and Films shelves' own rows, one rail, most
  // recently watched first. Keys say which screen a poster opens.
  const everythingShelf = useMemo(
    () =>
      everythingOn
        ? [
            ...recentShows.map((sp) => ({ key: `s:${sp.tvdbId}`, name: sp.name, uri: sp.posterUrl, last: sortableDate(sp.lastWatchedAt ?? sp.addedAt) })),
            ...recentMovies.map((m) => ({ key: `m:${m.name}`, name: m.title, uri: m.poster, last: lastWatchedKey(m) })),
          ].sort((a, b) => b.last.localeCompare(a.last))
        : [],
    [everythingOn, recentShows, recentMovies],
  );
  // a locally-created profile name overrides the imported one
  const username = getMeta('username') ?? profile.username;
  // seed content stays in the bundle; imported libraries carry their own
  // favorites (from the export's favorite lists) and downloaded photos.
  // a photo chosen in Edit profile wins over both.
  const seedLib = isSeedLibrary();
  // Render-safe subscription, so a purchase or a restore flips the chip on this
  // screen without a navigation — see the React Compiler note in `plus.ts`.
  const plus = usePlus();
  const screenW = useScreenWidth();
  /*
   * PLUS IS OFTEN LEARNED AFTER THIS TAB OPENS — a fresh sign-in resolves the
   * entitlement a moment later — and the focus read above had already decided
   * "not Plus", so a PLUS badge stood over the free tier's iCloud banner until
   * the next launch. Set from the subscription's callback, never read in
   * render, so the React Compiler has nothing to memoise away.
   */
  useEffect(() => subscribePlus(() => setPlusBackup(plusBackupState())), []);
  /*
   * THE SEASON'S LOOK, as state read on focus — a render-time read of meta
   * would be memoised by the React Compiler and never change. Coming back
   * from Appearance, or after the event switches, re-reads it.
   */
  const [season, setSeason] = useState(() => ({ deco: currentDecoration(plus), look: currentLook(plus) }));
  useFocusEffect(
    useCallback(() => {
      setSeason({ deco: currentDecoration(plus), look: currentLook(plus) });
    }, [plus]),
  );
  const plusUi = usePlusUi();
  // Read once at mount; the card hides itself through state so the tap feels
  // instant rather than waiting for a re-read on the next focus.
  const [plusSeen, setPlusSeen] = useState(plusAnnouncementSeen);
  const avatarUri = profileImageUri('avatar');
  // A moving banner is Plus, so it stops moving when Plus stops. The rule lives
  // in `visibleCoverUri` because it has to be the same one Edit Profile uses.
  // STATE, NOT A RENDER-TIME READ: a banner that arrives from another device
  // changes the file under the same `plus`, which a memoised call would miss.
  const [coverUri, setCoverUri] = useState(() => visibleCoverUri(plus));
  useFocusEffect(
    useCallback(() => {
      setCoverUri(visibleCoverUri(plus));
    }, [plus]),
  );
  useRemoteChange(() => setCoverUri(visibleCoverUri(plus)));
  // While the adjuster is open over this tab: its size and background reshape
  // the page here; the moves themselves go straight to the banner image.
  const liveShape = useLiveCoverShape();
  // Theme colours picked while this tab sits under the adjuster: repaint now.
  useEffect(
    () =>
      onProfileThemeChanged(() => {
        setThemeColor(getMeta('profileThemeColor') || null);
        setThemeSecondary(getMeta('profileThemeSecondary') || null);
      }),
    [],
  );
  // favorites in your original TV Time order (all 9, incl. untracked shows)
  const favShows = seedLib
    ? seed.favoriteShows
    : getFavoriteShows().map((s) => ({ tvdbId: s.tvdbId, name: s.name, poster: s.posterUrl }));
  // `title` is the name in the reader's language (see `displayTitle`); the
  // seed library has none, and `name` stands in.
  type PosterItem = { name: string; poster: string | null; title?: string };
  const favMovies: PosterItem[] = seedLib ? seed.favoriteMovies.items : getFavoriteMovies();
  // EVERY list, in the order the Lists screen shows them — the band is a pager.
  // PINNED FIRST, here too. The band draws the first list, and a pin that only
  // moved a row on the Lists screen would leave the profile — the place the pin
  // is FOR — showing a different one.
  const allLists = sortLists(seedLib ? seed.lists : getCustomLists(), 'custom');
  // social counts: imported libraries carry their own (friend.csv + the
  // followers mined from notifications + the comments table)
  /** The archive's people, as `mergedFollowTotal` wants them. */
  const metaPeople = (key: string): { id: string }[] => {
    try {
      const rows = JSON.parse(getMeta(key) ?? '[]') as { id?: unknown }[];
      return Array.isArray(rows) ? rows.filter((r) => typeof r?.id === 'string').map((r) => ({ id: r.id as string })) : [];
    } catch {
      return [];
    }
  };
  const metaLen = (key: string) => {
    try {
      return (JSON.parse(getMeta(key) ?? '[]') as unknown[]).length;
    } catch {
      return 0;
    }
  };
  /**
   * THE ONLY "you" in the app.
   *
   * These three used to be the imported TV Time numbers and nothing else,
   * while a second screen showed the server's — so a joined user had two
   * profiles that disagreed, and the community one said "0 followers" to
   * somebody with eight. There is one profile now: this band, counting the
   * merged list that `/following` actually shows (see `mergedFollowTotal`).
   *
   * A user who has NOT joined keeps exactly what they had — their own import,
   * read from this phone, with no request made and nothing on a server to ask
   * about. That is the promise, and it is why these are conditionals rather
   * than a single server read.
   */
  const archiveFollowing = metaPeople('tvtimeFollowingNames');
  const archiveFollowers = metaPeople('tvtimeFollowers');
  const matches = friendState.matches;
  const serverCounts = joinedCommunity ? (community?.counts ?? null) : null;

  const followingCount = seedLib
    ? profile.following
    : serverCounts
      ? mergedFollowTotal(archiveFollowing, matches, serverCounts.following)
      : metaLen('tvtimeFriends');
  const followersCount = seedLib
    ? profile.followers
    : serverCounts
      ? mergedFollowTotal(archiveFollowers, matches, serverCounts.followers)
      : metaLen('tvtimeFollowers');
  /**
   * NEVER THE SMALLER OF THE TWO.
   *
   * The server's count is the archive's plus anything written on another
   * device, so once the upload has caught up it is the complete number. But it
   * arrives a moment after the screen paints, and until then the local count is
   * shown — so a server number that is temporarily LOWER (an upload still in
   * flight, a phase that has not run yet) made the figure count DOWN in front
   * of the user: 4 comments on open, 3 a heartbeat later. That reads as "my
   * comments are disappearing", which is the one thing an archive app must
   * never say.
   *
   * Taking the larger is honest in both directions: the local rows exist on
   * this phone whatever the server currently holds, and anything the server
   * knows beyond them is real too.
   */
  /**
   * THE NUMBER THE SCREEN BELOW IT DRAWS, and nothing else.
   *
   * This used to be `max(local, server)`, which was two disagreements wearing
   * one number: the server counts replies and the archive does not, and a
   * comment written in the app reached the server before it reached the phone.
   * So it read five over a list of four, and jumped from four to five while the
   * backfill landed. `addOwnComment` and `syncOwnComments` keep the archive
   * complete now, so the local count is the honest one.
   */
  const commentCount = seedLib ? profile.comments : getCommentCount();

  /**
   * The banners. Owner-only — they are prompts to fix something on THIS phone,
   * so there is nothing to say about them on somebody else's profile.
   */
  /**
   * LAST MONTH'S RECAP, offered on the owner's own profile from the 1st.
   *
   * On the profile rather than as a push because it is a nice thing, not an
   * urgent one, and it belongs where the rest of somebody's own numbers are.
   * Owner-only for free: `banners` is a slot a public profile never fills.
   */
  /*
   * AND ONLY IF THE MONTH HAS A RECAP IN IT. `wrappedTooQuiet` refuses a
   * period under `WRAPPED_MIN_ITEMS`, but the BANNER never consulted it — so
   * an EMPTY month was still advertised here, and tapping it led straight to
   * the screen's own "too quiet, pick another period". Offering something and
   * then refusing it is worse than saying nothing.
   *
   * The bar is deliberately low (one watch): a thin month still makes a real
   * recap, because `wrappedSlides` drops the cards it cannot fill. This only
   * catches the month that holds nothing at all.
   */
  const dueMonth = wrappedToOffer(today, getMeta(WRAPPED_SEEN_KEY));
  const offerMonth = dueMonth != null && watchedInMonth(dueMonth) >= WRAPPED_MIN_ITEMS ? dueMonth : null;
  const dismissWrapped = () => {
    if (offerMonth != null) setMeta(WRAPPED_SEEN_KEY, offerMonth);
    setTick((n) => n + 1);
  };

  /**
   * THE YEAR, from 1 December (2.0.3), for everybody. Its own key, so
   * answering November's card does not silence the year's, and the other way
   * round: on 1 December both are owed, and they are two different recaps.
   *
   * The answered year is held in STATE, not read from `meta` in render: the
   * Compiler memoises that read and `setTick` cannot invalidate it, so the
   * card would outlive its own ✕ (see CLAUDE.md).
   */
  /*
   * Both year cards need a year WORTH announcing (`wrappedYearWorthNudge`):
   * ten episodes or three films. Below that the picker still offers it.
   */
  const dueYear = wrappedYearToOffer(today, yearSeen);
  const offerYear = dueYear != null && wrappedYearWorthNudge(watchedInPeriodSplit(dueYear)) ? dueYear : null;
  const dismissWrappedYear = () => {
    if (offerYear == null) return;
    setMeta(WRAPPED_SEEN_YEAR_KEY, offerYear);
    setYearSeen(offerYear);
  };
  /*
   * THE YEAR, COMPLETE, through January (2.0.3). A stage of its own: the
   * December card was "so far", and Christmas is the busiest fortnight of a
   * viewer's year, so the finished one is news even to somebody who opened it.
   */
  const dueFinal = wrappedFinalToOffer(today, finalSeen);
  const offerFinal = dueFinal != null && wrappedYearWorthNudge(watchedInPeriodSplit(dueFinal)) ? dueFinal : null;
  const dismissWrappedFinal = () => {
    if (offerFinal == null) return;
    setMeta(WRAPPED_SEEN_FINAL_KEY, offerFinal);
    setFinalSeen(offerFinal);
  };

  /**
   * FRIENDS FROM TV TIME WHO ARE HERE NOW.
   *
   * Counted, not flagged: dismissing at two matches must not silence the news
   * when a third arrives. `reconnectBannerCount` holds that rule, and opening
   * the screen stamps the same key, so reading the list counts as being told.
   */
  const reconnectCount = reconnectBannerCount(matches.length, friendState.seen);
  const dismissReconnect = () => {
    const seen = String(matches.length);
    setMeta(RECONNECT_SEEN_KEY, seen);
    setFriendState((s) => ({ ...s, seen }));
  };

  /* THE THEME REACHES THE NOTICES. A Plus profile tints its page and its
     cards from the banner; these sat on top in the app's flat grey card and
     read as pasted on (12 Oct). Same blend as the page, a step stronger, with
     a hairline in the theme so the card still separates from the wash. */
  const themedNotice =
    plus && themeColor != null
      ? { backgroundColor: mixHex(colors.bg, themeColor, 0.26), borderWidth: 1, borderColor: mixHex(colors.bg, themeColor, 0.55) }
      : null;
  /*
   * EVERY BANNER IS ONE ELEMENT WITH A "DISMISS" ACTION. The ✕ inside each is
   * a button a sighted thumb finds and VoiceOver cannot — a Pressable is a
   * leaf to it — so the close is offered as a custom action on the bar as
   * well (see `a11y.ts`). The ✕ keeps its own label for TalkBack, which does
   * reach it.
   */
  const dismissPlusBackup = () => {
    setMeta(PLUS_BACKUP_DISMISSED, '1');
    setPlusBackup(null);
  };
  const dismissNotifNudge = () => {
    setMeta('notifyNudgeDismissed', '1');
    setNotifOff(false);
  };
  const dismissDiscord = () => {
    setMeta(DISCORD_SEEN_KEY, '1');
    setDiscordSeen(true);
  };
  const dismissPlusAnnounce = () => {
    markPlusAnnounced();
    setPlusSeen(true);
  };
  const dismissCommunity = () => {
    dismissCommunityBanner();
    setTick((n) => n + 1);
  };
  const dismissListHoles = () => {
    setMeta(LIST_HOLES_CLOSED, String(listHoles));
    setListHolesClosed(listHoles);
  };
  const dismissTvdbNudge = () => {
    setMeta('tvdbNudgeDismissed', '1');
    setTvdbFailed(false);
  };
  const dismissActivityNews = () => {
    setMeta(ACTIVITY_BANNER_CLOSED, '1');
    setActivityNews((s) => ({ ...s, closed: true }));
  };
  const dismissPuzzle = () => {
    closePuzzleBanner();
    setPuzzleBanner(null);
  };
  const puzzleText = puzzleBanner
    ? puzzleBanner.streak > 0
      ? t('puzzleStreak.bannerKeep', { count: puzzleBanner.streak })
      : t('puzzleStreak.bannerNew')
    : '';
  const banners = (
    <>
      {reconnectCount > 0 && (
        <Pressable
          style={[styles.wrappedBanner, themedNotice]}
          accessibilityRole="button"
          // Spelled out so the emoji in front is not read as "waving hand".
          accessibilityLabel={`${t('community.reconnect.bannerTitle', { count: reconnectCount })}, ${t('community.reconnect.bannerBody')}`}
          {...a11yAction('dismiss', t('ui.dismiss'), dismissReconnect)}
          onPress={() => {
            tapLight();
            dismissReconnect();
            router.push('/reconnect');
          }}>
          <Text style={styles.wrappedEmoji}>👋</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrappedTitle}>
              {t('community.reconnect.bannerTitle', { count: reconnectCount })}
            </Text>
            <Text style={styles.wrappedBody}>{t('community.reconnect.bannerBody')}</Text>
          </View>
          {/* Its own hit area, like Wrapped's: dismissing must not open the
              thing being dismissed. */}
          <Pressable onPress={dismissReconnect} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={18} color={colors.dim} />
          </Pressable>
        </Pressable>
      )}
      {/* The year above the month: it is the rarer and bigger of the two,
          and on 1 December the one people came to post. */}
      {offerFinal != null && !simple && (
        <Pressable
          style={[styles.wrappedBanner, themedNotice]}
          accessibilityRole="button"
          accessibilityLabel={`${t('wrappedFinal.bannerTitle', { year: offerFinal })}, ${t('wrappedFinal.bannerBody')}`}
          {...a11yAction('dismiss', t('ui.dismiss'), dismissWrappedFinal)}
          onPress={() => {
            tapLight();
            dismissWrappedFinal();
            router.push(`/wrapped?year=${offerFinal}`);
          }}>
          <Text style={styles.wrappedEmoji}>🎆</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrappedTitle}>{t('wrappedFinal.bannerTitle', { year: offerFinal })}</Text>
            <Text style={styles.wrappedBody}>{t('wrappedFinal.bannerBody')}</Text>
          </View>
          <Pressable onPress={dismissWrappedFinal} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={18} color={colors.dim} />
          </Pressable>
        </Pressable>
      )}
      {offerYear != null && !simple && (
        <Pressable
          style={[styles.wrappedBanner, themedNotice]}
          accessibilityRole="button"
          accessibilityLabel={`${t('wrappedYear.bannerTitle', { year: offerYear })}, ${t('wrappedYear.bannerBody')}`}
          {...a11yAction('dismiss', t('ui.dismiss'), dismissWrappedYear)}
          onPress={() => {
            tapLight();
            dismissWrappedYear();
            router.push(`/wrapped?year=${offerYear}`);
          }}>
          <Text style={styles.wrappedEmoji}>🎉</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrappedTitle}>{t('wrappedYear.bannerTitle', { year: offerYear })}</Text>
            <Text style={styles.wrappedBody}>{t('wrappedYear.bannerBody')}</Text>
          </View>
          <Pressable onPress={dismissWrappedYear} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={18} color={colors.dim} />
          </Pressable>
        </Pressable>
      )}
      {/* the year leads while it is out: November's card waits until the year's is answered */}
      {offerMonth != null && offerYear == null && offerFinal == null && !simple && (
        <Pressable
          style={[styles.wrappedBanner, themedNotice]}
          accessibilityRole="button"
          accessibilityLabel={`${t('plus.wrapped.readyTitle', { period: formatPeriod(offerMonth, currentLocale()) })}, ${t('plus.wrapped.readyBody')}`}
          {...a11yAction('dismiss', t('ui.dismiss'), dismissWrapped)}
          onPress={() => {
            tapLight();
            dismissWrapped();
            router.push(`/wrapped?month=${offerMonth}`);
          }}>
          <Text style={styles.wrappedEmoji}>🎬</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrappedTitle}>
              {t('plus.wrapped.readyTitle', { period: formatPeriod(offerMonth, currentLocale()) })}
            </Text>
            <Text style={styles.wrappedBody}>{t('plus.wrapped.readyBody')}</Text>
          </View>
          {/* Its own hit area: dismissing must not open the thing being
              dismissed, which is what a single tappable row would do. */}
          <Pressable onPress={dismissWrapped} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={18} color={colors.dim} />
          </Pressable>
        </Pressable>
      )}
      {/* THE ORDER OF THIS STACK (30 Oct): the dark cards first, so they never
          cut the yellow run in half, then the yellow by what ignoring it costs:
          what is broken or at risk, then today's glances, then invitations. */}
      {goalOffer && !emptyLibrary && !simple && (
        <Pressable
          style={[styles.wrappedBanner, themedNotice]}
          // A button like the notices above it, with its ✕ as a custom
          // action: the nested Close was swallowed by the card and could not
          // be reached at all, and the 🎯 was read as "direct hit".
          accessibilityRole="button"
          accessibilityLabel={`${t('yearlyGoal.bannerTitle', { year: String(new Date().getFullYear()) })}, ${t('yearlyGoal.bannerBody')}`}
          {...a11yAction('dismiss', t('ui.dismiss'), () => {
            setMeta(GOAL_BANNER_CLOSED, '1');
            setGoalOffer(false);
          })}
          onPress={() => {
            tapLight();
            router.push('/yearly-goal');
          }}>
          <Text style={styles.wrappedEmoji}>🎯</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrappedTitle}>{t('yearlyGoal.bannerTitle', { year: String(new Date().getFullYear()) })}</Text>
            <Text style={styles.wrappedBody}>{t('yearlyGoal.bannerBody')}</Text>
          </View>
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('whatsNew.close')}
            onPress={() => {
              setMeta(GOAL_BANNER_CLOSED, '1');
              setGoalOffer(false);
            }}>
            <Ionicons name="close" size={18} color={colors.dim} />
          </Pressable>
        </Pressable>
      )}
      {/* THE FREE MONTH (2.0.3), for somebody already here with no account.
          After the Plus card, never beside it: one invitation at a time. */}
      {!(plusUi && !plus && !plusSeen && !emptyLibrary) && <FreeMonthCard from="profile" style={styles.freeMonth} />}
      {(banner === 'plusBackupOff' || banner === 'plusBackupStalled') && (
        <Pressable
          style={styles.cloudBanner}
          onPress={() => router.push('/cloud-backup')}
          accessibilityRole="button"
          {...(banner === 'plusBackupOff' ? a11yAction('dismiss', t('ui.dismiss'), dismissPlusBackup) : null)}>
          <Ionicons name={banner === 'plusBackupOff' ? 'cloud-outline' : 'cloud-offline-outline'} size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>
            {t(banner === 'plusBackupOff' ? 'profile.plusBackupOff' : 'profile.plusBackupStalled')}
          </Text>
          {banner === 'plusBackupOff' ? (
            // Somebody happy with iCloud alone may never want our copy; "off"
            // can be closed for good. "Stalled" cannot: it is set up and broken.
            <Pressable hitSlop={10} onPress={dismissPlusBackup} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
              <Ionicons name="close" size={18} color={colors.onBrand} />
            </Pressable>
          ) : (
            <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.onBrand} />
          )}
        </Pressable>
      )}
      {banner === 'cloud' && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), snoozeBackup)}
          onPress={() =>
            Alert.alert(
              t('profile.turnOnIcloudTitle'),
              t('profile.turnOnIcloudBody'),
              [
                { text: t('common.later'), style: 'cancel' },
                { text: t('common.openSettings'), onPress: () => void Linking.openSettings() },
              ],
            )
          }>
          <Ionicons name="cloud-offline-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('profile.cloudBannerText')}</Text>
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')} onPress={snoozeBackup}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {banner === 'backup' && (
        <Pressable style={styles.cloudBanner} onPress={exportBackup} accessibilityRole="button" {...a11yAction('dismiss', t('ui.dismiss'), snoozeBackup)}>
          <Ionicons name="save-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('profile.backupBannerText')}</Text>
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')} onPress={snoozeBackup}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {banner === 'notifications' && (
        <Pressable style={styles.cloudBanner} onPress={turnOnReminders} accessibilityRole="button" {...a11yAction('dismiss', t('ui.dismiss'), dismissNotifNudge)}>
          <Ionicons name="notifications-off-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('profile.notifBannerText')}</Text>
          {/* Reminders are optional: somebody who does not want them closes
              this for good, the same key the "Not now" answer already sets. */}
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')} onPress={dismissNotifNudge}>
            <Ionicons name="close" size={18} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/*
        THE FILMS TV TIME LEFT OUT OF YOUR LISTS.

        For libraries imported before the repair existed. A new import fixes
        itself on the way in; everybody already here has lists with holes and no
        way to know it, because a missing entry looks exactly like a list that
        was always that size.

        Closes with its ✕ for this count, because a tap can only repair what
        the catalogue knows; see the note on `repairListsNow`.
      */}
      {listHoles > listHolesClosed && (
        <Pressable
          style={styles.cloudBanner}
          disabled={repairing}
          onPress={repairListsNow}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissListHoles)}>
          <Ionicons name={repairing ? 'hourglass-outline' : 'sparkles-outline'} size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>
            {repairing ? t('profile.listFixWorking') : t('profile.listFixBanner', { count: listHoles })}
          </Text>
          <Pressable hitSlop={10} onPress={dismissListHoles} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}

      {signedOutBanner && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissSignedOutNotice)}
          onPress={() => {
            tapLight();
            router.push('/join');
          }}>
          <Ionicons name="log-in-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('profile.signedOutBanner')}</Text>
          <Pressable hitSlop={10} onPress={() => dismissSignedOutNotice()} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {tvdbFailed && (
        <Pressable
          style={styles.cloudBanner}
          onPress={() => router.push('/tvdb-key')}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissTvdbNudge)}>
          <Ionicons name="key-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('profile.tvdbBannerText')}</Text>
          <Pressable hitSlop={10} onPress={dismissTvdbNudge} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/* A memory of their own library: something to glance at and put away.
          Most days it renders nothing at all. */}
      {!simple && <MemoryCard />}
      {/* NEW: ACTIVITY (2.0.0). Members only — it is a friends feed. Near
          the end with the puzzle: news, not a warning, so it pushes none of
          the notices above out. Gone for good on ✕ or once the intro is
          answered (`activityBannerShown`). */}
      {activityBannerShown({ member: joinedCommunity, ...activityNews }) && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissActivityNews)}
          onPress={() => {
            tapLight();
            router.push('/activity-intro');
          }}>
          <Ionicons name="chatbubbles-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('activityIntro.banner')}</Text>
          <Pressable hitSlop={10} onPress={dismissActivityNews} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/* TODAY'S PUZZLE (22 Oct). Last of the glances: a game, and it pushes
          none of the notices out. Gone once today is played; its ✕ hides it
          for today only — tomorrow is a new puzzle. */}
      {puzzleBanner && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissPuzzle)}
          onPress={() => {
            tapLight();
            detail.push(puzzleEntryRoute());
          }}>
          <Ionicons name="extension-puzzle-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{puzzleText}</Text>
          <Pressable hitSlop={10} onPress={dismissPuzzle} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/*
        PLUS EXISTS NOW — said once, then never again.

        A permanent banner on a screen people open daily becomes furniture, and
        furniture becomes an irritation; the Settings row is the durable home
        for this. But a tier that shipped with no announcement at all is a tier
        nobody finds, and the people most likely to want it are the ones already
        here.

        So: one card, on the Profile tab rather than Watch Next, because this
        page is about them rather than about what to watch tonight. Dismiss it
        and it is gone for good — the flag is one-way, exactly like the join
        prompt directly below.

        Never shown to a subscriber, and never in a build where the tier cannot
        be bought.
      */}
      {plusUi && !plus && !plusSeen && !emptyLibrary && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissPlusAnnounce)}
          onPress={() => {
            tapLight();
            dismissPlusAnnounce();
            router.push('/paywall?from=profile_announce');
          }}>
          <Ionicons name="sparkles-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('plus.announce')}</Text>
          <Pressable hitSlop={10} onPress={dismissPlusAnnounce} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/* ONE INVITATION AT A TIME (8 Oct): with the backup warning above it,
          Plus and Join made three yellow bars at once. Join waits until the
          Plus one has been closed or answered. */}
      {communityBanner && !(plusUi && !plus && !plusSeen) && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissCommunity)}
          onPress={() => {
            tapLight();
            router.push('/join');
          }}>
          <Ionicons name="people-outline" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('community.banner.text')}</Text>
          <Pressable hitSlop={10} onPress={dismissCommunity} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
      {/*
        AND THE PEOPLE WHO REPORT THE BUGS ARE ON DISCORD.
        
        Every rule the Plus card set applies here, for the same reasons: said
        ONCE, dismissed for good by a one-way flag, and on the Profile tab
        rather than Watch Next because it is about them and not about tonight.
        
        THREE THINGS IT DOES DIFFERENTLY, each deliberate:
        
        - ONLY TO SOMEBODY WHO JOINED THE COMMUNITY. A stranger to an external
          chat platform is a different proposition from a member of one, and
          this app is heading into an age-rating review with user-generated
          content already on it. Discord is 13+, OpenTV is 12+; the people who
          have opted into a community are the ones for whom this is an
          invitation rather than a link out to an unrated service.
        
        - NEVER BESIDE ANOTHER BANNER. If Plus is still being announced, this
          waits. Two cards stacked in a personal space read as an ad break, and
          the slot stops being read at all.
        
        - IT ASKS FOR HELP RATHER THAN OFFERING MEMBERSHIP. "Come and say so"
          is what the channel is actually for -- every bug fixed this week was
          reported there -- and it is the version somebody has a reason to tap.
      */}
      {joinedCommunity && !discordSeen && !(plusUi && !plus && !plusSeen && !emptyLibrary) && (
        <Pressable
          style={styles.cloudBanner}
          accessibilityRole="button"
          {...a11yAction('dismiss', t('ui.dismiss'), dismissDiscord)}
          onPress={() => {
            tapLight();
            dismissDiscord();
            const url = appLinks().find((l) => l.key === 'discord')?.url;
            if (url) void Linking.openURL(url).catch(() => {});
          }}>
          <Ionicons name="logo-discord" size={18} color={colors.onBrand} />
          <Text style={styles.cloudBannerText}>{t('community.discord.announce')}</Text>
          <Pressable hitSlop={10} onPress={dismissDiscord} accessibilityRole="button" accessibilityLabel={t('ui.dismiss')}>
            <Ionicons name="close" size={17} color={colors.onBrand} />
          </Pressable>
        </Pressable>
      )}
    </>
  );

  /**
   * YOUR profile, drawn by the SAME component that draws everybody else's.
   *
   * See `components/profile-template.tsx`. What this screen supplies is the
   * data — read from SQLite — and the actions: the bell, the ••• menu, Edit.
   * The layout is not written here any more, which is the only way the promise
   * "their profile looks exactly like mine" survives the next change to either.
   */
  // The arrangement as drawn — see the notes on the `arrangement` prop below.
  const drawnArrangement = (() => {
    const base = plus ? arrangement : undefined;
    const puzzled = puzzleOnPage ? withPuzzleBlock(base ?? defaultLayout(SHELF_KEYS)) : base;
    const together = togetherSnap
      ? withTogetherBlock(puzzled ?? defaultLayout(SHELF_KEYS), base && togetherRemoved ? ['together'] : [])
      : puzzled;
    const goal = goalOnPage && !simple ? withGoalBlock(together ?? defaultLayout(SHELF_KEYS)) : together;
    // Everything I watch: its switch puts the shelf above Shows, or takes it off.
    const out = everythingOn || goal ? withEverythingShelf(goal ?? defaultLayout(SHELF_KEYS), everythingOn) : goal;
    return out
      ?.filter((p) => !simple || !SIMPLE_VIEW_HIDES.has(p.id))
      .map((p) => (p.id === 'puzzle' ? { ...p, data: puzzleSnap } : p.id === 'together' ? { ...p, data: togetherSnap } : p));
  })();
  return (
    <ProfileTemplate
      /* The owner's arrangement, re-read on focus with everything else on this
         screen — coming back from the Arrange screen must show the new order,
         and this tab already re-queries SQLite on focus for exactly that. */
      /*
       * THE ARRANGEMENT IS STATE, not a render-time read of SQLite.
       *
       * A drag has to redraw the grid on the next frame, and the React Compiler
       * memoises render-time calls against their arguments — `savedArrangement()`
       * takes none, so a counter meant to force a re-read compiles away. Held in
       * state, written by `setArrangement`, so React itself is what invalidates.
       */
      /*
       * ONLY WHILE PLUS IS PAID -- and the reason is not that it is a paid
       * feature. The SERVER already stops serving the arrangement to visitors
       * the moment a subscription lapses (`widgets: plusOn(...)`), so a phone
       * that carried on drawing it would be showing its owner a profile NOBODY
       * ELSE CAN SEE. That is the exact shape of the bugs that cost this
       * project a week: a stamp that says published, a screen that says signed
       * in, a layout that says arranged, and a server disagreeing with all
       * three.
       *
       * NOTHING IS DESTROYED. The arrangement stays in `meta` and stays in the
       * database column; the day the subscription resumes, both ends have it
       * back. Reverting the drawing is not the same as deleting the choice.
       */
      // The goal joins whichever arrangement is drawn while its switch is on —
      // the free classic page included, which otherwise has no way to hold it.
      // The puzzle streak (22 Oct): whoever said "show my streak" gets the
      // block after Stats — free or Plus. A Plus arrangement that already
      // placed it is left exactly as it is (`withPuzzleBlock` never moves one).
      // Watching together (22 Oct) the same way, after Stats (and the puzzle),
      // for anybody in one — unless switched off, or removed while arranging.
      arrangement={drawnArrangement}
      onArrange={(next: Placed[]) => {
        setArrangement(next);
        // The − on the Everything shelf is its switch going off: one control,
        // or the shelf would come straight back on the next draw.
        if (everythingOn && !next.some((p) => p.id === EVERYTHING_SHELF)) {
          setMeta(EVERYTHING_ON_PROFILE_KEY, '0');
          setEverythingOn(false);
        }
        // ALIASED ON IMPORT: this screen already has a `setProfileLayout`, and
        // it means the theme (classic / cards / poster). Two different things
        // called the same name in one file is a bug waiting for a tired evening.
        try {
          // Everything that was DRAWN counts as known, so an auto-placed block
          // (Watching together) removed in the first arrange stays removed.
          saveArrangement(serialise(next, savedArrangement(), drawnArrangement?.map((p) => p.id)));
          setTogetherRemoved(readTogetherRemoved());
        } catch (e) {
          // A full phone: say so rather than crash mid-arrangement (see `isStorageFull`).
          Alert.alert(
            t(isStorageFull(e) ? 'common.storageFullTitle' : 'common.saveFailedTitle'),
            isStorageFull(e) ? t('common.storageFullBody') : undefined,
          );
          return;
        }
        /*
         * AND TO THE SERVER, so the profile other people open is the one its
         * owner built. Fire and forget: it is fingerprinted, so a second call
         * costs one `getMeta`, and an arrangement that arrives a minute late is
         * not worth interrupting somebody's evening over.
         */
        void pushWidgets(
          JSON.stringify(publishableWidgets(next, (id, span, data) => widgetValue(id, span, data))),
        ).catch(() => {});
      }}
      onAddWidget={() => router.push('/add-widget')}
      coverUri={coverUri}
      coverFrame={
        liveShape == null
          ? coverFrame
          : {
              ...coverFrame,
              size: Number(liveShape.split(',')[0]),
              bg: liveShape.split(',')[1] === '1',
              fade: liveShape.split(',')[2] === '1',
              strength: Number(liveShape.split(',')[3]),
              tint: liveShape.split(',')[4] || null,
            }
      }
      coverFollowsLive
      coverSource={seedLib ? COVER : null}
      username={username}
      // The community handle, which is NOT the display name: an importer's
      // name comes from TV Time and the handle is whatever was free when they
      // joined. The template shows it only when the two differ.
      // Only a MEMBER has a handle worth showing. An account made for a backup
      // carries the server's `user_p_…` placeholder, which is nobody's name.
      handle={joinedCommunity ? getHandle() : null}
      // LOCAL TRUTH FIRST. The entitlement is known on this phone the moment a
      // purchase lands, offline and before any server round trip — waiting for
      // `is_plus` to come back would mean paying and seeing nothing change.
      plus={plus}
      /**
       * THE THEME IS A SUBSCRIPTION, NOT A PURCHASE, so it stops applying when
       * the subscription does. The chosen colour and layout are NOT deleted --
       * they stay in meta and on the server, so resubscribing brings the
       * profile straight back rather than asking somebody to pick it all again
       * as a punishment for having lapsed.
       *
       * Rendering it for a non-supporter was the state this screen was in, and
       * it made the tier meaningless: one paid month bought the look for ever.
       * Wrapped already gated its accent this way; the profile did not, so the
       * same person's cards and profile disagreed about whether they were a
       * supporter.
       */
      themeColor={plus ? themeColor : null}
      decoration={season.deco}
      seasonLook={season.look}
      themeSecondary={plus ? themeSecondary : null}
      /* THE SERVER'S ANSWER FIRST, the mirrored key second. `PRIVATE_PROFILE_KEY`
         is an echo of the server (see the fetch above) and is written a frame
         after the profile arrives, so reading it alone left the padlock missing
         on the launch that fetched the profile — the launch somebody is most
         likely to be checking on. */
      isPrivate={joinedCommunity && (community?.is_private ?? isPrivate)}
      layout={plus ? profileLayout : 'classic'}
      joined={joinedCommunity ? joinedLabel : null}
      joinedLoading={joinedCommunity && joinedLabel == null}
      avatar={
        avatarUri != null ? (
          <Image source={{ uri: avatarUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : seedLib ? (
          <Image source={AVATAR} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          // the initial is a picture of the name, which the heading beside it reads
          // 45% of the circle, whichever size it is (see profileAvatarSize)
          <Text style={{ color: colors.yellow, fontSize: Math.round(0.45 * profileAvatarSize(plus ? profileLayout : 'classic', screenW)), fontWeight: '800' }} {...a11yHidden()}>
            {username[0]?.toUpperCase() ?? '?'}
          </Text>
        )
      }
      pill={
        <Pressable
          style={[styles.editPill, plus && themeColor != null && { borderColor: themeColor }]}
          accessibilityRole="button"
          onPress={() => router.push('/edit-profile')}>
          <Text style={[styles.editText, plus && themeColor != null && { color: themeColor }]}>
            {t('profile.edit')}
          </Text>
        </Pressable>
      }
      // THE INBOX (app/inbox.tsx), restored in 1.6.7 — from 1.6.4 to 1.6.6
      // this opened the notification settings instead. Still no badge.
      // THE THEME, NOT THE ACCENT. The app accent is painted at launch, so a
      // profile themed a minute ago would still have a bell in the old colour
      // until a relaunch — on the one screen where the new colour is already
      // everywhere else. Reading the profile theme here makes the header agree
      // with the page under it immediately.
      banners={banners}
      cells={[
        {
          key: 'following',
          value: formatCount(followingCount, currentLocale()),
          label: t('profile.statFollowing'),
          onPress: () => router.push('/following'),
        },
        {
          key: 'followers',
          value: formatCount(followersCount, currentLocale()),
          label: t('profile.statFollowers'),
          onPress: () => router.push('/following?type=followers'),
        },
        {
          key: 'comments',
          value: formatCount(commentCount, currentLocale()),
          label: t('profile.statComments'),
          onPress: () => router.push('/comments'),
        },
      ]}
      statsCards={simple ? [
        { key: 'shows', title: t('profile.showsCard'), kind: 'number', value: formatCount(totals.shows, currentLocale()) },
        { key: 'eps', title: t('profile.episodesWatchedCard'), kind: 'number', value: formatCount(totals.episodes, currentLocale()) },
        { key: 'mvn', title: t('profile.moviesWatchedCard'), kind: 'number', value: formatCount(movieClock.watched, currentLocale()) },
      ] : [
        { key: 'tv', title: t('profile.tvTimeCard'), kind: 'clock', ...tvClock },
        {
          key: 'eps',
          title: t('profile.episodesWatchedCard'),
          kind: 'number',
          value: formatCount(totals.episodes, currentLocale()),
        },
        { key: 'mv', title: t('profile.movieTimeCard'), kind: 'clock', ...movieClock },
        { key: 'mvn', title: t('profile.moviesWatchedCard'), kind: 'number', value: formatCount(movieClock.watched, currentLocale()) },
      ]}
      onStatsPress={simple ? undefined : () => detail.push('/stats')}
      /**
       * ACTIVITY — the heatmap, and the door to the timeline. Own profile only:
       * see the note on the prop. Hidden by a preference the user owns, because
       * a year of evenings is the kind of thing somebody may not want on screen
       * when they hand their phone to a friend.
       */
      activity={
        /*
         * HIDDEN BY A GATE ON A DOOR THAT DOES NOT EXIST YET.
         *
         * `usePlusUi()` is `PLUS_AVAILABLE || isPlus()`, and `PLUS_AVAILABLE` is
         * false while the tier cannot be bought — so this was not "Plus only",
         * it was off for everybody, including the people who would happily have
         * paid. A feature nobody can buy and nobody can see is not a paid
         * feature, it is a deleted one.
         *
         * So it shows while Plus does not exist, and goes back behind the gate
         * on its own the moment `PLUS_AVAILABLE` flips — no line to remember at
         * release time, which is the only kind of gate that survives one.
         */
        simple || (PLUS_AVAILABLE && !plusUi)
          ? undefined
          : (span: WidgetSpan) => (
        <>
          {/*
             ONE CONTROL: WHETHER THE WIDGET IS ON THE PROFILE.

             This header used to carry "Hide from profile", which made sense
             when the heatmap was a fixed section -- hiding was the only thing
             you could do to it. It is now a widget somebody chose to put here
             and can take off with the minus, so a second way to make it vanish
             is a second answer to the same question, and the two can disagree:
             hidden by the switch, still present in the arrangement, and a blank
             space where a widget is supposed to be.

             The `hidden_sections` key stays as it is -- Edit profile still
             writes it and the server still receives it -- but this screen no
             longer reads it for the heatmap. Presence is the answer.
          */}
          {/* Hiding takes the heatmap. The timeline is its own widget now and
              carries its own presence: taking it off the profile is what hides
              it, which is the same answer everything else on this page gives. */}
          <>
              {/*
                 THE SAME GATE, ONE LEVEL DOWN — and this is the one that was
                 actually showing. Ungating the SECTION only got as far as this
                 check, so adding the widget produced the locked row, "Your
                 year, day by day", instead of the grid: an advert for a tier
                 that cannot be bought, standing where the feature should be.
                 Shows the real heatmap while Plus does not exist, and reverts
                 to the locked row on its own when `PLUS_AVAILABLE` flips.
              */}
              {plus || !PLUS_AVAILABLE ? (
                <Heatmap
                  counts={dayCounts}
                  accent={(plus ? themeColor : null) ?? colors.yellow}
                  /* THE WINDOW IS THE WIDGET'S SIZE. A shorter window also
                     changes where it can end: the half-year alignment only
                     makes sense for six months, so the smaller ones simply end
                     at the month you are in. */
                  months={span === '1x1' ? 1 : span === '2x1' ? 3 : 6}
                  endMonth={span === '2x2' ? heatEnd : monthOf(today)}
                  onEndMonth={setHeatEnd}
                  today={today}
                  maxMonth={span === '2x2' ? halfEnd(monthOf(today)) : monthOf(today)}
                />
              ) : (
                <MenuRow
                  trackId="plus.activity.locked"
                  title={t('plus.activity.plusRow')}
                  sub={t('plus.activity.plusRowSub')}
                  onPress={() => requirePlus('heatmap')}
                />
              )}
          </>
        </>
        )
      }
      // ALWAYS PRESENT, and always opening the INDEX. It used to be hidden
      // whenever the first list had no posters, and to jump straight into that
      // one list when it did — so the Lists screen, which holds the only
      // "Create a new list" button and the only view of the others, was
      // unreachable from anywhere in the app.
      /*
       * THE TIMELINE, AS ITS OWN WIDGET.
       *
       * It sat inside the activity section, so wanting a year of squares on
       * your profile obliged you to also carry a door to every episode you have
       * ever watched. Two different things that happened to share a heading.
       */
      timeline={
        <MenuRow
          trackId="timeline.entry"
          title={t('timeline.entry')}
          sub={t('timeline.entrySub')}
          onPress={() => router.push('/timeline')}
        />
      }
      list={{
        lists: [
          ...allLists.map((l) => ({
            name: l.name,
            items: (l.items ?? []) as PosterItem[],
            onPress: () => router.push(`/lists/${encodeURIComponent(l.name)}`),
          })),
          /*
           * Shared lists come last and open their own screen. Their artwork
           * rides along with the summary -- four posters, enough for the card
           * -- rather than costing a request per list on every visit to this
           * tab. A list with no artwork yet draws the same name card an empty
           * local list draws.
           */
          ...sharedLists.map((l) => ({
            name: l.name,
            items: (l.posters ?? []).map((poster) => ({ name: '', poster })) as PosterItem[],
            shared: true,
            memberCount: l.members,
            onPress: () => router.push(`/shared/${encodeURIComponent(l.id)}`),
          })),
        ],
        onSeeAll: () => router.push('/lists'),
      }}
      shelves={[
        // FIRST, so it sits above Shows (27 Oct). Own profile only: published
        // shelves come from `community-publish`'s own reads, never this array,
        // and the place it holds is `private` (see `specOf`).
        ...(everythingOn
          ? [
              {
                key: 'everything',
                title: t('everything.title'),
                items: everythingShelf,
                onTitlePress: () => router.push('/everything'),
                onItemPress: (k: string) =>
                  router.push(k.startsWith('s:') ? `/show/${k.slice(2)}` : `/movie/${encodeURIComponent(k.slice(2))}`),
              },
            ]
          : []),
        {
          key: 'shows',
          title: t('stats.headers.shows'),
          items: recentShows.map((sp) => ({ key: String(sp.tvdbId), name: sp.name, uri: sp.posterUrl })),
          onTitlePress: () => router.push('/all-shows'),
          onItemPress: (k: string) => detail.push(`/show/${k}`),
        },
        {
          key: 'fav-shows',
          title: t('profile.sectionFavoriteShows'),
          heart: true,
          items: favShows.map((f) => ({ key: String(f.tvdbId), name: f.name, uri: f.poster })),
          onTitlePress: () => router.push('/favorites/shows'),
          onItemPress: (k: string) => detail.push(`/show/${k}`),
        },
        {
          key: 'movies',
          title: t('stats.headers.movies'),
          items: recentMovies.map((m) => ({ key: m.name, name: m.title, uri: m.poster })),
          onTitlePress: () => router.push('/all-movies'),
          onItemPress: (k: string) => detail.push(`/movie/${encodeURIComponent(k)}`),
        },
        {
          key: 'fav-movies',
          title: t('profile.sectionFavoriteMovies'),
          heart: true,
          items: favMovies.map((m, i) => ({ key: `${m.name}-${i}`, name: m.title ?? m.name, uri: m.poster })),
          onTitlePress: () => router.push('/favorites/movies'),
          onItemPress: (k: string) => detail.push(`/movie/${encodeURIComponent(k.replace(/-\d+$/, ''))}`),
        },
      ]}>
      {/* A fresh library used to render "Shows ›" and "Movies ›" over nothing,
          so the very first screen a new user sees was two headings pointing at
          empty lists. Every shelf is gated on having content, so an empty
          library reaches here with nothing above it — point it somewhere. */}
      {recentShows.length === 0 && recentMovies.length === 0 && (
        <EmptyState
          title={t('profile.emptyTitle')}
          caption={t('profile.emptyCaption')}
          cta={t('profile.emptyCta')}
          onPress={() => router.push('/search')}
        />
      )}
      {/* Native, transparent over the cover: the bell (inbox) and the ⋯ go into
          the iPhone Duo's strip. The bell keeps its yellow -- or the profile's
          theme colour, the moment it changes. */}
      <ScreenOptions
        options={{
          headerShown: true,
          headerTransparent: true,
          title: '',
          headerTintColor: colors.onArt,
          ...headerItems({
            // The bell on the left and the ⋯ on the right, where 2.0.0 had
            // them on every phone. The Profile tab has no Back for the leading
            // slot to be kept for; on the Duo the bell simply tops the strip.
            left: [
              {
                type: 'button',
                label: t('a11y.inbox'),
                icon: { type: 'sfSymbol', name: 'bell' },
                variant: 'prominent',
                // Android draws this one itself: the icon takes the colour there.
                tintColor: plus && themeColor != null ? themeColor : colors.yellow,
                onPress: () => router.push('/inbox'),
              },
            ],
            right: [
              { type: 'button', label: t('a11y.more'), icon: { type: 'sfSymbol', name: 'ellipsis' }, onPress: () => router.push('/profile-menu') },
            ],
          }),
        }}
      />
    </ProfileTemplate>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 31.5,
    height: 31.5,
    borderRadius: 15.75,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /*
   * ON THE COVER, AND THEMED LIKE ITS NEIGHBOURS.
   *
   * Two things were wrong with one control. The ring was `colors.text`, which
   * is INK on paper — a black ring drawn on a photograph, around white text, so
   * the two halves of one pill disagreed with each other. And it was the only
   * piece of chrome on this cover that ignored the profile theme: the avatar
   * ring beside it and the PLUS chip above it both take `themeColor`, so a
   * themed profile had one untouched control sitting between two themed ones.
   *
   * `onArt` remains the base for both, because over an unknown image only white
   * is ever safe — the theme colour is layered on top when there is one, which
   * is exactly what the avatar and the chip do.
   */
  editPill: {
    alignSelf: 'flex-start',
    marginTop: 5,
    borderWidth: 1.5,
    borderColor: colors.onArt,
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: 12,
  },
  editText: { color: colors.onArt, fontSize: 12.5, fontWeight: '700', letterSpacing: ls(1), textTransform: 'uppercase' },
  cloudBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    /*
     * THE BRAND, NOT THE ACCENT — and the difference only shows on paper.
     *
     * `colors.yellow` becomes ink in the light theme so that every filled
     * CONTROL turns black-on-white. That is right for a button and wrong for a
     * bar: a full-width black stripe across the top of a white page reads as an
     * error rather than a notice, which is exactly how it looked.
     *
     * A surface this size keeps the real accent. Yellow behind text at bar
     * width is perfectly readable; it is yellow AS text that is not.
     */
    backgroundColor: colors.brand,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  cloudBannerText: { color: colors.onBrand, fontSize: 13, fontWeight: '700', flex: 1 },
  // Card, not yellow: a recap is an invitation, and the yellow banners above
  // it are all "something on this phone needs fixing".
  // Inset like the Wrapped card: an invitation, not a bar.
  freeMonth: { marginHorizontal: space.lg, marginVertical: 10 },
  wrappedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    marginHorizontal: space.lg,
    // Both sides, not just the bottom. The banners above and below are
    // full-width and edge to edge, so a card inset on three sides with nothing
    // on top read as stuck to whichever one happened to be above it.
    marginTop: 10,
    marginBottom: 10,
    padding: 14,
    borderRadius: radius.card,
  },
  wrappedEmoji: { fontSize: 24 },
  wrappedTitle: { color: colors.text, fontSize: 14.5, fontWeight: '800' },
  wrappedBody: { color: colors.dim, fontSize: 12.5, marginTop: 2 },
});
