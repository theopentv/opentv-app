/**
 * Export the library as a ZIP of CSVs in TV Time's own GDPR-export format —
 * all 57 files, same names, same columns. Files whose data lives on the phone
 * are filled; the rest (TV Time's server-side analytics: IPs, sessions, device
 * tokens…) ship header-only, since that data never existed here.
 * OpenTV's importer reads the result back losslessly.
 */
import { storedBadges } from '@/badges';
import { File, Paths } from 'expo-file-system';
import { strToU8, zipSync } from 'fflate';

import { badges, social } from '@/bundled-data';
import seed from '@/seed';
import db, { getComments, getCustomLists, getMeta } from '@/db';
import { isSeedLibrary } from '@/library';
import { assignListFilmUuids, listObjectsColumn } from '@/pure';
import { wholeStars } from '@/star-rating';
import { TVTIME_HEADERS } from '@/tvtime-headers';

type Cell = string | number | null | undefined;
type Row = Record<string, Cell>;

function csv(rows: Cell[][]): Uint8Array {
  const esc = (v: Cell) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return strToU8(rows.map((r) => r.map(esc).join(',')).join('\n') + '\n');
}

// rows are keyed by column name; the real header dictates order
function fileFor(name: string, rows: Row[]): Uint8Array {
  const header = TVTIME_HEADERS[name];
  return csv([header, ...rows.map((r) => header.map((h) => r[h]))]);
}

const commentKey = (c: { entity: string; date: string; text: string }) =>
  `${c.entity}|${c.date}|${c.text.slice(0, 40)}`;

// bytes of an image saved in the app's documents, or null — the export must
// never fail over one unreadable file
export function documentBytes(name: string | null | undefined): Uint8Array | null {
  if (!name) return null;
  try {
    const f = new File(Paths.document, name);
    if (!f.exists) return null;
    // Native bytes. base64 → atob → a loop per byte was most of the export's
    // time on a library with pictures (several MB, all on the JS thread).
    return f.bytesSync();
  } catch {
    return null;
  }
}

/**
 * `notes: false` leaves the private notes out — the OpenTV-server backup asks
 * for that, because notes are promised never to reach our server. Every other
 * destination (iCloud, Drive, WebDAV, the share sheet) is the user's own.
 */
