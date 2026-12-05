/**
 * Publishing the profile: how much has been watched, and what.
 *
 * WHAT THIS CHANGED. Until this existed the server held comments, ratings and
 * lists, and the app told users their watch history never left the phone. It
 * now leaves, in summary: two totals, and which shows and films are followed or
 * favourited. That is what another person's profile shows
 * (design/referance/51-user-profile-sarah.png) and there is no way to draw it
 * from nothing.
 *
 * WHAT STILL DOES NOT LEAVE. There is no per-episode record anywhere on the
 * server — no dates, no order, no "watched S4E12 at 23:40 on Tuesday". The
 * difference matters: a total says how much somebody watches, a history says
 * when they were home. Only the first is published.
 *
 * IT IS A REPLACEMENT, NOT AN APPEND. Each run sends the whole shelf for one
 * kind and the server deletes what was there — so a show removed from the
 * library disappears from the profile, which an append could never do.
 *
 * NOTHING HERE THROWS. Like every other sync in this app it resolves with what
 * it managed; a profile shelf that is a day stale is not worth a crash, or an
 * error a user cannot act on.
 */
import { ApiError, api, notePublishState, type ApiErrorCode } from '@/api';
import { getHandle, getProfileId, getToken, isJoined } from '@/community-session';
import { deviceId } from '@/device-id';
import {
  getFavoriteMovies,
  getCustomLists,
  getFavoriteShows,
  getMeta,
  getMovieTotals,
  getMovies,
  getShowProgress,
  getTotals,
  libraryOwner,
  setMeta,
} from '@/db';
import { isPlus, publishCap } from '@/plus';
import {
  libraryLooksSmaller,
  parsePublishHold,
  PUBLISH_CHUNK,
  publishChunks,
  publishHoldValue,
  PROFILE_FAVOURITE_LIMIT,
  PROFILE_LIST_LIMIT,
  publishableStats,
  recencyRank,
  slug,
  sortLists,
  titlesForPublish,
  withinPublishCap,
  type LocalTitle,
  type PublishedTitle,
  type PublishHoldReason,
  SIMPLE_VIEW_KEY,
} from '@/pure';

/**
 * WHAT THIS PROFILE HAS ALREADY PUT ON THE SERVER — the grandfather set.
 *
 * Publishing REPLACES, so a cap that only counted would be a delete: the day a
 * subscription lapses, thirty published lists would come off a public profile
 * in a background sync nobody asked for. Instead every key already sent keeps
 * being sent, for ever, and the cap only decides which NEW ones may join it.
 * See `withinPublishCap`.
 *
 * Written after a clean publish, and only then — a run that half-failed must
 * not be able to shrink the set it is meant to protect. Cleared with the rest
 * of the community's state on sign-out, so the next account starts from its own
 * empty set rather than inheriting somebody else's grandfathering.
 */
const PUBLISHED_KEYS_KEY = 'communityPublishedKeys';

type PublishedKeys = { lists: string[]; favShows: string[]; favMovies: string[] };
const NO_KEYS: PublishedKeys = { lists: [], favShows: [], favMovies: [] };

function publishedKeys(): PublishedKeys {
  try {
    const raw = JSON.parse(getMeta(PUBLISHED_KEYS_KEY) ?? 'null') as Partial<PublishedKeys> | null;
    if (raw == null) return NO_KEYS;
    return {
      lists: Array.isArray(raw.lists) ? raw.lists : [],
      favShows: Array.isArray(raw.favShows) ? raw.favShows : [],
      favMovies: Array.isArray(raw.favMovies) ? raw.favMovies : [],
    };
  } catch {
    return NO_KEYS;
  }
}

/**
 * THE SHELVES, BUILT FROM THE SAME READS THE PROFILE TAB RENDERS.
 *
 * They used to come from `getPublishableShows`/`getPublishableMovies`, which
 * sorted alphabetically and included every show whether or not it had ever
 * been watched. The tab shows something else entirely — most recently watched
 * first, and only titles with a date — so a public profile listed different
 * titles in a different order from the owner's own screen. Two queries for one
 * shelf is how that happens, and the fix is to have one.
 *
 * `rank` orders the main rail — derived from when the title was watched, not
 * its position, since 2.5.4 (`recencyRank`). `favRank` is the position among the
 * favourites, which is the owner's drag order and NOT the same sequence — so a
 * hearted show that has never been watched carries a favRank and no rank, and
 * appears on the favourites shelf only, exactly as it does on the tab.
 */
