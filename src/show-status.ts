/**
 * Shared show progress/status logic — TV Time color semantics:
 * yellow = watching · green = caught up on a running show ·
 * purple = completed an ended show.
 */
import type { ShowProgress } from '@/db';
import { metaFillRunning } from '@/meta-fill';
import { showMeta } from '@/metadata';
import { colors } from '@/theme';

/** Episodes that have actually aired — announced/future episodes must never
 * count against the viewer, or caught-up shows look forever unfinished.
 * Specials (season 0) are excluded, like the real app. */
export function airedTotalOf(tvdbId: number): number | null {
  const m = showMeta(tvdbId);
  if (!m) return null;
  const keys = Object.keys(m.episodes);
  if (keys.length === 0) return m.totalEpisodes || null;
  const today = new Date().toISOString().slice(0, 10);
  let aired = 0;
  for (const k of keys) {
    if (k.startsWith('0-')) continue;
    const air = m.episodes[k]?.air;
    if (!air || air <= today) aired++;
  }
  return aired || m.totalEpisodes || null;
}

/** Truly over: ended or cancelled with nothing announced still to air. A show
 *  between seasons is caught up, never finished. */
export function showIsOver(tvdbId: number): boolean {
  const m = showMeta(tvdbId);
  const ended = m?.status === 'Ended' || m?.status === 'Canceled';
  return ended && (m?.totalEpisodes ?? 0) <= (airedTotalOf(tvdbId) ?? 0);
}

/**
 * THE ONE "HOW MUCH IS LEFT" RULE: specials are left out on BOTH sides.
 *
 * Every total (`airedTotalOf`, `totalEpisodes`) already ignores season 0, so
 * unwatched specials never hold a show back. Watched specials must not count
 * either, or three specials stand in for three missing episodes and a show
 * reads finished with a gap in it. They still count as watches everywhere
 * else — hours, history, the heatmap.
 */
export function regularSeen(sp: Pick<ShowProgress, 'watched' | 'episodesSeen' | 'specials'>): number {
  return Math.max(Math.max(sp.watched, sp.episodesSeen) - sp.specials, 0);
}

/** Aired regular episodes not yet watched; null without metadata. */
export function episodesLeft(sp: ShowProgress): number | null {
  const total = airedTotalOf(sp.tvdbId);
  return total ? Math.max(total - regularSeen(sp), 0) : null;
}

/** Every aired regular episode watched — whatever specials are left. */
export function caughtUp(sp: ShowProgress): boolean {
  return episodesLeft(sp) === 0;
}

export type ShowState = 'notStarted' | 'watching' | 'upToDate' | 'finished' | 'stopped';

/** The show's status, as the filters, the profile and the bars all mean it. */
export function showState(sp: ShowProgress): ShowState {
  if (sp.finished) return 'finished'; // user manually marked complete
  if (sp.archived) return 'stopped';
  if (Math.max(sp.watched, sp.episodesSeen) === 0) return 'notStarted';
  if (caughtUp(sp)) return showIsOver(sp.tvdbId) ? 'finished' : 'upToDate';
  return 'watching';
}

/** The actual next episode, respecting season structure when we know it.
 * null = caught up (nothing left); 'unknown' = no metadata yet, structure
 * unverifiable — never invent episodes off it. Specials are never next:
 * `nextSeason` starts at 1 or later (see getShowProgress). */
export function nextEpisodeOf(sp: ShowProgress): { season: number; episode: number } | null | 'unknown' {
  const m = showMeta(sp.tvdbId);
  if (!m) return 'unknown';
  const today = new Date().toISOString().slice(0, 10);
  let s = sp.nextSeason;
  let e = sp.nextEpisode;
  for (;;) {
    const count = m.seasons[String(s)]?.count ?? 0;
    if (e <= count) {
      // the next episode exists but hasn't aired — that's Upcoming's job,
      // not the watch list's.
      //
      // NO AIR DATE COUNTS AS NOT AIRED. TheTVDB lists a season the moment it
      // is announced, with its episodes carrying no date yet, so `em` existed,
      // `em.air` was null, this guard was skipped and a finished show was told
      // to watch S04E01 of a season that does not exist (reported on Foundation
      // by two testers). An episode nobody can watch is never the next one, and
      // that is the same standard as the verification guard below: suggest only
      // what we can verify.
      const em = m.episodes[`${s}-${e}`];
      if (!em?.air || em.air > today) return null;
      return { season: s, episode: e };
    }
    const later = Object.keys(m.seasons)
      .map(Number)
      .filter((n) => n > s)
      .sort((a, b) => a - b);
    if (later.length === 0) return null;
    s = later[0];
    e = 1;
  }
}

/** overall show progress 0..1 — aired totals from metadata where available */
export function progressOf(sp: ShowProgress): number {
  if (sp.finished) return 1; // user manually marked it complete
  const seen = regularSeen(sp);
  const total = airedTotalOf(sp.tvdbId);
  if (total && total > 0) return Math.min(seen / total, 1);
  // Still being fetched: an empty bar, not a guess that draws a finished show
  // as part-watched. It fills when the data lands.
  if (seen === 0 || metaFillRunning()) return 0;
  return Math.min(seen / (seen + 15), 0.95);
}

/** bar color by status */
export function progressColorOf(sp: ShowProgress): string {
  if (sp.finished) return colors.status.finished; // user manually marked it complete
  if (caughtUp(sp)) {
    // purple only when the show is truly over — a show between seasons or
    // with announced unaired episodes is still "caught up" green, like the
    // real app (inProduction alone flips false while awaiting renewal)
    return showIsOver(sp.tvdbId) ? colors.status.finished : colors.green;
  }
  /*
   * WATCHING — the brand, never `colors.yellow`. That token becomes INK in the
   * light theme so filled controls read black-on-white; a poster's progress
   * bar is a surface reporting a status, and ink turns every show still being
   * watched into a black stripe. This one function paints the bar on every
   * poster in the app — Watch Next, All shows, the profile shelves — so it was
   * the one place the mistake showed up everywhere at once.
   */
  return colors.brand;
}
