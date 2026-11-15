/**
 * The tracking half of every shared list (2.0.0 as "Watching together";
 * every shared list since 2.4.3 — spec 2026-11-16-shared-lists-tracking).
 *
 * WHAT LEAVES THE PHONE: ONE CURSOR per show item of a shared list I have
 * turned "Show which episode I'm on" ON in — the furthest episode of that
 * show I have marked watched (`furthestWatched`), overwritten on every change,
 * deleted when I stop. No dates, no list of episodes, no other shows — there
 * is still no watch history on the server. A list I have not opted in to
 * (`tracking !== true` on its index row) gets NOTHING, not even a request the
 * server would refuse; a film never has a position.
 *
 * The index row carries every item (`refs`), so a show is tracked without a
 * detail read; a server too old to send `refs` falls back to what 2.4.2 did
 * (togethers only, by the one show the row names).
 *
 * NOTHING HAPPENS FOR ANYBODY ELSE. Every path returns before any I/O unless
 * this account is joined AND has stamped `communityTogetherActive`. Steady
 * state is zero requests too: a position is sent only when its stamp differs.
 *
 * THE NAMES STAY "together" (module, `communityTogether*` keys, `together.*`
 * copy): renaming them is churn with a sign-out-key migration attached and
 * buys nothing anybody sees. Every key is one JSON value named `community…`,
 * so it rides the sign-out and deletion lists (`account.test.ts`); the sent
 * map carries the profile it was sent AS — the three-bugs-one-shape lesson
 * in CLAUDE.md: a stamp that records what was sent but not to whom.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { track } from '@/analytics';
import { ApiError, api } from '@/api';
import { getProfileId, getToken, isJoined } from '@/community-session';
import {
  fetchSharedList,
  fetchSharedLists,
  setMarkTogether,
  setSharedTracking,
  type MarkTogether,
  type SharedListDetail,
  type SharedListRow,
} from '@/community-shared-lists';
import { furthestWatched, getMeta, getShowBrief, markWatchedMany, notifyRemoteChange, onLocalChange, onRemoteChange, setMeta, showWatchCount } from '@/db';
import { showMeta } from '@/metadata';
import { isPlus, PLUS_AVAILABLE } from '@/plus';
import {
  catchUpEpisodes,
  comparePositions,
  listsContaining,
  positionStamp,
  resolveTogetherShow,
  togetherCards,
  trackedEntries,
  tracksIn,
  trackingOthers,
  type ShowResolution,
  type TogetherCard,
} from '@/together-pure';

const ACTIVE_KEY = 'communityTogetherActive';
/** `[{ listId, tvdbId, itemId? }]` — which togethers this account is in, one entry per SHOW (2.4.1). */
const SHOWS_KEY = 'communityTogetherShows';
/** `{ owner, sent: { [itemId]: "2:4" | "none" } }` — what the server was last told. */
const SENT_KEY = 'communityTogetherSent';
/** `{ [listId]: SharedListDetail }` — the last detail, read synchronously by the show page. */
const DETAILS_KEY = 'communityTogetherDetails';
/** When the index was last read, for the once-a-day refresh at launch. */
const INDEX_AT_KEY = 'communityTogetherIndexAt';
/** `{ owner, caught: { [listId]: "memberId:2:4" } }` — the lead each catch-up last followed. */
const CAUGHT_KEY = 'communityTogetherCaught';
/** Every shared list's index row (2.4.3), for the band, the "· Plus" label and add-to-list's ticks. */
const INDEX_KEY = 'communitySharedIndex';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The sync idiom's debounce (`device-sync.ts`): a season ticked off in one go is one send. */
const PUSH_AFTER_MS = 1200;

/**
 * `title`/`poster`/`members` come from the index row, for the Profile block;
 * `owned` from its `is_owner`, for the "· Plus" labels (`startsPlus`).
 */
