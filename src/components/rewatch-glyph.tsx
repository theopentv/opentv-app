import Ionicons from '@expo/vector-icons/Ionicons';
import { SymbolView } from 'expo-symbols';
import { Platform } from 'react-native';

/**
 * "WATCHED AGAIN" AS ONE GLYPH: SF Symbols' circular arrow on iOS, Ionicons'
 * on Android. A real glyph — the ring hand-built from views (Dec 2026) read
 * as broken, its head adrift of a ring with a visible gap.
 */
export function RewatchGlyph({ size, color }: { size: number; color: string }) {
  const fallback = <Ionicons name="refresh" size={size} color={color} />;
  return Platform.OS === 'ios' ? (
    <SymbolView name="arrow.clockwise" size={size} tintColor={color} weight="semibold" fallback={fallback} />
  ) : (
    fallback
  );
}
