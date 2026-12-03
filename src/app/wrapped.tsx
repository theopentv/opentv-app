/**
 * WRAPPED — a period of watching, as a tap-through you can share.
 *
 * MONTHLY, NOT JUST YEARLY, and that is the product decision this screen
 * exists to serve. A December-only recap is a subscribe-in-December,
 * cancel-in-January machine; twelve small moments a year is a reason to still
 * be here in March. Any past month and any past year work identically —
 * `?month=2026-07` or `?year=2025`.
 *
 * A QUIET PERIOD IS THE MAIN CASE, not the edge. The owner's own August 2025
 * holds one watch. A recap that answers that with six slides of zeroes, an
 * empty collage and "longest streak: 0 days" is the single most likely way
 * this feature embarrasses somebody — so `wrappedSlides` drops every slide the
 * period cannot honestly fill rather than showing it at zero.
 *
 * That is what makes a THIN month safe to build, and it is why the floor sits
 * at one watch rather than three: with the empty cards gone, a month holding
 * two things still yields a hook, a total, a top show and a hero. Only a month
 * holding NOTHING has no story, and `wrappedTooQuiet` stops that one and
 * offers another period instead.
 *
 * NOTHING LEAVES THE DEVICE. Every number here is computed from the phone's
 * own SQLite and its cached artwork, like the heatmap. The only thing that
 * ever goes anywhere is the closing card, and only when Share is tapped.
 *
 * FREE, DELIBERATELY, and it is the only Plus-era screen that is. Wrapped is
 * the one feature built to LEAVE the app: every card carries the app's name to
 * somebody who does not have it, and most of those people lost TV Time and are
 * still looking. Charging for it would be charging for the app's own
 * advertising. Plus is what you get for yourself; Wrapped is what you show
 * other people.
 */
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ViewInstance, Alert, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { captureRef } from 'react-native-view-shot';
import Animated, {
  FadeInDown,
  runOnJS,
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/** How long a year card plays before the story moves on by itself. */
const YEAR_CARD_MS = 6500;


import { PeriodSheet, periodLabel } from '@/components/period-picker';
import {
  WrappedActivity,
  WrappedBiggestDay,
  WrappedHeroShare,
  WrappedObsession,
  WrappedOpening,
  WrappedPersonality,
  WrappedScale,
  WrappedTaste,
  type CardProps,
} from '@/components/wrapped/cards';
import { MonthBookends, MonthClock, MonthSummary, MonthClosing, MonthContactSheet, MonthGenres, MonthGuide, MonthMarquee, MonthRewatch, MonthTicket, MonthTop, MonthType, MonthVerdict, MonthWeekday } from '@/components/wrapped/month-cards';
import { SoFarTag, SquareCorners } from '@/components/wrapped/primitives';
import { StoryChrome, YearCard, YearDeckContext, yearSlides, type YearDeck, type YearSlideId } from '@/components/wrapped/year-deck';
import { todayISO } from '@/components/heatmap';
import { NavHeader, Screen, useScreenWidth, useTopInset } from '@/components/ui';
import { getHandle } from '@/community-session';
import { getMeta, setMeta } from '@/db';
import { tapLight } from '@/haptics';
import { usePlus } from '@/plus';
import { currentLocale, t } from '@/i18n';

import {
  periodBounds,
  shiftMonth,
  WRAPPED_SEEN_FINAL_KEY,
  WRAPPED_SEEN_YEAR_KEY,
  wrappedOpenedStage,
  wrappedSoFar,
  wrappedMonthSlides,
  wrappedSlides,
  wrappedTooQuiet,
  type WrappedMonthSlideId,
  type WrappedSlideId,
} from '@/pure';
import { computeWrapped, type Wrapped } from '@/stats-calc';
import { ACCENTS, colors, DEFAULT_ACCENT, onAccent, radius, space, ls } from '@/theme';
import { oneAtATime } from '@/one-at-a-time';

/** How far the sheet must be dragged down before it leaves. */
const DISMISS_Y = 130;
/** Long enough for a poster's fade to finish; the retries are what catch the rest. */
const CARD_SETTLE_MS = 500;
const CARD_RETRIES = 4;
const PREFETCH_MS = 8000;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Every picture a period's cards may draw, wherever in the numbers it sits. */
function imageUrlsIn(v: unknown): string[] {
  if (typeof v === 'string') return /^https?:/.test(v) ? [v] : [];
  if (Array.isArray(v)) return v.flatMap(imageUrlsIn);
  return v && typeof v === 'object' ? Object.values(v).flatMap(imageUrlsIn) : [];
}

/** The month that has just finished — what Wrapped means with no parameters. */
function lastCompleteMonth(): string {
  return shiftMonth(new Date().toISOString().slice(0, 7), -1);
}

export default function WrappedScreen() {
  const insets = useSafeAreaInsets();
  /**
   * BRAND YELLOW BY DEFAULT, THE PROFILE'S THEME FOR SUPPORTERS.
   *
   * Wrapped is free, and the cards it makes are the app's advertising — so the
   * default is deliberately OpenTV's own yellow rather than the reader's app
   * accent: a hundred shared cards in one colour is a brand, and the same
   * hundred in a hundred colours is noise.
   *
   * Plus paints them in the profile's theme instead, which is the honest
   * version of a paid cosmetic: the feature is free, making it YOURS is not.
   * `ACCENTS.yellow` and not `colors.yellow` — the latter is whatever accent
   * this phone is painted in, which is exactly what must not leak in here.
   */
  const plus = usePlus();
  const [themeColor] = useState(() => getMeta('profileThemeColor') || null);
  const [handle] = useState(() => getHandle());
  const [displayName] = useState(() => getMeta('profileDisplayName') || null);
  // True for the moment a card is photographed for sharing — see SquareCorners.
  const [capturing, setCapturing] = useState(false);
  // While every card is being saved: which one, of how many.
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const accent = plus && themeColor != null ? themeColor : ACCENTS[DEFAULT_ACCENT];
  /**
   * Sized so the whole 9:16 card fits between the header and the button, on a
   * short phone as well as a tall one — width first, then clamped by height,
   * because a card taller than the screen is worse than a narrower one.
   */
  const params = useLocalSearchParams<{ demo?: string; month?: string; year?: string; slide?: string; saveAll?: string }>();
  const width = useScreenWidth();
  const { height: screenH } = useWindowDimensions();
  /**
   * Sized so the whole 9:16 card fits between the header and the button, on a
   * short phone as well as a tall one — width first, then clamped by height,
   * because a card taller than the screen is worse than a narrower one.
   */
  const cardWidth = Math.min(width - space.lg * 2, (screenH - insets.top - insets.bottom - 210) * (9 / 16));

  // The requested period, or the month that just ended. A bad parameter falls
  // back rather than rendering a range nobody meant — this is user input.
  const [key, setKey] = useState(
    () => periodBounds(params.month ?? params.year ?? '')?.key ?? lastCompleteMonth(),
  );
  const period = periodBounds(key);

  /**
   * READ IN A CALLBACK, NOT IN RENDER. `computeWrapped` walks the watch table;
   * the React Compiler memoises a render-time read of an external store
   * against its arguments and the screen would keep showing the first period
   * it ever opened. State React sets is the invalidation it understands.
   */
  /*
   * LIVE, NEVER A SNAPSHOT (2.0.3). Recomputed on every focus over the whole
   * period, so a year opened on 1 December counts every watch up to 31
   * December as it happens; nothing is frozen on the day it first opened.
   */
  const [data, setData] = useState<Wrapped | null>(null);
  // The local day, in state: "so far" and the seen stage both hang on it.
  const [today, setToday] = useState(todayISO);
  useFocusEffect(
    useCallback(() => {
      const p = periodBounds(key);
      if (!p) {
        setData(null);
        return;
      }
      const now = todayISO();
      setToday(now);
      setData(demoData(computeWrapped(p.start, p.end), __DEV__ ? params.demo : undefined));
      // Opened from ANY door counts as answered, so the Profile card does not
      // go on offering a recap that has been read. December and January are
      // separate stages, so reading "so far" leaves the final one owed.
      const stage = wrappedOpenedStage(p.key, now);
      if (stage != null) setMeta(stage === 'year' ? WRAPPED_SEEN_YEAR_KEY : WRAPPED_SEEN_FINAL_KEY, p.key);
    }, [key, params.demo]),
  );

  // `?slide=n` opens on a given card. Used by the capture rig that screenshots
  // every card from the simulator; harmless from anywhere else.
  const [index, setIndex] = useState(() => Math.max(0, Number(params.slide ?? 0) || 0));
  const [picking, setPicking] = useState(false);
  const cardRef = useRef<ViewInstance>(null);
  const topInset = useTopInset();

  // Swipe down to dismiss. A plain pan, not `useSwipeDown` — that one is
  // driven by a ScrollView's overscroll, and this screen has no scroll for it
  // to read, so there is nothing here for the gesture to be confused with.
  const translateY = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetY(16)
    .failOffsetY(-16)
    .onUpdate((e) => {
      translateY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > DISMISS_Y) runOnJS(router.back)();
      else translateY.value = withSpring(0);
    });
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  // The cards keep the bare year (the hero sets it across the whole width);
  // "so far" reaches them through `SoFarTag`. The header and the quiet state
  // read it in full.
  const label = period ? periodLabel(period.key) : '';
  const soFar = period != null && wrappedSoFar(period.key, today);
  const title = period ? periodLabel(period.key, today) : '';
  const isYear = period?.key.length === 4;
  /*
   * THE NEW YEAR DECK SPEAKS ENGLISH ONLY, so far. Its sentences are set word
   * by word around the numbers ("You watched / 172 / hours of TV."), which is
   * a layout per language, not a string per language. Until that is done the
   * other twenty-nine keep the translated year cards, inside the same story:
   * a recap in the wrong language is worse than an older one in the right one.
   */
  const newDeck = isYear && currentLocale() === 'en';
  const slides: (WrappedSlideId | WrappedMonthSlideId | YearSlideId)[] =
    data && !wrappedTooQuiet(data) ? (newDeck ? yearSlides(data) : isYear ? wrappedSlides(data) : wrappedMonthSlides(data)) : [];
  const shownIndex = index;
  const slide = slides[Math.min(shownIndex, slides.length - 1)];

  /*
   * THE DARKROOM. Save All used to walk the visible deck under a full-screen
   * "saving" sheet, which is fourteen cards of looking at nothing. Now a second
   * card is drawn off the left edge, finished and still, and THAT is what gets
   * photographed, one slide at a time, while the story on screen keeps playing.
   */
  const [bg, setBg] = useState<number | null>(null);
  const bgSlide = bg != null ? slides[bg] : undefined;
  const darkRef = useRef<ViewInstance>(null);
  // After the commit, so `saveAll` photographs the slide it asked for.
  const shownRef = useRef<{ slide: string; resolve: () => void } | null>(null);
  useEffect(() => {
    const pending = shownRef.current;
    if (!pending || pending.slide !== bgSlide) return;
    shownRef.current = null;
    requestAnimationFrame(() => requestAnimationFrame(pending.resolve));
  }, [bgSlide]);

  /*
   * A YEAR CARD MAY HAVE PHASES (guess → reveal, drumroll → film): the
   * right-hand tap, and the clock running out, move the phase first. A new
   * phase restarts the card's clock.
   */
  const stepRef = useRef<(() => boolean) | null>(null);
  const [stepTick, setStepTick] = useState(0);
  const go = (delta: number, auto = false) => {
    if (!auto) tapLight();
    if (delta > 0 && stepRef.current?.()) {
      setStepTick((t) => t + 1);
      return;
    }
    const next = index + delta;
    if (next < 0) return;
    if (next >= slides.length) {
      router.back();
      return;
    }
    setIndex(next);
  };


  /*
   * THE YEAR PLAYS LIKE A STORY: each card fills its segment and moves on by
   * itself, so the deck runs like a video. A tap still steps either way and
   * restarts the clock. The last card waits — it is the one to share.
   */
  const progress = useSharedValue(0);
  const autoPlay = !picking && !capturing;
  const last = index >= slides.length - 1;
  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
    if (!autoPlay || last || slides.length === 0) return;
    progress.value = withTiming(1, { duration: YEAR_CARD_MS, easing: Easing.linear }, (done) => {
      if (done) runOnJS(go)(1, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, autoPlay, last, slides.length, stepTick]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  /*
   * THE YEAR HAS A SOUNDTRACK: Mixkit "Hip Hop 02" (Mixkit Free License, the
   * same terms as the August tracks — see 36d23692). Plays through the silent switch like a video would; the
   * speaker button mutes it. Required lazily: a build without expo-audio
   * simply plays nothing.
   */
  const [muted, setMuted] = useState(false);
  const playerRef = useRef<{ play: () => void; pause: () => void; remove: () => void; seekTo: (s: number) => Promise<void>; muted: boolean } | null>(null);
  const hasYear = isYear && data != null && !wrappedTooQuiet(data);
  useEffect(() => {
    if (!hasYear) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const audio = require('expo-audio') as typeof import('expo-audio');
      void audio.setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const player = audio.createAudioPlayer(require('@/assets/audio/mixkit-hip-hop-02-738.mp3'));
      player.volume = 0.8;
      player.play();
      playerRef.current = player;
      return () => {
        player.pause();
        player.remove();
        playerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, [hasYear]);
  useEffect(() => {
    if (playerRef.current) playerRef.current.muted = muted;
  }, [muted]);

  const pick = (next: string) => {
    setPicking(false);
    setIndex(0);
    setKey(next);
  };


  /**
   * EVERY CARD OF THE PERIOD, TOGETHER (1 Nov). Walks the slides on screen,
   * because a card only exists once it is drawn, then hands them all to the
   * system share sheet: "Save 6 Images" on iOS, and any app that takes several
   * pictures on Android. A ZIP came first and was useless on a phone.
   *
   * NOTHING HERE TRUSTS A CLOCK. A flat wait caught the previous card, or one
   * with its posters missing, on a real phone with a real network. So: every
   * picture is on disk before the walk starts, each step waits for React to
   * have committed that slide, and a photo identical to the last is retaken.
   */
  const saveAll = () =>
    void oneAtATime('share', async () => {
      tapLight();
      const urls: string[] = [];
      setSaving({ done: 0, total: slides.length });
      try {
        // Capped: offline, this would otherwise wait for ever and lock the button.
        await Promise.race([Image.prefetch(imageUrlsIn(data), 'disk'), wait(PREFETCH_MS)]);
        let last = -1;
        for (let i = 0; i < slides.length; i++) {
          setSaving({ done: i + 1, total: slides.length });
          const shown = new Promise<void>((resolve) => {
            shownRef.current = { slide: slides[i]!, resolve };
          });
          setBg(i);
          await Promise.race([shown, wait(PREFETCH_MS)]);
          let uri = '';
          let size = last;
          for (let tries = 0; tries < CARD_RETRIES && size === last; tries++) {
            await wait(CARD_SETTLE_MS);
            uri = await captureRef(darkRef, { format: 'jpg', quality: 0.92 });
            size = new File(uri).size;
          }
          last = size;
          urls.push(uri);
        }
        setSaving(null);
        setBg(null);
        // Required here, not at the top: a dev client built before this module
        // was added has no RNShare, and a top-level import kills the whole screen.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Share = (require('react-native-share') as typeof import('react-native-share')).default;
        await Share.open({ urls, type: 'image/jpeg', failOnCancel: false });
      } catch (err) {
        Alert.alert(t('shareCard.shareFailedTitle'), err instanceof Error ? err.message : String(err));
      }
      setSaving(null);
      setBg(null);
    });

  // DEV ONLY: `&saveAll=1` presses Save All, so a simulator can check the
  // darkroom's pictures without a finger.
  const autoSave = __DEV__ && params.saveAll === '1' && slides.length > 0;
  useEffect(() => {
    if (!autoSave) return;
    const id = setTimeout(saveAll, 3000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave]);

  // the beat before the focus effect has read the database — blank, never the
  // quiet state, which would flash "this month was quiet" at somebody whose
  // month was not (`data` is null here, so every count reads as zero)
  if (!data || !period) return <Screen><View style={{ flex: 1 }} /></Screen>;

  if (wrappedTooQuiet(data)) {
    const seen = data.episodes + data.films;
    return (
      <Screen>
        <NavHeader title={t('plus.wrapped.title')} close />
        <View style={s.quiet}>
          <Text style={s.quietTitle}>{t('plus.wrapped.quietTitle', { period: title })}</Text>
          <Text style={s.quietBody}>
            {seen === 0 ? t('plus.wrapped.quietEmpty') : t('plus.wrapped.quietBody', { count: seen })}
          </Text>
          <Pressable accessibilityRole="button"
            style={s.cta}
            onPress={() => {
              tapLight();
              setPicking(true);
            }}>
            <Text style={s.ctaText}>{t('plus.wrapped.quietPick')}</Text>
          </Pressable>
        </View>
        <PeriodSheet visible={picking} onClose={() => setPicking(false)} onPick={pick} />
      </Screen>
    );
  }

  /*
   * THE YEAR IS FULL SCREEN, like a story: no header, no page around the card.
   * The card takes the whole width; its segment bar sits on the card itself;
   * the few controls live in a slim row under it.
   */
  // the card takes everything between the status bar and the control row;
    // the design's 430×932 frame is scaled into it (see YearCard)
    const fullW = width;
    const fullH = screenH - insets.top - Math.max(insets.bottom, 8) - 44;
    const shareOne = () =>
      void oneAtATime('share', async () => {
        setCapturing(true);
        // long enough for a card caught mid-flight to land: the photograph is
        // the finished card, in its last phase, never the moment of the tap
        await wait(CARD_SETTLE_MS);
        await shareCard(cardRef);
        setCapturing(false);
      });
    // a month's 9:16 card, under the same story bar
    const monthW = Math.min(width - 24, (fullH - 72) * (9 / 16));
    const deck: YearDeck = {
      count: slides.length,
      index: shownIndex,
      progress,
      step: stepRef,
      restart: () => setStepTick((t) => t + 1),
      share: shareOne,
      again: () => setIndex(0),
    };
    const control = (label: string, onPress: () => void, a11y: string) => (
      <Pressable accessibilityRole="button" accessibilityLabel={a11y} hitSlop={10} onPress={onPress} style={s.fsBtn}>
        <Text style={s.fsBtnText}>{label}</Text>
      </Pressable>
    );
    return (
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ flex: 1, backgroundColor: '#000', paddingTop: insets.top }, sheetStyle]}>
          {/* a month opened first leaves NavHeader's native header behind */}
          <Stack.Screen options={{ headerShown: false }} />
          <View style={{ width: fullW, height: fullH }}>
            {/* the taps lie UNDER the card, so its own chips and posters take theirs */}
            <View style={[s.fsTaps, { width: fullW, height: fullH }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.previousSlide')} style={{ width: '34%' }} onPress={() => go(-1)} />
              <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.nextSlide')} style={{ flex: 1 }} onPress={() => go(1)} />
            </View>
            {newDeck ? (
              <View ref={cardRef} collapsable={false} pointerEvents="box-none">
                <SquareCorners.Provider value={capturing}>
                  <YearDeckContext.Provider value={deck}>
                    <YearCard key={slide} slide={slide as YearSlideId} d={data} label={label} unit="year" width={fullW} height={fullH} handle={handle} name={displayName} />
                  </YearDeckContext.Provider>
                </SquareCorners.Provider>
              </View>
            ) : (
              <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 }}>
                <Animated.View key={slide} entering={FadeInDown.duration(420)}>
                  <View ref={cardRef} collapsable={false}>
                    <SquareCorners.Provider value={capturing}>
                      <SoFarTag.Provider value={soFar ? t('wrappedFinal.soFarTag') : null}>
                        <WrappedCard slide={slide as WrappedSlideId | WrappedMonthSlideId} d={data} label={label} unit={isYear ? 'year' : 'month'} width={monthW} handle={handle} name={displayName} />
                      </SoFarTag.Provider>
                    </SquareCorners.Provider>
                  </View>
                </Animated.View>
                <YearDeckContext.Provider value={deck}>
                  <StoryChrome handle={handle} />
                </YearDeckContext.Provider>
              </View>
            )}
          </View>
          <View style={[s.fsRow, { width: fullW }]}>
            {control('✕', () => router.back(), t('a11y.close'))}
            {isYear ? control(muted ? '🔇' : '🔊', () => setMuted((m) => !m), 'Sound') : null}
            <View style={{ flex: 1 }} />
            {control('📅', () => setPicking(true), t('plus.wrapped.pickTitle'))}
            {slides.length > 1 && (
              <Pressable accessibilityRole="button" accessibilityLabel={saving ? t('plus.wrapped.saving', saving) : undefined} disabled={saving != null} onPress={saveAll} style={s.fsPill}>
                <Text style={[s.fsPillText, { color: '#FFFFFF' }]}>{saving ? `${saving.done} / ${saving.total}` : t('plus.wrapped.saveAll')}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" style={[s.fsPill, { backgroundColor: '#FFD400' }]} onPress={shareOne}>
              <Text style={[s.fsPillText, { color: '#000' }]}>{t('plus.wrapped.share')}</Text>
            </Pressable>
          </View>
          {bgSlide != null && (
            // off the edge, not transparent: an invisible view photographs as nothing
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: -(fullW + 40) }}>
              <View ref={darkRef} collapsable={false}>
                <SquareCorners.Provider value>
                  {newDeck ? (
                    <YearCard key={bgSlide} slide={bgSlide as YearSlideId} d={data} label={label} unit="year" width={fullW} height={fullH} handle={handle} name={displayName} />
                  ) : (
                    <SoFarTag.Provider value={soFar ? t('wrappedFinal.soFarTag') : null}>
                      <WrappedCard key={bgSlide} slide={bgSlide as WrappedSlideId | WrappedMonthSlideId} d={data} label={label} unit={isYear ? 'year' : 'month'} width={monthW} handle={handle} name={displayName} />
                    </SoFarTag.Provider>
                  )}
                </SquareCorners.Provider>
              </View>
            </View>
          )}
          <PeriodSheet visible={picking} onClose={() => setPicking(false)} onPick={pick} />
        </Animated.View>
      </GestureDetector>
    );
}

/** The eight cards, one per slide id. Each owns its composition — see cards.tsx. */
function WrappedCard({ slide, ...p }: CardProps & { slide: WrappedSlideId | WrappedMonthSlideId | undefined }) {
  if (p.unit === 'month') {
    switch (slide) {
      case 'summary':
        return <MonthSummary {...p} />;
      case 'marquee':
        return <MonthMarquee {...p} />;
      case 'sheet':
        return <MonthContactSheet {...p} />;
      case 'top':
        return <MonthTop {...p} />;
      case 'ticket':
        return <MonthTicket {...p} />;
      case 'obsession':
        return <WrappedObsession {...p} />;
      case 'genres':
        return <MonthGenres {...p} />;
      case 'guide':
        return <MonthGuide {...p} />;
      case 'clock':
        return <MonthClock {...p} />;
      case 'weekday':
        return <MonthWeekday {...p} />;
      case 'verdict':
        return <MonthVerdict {...p} />;
      case 'bookends':
        return <MonthBookends {...p} />;
      case 'rewatch':
        return <MonthRewatch {...p} />;
      case 'type':
        return <MonthType {...p} />;
      case 'closing':
        return <MonthClosing {...p} />;
    }
  }
  switch (slide) {
    case 'hook':
      return <WrappedOpening {...p} />;
    case 'scale':
      return <WrappedScale {...p} />;
    case 'obsession':
      return <WrappedObsession {...p} />;
    case 'taste':
      return <WrappedTaste {...p} />;
    case 'personality':
      return <WrappedPersonality {...p} />;
    case 'biggestDay':
      return <WrappedBiggestDay {...p} />;
    case 'activity':
      return <WrappedActivity {...p} />;
    case 'hero':
      return <WrappedHeroShare {...p} />;
    default:
      return null;
  }
}

/**
 * DEV ONLY: `wrapped?month=…&demo=<mode>` bends real data into the shapes
 * the cards must survive — one title, two titles, a long name, no artwork,
 * a huge year, a thin month, February. Compiled out of release builds.
 */
function demoData(d: Wrapped, mode: string | undefined): Wrapped {
  if (!__DEV__ || !mode) return d;
  const first = d.topShows[0];
  switch (mode) {
    case 'one':
      return { ...d, topShows: d.topShows.slice(0, 1) };
    case 'two':
      return { ...d, topShows: d.topShows.slice(0, 2) };
    case 'long':
      return first
        ? { ...d, topShows: [{ ...first, name: 'The Haunting of Hill House' }, ...d.topShows.slice(1)], topGenres: [{ name: 'Science Fiction', minutes: 1 }, ...d.topGenres.slice(1)] }
        : d;
    case 'noart':
      return { ...d, topShows: d.topShows.map((s) => ({ ...s, backdrop: null })) };
    case 'noposter':
      return { ...d, topShows: d.topShows.map((s) => ({ ...s, poster: null })) };
    case 'huge':
      return { ...d, minutes: 1234 * 60, episodes: 1480, films: 112, biggestDay: { ...d.biggestDay, count: 124 } };
    case 'low':
      return { ...d, topShows: d.topShows.slice(0, 1), minutes: 95, episodes: 4, films: 1, activeDays: 2, longestStreak: 1, biggestDay: { ...d.biggestDay, count: 1 }, days: d.days.map((x, i) => ({ ...x, count: i === 3 || i === 17 ? 1 : 0 })) };
    case 'feb':
      return { ...d, days: Array.from({ length: 28 }, (_, i) => ({ date: `2026-02-${String(i + 1).padStart(2, '0')}`, count: i % 3 === 0 ? 2 : 0 })), totalDays: 28, activeDays: 10 };
    default:
      return d;
  }
}

/** The closing card, as a PNG, through the same view-shot + Share path the
 *  Deep Stats card already uses. No new dependency, and both cards fail the
 *  same way on a build whose native module predates them. */
async function shareCard(cardRef: RefObject<ViewInstance | null>): Promise<void> {
  tapLight();
  try {
    // lazy-load: both need the native module from the latest build
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
    const uri = await captureRef(cardRef, { format: 'jpg', quality: 0.92 });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sharing = require('expo-sharing') as typeof import('expo-sharing');
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'image/jpeg',
        UTI: 'public.jpeg',
        dialogTitle: t('plus.wrapped.shareTitle'),
      });
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/rate-us') as typeof import('@/rate-us')).maybeAskForRatingAfterShare();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('native module') || msg.includes('RNViewShot')) {
      Alert.alert(t('shareCard.buildNeededTitle'), t('shareCard.buildNeededBody'));
    } else {
      Alert.alert(t('shareCard.shareFailedTitle'), msg);
    }
  }
}

