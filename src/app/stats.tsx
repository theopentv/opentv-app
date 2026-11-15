import { Image } from 'expo-image';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PeriodSheet } from '@/components/period-picker';
import { Bars, NavHeader, Screen, StatCard, StatTable, TopTabs, useDetailRouter, useScreenWidth } from '@/components/ui';
import { badgeShelves, type Badge } from '@/badges';
import { BadgeArt } from '@/components/badge-art';
import { charVotes } from '@/bundled-data';
import { tapLight } from '@/haptics';
import { isJoined } from '@/community-session';
import { getCharacterVoteStats, getMeta, setMeta } from '@/db';
import { currentLocale, genreText, t } from '@/i18n';
import { isSeedLibrary } from '@/library';
import { formatCount, intlTag } from '@/locale-resolve';
import { requirePlus, usePlus, usePlusUi } from '@/plus';
import { computeMovieStats, computeShowStats, topRated, type TopRatedKind } from '@/stats-calc';
import { starText } from '@/star-rating';
import { colors, radius, space, ls } from '@/theme';

const TABS = ['Shows', 'Movies'] as const;

/** StatCard inner width. Derived per render from the LIVE window width rather
 *  than once at module load — on iPad the window changes on rotation, and a
 *  value captured at import time leaves every page sized for the old one.
 *  StatCard itself runs full width (cards aren't capped — only prose/forms
 *  are), so this must track the raw window width too, or a wide iPad gets a
 *  page sized for a 700pt card crammed into a much wider one. */
function usePageWidth(): number {
  const width = useScreenWidth();
  return width - 2 * space.lg - 2 * space.lg;
}

/**
 * The compare screen, for members. Somebody who never joined is told why it
 * needs joining, and nothing is requested: comparing reads what the people you
 * follow publish, and there is nobody followed without an account.
 */
const openCompare = () => {
  if (isJoined()) {
    router.push('/compare');
    return;
  }
  Alert.alert(t('compareFollowing.joinTitle'), t('compareFollowing.joinBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('compareFollowing.joinCta'), onPress: () => router.push('/join') },
  ]);
};

function ClockRow({ months, days, hours }: { months: number; days: number; hours: number }) {
  return (
    <View style={styles.clockRow}>
      {(
        [
          [months, t('stats.clock.months', { count: months })],
          [days, t('stats.clock.days', { count: days })],
          [hours, t('stats.clock.hours', { count: hours })],
        ] as const
      ).map(([v, u]) => (
        <View key={u} style={{ alignItems: 'center' }}>
          <Text style={styles.clockNum}>{formatCount(v, currentLocale())}</Text>
          <Text style={styles.clockUnit}>{u}</Text>
        </View>
      ))}
    </View>
  );
}

/** Card whose content swipes horizontally with page dots, like the real app. */
function PagedCard({ title, pages }: { title: string; pages: ReactNode[] }) {
  const [page, setPage] = useState(0);
  const PAGE_W = usePageWidth();
  return (
    <StatCard title={title}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / PAGE_W))}>
        {pages.map((p, i) => (
          <View key={i} style={{ width: PAGE_W }}>
            {p}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 && (
        <View style={styles.dots}>
          {pages.map((_, i) => (
            <View key={i} style={[styles.dot, i === page && { backgroundColor: colors.yellow }]} />
          ))}
        </View>
      )}
    </StatCard>
  );
}

function AllTime() {
  return <Text style={styles.allTime}>{t('stats.allTime')}</Text>;
}

/**
 * The door to the Plus dashboard. Shown to EVERYONE — a locked door that is
 * visible is an offer; a hidden one is a feature nobody knows exists. The gate
 * itself is `requirePlus`, which either lets the tap through or opens the
 * paywall, so nothing here has to know what the entitlement costs.
 */
