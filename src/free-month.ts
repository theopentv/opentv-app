/**
 * "TRY PLUS FREE FOR A MONTH" (2.0.3) — an invitation somebody accepts.
 *
 * Thirty days of Plus once per person, granted by the SERVER into
 * `plus_until` — the lane gifts already use — so it reaches this phone through
 * the `/v1/me` that `refreshSession` asks anyway, and ends on its own. No store
 * trial, nothing renews. It needs an account, and that is half the point:
 * people try Plus AND accounts get made. Everything else in the app still
 * works without one ("No account needed" is a promise in the store listing).
 *
 * OPT-IN ONLY, NEVER GIVEN SILENTLY (Mahmood, 27 Oct). It was first claimed by
 * every sign-in, then also handed out from the dashboard; both are gone. The
 * only thing that asks for a month is "Try it free" on the card, which marks
 * the claim pending. Signed in, it is made at once; signed out, the card opens
 * sign-in and the `refreshSession` that follows makes it. A claim that could
 * not be made (offline, an email address not confirmed yet) stays pending and
 * is made at the next launch. The server decides; this only asks and listens.
 */
import { router } from 'expo-router';

import { track } from '@/analytics';
import { api, ApiError } from '@/api';
import { getToken, hasAccount, refreshSession } from '@/community-session';
import { Alert, Platform } from 'react-native';

import { getMeta, setMeta } from '@/db';
import {
  addFreeMonthUse,
  freeMonthEndDue,
  freeMonthInviteDue,
  freeMonthIsSoon,
  freeMonthReminders,
  FREE_MONTH_OVER,
  FREE_MONTH_PROMOS,
  offersAllowed,
  freeMonthStillWaiting,
  freeMonthUseOf,
  FREE_MONTH_USES,
  type FreeMonthServerState,
  type FreeMonthUse,
} from '@/free-month-rules';
import { currentLocale, t } from '@/i18n';
import { isPlus, PLUS_AVAILABLE } from '@/plus';
import { isCustomServer } from '@/server-url';

const PENDING_KEY = 'freeMonthPending';
/** 'no' once "No thanks" was tapped on either card. One-way: it never re-arms. */
const DECLINED_KEY = 'freeMonthDeclined';
/** The end of the month this phone was granted, for the paywall's sentence. */
export const FREE_MONTH_UNTIL_KEY = 'freeMonthUntil';
/** The scheduled reminders' ids, comma-separated, so a purchase can cancel both. */
const REMINDER_KEY = 'freeMonthReminder';
/** What the server last said: see `FreeMonthServerState`. */
const SERVER_KEY = 'freeMonthServer';
/** '1' once the store said Plus was bought while this phone knew of a month. */
const BOUGHT_KEY = 'freeMonthBought';
/** '1' once "Your free month has ended" was opened. One-way. */
const ENDED_KEY = 'freeMonthEndedShown';
/** The Plus features used during the month, for that screen. See `noteFreeMonthUse`. */
const USED_KEY = 'freeMonthUsed';
const COUNTED_CLOSED_KEY = 'freeMonthCountedClosed';
/** The scheduled Black Friday reminders on a phone with no account. */
const PROMO_IDS_KEY = 'freeMonthPromoIds';
/** News and offers: '1' yes, '0' no, '' never answered. The server's copy wins on refresh. */
export const OFFERS_KEY = 'offersPush';
/** '1' while this phone's answer has not reached the server (signed out, or the PUT failed). */
const OFFERS_DIRTY_KEY = 'offersPushDirty';
/** The `free_month_at` this phone has already welcomed, so a month the server gave is announced once. */
const WELCOMED_KEY = 'freeMonthWelcomed';
/** The name, never translated: the server's messages carry the same title. */
const APP_NAME = 'OpenTV';

export function freeMonthPending(): boolean {
  return getMeta(PENDING_KEY) === '1';
}

/**
 * A YES WAITING FOR THE SWITCH: before 1 December, or after it while the
 * server still says closed (the dashboard is turned on during the day, and a
 * phone past local midnight got there first). Without the second half, a tap
 * then said "Could not reach OpenTV" and the card vanished (review, 15 Nov).
 */