/**
 * The favourites this profile may publish: the owner's drag order, capped for a
 * free account, uncapped for Plus, and never dropping one already published.
 *
 * A favourite past the cap is still a favourite on the device. It simply is not
 * one of the twenty this profile shows.
 */
function cappedFavouriteShows(): ReturnType<typeof getFavoriteShows> {
  return withinPublishCap(
    getFavoriteShows(),
    (f) => String(f.tvdbId),
    publishedKeys().favShows,
    publishCap(PROFILE_FAVOURITE_LIMIT),
  );
}

function cappedFavouriteMovies(): ReturnType<typeof getFavoriteMovies> {
  return withinPublishCap(
    getFavoriteMovies(),
    (f) => f.name,
    publishedKeys().favMovies,
    publishCap(PROFILE_FAVOURITE_LIMIT),
  );
}

function shelfShows(): LocalTitle[] {
  // Byte for byte the tab's `recentShows` — see app/(tabs)/profile/index.tsx.
  const recent = getShowProgress()
    .filter((sp) => (sp.lastWatchedAt ?? sp.addedAt) != null)
    .sort(
      (a, b) =>
        (b.lastWatchedAt ?? '').localeCompare(a.lastWatchedAt ?? '') ||
        Math.max(b.watched, b.episodesSeen) - Math.max(a.watched, a.episodesSeen),
    );
  // The owner's drag order decides which survive the cap — see
  // PROFILE_FAVOURITE_LIMIT. A favourite past it is still a favourite on
  // the device; it simply is not one of the twenty this profile shows. Plus
  // lifts the cap, and anything already published stays whatever the cap says.
  const favourites = cappedFavouriteShows();
  const favRank = new Map(favourites.map((f, i) => [f.tvdbId, i]));

  const out: LocalTitle[] = recent.map((sp) => ({
    name: sp.name,
    poster: sp.posterUrl,
    favourite: favRank.has(sp.tvdbId),
    // WHEN, not WHERE: the same order as `recent`, but one watch changes one
    // rank — see `recencyRank`.
    rank: recencyRank(sp.lastWatchedAt, Math.max(sp.watched, sp.episodesSeen)),
    favRank: favRank.get(sp.tvdbId) ?? null,
    tvdbId: sp.tvdbId,
  }));

  // A favourite that is not on the main rail still belongs on the favourites
  // one. The tab's two rows are drawn from two reads and do not have to agree
  // about membership; neither do these.
  const onRail = new Set(recent.map((sp) => sp.tvdbId));
  for (const [i, f] of favourites.entries()) {
    if (onRail.has(f.tvdbId)) continue;
    out.push({ name: f.name, poster: f.posterUrl, favourite: true, rank: null, favRank: i, tvdbId: f.tvdbId });
  }
  return out;
}

function shelfMovies(): LocalTitle[] {
  // The tab's `recentMovies`: watched only, newest first — `getMovies()`
  // already orders by watchedAt DESC.
  const watched = getMovies().filter((m) => m.watchedAt != null);
  const favourites = cappedFavouriteMovies();
  const favRank = new Map(favourites.map((f, i) => [f.name, i]));

  const out: LocalTitle[] = watched.map((m) => ({
    name: m.name,
    poster: m.poster,
    favourite: favRank.has(m.name),
    rank: recencyRank(m.watchedAt),
    favRank: favRank.get(m.name) ?? null,
    year: m.year,
  }));

  const onRail = new Set(watched.map((m) => m.name));
  for (const [i, f] of favourites.entries()) {
    if (onRail.has(f.name)) continue;
    out.push({ name: f.name, poster: f.poster, favourite: true, rank: null, favRank: i });
  }
  return out;
}

/**
 * MY SIDE OF "COMPARE WITH THE PEOPLE YOU FOLLOW", keyed exactly as my shelf
 * is published, so a show on their shelf and the same show in my library are
 * the same string. Uncapped: this never leaves the phone — the comparison is
 * done here, against what the other person already publishes.
 */
export function ownShelfKeys(): { shows: string[]; movies: string[] } {
  return {
    shows: titlesForPublish(shelfShows(), 'show').map((x) => x.target_key),
    movies: titlesForPublish(shelfMovies(), 'movie').map((x) => x.target_key),
  };
}

