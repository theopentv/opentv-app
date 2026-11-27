/**
 * The OpenTV Plus paywall — a sheet, like `join`, because it is an offer that
 * slides up over what you were doing and swipes away again.
 *
 * PRICES ARE NEVER WRITTEN DOWN HERE. Every figure on this screen comes from
 * the RevenueCat package, already formatted for the storefront's currency, and
 * the annual saving is computed from the two real prices — a hardcoded "SAVE
 * 37%" is a lie the first time a price moves in one country, and App Review
 * rejects a paywall whose numbers do not match the products.
 *
 * WHEN THERE ARE NO PACKAGES — no keys yet, no products yet, or no network —
 * the screen still explains what Plus is and puts the buttons in an
 * unavailable state. A paywall that renders nothing teaches the user nothing.
 *
 * `paywall_shown` is fired by `requirePlus()` in `@/plus`, not here: the gate
 * knows which feature was asked for and this screen would only be guessing.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { appUrl } from '@/links';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { PurchasesPackage } from 'react-native-purchases';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/text';
import { FreeMonthCard } from '@/components/free-month-card';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import { getProfileId } from '@/community-session';
import { ContentColumn, NavHeader, Screen } from '@/components/ui';
import { tapLight } from '@/haptics';
import { currentLocale, t } from '@/i18n';
import { formatCount, intlTag } from '@/locale-resolve';
import { formatCountdown, offerSecondsLeft, planOffer, type ShownOffer } from '@/offers';
import { FREE_PUBLISHED_FAVOURITES, FREE_PUBLISHED_LISTS, onlyGrantedPlus, setPlusEntitled, usePlus } from '@/plus';
import { getMeta } from '@/db';
import { assistantsBlocked, STOREFRONT_KEY } from '@/pure';
import { FREE_MONTH_UNTIL_KEY } from '@/free-month';
import {
  annualSaving,
  appleExtras,
  buy,
  checkCreatorCode,
  creatorOffer,
  getOffering,
  getPersonalOffer,
  plusStatus,
  APPLE_REDEEM_URL,
  restore,
  type AppleExtras,
  type Plans,
  type PersonalOffer,
  type PlusStatus,
} from '@/purchases';
import { SIDELOADED } from '@/sideload';
import { colors, radius, space, ls } from '@/theme';

/**
 * What the tier actually is, in the order it is worth reading.
 *
 * THE PROFILE COMES FIRST because it is the only thing here that a subscriber
 * MAKES and other people see. Deep Stats, the filters and the heatmap are each
 * bought by one person and looked at by that same person; an arranged profile
 * is looked at by everybody who visits, almost all of them on the free tier.
 *
 * SHARED LISTS ARE SECOND, and they are the other outward-facing one: starting
 * one is the paid act and JOINING is free for ever, so a subscription pulls
 * other people into the app rather than walling one person in.
 *
 * This list ran to five for a long time and named none of the above — the
 * widgets, the filters, the heatmap and shared lists had all shipped without
 * ever appearing on the screen whose whole job is to say what Plus is.
 */
