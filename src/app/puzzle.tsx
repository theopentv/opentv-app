/**
 * 🎬 Guess the title — the daily puzzle, a show or (14 Oct) a film.
 *
 * WHAT IS ON THE SCREEN, top to bottom: the still, blurred; six squares; the
 * clues, one row per miss; the answer box, which suggests titles from the
 * library — shows and films alike — and the classics as you type. The rules
 * are in `puzzle.ts`, the reads in `puzzle-data.ts`; this file draws and saves.
 *
 * IT LEADS INTO THE LIBRARY, NOT AWAY FROM IT. Solved, and the title is
 * yours, the reward is the memory — "you watched it in 2019, 62 episodes" —
 * and a door to its page. Not yours, it goes on the watchlist in one tap.
 * Memories become the game's reward, which is the thing no catalogue game
 * can offer.
 *
 * SAVED AFTER EVERY GUESS, so an app killed mid-game comes back on the same
 * try with the same clues. A finished game is written to the history, which
 * is what the stats are counted from, and re-plans today's reminder, which is
 * now moot.
 *
 * THE ARCHIVE (14 Oct), like the New York Times': `?day=` opens a past day's
 * puzzle. Today's is free; a past day is Plus, checked where the archive list
 * is tapped AND here, so a stale link from a lapsed subscriber opens today's
 * instead. An archive game is kept apart and never counts for the stats.
 *
 * `?view=` (22 Oct) is a PLAYED day's result, read-only — what a tap on a
 * played row of Your history opens. The player's own finished game, so it is
 * free, and shareable like today's; the grid comes from the history row
 * (`pastGame`), the still only if one was pinned that day, and like an
 * archive game it shows no stats.
 *
 * ANALYTICS: "played" on the first guess and "finished" with the try count —
 * shape, never the title, as `analytics.ts` requires.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type ScrollViewInstance, type ViewInstance, ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';

import { track } from '@/analytics';
import { ActionSheet } from '@/components/action-sheet';
import { FROZEN_BLUE, StatsRow, puzzleDay } from '@/components/puzzle-block';
import { CLOSE_SQUARE, PuzzleShareCard, Squares } from '@/components/puzzle-share-card';
import { ContentColumn, NavHeader, Screen, useDetailRouter, useScreenParams } from '@/components/ui';
import { addShow, puzzleMemory } from '@/db';
import { tapLight } from '@/haptics';
import { t } from '@/i18n';
import { syncEpisodeNotifications } from '@/notifications';
import { isPlus, requirePlus } from '@/plus';
import { movieRoute } from '@/pure';
import {
  CLUES,
  SKIP,
  blurFor,
  clueParts,
  cluesShown,
  guess as applyGuess,
  guessedId,
  historyUnlocked,
  isClose,
  isOver,
  markClose,
  puzzleNumber,
  shareText,
  titleMatches,
  type Clue,
  type Clues,
  type Game,
  type PuzzleId,
  MAX_TRIES,
} from '@/puzzle';
import {
  isMakeupDay,
  repairableDays,
  repairStreak,
  freezesLeft,
  answerPool,
  cluesFor,
  currentStats,
  devFreshGame,
  finishGame,
  gameFor,
  loadGame,
  pastGame,
  pictureFor,
  pinnedPicture,
  saveGame,
  sameSeries,
  sameSeriesNow,
  streakInfo,
  today,
  type Answer,
  firstPlayedDay,
} from '@/puzzle-data';
import { withLink } from '@/share-link';
import { colors, radius, space, ls } from '@/theme';
import { oneAtATime } from '@/one-at-a-time';

/** More than this and the list is a wall; fewer and a common word hides the show. */
const SUGGESTIONS = 8;

