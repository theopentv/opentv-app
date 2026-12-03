/**
 * Silent startup self-repairs, driven by the preserved original TV Time
 * export. Guarded by a REVISION, not a boolean: every time the importer gets
 * smarter, bump REPAIR_REV and every user's library re-heals on next launch —
 * merge mode makes re-running always safe. Nobody ever erases or re-imports
 * by hand.
 */
import { File, Paths } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';

import db, { backfillShowTmdbIds, dedupeDuplicateMovies, dedupeDuplicateShows, getMeta, setMeta, hasLibrary, libraryOwner } from '@/db';
import { withImportLock } from '@/import-lock';
import { takeSnapshot } from '@/pre-tvdb-snapshot';
import { zipLookupVerdict } from '@/pure';
import { isTvTimeExport } from '../packages/tvtime-export/src';
import { netBudget } from '@/net-circuit';

function b64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Ratings imported before 1.1.2 assumed a 0..4 scale, but TV Time rates on
 * 0..3 (BAD, GOOD, GREAT, WOW) for BOTH movies and episodes — so every
 * imported WOW showed as GREAT. Re-read the preserved original export and
 * correct each vote whose current value still equals exactly what the buggy
 * import wrote; anything the user re-rated by hand no longer matches and is
 * left alone.
 */
/**
 * How many launches may end in "couldn't reach it" before the answer becomes
 * "it isn't there".
 *
 * `null` MEANS RETRY, AND RETRY IS ONLY HONEST IF IT CAN EVENTUALLY SUCCEED.
 * A device with no local copy and iCloud switched off answers "not available
 * right now" on every launch it will ever have — so the repair never stamps
 * its revision, and the progress overlay that was built to replace a frozen
 * splash becomes a permanent greeting. That is what a fresh simulator shows,
 * and it is what every user with iCloud Drive off has been seeing.
 *
 * Three, not one: being offline for a launch is ordinary, and giving up the
 * first time would lose a repair that a working connection would have done.
 */
const ZIP_MISSES_KEY = 'originalZipMisses';

/** One answer per launch. `originalZipBytes` is asked twice per startup and
 *  both callers must see the same verdict, or the counter below advances at
 *  twice the rate the comment above describes. */
let zipThisLaunch: Uint8Array | null | 'none' | undefined;

/** The user's untouched TV Time export: local copy first, then their iCloud.
 * null = not available right now (retry later); 'none' = provably absent. */
/** Exported for `rebuildImportedListsFromZip`, which must see the iCloud copy
 *  and not only the one in Documents — see its header. */
export async function originalZipBytes(): Promise<Uint8Array | null | 'none'> {
  if (zipThisLaunch !== undefined) return zipThisLaunch;
  const bytes = await lookUpOriginalZip();
  /*
   * THE BUDGET BELONGS TO ONE REVISION. Stored as `rev:count`, so a later
   * REPAIR_REV — which is a new reason to want the export — starts its own
   * three attempts instead of inheriting a spent budget and giving up before
   * it has asked once. Somebody who signs into iCloud after this gets their
   * repair on the next bump.
   */
  const [seenRev, seenCount] = (getMeta(ZIP_MISSES_KEY) || '').split(':');
  const { verdict, misses } = zipLookupVerdict(
    bytes === null ? 'unavailable' : bytes === 'none' ? 'absent' : 'ok',
    seenRev === REPAIR_REV ? Number(seenCount || '0') : 0,
  );
  setMeta(ZIP_MISSES_KEY, misses ? `${REPAIR_REV}:${misses}` : '');
  zipThisLaunch = verdict === 'ok' ? (bytes as Uint8Array) : verdict === 'none' ? 'none' : null;
  return zipThisLaunch;
}

async function lookUpOriginalZip(): Promise<Uint8Array | null | 'none'> {
  try {
    const local = new File(Paths.document, 'tvtime-original.zip');
    if (local.exists) return b64ToBytes(local.base64Sync());
  } catch {}
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ICloud = (require('../modules/icloud-drive') as typeof import('../modules/icloud-drive')).default;
    if (!ICloud) return 'none';
    if (!(await ICloud.isAvailableAsync())) return null;
    const info = await ICloud.fileInfo('TV Time Original.zip');
    if (!info.exists) return 'none';
    return b64ToBytes(await ICloud.readFile('TV Time Original.zip', 20000));
  } catch {
    return null;
  }
}

