import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { runAfterInteractions } from '@/after-interactions';
import { initImageCache, sweepOldImages } from '@/image-cache';
import { markIconsDecorative } from '@/a11y';
import { trackScreen } from '@/analytics';
import { initAutoBackup } from '@/backup';
import { backfillCharacterNames } from '@/character-name-fetch';
import { maybePrefetchAggregates } from '@/community-prefetch';
import { retryHandleClaim } from '@/community-prompt';
import { api } from '@/api';
import { storeAppLinks, storeServerTemplates } from '@/links';
import { storeEvent } from '@/season';
import { syncDisplayName } from '@/community-profiles';
import { getToken, refreshSession, useUnverifiedEmail } from '@/community-session';
import { SeasonSplash } from '@/components/season-splash';
import { offerSeasonIcon } from '@/season-icon';
import { maybeReconcileFriends, syncArchiveIfNeeded } from '@/community-seed';
import { startTogetherSync, syncTogetherIfNeeded } from '@/community-together';
import { registerForPush } from '@/push';
import { downloadPendingCommentImages, recoverProfileCover } from '@/importer';
import { dedupeOwnComments } from '@/db';
import { resumeInterruptedImport, runStartupRepairs } from '@/migrations';
import { backfillMovieTvdbIds } from '@/movie-tvdb-match';
import { initPurchases } from '@/purchases';
import { UndoToast } from '@/components/undo-toast';
import { MetaFillBar } from '@/components/meta-fill-bar';
import { cacheAllShowMetadata, fillMissingEpisodeStills, fillMissingMoviePosters, fillMissingListNames,
  fillMissingListPosters,
  fillMissingShowNames,
  fillMissingShowPosters, fillMovieReleaseDates, fillMovieRuntimes } from '@/show-meta-fetch';
import { notificationsEnabled, syncEpisodeNotifications } from '@/notifications';
import { checkAvailability } from '@/availability';
import { syncWidgets } from '@/widget-sync';
import { initCrashReports } from '@/crash';
import { installNavGuard, navTransitionEnded } from '@/nav-guard';
import { syncJellyfin } from '@/jellyfin-sync';
import { syncStremio } from '@/stremio-sync';
import { syncSimkl } from '@/simkl-sync';
import { syncNuvio } from '@/nuvio-sync';
import { syncPlex } from '@/plex-sync';
import { refreshMyLibrary } from '@/my-library';
import { syncDevices } from '@/device-sync';
import { UpdateGate } from '@/components/update-gate';

/* Before anything can be tapped, and at module scope rather than in an effect:
   the first thing a cold launch does is render a screen with links on it. */
installNavGuard();
markIconsDecorative();
import { PopcornGame } from '@/components/popcorn-game';
import { initI18n, remountOnLocale, t } from '@/i18n';
import { useNotifyAsked, useOnboarded } from '@/session-store';
import { decideWhatsNewAtLaunch } from '@/whats-new';
import { MESSAGE_ROUTES } from '@/pure';
import { publishIfChanged } from '@/community-publish';
import { restorePuzzleDays } from '@/puzzle-data';
import { shouldAskForNotifications } from '@/pure';
import { appliedLight, colors } from '@/theme';

// WHAT SITS BEHIND EVERY PAGE. With no theme given, React Navigation paints the
// stack's own container in its LIGHT default, rgb(242,242,242), whatever the
// app looks like. iOS 26 rounds a page while it slides and moves the one behind
// it, so that near-white showed at the corners and edges of every back swipe
// (11 Nov). The theme restarts the app when it changes, so this follows it.
const NAV_BASE = appliedLight() ? DefaultTheme : DarkTheme;
const NAV_THEME = {
  ...NAV_BASE,
  colors: { ...NAV_BASE.colors, background: colors.bg, card: colors.bg },
};

// Before anything can onboard: an install that is not onboarded yet is new,
// and never gets a "what's new". See whats-new.tsx.
decideWhatsNewAtLaunch();

/**
 * Drain whatever Siri queued while the app was not running.
 *
 * NOTHING IS NOTIFIED AFTERWARDS, deliberately. Screens in this app re-read
 * SQLite when they gain focus, and inventing a counter to force one now is the
 * exact shape the React Compiler deletes — see the note in CLAUDE.md. The rows
 * are in the database the moment this finishes; the screen the user is looking
 * at shows them on its next focus, which for a cold start is immediately.
 *
 * Never throws: a feature that quietly does nothing is better than one that can
 * stop the app from starting.
 */
async function applySiriQueue(): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drainSiriQueue } = require('@/siri-bridge') as typeof import('@/siri-bridge');
    await drainSiriQueue();
  } catch {
    // No App Group in this build, or nothing queued. Both are normal.
  }
}

/** Every root screen remounts on a language switch, except the tab host. */
const SCREEN_LAYOUT = remountOnLocale('(tabs)');

/*
 * NO `unstable_settings.anchor` HERE. Anchoring the root on `(tabs)` (2.0.1,
 * for cold-opened pages) sent every FRESH INSTALL to the About screen: `(tabs)`
 * is behind the onboarded guard, so the router fell back to the first route
 * alphabetically. A cold-opened page's close goes home instead (`goBack`).
 */

/** Routes a not-yet-onboarded user may be on: Welcome and what it opens. */
const PRE_ONBOARDING = new Set([
  'welcome', 'language', 'restore', 'email-sign-in', 'verify-email', 'reset-password',
  'set-password', 'sign-in', 'handle', 'setup-profile', 'cloud-backup', 'self-host',
  'import', 'fix-match', 'moving', 'join', 'notify-optin', 'seed', 'pick-shows', 'paywall', 'devices',
]);

/** The first route segment on screen, for launch prompts that must not cover another screen. */
let topRoute = '';

