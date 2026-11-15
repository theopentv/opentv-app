/**
 * A show page's shared lists with friends: one row per list holding this show
 * where I share my episode and somebody else does too (2.4.3) — the faces,
 * where each one is, and one line saying who is ahead, under the list's name.
 * Tap → that list.
 *
 * DRAWN ONLY WHEN THERE IS ONE. Everybody else — not joined, in no such list,
 * or not sharing their episode — gets nothing at all; the opt-in prompt lives
 * in the list, never here.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { track } from '@/analytics';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';

import type { SharedItem, SharedListDetail } from '@/community-shared-lists';
import { useTogethersFor } from '@/community-together';
import { MemberDot, memberName } from '@/components/shared-members';
import { t } from '@/i18n';
import { showMeta } from '@/metadata';
import { colors, radius, space, ls } from '@/theme';
import { comparePositions, positionLabel, togetherSummary, trackingOthers, tracksIn, type Position } from '@/together-pure';

/** The show in a together that a show page is about: a together may hold several (2.4.1). */
export function togetherItemFor(d: SharedListDetail, tvdbId: number): SharedItem | undefined {
  // Shows only (2.4.3): a list may hold films, whose key is a name.
  const shows = d.items.filter((i) => i.target_source === 'tvdb');
  return shows.find((i) => Number(i.target_key) === tvdbId) ?? (shows.length === 1 ? shows[0] : undefined);
}

/**
 * Each member who SHARES THEIR EPISODE here, with their cursor in one show,
 * furthest first (2.4.3). Somebody who has not opted in is not in the race at
 * all — not "Not started" — and I am in it only while I share mine.
 */
export function togetherMembers(d: SharedListDetail, item: SharedItem | undefined = d.items[0]) {
  const positions = item?.positions ?? [];
  const racing = new Set(trackingOthers(d).map((m) => m.id));
  return d.members
    .filter((m) => racing.has(m.id) || (m.is_me && tracksIn(d)))
    .map((m) => {
      const p = positions.find((x) => x.member_id === m.id);
      return { member: m, position: p ? ({ season: p.season, episode: p.episode } as Position) : null };
    })
    .sort((a, b) => comparePositions(a.position, b.position));
}

/** "S2E4" or "Not started". */
export const positionText = (p: Position | null): string => positionLabel(p) ?? t('together.notStarted');

/** The one sentence under the faces. */
export function togetherSummaryText(d: SharedListDetail, item: SharedItem | undefined = d.items[0]): string {
  const seasons = showMeta(Number(item?.target_key))?.seasons ?? {};
  const counts: Record<number, number | undefined> = {};
  for (const [n, s] of Object.entries(seasons)) counts[Number(n)] = s?.count;
  const s = togetherSummary(
    togetherMembers(d, item).map(({ member, position }) => ({ name: memberName(member), isMe: member.is_me, position })),
    counts,
  );
  switch (s.kind) {
    case 'ahead':
      return t('together.ahead', { name: s.name, count: s.count });
    case 'behind':
      return t('together.behind', { name: s.name, count: s.count });
    case 'level':
      return t('together.level', { name: s.name });
    case 'labels':
      return t('together.labels', { name: s.name, theirs: positionText(s.theirs), mine: positionText(s.mine) });
    default:
      return t('shared.trackNobodyElse');
  }
}

export function TogetherStrip({ tvdbId }: { tvdbId: number }) {
  const lists = useTogethersFor(tvdbId);
  if (lists.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {lists.map((d) => {
        const item = togetherItemFor(d, tvdbId);
        const rows = togetherMembers(d, item);
        const summary = togetherSummaryText(d, item);
        return (
          <Pressable
            key={d.id}
            style={styles.card}
            accessibilityRole="button"
            accessibilityLabel={[
              d.name,
              summary,
              ...rows.map((r) => `${memberName(r.member)}, ${positionText(r.position)}`),
            ].join('. ')}
            onPress={() => {
              track('shared_strip_open');
              router.push(`/shared/${encodeURIComponent(d.id)}`);
            }}>
            <View style={styles.faces}>
              {rows.slice(0, 5).map(({ member, position }) => (
                <View key={member.id} style={styles.face}>
                  <MemberDot member={member} size={30} ring={member.is_me} />
                  <Text style={[styles.pos, member.is_me && styles.posMe]} numberOfLines={1}>
                    {positionText(position)}
                  </Text>
                </View>
              ))}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.kicker} numberOfLines={1}>
                {d.name}
              </Text>
              <Text style={styles.summary} numberOfLines={2}>
                {summary}
              </Text>
            </View>
            <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.faint} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, paddingTop: 10, gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  faces: { flexDirection: 'row', gap: 6 },
  face: { alignItems: 'center', gap: 3, minWidth: 34 },
  pos: { color: colors.dim, fontSize: 10.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  posMe: { color: colors.yellow },
  kicker: { color: colors.faint, fontSize: 11, fontWeight: '700', letterSpacing: ls(0.6), textTransform: 'uppercase' },
  summary: { color: colors.text, fontSize: 14, fontWeight: '600' },
});