const BENEFITS = [
  // THE TWO THAT KEEP A LIBRARY, first: they are what one person on one
  // phone buys, and the screen listed neither (1 Oct).
  { icon: 'cloud-upload-outline', key: 'plus.benefit.backup' },
  { icon: 'sync-outline', key: 'plus.benefit.sync' },
  { icon: 'calendar-outline', key: 'plus.benefit.calendar' },
  // 2.4.4: the Settings row existed since 2.3.0 but this screen never said so.
  // Dropped on the China storefront, like the row itself (see assistantsBlocked).
  { icon: 'sparkles-outline', key: 'plus.benefit.assistants' },
  { icon: 'stats-chart-outline', key: 'plus.benefit.stats' },
  { icon: 'flame-outline', key: 'plus.benefit.heatmap' },
  { icon: 'funnel-outline', key: 'plus.benefit.filters' },
  { icon: 'color-palette-outline', key: 'plus.benefit.themes' },
  // 2.2.2: the daily puzzle's streak, kept through a busy week.
  { icon: 'snow-outline', key: 'plus.benefit.streak' },
  /*
   * THE DIVIDER, AND WHY THE ORDER ABOVE IT CHANGED.
   *
   * Seven of the twelve Plus features and five of the nine lines on this screen
   * were about a profile other people look at. Four in five people who open the
   * app never join the community, and this screen read to every one of them as
   * "pay to be social" — an offer addressed to somebody else.
   *
   * So the top of the list is now what one person gets on their own phone, and
   * the community half sits under a line that says so. Nothing moved tier and
   * nothing was removed; a reader who never joins can now see, in the first
   * four lines, what they would actually be buying.
   */
  { divider: 'plus.benefit.communityHeading' },
  { icon: 'grid-outline', key: 'plus.benefit.profile' },
  { icon: 'people-outline', key: 'plus.benefit.shared' },
  { icon: 'image-outline', key: 'plus.benefit.pictures' },
  { icon: 'list-outline', key: 'plus.benefit.lists' },
  { icon: 'heart-outline', key: 'plus.benefit.badge' },
] as const;

/**
 * The comparison, and the reason its first row exists.
 *
 * `free`/`plus` are null for "—" and true for a tick. The leading row is the
 * whole tracker, ticked on BOTH sides: without it a table of things the free
 * tier does not get reads as a list of things that have just been taken away,
 * and nothing about the tracker changed.
 */
const COMPARE: { key: Parameters<typeof t>[0]; free: string | null | true; plus: string | true }[] = [
  { key: 'plus.compare.everything', free: true, plus: true },
  { key: 'plus.compare.backup', free: null, plus: true },
  { key: 'plus.compare.sync', free: null, plus: true },
  { key: 'plus.compare.calendar', free: null, plus: true },
  /*
   * THE PROFILE COMES FIRST BECAUSE IT IS THE ONE OTHER PEOPLE SEE.
   *
   * Deep Stats, the filters and the heatmap are all bought by one person and
   * looked at by that same person. An arranged profile is the only thing on
   * this list a subscriber makes and everybody else enjoys — and it was
   * missing from this table entirely, which meant the tier's largest feature
   * was invisible on the one screen that exists to explain the tier.
   */
  { key: 'plus.compare.widgets', free: null, plus: true },
  /*
   * THE NUMBER IS THE POINT, not a tick. Starting a shared list past the first
   * is the paid act; JOINING one is free at every tier, for ever. A row reading
   * "—/✓" would say the opposite of the design and put people off inviting the
   * friends the feature exists for. Since 2.4.3 it is the WHOLE rule: one free
   * shared list across both old kinds (films, shows and tracking, up to 5
   * people), more with Plus; no per-show limit any more.
   */
  { key: 'plus.compare.shared', free: '1', plus: '∞' },
  { key: 'plus.compare.pictures', free: null, plus: true },
  { key: 'plus.compare.themes', free: null, plus: true },
  { key: 'plus.compare.lists', free: String(FREE_PUBLISHED_LISTS), plus: '∞' },
  { key: 'plus.compare.favourites', free: String(FREE_PUBLISHED_FAVOURITES), plus: '∞' },
  { key: 'plus.compare.stats', free: null, plus: true },
  { key: 'plus.compare.filters', free: null, plus: true },
  { key: 'plus.compare.heatmap', free: null, plus: true },
  { key: 'plus.compare.crowd', free: null, plus: true },
  { key: 'plus.compare.badge', free: null, plus: true },
  // A freeze covers a missed puzzle day by itself; repair is Plus only.
  { key: 'plus.compare.freezes', free: '1', plus: '3' },
  { key: 'plus.compare.repair', free: null, plus: true },
];