/** Bump this whenever the importer learns to recover more data.
 * rev 5: retract phantom episodes the ≤1.1.2 bulk fill invented from TV
 * Time's inflated nb_episodes_seen counter, correct the stored counter, and
 * remap TVDB-numbered rows onto TMDB's episode structure.
 * rev 6: import "who was your favorite?" character votes.
 * rev 11: TheTVDB becomes the metadata source. Undoes rev 5's TMDB remap,
 * refills from the preserved export, and refetches every show's structure so
 * the library speaks TV Time's own numbering again.
 *
 * The load concern that held this at 10 still applies — every updating user
 * hits TheTVDB at once — but rev 5's remap actively misplaces watches (and
 * can delete a rating), so leaving existing libraries un-migrated is the worse
 * outcome. The refetch is throttled by pool() and the whole pass runs behind
 * the progress overlay. */
export const REPAIR_REV = '11';

/**
 * Bump this when the IMPORTER learns to recover more, and nothing else needs to
 * move. It re-reads the preserved export and merges — no network, no refetch,
 * no remap — where a `REPAIR_REV` bump re-runs every pass including pulling
 * every show's structure from TheTVDB for every user at once.
 *
 * rev 2: an episode comment whose only content was a GIF was dropped on the way
 * back in, because our own export wrote no `meme.csv` for the importer to join
 * against. The comment is still in the preserved ZIP; this is what goes and
 * gets it, so nobody has to re-import by hand to recover a comment our backup
 * lost.
 *
 * NOT BUMPED FOR THE LIST REPAIR, though it was the obvious knob. Recovering
 * the film uuids an older importer dropped needs ONE CSV out of the preserved
 * ZIP; a rev bump re-runs the whole import behind a blocking overlay, which on
 * a real library is a long wait imposed on everybody in order to read 50 KB.
 * See `rebuildImportedListsFromZip` — the same recovery, off the critical path,
 * touching only the lists it concerns.
 */
export const REIMPORT_REV = '2';

/** Whether a preserved original export exists anywhere, without reading it.
 * 'no' → the library predates preservation (1.1.0-era import) and silent
 * self-repair can't reach it — the UI offers one guided re-import instead. */
export async function hasOriginalZip(): Promise<'yes' | 'no' | 'unknown'> {
  try {
    const local = new File(Paths.document, 'tvtime-original.zip');
    if (local.exists) return 'yes';
  } catch {}
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ICloud = (require('../modules/icloud-drive') as typeof import('../modules/icloud-drive')).default;
    if (!ICloud) return 'no';
    if (!(await ICloud.isAvailableAsync())) return 'unknown';
    return (await ICloud.fileInfo('TV Time Original.zip')).exists ? 'yes' : 'no';
  } catch {
    return 'unknown';
  }
}

/** Run every pending self-repair, in order. Called once per app start.
 *  onPhase fires with a label while the (thread-blocking) re-import runs and
 *  null when it's done, so the UI can show a progress overlay instead of a
 *  frozen splash. */
/** Films that already sit twice in a library from before 2.1.1. Not a REPAIR_REV
 *  bump: that re-runs every pass for everyone to fix one table. Retried on the
 *  next launch if the network failed. */
async function foldFilmsOnce(): Promise<void> {
  if (getMeta('filmsFolded211')) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { linkBareFilms } = require('@/importer') as typeof import('@/importer');
    const finished = await linkBareFilms();
    dedupeDuplicateMovies();
    if (finished) setMeta('filmsFolded211', '1');
  } catch {
    // never let this touch startup
  }
}

/** Film rewatch dates out of the preserved TV Time export, once, off the
 *  critical path: one CSV, no network — not worth a REIMPORT_REV for everyone. */
async function rewatchDatesOnce(): Promise<void> {
  if (getMeta('rewatchDatesFromZip')) return;
  try {
    const bytes = await originalZipBytes();
    if (bytes && bytes !== 'none') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { rebuildMovieRewatchDatesFromZip } = require('@/importer') as typeof import('@/importer');
      rebuildMovieRewatchDatesFromZip(bytes);
    }
    // stamped when the answer is known: no ZIP, or read. An unknown (iCloud asleep) tries again next launch
    if (bytes) setMeta('rewatchDatesFromZip', '1');
  } catch {
    // never let this touch startup
  }
}

