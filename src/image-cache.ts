import { Directory, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Platform } from 'react-native';

/*
 * THE PICTURES expo-image KEPT ON DISK, and the one button that gives the space
 * back (Ans, 14 Dec). Every poster and episode still is saved to disk on first
 * sight, and nothing ever deletes them: a long show browsed season by season
 * grows the app by hundreds of MB, and iOS has no "clear cache" of its own, so
 * the only way out was offloading the whole app.
 *
 * The folders are the libraries' own defaults — SDWebImage on iOS, Glide on
 * Android. If either ever moves, the size reads 0 and Clear still works,
 * because clearing goes through expo-image, not through this path.
 */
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
