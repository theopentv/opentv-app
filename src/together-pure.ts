/**
 * Watching together — the decisions, with nothing to import (2.0.0,
 * DESIGN-community §2). `community-together.ts` does the I/O; everything here
 * is a plain function of its arguments so jest can hold it to account in the
 * preset-free Node runner.
 *
 * A POSITION IS A CURSOR, NOT A HISTORY: the furthest (season, episode) a
 * member has marked watched in one show, overwritten on every change. Null
 * means "not started", and is a real answer rather than a missing one.
 */

import type { SharedListRow, SharedRef } from '@/community-shared-lists';

export type Position = { season: number; episode: number };

/** "S2E4", or null for not started — the caller says "Not started" in its own language. */
export function positionLabel(p: Position | null | undefined): string | null {
  return p ? `S${p.season}E${p.episode}` : null;
}

/**
 * What was last sent, as one comparable string. `none` for null, so "nothing
 * watched" and "never sent" (no stamp at all) stay two different states:
 * the first owes a DELETE once, the second owes nothing.
 */
export function positionStamp(p: Position | null): string {
  return p ? `${p.season}:${p.episode}` : 'none';
}

/** Furthest first, not-started last. A plain comparator for `sort`. */
export function comparePositions(a: Position | null, b: Position | null): number {
  if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
  return b.season - a.season || b.episode - a.episode;
}

/**
 * Episodes into the show, counting from S1E1 — null when a season it has to
 * cross has no known length. Not started is 0.
 */
function absolute(p: Position | null, counts: Readonly<Record<number, number | undefined>>): number | null {
  if (p == null) return 0;
  let n = p.episode;
  for (let s = 1; s < p.season; s++) {
    const c = counts[s];
    if (c == null || !(c > 0)) return null;
    n += c;
  }
  return n;
}

/**
 * How many episodes `theirs` is ahead of `mine` (negative when behind), or null
 * when it cannot be said honestly.
 *
 * INSIDE ONE SEASON NO LENGTHS ARE NEEDED — S2E4 is two ahead of S2E2 whatever
 * the season holds. Across seasons it needs every season length in between
 * (`showMeta(id).seasons[n].count`); with one missing the strip falls back to
 * the bare labels rather than guessing a number.
 */
export function aheadBy(
  theirs: Position | null,
  mine: Position | null,
  counts: Readonly<Record<number, number | undefined>>,
): number | null {
  if (theirs && mine && theirs.season === mine.season) return theirs.episode - mine.episode;
  const a = absolute(theirs, counts);
  const b = absolute(mine, counts);
  return a == null || b == null ? null : a - b;
}

export type TogetherSummary =
  | { kind: 'ahead'; name: string; count: number }
  | { kind: 'behind'; name: string; count: number }
  | { kind: 'level'; name: string }
  | { kind: 'labels'; name: string; theirs: Position | null; mine: Position | null }
  | { kind: 'alone' };

/**
 * The one line under the faces, against the FURTHEST other member: with three
 * friends, the useful news is how far the leader is, not an average.
 */
export function togetherSummary(
  members: readonly { name: string; isMe: boolean; position: Position | null }[],
  counts: Readonly<Record<number, number | undefined>>,
): TogetherSummary {
  const me = members.find((m) => m.isMe);
  const others = members.filter((m) => !m.isMe).sort((a, b) => comparePositions(a.position, b.position));
  const lead = others[0];
  if (!lead) return { kind: 'alone' };
  const mine = me?.position ?? null;
  const d = aheadBy(lead.position, mine, counts);
  if (d == null) return { kind: 'labels', name: lead.name, theirs: lead.position, mine };
  if (d > 0) return { kind: 'ahead', name: lead.name, count: d };
  if (d < 0) return { kind: 'behind', name: lead.name, count: -d };
  return { kind: 'level', name: lead.name };
}

export type ShowResolution = { kind: 'local'; id: number } | { kind: 'absent' } | { kind: 'unreadable' };

/**
 * Which local show a together's TheTVDB id means.
 *
 * THE STALE-ID SPLIT (`remapShowId`): the item carries the id the show had when
 * the together started. If this phone has since re-keyed the show, its watches
 * sit under the new id and the old one leaves a `showRemap:<old>` breadcrumb.
 * Follow it. A chain that ends somewhere the library does not hold is
 * UNREADABLE — progress exists but cannot be found — which is different from
 * ABSENT (never tracked, honestly "Not started"). The first must never publish
 * a value; the second publishes "nothing".
 */
export function resolveTogetherShow(
  key: number,
  known: (id: number) => boolean,
  remap: (id: number) => number | null,
): ShowResolution {
  let id = key;
  const seen = new Set<number>();
  for (let hop = 0; hop < 8; hop++) {
    if (known(id)) return { kind: 'local', id };
    seen.add(id);
    const next = remap(id);
    if (next == null || !(next > 0) || seen.has(next)) return hop === 0 ? { kind: 'absent' } : { kind: 'unreadable' };
    id = next;
  }
  return { kind: 'unreadable' };
}