type Entry = {
  listId: string;
  tvdbId: number;
  itemId?: string;
  title?: string | null;
  poster?: string | null;
  members?: number;
  owned?: boolean;
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = getMeta(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const readShows = (): Entry[] => readJson<Entry[]>(SHOWS_KEY, []).filter((e) => e && typeof e.listId === 'string');
const writeShows = (e: Entry[]) => setMeta(SHOWS_KEY, JSON.stringify(e));
const readDetails = (): Record<string, SharedListDetail> => readJson(DETAILS_KEY, {});
const readIndex = (): SharedListRow[] => readJson<SharedListRow[]>(INDEX_KEY, []).filter((r) => r && typeof r.id === 'string');
const writeIndex = (rows: readonly SharedListRow[]) => setMeta(INDEX_KEY, JSON.stringify(rows));

/** The last shared-lists index any screen fetched — no request. Empty before the first. */
export function cachedSharedIndex(): SharedListRow[] {
  return readIndex();
}
const writeDetails = (d: Record<string, SharedListDetail>) => setMeta(DETAILS_KEY, JSON.stringify(d));

function readSent(): Record<string, string> {
  const v = readJson<{ owner?: string; sent?: Record<string, string> }>(SENT_KEY, {});
  // Sent as somebody else: worth nothing to this account.
  return v.owner === getProfileId() && v.sent ? v.sent : {};
}
const writeSent = (sent: Record<string, string>) => setMeta(SENT_KEY, JSON.stringify({ owner: getProfileId(), sent }));

const active = () => isJoined() && getMeta(ACTIVE_KEY) === '1';

function readCaught(): Record<string, string> {
  const v = readJson<{ owner?: string; caught?: Record<string, string> }>(CAUGHT_KEY, {});
  return v.owner === getProfileId() && v.caught ? v.caught : {};
}
const writeCaught = (caught: Record<string, string>) => setMeta(CAUGHT_KEY, JSON.stringify({ owner: getProfileId(), caught }));

// ── listeners: the `community-feed` pattern ─────────────────────────────────

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Called whenever the cached togethers change (a catch-up, a publish). Returns the unsubscribe. */
export function onTogetherChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ── what this phone holds ───────────────────────────────────────────────────

function resolve(key: number): ShowResolution {
  return resolveTogetherShow(
    key,
    (id) => getShowBrief(id) != null || showWatchCount(id) > 0,
    (id) => {
      const to = Number(getMeta(`showRemap:${id}`));
      return Number.isFinite(to) && to > 0 ? to : null;
    },
  );
}

/**
 * Where a together's show stands on this phone: `local` (tracked — progress is
 * read and sent), `absent` (never added — "Add to my shows"), or `unreadable`
 * (re-keyed somewhere the library no longer holds — the dim "can't read your
 * progress" line; reported, never a wrong number sent).
 */
export function togetherShowState(tvdbKey: number): ShowResolution['kind'] {
  return resolve(tvdbKey).kind;
}

/** The togethers about one show page, by the page's own id or the id it was re-keyed to. */
function entriesFor(tvdbId: number): Entry[] {
  return readShows().filter((e) => {
    if (e.tvdbId === tvdbId) return true;
    const r = resolve(e.tvdbId);
    return r.kind === 'local' && r.id === tvdbId;
  });
}

/** A list worth drawing as a race: I share my episode there and somebody else does too. */
const racing = (d: SharedListDetail | undefined): d is SharedListDetail => d != null && tracksIn(d) && trackingOthers(d).length > 0;

export function cachedTogethersFor(tvdbId: number): SharedListDetail[] {
  const details = readDetails();
  const ids = [...new Set(entriesFor(tvdbId).map((e) => e.listId))];
  return ids.map((id) => details[id]).filter(racing);
}

export function cachedTogether(listId: string): SharedListDetail | null {
  return readDetails()[listId] ?? null;
}

/**
 * The Profile's "Watching together" block (22 Oct): up to three, from the
 * cache only — no request. A show the index named without a title takes the
 * library's name and poster.
 */
export function profileTogethers(): TogetherCard[] {
  const details = readDetails();
  // The strip's rule (2.4.3): only where I and at least one other member share our episode.
  return togetherCards(readShows().filter((e) => racing(details[e.listId])), details).map((c) => {
    if (c.title && c.poster) return c;
    const local = getShowBrief(c.tvdbId);
    return { ...c, title: c.title ?? local?.name ?? null, poster: c.poster ?? local?.poster ?? null };
  });
}

/**
 * Everything the block draws from, as one string — the Profile tab passes it
 * as the block's `data` so the React Compiler redraws it when any of it moves
 * (the `setPuzzleSnap` pattern). Empty when the block has nothing to show.
 */
export function profileTogetherSnapshot(): string {
  if (togetherHiddenOnProfile()) return '';
  const cards = profileTogethers();
  if (cards.length === 0) return '';
  const details = readDetails();
  return JSON.stringify(
    cards.map((c) => [c, details[c.listId]?.items.find((i) => Number(i.target_key) === c.tvdbId)?.positions ?? furthestWatched(c.tvdbId)]),
  );
}

/**
 * The owner's "show it on my profile" switch, ON THIS PHONE (22 Oct). Not in
 * `hidden_sections`: the server answers 400 to a section id it does not know,
 * and one unknown id there would fail every other switch's save with it. When
 * the Worker learns 'together', this can move there.
 */
export const TOGETHER_HIDDEN_KEY = 'profileTogetherHidden';
export const togetherHiddenOnProfile = (): boolean => getMeta(TOGETHER_HIDDEN_KEY) === '1';
export function setTogetherHiddenOnProfile(hidden: boolean): void {
  setMeta(TOGETHER_HIDDEN_KEY, hidden ? '1' : '0');
}

// ── keeping the memberships current ─────────────────────────────────────────

/**
 * The shared-lists index a screen (or the daily launch read) just fetched —
 * costs no request of its own. Cached whole for the band and add-to-list;
 * its tracked shows (`trackedEntries`: opted-in lists only) become the
 * entries the publisher sends a cursor for.
 */
export function noteTogetherIndex(rows: readonly SharedListRow[]): void {
  writeIndex(rows);
  const tracked = trackedEntries(rows);
  if (tracked.length > 0) setMeta(ACTIVE_KEY, '1');
  const old = readShows();
  writeShows(
    rows.flatMap((r) => {
      const mine = tracked.filter((e) => e.listId === r.id);
      if (mine.length === 0) return [];
      const known = old.filter((e) => e.listId === r.id);
      /*
       * NO `refs` (an older server): the row names its first show only. The
       * entries an earlier detail filled in name every one, with item ids;
       * kept while their count still matches the row.
       */
      if (!r.refs) {
        const withIds = known.filter((e) => e.itemId != null);
        if (r.items > 1 && withIds.length === r.items) return withIds.map((e) => ({ ...e, members: r.members, owned: r.is_owner }));
        return mine.map((e) => ({
          ...e,
          itemId: r.items > 1 ? undefined : known[0]?.itemId,
          title: r.show?.title ?? null,
          poster: r.show?.poster ?? null,
        }));
      }
      // Titles and posters are not in `refs`; keep what a detail told us.
      return mine.map((e) => {
        const was = known.find((k) => k.itemId === e.itemId);
        return { ...e, title: was?.title ?? null, poster: was?.poster ?? null };
      });
    }),
  );
  // A list that left the index (deleted by its owner, or left elsewhere) leaves the cache.
  const details = readDetails();
  for (const id of Object.keys(details)) if (!rows.some((r) => r.id === id)) delete details[id];
  writeDetails(details);
  setMeta(INDEX_AT_KEY, String(Date.now()));
  emit();
  schedulePublish();
}

/** A detail just fetched by a screen. Members only: a visitor has no position to send. */
export function noteTogetherDetail(d: SharedListDetail): void {
  if (d.is_member === false || !d.items.some((i) => i.target_source === 'tvdb')) return;
  const details = readDetails();
  details[d.id] = d;
  writeDetails(details);
  const all = readShows();
  const prev = all.find((e) => e.listId === d.id);
  const shows = all.filter((e) => e.listId !== d.id);
  // Not sharing my episode here: no entry, so nothing is ever sent for it.
  if (!tracksIn(d)) {
    if (prev) writeShows(shows);
    emit();
    return;
  }
  setMeta(ACTIVE_KEY, '1');
  // In its old place: the Profile block lists them in the index's order.
  const at = prev ? all.indexOf(prev) : shows.length;
  // One entry per SHOW, oldest first (the server sends newest first), each
  // with its own item id: every show has its own cursor to send (2.4.1).
  // A film has no position and never gets an entry.
  const entries = [...d.items].reverse().filter((item) => item.target_source === 'tvdb').map((item) => ({
    ...prev,
    listId: d.id,
    tvdbId: Number(item.target_key),
    itemId: item.id,
    title: item.title,
    poster: item.poster,
    members: d.members.length,
  }));
  shows.splice(at, 0, ...entries);
  writeShows(shows);
  catchUp(d);
  emit();
  schedulePublish();
}

/**
 * "MARK IT FOR BOTH OF US" (2.4.0): when EVERY member has it on, the member
 * furthest ahead moves my own library up to them — the episodes they have
 * passed and I have not, dated by when they got there. Runs on every fresh
 * detail: opening the together, the show page, and the launch / foreground
 * refresh in `syncTogetherIfNeeded`. No push, no history: their cursor is all
 * there is, and it is all the server already holds.
 *
 * Through `markWatchedMany`, the path every other mark takes, so the counters,
 * sync ops and widgets follow; my new cursor then goes up by the ordinary
 * publish that a local change schedules.
 *
 * ONCE PER MOVE OF THE LEAD. The lead it followed is remembered, so un-ticking
 * an episode here afterwards stays un-ticked until the partner moves again —
 * otherwise every open would quietly put it back. Forward only besides
 * (`catchUpEpisodes`): it never un-marks anything.
 */
function catchUp(d: SharedListDetail): void {
  // Only while I share my own episode here: the server's `all` already says so; the phone checks too.
  if (d.mark_together?.all !== true || !tracksIn(d)) return;
  const me = d.members.find((m) => m.is_me);
  const caught = readCaught();
  let marked = false;
  // Every show in it (2.4.1); the newest-first order does not matter here.
  for (const item of d.items) {
    // A film's key is its name: it has no position and is never marked from here.
    if (item.target_source !== 'tvdb') continue;
    try {
      const r = resolve(Number(item.target_key));
      if (r.kind !== 'local') continue;
      const lead = (item.positions ?? [])
        .filter((p) => p.member_id !== me?.id)
        .sort((a, b) => comparePositions(a, b))[0];
      if (!lead) continue;
      const stamp = `${lead.member_id}:${lead.season}:${lead.episode}`;
      // Per show now; a one-show together from 2.4.0 kept its stamp under the list id.
      const key = `${d.id}:${item.id}`;
      if ((caught[key] ?? (d.items.length === 1 ? caught[d.id] : undefined)) === stamp) continue;
      const counts: Record<number, number | undefined> = {};
      for (const [n, sv] of Object.entries(showMeta(r.id)?.seasons ?? {})) counts[Number(n)] = sv?.count;
      const todo = catchUpEpisodes(furthestWatched(r.id), lead, counts);
      // A season length not known yet: no stamp, so the next open tries again.
      if (todo == null) continue;
      if (todo.length > 0) {
        // The server's `datetime('now')` or an ISO string; the column wants UTC
        // as "YYYY-MM-DD HH:MM:SS". Anything else: now, rather than a bad date.
        const at = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d/.test(lead.updated_at)
          ? lead.updated_at.slice(0, 19).replace('T', ' ')
          : undefined;
        markWatchedMany(r.id, todo, at);
        marked = true;
        track('together_catch_up');
      }
      caught[key] = stamp;
    } catch {
      // Best effort: the next open tries again.
    }
  }
  writeCaught(caught);
  // The show page is already open when its own fetch lands here.
  if (marked) notifyRemoteChange();
}

/** No longer sending for this list; its cached detail stays for the screens. */
function dropEntries(listId: string): void {
  writeShows(readShows().filter((e) => e.listId !== listId));
  emit();
}

/** Left, deleted, or answered 404: off this phone's books. */
export function forgetTogether(listId: string): void {
  writeShows(readShows().filter((e) => e.listId !== listId));
  const details = readDetails();
  delete details[listId];
  writeDetails(details);
  emit();
}

/** One show of a list answered 404/400: that entry only, the list's other shows keep going. */
function forgetTogetherItem(listId: string, itemId: string): void {
  writeShows(readShows().filter((e) => !(e.listId === listId && e.itemId === itemId)));
  emit();
}

/** Joined any shared list by code. Shape-only analytics: that it happened, never which. */
export function noteTogetherJoined(): void {
  setMeta(ACTIVE_KEY, '1');
  track('shared_join');
}

/**
 * MY "SHOW WHICH EPISODE I'M ON" for one list (2.4.3, D9). Off is immediate
 * on this phone as well as on the server: this list's entries, sent stamps,
 * catch-up stamps and cached positions go at once, so nothing more is sent
 * and nothing of the others is shown. On re-reads the detail and publishes.
 */
export async function setTracking(listId: string, on: boolean, from: 'prompt' | 'switch'): Promise<void> {
  await setSharedTracking(listId, on);
  track('shared_tracking', { on: on ? 1 : 0, from });
  writeIndex(readIndex().map((r) => (r.id === listId ? { ...r, tracking: on } : r)));
  if (on) {
    setMeta(ACTIVE_KEY, '1');
    try {
      noteTogetherDetail(await fetchSharedList(listId));
    } catch {
      // Offline: the next index or open files the shows.
    }
    schedulePublish();
    return;
  }
  const all = readShows();
  const gone = new Set(all.filter((e) => e.listId === listId && e.itemId).map((e) => e.itemId!));
  writeShows(all.filter((e) => e.listId !== listId));
  const sent = readSent();
  for (const id of gone) delete sent[id];
  writeSent(sent);
  const caught = readCaught();
  for (const k of Object.keys(caught)) if (k === listId || k.startsWith(`${listId}:`)) delete caught[k];
  writeCaught(caught);
  const details = readDetails();
  const d = details[listId];
  if (d) {
    // The server also turned my Mark-for-both off and stopped serving positions to me.
    const { mark_together: _drop, ...rest } = d;
    details[listId] = {
      ...rest,
      members: d.members.map((m) => (m.is_me ? { ...m, tracking: false } : m)),
      items: d.items.map((i) => (i.positions ? { ...i, positions: [] } : i)),
    };
    writeDetails(details);
  }
  emit();
}

/**
 * Whether starting another one would be Plus, AS FAR AS THIS PHONE CAN TELL —
 * for the "· Plus" on the buttons only, never as a gate.
 *
 * THE FIRST ONE IS FREE, and the SERVER counts it: one a person
 * started, live or deleted after somebody joined it. The phone knows only the
 * live ones it has seen in an index, so a deleted one is missed and the label
 * reads plain; the server's `plus_required` still opens the paywall. A label
 * that is sometimes too quiet costs nothing; one that says Plus to somebody
 * whose first one is free would talk them out of it.
 */
export function startsPlus(): boolean {
  // One free shared list across both old kinds (2.4.3): any list I own counts.
  return !isPlus() && readIndex().some((r) => r.is_owner);
}

/**
 * Start one. The first is free and the server decides the rest (2.4.0, was
 * Plus every time — D11): a `plus_required` is the paywall, the
 * `shared/create` pattern. Null when it did not happen. Resolves to the
 * existing one when I already own a together for this show.
 */
export async function startTogether(show: {
  tvdbId: number;
  title: string;
  poster: string | null;
}): Promise<{ id: string } | null> {
  /*
   * ONE PER SHOW (22 Oct). Tapping "Watch together" again on a show I already
   * started one for opens that one rather than a duplicate. Asked of the
   * server's index, not the cache, and before the create the server may
   * refuse: a lapsed Plus owner can still open the one they have.
   */
  const rows = await fetchSharedLists();
  noteTogetherIndex(rows);
  // A together of several shows that already holds this one (2.4.1).
  const inGroup = readShows().find((e) => {
    if (e.tvdbId === show.tvdbId) return true;
    const r = resolve(e.tvdbId);
    return r.kind === 'local' && r.id === show.tvdbId;
  });
  if (inGroup) return { id: inGroup.listId };
  const token = await getToken();
  if (!token) throw new ApiError('unauthenticated', 401, 'Not signed in.');
  try {
    const r = await api<{ id: string; invite_code: string }>('/v1/shared-lists', {
      method: 'POST',
      token,
      body: {
        kind: 'together',
        item: { target_source: 'tvdb', target_key: String(show.tvdbId), title: show.title, poster: show.poster },
      },
    });
    setMeta(ACTIVE_KEY, '1');
    writeShows([
      ...readShows().filter((e) => e.listId !== r.id),
      { listId: r.id, tvdbId: show.tvdbId, title: show.title, poster: show.poster, members: 1, owned: true },
    ]);
    track('together_create');
    // The creator may be halfway through already: publish without waiting for a tick.
    schedulePublish();
    return r;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'plus_required') {
      if (PLUS_AVAILABLE) router.push('/paywall?from=together');
      else {
        // Lazy, like `requirePlus`'s free-month: this module's tests run in
        // plain Node, and only this rare branch needs React Native.
        /* eslint-disable @typescript-eslint/no-require-imports */
        const { Alert } = require('react-native') as typeof import('react-native');
        const { t } = require('@/i18n') as typeof import('@/i18n');
        /* eslint-enable @typescript-eslint/no-require-imports */
        Alert.alert(t('together.title'), t('together.plusSoon'));
      }
      return null;
    }
    throw e;
  }
}

// ── publishing my cursor ────────────────────────────────────────────────────

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
/** A change that landed mid-run: run once more at the end rather than lose it. */
let again = false;

function schedulePublish(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void publishPositions();
  }, PUSH_AFTER_MS);
}