/**
 * Trim to what one request carries, without ever dropping a favourite.
 *
 * The cap has to fall somewhere and it must not fall on a title the owner
 * explicitly hearted — that is the one part of a shelf they chose deliberately.
 * So favourites are kept whatever their rank, the rest fill the remaining room
 * in rank order, and the survivors are put back into rank order before they go:
 * sorting to truncate must not become the order the shelf is published in,
 * which is the bug the `favourite DESC` sort used to be.
 */
function capped(titles: readonly PublishedTitle[], limit: number): PublishedTitle[] {
  if (titles.length <= limit) return [...titles];
  const byRank = (a: PublishedTitle, b: PublishedTitle) =>
    (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER);
  const favourites = titles.filter((t) => t.favourite);
  const rest = titles.filter((t) => !t.favourite).sort(byRank);
  return [...favourites, ...rest.slice(0, Math.max(0, limit - favourites.length))].sort(byRank);
}

/** `PUBLISH_MAX_TITLES` on the server. Both it and the splitter live in
 *  `pure.ts`, which is the half of this file a test can reach. */
export { PUBLISH_CHUNK, publishChunks } from '@/pure';

/**
 * THE LONGEST SHELF A PROFILE MAY HAVE — `PLUS_MAX_TITLES` on the server.
 *
 * Mirrored so the phone does not send chunks it knows will be refused. The
 * server counts for itself; this only saves the round trips.
 */
export const PLUS_SHELF_MAX = 5000;

/** Why the last publish did or did not send — see `notePublishState`. Kept in
 *  meta so the first request of a launch already carries yesterday's answer. */
const PUBLISH_STATE_KEY = 'communityPublishState';
try {
  notePublishState(getMeta(PUBLISH_STATE_KEY) ?? '');
} catch {
  // No answer yet is an answer the dashboard already shows.
}
function noteState(code: string): void {
  notePublishState(code);
  try {
    setMeta(PUBLISH_STATE_KEY, code);
  } catch {
    // Diagnostic only.
  }
}

export type PublishResult = {
  shows: number;
  movies: number;
  lists: number;
  error: ApiErrorCode | null;
  /** Held back — by the first-publish check, or because another of the
   *  person's phones publishes this profile; the person decides, not a timer.
   *  See `publishHeld`. */
  held?: true;
};

/**
 * THE FIRST PUBLISH FROM A PHONE IS CHECKED; EVERY ONE AFTER IS TRUSTED.
 *
 * `communityPublishedFrom` is the profile this phone has published to before.
 * Until it matches, the phone has never spoken for this profile, and a second
 * phone that started fresh would otherwise replace years of shelves with one
 * episode (see `libraryLooksSmaller`). One read, once per phone per account.
 *
 * `communityPublishHold` remembers WHY this phone is holding back, so the
 * minute timer does not ask the server again — see `PublishHoldReason`:
 * 'smaller' from the check above, 'other_device' from the server answering
 * that another of the person's phones publishes this profile (backend 0052:
 * a free account on two phones holds two libraries, and publishing replaces,
 * so without one publisher the profile flipped between them). Either way it
 * is the person's decision from then on — restore, import, or
 * `releasePublishHold()` — never a timer's.
 *
 * `communityPublishClaim` is the one-shot "this phone is the main one now":
 * the next publish carries `claim: true` and the server hands it the profile
 * whichever phone held it. Set by "Use this phone's library" / "Make this
 * phone main" and by a restore; cleared once the publish that carried it
 * lands, so a claim is made once and not on every run for ever.
 */
const PUBLISHED_FROM_KEY = 'communityPublishedFrom';
const PUBLISH_HOLD_KEY = 'communityPublishHold';
const PUBLISH_CLAIM_KEY = 'communityPublishClaim';

/** Why this phone is holding its library back from the profile, or null. */
export function publishHeld(): PublishHoldReason | null {
  return parsePublishHold(getMeta(PUBLISH_HOLD_KEY), getProfileId());
}

/** "Use this phone's library" / "Make this phone main": publish it over the
 *  profile, take publishing from whichever phone had it, and never ask again. */
export function releasePublishHold(): void {
  const id = getProfileId();
  if (!id) return;
  setMeta(PUBLISHED_FROM_KEY, id);
  setMeta(PUBLISH_HOLD_KEY, '');
  setMeta(PUBLISH_CLAIM_KEY, '1');
  void publishIfChanged();
}

