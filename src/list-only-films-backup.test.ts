/**
 * A FILM THAT IS ONLY IN A LIST HAS TO SURVIVE A BACKUP.
 *
 * Not watched and not on the watchlist means no tracking row, so the exporter
 * had no uuid to write and dropped it: an "avenger" list of 22 came back from a
 * restore as 9, and the assistant read 9 from the backup (17 Dec).
 */
import { assignListFilmUuids, listFilmsByUuid, listObjectsColumn } from '@/pure';

describe('films that are only in a list', () => {
  const tracked = new Map([['Iron Man', '00000000-0000-4000-8000-000000000001']]);

  it('get a uuid of their own and are written into the list', () => {
    const uuid = new Map(tracked);
    const lists = [{ items: [
      { kind: 'movie' as const, name: 'Iron Man' },
      { kind: 'movie' as const, name: 'Thor', poster: 'p.jpg', tmdbId: 10195 },
      { kind: 'show' as const, name: 'Loki' },
    ] }];
    const films = assignListFilmUuids(lists, uuid);
    expect(films).toEqual([{ uuid: '00000000-0000-4000-9000-000000000001', name: 'Thor', poster: 'p.jpg', tmdbId: 10195 }]);
    const col = listObjectsColumn(lists[0].items, [], uuid);
    expect(col).toContain('uuid:00000000-0000-4000-8000-000000000001');
    expect(col).toContain('uuid:00000000-0000-4000-9000-000000000001');
  });

  it('get ONE uuid when two lists hold the same film', () => {
    const uuid = new Map(tracked);
    const films = assignListFilmUuids([{ items: [{ kind: 'movie', name: 'Thor' }] }, { items: [{ kind: 'movie', name: 'Thor' }] }], uuid);
    expect(films).toHaveLength(1);
  });

  it('come back with their names from the sidecar', () => {
    const map = listFilmsByUuid([{ uuid: 'u1', name: 'Thor', poster: null, tmdbId: 10195 }, { uuid: 'u2' }, null, 'x']);
    expect([...map.entries()]).toEqual([['u1', { name: 'Thor', poster: null, tmdbId: 10195 }]]);
    expect(listFilmsByUuid(undefined).size).toBe(0);
  });
});