/** Put my new position into the cached detail, so the strip moves with the tap. */
function patchMine(listId: string, itemId: string, season: number | null, episode: number | null): void {
  const details = readDetails();
  const d = details[listId];
  const me = d?.members.find((m) => m.is_me);
  if (!d || !me) return;
  d.items = d.items.map((it) => {
    if (it.id !== itemId) return it;
    const rest = (it.positions ?? []).filter((p) => p.member_id !== me.id);
    return {
      ...it,
      positions:
        season == null || episode == null
          ? rest
          : [...rest, { member_id: me.id, season, episode, updated_at: new Date().toISOString() }],
    };
  });
  writeDetails(details);
}

/**
 * Tell the server where I am in every together — only where it changed.
 *
 * A compare of two short strings per together when nothing moved, so it is
 * safe to call from every tick, launch and foreground. A 404 means the list is
 * gone or I am no longer in it: it is dropped, not retried for ever.
 */
export async function publishPositions(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  if (!active()) return;
  running = true;
  again = false;
  let changed = false;
  try {
    const token = await getToken();
    if (!token) return;
    for (const entry of readShows()) {
      // Dropped earlier in this run (a tracking_off on its list's other show).
      if (!readShows().some((e) => e.listId === entry.listId && e.itemId === entry.itemId)) continue;
      const itemId = entry.itemId;
      try {
        if (!itemId) {
          // The index carries no item id; the first open of the detail does.
          const d = await fetchSharedList(entry.listId);
          noteTogetherDetail(d);
          // The detail filed every show with its id; the rerun below sends them.
          if (d.items.length > 0) again = true;
          continue;
        }
        const r = resolve(entry.tvdbId);
        if (r.kind === 'unreadable') continue;
        const pos = r.kind === 'local' ? furthestWatched(r.id) : null;
        const stamp = positionStamp(pos);
        const sent = readSent();
        // Never sent and nothing to say: the server already shows "Not started".
        if (sent[itemId] === stamp || (sent[itemId] == null && pos == null)) continue;
        const path = `/v1/shared-lists/${encodeURIComponent(entry.listId)}/items/${encodeURIComponent(itemId)}/position`;
        if (pos) await api(path, { method: 'PUT', token, body: { season: pos.season, episode: pos.episode } });
        else await api(path, { method: 'DELETE', token });
        writeSent({ ...readSent(), [itemId]: stamp });
        patchMine(entry.listId, itemId, pos?.season ?? null, pos?.episode ?? null);
        changed = true;
      } catch (e) {
        if (e instanceof ApiError) {
          // The server says I do not share my episode there: the next index agrees.
          if (e.code === 'tracking_off') dropEntries(entry.listId);
          // No item id: the DETAIL said 404, so the list is gone or I left it.
          else if (!itemId && e.code === 'not_found') forgetTogether(entry.listId);
          // That show left the list (404), or is not a show (400): that entry only.
          else if (itemId && (e.code === 'not_found' || e.status === 400)) forgetTogetherItem(entry.listId, itemId);
        }
        // Anything else (offline, a timeout): the stamp is unchanged, so the
        // next tick, launch or foreground tries again.
      }
    }
  } finally {
    running = false;
    if (changed) emit();
    if (again) schedulePublish();
  }
}