export default function RootLayout() {
  // Runs exactly once, before the first paint: a lazy useState initialiser
  // executes during render but only on mount, unlike a bare function call
  // (which would re-run on every re-render) or an effect (which would run
  // after paint, letting one frame render in the wrong language).
  // See initI18n(): this is true only when the phone's language resolved to a
  // direction that didn't match the native layout yet (fresh install already
  // in Arabic, or the phone's language changed under the app). The direction
  // has just been corrected for NEXT launch — RN does not guarantee an
  // already-running app re-lays-out — so this session may still render
  // mirrored wrong, and the effect below tells the user honestly, the same
  // way the language picker already does, rather than silently doing nothing
  // or restarting the app ourselves.
  const [directionMismatch] = useState(() => initI18n());
  // real route protection: no way into the app before onboarding,
  // and no way back to the welcome flow once inside
  const onboarded = useOnboarded();
  // The one-time notification ask. Read once per mount: both answers stamp
  // notifyAsked, and the screen replaces itself with /profile, so this never
  // needs to react mid-session. Guarding here rather than at the four
  // setOnboarded(true) call sites means no path into the app can skip it.
  //
  // It also has to reach EXISTING users. Routing only from the end of
  // onboarding would show it to new installs alone — and on an update that is
  // almost nobody, which is the whole point of asking. The effect below sends
  // an already-onboarded user who has never been asked to the same screen.
  const askNotify = shouldAskForNotifications({
    onboarded,
    asked: useNotifyAsked(),
    enabled: notificationsEnabled(),
  });
  // fire once per launch: answering stamps notifyAsked, which flips askNotify
  // false and unmounts the screen, so this cannot loop
  // set while the one-time repair re-import is running so we can show a real
  // progress overlay instead of a frozen splash (the import blocks the JS thread)
  const [repairPhase, setRepairPhase] = useState<string | null>(null);

  // Tell the user rather than leave them stuck in a mismatched layout with no
  // way out: reusing the exact copy the language picker shows for the same
  // situation (crossing an RTL boundary needs a relaunch). Fires once, after
  // first paint — never blocking it — and only on the launch that actually
  // found a mismatch; every launch after that is already corrected and this
  // effect is inert.
  /**
   * A TAPPED PUSH GOES WHERE THE IN-APP ROW GOES — AND A HOOK, NOT A LISTENER.
   *
   * `data` is set by the Worker's `push.ts` and mirrors `openActivity` on the
   * notifications screen: a like or a reply lands on the comment's own page,
   * where it can be read and answered; a follow lands on the person. A push
   * that only opens the app makes the reader hunt for what it was about.
   *
   * Guarded on `kind` so a local episode reminder — which carries no `kind` —
   * falls through to simply opening the app, as it always has.
   *
   * `addNotificationResponseReceivedListener` subscribes inside an effect, so it
   * only ever hears taps that happen while the app is already running. The most
   * common tap of all is the one that LAUNCHES it — the phone was locked, the
   * notification arrived, the reader tapped it — and by the time this effect
   * ran, that response had already been delivered to nobody. The app opened on
   * whatever screen it opened on and the notification led nowhere, which is
   * indistinguishable from the routing being broken.
   *
   * `useLastNotificationResponse()` returns the response that started the app as
   * well as later ones, so both paths land here. It keeps returning the same
   * response on every re-render, hence the identifier guard: without it a tap
   * would re-navigate on each render for the rest of the session.
   */
  const lastResponse = Notifications.useLastNotificationResponse();
  const routedPush = useRef<string | null>(null);
  useEffect(() => {
    if (!lastResponse) return;
    const id = lastResponse.notification.request.identifier;
    if (routedPush.current === id) return;
    routedPush.current = id;

    const data = lastResponse.notification.request.content.data as
      | { kind?: string; subjectId?: string | null; handle?: string | null; month?: string | null; year?: string | null; route?: string | null }
      | undefined;
    if (data?.kind == null) return;
    // A MESSAGE THAT OPENS A PLACE (1.6.7): only from the closed list the server
    // keeps too (MESSAGE_ROUTES), so a push can never open anything else.
    if (typeof data.route === 'string' && (MESSAGE_ROUTES as readonly string[]).includes(data.route)) {
      router.push(data.route as never);
      return;
    }
    // the month-closed local notification: it is about one specific month, so
    // it must land on that month rather than on whatever Wrapped defaults to
    if (data.kind === 'wrapped' && data.month) {
      router.push(`/wrapped?month=${encodeURIComponent(data.month)}`);
      return;
    }
    // ...and the 1 December one is about a YEAR (2.0.3)
    if (data.kind === 'wrapped' && data.year) {
      router.push(`/wrapped?year=${encodeURIComponent(data.year)}`);
      return;
    }
    // The evening memory. It opens the archive, not the show it names: the
    // page leads with this very memory under "On this day" and carries
    // everything else that ever happened on this date under it, which is the
    // question a notification about a date actually raises.
    if (data.kind === 'memory') {
      router.push('/memories');
      return;
    }
    // The goal nudge opens the goal, where the ring says how far behind.
    // "X is now on Netflix" opens X. Only a film or show page — the path is
    // built on this phone, but a notification is no place to trust a route.
    if (data.kind === 'available' && typeof (data as { path?: unknown }).path === 'string') {
      const path = (data as { path: string }).path;
      if (/^\/(movie|show)\//.test(path)) router.push(path as never);
      return;
    }
    if (data.kind === 'goal') {
      router.push('/yearly-goal');
      return;
    }
    // "You haven't played today's puzzle" opens the puzzle itself.
    if (data.kind === 'puzzle') {
      router.push('/puzzle');
      return;
    }
    // A friend arriving is news about the whole list, not about one profile —
    // the same reasoning the in-app row uses. See `openActivity`.
    if (data.kind === 'friend_found') {
      router.push('/reconnect');
      return;
    }
    // A plain message (no place to open): the inbox, where it is written down.
    if (data.kind === 'message') {
      router.push('/inbox');
      return;
    }
    if ((data.kind === 'like' || data.kind === 'reply' || data.kind === 'comment') && data.subjectId) {
      router.push(`/comment/${encodeURIComponent(data.subjectId)}`);
      return;
    }
    if (data.handle) router.push(`/profile/${encodeURIComponent(data.handle)}`);
  }, [lastResponse]);

  /**
   * EVERY screen view, from one place.
   *
   * `useSegments()` is the route PATTERN — `['show', '[id]']` — so this logs
   * `show/[id]` and never the tvdbId in the URL. That is deliberate twice over:
   * see the note in `analytics.ts` about shape versus content. Doing it here
   * rather than per screen means a screen added later is counted without anyone
   * remembering to instrument it, and there is one rule to audit instead of
   * forty. Firebase drops these entirely for anyone who has not joined.
   */
  const segments = useSegments();

  /*
   * A FRESH INSTALL OPENED ON "ABOUT" (2.0.1, expo-router 58). With `(tabs)`
   * behind the onboarded guard, the router no longer falls back to the first
   * DECLARED screen (welcome) but to the first route by file name, which is
   * `about.tsx`. So before onboarding, anything outside the welcome flow's own
   * screens goes to Welcome. Pushes from Welcome itself (language, restore,
   * the sign-in cluster) are on the list and stay where they are.
   */
  const firstSegment = (segments as string[])[0];
  const preOnboardingRoute = firstSegment == null || PRE_ONBOARDING.has(firstSegment);
  useEffect(() => {
    if (onboarded || preOnboardingRoute) return;
    router.replace('/welcome');
  }, [onboarded, preOnboardingRoute]);

  /*
   * THE SAME FALLBACK TRAPPED EVERYONE WHO WAS STILL OWED THE NOTIFICATION ASK
   * (Ans, 14 Dec). While the ask is pending `(tabs)` is unregistered, which in
   * 1.2.x left exactly one screen to land on. Since expo-router 58 the router
   * lands on the first route by file name instead, `about`, which has no back:
   * the app opened on About with no way out. Everyone forced up from below 2.0.0
   * who had never answered the ask hit it. Same cure as Welcome above.
   */
  useEffect(() => {
    if (!askNotify || firstSegment === 'notify-optin') return;
    router.replace('/notify-optin');
  }, [askNotify, firstSegment]);

  /**
   * An account whose email is still unconfirmed cannot use the community — the
   * server refuses every route with `email_unverified` — but nothing told the
   * app that. Closing the app on the confirm screen and reopening it dropped
   * the user into a full community that answered 403 to everything: signed in
   * by every appearance, able to do nothing, with no way back to the screen
   * that would fix it.
   *
   * So the address is remembered at sign-in and the confirm screen is put back
   * in front of them on launch. It is not a trap: that screen's "Not now"
   * leaves the community, which signs this device out.
   */
  const unverified = useUnverifiedEmail();
  const onVerifyScreen = segments.some((seg) => seg === 'verify-email');
  // Empty until expo-router has mounted its screens. A push before that is
  // DROPPED, and this effect's other inputs do not change afterwards — so the
  // one attempt it got was the one that could not work, and the gate never
  // appeared no matter how many times the app was reopened.
  const routerReady = segments.length > 0;
  useEffect(() => {
    // NOT when it is already open. Registering sets the flag and the sign-in
    // screen has already navigated here, so without this the two would stack a
    // second copy of the screen on top of the first.
    if (!routerReady || !unverified || !onboarded || onVerifyScreen) return;
    // AFTER THE FIRST INTERACTIONS, not during them. Issued the moment the
    // tabs mount, the push is made and then lost — the navigator is still
    // settling its initial route and replaces the stack underneath it. The
    // effect ran, the call was reached, and nothing appeared; deferring one
    // beat is the difference.
    const task = runAfterInteractions(() => {
      router.push(`/verify-email?email=${encodeURIComponent(unverified)}`);
    });
    return () => task.cancel();
  }, [routerReady, unverified, onboarded, onVerifyScreen]);

  useEffect(() => {
    if (segments.length > 0) trackScreen(segments.join('/'));
    topRoute = (segments as string[])[0] ?? '';
  }, [segments]);

  /*
   * THE PROFILE, KEPT CURRENT WHILE THE APP IS OPEN (5 Oct). Publishing ran
   * only at launch — behind four awaited steps — and on return from the
   * background, so eight films reached the phone and not the server for at
   * least eleven hours of use. Once a minute while active it asks again; the
   * fingerprint makes an unchanged minute cost a few local COUNTs and no request.
   */
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void publishIfChanged();
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!directionMismatch) return;
    Alert.alert(t('language.restartTitle'), t('language.restartBody'), [
      { text: t('language.restartConfirm') },
    ]);
  }, [directionMismatch]);

  // every trip to the background refreshes the iCloud backup (no-op when
  // nothing changed since the last one)
  useEffect(() => {
    /*
     * REAPPLY THE CRASH-REPORTING CHOICE, which is a no-op for almost
     * everybody. The native SDK now starts with the process — deliberately, so
     * a crash before our first line still gets reported — so this exists only
     * to turn it back off for the person who said no, on every launch.
     */
    initCrashReports();
    initAutoBackup();
    initImageCache();
    // DEFER the heavy startup work until after the first frame is painted and
    // the app is interactive — a large repair re-import blocks the JS thread,
    // and running it before first paint froze the splash (users thought it hung
    // and reinstalled, losing hand-fixed matches). runAfterInteractions lets the
    // UI come up first; the overlay below then covers the actual repair.
    const task = runAfterInteractions(() => {
      void (async () => {
        await resumeInterruptedImport();
        await runStartupRepairs(setRepairPhase);
        // An early own-comment sync wrote a bare duplicate of every comment the
        // phone had already uploaded. Cleaned at launch rather than only when
        // the comments screen opens, because the PROFILE counts the same rows
        // and would otherwise read one higher than the list underneath it.
        dedupeOwnComments();
        // pictures older than Settings > Saved images > Keep pictures for
        sweepOldImages();
        // finish (or retroactively fill) comment images that weren't downloaded
        // in-import — runs after any interrupted import resumes
        void downloadPendingCommentImages();
        // covers lost to TV Time's dead CDN are still on TheTVDB — rescue them
        // onto the device while that CDN is itself still alive
        void recoverProfileCover();
        // backfill posters TMDB couldn't provide (movies + shows), from TheTVDB
        void fillMissingMoviePosters();
        /*
           * THE OTHER NAMES A FILM ANSWERS TO, forty per launch until the library
           * is covered. An imported library holds one title per film, often not in
           * the reader's language — "La Tortue rouge" cannot be found by searching
           * "The Red Turtle" — and this is what makes both the app's search and
           * Siri able to answer the name somebody actually knows.
         */
        void (async () => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { fillAltTitles } = require('@/alt-titles') as typeof import('@/alt-titles');
          await fillAltTitles();
        })().catch(() => {});
        // release dates for the watchlist, so Upcoming can split out unreleased films
        void fillMovieReleaseDates();
        void fillMovieRuntimes();
        // TheTVDB ids for imported films. The GDPR export has no movie id at
        // all, so every imported film had a null tvdbId and the film screen's
        // favourite-character poll silently fell back to TMDB's cast — which
        // has headshots of the performers and no character pictures at all.
        void backfillMovieTvdbIds();
        // A show with no name is blank on every screen that draws it, so this
        // runs beside the poster backfill rather than behind it.
        void fillMissingShowNames();
        // And the shows that live only inside an imported LIST, which carry a
        // TheTVDB id and no name — see fillMissingListNames.
        void fillMissingListNames();
        void fillMissingShowPosters();
        // shows TheTVDB covers thinly borrow their episode pictures from TMDB
        void fillMissingEpisodeStills();
        // pre-cache every show's full metadata so the library is fully browsable
        // offline (episode names, dates, seasons) — no-op once all are stored
        void cacheAllShowMetadata();
        // FIRST OF THE COMMUNITY WORK, because everything after it assumes the
        // session is real. `requireAuth` does no I/O, so a profile deleted by
        // moderation — or by hand in the database — leaves every token working
        // until it expires; this is the one call that asks. A dead session ends
        // here and the app falls back to the Join prompt, instead of showing a
        // community that quietly answers nothing.
        // AHEAD OF THE CHARACTER-NAME BACKFILL (22 Oct): that one is a TheTVDB
        // call per nameless vote and can run long on a big library, and this
        // one is what applies a dashboard Plus grant. Behind it, a gifted
        // account sat without Plus for the whole backfill.
        await refreshSession().catch(() => {});
        // A wiped or new phone gets its puzzle days, and so its streak, back.
        void restorePuzzleDays();
        // TV Time's export identifies a favourite character by TheTVDB id and
        // nothing else, so those votes imported nameless and the seeder — which
        // cannot send a vote with no name — silently dropped every one of them.
        // The id resolves; this puts the names back.
        //
        // AWAITED, and deliberately AHEAD of syncArchiveIfNeeded: filling a name
        // is what makes the vote sendable AND what moves the archive
        // fingerprint (see archiveCounts), so the sync immediately below is the
        // run that carries the recovered names to the server. Run it after, and
        // they would wait a whole launch.
        await backfillCharacterNames().catch(() => {});
        // the archive heals itself. A DONE flag can only record that a row was
        // sent, never that it was sent in the shape the server now stores — so
        // a contract revision plus a cheap local fingerprint decide, on every
        // open, whether anything is owed. Unchanged is the common case and
        // costs ZERO requests; see syncArchiveIfNeeded.
        //
        // AWAITED, and ahead of the prefetch below, on purpose: uploading the
        // user's own votes before caching the numbers means the percentages
        // they are about to read already contain their own vote. It never
        // throws and it is already behind runAfterInteractions, so waiting for
        // it blocks nothing the user can see.
    // The cold-start half of the Siri drain; the foreground listener below
    // covers the app that was merely backgrounded.
    void applySiriQueue();
        // AFTER the session is confirmed, so RevenueCat is configured with the
        // profile id this device actually has rather than one that has just
        // been signed out. Not before it either: a subscription is tied to the
        // store account, and a device with no community account at all still
        // gets Plus — the anonymous id RC generates is enough, because a
        // restore reads the receipt, not our profile.
        initPurchases();
        // THE HANDLE, IF IT IS STILL A PLACEHOLDER. `POST /v1/me/handle`
        // refuses an unverified session, which is what every email sign-up has
        // when the claim first runs — so those accounts kept `user_p_…`, and
        // with leaving removed there was no second sign-in to try again. This
        // is the retry, and it is what repairs accounts made before the fix.
        // Silent and cheap: one string check when there is nothing to do.
        await retryHandleClaim();
        // Likewise the display name, for anyone who set one before joining or
        // whose account predates it being published at all.
        await syncDisplayName();
        /*
           * THE LINKS, ON A REQUEST THIS LAUNCH WAS MAKING ANYWAY.
           *
           * Inside the signed-in branch on purpose: somebody who declined the
           * community never contacts this server, so they keep the list the app
           * shipped with and reach nothing. That is the whole reason the defaults
           * are bundled rather than fetched.
           *
           * Fire and forget, and silent: the bundled list is always there, so a
           * failure has nothing to report and nothing a user could act on.
         */
        // `?v=3`: iOS keeps HTTP responses by their Cache-Control, and copies
        // cached before the event (v2, 8 Oct) or the server's profile
        // templates (v3, 2.0.0) existed would hide them.
        //
        // ONLY WITH AN ACCOUNT (8 Oct): the comment above said "inside the
        // signed-in branch" and the call was not — every fresh install fetched
        // this, and a first-time user with no account got the season's pumpkin.
        void getToken()
          .then((token) => {
            // No account: no event and no server templates either — ones
            // saved while there was an account (or by an older build) must
            // not stay on for ever.
            if (!token) {
              storeEvent(null);
              storeServerTemplates(null);
            }
            return token ? api<{ links: unknown; event?: unknown; templates?: unknown }>('/v1/links?v=3') : null;
          })
          .then((r) => {
            if (r) {
              storeAppLinks(r.links);
              storeEvent(r.event);
              storeServerTemplates(r.templates);
            }
            // The season's icon: offered once, put back when it ends — after the
            // first screen has settled, never over the launch.
            // ONLY OVER THE TABS (27 Oct): it landed on top of "Your free month
            // has ended" on the simulator. Anything else on screen means the
            // offer waits for a later launch; it is once a season, not now or never.
            setTimeout(() => {
              if (topRoute === '(tabs)') void offerSeasonIcon().catch(() => {});
            }, 4000);
          })
          .catch(() => {});
        await syncArchiveIfNeeded();
        // Shared-list tracking: a no-op unless this account shares its episode somewhere (see the module).
        startTogetherSync();
        void syncTogetherIfNeeded();
        /*
         * RECONNECTION ON LAUNCH, not only at the moment of joining. It used to
         * run from the join screen alone, so every member who joined before
         * the reconcile fixes never sent their TV Time id and none of their
         * friends could find them (45 of 59 importers, 29 Sep). Fingerprinted:
         * after one complete run this is a string compare.
         */
        void maybeReconcileFriends();
        // EVERY LAUNCH, NEVER A PROMPT. The token was only ever sent after
        // joining, so a member who joined on one build kept that build's APNs
        // environment for ever: a debug build's sandbox token, then an App
        // Store install that Apple refused (BadEnvironmentKeyInToken). Asking
        // Expo again re-binds the token to this install.
        void registerForPush({ ask: false });
        // community percentages for everything the user has RATED, a hundred
        // targets per request, straight into the same meta cache the episode and
        // film screens read during render. Without this the numbers only exist
        // for a title after that title has been opened, one at a time, which is
        // exactly what the owner reported. Throttled and fingerprinted inside —
        // see community-prefetch.ts — so calling it on every launch is free.
        void maybePrefetchAggregates();
      })();
    });
    // home-screen widgets: push fresh data on launch, and again every time the
    // app heads to the background — right before the home screen is visible
    void syncWidgets();
    void syncEpisodeNotifications(true); // launch: do the full pass once
    // Black Friday 2026: the two reminders for a phone with no account.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    void (require('@/free-month') as typeof import('@/free-month')).syncFreeMonthPromos();
    /*
     * ON MY SERVICES (2.0.0, Plus): a minute after launch, well clear of the
     * first screen and the metadata pass, and nothing at all unless this is a
     * Plus phone with services picked. Gated to one run per eight hours and
     * forty titles a run inside — see `availability.ts`.
     */
    setTimeout(() => void checkAvailability(), 60000);
    /*
     * PLEX, ONCE PER LAUNCH. A "check now" button nobody remembers to press is
     * a feature that works in a demo and never again — the point is that
     * episodes watched on the telly turn up here without anybody doing
     * anything.
     *
     * Costs nothing at all when no token exists, which is every user who has
     * not connected it: `syncPlex` returns before making a request. When one
     * does, it reads from a watermark rather than re-reading a whole history,
     * and stops at the first row older than the mark — see `plex-sync.ts`.
     */
    void syncPlex().catch(() => {
      // Away from the LAN, offline, or a revoked token. The watermark does not
      // move, so nothing is skipped and the next launch tries again.
    });
    // Jellyfin, the same way and for the same reasons.
    void syncJellyfin().catch(() => {});
    // In My Library: what those two servers HOLD, once a day (my-library.ts).
    void refreshMyLibrary();
    // Stremio too: one library request on launch, nothing at all if not connected.
    void syncStremio().catch(() => {});
    // Simkl: one `/sync/activities` request, and not even that within 15
    // minutes of the last — Simkl's own rule for phones (simkl-sync.ts).
    void syncSimkl().catch(() => {});
    // Nuvio: a token refresh and one delta read; nothing if not signed in.
    void syncNuvio().catch(() => {});
    /*
     * The user's own other devices. Costs nothing at all when sync is off,
     * which is everybody who has not turned it on: `syncDevices` reads one
     * meta key and returns before touching the network.
     */
    void syncDevices().catch(() => {});
    /*
     * RECOVER THE COMMENT UUIDS ONCE, WHILE THE EXPORT IS STILL THERE.
     *
     * Nothing reads `tvtimeUuid` yet — CommsUni is not wired up. It runs now
     * anyway because the thing it reads from can go away: the preserved ZIP is
     * a file a user can delete, and once it is gone the uuids are gone with it,
     * permanently, for a feature that has not shipped. One 50 KB csv, once per
     * install ever, is a cheap price for not discovering that later.
     *
     * Marked done even on a zero result, because "no preserved export" is an
     * answer that will not change.
     */
    void (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getMeta, setMeta } = require('@/db') as typeof import('@/db');
        if (getMeta('commentUuidBackfill') === '1') return;
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { originalZipBytes } = require('@/migrations') as typeof import('@/migrations');
        const bytes = await originalZipBytes();
        if (bytes === null) return; // iCloud unreachable — try again next launch
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { backfillCommentUuidsFromZip } = require('@/importer') as typeof import('@/importer');
        backfillCommentUuidsFromZip(bytes === 'none' ? undefined : bytes);
        setMeta('commentUuidBackfill', '1');
      } catch {
        // Nothing here is user-visible, and the flag stays unset so it retries.
      }
    })();
    const sub = AppState.addEventListener('change', (s) => {
      // 'background' only. 'inactive' also fires for the app switcher, the
      // notification shade and call banners — moments the user has not left
      // and is about to come straight back to. Syncing then meant the work was
      // still running on the JS thread when they returned, which is what a
      // user saw as buttons lagging and "working after a few tries".
      if (s === 'background') {
        void syncWidgets();
        void syncEpisodeNotifications();
        // Leaving the app is the moment a batch of ticks is finished, which
        // makes it the cheapest time to tell the other device about them.
        void syncDevices().catch(() => {});
      }
      // Coming BACK is the other half. A phone that sat in a pocket overnight
      // has a stale sweep; picking it up is the moment to top the numbers up,
      // and deferring behind runAfterInteractions keeps it off the frame the
      // user is actually looking at — the same reason the launch work above is
      // deferred. The throttle means an app switched to and away from ten times
      // in a minute still makes at most one round of requests.
      if (s === 'active') {
        /*
           * ANYTHING SIRI QUEUED WHILE THE APP WAS SHUT.
           *
           * An App Intent cannot write to the library — it appends a request to
           * the shared container instead (see `siri-bridge.ts`) — so returning to
           * the app is the moment those become real rows. Ahead of the deferred
           * work below and not behind it: somebody who told Siri they finished an
           * episode and then opened the app should find it already ticked, not
           * watch it appear a second later.
           *
           * The same call runs on launch, further up, for the cold-start case.
         */
        void applySiriQueue();
        runAfterInteractions(() => {
          // Same pair, same order, for the same reason as on launch: send
          // first, then read. A phone that sat in a pocket while its owner
          // rated three episodes on the train has three rows owed, and they
          // must be up before the aggregates that are supposed to include
          // them are cached. Both are no-ops when nothing changed.
          void (async () => {
            await syncArchiveIfNeeded();
            void maybePrefetchAggregates();
            void syncTogetherIfNeeded();
            // a phone picked up in the evening is the next chance after launch
            void checkAvailability();
          })();
        });
      }
    });
    return () => {
      sub.remove();
      task.cancel();
    };
  }, []);


  return (
    /*
     * THE SAFE AREA'S ONE SOURCE OF TRUTH.
     *
     * `react-native-safe-area-context` needs this ancestor: without it every
     * `useSafeAreaInsets()` and every `<SafeAreaView>` in the app reads zero,
     * silently. That is what put the close chevron on top of the status bar
     * clock on the community profile — the control was drawn exactly where a
     * 0pt inset says the screen begins, and the clock is unpressable, so the
     * screen had no way out.
     *
     * `initialMetrics` seeds the insets from the values the native side already
     * knows at launch, so the first frame is laid out correctly instead of
     * rendering at zero and jumping once the real values arrive.
     */
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/*
          * THE CLOCK AND THE BATTERY ARE DRAWN BY iOS, NOT BY US.
          *
          * This said "light" — white glyphs, correct for a black app and
          * invisible on a white one: the time, the signal bars and the battery
          * simply vanished when the light theme shipped. It is the one piece of
          * the screen a stylesheet cannot reach, so it has to be told.
          *
          * Follows the PAINTED scheme rather than the chosen one: with the
          * theme set to Device, `appliedLight()` already carries whatever the
          * phone resolved to at launch, which is exactly what the bar sits on.
          */}
        <StatusBar style={appliedLight() ? 'dark' : 'light'} />
        <ThemeProvider value={NAV_THEME}>
        <Stack
        // Re-reads every t() after a language switch. Not (tabs): it holds the
        // tab navigator, which listens for itself and remounts its own screens.
        screenLayout={SCREEN_LAYOUT}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          // VoiceOver names iOS's native back button after the screen behind,
          // and ours are mostly untitled or "(tabs)" -- so it said nothing
          // useful (Sophie, 2 Nov). 'minimal' keeps it off screen -- an arrow
          // only, as before -- while VoiceOver still reads it.
          headerBackTitle: t('a11y.back'),
          headerBackButtonDisplayMode: 'minimal',
        }}
        // Opens the push lock in `nav-guard` the moment a screen has arrived:
        // taps made while it was still opening are dropped, the next is not.
        screenListeners={{ transitionEnd: (e) => navTransitionEnded(e.data?.closing) }}>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={askNotify}>
          <Stack.Screen name="notify-optin" />
        </Stack.Protected>
        {/* language is reachable from the welcome screen too (a corner control
            lets a user read the import flow in their own language before
            onboarding finishes), so it sits outside the onboarded guard.
            It shows no library data and gates nothing else, so this doesn't
            weaken any other Protected group. */}
        <Stack.Screen name="language" />
        {/* restore is reached FROM the welcome screen, so it cannot live
            inside the onboarded guard — the people who need it have no
            library yet. Like language, it shows none of one. */}
        <Stack.Screen name="restore" />
        {/*
          * THE SIGN-IN CLUSTER, OUTSIDE THE ONBOARDED GUARD ON PURPOSE.
           *
           * `restore` above is reachable before onboarding — it has to be, it is
           * how a NEW PHONE gets its library back. But every screen it leads to
           * was declared inside `<Stack.Protected guard={onboarded && ...}>`
           * below, so on a fresh install "Continue with email" and "I use my own
           * server" pushed routes that did not exist and did nothing at all.
           * Silently, and for exactly the person the feature is for.
           *
           * NONE OF THEM SHOWS A LIBRARY, which is what that guard protects.
           * They are a sign-in form, a verification landing page, a handle
           * picker, a backup destination and a server address. `verify-email`
           * in particular must be reachable from a COLD deep link out of a mail
           * client, which its own comment already said and the guard defeated.
           *
          * Same shape as the bug in `leaveOnboarding`: something needed before
          * onboarding, gated on onboarding having finished.
          */}
        <Stack.Screen
          name="email-sign-in"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="verify-email"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
            gestureEnabled: false,
          }}
        />
        {/* TAPPING THE SEARCH FIELD SHOULD NOT SLIDE A NEW PAGE IN (4 Nov): the
            field is on screen already, so a push from the right read as the
            phone jumping. A quick fade opens it in place, like system search. */}
        <Stack.Screen name="search" options={{ animation: 'fade', animationDuration: 150 }} />
        <Stack.Screen
          name="cover-adjust"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
            // A swipe would close it half-way through a drag on the banner.
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="handle"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
            // The handle is not optional once a profile exists — a swipe-down
            // would leave the user joined under a `user_…` placeholder with no
            // obvious way back to this screen.
            gestureEnabled: false,
          }}
        />
        <Stack.Screen name="backup" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="hidden-genres" />
        <Stack.Screen name="inbox" />
        <Stack.Screen name="sign-in" />
        {/* The free month, just granted (2.0.3): opened by `claimFreeMonth`
            after any sign-in, so it lives beside sign-in, outside the guard. */}
        <Stack.Screen name="free-month" />
        {/* And its end, once, at the first launch after it (`freeMonthAfterRefresh`). */}
        <Stack.Screen name="free-month-ended" />
        <Stack.Screen name="cloud-backup" />
        <Stack.Screen name="devices" />
        <Stack.Screen name="ai-connect" />
        <Stack.Screen name="support" />
        <Stack.Screen name="self-host" />
        <Stack.Protected guard={onboarded && !askNotify}>
        <Stack.Screen name="(tabs)" />
        {/* show / episode / movie cover the whole screen incl. status bar, like
            the real app. Native pushes since 2.0.1 (they were transparentModal):
            only a screen inside the native stack gets a native header, and only
            native header buttons go into the iPhone Duo's strip. The screens that
            open them are pushes too, or a push would land behind a modal. */}
        <Stack.Screen
          name="show/[id]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="episode/[id]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="movie/[name]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        {/* joining the community. Both are full-height sheets rather than
            fade-in panels: they are decisions, not menus, and the slide up is
            what marks them as a step rather than a popup. */}
        <Stack.Screen
          name="join"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        {/* Also the landing point of `opentv://verify-email?token=…`, which
            is why it is a normal route rather than something nested under join:
            the link can arrive when the app is cold, from a mail client, with
            no navigation history behind it.

            `gestureEnabled: false` for the reason the handle screen has it —
            until this is done the account cannot do anything, and a swipe-down
            would leave somebody signed in, blocked, and looking at a Join
            button for an account they already have. */}
        {/* The landing point of `opentv://reset-password?token=…`. It was
            never registered, so every reset link in every email opened
            "Unmatched Route" — the one screen the whole reset flow needed.
            Same shape as verify-email above, and for the same reason: it
            arrives cold from a mail client with nothing behind it. */}
        <Stack.Screen
          name="reset-password"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        {/* Adding a password to an Apple or Google account. A plain push, not
            a modal: it is reached from Settings and unwinds back to it. */}
        <Stack.Screen name="set-password" />
        {/* ── OpenTV Plus ─────────────────────────────────────────────── */}
        {/* The paywall is a sheet, like join: an offer slides up over what
            you were doing and swipes away. The other two are destinations. */}
        <Stack.Screen
          name="paywall"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="deep-stats" />
        {/* A year of how it felt. Pushed like deep-stats, and reached from the
            same place: it is another way of reading the archive, not an action. */}
        <Stack.Screen name="emotion-calendar" />
        {/* The page behind the "On this day" strip — every memory, not today's. */}
        <Stack.Screen name="memories" />
        {/* The daily "Guess the show", and its own corner of Settings. */}
        {/* A past day opened from the archive fades in place, like search
            (7 Nov): it slid a second puzzle page in from the right over the
            archive. Today's, from the banner, is a normal push. */}
        <Stack.Screen
          name="puzzle"
          options={({ route }) => {
            // `from=archive` is today's row (2.3.1 still slid that one in).
            const p = route.params as { view?: string; day?: string; from?: string } | undefined;
            return p?.view || p?.day || p?.from ? { animation: 'fade', animationDuration: 150 } : {};
          }}
        />
        <Stack.Screen name="puzzle-intro" />
        {/* "New: Activity" (2.0.0), from the Profile banner. */}
        <Stack.Screen name="activity-intro" />
        <Stack.Screen name="puzzle-settings" />
        <Stack.Screen name="commsuni-blocks" />
        <Stack.Screen name="puzzle-archive" />
        {/* Plex: episodes watched on a server this app cannot see. */}
        <Stack.Screen name="plex" />
        <Stack.Screen name="jellyfin" />
        <Stack.Screen name="stremio" />
        <Stack.Screen name="simkl" />
        <Stack.Screen name="nuvio" />
        <Stack.Screen name="calendar-sync" />
        <Stack.Screen name="saved-images" />
        <Stack.Screen name="smart-reminders" />
        <Stack.Screen name="my-services" />
        {/* A sheet of its own: opened from Edit Profile (itself a sheet), a plain
            push landed behind it, and leaving closed both (4 Nov). */}
        <Stack.Screen name="seasonal" options={{ presentation: 'modal', headerShown: true }} />
        <Stack.Screen name="yearly-goal" />
        <Stack.Screen name="tonight" />
        <Stack.Screen name="ratings/[id]" />
        {/* Picking the profile theme by hand, when artwork will not give one. */}
        <Stack.Screen name="theme-colours" />
        <Stack.Screen name="profile-templates" />
        {/* The links on a profile — the one screen that publishes typed text. */}
        <Stack.Screen name="edit-links" />
        {/* Who you knew on TV Time, and which of them are here. A pushed page
            and not a sheet: it is reached from a menu row, a banner and a
            notification, all of which push. */}
        <Stack.Screen name="reconnect" />
        {/* An actor, reached by tapping their card in a show's Cast row. A
            pushed page rather than a modal: it is the middle of a journey —
            show → actor → another show — and a stack of sheets would bury the
            show underneath. */}
        <Stack.Screen name="person/[id]" />
        {/* A director/writer/producer and their films, on TMDB (2.4.9) — pushed
            the same way the actor page is. */}
        <Stack.Screen name="person/tmdb/[id]" />
        {/* Lists two people build together. Pushed, not modal: this is somewhere
            you come back to, and a sheet is for something you finish and
            dismiss. */}
        <Stack.Screen name="shared/index" />
        <Stack.Screen name="shared/[id]" />
        <Stack.Screen name="shared/create" />
        {/* Watching together became shared lists (2.4.3): kept as a redirect so
            old What's New rows and links holding /together still land. */}
        <Stack.Screen name="together/index" />
        <Stack.Screen name="timeline" />
        <Stack.Screen name="wrapped" />
        <Stack.Screen name="appearance" />
        {/* bringing the TV Time archive over, offered once joining is done and
            reachable forever from Settings → Account. A sheet like the two
            above it: it is the third step of the same decision, not a menu. */}
        <Stack.Screen
          name="seed"
          options={{
            presentation: 'transparentModal',
            animation: 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        {/* the community thread for an episode, a show or a film. Its own
            screen rather than a section inside the detail pages: those are one
            long ScrollView each, and a FlatList inside a ScrollView is the
            nested-virtualisation bug — see the note at the top of thread.tsx. */}
        {/* The live room on an episode's air night: a sheet, like the thread
            it sits beside — something you leave, not somewhere you go. */}
        <Stack.Screen
          name="room/[key]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="thread"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        {/* Somebody else's profile, and a list they published. Both are
            transparentModal + slide_from_bottom like every other detail sheet
            here, so a profile opened from a comment can be swiped away back
            onto the thread it came from rather than pushing a stack the user
            then has to unwind. */}
        <Stack.Screen
          name="profile/[handle]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        {/* Where a public profile's arrows lead: one shelf in full, and
            everything that person has written. The Profile tab's own sections
            each have a `›`; these are the same arrows on somebody else's. */}
        <Stack.Screen
          name="user-titles"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="user-people"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="user-lists"
          options={{
            headerShown: true,
            // A card, not a modal: list/[id] is a card push, and a card pushed
            // from a modal lands UNDER it on iOS — the list opened beneath.
            presentation: 'card',
            animation: 'slide_from_bottom',
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="user-comments"
          options={{
            headerShown: true,
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="list/[id]"
          options={{
            presentation: 'card',
            animation: 'slide_from_bottom',
            // A native push now (2.0.1), so its header and buttons are native and
            // reach the iPhone Duo's strip; swiping down still closes it.
            gestureDirection: 'vertical',
            fullScreenGestureEnabled: true,
          }}
        />
        <Stack.Screen name="review-movies" options={{ presentation: 'modal', headerShown: true }} />
        <Stack.Screen name="lists/create" options={{ presentation: 'modal' }} />
        {/* one comment and its replies — the permalink a tap on any card opens */}
        <Stack.Screen name="comment/[id]" options={{ presentation: 'modal', headerShown: true, animation: 'slide_from_bottom' }} />
        <Stack.Screen name="shared-comment/[id]" options={{ presentation: 'modal', headerShown: true, animation: 'slide_from_bottom' }} />
        {/* headerShown HERE, not only from NavHeader. In a modal, a header turned on
            from inside the page remounts it and wipes its state ("Dynamically
            changing header's visibility in modals"): a chosen cover title vanished
            and the list jumped to the top (31 Oct, live on 2.0.4). */}
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal', headerShown: true }} />
        <Stack.Screen name="cover-picker" options={{ headerShown: true }} />
        {/* Who asked to follow you. A modal, like every other list reached from
            a row rather than a tab. */}
        <Stack.Screen name="follow-requests" options={{ presentation: 'modal', headerShown: true, animation: 'slide_from_bottom' }} />
        <Stack.Screen name="create-topic" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="filters"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            animationDuration: 150,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="movie-filters"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            animationDuration: 150,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="everything-filters"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            animationDuration: 150,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="pick-artwork" options={{ presentation: 'card', animation: 'slide_from_right' }} />
        <Stack.Screen name="pick-gif" options={{ presentation: 'card', animation: 'slide_from_right' }} />
        <Stack.Screen
          name="add-widget"
          options={{ presentation: 'transparentModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: 'transparent' } }}
        />
        <Stack.Screen
          name="profile-menu"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="list-menu"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="mark-as"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        </Stack.Protected>
        </Stack>
        </ThemeProvider>
        {/* The router falls back to `about` for a frame or two before the effect
            above has replaced it with Welcome; nobody should see that frame. */}
        {((!onboarded && !preOnboardingRoute) || (askNotify && firstSegment !== 'notify-optin')) && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
        )}
        <MetaFillBar />
        <UpdateGate />
        <UndoToast />
        {repairPhase != null && (
          <View style={[StyleSheet.absoluteFill, styles.repairOverlay]}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.repairTitle}>{repairPhase}</Text>
            <Text style={styles.repairSub}>{t('startupRepair.body')}</Text>
            {/*
              THE ONE SCREEN IN THIS APP WHERE SOMEBODY IS MADE TO WAIT, so it
              is the only place a game belongs. Its loop runs on the UI thread
              precisely because the repair behind it is blocking the JS one —
              see `components/repair-game.tsx`.

              Under the text, not instead of it: the point is still to explain
              why the app is busy, and somebody who does not want to play should
              not have to work out what happened to their progress message.
            */}
            <View style={styles.repairGame}>
              <PopcornGame height={300} />
            </View>
          </View>
        )}
        {/* The season's logo over the launch screen — see season-splash.tsx. */}
        <SeasonSplash />
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  repairOverlay: {
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 16,
    zIndex: 900,
  },
  repairGame: { width: '100%', maxWidth: 340 },
  repairTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  repairSub: { color: colors.dim, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});

