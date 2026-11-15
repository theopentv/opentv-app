/** Runtime TMDB client for the on-device importer.
 *  Key lives in src/tmdb-token.ts (gitignored) — see tmdb-token.example.ts. */
import { getMeta, setMeta } from '@/db';
import { TMDB_TOKEN as BUNDLED } from '@/tmdb-token';
import { isNetworkError, netClose, netGuard, netReachable, netTrips, netUnreachable } from '@/net-circuit';

/**
 * THE READER'S OWN TMDB TOKEN, if they added one.
 *
 * Same shape as `userTvdbKey` in `tvdb.ts`, and here for the same two reasons:
 * a shared free-tier token can expire, be revoked or hit its quota, and
 * somebody running their own server reasonably wants nothing of ours in their
 * setup at all — including the token their phone fetches artwork with.
 *
 * Metadata NEVER passes through the community server, so this cannot live
 * there: the phone asks TMDB directly, and the token has to be on the phone.
 *
 * Blank means the bundled one, which is what every store install uses.
 */
export function userTmdbToken(): string {
  return (getMeta('userTmdbToken') || '').trim();
}

export function activeTmdbToken(): string {
  return userTmdbToken() || BUNDLED;
}

export function setUserTmdbToken(token: string): void {
  setMeta('userTmdbToken', token.trim());
}

/**
 * Does this token actually work?
 *
 * Asked BEFORE it is saved, because self-hosting requires a reader's own keys
 * and a rejected one would leave an app with no artwork and no titles and no
 * explanation. `/configuration` is the cheapest authenticated call TMDB has.
 *
 * Only a 401 means the token is wrong. A timeout or a 5xx is the network, and
 * refusing a good token because a train went into a tunnel would be worse than
 * accepting a bad one — that comes back as missing posters, this comes back as
 * "your key is invalid" about a key that is not.
 */
export async function checkTmdbToken(token: string): Promise<'ok' | 'bad' | 'unreachable'> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch('https://api.themoviedb.org/3/configuration', {
      headers: { Authorization: `Bearer ${token.trim()}` },
      signal: ctrl.signal,
    });
    if (res.ok) return 'ok';
    return res.status === 401 || res.status === 403 ? 'bad' : 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * TWO ADDRESSES FOR ONE API (2.4.3, Loverank 15 Nov). Some providers block
 * `api.themoviedb.org` (Jio, in India, is the known case): every TMDB request
 * fails, search shows TheTVDB alone, and a film only TMDB knows is "No
 * matches". TMDB serves the same API at `api.tmdb.org` for exactly this. A
 * network failure on one tries the other once, and the one that answered is
 * remembered so the next launch does not wait on the blocked one first.
 */
const TMDB_HOSTS = ['api.themoviedb.org', 'api.tmdb.org'] as const;
const TMDB_HOST_KEY = 'tmdbHost';
let tmdbHost: string | null = null;

function currentTmdbHost(): string {
  if (tmdbHost == null) {
    const stored = getMeta(TMDB_HOST_KEY);
    tmdbHost = stored && (TMDB_HOSTS as readonly string[]).includes(stored) ? stored : TMDB_HOSTS[0];
  }
  return tmdbHost;
}

/** Not TMDB: a reply that says it is something other than JSON (a provider's block page). No type at all is given the benefit of the doubt. */
const notJson = (r: Response): boolean => {
  const type = r.headers?.get?.('content-type');
  return type != null && !type.includes('json');
};

async function tmdbFetch(host: string, path: string): Promise<Response> {
  // a stuck request must never hang the whole import — abort after 15s so
  // pool() records it as a (retryable) miss and moves on
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    return await fetch(`https://${host}/3${path}`, {
      headers: { Authorization: `Bearer ${activeTmdbToken()}` },
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function tmdb<T = Record<string, unknown>>(path: string): Promise<T> {
  // AND THE 15s IS NOT ENOUGH ON ITS OWN. `pool` runs ten of these at a time
  // and swallows each failure, so an unreachable TMDB costs a 500-show library
  // twelve minutes of timeouts before the import gives up — see
  // `net-circuit.ts`. The breaker is asked BEFORE the request, so the four
  // hundredth call can act on what the first ten learned.
  netGuard();
  const host = currentTmdbHost();
  let res: Response;
  try {
    // BLOCKED LOOKS LIKE EITHER no connection at all, or a provider's own
    // page instead of TMDB: TMDB answers in JSON even when it says no.
    let blocked = false;
    try {
      res = await tmdbFetch(host, path);
      blocked = notJson(res);
    } catch (err) {
      if (!isNetworkError(err)) throw err;
      blocked = true;
      res = undefined as unknown as Response;
    }
    if (blocked) {
      const other = TMDB_HOSTS.find((h) => h !== host)!;
      const alt = await tmdbFetch(other, path);
      if (!notJson(alt)) {
        tmdbHost = other;
        setMeta(TMDB_HOST_KEY, other);
      }
      res = alt;
    }
  } catch (err) {
    if (isNetworkError(err)) netUnreachable();
    throw err;
  }
  // A RESPONSE, whatever its status. A 404 says the server is alive and the
  // show is not there; counting that as a network failure would let a
  // library of obscure titles convince the app it is offline.
  netReachable();
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return (await res.json()) as T;
}

/**
 * A LOOKUP PASS THAT A NETWORK DROP CANNOT EMPTY. The circuit breaker is right
 * for background fetches: ten failures in a row and it stops asking for 30 s.
 * Inside an import that is a disaster: the pool races through every remaining
 * item in that window, each one refused at once, and they all come out "not
 * found" (one user: 1,368 of 1,370 shows, posters and stats gone). So: run the
 * pass; if the breaker opened during it, wait until TMDB answers again, then
 * run it again over what is still unresolved. Up to two more passes, and a
 * phone that stays offline gives up after about a minute each time.
 */
export async function lookupWithRetry<T>(
  all: T[],
  worker: (item: T) => Promise<unknown>,
  unresolved: (item: T) => boolean,
  concurrency: number,
  onEach?: (done: number, total: number) => void,
): Promise<void> {
  let list = all;
  for (let pass = 0; pass < 3 && list.length > 0; pass++) {
    netClose(); // judge this pass on its own requests, not on an earlier host's
    const before = netTrips();
    await pool(list, worker, pass === 0 ? concurrency : Math.max(2, Math.floor(concurrency / 2)), onEach);
    if (netTrips() === before) return; // the network held: what is left is genuinely unmatched
    list = all.filter(unresolved);
    if (!(await waitForTmdb(60_000))) return;
  }
}

/** Polls TMDB until it answers or `maxMs` passes. True once it answers. */
async function waitForTmdb(maxMs: number): Promise<boolean> {
  const end = Date.now() + maxMs;
  while (Date.now() < end) {
    if ((await checkTmdbToken(activeTmdbToken())) !== 'unreachable') return true;
    await new Promise((r) => setTimeout(r, 4000));
  }
  return false;
}

/** Run tasks with limited concurrency, reporting progress after each. */
export async function pool<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency: number,
  onEach?: (done: number, total: number) => void,
): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  let done = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await worker(items[i]);
      } catch {
        out[i] = null;
      }
      done++;
      onEach?.(done, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return out;
}