function DeepStatsRow() {
  const plus = usePlus();
  const plusUi = usePlusUi();
  // Dark until Plus can be bought — or until this device is entitled, which
  // is how it gets looked at before release. See `plusUiVisible`.
  const detail = useDetailRouter();
  if (!plusUi) return null;
  return (
    <Pressable accessibilityRole="button"
      style={styles.deepRow}
      onPress={() => {
        tapLight();
        if (requirePlus('deep_stats')) detail.push('/deep-stats');
      }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.deepTitle}>{t('plus.stats.entry')}</Text>
          {!plus && <Text style={styles.plusChip}>{t('plus.stats.chip')}</Text>}
        </View>
        <Text style={styles.deepSub}>{t('plus.stats.entrySub')}</Text>
      </View>
      <Text style={styles.deepChevron}>{'\u203A'}</Text>
    </Pressable>
  );
}

/**
 * ONE ROW PER SHOW, as the card's title promises: the show's most voted
 * character, a named one before a nameless one (a TV Time vote can arrive
 * without the character's name). It listed every character, so one show
 * filled the table four times (12 Oct).
 */
function topCharacterPerShow<T extends { show: string; name: string | null; count: number }>(rows: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const cur = best.get(r.show);
    const better = !cur || (cur.name == null && r.name != null) || ((cur.name == null) === (r.name == null) && r.count > cur.count);
    if (better) best.set(r.show, r);
  }
  return [...best.values()].sort((a, b) => b.count - a.count);
}

/** One earned badge: its art, whose it is, and what it was for. */
function BadgeTile({ badge: b }: { badge: Badge }) {
  const tier =
    b.kind === 'marathoner'
      ? t('marathonTier.label', { count: b.count, hours: b.hours })
      : b.kind === 'showoff'
        ? b.year
        : String(b.count);
  return (
    <Pressable accessibilityRole="button" style={styles.appBadge} onPress={() => router.push(`/badge/${encodeURIComponent(b.id)}`)}>
      <BadgeArt kind={b.kind} art={b.art} size={56} />
      <Text style={styles.badgeLabel} numberOfLines={1}>
        {b.name ?? t(BADGE_TITLE[b.kind])}
      </Text>
      <Text style={styles.badgeTier} numberOfLines={1}>{tier}</Text>
    </Pressable>
  );
}

const BADGE_TITLE = {
  marathoner: 'badge.marathonerTitle',
  quick: 'badge.quickWatcherTitle',
  serial: 'badge.serialWatcherTitle',
  voter: 'badge.voterTitle',
  emoter: 'badge.emoterTitle',
  quizzer: 'badge.quizzerTitle',
  showoff: 'badge.showoffTitle',
  app: 'badge.defaultTitle',
} as const;

/**
 * YOUR TOP RATINGS (2.4.4, Henrike 15 Nov): the best of what you watched, by
 * your own stars, for all time, this year or last year. Here and not in
 * Wrapped, which stays as it is.
 */
function RangeChip({ on, text, onPress }: { on: boolean; text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.trChip, on && styles.trChipOn]}
      onPress={() => {
        tapLight();
        onPress();
      }}>
      <Text style={[styles.trChipText, on && styles.trChipTextOn]}>{text}</Text>
    </Pressable>
  );
}

function TopRatedCard({ kinds }: { kinds: readonly TopRatedKind[] }) {
  const [kind, setKind] = useState<TopRatedKind>(kinds[0]!);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState<number | null>(null);
  const rows = useMemo(() => topRated(kind, year), [kind, year]);
  return (
    <StatCard title={t('stats.topRated.title')}>
      {kinds.length > 1 && (
        <View style={styles.trChips}>
          {kinds.map((k) => (
            <RangeChip key={k} on={kind === k} text={t(`stats.topRated.${k}`)} onPress={() => setKind(k)} />
          ))}
        </View>
      )}
      <View style={styles.trChips}>
        <RangeChip on={year == null} text={t('stats.topRated.allTime')} onPress={() => setYear(null)} />
        <RangeChip on={year === thisYear} text={String(thisYear)} onPress={() => setYear(thisYear)} />
        <RangeChip on={year === thisYear - 1} text={String(thisYear - 1)} onPress={() => setYear(thisYear - 1)} />
      </View>
      {rows.length === 0 ? (
        <Text style={styles.sub}>{t('stats.topRated.empty')}</Text>
      ) : (
        rows.map((r, i) => (
          <View key={r.key} style={styles.trRow}>
            <Text style={styles.trRank}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.trName} numberOfLines={1}>{r.name}</Text>
              {!!r.sub && <Text style={styles.trSub} numberOfLines={1}>{r.sub}</Text>}
              {r.count != null && <Text style={styles.trSub}>{t('stats.topRated.ratedEpisodes', { count: r.count })}</Text>}
            </View>
            <Text style={styles.trStars} accessibilityLabel={t('stats.topRated.starsA11y', { stars: formatCount(Math.round(r.stars) / 2, currentLocale()) })}>
              {starText(Math.round(r.stars))}
            </Text>
          </View>
        ))
      )}
    </StatCard>
  );
}