/**
 * A BACKUP WAS JUST RESTORED HERE, so this is the person's main phone now,
 * whatever another phone sent before: the next publish claims the profile.
 *
 * A hold from before the restore is stale — the library it was about is gone
 * — so it goes; the first-publish check still runs, because a month-old
 * backup can be smaller than the profile and that question is its to ask.
 * No profile id is needed: a restore on the welcome screen comes before the
 * sign-in, and the flag simply waits for the first publish after it.
 */
export function libraryRestored(): void {
  setMeta(PUBLISH_CLAIM_KEY, '1');
  setMeta(PUBLISH_HOLD_KEY, '');
}

/** The server's `not_publisher`: hold, say so, and let the Profile tab ask.
 *  Inside a catch, so it must not throw itself — see "NOTHING HERE THROWS". */
function heldByOtherPhone(out: PublishResult): PublishResult {
  try {
    const id = getProfileId();
    if (id) setMeta(PUBLISH_HOLD_KEY, publishHoldValue(id, 'other_device'));
  } catch {
    // An unwritable hold costs one more 409 on the next run, not correctness.
  }
  noteState('other_device');
  return { ...out, held: true };
}

/** null = go ahead; otherwise the state to report and stop. */
async function firstPublishCheck(token: string): Promise<'held' | 'check_failed' | null> {
  const id = getProfileId();
  const handle = getHandle();
  if (!id || !handle || getMeta(PUBLISHED_FROM_KEY) === id) return null;
  if (publishHeld() === 'smaller') return 'held';
  try {
    const res = await api<{ stats: { episodes_watched: number; movies_count: number } | null }>(
      `/v1/profiles/${encodeURIComponent(handle)}/published`,
      { token },
    );
    const mine = { episodes: getTotals().episodes, movies: getMovieTotals().watched };
    if (!libraryLooksSmaller(mine, res.stats)) return null;
    setMeta(PUBLISH_HOLD_KEY, publishHoldValue(id, 'smaller'));
    return 'held';
  } catch {
    // Not knowing is not permission: try again on the next run.
    return 'check_failed';
  }
}

/**
 * Send both shelves and the totals.
 *
 * NEVER FOR THE DEMO LIBRARY. Its shows and films belong to a persona, and
 * publishing them under a real account would put somebody else's taste on a
 * real person's profile — the same rule the comment seeder follows.
 *
 * THE CAP IS A TRUNCATION AND IT IS DELIBERATE. A library of two thousand films
 * publishes its first 250 — the shelf on the design shows about six — and the
 * totals still count everything, so the numbers stay honest even when the
 * shelves are partial. Favourites are ordered first by the readers, so the cap
 * never eats a title somebody chose to highlight.
 */