/** A JSON value kept in `meta`, or null when absent or broken. */
function parseStored(v: string | null): unknown {
  try {
    return v ? (JSON.parse(v) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * `images: false` leaves the picture files out and lists their names instead
 * (`imageFiles` in the sidecar). The automatic backups ask for that and send
 * the pictures beside the ZIP, one at a time and only once each — see
 * `backup-images.ts`. Bundled, a library with 300 TV Time GIFs was a 540 MB ZIP
 * built in memory on the JS thread every time it changed, and the app froze
 * (OnePlus 10R, 3 Nov). The share-sheet export still bundles them: it is one
 * file somebody carries away, and it only runs when they press the button.
 */
export function buildTvTimeZip({ notes = true, images = true }: { notes?: boolean; images?: boolean } = {}): Uint8Array {
  const uid = getMeta('tvtimeUserId') ?? '0';
  const username = getMeta('username') ?? 'opentv-user';

  const shows = db.getAllSync<{ tvdbId: number; name: string; episodesSeen: number; followed: number; favorited: number; archived: number }>(
    'SELECT * FROM shows',
  );
  const nameOf = new Map(shows.map((s) => [s.tvdbId, s.name]));
  const watches = db.getAllSync<{ showId: number; season: number; episode: number; watchedAt: string; rewatch: number; runtime: number | null }>(
    'SELECT * FROM watches',
  );
  const movies = db.getAllSync<{ name: string; watchedAt: string | null; addedAt: string | null; runtime: number | null; favorited: number; rewatchCount: number | null }>(
    'SELECT * FROM movies',
  );
  const epRatings = db.getAllSync<{ showId: number; season: number; episode: number; stars: number }>('SELECT * FROM episode_ratings');
  const epWatchedOn = db.getAllSync<{ showId: number; season: number; episode: number; source: string }>('SELECT * FROM episode_watched_on');
  const epEmotions = db.getAllSync<{ showId: number; season: number; episode: number; emotion: number }>('SELECT * FROM episode_emotions');
  const charVotes = db.getAllSync<{ showId: number; season: number; episode: number; name: string | null; charId: number | null }>(
    'SELECT * FROM character_votes',
  );
  const movieStars = db.getAllSync<{ name: string; stars: number }>('SELECT name, stars FROM movies WHERE stars IS NOT NULL');
  const movieEmotions = db.getAllSync<{ movie: string; value: number }>('SELECT movie, value FROM emotions WHERE movie IS NOT NULL');

  let friends: string[] = [];
  try {
    friends = JSON.parse(getMeta('tvtimeFriends') ?? '[]') as string[];
  } catch {}

  // movies get stable uuids so the favorite-movies + custom lists can reference
  // them — the same file linkage TV Time's own export uses
  const movieUuid = new Map(movies.map((m, i) => [m.name, `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`]));
  /*
   * FILMS THAT ARE ONLY IN A LIST. Not watched, not on the watchlist, so no
   * tracking row and no uuid above: `listObjectsColumn` dropped them, and a
   * restore brought an "avenger" list of 22 back as 9 (17 Dec). They get a uuid
   * of their own (a different series, so it can never meet a tracking row) and
   * their name rides in the sidecar as `listFilms`, which the importer reads
   * back. A TV Time import ignores the sidecar and simply sees unresolved uuids,
   * exactly what a real TV Time export gives it.
   */
  const listFilms = isSeedLibrary() ? [] : assignListFilmUuids(getCustomLists(), movieUuid);

  // stored numbering IS TV Time's numbering from 1.2.0 on — both come from
  // TheTVDB — so a round-trip export is a straight pass-through. The export's
  // own episode id still rides along from the record the importer kept.
  const rowIdsCache = new Map<number, Record<string, number>>();
  const tvtimePos = (showId: number, season: number, episode: number): { season: number; episode: number; epId: number | '' } => {
    let rowIds = rowIdsCache.get(showId);
    if (!rowIds) {
      try {
        rowIds = JSON.parse(getMeta(`tvdbRowIds:${showId}`) || '{}') as Record<string, number>;
      } catch {
        rowIds = {};
      }
      rowIdsCache.set(showId, rowIds);
    }
    return { season, episode, epId: rowIds[`${season}-${episode}`] ?? '' };
  };

  // favorites, photos, comments, badges; the seed library keeps them in the bundle
  const seedLib = isSeedLibrary();
  const favShowIds = seedLib
    ? seed.favoriteShows.map((f) => f.tvdbId)
    : db
        .getAllSync<{ tvdbId: number }>('SELECT tvdbId FROM shows WHERE favorited = 1 ORDER BY (favoriteRank IS NULL), favoriteRank, name')
        .map((r) => r.tvdbId);
  const favMovieNames = seedLib
    ? seed.favoriteMovies.items.map((m) => m.name).filter((n) => movieUuid.has(n))
    : db
        .getAllSync<{ name: string }>('SELECT name FROM movies WHERE favorited = 1 ORDER BY (favoriteRank IS NULL), favoriteRank, name')
        .map((r) => r.name);
  const avatarUrl = getMeta('avatarUrl') ?? '';
  const coverUrl = getMeta('coverUrl') ?? '';

  // comments, minus the ones deleted in-app; imported libraries keep theirs in the db
  let deletedComments = new Set<string>();
  try {
    deletedComments = new Set(JSON.parse(getMeta('deletedComments') ?? '[]') as string[]);
  } catch {}
  type ExportComment = { type: string; entity: string; text: string; date: string; likes?: number; replies?: number; imageUrl?: string | null };
  const allComments: ExportComment[] = seedLib ? seed.comments : getComments();
  const comments = allComments.filter((c) => !deletedComments.has(commentKey(c)));
  const movieNames = new Set(movies.map((m) => m.name));
  const epRe = /^(.*)\sS(\d+)E(\d+)$/;
  const episodeComments = comments.flatMap((c) => {
    const m = epRe.exec(c.entity);
    return m ? [{ ...c, show: m[1], season: Number(m[2]), episode: Number(m[3]) }] : [];
  });
  const flatComments = comments.filter((c) => !epRe.test(c.entity));

  // social names round-trip through the notifications file, the same place
  // TV Time's own export keeps them
  type Person = { id: string; name: string | null; image: string | null; imageUrl?: string | null };
  const metaPeople = (key: string): Person[] => {
    try {
      return JSON.parse(getMeta(key) ?? '[]') as Person[];
    } catch {
      return [];
    }
  };
  const followerPeople: Person[] = seedLib
    ? social.followers.map((f) => ({ id: f.id, name: f.name, image: null }))
    : metaPeople('tvtimeFollowers');
  const followingPeople: Person[] = seedLib ? [] : metaPeople('tvtimeFollowingNames');

  // per-show emotion tallies, recomputed from the vote rows
  const emotionCount = new Map<string, number>();
  for (const e of epEmotions) emotionCount.set(`${e.showId}:${e.emotion}`, (emotionCount.get(`${e.showId}:${e.emotion}`) ?? 0) + 1);

  const rows: Record<string, Row[]> = {
    'routing-prod-users.csv': [{ username, image_url: avatarUrl, user_id: uid }],
    'user_tv_show_data.csv': shows.map((s) => ({
      is_followed: s.followed,
      is_favorited: s.favorited || (favShowIds.includes(s.tvdbId) ? 1 : 0),
      nb_episodes_seen: s.episodesSeen,
      tv_show_name: s.name,
      user_id: uid,
      tv_show_id: s.tvdbId,
    })),
    'followed_tv_show.csv': shows.map((s) => ({
      active: s.followed,
      archived: s.archived,
      tv_show_name: s.name,
      user_id: uid,
      tv_show_id: s.tvdbId,
    })),
    'tracking-prod-records-v2.csv': watches.map((w) => {
      const p = tvtimePos(w.showId, w.season, w.episode);
      return {
        s_id: w.showId,
        series_name: nameOf.get(w.showId) ?? '',
        season_number: p.season,
        episode_number: p.episode,
        episode_id: p.epId,
        ep_id: p.epId,
        created_at: w.watchedAt,
        runtime: w.runtime,
        rewatch_count: w.rewatch,
        user_id: uid,
      };
    }),
    'tracking-prod-records.csv': movies.map((m) => ({
      type: m.watchedAt != null ? 'watch' : 'towatch',
      entity_type: 'movie',
      movie_name: m.name,
      created_at: m.watchedAt ?? m.addedAt ?? '',
      runtime: m.runtime,
      rewatch_count: m.rewatchCount ?? 0,
      uuid: movieUuid.get(m.name),
      user_id: uid,
    })),
    'watched_on_episode.csv': epWatchedOn.map((w) => {
      const p = tvtimePos(w.showId, w.season, w.episode);
      return {
        tv_show_name: nameOf.get(w.showId) ?? '',
        episode_season_number: p.season,
        episode_number: p.episode,
        episode_id: p.epId,
        watched_on_source_id: w.source === 'Computer' ? 3 : 0,
        user_id: uid,
      };
    }),
    'ratings-3-prod-episode_votes.csv': epRatings.map((r) => {
      const p = tvtimePos(r.showId, r.season, r.episode);
      return {
        // back to TV Time's 0..3 scale (our 2 "OK" rounds down to 1 GOOD).
        // Out of ten since 2.0.0, so to a whole star first, half up, as films
        // do; the exact value rides in the sidecar's `epStars`.
        vote_key: `0-${uid}-${[0, 0, 1, 1, 2, 3][wholeStars(r.stars) ?? 5] ?? 3}`,
        series_name: nameOf.get(r.showId) ?? '',
        season_number: p.season,
        episode_number: p.episode,
        episode_id: p.epId,
        user_id: uid,
      };
    }),
    'emotions-3-prod-episode_votes.csv': epEmotions.map((e) => {
      const p = tvtimePos(e.showId, e.season, e.episode);
      return {
        vote_key: `0-${uid}-${e.emotion + 28}`,
        series_name: nameOf.get(e.showId) ?? '',
        season_number: p.season,
        episode_number: p.episode,
        episode_id: p.epId,
        user_id: uid,
      };
    }),
    'show_character_episode_vote.csv': charVotes.map((v) => {
      const p = tvtimePos(v.showId, v.season, v.episode);
      return {
        show_character_id: v.charId ?? '',
        tv_show_name: nameOf.get(v.showId) ?? '',
        episode_season_number: p.season,
        episode_number: p.episode,
        episode_id: p.epId,
        user_id: uid,
      };
    }),
    'ratings-live-votes.csv': movieStars.map((m) => ({
      // back to TV Time's 0..3 movie scale (our 2 "OK" rounds down to 1 GOOD).
      // `stars` is out of ten since 2.0.0 and TV Time has no half star, so it
      // goes to a whole one first, half up; the exact value rides in the
      // sidecar below.
      vote_key: `0-${uid}-${[0, 0, 1, 1, 2, 3][wholeStars(m.stars) ?? 5] ?? 3}`,
      episode_id: '0',
      movie_name: m.name,
      user_id: uid,
    })),
    'emotions-live-votes.csv': movieEmotions.map((e) => ({
      vote_key: `0-${uid}-${e.value}`,
      episode_id: '0',
      movie_name: e.movie,
      user_id: uid,
    })),
    'lists-prod-lists.csv': [
      {
        user_id: uid,
        type: 'list',
        is_public: 'false',
        s_key: 'favorite-series',
        ordering: '0',
        objects: `[${favShowIds.map((id) => `map[id:${id} type:series]`).join(' ')}]`,
      },
      {
        user_id: uid,
        type: 'list',
        is_public: 'false',
        s_key: 'favorite-movies',
        ordering: '0',
        objects: `[${favMovieNames.map((n) => `map[type:movie uuid:${movieUuid.get(n)}]`).join(' ')}]`,
      },
      /**
       * THE USER'S OWN LISTS — every library, not only the bundled demo.
       *
       * This read `seedLib ? seed.lists : []`, so a real library exported no
       * custom lists at all: they were absent from every backup and every
       * export, and deleting the app took them with it. The two rows a backup
       * did contain were the favourites, which is why a restore looked like it
       * had worked.
       *
       * SHOWS RIDE ALONG TOO. The old mapping kept films only — a list of
       * series exported as an empty one, which is a list that survives as a
       * name and nothing else.
       *
       * `name` is written even though TV Time's own export leaves it blank
       * (every row of every real export checked has an empty name). The
       * importer falls back to a placeholder built from the created date when
       * it is missing, and a restore that renames somebody's lists to
       * "List from March 2024" has not restored them.
       */
      ...(seedLib
        ? // The bundled demo's lists carry films only and no hidden flag.
          seed.lists.map((l) => ({
            name: l.name,
            hidden: false,
            items: l.items.map((it) => ({ kind: 'movie' as const, name: it.name, tvdbId: undefined })),
          }))
        : getCustomLists().map((l) => ({
            name: l.name,
            hidden: l.hidden === true,
            items: (l.items ?? []).map((it) => ({ kind: it.kind, name: it.name, tvdbId: it.tvdbId })),
            /*
             * THE FILMS THIS LIST HOLDS THAT NOTHING COULD NAME.
             *
             * They are stored as a bare uuid because TV Time's export gave us
             * nothing else, and this wrote out `items` only — so a backup
             * silently dropped them and a restore came back with a shorter
             * list than the one it replaced. Two round trips through our own
             * export and a 22-film watch order is permanently 8.
             *
             * Written in TV Time's own shape, so the importer that reads a real
             * export reads these with no special case, and `list-repair` can
             * still name them afterwards.
             */
            unresolved: l.unresolved ?? [],
          }))
      ).map((l, i) => ({
        user_id: uid,
        type: 'list',
        is_public: l.hidden ? 'false' : 'true',
        name: l.name,
        s_key: `custom-${i + 1}`,
        ordering: String(i + 1),
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        objects: listObjectsColumn(l.items ?? [], 'unresolved' in l ? ((l.unresolved as string[]) ?? []) : [], movieUuid),
      })),
    ],
    'user_personal_data.csv': (
      [
        ['cover', coverUrl],
        ['country-code', getMeta('countryCode')],
        ['bio', getMeta('bio')],
        ['gender', getMeta('gender')],
        ['birth-year', getMeta('birthYear')],
      ] as const
    )
      .filter(([, v]) => v)
      .map(([k, v]) => ({ user_id: uid, name: k, value: v })),
    'friend.csv': friends.map((f) => ({ user_id: uid, friend_id: f, affinity: '0' })),
    'user_badge.csv': seedLib
      ? [...badges.app.filter((b) => b.unlocked), ...badges.watch].map((b) => ({
          user_id: uid,
          badge_id: b.id,
          created_at: b.date ?? '',
          updated_at: b.date ?? '',
        }))
      : storedBadges().map((b) => ({ user_id: uid, badge_id: b.id, created_at: b.date, updated_at: b.date })),
    'comments-prod-comments.csv': flatComments.map((c) => ({
      is_spoiler: 'false',
      type: c.type,
      created_at: c.date,
      reply_count: c.replies ?? 0,
      entity_type: movieNames.has(c.entity) ? 'movie' : 'series',
      movie_name: movieNames.has(c.entity) ? c.entity : '',
      series_name: movieNames.has(c.entity) ? '' : c.entity,
      like_count: c.likes ?? 0,
      text: c.text,
      image: c.imageUrl ? `map[url:${c.imageUrl}]` : '',
      user_id: uid,
    })),
    /**
     * `id` IS NOT DECORATION. An episode comment's picture does not live on
     * this row — TV Time keeps it in `meme.csv`, joined by `episode_comment_id`
     * — and the importer recovers it exactly that way. Writing neither the id
     * nor the file meant a comment that was ONLY a GIF exported as a row with
     * an empty `comment` and no picture anywhere, and the importer drops a row
     * with neither. It survived the original TV Time import and then vanished
     * on the first restore from a backup, which is where it was reported.
     */
    'episode_comment.csv': episodeComments.map((c, i) => ({
      id: `ec-${i + 1}`,
      tv_show_name: c.show,
      episode_season_number: c.season,
      episode_number: c.episode,
      comment: c.text,
      nb_likes: c.likes ?? 0,
      created_at: c.date,
      user_id: uid,
    })),
    /**
     * The pictures for the rows above, in TV Time's own shape so the importer
     * needs no new code to read them back. Only comments that have one appear.
     */
    'meme.csv': episodeComments.flatMap((c, i) =>
      c.imageUrl ? [{ id: `m-${i + 1}`, episode_comment_id: `ec-${i + 1}`, url: c.imageUrl, user_id: uid }] : [],
    ),
    'tv_show_user_emotion_count.csv': [...emotionCount.entries()].map(([key, count]) => {
      const [showId, emotion] = key.split(':').map(Number);
      return {
        tv_show_id: showId,
        tv_show_name: nameOf.get(showId) ?? '',
        emotion_id: emotion + 28,
        count,
        user_id: uid,
      };
    }),
    'notifications-prod-notifications.csv': [
      // follower events — our importer re-mines these on the way back in
      ...followerPeople.map((f) => ({
        user_id: uid,
        type: 'user-followed',
        url: `tvst://profile/${f.id}`,
        data: JSON.stringify({ 'loc-key': `${f.name ?? 'Someone'} followed you on TV Time`, url: `tvst://profile/${f.id}` }),
        image: f.imageUrl ?? '',
      })),
      // name-carrier rows for people you follow (ids alone live in friend.csv)
      ...followingPeople
        .filter((f) => f.name)
        .map((f) => ({
          user_id: uid,
          type: 'comment-liked',
          url: `tvst://profile/${f.id}`,
          data: JSON.stringify({ 'loc-key': `${f.name} liked your comment on TV Time`, url: `tvst://profile/${f.id}` }),
          image: f.imageUrl ?? '',
        })),
    ],
    'user_statistics.csv': [
      {
        nb_comments: comments.length,
        nb_likes: comments.reduce((n, c) => n + (c.likes ?? 0), 0),
        nb_friends: friends.length,
        nb_shows_followed: shows.filter((s) => s.followed).length,
        nb_episodes_watched: watches.length,
        user_id: uid,
      },
    ],
  };

  // every file from the real export, filled where we have the data
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  for (const name of Object.keys(TVTIME_HEADERS)) files[name] = fileFor(name, rows[name] ?? []);

  // ---- the images themselves, not just their (now-dead) URLs ---------------------
  // TV Time's CDN died with the shutdown, so the downloaded copies on this
  // device are the only copies. Bundle them so a backup restore / new phone
  // gets the pictures back instead of URLs that resolve to nothing.
  const avatarFile = seedLib ? null : getMeta('avatarFile');
  const coverFile = seedLib ? null : getMeta('coverFile');
  const commentImageRows = seedLib
    ? []
    : db.getAllSync<{ image: string; imageUrl: string | null }>(
        "SELECT DISTINCT image, imageUrl FROM comments WHERE image IS NOT NULL AND image != ''",
      );
  const socialPairs = [...followerPeople, ...followingPeople]
    .filter((p): p is Person & { image: string; imageUrl: string } => !!p.image && !!p.imageUrl)
    .map((p) => ({ url: p.imageUrl, file: p.image }));
  const imageNames = new Set(
    [avatarFile, coverFile, ...commentImageRows.map((r) => r.image), ...socialPairs.map((p) => p.file)].filter(
      (n): n is string => !!n,
    ),
  );
  if (images) {
    for (const name of imageNames) {
      const bytes = documentBytes(name);
      if (bytes) files[`_opentv_images/${name}`] = [bytes, { level: 0 }]; // already-compressed media
    }
  }

  // OpenTV-only sidecar: database links made in-app (import matching + Fix
  // match). TV Time's format has no columns for them, so without this a
  // restore would re-run matching and lose the user's manual fixes.
  // A YEAR ALONE IS A LINK TOO: with no tmdbId the restore searches TMDB by
  // title, and the year is what keeps "Hope" (2026) from becoming "Hope" (2013).
  const movieLinks = db.getAllSync<{ name: string; tmdbId: number | null; poster: string | null; year: string | null; watchedOn: string | null; stars: number | null; rewatchCount: number | null }>(
    'SELECT name, tmdbId, poster, year, watchedOn, stars, rewatchCount FROM movies WHERE tmdbId IS NOT NULL OR year IS NOT NULL OR watchedOn IS NOT NULL OR stars IS NOT NULL OR rewatchCount IS NOT NULL',
  );
  const showLinks = db
    .getAllSync<{ tvdbId: number; posterUrl: string | null; addedAt: string | null; finished: number }>(
      'SELECT tvdbId, posterUrl, addedAt, finished FROM shows',
    )
    .map((s) => {
      // hint key first; older fixes only carry the id inside the cached
      // metadata blob — fish it out without parsing the whole thing
      let tmdbId = Number(getMeta(`showTmdbHint:${s.tvdbId}`)) || null;
      if (!tmdbId) {
        const m = getMeta(`showMeta:${s.tvdbId}`)?.match(/"tmdbId":\s*(\d+)/);
        if (m) tmdbId = Number(m[1]);
      }
      return {
        ...s,
        tmdbId,
        posterOverride: getMeta(`posterOverride:${s.tvdbId}`) ?? null,
        backdropOverride: getMeta(`backdropOverride:${s.tvdbId}`) ?? null,
      };
    });
  files['_opentv_extras.json'] = strToU8(
    JSON.stringify({
      // every dated rewatch rides in the backup, or a restore would keep the count and lose the days
      movies: movieLinks.map((m) => {
        const dates = db.getAllSync<{ watchedAt: string }>('SELECT watchedAt FROM movie_rewatches WHERE name = ? ORDER BY watchedAt', [m.name]).map((r) => r.watchedAt);
        return dates.length ? { ...m, rewatchDates: dates } : m;
      }),
      shows: showLinks,
      listFilms,
      epStars: epRatings,
      epWatchedOn,
      epCharVotes: charVotes,
      // which bundled image belongs to what — exact relinking on restore
      profile: { avatarFile, coverFile },
      commentImages: commentImageRows.filter((r) => r.imageUrl).map((r) => ({ url: r.imageUrl!, file: r.image })),
      socialImages: socialPairs,
      // Every picture this library uses, bundled or not: a ZIP without them
      // tells the restore which files to fetch from beside it (3 Nov).
      imageFiles: [...imageNames],
      // `movies[].stars` is out of ten. Without this a restore cannot tell a
      // 2.0.0 backup's 4 (two stars) from an older one's 4 (four stars).
      movieScale: 10,
      // The daily puzzle's days (2.2.2), so a restored backup keeps the
      // streak. Raw, as `puzzle-data` stores them; the importer re-checks.
      puzzle: {
        history: parseStored(getMeta('puzzle.history')),
        archive: parseStored(getMeta('puzzle.archive')),
      },
      // The same for `epStars`, its own key: a backup made between the film
      // and the episode change has `movieScale` and whole episode stars.
      epScale: 10,
      // Private notes (2.0.0). Here and only here: TV Time's format has no
      // column for them, and a sidecar key an older importer does not know is
      // simply ignored, so the CSVs stay byte-for-byte TV Time's.
      ...(notes
        ? {
            notes: {
              shows: db.getAllSync('SELECT showId, season, episode, text, updatedAt FROM show_notes'),
              movies: db.getAllSync('SELECT movie, text, updatedAt FROM movie_notes'),
            },
          }
        : {}),
    }),
  );
  return zipSync(files, { level: 6 });
}
