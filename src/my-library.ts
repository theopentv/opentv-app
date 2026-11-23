/**
 * IN MY LIBRARY (2.4.4): which films and episodes the user's own Plex or
 * Jellyfin server holds, so a page can say so next to "Where to watch".
 *
 * Read-only, like the watch sync beside it, and kept on the phone: the index
 * lives in `library_items` and nothing about it reaches our server. Matched on
 * TMDB ids (films) and TheTVDB ids (shows), never on titles.
 *
 * Rebuilt at most once a day, after the launch sync. A source is only replaced
 * when its read finished — a dropped connection keeps yesterday's index rather
 * than emptying it.
 */
import { clearLibrary, getMeta, replaceLibrary, setMeta } from '@/db';
import { guidNumber, libraryIndex, type LibraryIndexRow } from '@/pure';

const LAST_KEY = 'myLibraryAt';
const DAY = 24 * 3600 * 1000;
const PAGE = 1000;
const MAX_PAGES = 100;

/** Pages until a short page; null if any page failed (so nothing is replaced). */
async function readAll<T>(url: (start: number) => string, headers: Record<string, string>, pick: (j: unknown) => T[]): Promise<T[] | null> {
  const out: T[] = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    try {
      const res = await fetch(url(p * PAGE), { headers, signal: AbortSignal.timeout(30000) });
      if (!res.ok) return null;
      const items = pick(await res.json());
      out.push(...items);
      if (items.length < PAGE) return out;
    } catch {
      return null;
    }
  }
  return out;
}

type PlexItem = { ratingKey?: string; grandparentRatingKey?: string; parentIndex?: number; index?: number; Guid?: { id?: string }[] };

async function plexRows(): Promise<Map<string, LibraryIndexRow[]> | null> {
  const { getPlexToken, plexClientId } = await import('@/plex-sync');
  const token = await getPlexToken();
  if (!token) return null;
  const plex = await import('@/plex');
  const clientId = plexClientId();
  const { servers } = await plex.findServers(clientId, token);
  const out = new Map<string, LibraryIndexRow[]>();
  for (const s of servers) {
    if (!s.id) continue;
    const h = plex.headers(clientId, s.token);
    const pick = (j: unknown) => (j as { MediaContainer?: { Metadata?: PlexItem[] } }).MediaContainer?.Metadata ?? [];
    const list = (type: number, guids: boolean) =>
      readAll(
        (start) =>
          `${s.uri}/library/all?type=${type}${guids ? '&includeGuids=1' : ''}` +
          `&X-Plex-Container-Start=${start}&X-Plex-Container-Size=${PAGE}`,
        h,
        pick,
      );
    const [films, shows, eps] = [await list(1, true), await list(2, true), await list(4, false)];
    if (!films || !shows || !eps) continue;
    const source = `plex:${s.id}`;
    out.set(
      source,
      libraryIndex(
        source,
        films.filter((f) => f.ratingKey).map((f) => ({ item: f.ratingKey!, tmdb: guidNumber(f.Guid, 'tmdb') })),
        shows.filter((f) => f.ratingKey).map((f) => ({ item: f.ratingKey!, tvdb: guidNumber(f.Guid, 'tvdb') })),
        eps
          .filter((e) => e.ratingKey && e.grandparentRatingKey && e.parentIndex != null && e.index != null)
          .map((e) => ({ show: e.grandparentRatingKey!, season: e.parentIndex!, episode: e.index!, item: e.ratingKey! })),
      ),
    );
  }
  return out;
}

type JfItem = { Id?: string; SeriesId?: string; ParentIndexNumber?: number; IndexNumber?: number; ProviderIds?: Record<string, string | undefined> };

async function jellyfinRows(): Promise<LibraryIndexRow[] | null> {
  const { getJellyfinSession, jellyfinDeviceId } = await import('@/jellyfin-sync');
  const s = await getJellyfinSession();
  if (!s) return null;
  const { auth } = await import('@/jellyfin');
  const h = auth(jellyfinDeviceId(), s.token);
  const pick = (j: unknown) => (j as { Items?: JfItem[] }).Items ?? [];
  const list = (type: string, fields: string) =>
    readAll(
      (start) =>
        `${s.server}/Users/${encodeURIComponent(s.userId)}/Items?IncludeItemTypes=${type}&Recursive=true` +
        `&Fields=${fields}&StartIndex=${start}&Limit=${PAGE}`,
      h,
      pick,
    );
  const [films, shows, eps] = [
    await list('Movie', 'ProviderIds'),
    await list('Series', 'ProviderIds'),
    await list('Episode', 'ParentIndexNumber,IndexNumber,SeriesId'),
  ];
  if (!films || !shows || !eps) return null;
  return libraryIndex(
    'jellyfin',
    films.filter((f) => f.Id).map((f) => ({ item: f.Id!, tmdb: guidNumber(f.ProviderIds, 'tmdb') })),
    shows.filter((f) => f.Id).map((f) => ({ item: f.Id!, tvdb: guidNumber(f.ProviderIds, 'tvdb') })),
    eps
      .filter((e) => e.Id && e.SeriesId && e.ParentIndexNumber != null && e.IndexNumber != null)
      .map((e) => ({ show: e.SeriesId!, season: e.ParentIndexNumber!, episode: e.IndexNumber!, item: e.Id! })),
  );
}

/** Once a day unless forced (Plex / Jellyfin screen's Sync). Never throws. */
export async function refreshMyLibrary(force = false): Promise<void> {
  if (!force && Date.now() - Number(getMeta(LAST_KEY) ?? 0) < DAY) return;
  try {
    const plex = await plexRows();
    for (const [source, rows] of plex ?? []) replaceLibrary(source, rows);
    const jf = await jellyfinRows();
    if (jf) replaceLibrary('jellyfin', jf);
    setMeta(LAST_KEY, String(Date.now()));
  } catch {
    // Next launch tries again; the old index stands meanwhile.
  }
}

/** On disconnect, so a removed server stops claiming titles. */
export function forgetMyLibrary(source: 'plex:' | 'jellyfin'): void {
  clearLibrary(source);
}