/** One show this phone tracks in one shared list: what gets a cursor sent. */
export type TrackedEntry = { listId: string; tvdbId: number; itemId?: string; members: number; owned: boolean };

/**
 * WHICH SHOWS SEND A CURSOR (2.4.3): every TheTVDB item of every shared list
 * whose index row says I turned "Show which episode I'm on" ON. Nothing for a
 * list I have not opted in to, and never a film — a film has no position.
 *
 * A row WITHOUT `refs` is an older server, which knows no opt-in: only its
 * togethers published (as a 2.4.2 phone does), by the one show the index
 * names and no item id, so the detail is read on the next publish.
 */
export function trackedEntries(
  rows: readonly Pick<SharedListRow, 'id' | 'kind' | 'show' | 'refs' | 'members' | 'is_owner' | 'tracking'>[],
): TrackedEntry[] {
  return rows.flatMap((r) => {
    const meta = { members: r.members, owned: r.is_owner };
    if (!r.refs) {
      const key = Number(r.show?.target_key);
      return r.kind === 'together' && r.show && key > 0 ? [{ listId: r.id, tvdbId: key, ...meta }] : [];
    }
    if (r.tracking !== true) return [];
    return r.refs.flatMap((ref) => {
      const key = Number(ref.key);
      return ref.source === 'tvdb' && Number.isFinite(key) && key > 0 ? [{ listId: r.id, tvdbId: key, itemId: ref.id, ...meta }] : [];
    });
  });
}

/**
 * The shared lists holding one title, for the "In your shared lists" band. A
 * show by TheTVDB id through `sameShow` (which follows a re-key, as the strip
 * and the publisher do); a film by name, which is what `add-to-list` sends.
 */
export function listsContaining<R extends { refs?: readonly SharedRef[] }>(
  rows: readonly R[],
  title: { kind: 'show'; sameShow: (key: number) => boolean } | { kind: 'film'; name: string },
): R[] {
  return rows.filter((r) =>
    (r.refs ?? []).some((ref) =>
      title.kind === 'film' ? ref.source === 'movie' && ref.key === title.name : ref.source === 'tvdb' && title.sameShow(Number(ref.key)),
    ),
  );
}

export type TogetherCard = { listId: string; tvdbId: number; title: string | null; poster: string | null; members: number };

/**
 * The Profile's "Watching together" rows (22 Oct): at most `max`, in the
 * index's order. The cached detail's show and member list when there is one
 * (it is fresher — fetched on the last open), else what the index row said.
 */
export function togetherCards(
  entries: readonly { listId: string; tvdbId: number; title?: string | null; poster?: string | null; members?: number }[],
  details: Readonly<
    Record<
      string,
      { members: readonly unknown[]; items: readonly { target_source?: string; target_key?: string; title: string | null; poster: string | null }[] } | undefined
    >
  >,
  max = 3,
): TogetherCard[] {
  // ONE CARD PER SHOW (2.4.3): the same show in two lists I track is one row,
  // the first — and so is published once.
  const seen = new Set<number>();
  const unique = entries.filter((e) => {
    if (seen.has(e.tvdbId)) return false;
    seen.add(e.tvdbId);
    return true;
  });
  return unique.slice(0, max).map((e) => {
    const d = details[e.listId];
    // The card's own show: a list may hold several (2.4.1), and films (2.4.3),
    // whose key is a name — "1917" is a film, never TheTVDB id 1917.
    const shows = d?.items.filter((i) => i.target_source == null || i.target_source === 'tvdb') ?? [];
    const item =
      shows.find((i) => i.target_source === 'tvdb' && Number(i.target_key) === e.tvdbId) ?? (shows.length === 1 ? shows[0] : undefined);
    return {
      listId: e.listId,
      tvdbId: e.tvdbId,
      title: item?.title ?? e.title ?? null,
      poster: item?.poster ?? e.poster ?? null,
      members: d ? d.members.length : (e.members ?? 0),
    };
  });
}

/**
 * What a VISITOR may see of them: the show and how many are in it. Never who —
 * the other members are other people — and never where anybody is. Null when
 * there is nothing with a name to show, so the block is not published.
 */
export function publishedTogether(cards: readonly TogetherCard[]): { shows: { title: string; members: number }[] } | null {
  const shows = cards.filter((c) => c.title).map((c) => ({ title: c.title!, members: c.members }));
  return shows.length > 0 ? { shows } : null;
}