/**
 * Launch and foreground. Returns before any I/O for everybody not in a
 * together; refreshes the index once a day; then publishes whatever changed
 * while the app was shut (an import, Siri, another app's sync).
 */
export async function syncTogetherIfNeeded(): Promise<void> {
  /*
   * A MEMBER NOT YET KNOWN TO BE IN ONE IS ASKED TOO, once a day (21 Oct).
   * `active()` is set only by an index some screen fetched, so a second device
   * of the same account showed no together strip on a show page until Lists
   * was opened. The stamp is per account (cleared on sign-out), so a fresh
   * sign-in asks on its first launch or foreground; one request a day after.
   */
  if (!isJoined()) return;
  const at = Number(getMeta(INDEX_AT_KEY) ?? '');
  if (!Number.isFinite(at) || Date.now() - at > DAY_MS) {
    try {
      noteTogetherIndex(await fetchSharedLists());
      // `noteTogetherIndex` stamps only when there is a together to note.
      setMeta(INDEX_AT_KEY, String(Date.now()));
    } catch {
      // Offline: the cached memberships still publish.
    }
  }
  if (!active()) return;
  /*
   * THE CATCH-UP ON OPENING THE APP (2.4.0), for the togethers where everyone
   * said "mark it for both of us" — the cached detail says which. One detail
   * each, and only for them: nobody else pays a request for it.
   */
  const details = readDetails();
  for (const listId of [...new Set(readShows().map((e) => e.listId))]) {
    /*
     * Mark-for-both on, or never read on this phone (2.4.3): the index gives
     * item ids now, so a detail is no longer fetched by the publisher, and the
     * strip and Profile block need one to know who else shares their episode.
     */
    if (details[listId] && details[listId].mark_together?.all !== true) continue;
    try {
      noteTogetherDetail(await fetchSharedList(listId));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not_found') forgetTogether(listId);
    }
  }
  await publishPositions();
}

