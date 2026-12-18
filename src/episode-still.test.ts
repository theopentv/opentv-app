import { sharperStill, tmdbStillFor } from '@/pure';

describe('episode stills', () => {
  it('upgrades TMDB w300 stills to w780 and leaves TheTVDB alone', () => {
    expect(sharperStill('https://image.tmdb.org/t/p/w300/a.jpg')).toBe('https://image.tmdb.org/t/p/w780/a.jpg');
    expect(sharperStill('https://artworks.thetvdb.com/banners/episodes/1/2.jpg')).toBe('https://artworks.thetvdb.com/banners/episodes/1/2.jpg');
    expect(sharperStill(null)).toBeNull();
  });
  it('takes TMDB’s still only when the air dates agree', () => {
    expect(tmdbStillFor({ air_date: '2005-05-02', still_path: '/x.jpg' }, '2005-05-02')).toBe('https://image.tmdb.org/t/p/w780/x.jpg');
    expect(tmdbStillFor({ air_date: '2005-05-03', still_path: '/x.jpg' }, '2005-05-02')).toBeNull();
    expect(tmdbStillFor({ air_date: '2005-05-02', still_path: null }, '2005-05-02')).toBeNull();
    expect(tmdbStillFor({ air_date: '2005-05-02', still_path: '/x.jpg' }, null)).toBeNull();
  });
});