function waitingForSwitch(): boolean {
  const now = Date.now();
  return (
    hasAccount() &&
    freeMonthPending() &&
    (freeMonthIsSoon(now) || (freeMonthStillWaiting(now) && getMeta(SERVER_KEY) === 'closed'))
  );
}

/** Said "Count me in" and signed in: the card says so until its ✕. The Plus
 *  page has no ✕ and always says so: it is where somebody checks. */
export function freeMonthCounted(opts: { onPlusPage?: boolean } = {}): boolean {
  return waitingForSwitch() && (opts.onPlusPage === true || getMeta(COUNTED_CLOSED_KEY) !== '1');
}

/** The ✕ on "You're in". Closes the card only: the claim stays. */
export function closeFreeMonthCounted(): void {
  setMeta(COUNTED_CLOSED_KEY, '1');
}

/** Whether either invitation card may be drawn. Read in a focus effect, never in render. */
/**
 * `onPlusPage` (2.4.3): the Plus page offers it even after "No thanks" on the
 * Profile. Somebody who opened Plus themselves is asking about Plus, and
 * without this a dismissed card left no way back to the month at all.
 */
export function freeMonthInviteShown(opts: { onPlusPage?: boolean } = {}): boolean {
  // Already counted in: asking again would be the same question twice.
  if (waitingForSwitch()) return false;
  return freeMonthInviteDue({
    signedIn: hasAccount(),
    server: (getMeta(SERVER_KEY) ?? '') as FreeMonthServerState,
    plus: isPlus(),
    available: PLUS_AVAILABLE,
    customServer: isCustomServer(),
    declined: !opts.onPlusPage && getMeta(DECLINED_KEY) === 'no',
    soon: freeMonthIsSoon(Date.now()),
    over: Date.now() >= FREE_MONTH_OVER,
  });
}

/**
 * "COUNT ME IN", ON THE SERVER TOO (2.4.3). So it can be counted, so the month
 * arrives on 1 December without waiting for this phone, and so the reminders
 * skip somebody who already said yes. Best effort: the phone's own pending
 * claim is still what makes the month happen if this never gets through.
 */
async function reportCountIn(): Promise<void> {
  try {
    const token = await getToken();
    if (!token) return;
    await api('/v1/me/free-month/count-in', { method: 'POST', token, body: { lang: currentLocale() } });
  } catch {
    // Sent again at the next launch: `free_month_counted` is still false.
  }
}

export function offersOn(): boolean {
  return offersAllowed(getMeta(OFFERS_KEY), Platform.OS);
}

/** The switch in Notifications. Signed in, the server holds it for its messages. */
export async function setOffers(on: boolean): Promise<void> {
  setMeta(OFFERS_KEY, on ? '1' : '0');
  setMeta(OFFERS_DIRTY_KEY, '1');
  void syncFreeMonthPromos();
  await sendOffers({ on, lang: currentLocale() });
}

/** Best effort; the dirty mark keeps it for the next launch if it does not land. */
async function sendOffers(body: { on?: boolean; lang: string }): Promise<void> {
  try {
    const token = await getToken();
    if (!token) return;
    await api('/v1/me/offers', { method: 'PUT', token, body });
    if (body.on !== undefined) setMeta(OFFERS_DIRTY_KEY, '');
  } catch {
    // Sent again from `freeMonthAfterRefresh`.
  }
}

/**
 * THE BLACK FRIDAY REMINDERS FOR A PHONE WITH NO ACCOUNT, scheduled here
 * because the server cannot reach it (it never talks to the server, by
 * design). Signed in, the server's messages do it instead. Re-done on every
 * call: cancelled first, then scheduled only while they still make sense.
 */
let promoChain: Promise<void> = Promise.resolve();

/** One at a time: two syncs reading and clearing the ids together left reminders nobody could cancel. */
export function syncFreeMonthPromos(): Promise<void> {
  promoChain = promoChain.then(syncPromosOnce, syncPromosOnce);
  return promoChain;
}

