/**
 * A HEADED ROW OF POSTER CARDS — the franchise band's card, made reusable so
 * "In your shared lists" (2.4.3) is the same shape people already read on a
 * film page, not a lookalike that drifts from it.
 *
 * 92 × 138 posters, radius 8, an optional green tick, a 2-line name and a
 * 1-line sub. The divider below stays with the caller: the show and film pages
 * space theirs differently.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';

import { track } from '@/analytics';
import { useJoined } from '@/community-session';
import { useSharedListsWith } from '@/community-together';
import { tapSelection } from '@/haptics';
import { t } from '@/i18n';
import { colors, space } from '@/theme';

export type PosterBandCard = {
  key: string;
  title: string;
  poster: string | null;
  sub: string | null;
  tick?: boolean;
  a11y: string;
  onPress: () => void;
  /** Drawn in an empty poster box, for a card with no artwork. */
  emptyIcon?: keyof typeof Ionicons.glyphMap;
};

export function PosterBand({
  title,
  caption,
  cards,
  footer,
}: {
  title: string;
  caption?: string | null;
  cards: readonly PosterBandCard[];
  footer?: ReactNode;
}) {
  if (cards.length === 0) return null;
  return (
    <>
      <View style={styles.rowBetween}>
        <Text style={styles.h2} accessibilityRole="header">
          {title}
        </Text>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingHorizontal: space.lg, paddingTop: 10, paddingBottom: 4 }}>
        {cards.map((c) => (
          <Pressable key={c.key} style={{ width: 92 }} accessibilityRole="button" accessibilityLabel={c.a11y} onPress={c.onPress}>
            <View>
              {c.poster ? (
                <Image source={{ uri: c.poster }} style={styles.poster} contentFit="cover" />
              ) : (
                <View style={[styles.poster, styles.posterEmpty]}>
                  {c.emptyIcon ? <Ionicons name={c.emptyIcon} size={26} color={colors.faint} /> : null}
                </View>
              )}
              {c.tick && (
                <View style={styles.tick}>
                  <Ionicons name="checkmark" size={13} color="#0B0B0D" />
                </View>
              )}
            </View>
            <Text style={styles.name} numberOfLines={2}>
              {c.title}
            </Text>
            {c.sub != null && (
              <Text style={styles.sub} numberOfLines={1}>
                {c.sub}
              </Text>
            )}
          </Pressable>
        ))}
      </ScrollView>
      {footer}
    </>
  );
}

/**
 * "IN YOUR SHARED LISTS" (2.4.3): where you already put this title. From the
 * cached index only — no request of its own — and nothing at all for somebody
 * not in the community or in no list holding it (no empty heading).
 */
export function SharedListsBand({
  title,
  divider,
}: {
  title: { kind: 'show'; tvdbId: number } | { kind: 'film'; name: string };
  divider: ReactNode;
}) {
  const joined = useJoined();
  const lists = useSharedListsWith(title);
  if (!joined || lists.length === 0) return null;
  const from = title.kind === 'show' ? 'show' : 'film';
  return (
    <>
      <PosterBand
        title={t('shared.inLists')}
        cards={lists.map((l) => {
          const sub = t('shared.memberCount', { count: l.members });
          return {
            key: l.id,
            title: l.name,
            poster: l.posters?.[0] ?? null,
            sub,
            a11y: `${l.name}, ${sub}`,
            emptyIcon: 'people' as const,
            onPress: () => {
              tapSelection();
              track('shared_band_open', { from });
              router.push(`/shared/${encodeURIComponent(l.id)}`);
            },
          };
        })}
      />
      {divider}
    </>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: 8,
  },
  h2: { color: colors.text, fontSize: 18, fontWeight: '600' },
  caption: { color: colors.dim, fontSize: 13.5 },
  poster: { width: 92, height: 138, borderRadius: 8, backgroundColor: colors.panel },
  posterEmpty: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    position: 'absolute',
    right: 5,
    top: 5,
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: colors.text, fontSize: 11.5, fontWeight: '700', marginTop: 5 },
  sub: { color: colors.faint, fontSize: 10.5, marginTop: 1 },
});