export async function publishProfile(): Promise<PublishResult> {
  const out: PublishResult = { shows: 0, movies: 0, lists: 0, error: null };
  if (!isJoined()) return { ...out, error: 'unauthenticated' };
  // 'seed' is the bundled demo library: its shows and films belong to a
  // persona, and publishing them would put somebody else's taste on a real
  // person's profile. A 'fresh' library is the user's own from the first tap.
  if (libraryOwner() === 'seed') {
    noteState('seed');
    return out;
  }

  /**
   * AN EMPTY LIBRARY NEVER REPLACES A FULL PROFILE.
   *
   * Publishing REPLACES: the shelves and lists sent become the whole truth. A
   * phone that has just been reinstalled and signed in — before its backup is
   * restored — holds nothing, and publishing that would delete a profile's
   * entire history. It happened tonight and was survived only by luck.
   *
   * "I have watched nothing" and "I have not restored yet" are indistinguishable
   * from here, and one of them is recoverable. So nothing is sent until there is
   * something to send; the first real watch publishes everything.
   */
  if (getTotals().episodes === 0 && getMovieTotals().watched === 0) {
    noteState('empty');
    return out;
  }

  /*
   * ANOTHER OF THE PERSON'S PHONES PUBLISHES THIS PROFILE, and the server said
   * so last time (backend 0052). Nothing is asked again — the minute timer
   * would otherwise be a 409 a minute — until the person decides on the
   * Profile tab, or Plus arrives: with sync both libraries are one library,
   * the server stops enforcing, and the hold has nothing left to protect.
   * Checked before the token is even read, so a held phone costs no I/O.
   */
  if (publishHeld() === 'other_device') {
    if (!isPlus()) {
      noteState('other_device');
      return { ...out, held: true };
    }
    setMeta(PUBLISH_HOLD_KEY, '');
  }

  let token: string | null = null;
  try {
    token = await getToken();
  } catch {
    token = null;
  }
  if (!token) {
    noteState('no_token');
    return { ...out, error: 'unauthenticated' };
  }

  const check = await firstPublishCheck(token);
  if (check) {
    noteState(check);
    return check === 'held' ? { ...out, held: true } : { ...out, error: 'unknown' };
  }

  let stats: ReturnType<typeof publishableStats>;
  let shows: PublishedTitle[];
  let movies: PublishedTitle[];
  try {
    const t = getTotals();
    const m = getMovieTotals();
    stats = publishableStats({
      episodes: t.episodes,
      showMinutes: t.minutes,
      movieMinutes: m.minutes,
      // The whole library, not the capped shelf below — see `publishableStats`.
      shows: t.shows,
      movies: m.watched,
    });
    // Simple view: the server keeps the numbers from everybody else and the
    // public profile shows a lock instead (0065).
    if (getMeta(SIMPLE_VIEW_KEY) === '1') stats = { ...stats, simple_view: true };
    /*
     * ONE CHUNK FREE, THE WHOLE SHELF ON PLUS.
     *
     * 250 was never a decision about how long a shelf may be -- it is the most
     * titles that fit in one request, and one request was the whole protocol,
     * so it became the cap by default. A member with 900 shows published their
     * 250 most recently watched and the rest existed nowhere.
     *
     * The order is untouched either way: most recently watched first, byte for
     * byte the Profile tab. Chunking splits that sequence, it does not reorder
     * it -- chunk two continues where chunk one stopped.
     */
    const shelfLimit = isPlus() ? PLUS_SHELF_MAX : PUBLISH_CHUNK;
    shows = capped(titlesForPublish(shelfShows(), 'show'), shelfLimit);
    movies = capped(titlesForPublish(shelfMovies(), 'movie'), shelfLimit);
  } catch {
    noteState('build_failed');
    return { ...out, error: 'unknown' };
  }

  // WHICH PHONE THIS IS, so the server can keep a free profile to one phone —
  // the same random name the sync relay uses, nothing about the hardware —
  // and whether this one is taking the profile over (see `libraryRestored`).
  const device = deviceId();
  const claim = getMeta(PUBLISH_CLAIM_KEY) === '1';
  const source = importSource();

  for (const [kind, titles] of [
    ['show', shows],
    ['movie', movies],
  ] as const) {
    try {
      /*
       * THE FIRST CHUNK REPLACES, THE REST APPEND, and the order matters for
       * more than tidiness: if a later chunk arrived first it would be wiped
       * by the replace. So they go one at a time, in sequence, and a failure
       * part-way leaves a short shelf rather than a wrong one.
       *
       * A shelf that fits in one request sends exactly what it always did --
       * no `append`, one call.
       */
      for (const [i, group] of publishChunks(titles).entries()) {
        await api('/v1/me/published', {
          method: 'PUT',
          token,
          body: {
            kind,
            stats,
            titles: group,
            device,
            ...(source ? { import_source: source } : {}),
            ...(claim ? { claim: true } : {}),
            ...(i > 0 ? { append: true } : {}),
            /*
             * DIFF (2.5.4): the server writes only the rows that changed, and
             * the first chunk says what the whole shelf holds so a title
             * removed here is removed there. An older server ignores both and
             * replaces, exactly as before.
             */
            diff: true,
            ...(i === 0 ? { keys: titles.map((t) => t.target_key) } : {}),
          },
        });
      }
      if (kind === 'show') out.shows = titles.length;
      else out.movies = titles.length;
    } catch (e) {
      // ANOTHER PHONE PUBLISHES THIS PROFILE — not a failure to retry, a fact
      // to remember. The other kind and the lists would be refused the same
      // way, so this run ends here; the hold stops every later one locally.
      if (e instanceof ApiError && e.code === 'not_publisher') return heldByOtherPhone(out);
      // The first failure is reported and the second kind is still attempted:
      // one bad shelf should not cost the other, and both are replaced whole on
      // the next run anyway.
      out.error = out.error ?? (e instanceof ApiError ? e.code : 'unknown');
    }
  }
  // LISTS LAST, and never fatal to the shelves. A profile without its lists is
  // a profile missing a band; a profile without its shelves is empty.
  let listNames: string[] = [];
  try {
    const lists = publishableLists();
    listNames = lists.map((l) => l.name);
    await api('/v1/published/lists', { method: 'POST', token, body: { lists, device } });
    out.lists = lists.length;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'not_publisher') return heldByOtherPhone(out);
    out.error = out.error ?? (e instanceof ApiError ? e.code : 'unknown');
  }

  /**
   * RECORD WHAT THE SERVER NOW HOLDS, so the next run can grandfather it.
   *
   * Exactly what was sent, not what the phone holds: a list deleted or hidden
   * since is not on the server any more either — publishing replaced it away —
   * and keeping its name here would grandfather a ghost. Only on a clean run,
   * because a half-failed publish cannot be allowed to SHRINK the set it
   * exists to protect.
   */
  if (!out.error) {
    try {
      const keys: PublishedKeys = {
        lists: listNames,
        favShows: cappedFavouriteShows().map((f) => String(f.tvdbId)),
        favMovies: cappedFavouriteMovies().map((f) => f.name),
      };
      setMeta(PUBLISHED_KEYS_KEY, JSON.stringify(keys));
      setMeta(PUBLISHED_FROM_KEY, getProfileId() ?? '');
      // The claim went up and was honoured; one is enough. Left standing on a
      // half-failed run, so the retry carries it too — a repeat is a no-op.
      if (claim) setMeta(PUBLISH_CLAIM_KEY, '');
    } catch {
      // An unwritable stamp costs a grandfather set, not correctness: the cap
      // then applies as it would to a new account, which is the safe end.
    }
  }

  noteState(out.error ? `error:${out.error}` : 'ok');
  return out;
}