export default function PaywallScreen() {
  const insets = useSafeAreaInsets();
  const plus = usePlus();
  // Re-read on focus: sign-in is a push away, and coming back should drop the card.
  const [signedIn, setSignedIn] = useState(() => getProfileId() != null);
  useFocusEffect(useCallback(() => setSignedIn(getProfileId() != null), []));
  /*
   * PLUS THAT NOBODY PAID FOR (2.0.3): the free month, or a gift. "Thank you,
   * you're paying for the servers" was the wrong sentence, and the plans were
   * hidden from exactly the person the day-25 reminder sends here to keep
   * Plus. State, re-read on focus and after a purchase or restore (which turns
   * a grant into a subscription without `plus` changing), never in render.
   */
  const [granted, setGranted] = useState(onlyGrantedPlus);
  useFocusEffect(useCallback(() => setGranted(onlyGrantedPlus()), []));
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [plans, setPlans] = useState<Plans | null>(null);
  const [selected, setSelected] = useState<'annual' | 'monthly' | 'special'>('annual');
  // What Apple will discount for this person (intro eligibility, win-back),
  // and the dashboard's personal offer — see `appleExtras` / `getPersonalOffer`.
  const [extras, setExtras] = useState<{ annual: AppleExtras; monthly: AppleExtras } | null>(null);
  const [personal, setPersonal] = useState<PersonalOffer | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const grantedUntil = (() => {
    const v = granted ? getMeta(FREE_MONTH_UNTIL_KEY) : null;
    return v && Date.parse(v) > now ? v : null;
  })();
  /*
   * WHAT A SUBSCRIBER IS ACTUALLY PAYING FOR, and when it happens again.
   *
   * This screen said "thank you" and stopped. Somebody paying could not see
   * their renewal date, could not tell whether it WOULD renew, and had no route
   * to Apple's cancel page — which Apple requires to exist and which, hidden,
   * turns into a refund request instead of a cancellation.
   *
   * Fetched rather than derived: the date lives with the store, not on this
   * phone, and `isPlus()` knows only yes or no.
   */
  const [status, setStatus] = useState<PlusStatus | null>(null);
  useEffect(() => {
    if (!plus) return;
    let alive = true;
    void plusStatus().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, [plus]);
  const [busy, setBusy] = useState(false);
  // A creator code (Android) — see `creatorOffer` in purchases.ts.
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeText, setCodeText] = useState('');
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getOffering().then((r) => {
      if (!live || !r.ok) return;
      setPlans(r.value);
      // Whichever exists wins when only one does, so the selection can never
      // point at a package the CTA cannot buy.
      if (!r.value.annual && r.value.monthly) setSelected('monthly');
      void appleExtras(r.value).then((x) => {
        if (live) setExtras(x);
      });
      void getPersonalOffer(r.value).then((o) => {
        if (!live || !o) return;
        setPersonal(o);
        // Somebody given an offer opens the paywall to see it: preselect it.
        setSelected('special');
      });
    });
    return () => {
      live = false;
    };
  }, []);

  /*
   * THE COUNTDOWN IS THE SERVER'S END, never this screen's. `ends_at` was set
   * once in the dashboard and cannot move, so closing and reopening the
   * paywall shows less time, not a fresh 48 hours. A tick a second only while
   * an offer is on screen; at zero the card goes, without a reload, and the
   * selection falls back to a plan that is still for sale.
   */
  const secondsLeft = personal ? offerSecondsLeft(personal.endsAt, now) : 0;
  const ticking = secondsLeft > 0;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);

  const ios = Platform.OS === 'ios';
  const shownFor = (pkg: PurchasesPackage | null, x: AppleExtras | undefined): ShownOffer | null =>
    pkg
      ? planOffer({
          ios,
          product: pkg.product,
          introEligible: x?.introEligible ?? false,
          apple: x?.winBack ?? null,
          option: code ? creatorOffer(pkg) : null,
        })
      : null;
  const annualShown = shownFor(plans?.annual ?? null, extras?.annual);
  const monthlyShown = shownFor(plans?.monthly ?? null, extras?.monthly);
  const specialShown =
    personal && secondsLeft > 0
      ? planOffer({ ios, product: personal.pkg.product, introEligible: false, apple: personal.apple?.discount, option: personal.option })
      : null;
  // An offer it cannot put into words is not shown as "special" at the full price.
  const specialLive = specialShown != null;
  const plan = selected === 'special' && !specialLive ? (plans?.annual ? 'annual' : 'monthly') : selected;

  const chosen: PurchasesPackage | null =
    plan === 'special' ? personal!.pkg : plans ? (plan === 'annual' ? plans.annual : plans.monthly) : null;
  const chosenShown = plan === 'special' ? specialShown : plan === 'annual' ? annualShown : monthlyShown;
  const discounted = plan !== 'special' && code != null && creatorOffer(chosen) != null;
  const trial = chosenShown?.kind === 'trial';

  const applyCode = () => {
    if (!plans) return;
    const ok = checkCreatorCode(plans, codeText);
    if (!ok) {
      Alert.alert(t('plus.code.invalid'));
      return;
    }
    tapLight();
    setCode(ok);
    setCodeOpen(false);
    track('plus_code_applied');
  };

  const haveCode = () => {
    tapLight();
    // iPhone: no field here (App Review, 3.1.1). Apple's page takes the code.
    if (Platform.OS === 'ios') {
      track('plus_code_applied');
      void Linking.openURL(APPLE_REDEEM_URL);
      return;
    }
    setCodeOpen(true);
  };
  const saving = plans ? annualSaving(plans) : null;

  const go = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    tapLight();
    const r = await buy(chosen, {
      code: plan === 'special' ? null : code,
      winBack: plan === 'special' ? null : extras?.[plan]?.winBack ?? null,
      personal: plan === 'special' ? personal : null,
    });
    setBusy(false);
    setGranted(onlyGrantedPlus());
    if (r.ok && r.value) {
      // The package TYPE, never a price or a product id — shape, not content.
      track('plus_purchased', { plan, from: from ?? 'unknown', code: discounted ? 1 : 0 });
      return;
    }
    if (!r.ok && r.reason === 'cancelled') return;
    Alert.alert(t('plus.failedTitle'), t('plus.failedBody'));
  };

  const doRestore = async () => {
    if (busy) return;
    setBusy(true);
    tapLight();
    const r = await restore();
    setBusy(false);
    setGranted(onlyGrantedPlus());
    if (r.ok && r.value) {
      track('plus_restored');
      Alert.alert(t('plus.restoredTitle'), t('plus.restoredBody'));
    } else if (r.ok) {
      Alert.alert(t('plus.nothingTitle'), t('plus.nothingBody'));
    } else if (r.reason !== 'cancelled') {
      Alert.alert(t('plus.failedTitle'), t('plus.failedBody'));
    }
  };

  return (
    <Screen>
      <NavHeader title={t('plus.title')} close />
      <ContentColumn onePane style={{ flex: 1, paddingHorizontal: space.xl }}>
        {/*
          `flex: 1` FOR THE SAME REASON AS THE JOIN SCREEN, and here it is worse.

          The buy button lives in the `actions` View below this, not inside it.
          A ScrollView without a flex of its own takes the full height of its
          content, and this screen carries a seven-row comparison table, the
          plan options and the trial line — in six languages, one of which
          reverses the layout. On a small phone with large accessibility text it
          overflows, and what gets pushed past the bottom edge is the only
          control that takes money.

          Found by sweeping for the shape after the join screen was reported.
          Nobody reported this one, because the tier is not on sale yet — it
          would have been discovered by a customer who could not pay.
        */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {/* Long-press flips the entitlement in dev builds, so every Plus
              feature can be built and reviewed before a store product exists.
              __DEV__ only — it is compiled out of a release bundle. */}
          {/* A Pressable only for the dev long-press; not an element, so the
              title underneath reads as the heading it is. */}
          <Pressable
            accessible={false} importantForAccessibility="no"
            onLongPress={__DEV__ ? () => { tapLight(); setPlusEntitled(!plus); } : undefined}
            delayLongPress={800}>
            <Image source={require('@/assets/images/icon.png')} style={styles.mark} contentFit="contain" />
            <Text style={styles.title} accessibilityRole="header">
              {t('plus.title')}
            </Text>
          </Pressable>

          {plus && granted ? (
            <>
              <Text style={styles.thanksTitle}>{t('freeMonth.paywallTitle')}</Text>
              <Text style={styles.sub}>
                {grantedUntil
                  ? t('freeMonth.paywallUntil', {
                      date: new Date(grantedUntil).toLocaleDateString(intlTag(currentLocale()), {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                    })
                  : t('freeMonth.paywallNoDate')}
              </Text>
            </>
          ) : plus ? (
            <>
              <Text style={styles.thanksTitle}>{t('plus.thanksTitle')}</Text>
              <Text style={styles.sub}>{t('plus.thanksBody')}</Text>
              {/* NO ACCOUNT, NO BACKUP. "Everything is unlocked" was true of this
                  device and false of the half that runs on the server — OpenTV
                  Backup and Sync — which a buyer with no account never got, and
                  was never told about. Asked AFTER buying, never to buy (Apple). */}
              {!signedIn && (
                <View style={styles.accountCard}>
                  <Text style={styles.accountTitle}>{t('plus.accountTitle')}</Text>
                  <Text style={styles.accountBody}>{t('plus.accountBody')}</Text>
                  <Pressable accessibilityRole="button" style={styles.accountCta} onPress={() => router.push('/sign-in?next=/cloud-backup')}>
                    <Text style={styles.accountCtaText}>{t('plus.accountCta')}</Text>
                  </Pressable>
                </View>
              )}
              {/*
                THE DATE MEANS THE OPPOSITE THING DEPENDING ON `willRenew`.
                "Renews on the 12th" and "ends on the 12th" are the same date
                and opposite sentences, and telling a cancelled subscriber the
                first is a lie they find out about at the worst moment.
              */}
              {status?.expires != null && (
                <Text style={styles.renewal}>
                  {t(
                    status.trial
                      ? 'plus.trialUntil'
                      : status.willRenew
                        ? 'plus.renewsOn'
                        : 'plus.endsOn',
                    {
                      date: new Date(status.expires).toLocaleDateString(intlTag(currentLocale()), {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                    },
                  )}
                </Text>
              )}
              {/* CANCELLING IS NEVER HIDDEN. Apple requires the route and a
                  tier that buries it collects refunds rather than renewals. */}
              {status?.managementUrl != null && (
                <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(status.managementUrl!).catch(() => {})}>
                  <Text style={styles.manage}>{t('plus.manage')}</Text>
                </Pressable>
              )}
            </>
          ) : (
            <Text style={styles.sub}>{t('plus.tagline')}</Text>
          )}

          {/* BLACK FRIDAY (2.4.3): the free month, here too. The Profile card was
              the only door, so somebody who closed it or never opened the
              Profile could not find it; the card hides itself when it has
              nothing to offer (already taken, a server that is not ours). */}
          <FreeMonthCard from="paywall" style={styles.freeMonth} />

          <View style={styles.benefits}>
            {BENEFITS.filter((b) => !('key' in b && b.key === 'plus.benefit.assistants' && assistantsBlocked(getMeta(STOREFRONT_KEY)))).map((b) =>
              'divider' in b ? (
                <Text key={b.divider} style={styles.benefitHeading}>
                  {t(b.divider)}
                </Text>
              ) : (
                <View key={b.key} style={styles.benefit}>
                  <Ionicons name={b.icon} size={20} color={colors.yellow} style={styles.benefitIcon} />
                  <Text style={styles.benefitText}>{t(b.key)}</Text>
                </View>
              ),
            )}
          </View>

          {plus && !granted ? null : plans && (plans.annual || plans.monthly) ? (
            <View style={styles.plans}>
              {specialLive && personal && (
                <PlanCard
                  label={t('offers.special.title')}
                  countdown={t('offers.special.endsIn', { time: formatCountdown(secondsLeft, currentLocale()) })}
                  shown={specialShown}
                  price={personal.pkg.product.priceString}
                  period={personal.pkg === plans.annual ? t('plus.perYear') : t('plus.perMonth')}
                  badge={null}
                  active={plan === 'special'}
                  onPress={() => {
                    tapLight();
                    setSelected('special');
                  }}
                />
              )}
              {plans.annual && (
                <PlanCard
                  label={t('plus.annual')}
                  shown={annualShown}
                  price={plans.annual.product.priceString}
                  period={t('plus.perYear')}
                  // The saving compares full prices; next to an offer price it would read as a second discount.
                  badge={annualShown?.kind === 'discount' ? null : saving != null ? t('plus.save', { percent: formatCount(saving, currentLocale()) }) : null}
                  active={plan === 'annual'}
                  onPress={() => {
                    tapLight();
                    setSelected('annual');
                  }}
                />
              )}
              {plans.monthly && (
                <PlanCard
                  label={t('plus.monthly')}
                  shown={monthlyShown}
                  price={plans.monthly.product.priceString}
                  period={t('plus.perMonth')}
                  badge={null}
                  active={plan === 'monthly'}
                  onPress={() => {
                    tapLight();
                    setSelected('monthly');
                  }}
                />
              )}
              {code != null ? (
                <Text style={styles.codeApplied}>{t('plus.code.applied', { code })}</Text>
              ) : codeOpen ? (
                <View style={styles.codeRow}>
                  <TextInput
                    value={codeText}
                    onChangeText={setCodeText}
                    placeholder={t('plus.code.placeholder')}
                    accessibilityLabel={t('plus.code.placeholder')}
                    placeholderTextColor={colors.faint}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={applyCode}
                    style={styles.codeInput}
                  />
                  <Pressable accessibilityRole="button" style={styles.codeApply} onPress={applyCode} disabled={!codeText.trim()}>
                    <Text style={styles.codeApplyText}>{t('plus.code.apply')}</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable accessibilityRole="button" onPress={haveCode} hitSlop={8}>
                  <Text style={styles.codeLink}>{t('plus.code.have')}</Text>
                </Pressable>
              )}
            </View>
          ) : (
            /* The GitHub APK has no store to buy from (`sideload.ts`), so the
               same card says where Plus IS — and how to get there without
               losing the library, because the two builds cannot replace each
               other in place. */
            <View style={styles.unavailableBox}>
              <Text style={styles.unavailableTitle}>{t(SIDELOADED ? 'sideload.plusTitle' : 'plus.unavailable')}</Text>
              <Text style={styles.unavailableBody}>{t(SIDELOADED ? 'sideload.plusBody' : 'plus.unavailableBody')}</Text>
            </View>
          )}

          {/* The table, under the plans, so the price is read first and the
              detail second — and so the free tier is stated in full rather
              than implied by what Plus adds. */}
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.cellLabel, styles.headLabel]}>{t('plus.compare.title')}</Text>
              <Text style={styles.headCell}>{t('plus.compare.free')}</Text>
              <Text style={[styles.headCell, styles.headPlus]}>{t('plus.compare.plus')}</Text>
            </View>
            {COMPARE.map((row) => (
              <View key={row.key} style={styles.tableRow}>
                <Text style={styles.cellLabel}>{t(row.key)}</Text>
                <Cell value={row.free} />
                <Cell value={row.plus} plus />
              </View>
            ))}
          </View>

          <Text style={styles.footer}>
            {t('plus.footer')}{' '}
            <Text style={styles.link} onPress={() => void Linking.openURL(appUrl('terms'))}>
              {t('plus.terms')}
            </Text>
            {' · '}
            <Text style={styles.link} onPress={() => void Linking.openURL(appUrl('privacy'))}>
              {t('plus.privacy')}
            </Text>
          </Text>
        </ScrollView>

        {/* No buy and no restore on the GitHub APK: both go to a store that
            did not install this copy, and "Restore purchases" there fails
            exactly like a lost subscription would. */}
        {plus || SIDELOADED ? null : (
          <View style={[styles.actions, { paddingBottom: space.sm + insets.bottom }]}>
            {/* Only where a trial actually applies — promising "no payment
                today" over a product that charges today is the kind of claim
                that gets an app pulled, not just rejected. */}
            {trial && <Text style={styles.noPayment}>{t('plus.noPaymentToday')}</Text>}
            <Pressable accessibilityRole="button"
              style={[styles.cta, (!chosen || busy) && styles.dim]}
              disabled={!chosen || busy}
              onPress={() => void go()}>
              {busy ? (
                <ActivityIndicator color={colors.onYellow} />
              ) : (
                <Text style={styles.ctaText}>{trial ? t('plus.ctaTrial') : t('plus.ctaBuy')}</Text>
              )}
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.restore} hitSlop={12} disabled={busy} onPress={() => void doRestore()}>
              <Text style={styles.restoreText}>{t('plus.restore')}</Text>
            </Pressable>
          </View>
        )}
      </ContentColumn>
    </Screen>
  );
}

