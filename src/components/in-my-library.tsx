/**
 * "In your library · Plex ›" under Where to watch (2.4.4). One line per server
 * that holds the title; tapping opens it there. Nothing at all when no server
 * holds it, which is every user who never connected Plex or Jellyfin.
 */
import { Linking, Text, type StyleProp, type TextStyle } from 'react-native';

import { libraryRows } from '@/db';
import { t } from '@/i18n';
import { jellyfinServer } from '@/jellyfin-sync';
import { libraryOpenUrl } from '@/pure';

type Props =
  | { film: number | null | undefined; style: StyleProp<TextStyle>; kindStyle: StyleProp<TextStyle> }
  | { show: number; season: number; episode: number; style: StyleProp<TextStyle>; kindStyle: StyleProp<TextStyle> };

export function InMyLibrary(p: Props) {
  const key = 'film' in p ? (p.film ? `m:${p.film}` : null) : `s:${p.show}`;
  if (!key) return null;
  const hits = libraryRows(key)
    .map((r) => {
      const item = 'film' in p ? r.item : r.eps?.[`${p.season}-${p.episode}`];
      const url = item ? libraryOpenUrl(r.source, item, jellyfinServer()) : null;
      return url ? { url, name: r.source === 'jellyfin' ? 'Jellyfin' : 'Plex' } : null;
    })
    .filter((h): h is { url: string; name: string } => h != null);
  return hits.map((h) => (
    <Text key={h.url} style={p.style} accessibilityRole="link" onPress={() => void Linking.openURL(h.url)}>
      <Text style={p.kindStyle}>{t('media.inMyLibrary')}  </Text>
      {h.name} ›
    </Text>
  ));
}