async function syncPromosOnce(): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    for (const id of (getMeta(PROMO_IDS_KEY) ?? '').split(',').filter(Boolean)) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
    setMeta(PROMO_IDS_KEY, '');
    const wanted =
      offersOn() &&
      !hasAccount() &&
      !freeMonthPending() &&
      getMeta(DECLINED_KEY) !== 'no' &&
      getMeta(SERVER_KEY) !== 'claimed' &&
      getMeta(SERVER_KEY) !== 'ended' &&
      !isPlus() &&
      PLUS_AVAILABLE &&
      !isCustomServer();
    if (!wanted) return;
    const ids: string[] = [];
    for (const p of FREE_MONTH_PROMOS) {
      if (p.at <= Date.now()) continue;
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: { title: APP_NAME, body: t(`freeMonthOptIn.${p.key}`), data: { kind: 'message', route: '/paywall' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.at) },
        }),
      );
    }
    setMeta(PROMO_IDS_KEY, ids.join(','));
  } catch {
    // No permission, or no notifications here: the card in the Profile still says it.
  }
}

/**
 * "Try it free", on either card. Pending first, so a claim that fails for a
 * reason that may pass (no network) is made at the next launch. Signed out,
 * the sign-in it opens makes the claim through `refreshSession`.
 */
export async function acceptFreeMonth(from: 'import' | 'profile' | 'paywall'): Promise<void> {
  setMeta(PENDING_KEY, '1');
  // A yes on the Plus page after a "No thanks" on the Profile: the yes is the answer now.
  setMeta(DECLINED_KEY, '');
  void syncFreeMonthPromos();
  if (!hasAccount()) {
    track('free_month_invite', { from, answer: 'sign_in' });
    // `for` puts the month on the sign-in page: tapping "Try it free" and
    // landing on a page that never mentions it read as a bait (27 Oct sim run).
    router.push('/sign-in?for=free-month');
    return;
  }
  track('free_month_invite', { from, answer: 'claim' });
  // Before it opens this is "Count me in": the claim waits for the switch.
  if (!freeMonthIsSoon(Date.now())) await claimFreeMonth();
  else await reportCountIn();
}

/** "No thanks", on either card. Both stop for good. */
export function declineFreeMonth(from: 'import' | 'profile' | 'paywall'): void {
  setMeta(DECLINED_KEY, 'no');
  setMeta(PENDING_KEY, '');
  track('free_month_invite', { from, answer: 'no' });
  void syncFreeMonthPromos();
}

/**
 * WHAT `refreshSession` HEARD, on the `/v1/me` every launch asks.
 *
 * THE SWITCH. `free_month_open: false` is the dashboard saying the offer is
 * off: the pending claim is dropped rather than asked and refused, unless it
 * is a "Count me in" still waiting for its date, and the card hides on a
 * signed-in phone. Remembered in `meta` so the card, which
 * cannot fetch, reads it on focus.
 *
 * THE END. The first launch after the month passed opens "Your free month has
 * ended", once — here because this is the launch's first word from the server
 * on whether somebody is Plus some other way (`is_plus`).
 */