export async function runStartupRepairs(onPhase?: (phase: string | null) => void): Promise<void> {
  void foldFilmsOnce();
  // after the first screens have drawn, not during them
  setTimeout(() => void rewatchDatesOnce(), 8000);
  if (getMeta('repairRev') === REPAIR_REV) {
    // The full repair is done, but the importer may have improved since. This
    // pass is local and cheap — the preserved ZIP and a merge — so it is worth
    // running on its own rather than making people re-import by hand.
    if (getMeta('reimportRev') !== REIMPORT_REV) {
      if (await silentReimportRepair(onPhase)) setMeta('reimportRev', REIMPORT_REV);
    }
    return;
  }
  const scaleDone = await migrateVoteScale();
  // FIRST, before anything moves: copy every episode-keyed row aside. The
  // preserved ZIP restores what was imported but not what was checked off
  // in-app since, and the old remapper's conflict deletes were never logged —
  // so this is the only complete record of the pre-migration state. Kept
  // afterwards, never auto-deleted, so the change stays reversible on device.
  takeSnapshot();
  // BEFORE the re-import: put rows back on TV Time's own numbering, so the
  // merge-safe re-import compares against the positions the export actually
  // uses. Re-importing first would insert every row a second time at its
  // TheTVDB position while the remapped copy still sat at its TMDB one, and
  // `watches` has no unique key to stop it.
  reverseAllEpisodeRemaps(onPhase);
  const reimportDone = await silentReimportRepair(onPhase);
  // fold TV Time's deprecated duplicate show entries (empty ghosts + split
  // watches) into one — idempotent, so it's a no-op once clean
  try {
    dedupeDuplicateShows();
    dedupeDuplicateMovies();
  } catch {
    // never let a dedupe hiccup block the rest of startup
  }
  // promote TMDB ids into the column added in 1.2.0 (idempotent)
  try {
    backfillShowTmdbIds();
  } catch {
    // never let the backfill block the rest of startup
  }
  // AFTER the re-import: pull every show's structure from TheTVDB, so the
  // numbering the rows now use and the numbering the UI renders agree. Last,
  // because half-migrated (old rows, new structure) reads worse than either.
  const structureDone = await refetchAllStructure(onPhase);
  // only stamp the revision when every pass truly finished — a transient
  // failure (iCloud unreachable, TheTVDB down) retries on the next launch
  if (scaleDone && reimportDone && structureDone) setMeta('repairRev', REPAIR_REV);
  // The full pass re-imported too, so the lighter one has nothing left to do.
  if (reimportDone) setMeta('reimportRev', REIMPORT_REV);
}

/** Every table keyed by (showId, season, episode). watches is listed first
 *  because it alone has no unique constraint. */
const EP_TABLES = ['episode_ratings', 'episode_watched_on', 'episode_emotions', 'character_votes'] as const;

/**
 * Put watch rows back where TV Time's export had them.
 *
 * NON-DESTRUCTIVE, unlike the rev-5 remap it undoes. `watches` has no unique
 * key so its UPDATE always applies (the merge-safe re-import dedupes
 * afterwards); the other four are keyed on (showId, season, episode), so
 * UPDATE OR IGNORE simply no-ops on a collision and the row is left where it
 * is. Nothing is ever deleted here — that was the old code's mistake.
 */