/**
 * The lists this phone is willing to make public.
 *
 * HIDDEN LISTS NEVER LEAVE. The "Hide from profile" switch is honoured here, at
 * the only point where a list could become visible to anybody — not on the
 * server, which would be trusting the wrong end of the connection with somebody
 * else's privacy.
 *
 * Posters ride along: the server has no catalogue and cannot resolve an id to
 * artwork, so a collage drawn without them is a row of name cards.
 */
function publishableLists(): {
  name: string;
  cover_url: string | null;
  items: { target_source: string; target_key: string; title: string; poster: string | null }[];
}[] {
  // PINNED FIRST, THEN CAPPED — the same function the Lists screen orders by,
  // so what the owner arranged is what a visitor scrolls, and a pinned list is
  // inside the ten rather than cut by them.
  const eligible = sortLists(
    getCustomLists().filter((l) => l.hidden !== true),
    'custom',
  );
  return (
    withinPublishCap(
      eligible,
      (l) => l.name,
      publishedKeys().lists,
      // The product cap, well under the transport one below it. Lifted by Plus,
      // and never applied to a list this profile has already published.
      publishCap(PROFILE_LIST_LIMIT),
    )
      // ORDER IS THE ARRAY'S ORDER, which is the order the drag on the Lists
      // screen writes — `setListsOrder` rewrites `customLists` itself, so the
      // publisher needs no sort of its own and a rearrangement reaches the
      // profile through `listsChanged()`.
      .map((l) => ({
        name: l.name,
        // server: `cover_url` ships with the is_plus payload. The column does
        // not exist server-side yet, so this is sent and currently ignored —
        // harmless, and the phones are already sending it on the day it lands.
        cover_url: l.coverUrl ?? null,
        items: (l.items ?? []).slice(0, PUBLISH_MAX_LIST_ITEMS).map((it) => ({
          target_source: it.kind === 'show' ? 'tvdb' : 'title',
          target_key: it.kind === 'show' && it.tvdbId != null ? String(it.tvdbId) : slug(it.name),
          title: it.name,
          poster: it.poster ?? null,
        })),
      }))
  );
}

/** Mirrors the server's cap, so a request is never refused for size. The list
 *  COUNT is capped by PROFILE_LIST_LIMIT long before the server's 50 matters. */
const PUBLISH_MAX_LIST_ITEMS = 200;

/** What the last successful publish covered. Cleared with the rest of the
 *  community's state on sign-out — see `COMMUNITY_SIGN_OUT_META_KEYS`. */
const PUBLISH_FINGERPRINT_KEY = 'communityPublishFingerprint';