export default function PuzzleScreen() {
  /* The day is fixed when the screen opens: a game that straddles midnight
     finishes as the day it started, which is the day its answer belongs to. */
  const params = useScreenParams<{ day?: string; view?: string }>();
  const detail = useDetailRouter();
  const insets = useSafeAreaInsets();
  const [{ day, archive, past }] = useState(() => {
    const now = today();
    const stamp = (v?: string) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    // Past results are free, but a title the history keeps behind Plus stays there.
    const seen = stamp(params.view);
    const done = seen && seen <= now && historyUnlocked(seen, now, isPlus()) ? pastGame(seen) : null;
    if (seen && done) return { day: seen, archive: false, past: done };
    const asked = stamp(params.day);
    // A make-up day (ours to give back) opens for everybody, not only Plus.
    return asked && asked < now && (isPlus() || isMakeupDay(asked)) ? { day: asked, archive: true, past: null } : { day: now, archive: false, past: null };
  });
  /** Read-only: a played day's result, nothing saved, no stats. */
  const view = past != null;
  const number = puzzleNumber(day, firstPlayedDay());
  /*
   * LAZY INITIALISERS, NOT AN EFFECT, for the synchronous reads: the screen is
   * pushed fresh every time, `useState(fn)` runs once, and the React Compiler
   * leaves it alone — the same shape `FeedCard` on Explore uses. Only the
   * picture, which may need the network, is resolved in an effect.
   */
  const [pool] = useState<Answer[]>(answerPool);
  const [game, setGame] = useState<Game | null>(() => past ?? gameFor(day, pool, archive));
  const answer = useMemo(() => (game ? (pool.find((a) => a.id === game.id) ?? null) : null), [pool, game]);
  /* Set again once the picture has resolved: for a film that is also when its
     details arrive (`pictureFor` → `fetchFilmDetail`), and the director and
     the cast come with them. */
  const [clues, setClues] = useState<Clues | null>(() => (answer ? cluesFor(answer) : null));
  /** undefined while it is being resolved; null when the phone has nothing. */
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [stats, setStats] = useState(currentStats);
  const [info, setInfo] = useState(() => streakInfo(day));
  /* A BROKEN STREAK SAYS SO WHERE THE PLAYER IS (2.2.2): somebody who missed
     a day opens the puzzle, not the archive, so the repair is offered here. */
  const [repair, setRepair] = useState<number | null>(() => (archive || view ? null : repairableDays(day)));
  const doRepair = () => {
    if (!requirePlus('puzzle.repair')) return;
    if (repairStreak(day)) {
      setRepair(null);
      setInfo(streakInfo(day));
    }
  };
  const [sharing, setSharing] = useState(false);
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState(false);
  const cardRef = useRef<ViewInstance>(null);
  /*
   * THE ANSWER BAR IS DOCKED (2 Nov). It sat under the clues, so typing
   * scrolled the still and the clues away to show the suggestions — the two
   * things a guess is made from (developer, 2 Nov). Now the box and Skip are a
   * bar at the bottom that the keyboard carries up, the suggestions are one
   * row of posters above it, and nothing on the page moves or changes size.
   */
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // The first-open reminder offer moved to its own screen (22 Oct): see
  // `puzzle-intro.tsx`, which every entry point routes through once.

  useEffect(() => {
    let cancelled = false;
    const settle = (uri: string | null) => {
      if (cancelled) return;
      setPicture(uri);
      if (answer) setClues(cluesFor(answer));
    };
    if (!answer || view) {
      Promise.resolve().then(() => settle(answer ? pinnedPicture(day, answer.id) : null));
    } else {
      pictureFor(answer, day).then(settle, () => settle(null));
    }
    return () => {
      cancelled = true;
    };
  }, [answer, day, view]);

  const guessed = useMemo(() => new Set<PuzzleId>((game?.guesses ?? []).map(guessedId)), [game]);
  const suggestions = useMemo(
    () =>
      query.trim()
        ? pool.filter((a) => !guessed.has(a.id) && a.names.some((n) => titleMatches(n, query)))
        : [],
    [pool, query, guessed],
  );

  const play = (id: PuzzleId) => {
    if (!game || isOver(game)) return;
    tapLight();
    Keyboard.dismiss();
    setQuery('');
    if (game.guesses.length === 0) track('puzzle_played');
    /*
     * THE RIGHT SERIES, THE WRONG PART (14 Oct). Known now when both films'
     * details are cached; otherwise the try counts at once as a plain miss —
     * nobody waits on TMDB to see their square — and turns yellow when the
     * guessed film's details arrive and say it is the same collection. The
     * saved game is read back first: it is what every guess writes, so a
     * later guess, or "play another", is never overwritten by a stale copy.
     */
    const picked = pool.find((a) => a.id === id);
    const close = answer ? sameSeriesNow(answer, picked) : false;
    const next = applyGuess(game, id, close === true);
    if (close === null && answer) {
      const at = next.guesses.length - 1;
      void sameSeries(answer, picked)
        .then((yes) => {
          const saved = yes ? loadGame(day, archive) : null;
          if (!saved || saved.id !== next.id || saved.guesses[at] !== id) return;
          const up = markClose(saved, at);
          if (isOver(up)) finishGame(up, archive);
          else saveGame(up, archive);
          setGame(up);
          if (isOver(up) && !archive) setStats(currentStats());
        })
        .catch(() => {});
    }
    setGame(next);
    if (!isOver(next)) {
      saveGame(next, archive);
      return;
    }
    finishGame(next, archive);
    track('puzzle_finished', { won: next.won ? 1 : 0, tries: next.guesses.length, archive: archive ? 1 : 0 });
    if (archive) return;
    setStats(currentStats());
    const done = streakInfo(day);
    setInfo(done);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/rate-us') as typeof import('@/rate-us')).maybeAskForRatingAfterStreak(done.streak, next.won);
    // Today's "you haven't played" is now moot: re-plan so it is dropped.
    void syncEpisodeNotifications(true);
  };

  /**
   * TWO SHARES, ONE SHEET (14 Oct): the image, or Wordle's text. The text is
   * the format people recognise and paste into a group chat; the image is for
   * a feed. They used to ride together, the picture attached to the text on
   * iOS only — RN's `url` is iOS-only — so Android never sent the picture.
   * The image now goes through `expo-sharing` as every other share card's
   * does, which carries a file on both platforms.
   */
  const shareTextNow = () => {
    if (!game) return;
    Share.share({ message: withLink(shareText(number, game)) }).catch(() => {});
  };

  const shareImageNow = async () => {
    try {
      // Lazy, as the other share cards do it: both native modules exist only
      // in a real build, and a top-level import would break the screen in a
      // JS-only environment.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      const uri = await captureRef(cardRef, { format: 'jpg', quality: 0.92 });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Sharing = require('expo-sharing') as typeof import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: t('puzzlePolish.shareTitle') });
        return;
      }
      await Share.share({ url: uri });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('native module') || msg.includes('RNViewShot')) {
        Alert.alert(t('shareCard.buildNeededTitle'), t('shareCard.buildNeededBody'));
      } else {
        Alert.alert(t('shareCard.shareFailedTitle'), msg);
      }
    }
  };

  const addToWatchlist = () => {
    // Only a classic can be missing from the library, and every classic is a show.
    if (!answer || answer.kind !== 'show') return;
    tapLight();
    addShow(answer.id as number, answer.name, answer.poster);
    setAdded(true);
  };

  if (!game || !answer) {
    return (
      <Screen>
        <NavHeader title={t('puzzle.title')} />
        <Text style={s.empty}>{t('puzzle.noPuzzle')}</Text>
      </Screen>
    );
  }

  const over = isOver(game);
  const shown = cluesShown(game);
  /* The reward line: a show's first watch and its episodes; a film's year. */
  const showMemory = over && answer.mine && answer.kind === 'show' ? puzzleMemory(answer.id as number) : null;
  const filmYear = over && answer.film?.watchedAt ? Number(answer.film.watchedAt.slice(0, 4)) : 0;
  const memory = showMemory
    ? t('puzzle.memory', { year: showMemory.year, count: showMemory.episodes })
    : filmYear > 0
      ? t('puzzleTitles.memoryFilm', { year: filmYear })
      : null;
  const openAnswer = () =>
    answer.film
      ? router.push(movieRoute(answer.film.name, { tmdbId: answer.tmdbId, poster: answer.poster, year: answer.film.year }) as never)
      : router.push(`/show/${answer.id}`);

  /** One clue row's text in the reader's language, or null when the phone
   *  knows nothing for it and the row says so. */
  const clueText = (c: Clue): string | null => {
    if (!clues) return null;
    const parts = clueParts(c, clues).map(([key, params]) => t(key, params));
    return parts.length ? parts.join(' · ') : null;
  };

  return (
    <Screen>
      <NavHeader
        title={t('puzzle.title')}
        // Native items so iOS can move the archive button into the iPhone
        // Duo's strip. The puzzle number is text, not a button, so it rides
        // along as a custom item (a custom `right` is dropped once there are items).
        items={[
          { type: 'custom', hidesSharedBackground: true, element: <Text style={s.number}>#{number}</Text> },
          // The archive's door, on every visit to today's puzzle: before
          // playing, a way to warm up; after, somewhere to go next.
          ...(!archive && !view
            ? [{ type: 'button' as const, label: t('puzzlePolish.archive'), icon: { type: 'sfSymbol' as const, name: 'calendar' as const }, onPress: () => detail.push('/puzzle-archive') }]
            : []),
        ]}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        // Clear of the system navigation bar: edge-to-edge Android draws under it.
        contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <ContentColumn>
          {/* DEV ONLY: start today over — the first-day offer, the Profile
              banner and the streak line can be seen again. Absent from release. */}
          {__DEV__ && !view && (
            <Pressable
              accessibilityRole="button"
              style={{ alignSelf: 'center', backgroundColor: colors.yellow, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 10 }}
              onPress={() => {
                const g = devFreshGame(day, pool, game?.id ?? null);
                if (!g) return;
                setPicture(undefined);
                setQuery('');
                setStats(currentStats());
                setInfo(streakInfo(day));
                setGame(g);
              }}>
              <Text style={{ color: '#000', fontWeight: '800', fontSize: 13 }}>DEV: reset today's puzzle</Text>
            </Pressable>
          )}
          {/* THE STILL. Blur is `expo-image`'s own, lowered per miss — on the
              phone, free, and nothing is uploaded anywhere. */}
          <View style={s.frame} accessible accessibilityLabel={t('puzzle.title')}>
            {picture ? (
              <Image
                source={{ uri: picture }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy="disk"
                blurRadius={blurFor(game)}
                transition={300}
              />
            ) : picture === undefined ? (
              <ActivityIndicator color={colors.yellow} />
            ) : (
              <Text style={s.noPicture}>{t('puzzle.pictureOffline')}</Text>
            )}
            {!over && (
              <View style={s.pill}>
                <Text style={s.pillText}>{answer.mine ? t('puzzle.fromLibrary') : t('puzzle.classic')}</Text>
              </View>
            )}
          </View>

          {archive && <Text style={s.archiveNote}>{t('puzzlePolish.archiveNote')}</Text>}
          {repair != null && (
            <Pressable style={s.repair} onPress={doRepair} accessibilityRole="button">
              <Text style={s.repairTitle}>❄️ {t('puzzleStreak.broken')}</Text>
              <Text style={s.repairSub}>{t('puzzleStreak.repairSub')}</Text>
              <Text style={s.repairCta}>{t('puzzleStreak.repair')}</Text>
            </Pressable>
          )}
          {!over ? (
            <>
              <View style={s.squares}>
                <Squares game={game} size={28} gap={6} />
                {/* SAYS WHAT THE SQUARES ARE. Six empty boxes under a picture
                    read as the letters of the answer, Wordle-style, to the
                    developer the first time he played (14 Oct). They are tries. */}
                <Text style={s.tryLine}>{t('puzzle.tryOf', { n: Math.min(game.guesses.length + 1, MAX_TRIES), total: MAX_TRIES })}</Text>
                {/* The last try was another film of the answer's series. Live,
                    so it is spoken when the square turns yellow late. */}
                {isClose(game.guesses[game.guesses.length - 1] ?? SKIP) && (
                  <View style={s.closeRow}>
                    <View style={s.closeSquare} />
                    <Text style={s.closeLine} accessibilityLiveRegion="polite">
                      {t('puzzleFair.close')}
                    </Text>
                  </View>
                )}
              </View>

              {/* The text clues: one row per miss, the kind first. A locked
                  row stays visible so the player knows what a miss buys,
                  which is what makes skipping a choice. */}
              <View style={s.clues}>
                {CLUES.slice(1).map((c, i) => {
                  const unlocked = i + 1 < shown;
                  const text = unlocked ? clueText(c) : null;
                  return (
                    <View key={c} style={s.clueRow} accessible accessibilityState={{ disabled: !unlocked }}>
                      <Ionicons
                        name={unlocked ? 'bulb' : 'lock-closed-outline'}
                        size={16}
                        color={unlocked ? colors.yellow : colors.faint}
                      />
                      <Text style={[s.clueText, !unlocked && { color: colors.faint }]} numberOfLines={2}>
                        {unlocked ? (text ?? t('puzzle.clueUnknown')) : t('puzzle.clueLocked')}
                      </Text>
                    </View>
                  );
                })}
              </View>


            </>
          ) : (
            <>
              <Text style={s.resultTitle}>
                {game.won ? t('puzzle.wonTitle', { count: game.guesses.length }) : t('puzzle.lostTitle')}
              </Text>

              {/* THE REVEAL. On a win it is confirmation; on a loss it is the
                  answer, and the only place it is ever written down. */}
              <View style={s.reveal} accessible accessibilityLabel={t('puzzle.itWas', { show: answer.name })}>
                {answer.poster ? (
                  <Image source={{ uri: answer.poster }} style={s.poster} contentFit="cover" cachePolicy="disk" />
                ) : (
                  <View style={[s.poster, { backgroundColor: colors.raise }]} />
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.revealName} numberOfLines={2}>
                    {answer.name}
                  </Text>
                  {memory && <Text style={s.memory}>{memory}</Text>}
                </View>
              </View>

              <View style={s.actions}>
                {answer.mine || added ? (
                  <Pressable style={s.primary} onPress={openAnswer} accessibilityRole="button">
                    <Text style={s.primaryText}>{t(answer.kind === 'film' ? 'puzzleTitles.openFilm' : 'puzzle.openShow')}</Text>
                  </Pressable>
                ) : (
                  <Pressable style={s.primary} onPress={addToWatchlist} accessibilityRole="button">
                    <Ionicons name="add" size={18} color={colors.onYellow} />
                    <Text style={s.primaryText}>{t('puzzle.addToWatchlist')}</Text>
                  </Pressable>
                )}
                {added && <Text style={s.added}>{t('puzzle.added')}</Text>}
              </View>

              {/* Played, win %, average tries — today's games only, so an
                  archive game does not show them as if it had moved them. */}
              {!archive && !view && (
                <View style={s.statsFrame}>
                  <StatsRow stats={stats} big />
                  {/* THE PUZZLE'S OWN STREAK (22 Oct), back after a week away —
                      here only, beside the stats it belongs to, and spelled
                      "🧩 … puzzle streak" so it is never read as the
                      profile's watching streak. Never on the share card. */}
                  {info.streak > 0 && (
                    <Text style={s.streak}>{info.streak === 1 ? t('puzzleStreak.start') : t('puzzleStreak.days', { count: info.streak })}</Text>
                  )}
                  {/* When it began and the best ever (22 Oct) — the same 🧩,
                      so neither is read as the watching streak. */}
                  {info.streak > 1 && info.start && (
                    <Text style={s.streakSub}>{t('puzzleHistory.started', { date: puzzleDay(info.start) })}</Text>
                  )}
                  {info.longest > 1 && <Text style={s.streakSub}>{t('puzzleHistory.longest', { count: info.longest })}</Text>}
                  {/* The freezes (2.2.2): how many days this month a miss is
                      covered by itself. Beside the streak they protect. */}
                  <Text style={s.streakSub}>{t('puzzleStreak.freezesLeft', { n: freezesLeft(day) })}</Text>
                  {/* Every day played and what it was — the archive screen's
                      history, the last week free and the rest Plus. */}
                  <Pressable style={s.historyLink} onPress={() => detail.push('/puzzle-archive')} accessibilityRole="link" hitSlop={8}>
                    <Text style={s.historyText}>{t('puzzleHistory.title')}</Text>
                  </Pressable>
                </View>
              )}

              {/* The card is what the image share captures — see `puzzle-share-card.tsx`. */}
              <View style={s.cardFrame}>
                <PuzzleShareCard number={number} day={day} game={game} stats={archive || view ? null : stats} cardRef={cardRef} picture={picture} />
              </View>
              <View style={s.actions}>
                <Pressable style={s.shareBtn} onPress={() => setSharing(true)} accessibilityRole="button" accessibilityLabel={t('puzzle.share')}>
                  <Ionicons name="share-outline" size={18} color={colors.onBrand} />
                  <Text style={s.shareText}>{t('puzzle.share')}</Text>
                </Pressable>
                <Text style={s.tomorrow}>{t('puzzle.tomorrow')}</Text>
              </View>
            </>
          )}
        </ContentColumn>
      </ScrollView>
      {!over && (
        <View style={[s.dock, { paddingBottom: keyboardUp ? 8 : Math.max(insets.bottom, 8) }]}>
          {query.trim().length > 0 && suggestions.length === 0 && <Text style={s.noMatch}>{t('puzzle.noMatch')}</Text>}
          {suggestions.length > 0 && (
            // Every match, not the first 8 (18 Dec): 8 drawn at once, the rest
            // as the row is swiped. Keyed on the query so a new search starts at the left.
            <FlatList
              key={query}
              horizontal
              data={suggestions}
              keyExtractor={(a) => String(a.id)}
              initialNumToRender={SUGGESTIONS}
              maxToRenderPerBatch={SUGGESTIONS}
              windowSize={5}
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.chips}
              renderItem={({ item: a }) => (
                <Pressable
                  key={a.id}
                  style={s.chip}
                  onPress={() => play(a.id)}
                  accessibilityRole="button"
                  accessibilityLabel={[
                    a.name,
                    a.year,
                    t(a.kind === 'film' ? 'puzzleTitles.kindFilm' : 'puzzleTitles.kindShow'),
                    a.mine ? t('puzzleFair.inLibrary') : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}>
                  <View>
                    {a.poster ? (
                      <Image source={{ uri: a.poster }} style={s.chipPoster} contentFit="cover" cachePolicy="disk" />
                    ) : (
                      <View style={[s.chipPoster, { backgroundColor: colors.raise }]} />
                    )}
                    {/* Which kind, for the eye — the label above says it for the ear. */}
                    <View style={s.chipKind}>
                      <Ionicons name={a.kind === 'film' ? 'film-outline' : 'tv-outline'} size={11} color={colors.text} />
                      {a.mine && <Ionicons name="library-outline" size={11} color={colors.text} />}
                    </View>
                  </View>
                  {/* The whole title and its year: "Deathly Hallows – Part 1"
                      and "– Part 2", and two Avatars, are the guesses that
                      need telling apart (14 Oct). Three lines, then the year. */}
                  <Text style={s.chipName} numberOfLines={3}>
                    {a.name}
                  </Text>
                  {a.year ? <Text style={s.chipYear}>{a.year}</Text> : null}
                </Pressable>
              )}
            />
          )}
          {/* THE ANSWER BOX: shows and films from the library in any of their
              names, and the classics. A guess is matched by id, so the French
              title and the English one are one title. */}
          <View style={s.searchRow}>
            <Ionicons name="search" size={20} color={colors.dim} />
            <TextInput
              style={s.searchInput}
              placeholder={t('puzzle.answerPlaceholder')}
              placeholderTextColor={colors.dim}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              accessibilityLabel={t('puzzle.answerPlaceholder')}
            />
            <Pressable style={s.skip} onPress={() => play(SKIP)} accessibilityRole="button">
              <Text style={s.skipText}>{t('puzzle.skip')}</Text>
            </Pressable>
          </View>
        </View>
      )}
      </KeyboardAvoidingView>
      <ActionSheet
        visible={sharing}
        title={t('puzzlePolish.shareTitle')}
        onClose={() => setSharing(false)}
        actions={[
          { icon: 'image-outline', text: t('puzzlePolish.shareImage'), onPress: () => void oneAtATime('share', shareImageNow) },
          { icon: 'text-outline', text: t('puzzlePolish.shareText'), onPress: shareTextNow },
        ]}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  number: { color: colors.yellow, fontSize: 15, fontWeight: '800' },
  repair: { marginHorizontal: space.lg, marginTop: 12, borderRadius: radius.card, borderWidth: 1.5, borderColor: FROZEN_BLUE, padding: 12, gap: 3 },
  repairTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  repairSub: { color: colors.dim, fontSize: 12.5 },
  repairCta: { color: FROZEN_BLUE, fontSize: 14, fontWeight: '800', marginTop: 4 },
  archiveNote: { color: colors.dim, fontSize: 12.5, textAlign: 'center', marginHorizontal: space.lg, marginTop: 12 },
  statsFrame: { marginHorizontal: space.lg, marginTop: 20 },
  streak: { color: colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 12 },
  historyLink: { alignSelf: 'center', marginTop: 12, paddingHorizontal: 12, paddingVertical: 4 },
  historyText: { color: colors.blue, fontSize: 14, fontWeight: '700' },
  streakSub: { color: colors.dim, fontSize: 13.5, textAlign: 'center', marginTop: 4 },
  empty: { color: colors.dim, fontSize: 15, textAlign: 'center', padding: 40 },
  frame: {
    marginHorizontal: space.lg,
    aspectRatio: 16 / 9,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPicture: { color: colors.dim, fontSize: 13, textAlign: 'center', paddingHorizontal: 30 },
  pill: {
    position: 'absolute',
    top: 10,
    start: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { color: colors.onArt, fontSize: 11, fontWeight: '800', letterSpacing: ls(0.6), textTransform: 'uppercase' },
  squares: { alignItems: 'center', paddingVertical: 14, gap: 8 },
  tryLine: { color: colors.dim, fontSize: 13, fontWeight: '600' },
  closeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  closeSquare: { width: 12, height: 12, borderRadius: 3, backgroundColor: CLOSE_SQUARE },
  closeLine: { color: colors.text, fontSize: 14, fontWeight: '800' },
  clues: { marginHorizontal: space.lg, gap: 8, marginBottom: 10 },
  clueRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clueText: { color: colors.text, fontSize: 14.5, flex: 1 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: space.lg,
    paddingVertical: 6,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 17, paddingVertical: 4 },
  noMatch: { color: colors.faint, fontSize: 13, paddingHorizontal: space.lg, paddingTop: 10 },
  skip: { paddingLeft: 12, paddingVertical: 8 },
  dock: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg, paddingTop: 8 },
  chips: { gap: 10, paddingHorizontal: space.lg, paddingBottom: 8 },
  chip: { width: 74 },
  chipPoster: { width: 74, height: 111, borderRadius: radius.poster, backgroundColor: colors.card },
  chipKind: { position: 'absolute', right: 4, bottom: 4, flexDirection: 'row', gap: 3, backgroundColor: '#000000AA', borderRadius: 6, paddingHorizontal: 4, paddingVertical: 2 },
  chipName: { color: colors.text, fontSize: 12, fontWeight: '600', lineHeight: 15, marginTop: 5 },
  chipYear: { color: colors.dim, fontSize: 11.5, fontWeight: '500' },
  skipText: { color: colors.dim, fontSize: 13.5, fontWeight: '700' },
  resultTitle: { color: colors.text, fontSize: 22, fontWeight: '900', textAlign: 'center', paddingTop: 16, paddingHorizontal: space.lg },
  reveal: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: space.lg, marginTop: 14 },
  poster: { width: 56, height: 84, borderRadius: radius.poster },
  revealName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  memory: { color: colors.dim, fontSize: 13.5 },
  actions: { alignItems: 'center', gap: 10, marginTop: 16 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.yellow,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 26,
  },
  primaryText: { color: colors.onYellow, fontSize: 13.5, fontWeight: '800', letterSpacing: ls(0.6) },
  added: { color: colors.green, fontSize: 13, fontWeight: '700' },
  cardFrame: { marginHorizontal: space.lg, marginTop: 18, borderRadius: 12, overflow: 'hidden' },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 13,
    paddingHorizontal: 40,
  },
  shareText: { color: colors.onBrand, fontSize: 13.5, fontWeight: '800', letterSpacing: ls(1) },
  tomorrow: { color: colors.faint, fontSize: 13 },
});