function reverseEpisodeRemap(showId: number): void {
  let applied: Record<string, string>;
  try {
    applied = JSON.parse(getMeta(`epRemap:${showId}`) || '{}') as Record<string, string>;
  } catch {
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { reversalMoves } = require('@/pure') as typeof import('@/pure');
  for (const { from, to } of reversalMoves(applied)) {
    const [fs, fe] = from.split('-').map(Number);
    const [ts, te] = to.split('-').map(Number);
    try {
      db.runSync('UPDATE watches SET season = ?, episode = ? WHERE showId = ? AND season = ? AND episode = ?', [
        ts,
        te,
        showId,
        fs,
        fe,
      ]);
      for (const table of EP_TABLES) {
        db.runSync(`UPDATE OR IGNORE ${table} SET season = ?, episode = ? WHERE showId = ? AND season = ? AND episode = ?`, [
          ts,
          te,
          showId,
          fs,
          fe,
        ]);
      }
    } catch {
      // one bad row must never abort the whole migration
    }
  }
  // the remap records are meaningless once reversed. tvdbRowIds is KEPT — it
  // is the export's own episode-id record and the exporter still reads it.
  db.runSync('DELETE FROM meta WHERE key = ? OR key = ?', [`epRemap:${showId}`, `tvdbEpMap:${showId}`]);
}

/** Pass 1 of the 1.2.0 numbering migration: undo rev 5's remap for every show.
 *  Synchronous and idempotent — once a show's `epRemap:` key is gone there is
 *  nothing left to reverse, so a retry next launch is free. */
function reverseAllEpisodeRemaps(onPhase?: (phase: string | null) => void): void {
  try {
    let any = false;
    for (const { tvdbId } of db.getAllSync<{ tvdbId: number }>('SELECT tvdbId FROM shows')) {
      if (!getMeta(`epRemap:${tvdbId}`)) continue;
      if (!any) {
        onPhase?.('Restoring episode numbering…');
        any = true;
      }
      reverseEpisodeRemap(tvdbId);
    }
  } catch {
    // a failure here leaves repairRev unstamped, so the next launch retries
  }
}

/**
 * Pass 2: pull every show's structure from TheTVDB so the numbering the rows
 * now use and the numbering the UI renders finally agree.
 *
 * Returns false on failure so the revision isn't stamped and the next launch
 * retries.
 */
async function refetchAllStructure(onPhase?: (phase: string | null) => void): Promise<boolean> {
  if (!hasLibrary()) return true; // nothing to refetch
  try {
    onPhase?.('Updating episode data…');
    // yield so the overlay paints before the fetch loop starts
    await new Promise((r) => setTimeout(r, 60));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { refreshAllShowMetadata } = require('@/show-meta-fetch') as typeof import('@/show-meta-fetch');
    const { total, ok } = await refreshAllShowMetadata((done, t) => onPhase?.(`Updating episode data… ${done}/${t}`));
    // Nothing at all resolved: TheTVDB is unreachable or the key is dead. This
    // used to return true regardless, so repairRev was stamped and the pass
    // never ran again — leaving watch rows on TheTVDB numbering rendered
    // against TMDB structure, permanently, for anyone who updated offline.
    //
    // A PARTIAL result is treated as success on purpose: the connection works,
    // and demanding every show would re-run the whole pass every launch for a
    // library containing one show TheTVDB has since dropped. The stragglers are
    // picked up by cacheAllShowMetadata, which now looks for exactly them.
    if (total > 0 && ok === 0) return false;
    return true;
  } catch {
    return false;
  } finally {
    onPhase?.(null);
  }
}

/**
 * Re-run the preserved original export through the importer, silently.
 * Merge mode never duplicates and never overwrites local changes — it only
 * fills what older importer versions dropped (cross-filed votes, watched-on
 * sources, ratings lost to name mismatches). The user never has to erase.
 */
export async function silentReimportRepair(onPhase?: (phase: string | null) => void): Promise<boolean> {
  if (!hasLibrary() || libraryOwner() !== 'imported') {
    // fresh-start and demo libraries have nothing to repair from
    return true;
  }
  const bytes = await originalZipBytes();
  if (bytes === null) return false; // not reachable — retry next launch
  if (bytes === 'none') return true;
  // under the shared import lock so this re-import can't run concurrently with a
  // user-initiated import (two importZipBytes racing could double-insert rows)
  return withImportLock(async () => {
    /**
     * NINETY SECONDS OF NETWORK, and then the launch finishes regardless.
     *
     * This repair holds the splash, and on 19 Sep it held it for over fifteen
     * minutes: the comment images came down fine, then the show-metadata pass
     * spent the rest of it looking shows up with nothing on screen moving
     * except the Popcorn game. A pass that is merely SLOW holds a launch
     * exactly as well as one that is stuck, so the ceiling is on the clock
     * rather than on any one request.
     *
     * Nothing is lost by stopping early. Everything in the ZIP is already in
     * SQLite by then; what the budget cuts short is artwork and ids, which the
     * app fetches lazily at runtime anyway. A launch that finishes without
     * posters beats a launch that does not finish.
     */
    netBudget(90_000);
    try {
      onPhase?.('Updating your library…');
      // let the overlay actually paint before the importer's synchronous
      // withTransactionSync monopolises the JS thread — without this yield the
      // block starts in the same frame and the splash looks frozen
      await new Promise((r) => setTimeout(r, 60));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { importZipBytes } = require('@/importer') as typeof import('@/importer');
      await importZipBytes(bytes, () => {});
      // the importer stamps the revision itself ONLY on a fully-successful
      // pass — treat a skipped stamp (bulk rebuild hit a network failure) as
      // "retry next launch", or the repair would count as done half-finished
      return getMeta('repairRev') === REPAIR_REV;
    } catch {
      // corrupt zip or transient failure — try again next launch
      return false;
    } finally {
      // Not optional: leaving the budget set would keep the whole app in
      // "give up immediately" mode for the rest of the session.
      netBudget(null);
      onPhase?.(null);
    }
  });
}

/**
 * Finish an import that was cut short. pickAndImport stages the export and sets
 * importPending BEFORE the (single-transaction) import runs, so if the app was
 * backgrounded or killed mid-run — writing nothing — this re-runs it from the
 * staged ZIP on the next launch, then promotes it to the preserved original.
 * importZipBytes auto-detects merge vs. fresh from the current library state,
 * so a first, merge, or replace import all recover correctly, and re-running is
 * idempotent if the import had in fact already committed before the flag cleared.
 */
export async function resumeInterruptedImport(): Promise<void> {
  if (getMeta('importPending') !== '1') return;
  // share the import lock with pickAndImport so the two never run at once over
  // the shared staged file / flag
  return withImportLock(async () => {
    if (getMeta('importPending') !== '1') return; // a queued user import already finished it
    let bytes: Uint8Array;
    try {
      const staged = new File(Paths.document, 'tvtime-importing.zip');
      if (!staged.exists) {
        // flag set but nothing staged (out-of-disk at stage time) — can't
        // resume, so stop re-checking every launch
        setMeta('importPending', '');
        return;
      }
      bytes = b64ToBytes(staged.base64Sync());
    } catch {
      return; // unreadable right now — retry next launch
    }
    // bound the retries: a persistently failing import or promote (e.g. the
    // device is out of storage) must not re-run the whole import every launch
    const tries = Number(getMeta('importResumeTries') ?? '0') || 0;
    if (tries >= 3) {
      setMeta('importPending', ''); // give up auto-resuming; staged file remains
      return;
    }
    setMeta('importResumeTries', String(tries + 1));
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { importZipBytes } = require('@/importer') as typeof import('@/importer');
      // A ZIP opens on its own; a bare file needs a name for the importer to
      // know what it is (a Simkl JSON or an IMDb CSV, staged under the same
      // .zip name). Without one, an interrupted Simkl import failed on resume
      // with TV Time's "no CSV" error, every launch.
      const isZip = bytes.length > 1 && bytes[0] === 0x50 && bytes[1] === 0x4b;
      const head = String.fromCharCode(...bytes.subarray(0, 16)).trimStart();
      const bareName = isZip ? undefined : head.startsWith('{') || head.startsWith('[') ? 'import.json' : 'import.csv';
      const result = await importZipBytes(bytes, () => {}, bareName);
      // A resumed import has no screen in front of it, so its summary — the
      // counts AND the "Needs attention" list — was thrown away: the import
      // silently finished and the user was never told which shows failed to
      // match. Keep it so Settings can offer the summary they never saw.
      try {
        setMeta('resumedImportSummary', JSON.stringify(result));
      } catch {
        // an unserialisable summary must never fail the import itself
      }
      // committed — promote to the preserved original, THEN clear the flag last
      // ONLY A TV TIME EXPORT IS PRESERVED, as `pickAndImport` already does: a
      // resumed Simkl or IMDb file overwrote the TV Time original the
      // self-repair re-reads.
      if (isTvTimeExport(bytes)) {
        const orig = new File(Paths.document, 'tvtime-original.zip');
        if (orig.exists) orig.delete();
        orig.writeSync(bytes);
      }
      const staged = new File(Paths.document, 'tvtime-importing.zip');
      if (staged.exists) staged.delete();
      setMeta('importPending', '');
      setMeta('importResumeTries', '0');
    } catch {
      // transient failure — leave the flag set and retry on the next launch
    }
  });
}