/**
 * My "Mark it for both of us" switch (2.4.0). The answer carries whether
 * everybody now has it on; when they do, catching up starts at once.
 */
export async function setTogetherMarkTogether(listId: string, on: boolean): Promise<MarkTogether> {
  const mark = await setMarkTogether(listId, on);
  track('together_mark_together', { on: on ? 1 : 0 });
  const d = readDetails()[listId];
  if (d) noteTogetherDetail({ ...d, mark_together: mark });
  return mark;
}

let wired = false;
/** Once, from `_layout.tsx`: every local or synced change to the library may move a cursor. */
export function startTogetherSync(): void {
  if (wired) return;
  wired = true;
  const poke = () => {
    if (getMeta(ACTIVE_KEY) === '1') schedulePublish();
  };
  onLocalChange(poke);
  onRemoteChange(poke);
}

/**
 * The togethers for one show, for the show page: the cache at once, a fresh
 * detail on every focus (one request per open, no polling — D12).
 *
 * STATE REACT SETS, never a render-time read plus a counter: the React
 * Compiler would memoise the read away (CLAUDE.md).
 */
export function useTogethersFor(tvdbId: number): SharedListDetail[] {
  const [lists, setLists] = useState<SharedListDetail[]>(() => cachedTogethersFor(tvdbId));
  useEffect(() => {
    const fn = () => setLists(cachedTogethersFor(tvdbId));
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [tvdbId]);
  useFocusEffect(
    useCallback(() => {
      setLists(cachedTogethersFor(tvdbId));
      if (!active()) return;
      for (const { listId: id } of entriesFor(tvdbId)) {
        fetchSharedList(id)
          .then(noteTogetherDetail)
          .catch((e: unknown) => {
            if (e instanceof ApiError && e.code === 'not_found') forgetTogether(id);
          });
      }
    }, [tvdbId]),
  );
  return lists;
}

/**
 * The shared lists holding one title, for the "In your shared lists" band
 * (2.4.3). FROM THE CACHE ONLY — the index is refreshed by Lists, add-to-list
 * and the daily launch read; the band never pays a request of its own.
 *
 * State React sets, followed through `onTogetherChange` (every index write
 * emits): never a render-time read plus a counter (CLAUDE.md, React Compiler).
 */
export function useSharedListsWith(title: { kind: 'show'; tvdbId: number } | { kind: 'film'; name: string }): SharedListRow[] {
  const kind = title.kind;
  const key = title.kind === 'show' ? title.tvdbId : title.name;
  const [lists, setLists] = useState<SharedListRow[]>([]);
  useEffect(() => {
    const read = () =>
      setLists(
        listsContaining(
          readIndex(),
          kind === 'film'
            ? { kind: 'film', name: String(key) }
            : {
                kind: 'show',
                sameShow: (k) => {
                  if (k === key) return true;
                  const r = resolve(k);
                  return r.kind === 'local' && r.id === key;
                },
              },
        ),
      );
    read();
    listeners.add(read);
    return () => {
      listeners.delete(read);
    };
  }, [kind, key]);
  return lists;
}