const s = StyleSheet.create({
  segments: { flexDirection: 'row', gap: 4, paddingHorizontal: space.lg, paddingTop: 6 },
  fsSegments: { position: 'absolute', top: 8, flexDirection: 'row', gap: 3, paddingHorizontal: 10, zIndex: 2 },
  fsSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  fsTaps: { position: 'absolute', top: 0, left: 0, flexDirection: 'row' },
  fsRow: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  fsBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#1C1C1E', alignItems: 'center', justifyContent: 'center' },
  fsBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  fsPill: { height: 38, borderRadius: 19, paddingHorizontal: 16, backgroundColor: '#1C1C1E', alignItems: 'center', justifyContent: 'center' },
  fsPillText: { fontSize: 13, fontWeight: '900', letterSpacing: ls(0.6) },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.line },
  /**
   * TOP-ALIGNED, NOT CENTRED. Centring in the space under the header looks
   * right in a mockup and sits too low on a real phone: the share row eats the
   * bottom, so the free space is not symmetrical and the card drifts down into
   * it. Pinned near the header instead, with the slack left underneath where
   * the controls already are.
   */
  stage: { flex: 1, justifyContent: 'flex-start', paddingTop: 4, paddingHorizontal: space.lg },
  stageInner: { alignItems: 'center', gap: 10 },
  // BELOW THE HEADER (status inset + segment bar 9pt + NavHeader 54pt; the
  // inset is added inline). `Screen` pads for the status bar, but absolute
  // children ignore padding, so a plain 66 started ABOVE the header on a real
  // phone and "next slide" sat on top of the close chevron.
  taps: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', zIndex: 1 },
  tapHalf: { flex: 1 },
  // BIG, because the number IS the slide. Wrapped's whole trick is that a
  // statistic set at headline size stops reading as a statistic.
  kicker: { color: colors.yellow, fontSize: 13, fontWeight: '900', letterSpacing: ls(1.6), textTransform: 'uppercase' },
  huge: { color: colors.text, fontSize: 54, fontWeight: '900', textAlign: 'center', lineHeight: 58, letterSpacing: ls(-1.5) },
  big: { color: colors.text, fontSize: 42, fontWeight: '900', textAlign: 'center', lineHeight: 46, letterSpacing: ls(-1) },
  sub: { color: colors.dim, fontSize: 16.5, textAlign: 'center', lineHeight: 23 },
  hero: { width: 150, height: 225, borderRadius: 10, backgroundColor: colors.raise, marginVertical: 8 },
  card: {
    borderRadius: 24,
    paddingVertical: 26,
    paddingHorizontal: 20,
    overflow: 'hidden',
    justifyContent: 'space-between',
    // A hairline of the card's own light, so the edge reads against a black
    // screen instead of dissolving into it. Shared cards land on other
    // people's feeds, where that edge is the whole silhouette.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  cardHead: {
    alignItems: 'center',
    gap: 5,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.09)',
  },
  cardBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  cardKicker: { color: colors.yellow, fontSize: 10, fontWeight: '900', letterSpacing: ls(2.4) },
  // TIGHTER AND LARGER. The period is the card's title and was competing with
  // the figure below it at the same weight and nearly the same size; pulling
  // the tracking in and the size up makes it read as a masthead instead.
  cardPeriod: { color: colors.text, fontSize: 27, fontWeight: '900', letterSpacing: ls(-0.6) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  // Room above it: the summary sat against the poster wall with nothing
  // between them, so the collage and its caption read as one crowded block.
  cardLine: { color: colors.dim, fontSize: 13.5, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  /**
   * BLED TO THE CARD'S EDGES, and the numbers must match the card's padding
   * exactly — they were -18 against a padding that became 26/20 when the card
   * went story-shaped, so a strip of card showed underneath with square
   * corners against the rounded ones. The bottom radius matches the card's, or
   * the bar cuts the corners off from the inside.
   */
  cardBrand: {
    alignSelf: 'stretch',
    marginHorizontal: -20,
    marginBottom: -26,
    marginTop: 14,
    backgroundColor: '#0D0D0F',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardBrandLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardBrandDot: { width: 7, height: 7, borderRadius: 2 },
  cardBrandText: { color: colors.text, fontSize: 11.5, fontWeight: '800', letterSpacing: ls(1.2) },
  cardBrandSub: { color: '#C9C9CF', fontSize: 10 },
  /*
   * CENTRED IN WHAT IS LEFT, not pinned 40px under the header. Three short
   * lines sitting at the top of a 6.7" phone left most of the screen as a
   * black void, which reads as a screen that failed to load rather than one
   * that has said its piece. `paddingBottom` lifts it a little above true
   * centre, where the eye expects it.
   *
   * (Named `quiet`, not `locked`: Wrapped is free. The old name was left over
   * from when this screen was behind Plus.)
   */
  quiet: { flex: 1, justifyContent: 'center', paddingBottom: 60, padding: space.lg, gap: 10, alignItems: 'center' },
  quietTitle: { color: colors.text, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  quietBody: { color: colors.dim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  /**
   * ABSOLUTE AND ABOVE THE TAP ZONES, both of which it needs.
   *
   * `taps` is an absolute overlay reaching `bottom: 0` at zIndex 1, so a share
   * row left in normal flow sits UNDER it and every press becomes "next
   * slide". It also has to clear the home indicator, or the button is half
   * off the bottom of the screen and cannot be hit at all.
   */
  trackRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    zIndex: 2,
  },
  trackChip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  trackText: { color: colors.dim, fontSize: 12, fontWeight: '700' },
  shareRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  videoBtn: { backgroundColor: colors.raise },
  rendering: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    zIndex: 3,
  },
  renderingTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  renderBarTrack: { width: 200, height: 4, borderRadius: 2, backgroundColor: colors.raise, overflow: 'hidden' },
  renderBarFill: { height: 4, borderRadius: 2 },
  shareBtn: { position: 'absolute', bottom: 34, alignSelf: 'center', zIndex: 2 },
  cta: { marginTop: 8, backgroundColor: colors.yellow, borderRadius: radius.pill, paddingHorizontal: 26, paddingVertical: 12 },
  ctaText: { color: colors.onYellow, fontWeight: '800', fontSize: 14, letterSpacing: ls(0.8) },
});