/**
 * WHERE THIS LIBRARY CAME FROM (2.4.0): `tvtime`, `letterboxd`, … or `fresh`,
 * for the dashboard's count per source. The importer stamps `importSource`;
 * a library imported before 2.4.0 has no stamp and is answered from what an
 * older version did leave: `importedTvTimeExport` (2.3.2) or TV Time's own
 * `tvtimeUserId` ('0' is an OpenTV backup's "none"), and a library that was
 * started empty says so in `libraryOwner`. Anything else stays unsaid.
 * Read every time rather than stored once: it is three meta reads, and a
 * later import simply wins.
 */
export function importSource(): string | null {
  const stamped = getMeta('importSource');
  if (stamped) return stamped;
  const tvtimeUser = getMeta('tvtimeUserId');
  if (getMeta('importedTvTimeExport') === '1' || (!!tvtimeUser && tvtimeUser !== '0')) return 'tvtime';
  return getMeta('libraryOwner') === 'fresh' ? 'fresh' : null;
}

/**
 * THE SHAPE OF WHAT IS PUBLISHED, bumped by hand when the numbers change
 * meaning — not when the library does.
 *
 * A fingerprint records WHAT the library holds and can never record HOW it was
 * turned into a figure. Revision 1 published minutes divided by sixty, treating
 * two already-converted totals as raw seconds, so a 3,385-episode profile read
 * "1 day". Fixing the arithmetic left every fingerprint identical, so not one
 * client would ever have re-sent: the wrong number was pinned in place by the
 * very mechanism meant to keep it fresh.
 *
 * Revision 3 splits show minutes from film minutes: `minutes_watched` stopped
 * meaning "everything" and started meaning "shows", because a profile draws a
 * card for each and a combined figure cannot be split back apart.
 *
 * Part of the fingerprint, so a bump re-publishes everybody exactly once — the
 * same trick `SEED_REVISION` plays for the archive, and needed here for the
 * same reason.
 */
/**
 * Revision 6 caps the profile: twenty favourites and ten lists, chosen by the
 * owner's drag order. A fingerprint records what the LIBRARY holds, so it
 * cannot notice that the rule for turning it into a shelf changed — without a
 * bump, every profile already on the server would keep its old, uncapped
 * shelves for ever, and only somebody who happened to watch an episode would
 * ever be corrected.
 */
/**
 * Revision 7 sends each list's `cover_url`. A fingerprint records what the
 * LIBRARY holds and cannot notice a new FIELD, so without a bump a phone that
 * had already published would never send the covers it now has — the same trap
 * revision 6 was for, one field along.
 *
 * The caps did NOT need a bump: whether a profile may publish more is decided
 * by `isPlus()`, which is in the fingerprint below, so a purchase republishes
 * on the next launch and a lapse cannot quietly delete anything (see
 * `withinPublishCap`). Nor did the ORDER: lists have always been published in
 * `customLists` order, which is what the drag writes, and `listsChanged()`
 * already publishes a rearrangement immediately.
 */
/**
 * Revision 8 publishes the feelings calendar widget — a new value shape
 * (`(day, feeling)` pairs) that a phone which had already published would
 * otherwise never send. Same trap as 6 and 7.
 */
/**
 * Revision 9: "Watching now" and the Finished count leave specials out of the
 * sums (`showState`), so a show with every episode watched stops being
 * published as in progress. The library's shape did not change, so without a
 * bump no phone would send the corrected widgets.
 */
/**
 * Revision 10 (2.5.4): ranks are `recencyRank`, not positions, and publishes
 * are diffs. Every shelf on the server still holds positional ranks, so each
 * phone sends its shelf once in the new shape; from then on a watch is one
 * row written instead of the whole shelf.
 */
const PUBLISH_REVISION = 10;

/**
 * Publish only when there is something new to say.
 *
 * WHY A FINGERPRINT AND NOT A TIMER. This runs on every launch and every return
 * from the background, and the overwhelmingly common case is that nothing has
 * changed since the last one. A timer would send two full shelves a day for no
 * reason; a fingerprint sends zero requests until an episode is watched, a show
 * is added or a heart is tapped — the same rule `syncArchiveIfNeeded` follows,
 * for the same reason: the free tier is sized in requests per user per day.
 *
 * The fingerprint is deliberately COARSE — five integers. It cannot notice a
 * show being renamed or a poster arriving, and that is the right trade: those
 * are cosmetic, they arrive with the next real change, and the alternative is
 * hashing the whole library on every launch.
 */
let publishing: Promise<PublishResult | null> | null = null;