function Cell({ value, plus }: { value: string | null | true; plus?: boolean }) {
  if (value === true) {
    return (
      <View style={styles.cellBox}>
        <Ionicons name="checkmark" size={17} color={plus ? colors.yellow : colors.green} />
      </View>
    );
  }
  return <Text style={[styles.cell, value == null && styles.cellDash]}>{value ?? '—'}</Text>;
}

/** "For the first year, then €19.99/year" — one key per unit, plural on the count. */
const FIRST = {
  DAY: 'offers.firstDays',
  WEEK: 'offers.firstWeeks',
  MONTH: 'offers.firstMonths',
  YEAR: 'offers.firstYears',
} as const;

/**
 * One plan. `shown` is what the store will actually charge (offers.ts): an
 * offer price with how long it lasts and the full price after it, the
 * existing trial line, or — null — the plain price.
 */
function PlanCard({
  label,
  price,
  shown,
  period,
  badge,
  countdown,
  active,
  onPress,
}: {
  label: string;
  price: string;
  shown: ShownOffer | null;
  period: string;
  badge: string | null;
  countdown?: string;
  active: boolean;
  onPress: () => void;
}) {
  const discount = shown?.kind === 'discount' ? shown : null;
  const per = discount ? (discount.per === 'YEAR' ? t('plus.perYear') : discount.per === 'MONTH' ? t('plus.perMonth') : '') : period;
  return (
    <Pressable style={[styles.plan, active && styles.planActive]} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: active }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.planLabel}>{label}</Text>
        {countdown != null && <Text style={styles.planCountdown}>{countdown}</Text>}
        {discount ? (
          <Text style={styles.planTrial}>
            {t(FIRST[discount.lasts.unit], { count: discount.lasts.count, full: (discount.full ?? price) + period })}
          </Text>
        ) : (
          shown?.kind === 'trial' && <Text style={styles.planTrial}>{t('plus.trial')}</Text>
        )}
      </View>
      {badge != null && (
        <View style={styles.saveBadge}>
          <Text style={styles.saveText}>{badge}</Text>
        </View>
      )}
      <Text style={styles.planPrice}>
        {discount ? discount.price : price}
        <Text style={styles.planPeriod}>{per}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  renewal: { color: colors.dim, fontSize: 13, textAlign: 'center', paddingTop: 10 },
  manage: { color: colors.blue, fontSize: 14, fontWeight: '700', textAlign: 'center', paddingTop: 12 },
  body: { gap: 14, paddingVertical: space.lg, paddingBottom: space.xxl },
  mark: { width: 64, height: 64, borderRadius: 14, alignSelf: 'center' },
  title: { color: colors.text, fontSize: 27, fontWeight: '800', textAlign: 'center', marginTop: 10 },
  sub: { color: colors.dim, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  thanksTitle: { color: colors.yellow, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  accountCard: { marginTop: space.lg, padding: space.lg, borderRadius: radius.card, backgroundColor: colors.card, gap: space.sm },
  accountTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  accountBody: { color: colors.dim, fontSize: 14, lineHeight: 20 },
  accountCta: { marginTop: space.xs, backgroundColor: colors.yellow, borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  accountCtaText: { color: colors.onYellow, fontSize: 16, fontWeight: '800' },

  benefits: { gap: 12, marginTop: 6 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // width + centring keeps the icons in a column whatever glyph is used, and
  // flips with the row under RTL because `flexDirection: 'row'` is mirrored.
  benefitIcon: { width: 26, textAlign: 'center' },
  benefitText: { color: colors.text, fontSize: 15.5, flex: 1, lineHeight: 21 },
  // Quieter than a benefit and separated from the one above it: a label for the
  // group below, not another thing being sold.
  benefitHeading: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: ls(0.8),
    textTransform: 'uppercase',
    marginTop: 10,
  },

  plans: { gap: 10, marginTop: 8 },
  freeMonth: { marginTop: space.lg },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  planActive: { borderColor: colors.yellow },
  planLabel: { color: colors.text, fontSize: 16, fontWeight: '800' },
  planTrial: { color: colors.green, fontSize: 12.5, marginTop: 2 },
  planCountdown: { color: colors.yellow, fontSize: 12.5, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  planPrice: { color: colors.text, fontSize: 16, fontWeight: '800' },
  planPeriod: { color: colors.dim, fontSize: 13, fontWeight: '600' },
  saveBadge: { backgroundColor: colors.yellow, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  saveText: { color: colors.onYellow, fontSize: 11, fontWeight: '800', letterSpacing: ls(0.3) },

  codeLink: { color: colors.blue, fontSize: 14, fontWeight: '700', textAlign: 'center', paddingTop: 4 },
  codeApplied: { color: colors.green, fontSize: 14, fontWeight: '700', textAlign: 'center', paddingTop: 4 },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeInput: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: ls(1),
  },
  codeApply: { backgroundColor: colors.yellow, borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  codeApplyText: { color: colors.onYellow, fontWeight: '800', fontSize: 15 },

  unavailableBox: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 4, marginTop: 8 },
  unavailableTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  unavailableBody: { color: colors.dim, fontSize: 13.5, lineHeight: 19 },

  table: { marginTop: 18, borderRadius: 14, backgroundColor: colors.card, paddingVertical: 4 },
  tableHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  cellLabel: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 19 },
  headLabel: { color: colors.faint, fontSize: 12.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: ls(0.8) },
  headCell: { width: 56, textAlign: 'center', color: colors.faint, fontSize: 12.5, fontWeight: '800' },
  headPlus: { color: colors.yellow },
  cellBox: { width: 56, alignItems: 'center' },
  cell: { width: 56, textAlign: 'center', color: colors.text, fontSize: 14, fontWeight: '700' },
  cellDash: { color: colors.faint },

  footer: { color: colors.faint, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 16 },
  link: { color: colors.blue, fontWeight: '700' },

  actions: { gap: 8, paddingTop: space.sm },
  noPayment: { color: colors.dim, fontSize: 13, textAlign: 'center' },
  cta: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.yellow,
    borderRadius: radius.pill,
    paddingVertical: 16,
  },
  ctaText: { color: colors.onYellow, fontWeight: '800', fontSize: 15.5, letterSpacing: ls(0.5) },
  dim: { opacity: 0.5 },
  restore: { paddingVertical: 12, alignItems: 'center' },
  restoreText: { color: colors.dim, fontSize: 14.5, fontWeight: '600' },
});