export function freeMonthAfterRefresh(me: {
  free_month_open?: boolean;
  free_month_ended?: boolean;
  free_month_at?: string | null;
  free_month_counted?: boolean;
  offers_push?: number | null;
  offers_lang?: string | null;
  plus_until?: string | null;
  is_plus?: boolean;
}): void {
  // NEWS AND OFFERS. An answer this phone has not delivered yet (given signed
  // out, or a PUT that failed) goes up and wins; otherwise the server's does.
  const local = getMeta(OFFERS_KEY);
  const unsent = getMeta(OFFERS_DIRTY_KEY) === '1' || ((local === '0' || local === '1') && me.offers_push == null);
  if (unsent && (local === '0' || local === '1')) void sendOffers({ on: local === '1', lang: currentLocale() });
  else {
    if (me.offers_push === 0 || me.offers_push === 1) setMeta(OFFERS_KEY, String(me.offers_push));
    // The language a broadcast is written in follows the app's.
    if (me.offers_lang !== currentLocale()) void sendOffers({ lang: currentLocale() });
  }
  // 'ended': the owner turned it off after it ran. Nothing is offered or
  // waited for any more: the card goes, everywhere, and so does a yes.
  const state: FreeMonthServerState = me.free_month_at
    ? 'claimed'
    : me.free_month_open === true
      ? 'open'
      : me.free_month_ended === true
        ? 'ended'
        : 'closed';
  setMeta(SERVER_KEY, state);
  // The server holds a yes this phone forgot (another device, a reinstall):
  // take it as this phone's own, so the card says "You're in".
  if (me.free_month_counted === true && state !== 'claimed' && state !== 'ended' && !freeMonthPending()) setMeta(PENDING_KEY, '1');
  // A yes given before 2.4.3, or while the server could not be reached.
  if (me.free_month_counted === false && waitingForSwitch()) void reportCountIn();
  void syncFreeMonthPromos();
  // A MONTH THE SERVER GAVE (the switch going on grants every recorded yes):
  // the same welcome, reminders and end screen as one claimed here.
  if (state === 'claimed' && me.free_month_at) {
    const welcomed = getMeta(WELCOMED_KEY);
    setMeta(WELCOMED_KEY, me.free_month_at);
    // 'here': claimed on this phone, which already said so.
    if (welcomed !== 'here' && welcomed !== me.free_month_at) welcomeMonth(me.plus_until ?? null);
  }
  if (state === 'open') {
    if (freeMonthPending()) void claimFreeMonth();
  } else if (state === 'claimed' || state === 'ended' || !freeMonthStillWaiting(Date.now())) {
    setMeta(PENDING_KEY, '');
  }

  const due = freeMonthEndDue({
    until: getMeta(FREE_MONTH_UNTIL_KEY),
    nowMs: Date.now(),
    shown: getMeta(ENDED_KEY) === '1',
    bought: getMeta(BOUGHT_KEY) === '1',
    plus: me.is_plus === true,
    available: PLUS_AVAILABLE,
    customServer: isCustomServer(),
  });
  if (!due) return;
  setMeta(ENDED_KEY, '1');
  track('free_month_ended');
  router.push('/free-month-ended');
}

/**
 * A PLUS GATE PASSED DURING THE MONTH. Called by `requirePlus` with the name
 * it was given, so the end screen can say what somebody actually used rather
 * than a list of everything. Only while a month this phone claimed is running
 * and not bought: afterwards it is not a free month any more.
 */
export function noteFreeMonthUse(from: string): void {
  const use = freeMonthUseOf(from);
  if (!use) return;
  const until = Date.parse(getMeta(FREE_MONTH_UNTIL_KEY) ?? '');
  if (!(until > Date.now()) || getMeta(BOUGHT_KEY) === '1') return;
  const stored = getMeta(USED_KEY) ?? '';
  const next = addFreeMonthUse(stored, use);
  if (next !== stored) setMeta(USED_KEY, next);
}

/**
 * What the end screen lists as used, in its order. Cloud Backup from its own
 * last-run time: a backup inside the thirty days counts.
 */
export function freeMonthUsed(): FreeMonthUse[] {
  const used = new Set((getMeta(USED_KEY) ?? '').split(','));
  const until = Date.parse(getMeta(FREE_MONTH_UNTIL_KEY) ?? '');
  const backup = Number(getMeta('cloudBackupAt') ?? '');
  if (backup > until - 30 * 86_400_000 && backup <= until) used.add('backup');
  return FREE_MONTH_USES.filter((u) => used.has(u));
}

/**
 * The news of a month this phone did not ask for at that moment: the server
 * gave it to a recorded "Count me in" when the switch went on. A payer's went
 * on the store's date (nothing here ends); anybody else's gets the welcome,
 * the reminders and, later, the end screen.
 */
function welcomeMonth(plusUntil: string | null): void {
  track('free_month_granted');
  const until = plusUntil && Date.parse(plusUntil) > Date.now() ? plusUntil : null;
  if (!until) {
    Alert.alert(t('freeMonthOptIn.storeAddedTitle'), t('freeMonthOptIn.storeAddedBody'));
    return;
  }
  setMeta(FREE_MONTH_UNTIL_KEY, until);
  setMeta(USED_KEY, '');
  void scheduleFreeMonthReminders(until);
  router.push('/free-month');
}

let claiming = false;