export default function StatsScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Shows');
  const [pickingWrapped, setPickingWrapped] = useState(false);
  const s = useMemo(() => computeShowStats(), []);
  const [shelves, setShelves] = useState(() => badgeShelves(s.badges));
  const [badgeLimit, setBadgeLimit] = useState(24);
  // A LIBRARY IMPORTED BEFORE BADGES WERE KEPT: once, from the preserved export.
  // Stamped whatever the outcome, so no export means no unzipping on every visit.
  useEffect(() => {
    if (getMeta('badgesRecovered') === '1') return;
    void (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const bytes = await (require('@/migrations') as typeof import('@/migrations')).originalZipBytes();
        if (bytes && bytes !== 'none') {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          (require('@/importer') as typeof import('@/importer')).rebuildBadgesFromZip(bytes);
          setShelves(badgeShelves(s.badges));
        }
      } catch {
        // The badges are exactly as they were.
      }
      setMeta('badgesRecovered', '1');
    })();
  }, [s.badges]);
  const m = useMemo(() => computeMovieStats(), []);
  const seedLib = isSeedLibrary();
  // imported/fresh libraries vote in the db; the demo library keeps its
  // bundled numbers
  const cv = seedLib
    ? { total: charVotes.total, shows: charVotes.shows, top: charVotes.top.map((c) => ({ show: c.show, name: c.name as string | null, count: c.count })) }
    : getCharacterVoteStats();

  return (
    <Screen>
      <NavHeader title={t('stats.title')} />
      <TopTabs
        tabs={TABS}
        labels={{ Shows: t('stats.tabs.shows'), Movies: t('stats.tabs.movies') }}
        active={tab}
        onChange={setTab}
      />
      <ScrollView contentContainerStyle={{ paddingVertical: 14, paddingBottom: 40 }}>
        {/*
          WRAPPED'S PERMANENT DOOR, and it is free.

          It used to live in Settings. It was taken out of there for a good
          reason -- a recap of your watching is not a preference -- and moved
          here on the strength of a claim that was simply false: that this
          screen already carried the identical row. It did not. The only
          permanent Wrapped entry in the app was inside Deep Stats, behind the
          paywall, which left the one feature deliberately built to be FREE
          reachable only by a monthly banner that disappears the moment it is
          dismissed.

          So it is here now, first, and outside every gate. Wrapped is the
          app's own advertising -- every card leaves the phone carrying the
          name -- and putting its only door behind a subscription was exactly
          backwards.
        */}
        <Pressable accessibilityRole="button"
          style={styles.deepRow}
          onPress={() => {
            tapLight();
            setPickingWrapped(true);
          }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.deepTitle}>{t('plus.wrapped.entry')}</Text>
            <Text style={styles.deepSub}>{t('plus.wrapped.entrySub')}</Text>
          </View>
          <Text style={styles.deepChevron}>{'\u203A'}</Text>
        </Pressable>
        <DeepStatsRow />
        {/* FREE, AND ABOVE THE PAYWALLED ROW ON PURPOSE. The emotion calendar is
            a view of marks the reader already made; Deep Stats is capability.
            Putting the free one first stops the section reading as a list of
            things they cannot have. */}
        <Pressable accessibilityRole="button"
          style={styles.deepRow}
          onPress={() => {
            tapLight();
            router.push('/emotion-calendar');
          }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.deepTitle}>{t('emotionCalendar.title')}</Text>
            <Text style={styles.deepSub}>{t('emotionCalendar.entrySub')}</Text>
          </View>
          <Text style={styles.deepChevron}>{'\u203A'}</Text>
        </Pressable>
        {tab === 'Shows' ? (
          <>
            <PagedCard
              title={t('stats.shows.timeSpent')}
              pages={[
                <View key="clock">
                  <ClockRow {...s.clock} />
                  <Text style={styles.sub}>{t('stats.hoursLast7Days', { count: s.last7dHours })}</Text>
                  <Text style={styles.compare} onPress={openCompare} accessibilityRole="link">
                    {t('stats.compareWithFollowers')}
                  </Text>
                </View>,
                <Bars key="chart" values={s.weeklyHours} labels={s.weekLabels} axis={t('stats.axis.perWeek')} />,
              ]}
            />

            <PagedCard
              title={t('stats.shows.episodesWatched')}
              pages={[
                <View key="total">
                  <Text style={styles.bigNum}>{formatCount(s.totals.episodes, currentLocale())}</Text>
                  <Text style={styles.sub}>{t('stats.countLast7Days', { count: s.last7dEpisodes })}</Text>
                  {/* REWATCHES BESIDE THE TOTAL, NOT IN IT. The big number stays
                      distinct episodes, as TV Time counts and as every other
                      screen and the published profile read it; a rewatch is a
                      second viewing, said here only when there is one. */}
                  {s.totals.rewatches > 0 && (
                    <Text style={styles.sub}>
                      {t('rewatchTotal.including', { n: formatCount(s.totals.episodes + s.totals.rewatches, currentLocale()) })}
                    </Text>
                  )}
                </View>,
                <Bars key="chart" values={s.weekly} labels={s.weekLabels} axis={t('stats.axis.perWeek')} />,
              ]}
            />

            {s.marathons.length > 0 && (
              <StatCard title={t('stats.shows.biggestMarathons')}>
                <StatTable
                  headers={{ name: t('stats.headers.show'), a: t('stats.headers.episodes'), b: t('stats.headers.hours') }}
                  rows={s.marathons.map((x) => ({ name: x.name, a: formatCount(x.count, currentLocale()), b: formatCount(x.hours, currentLocale()) }))}
                />
              </StatCard>
            )}

            <StatCard title={t('stats.shows.addedShows')}>
              <Text style={styles.bigNum}>{formatCount(s.addedShows, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.shows.inProduction', { count: s.inProduction })}</Text>
            </StatCard>

            {s.genres.length > 0 && (
              <StatCard title={t('stats.shows.topGenres')}>
                <StatTable
                  headers={{ name: t('stats.headers.genre'), a: t('stats.headers.shows') }}
                  rows={s.genres.map((g) => ({ name: genreText(g.name), a: formatCount(g.count, currentLocale()) }))}
                />
              </StatCard>
            )}

            {s.networks.length > 0 && (
              <StatCard title={t('stats.shows.topNetworks')}>
                <StatTable
                  headers={{ name: t('stats.headers.network'), a: t('stats.headers.shows') }}
                  rows={s.networks.map((n) => ({ name: n.name, a: formatCount(n.count, currentLocale()) }))}
                />
              </StatCard>
            )}

            <StatCard title={t('stats.votedRatings')}>
              <Text style={styles.bigNum}>{formatCount(s.votes, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.shows.onShows', { count: s.voteShows })}</Text>
            </StatCard>

            <TopRatedCard kinds={['episodes', 'shows']} />

            {s.mostVoted.length > 0 && (
              <StatCard title={t('stats.shows.mostVotedRating')}>
                <StatTable
                  headers={{ name: t('stats.headers.show'), a: t('stats.headers.rating') }}
                  rows={s.mostVoted.map((v) => ({ name: v.name, a: `${v.label} (×${v.count})` }))}
                />
                <AllTime />
              </StatCard>
            )}

            <StatCard title={t('stats.characterVotes')}>
              <Text style={styles.bigNum}>{formatCount(cv.total, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.shows.onShows', { count: cv.shows })}</Text>
            </StatCard>

            {cv.top.length > 0 && (
            <StatCard title={t('stats.shows.mostVotedCharacters')}>
              <StatTable
                headers={{ name: t('stats.headers.show'), a: t('stats.headers.character') }}
                rows={topCharacterPerShow(cv.top).slice(0, 10).map((c) => ({
                  name: c.show,
                  a: `${c.name ?? t('stats.character')} (×${c.count})`,
                }))}
              />
              <AllTime />
            </StatCard>
            )}

            <StatCard title={t('stats.shows.comments')}>
              <Text style={styles.bigNum}>{formatCount(s.showComments, currentLocale())}</Text>
              <Text style={styles.compare} onPress={openCompare} accessibilityRole="link">
                {t('stats.compareWithFollowers')}
              </Text>
            </StatCard>

            <StatCard title={t('stats.earnedLikes')}>
              <Text style={styles.bigNum}>{formatCount(s.likes, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.shows.likesPerComment', { count: s.likes })}</Text>
            </StatCard>

            <StatCard title={t('stats.shows.episodeComments')}>
              <Bars
                values={s.commentsByMonth.map((c) => c.value)}
                labels={s.commentsByMonth.map((c) => c.label)}
                axis={t('stats.axis.perMonth')}
              />
            </StatCard>

            <StatCard title={t('stats.shows.remaining')}>
              <Text style={styles.bigNum}>{formatCount(s.remaining, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.shows.onStartedShows', { count: s.started })}</Text>
            </StatCard>

            <StatCard title={t('stats.shows.upcoming')}>
              <Bars
                values={s.upcoming.map((u) => u.episodes)}
                labels={s.upcoming.map((u) => u.label)}
                color="#78BE3D"
                axis={t('stats.axis.episodes')}
              />
            </StatCard>

            <StatCard title={t('stats.catchingUpTitle')}>
              <Text style={styles.bigNum}>{t('stats.shows.pace', { pace: s.pace.toLocaleString(intlTag(currentLocale()), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</Text>
              <Text style={styles.sub}>{t('stats.shows.basedOnRecent')}</Text>
            </StatCard>

            <StatCard title={t('stats.timeToWatch')}>
              <ClockRow {...s.timeToWatch} />
            </StatCard>

            <StatCard title={t('stats.futureWatchTime')}>
              <Bars
                values={s.upcoming.map((u) => u.hours)}
                labels={s.upcoming.map((u) => u.label)}
                color="#78BE3D"
                axis={t('stats.axis.hours')}
              />
            </StatCard>

            <StatCard title={t('stats.shows.catchUpTitle')}>
              <Text style={styles.bigNum}>
                {s.catchUpDate
                  ? s.catchUpDate.toISOString().slice(0, 10)
                  : s.remaining === 0
                    ? t('stats.caughtUp')
                    : t('stats.neverAtThisPace')}
              </Text>
              <Text style={styles.sub}>{t('stats.shows.basedOnRecent')}</Text>
            </StatCard>

            <StatCard title={t('stats.shows.appBadges', { count: shelves.app.filter((b) => b.earned).length + shelves.extra.length })}>
              <View style={styles.badgeGrid}>
                {shelves.app.map((b) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !b.earned }}
                    key={b.id}
                    style={styles.appBadge}
                    disabled={!b.earned}
                    onPress={() => router.push(`/badge/${encodeURIComponent(b.id)}`)}>
                    <BadgeArt kind="app" app={b.id} earned={b.earned} size={56} />
                    <Text style={styles.badgeLabel} numberOfLines={1}>
                      {b.name}
                    </Text>
                  </Pressable>
                ))}
                {shelves.extra.map((b) => <BadgeTile key={b.id} badge={b} />)}
              </View>
            </StatCard>

            <StatCard title={t('stats.shows.watchBadges', { count: shelves.watch.length })}>
              <View style={styles.badgeGrid}>
                {shelves.watch.slice(0, badgeLimit).map((b) => <BadgeTile key={b.id} badge={b} />)}
              </View>
              {shelves.watch.length > badgeLimit && (
                <Pressable accessibilityRole="button" onPress={() => setBadgeLimit(Infinity)}>
                  <Text style={styles.badgeMore}>{t('stats.shows.allBadges')}</Text>
                </Pressable>
              )}
            </StatCard>

            <StatCard title={t('stats.shows.ratingsBadges')}>
              <Text style={styles.bigNum}>{shelves.ratings.length}</Text>
              <View style={styles.badgeGrid}>
                {shelves.ratings.slice(0, badgeLimit).map((b) => <BadgeTile key={b.id} badge={b} />)}
              </View>
              {shelves.ratings.length > badgeLimit && (
                <Pressable accessibilityRole="button" onPress={() => setBadgeLimit(Infinity)}>
                  <Text style={styles.badgeMore}>{t('stats.shows.allBadges')}</Text>
                </Pressable>
              )}
            </StatCard>
          </>
        ) : (
          <>
            <PagedCard
              title={t('stats.movies.timeSpent')}
              pages={[
                <View key="clock">
                  <ClockRow {...m.clock} />
                  <Text style={styles.sub}>{t('stats.hoursLast7Days', { count: m.last7dHours })}</Text>
                  <Text style={styles.compare} onPress={openCompare} accessibilityRole="link">
                    {t('stats.compareWithFollowers')}
                  </Text>
                </View>,
                <Bars key="chart" values={m.weeklyHours} labels={m.weekLabels} axis={t('stats.axis.perWeek')} />,
              ]}
            />

            <PagedCard
              title={t('stats.movies.watched')}
              pages={[
                <View key="total">
                  <Text style={styles.bigNum}>{formatCount(m.watched, currentLocale())}</Text>
                  <Text style={styles.sub}>{t('stats.countLast7Days', { count: m.last7dCount })}</Text>
                </View>,
                <Bars key="chart" values={m.weekly} labels={m.weekLabels} axis={t('stats.axis.perWeek')} />,
              ]}
            />

            <TopRatedCard kinds={['movies']} />

            <StatCard title={t('stats.movies.added')}>
              <Text style={styles.bigNum}>{formatCount(m.added, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.movies.onWatchlist', { count: m.watchlist })}</Text>
            </StatCard>

            {m.genres.length > 0 && (
              <StatCard title={t('stats.movies.topGenres')}>
                <StatTable
                  headers={{ name: t('stats.headers.genre'), a: t('stats.headers.movies') }}
                  rows={m.genres.map((g) => ({ name: genreText(g.name), a: formatCount(g.count, currentLocale()) }))}
                />
              </StatCard>
            )}

            <StatCard title={t('stats.votedRatings')}>
              <Text style={styles.bigNum}>{formatCount(m.rated, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.movies.onMovies', { count: m.rated })}</Text>
            </StatCard>

            <StatCard title={t('stats.characterVotes')}>
              <Text style={styles.bigNum}>{seedLib ? charVotes.movies.total : 0}</Text>
              <Text style={styles.sub}>{t('stats.movies.onMovies', { count: seedLib ? charVotes.movies.count : 0 })}</Text>
            </StatCard>

            <StatCard title={t('stats.movies.comments')}>
              <Text style={styles.bigNum}>{formatCount(m.comments, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.movies.overMovies', { count: m.commentMovies })}</Text>
              <Text style={styles.compare} onPress={openCompare} accessibilityRole="link">
                {t('stats.compareWithFollowers')}
              </Text>
            </StatCard>

            <StatCard title={t('stats.earnedLikes')}>
              <Text style={styles.bigNum}>{formatCount(m.commentLikes, currentLocale())}</Text>
              <Text style={styles.sub}>
                {t('stats.movies.likesPerComment', { count: m.comments > 0 ? Math.round(m.commentLikes / m.comments) : 0 })}
              </Text>
            </StatCard>

            <StatCard title={t('stats.movies.commentsPerMonth')}>
              <Bars
                values={m.commentsByMonth.map((c) => c.value)}
                labels={m.commentsByMonth.map((c) => c.label)}
                axis={t('stats.axis.perMonth')}
              />
            </StatCard>

            <StatCard title={t('stats.movies.remaining')}>
              <Text style={styles.bigNum}>{formatCount(m.remaining, currentLocale())}</Text>
              <Text style={styles.sub}>{t('stats.movies.notYetReleased')}</Text>
            </StatCard>

            <StatCard title={t('stats.movies.upcoming')}>
              <Bars
                values={m.upcoming.map((u) => u.count)}
                labels={m.upcoming.map((u) => u.label)}
                color="#78BE3D"
                axis={t('stats.axis.movies')}
              />
            </StatCard>

            <StatCard title={t('stats.catchingUpTitle')}>
              <Text style={styles.bigNum}>{t('stats.movies.pace', { pace: m.pace.toLocaleString(intlTag(currentLocale()), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</Text>
              <Text style={styles.sub}>{t('stats.movies.basedOnRecent')}</Text>
            </StatCard>

            <StatCard title={t('stats.timeToWatch')}>
              <ClockRow {...m.timeToWatch} />
            </StatCard>

            <StatCard title={t('stats.futureWatchTime')}>
              <Bars
                values={m.upcoming.map((u) => u.hours)}
                labels={m.upcoming.map((u) => u.label)}
                color="#78BE3D"
                axis={t('stats.axis.hours')}
              />
            </StatCard>

            <StatCard title={t('stats.movies.catchUpTitle')}>
              <Text style={styles.bigNum}>
                {m.catchUpDate
                  ? m.catchUpDate.toISOString().slice(0, 10)
                  : m.remaining === 0
                    ? t('stats.caughtUp')
                    : t('stats.neverAtThisPace')}
              </Text>
              <Text style={styles.sub}>{t('stats.movies.basedOnRecent')}</Text>
            </StatCard>
          </>
        )}
      </ScrollView>
      <PeriodSheet
        visible={pickingWrapped}
        onClose={() => setPickingWrapped(false)}
        onPick={(key) => {
          setPickingWrapped(false);
          router.push(key.length === 4 ? `/wrapped?year=${key}` : `/wrapped?month=${key}`);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  trChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  trChip: { height: 30, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.panel, justifyContent: 'center' },
  trChipOn: { backgroundColor: colors.yellow },
  trChipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  trChipTextOn: { color: colors.onYellow },
  trRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  trRank: { width: 22, color: colors.dim, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  trName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  trSub: { color: colors.dim, fontSize: 12.5, marginTop: 1 },
  trStars: { color: colors.yellow, fontSize: 14, letterSpacing: 1 },
  clockRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  clockNum: { color: colors.text, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  clockUnit: { color: colors.dim, fontSize: 11, fontWeight: '700', letterSpacing: ls(1), marginTop: 2 },
  sub: { color: colors.dim, fontSize: 13, marginTop: 8 },
  // Hidden until 2.0.0, when there was nobody to compare with (Owdver's
  // review). Shown to everyone now: a non-member is told why it needs joining.
  compare: { color: colors.blue, fontSize: 12.5, fontWeight: '700', letterSpacing: ls(0.5), marginTop: 14, textAlign: 'center' },
  bigNum: { color: colors.text, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  allTime: { color: colors.faint, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(1), textAlign: 'center', marginTop: 14 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center', marginTop: 12 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#4A4A4E' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: '5%', marginTop: 4 },
  appBadge: { width: '21%', alignItems: 'center', gap: 4 },
  badgeLabel: { color: colors.text, fontSize: 10, fontWeight: '600' },
  badgeTier: { color: colors.dim, fontSize: 9 },
  badgeMore: { color: colors.blue, fontSize: 14, fontWeight: '600', textAlign: 'center', paddingTop: 14 },
  deepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    marginHorizontal: space.lg,
    marginBottom: 14,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
  },
  deepTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  deepSub: { color: colors.dim, fontSize: 12.5, marginTop: 3 },
  plusChip: {
    color: colors.onYellow,
    backgroundColor: colors.yellow,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: ls(0.8),
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  deepChevron: { color: colors.faint, fontSize: 22, fontWeight: '300' },
});
