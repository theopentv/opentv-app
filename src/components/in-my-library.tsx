/**
 * "In your library · Plex ›" under Where to watch (2.4.4). One line per server
 * that holds the title; tapping opens it there. Nothing at all when no server
 * holds it, which is every user who never connected Plex or Jellyfin.
 */
import { Linking, Text, type StyleProp, type TextStyle } from 'react-native';

import { libraryRows } from '@/db';
import { t } from '@/i18n';
import { jellyfinServer } from '@/jellyfin-sync';
import { libraryEpisodeCount, libraryOpenUrl } from '@/pure';
import type { ShowMeta } from '@/metadata';

type Props =
  | { film: number | null | undefined; style: StyleProp<TextStyle>; kindStyle: StyleProp<TextStyle> }
  | { show: number; seasons: ShowMeta['seasons'] | undefined; style: StyleProp<TextStyle>; kindStyle: StyleProp<TextStyle> }
  | { show: number; season: number; episode: number; style: StyleProp<TextStyle>; kindStyle: StyleProp<TextStyle> };

export function InMyLibrary(p: Props) {
  const key = 'film' in p ? (p.film ? `m:${p.film}` : null) : `s:${p.show}`;
  if (!key) return null;
  const hits = libraryRows(key)
    .map((r) => {
      // a show page: the server's show, with how much of it is there
      if ('seasons' in p) {
        const n = libraryEpisodeCount(r.eps, p.seasons);
        const url = libraryOpenUrl(r.source, r.item, jellyfinServer());
        return url ? { url, name: r.source === 'jellyfin' ? 'Jellyfin' : 'Plex', count: n.have > 0 ? t('media.inMyLibraryEpisodes', { have: n.have, count: n.total }) : null } : null;
      }
      const item = 'film' in p ? r.item : r.eps?.[`${p.season}-${p.episode}`];
      const url = item ? libraryOpenUrl(r.source, item, jellyfinServer()) : null;
      return url ? { url, name: r.source === 'jellyfin' ? 'Jellyfin' : 'Plex', count: null } : null;
    })
    .filter((h): h is { url: string; name: string; count: string | null } => h != null);
  return hits.map((h) => (
    <Text key={h.url} style={p.style} accessibilityRole="link" onPress={() => void Linking.openURL(h.url)}>
      <Text style={p.kindStyle}>{t('media.inMyLibrary')}  </Text>
      {h.count ? `${h.count} · ` : ''}{h.name} ›
    </Text>
  ));
}
