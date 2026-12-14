import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Platform } from 'react-native';

import { getLibraryShows, getMeta, setMeta } from '@/db';
import { showMeta } from '@/metadata';

/*
 * THE PICTURES expo-image KEPT ON DISK, and how a person gets the space back
 * (Ans, 14 Dec). Every poster and episode still is saved on first sight. On
 * iOS nothing capped that: SDWebImage deletes files a week old and has no size
 * limit by default, so a long show browsed season by season grew the app by
 * hundreds of MB inside the week, and iOS has no "clear cache" of its own.
 *
 * Three answers, smallest first:
 *   1. a 200 MB cap on iOS (Android's Glide already caps itself at 250 MB);
 *   2. "keep pictures for" N days (presets or typed), swept at launch;
 *   3. clearing everything, or one show's pictures, Telegram-style.
 *
 * The folders are the libraries' own defaults. If either ever moves, sizes
 * read 0 and the sweep finds nothing, but Clear still works, because it goes
 * through expo-image rather than through this path.
 */
/** The size cap for every choice but Forever. Glide's own 250 MB cap is lifted
 *  by patches/expo-image (it is fixed at startup and could not honour Forever),
 *  so on Android the sweep enforces it instead. */
const CAP_BYTES = Platform.OS === 'ios' ? 200 * 1024 * 1024 : 250 * 1024 * 1024;
const KEEP_KEY = 'imageKeepDays';
/** Presets; any whole number of days from 1 to MAX_KEEP can also be typed.
 *  Longer than a week works on iOS only because patches/expo-image turns off
 *  SDWebImage's own one-week expiry (see initImageCache). */
/** 0 = forever: nothing is deleted by age or by size (Mahmood, 14 Dec). */
export const FOREVER = 0;
export const KEEP_CHOICES = [1, 3, 7, 30, 180, FOREVER] as const;
export const MAX_KEEP = 3650;
const DEFAULT_KEEP = 7;

/** A typed value, or null when it is not a whole number in range. */
export function parseKeepDays(v: string): number | null {
  const n = Number(v.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX_KEEP ? n : null;
}

const folder = () =>
  new Directory(Paths.cache, Platform.OS === 'ios' ? 'com.hackemist.SDImageCache' : 'image_manager_disk_cache');

/** Bytes on disk, or null when it cannot be read. */
export function imageCacheBytes(): number | null {
  try {
    const d = folder();
    return d.exists ? d.size : 0;
  } catch {
    return null;
  }
}

/** Library, watches and ratings are untouched; pictures re-download when seen. */
export async function clearImageCache(): Promise<void> {
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
}

export function keepDays(): number {
  const v = getMeta(KEEP_KEY) ?? '';
  return v === String(FOREVER) ? FOREVER : (parseKeepDays(v) ?? DEFAULT_KEEP);
}

export function setKeepDays(days: number): void {
  setMeta(KEEP_KEY, String(days));
  initImageCache();
  sweepOldImages();
}

/** Every file of the cache, however deep (SDWebImage nests one folder). */
function files(d: Directory): File[] {
  return d.list().flatMap((e) => (e instanceof Directory ? files(e) : [e]));
}

/**
 * Deletes pictures older than the chosen age. Safe behind the libraries' backs:
 * both treat a missing file as a miss and download it again. Glide's journal is
 * skipped by name, since deleting it would empty its whole index.
 */
export function sweepOldImages(): number {
  const days = keepDays();
  if (days === FOREVER) return 0;
  const cutoff = Date.now() - days * 864e5;
  let freed = 0;
  try {
    const d = folder();
    if (!d.exists) return 0;
    const kept: File[] = [];
    for (const f of files(d)) {
      if (f.name.startsWith('journal')) continue;
      const at = f.modificationTime;
      if (at != null && at < cutoff) {
        freed += f.size;
        f.delete();
      } else kept.push(f);
    }
    // Android only (iOS caps itself): oldest first until under the cap.
    if (Platform.OS === 'android') {
      let total = kept.reduce((n, f) => n + f.size, 0);
      kept.sort((a, b) => (a.modificationTime ?? 0) - (b.modificationTime ?? 0));
      for (const f of kept) {
        if (total <= CAP_BYTES) break;
        total -= f.size;
        freed += f.size;
        f.delete();
      }
    }
  } catch {
    // a file vanished mid-walk, or the folder is unreadable: next launch tries again
  }
  return freed;
}

/** Called at launch, before any picture loads, and again when the choice
 *  changes. The sweep is separate and deferred: it walks thousands of files. */
export function initImageCache(): void {
  // maxDiskAge -1 = never expire by age: our sweep decides instead (the field
  // exists only through patches/expo-image, hence the cast). maxDiskSize 0 is
  // SDWebImage's "no limit", for Forever.
  if (Platform.OS === 'ios')
    Image.configureCache({
      maxDiskSize: keepDays() === FOREVER ? 0 : CAP_BYTES,
      maxDiskAge: -1,
    } as Parameters<typeof Image.configureCache>[0]);
}

/** Every picture URL a show can draw: its poster plus anything in its metadata
 *  (backdrop, episode stills, cast photos). */
function showUrls(tvdbId: number, poster: string | null): string[] {
  const out = new Set<string>();
  if (poster?.startsWith('http')) out.add(poster);
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if (v.startsWith('http')) out.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(showMeta(tvdbId));
  return [...out];
}

async function cachedFiles(urls: string[]): Promise<File[]> {
  const paths = await Promise.all(urls.map((u) => Image.getCachePathAsync(u).catch(() => null)));
  return paths.flatMap((p) => {
    if (!p) return [];
    const f = new File(p.startsWith('file://') ? p : `file://${p}`);
    return f.exists ? [f] : [];
  });
}

export type ShowImages = { tvdbId: number; name: string; posterUrl: string | null; bytes: number };

/** The library's shows that have pictures on disk, biggest first. */
export async function imagesByShow(): Promise<ShowImages[]> {
  const out: ShowImages[] = [];
  for (const s of getLibraryShows()) {
    const fs = await cachedFiles(showUrls(s.tvdbId, s.posterUrl));
    const bytes = fs.reduce((n, f) => n + f.size, 0);
    if (bytes > 0) out.push({ ...s, bytes });
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}

/** Deletes one show's pictures; they come back the next time it is opened. */
export async function clearShowImages(tvdbId: number, poster: string | null): Promise<void> {
  for (const f of await cachedFiles(showUrls(tvdbId, poster))) {
    try {
      f.delete();
    } catch {
      // already gone
    }
  }
  await Image.clearMemoryCache();
}

/** "312 MB", "0.4 MB" — one decimal under 10, in the reader's own digits. */
export function formatMB(bytes: number, tag: string): string {
  const mb = bytes / 1048576;
  return `${mb.toLocaleString(tag, { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}