/**
 * "MARK IT FOR BOTH OF US" (2.4.0): the episodes my library needs so that I am
 * where `theirs` is — every one after my furthest, up to and including theirs.
 *
 * FORWARD ONLY. Nothing behind my own furthest is touched: a gap I left there
 * is my own business (a skipped episode, an un-mark), and nothing is ever
 * un-marked — a member behind me changes nothing. Specials never count, the
 * same rule `furthestWatched` follows.
 *
 * Null when a season it has to cross has no known length: the next open, with
 * the metadata in, does it properly, rather than this one guessing and leaving
 * a hole that would then sit behind my furthest for ever. An empty list is a
 * real answer: nothing to do.
 */
export function catchUpEpisodes(
  mine: Position | null,
  theirs: Position,
  counts: Readonly<Record<number, number | undefined>>,
): Position[] | null {
  if (theirs.season < 1 || theirs.episode < 1 || comparePositions(theirs, mine) >= 0) return [];
  // THEIR POSITION MUST EXIST IN MY SHOW. A partner whose library numbers it
  // differently (absolute anime numbering: S1E250 against my 24), or a member
  // sending nonsense, would otherwise write episodes that do not exist into my
  // library and sync them everywhere. Unknown length: wait, as below.
  const theirSeason = counts[theirs.season];
  if (theirSeason == null || !(theirSeason > 0)) return null;
  if (theirs.episode > theirSeason) return [];
  const out: Position[] = [];
  for (let season = mine?.season ?? 1; season <= theirs.season; season++) {
    const last = season === theirs.season ? theirs.episode : counts[season];
    if (last == null || !(last > 0)) return null;
    for (let episode = season === mine?.season ? mine.episode + 1 : 1; episode <= last; episode++) out.push({ season, episode });
  }
  return out;
}

type TrackingDetail = {
  kind?: 'list' | 'together';
  members: readonly { id: string; is_me: boolean; tracking?: boolean | null }[];
};

/**
 * Whether I share my episode in this list (2.4.3): my own member row says so.
 * A server too old to send `tracking` knew no opt-in: there, a together was
 * the consent (what a 2.4.2 phone did) and an ordinary list never tracked.
 */
export function tracksIn(d: TrackingDetail): boolean {
  const me = d.members.find((m) => m.is_me);
  return me?.tracking === undefined ? d.kind === 'together' : me.tracking === true;
}

/** The OTHER members who share their episode here — who the race is against. Same fallback as `tracksIn`. */
export function trackingOthers<M extends TrackingDetail['members'][number]>(d: { kind?: 'list' | 'together'; members: readonly M[] }): M[] {
  return d.members.filter((m) => !m.is_me && (m.tracking === undefined ? d.kind === 'together' : m.tracking === true));
}

export type MemberLabel = { kind: 'position'; position: Position | null } | { kind: 'count'; done: number; total: number } | { kind: 'none' };

/**
 * What a face on the shared list screen says (2.4.3, spec §2).
 *
 * - The list is ONE SHOW: that member's episode — only when we BOTH share
 *   ours; never "Not started" for somebody who has not opted in.
 * - It holds films: "done of total" over the films, counted here from the
 *   ticks (the server's `watched` counts show ticks too). While I do not
 *   track, shows are ticked like films, so they count as well.
 * - Otherwise nothing.
 */
export function memberLabel(
  items: readonly { target_source: string; watched_by: readonly string[]; positions?: readonly { member_id: string; season: number; episode: number }[] }[],
  member: { id: string; tracking?: boolean | null },
  iTrack: boolean,
  /** The list's kind: on a server too old to send `tracking`, a together means on (`trackingOthers`). */
  kind?: 'list' | 'together',
): MemberLabel {
  if (items.length === 1 && items[0].target_source === 'tvdb') {
    const theyTrack = member.tracking === undefined ? kind === 'together' : member.tracking === true;
    if (!iTrack || !theyTrack) return { kind: 'none' };
    const p = items[0].positions?.find((x) => x.member_id === member.id);
    return { kind: 'position', position: p ? { season: p.season, episode: p.episode } : null };
  }
  if (!items.some((i) => i.target_source !== 'tvdb')) return { kind: 'none' };
  const counted = iTrack ? items.filter((i) => i.target_source !== 'tvdb') : items;
  return { kind: 'count', done: counted.filter((i) => i.watched_by.includes(member.id)).length, total: counted.length };
}

/**
 * Whether starting another shared list would be Plus, AS FAR AS THIS PHONE CAN
 * TELL — for the "· Plus" label only, never as a gate. The server counts the
 * lists a person STARTED (`created_by`), so a list handed to me when its
 * starter left does not use my free one. `started` says so; a server too old
 * to send it leaves `is_owner`, the nearest thing. The caller adds `!isPlus`.
 */
export function startedAny(rows: readonly { is_owner: boolean; started?: boolean }[]): boolean {
  return rows.some((r) => r.started ?? r.is_owner);
}