/**
 * ONE AT A TIME. This now runs from a minute timer as well as at launch, and
 * two runs overlapping would interleave a long shelf's chunks — the first
 * replaces, the rest append. A second caller shares the run in flight.
 */
export function publishIfChanged(): Promise<PublishResult | null> {
  if (publishing) return publishing;
  publishing = publishIfChangedNow().finally(() => {
    publishing = null;
  });
  return publishing;
}

async function publishIfChangedNow(): Promise<PublishResult | null> {
  if (!isJoined()) return null;
  if (libraryOwner() === 'seed') {
    noteState('seed');
    return null;
  }

  let fingerprint = '';
  try {
    const t = getTotals();
    const m = getMovieTotals();
    const shows = shelfShows();
    const movies = shelfMovies();
    // Lists are part of what is published, so they must be part of what decides
    // a re-publish — names and sizes, which is what a reader sees change.
    const lists = getCustomLists().filter((l) => l.hidden !== true);
    fingerprint = [
      PUBLISH_REVISION,
      // WHOSE PROFILE THIS WAS PUBLISHED TO, and it has to be in here.
      //
      // Without it the stamp says only "a library of this shape has been
      // published" and says nothing about where. Sign out and back in as
      // somebody else — or have the account deleted server-side, which is what
      // moderation does — and the library is byte-for-byte identical, so the
      // stamp matches, this returns null, and the NEW profile never receives a
      // shelf or a stat. It stays an empty shell until the user happens to
      // watch an episode, because only that changes the shape.
      //
      // A profile id in the stamp makes the account change a change, so the
      // next launch republishes once and the shell fills in. Clearing the key
      // on sign-out would fix the sign-out path alone and miss the deletion
      // one, where nothing on the phone ever learns the profile is gone.
      getProfileId() ?? '',
      t.episodes,
      t.shows,
      m.watched,
      shows.filter((s) => s.favourite).length,
      movies.filter((s) => s.favourite).length,
      lists.length,
      // A cover and a pin change what is published without changing a name or
      // a count, so both are in the stamp or setting one would reach nobody.
      // Posters too: `fillMissingListNames` names a show and gives it artwork
      // without changing a count, and the profile kept the id as its title.
      lists
        .map((l) => `${l.name}:${l.items?.length ?? 0}:${(l.items ?? []).filter((i) => i.poster).length}:${l.coverUrl ?? ''}:${l.pinned ? 1 : 0}`)
        .join(','),
      // WHETHER THE CAPS APPLY. Plus publishes more lists and more favourites,
      // and a library that has not changed shape looks identical to the stamp —
      // so without this a purchase would show up on the public profile only
      // when the buyer next happened to watch an episode.
      isPlus() ? 'plus' : 'free',
      // Simple view changes what others see without changing the library.
      getMeta(SIMPLE_VIEW_KEY) === '1' ? 'simple' : '',
      // A new field the server could not have had: appended, so every phone
      // re-publishes once after 2.4.0 (no revision bump needed), and again
      // only when an import changes the answer.
      importSource() ?? '',
    ].join('.');
  } catch {
    noteState('fingerprint_failed');
    return null;
  }

  let stored: string | null = null;
  try {
    stored = getMeta(PUBLISH_FINGERPRINT_KEY);
  } catch {
    stored = null;
  }
  if (stored === fingerprint) return null;

  const result = await publishProfile();
  // Stamped only on a clean run. A partial publish must be retried, or a
  // profile keeps half a shelf until the library happens to change again.
  if (!result.error && !result.held) {
    try {
      setMeta(PUBLISH_FINGERPRINT_KEY, fingerprint);
    } catch {
      // An unwritable stamp costs one redundant publish, not correctness.
    }
  }
  return result;
}


/**
 * A list changed — get it onto the profile without waiting for a relaunch.
 *
 * Publishing used to happen only inside `syncArchiveIfNeeded`, which runs at
 * app start. So creating a list, renaming it, or adding ten films to it reached
 * the server on the NEXT cold start and not before — and to the person who just
 * made it, their profile simply did not have it.
 *
 * Fire and forget: `publishIfChanged` compares a fingerprint first, so calling
 * it after every small edit costs one cheap read when nothing moved. Never
 * awaited, never surfaced — a list is saved on the phone the moment it is made,
 * and the server catching up is not something to make somebody watch.
 */
export function listsChanged(): void {
  void publishIfChanged();
}

