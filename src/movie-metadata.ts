/** Bundled movie metadata fetched from TMDB (scripts/fetch-movie-metadata.py). */
import type { WatchKind } from '@/pure';

export type MovieCast = { name: string | null; character: string | null; photo: string | null };
/** `kind` only on a live fetch: the bundle never recorded one. */
export type MovieProvider = { name: string | null; logo: string | null; kind?: WatchKind };
export type MovieMeta = {
  runtime: number | null;
  genres: string[];
  release: string | null;
  overview: string | null;
  rating: number;
  votes: number;
  backdrop: string | null;
  cast: MovieCast[];
  providers: MovieProvider[];
};

// require + cast keeps tsc from inferring a giant literal type for the JSON.
// Required on first lookup, not at import (18 Dec): half a megabyte that every
// launch built because stats and filters import this module.
let metadata: Record<string, MovieMeta> | null = null;

export function movieMeta(tmdbId: number | null | undefined): MovieMeta | undefined {
  if (tmdbId == null) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  metadata ??= require('@/data/movie-metadata.json') as Record<string, MovieMeta>;
  return metadata[String(tmdbId)];
}