export async function claimFreeMonth(): Promise<void> {
  if (claiming) return;
  claiming = true;
  try {
    // A grant from somebody else's server is ignored (`setServerPlus`), and a
    // build that cannot sell Plus has nothing to remind anybody about.
    if (!PLUS_AVAILABLE || isCustomServer()) {
      setMeta(PENDING_KEY, '');
      return;
    }
    const token = await getToken();
    if (!token) return;
    const res = await api<{ granted: boolean; plus_until?: string; reason?: string; via?: string }>('/v1/me/free-month', {
      method: 'POST',
      token,
    });
    if (res.granted || res.reason !== 'closed' || !freeMonthStillWaiting(Date.now())) setMeta(PENDING_KEY, '');
    if (!res.granted || !res.plus_until) {
      // 'closed' or 'claimed': the card hides on its next focus.
      if (res.reason === 'closed' || res.reason === 'claimed') setMeta(SERVER_KEY, res.reason);
      // Still waiting for the switch: make sure the server holds the yes, so
      // turning it on gives this person the month too.
      if (res.reason === 'closed' && freeMonthPending()) void reportCountIn();
      return;
    }
    setMeta(SERVER_KEY, 'claimed');
    setMeta(WELCOMED_KEY, 'here');
    // A PAYER'S MONTH WENT ON THE STORE'S DATE (2.1.0). Nothing here ends and
    // nothing "simply stops": no reminders, no ended screen, just the news.
    if (res.via === 'store') {
      track('free_month_granted');
      Alert.alert(t('freeMonthOptIn.storeAddedTitle'), t('freeMonthOptIn.storeAddedBody'));
      return;
    }
    setMeta(FREE_MONTH_UNTIL_KEY, res.plus_until);
    setMeta(USED_KEY, '');
    track('free_month_granted');
    void scheduleFreeMonthReminders(res.plus_until);
    // Plus switches on through the same read every grant uses.
    await refreshSession().catch(() => {});
    router.push('/free-month');
  } catch (e) {
    /*
     * KEPT PENDING for the next launch when the answer may change: no network,
     * an email not confirmed yet, too many requests. Any other refusal is final
     * and is not asked again on every launch for ever.
     */
    const retry =
      !(e instanceof ApiError) ||
      e.code === 'network' ||
      e.code === 'email_unverified' ||
      e.code === 'rate_limited' ||
      e.status >= 500;
    if (!retry) setMeta(PENDING_KEY, '');
  } finally {
    claiming = false;
  }
}

/**
 * DAY 25, "Your free month ends in 5 days", AND THE LAST DAY, "Your free month
 * ends today". Both open the paywall, which leads with the annual plan. Local
 * notifications, so they need no push token.
 */
async function scheduleFreeMonthReminders(untilIso: string): Promise<void> {
  const { fiveDays, lastDay } = freeMonthReminders(untilIso, Date.now());
  const ids: string[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { t } = require('@/i18n') as typeof import('@/i18n');
    const at = async (date: Date | null, title: string) => {
      if (!date) return;
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body: t('freeMonth.reminderBody'),
            // '/paywall' is in MESSAGE_ROUTES, the closed list a tap may open.
            data: { kind: 'message', route: '/paywall' },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        }),
      );
    };
    await at(fiveDays, t('freeMonth.reminderTitle'));
    await at(lastDay, t('freeMonthOptIn.endsTodayTitle'));
  } catch {
    // No permission, or no notifications here: the month still ends quietly.
  }
  setMeta(REMINDER_KEY, ids.join(','));
}

/**
 * The store says Plus is bought. Called on every such answer, so it only acts
 * for a phone that knows of a month: "your free month ends" would now be
 * wrong, and so would "your free month has ended" afterwards.
 */
export function freeMonthBought(): void {
  if (!getMeta(FREE_MONTH_UNTIL_KEY) || getMeta(BOUGHT_KEY) === '1') return;
  setMeta(BOUGHT_KEY, '1');
  const ids = (getMeta(REMINDER_KEY) ?? '').split(',').filter(Boolean);
  if (ids.length === 0) return;
  setMeta(REMINDER_KEY, '');
  void (async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Notifications = require('expo-notifications') as typeof import('expo-notifications');
      for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    } catch {
      // Already fired or gone.
    }
  })();
}