export async function migrateVoteScale(): Promise<boolean> {
  const loaded = await originalZipBytes();
  if (loaded === null) return false; // iCloud not reachable right now — retry next launch
  if (loaded === 'none') return true; // no original anywhere — nothing to repair from
  const bytes = loaded;

  try {
    const files = unzipSync(bytes);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { parseCsv } = require('@/importer') as typeof import('@/importer');
    const csvOf = (suffix: string): Record<string, string>[] => {
      const key = Object.keys(files).find((k) => k.endsWith(suffix) && !k.includes('__MACOSX'));
      return key ? parseCsv(strFromU8(files[key])) : [];
    };
    const CORRECT = [1, 3, 4, 5]; // TV Time 0..3 → our 1..5

    // movies: keyed by name. `movies.stars` is out of ten since 2.0.0 and
    // `db.ts` has doubled every row before this can run, so both sides of the
    // comparison double too — a whole star is two points.
    for (const r of csvOf('ratings-live-votes.csv')) {
      const name = (r.movie_name || '').trim();
      const raw = Number((r.vote_key || '').split('-').pop());
      if (!name || !(raw >= 1 && raw <= 3)) continue; // raw 0 imported correctly
      const buggy = raw + 1; // what the old import stored
      db.runSync('UPDATE movies SET stars = ? WHERE (name = ? OR originalName = ?) AND stars = ?', [
        CORRECT[raw] * 2,
        name,
        name,
        buggy * 2,
      ]);
    }

    // episodes: votes reference shows by name — rebuild the same name → id
    // map the importer uses (canonical names + tracking-row aliases)
    const nameKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const byName = new Map<string, number>();
    for (const r of csvOf('user_tv_show_data.csv')) {
      if (r.tv_show_id && r.tv_show_name) byName.set(nameKey(r.tv_show_name), Number(r.tv_show_id));
    }
    for (const r of csvOf('tracking-prod-records-v2.csv')) {
      if (r.s_id && r.series_name && !byName.has(nameKey(r.series_name))) {
        byName.set(nameKey(r.series_name), Number(r.s_id));
      }
    }
    for (const r of csvOf('ratings-3-prod-episode_votes.csv')) {
      const id = r.series_name ? byName.get(nameKey(r.series_name)) : undefined;
      const raw = Number((r.vote_key || '').split('-').pop());
      if (id == null) continue;
      if (raw >= 1 && raw <= 3) {
        // out of ten since 2.0.0 (`episodeStarsScale` in db.ts has run before
        // this can), so both sides double, as the films' below do
        const buggy = raw + 1;
        db.runSync(
          'UPDATE episode_ratings SET stars = ? WHERE showId = ? AND season = ? AND episode = ? AND stars = ?',
          [CORRECT[raw] * 2, id, Number(r.season_number), Number(r.episode_number), buggy * 2],
        );
      } else if (raw >= 26 && raw <= 30) {
        // a brief internal build mis-imported legacy ratings as emotions —
        // remove the artifact; the re-import restores any real emotion after
        db.runSync('DELETE FROM episode_emotions WHERE showId = ? AND season = ? AND episode = ? AND emotion = ?', [
          id,
          Number(r.season_number),
          Number(r.episode_number),
          raw - 28,
        ]);
      }
    }
    for (const r of csvOf('ratings-live-votes.csv')) {
      const name = (r.movie_name || '').trim();
      const raw = Number((r.vote_key || '').split('-').pop());
      if (name && raw >= 26 && raw <= 30) {
        db.runSync('DELETE FROM emotions WHERE movie = ? AND value = ?', [name, raw]);
      }
    }

    return true;
  } catch {
    // corrupt zip — don't loop on it forever
    return true;
  }
}
