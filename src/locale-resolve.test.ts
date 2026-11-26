import { formatCount, formatPagedCount, isRtlLocale, resolveLocale, SUPPORTED } from './locale-resolve';

describe('resolveLocale', () => {
  it('prefers an explicit override over the device', () => {
    expect(resolveLocale('ar', ['en-GB'])).toBe('ar');
  });

  it('uses the device language when there is no override', () => {
    expect(resolveLocale(null, ['es-MX', 'en-US'])).toBe('es');
  });

  it('matches a regional file exactly before falling back to its language', () => {
    // pt-BR and pt-PT both ship, and neither may silently become the other
    expect(resolveLocale(null, ['pt-BR'])).toBe('pt-BR');
    expect(resolveLocale(null, ['pt-PT'])).toBe('pt-PT');
  });

  it('reads every non-Brazilian Portuguese region as pt-PT, and bare pt as before', () => {
    expect(resolveLocale(null, ['pt-AO'])).toBe('pt-PT');
    expect(resolveLocale(null, ['pt-MZ'])).toBe('pt-PT');
    expect(resolveLocale('pt-PT', ['pt-BR'])).toBe('pt-PT');
    expect(resolveLocale('pt-BR', ['pt-PT'])).toBe('pt-BR');
    // bare `pt` names no region: unchanged, still English
    expect(resolveLocale(null, ['pt'])).toBe('en');
  });

  it('walks the device list rather than giving up on the first miss', () => {
    expect(resolveLocale(null, ['ja-JP', 'it-IT'])).toBe('it');
  });

  it('falls back to English for anything unsupported', () => {
    expect(resolveLocale(null, ['ja-JP'])).toBe('en');
    expect(resolveLocale(null, [])).toBe('en');
  });

  it('maps German, Turkish and Polish regions to their one file each', () => {
    expect(resolveLocale(null, ['de-AT'])).toBe('de');
    expect(resolveLocale(null, ['de-CH'])).toBe('de');
    expect(resolveLocale(null, ['de-DE'])).toBe('de');
    expect(resolveLocale(null, ['tr-TR'])).toBe('tr');
    expect(resolveLocale(null, ['pl-PL'])).toBe('pl');
    expect(resolveLocale('pl', ['en-US'])).toBe('pl');
    expect(resolveLocale(null, ['nl-NL'])).toBe('en');
  });

  it('ignores an override naming a locale that is not shipped', () => {
    expect(resolveLocale('ja', ['it-IT'])).toBe('it');
  });
});

describe('isRtlLocale', () => {
  it('is true for Arabic only', () => {
    expect(isRtlLocale('ar')).toBe(true);
    for (const l of SUPPORTED.filter((x) => x !== 'ar')) {
      expect(isRtlLocale(l)).toBe(false);
    }
  });
});

describe('formatCount', () => {
  // Guards the one rule that matters here: pass the APP's locale, never the
  // device's or a hardcoded 'en-US'. es/it/pt-BR group with '.' where en uses
  // ',' — a regression back to a hardcoded locale would flatten this to one
  // shared format again.
  it('uses the target language grouping/decimal marks, not a fixed one', () => {
    expect(formatCount(1234567, 'en')).toBe('1,234,567');
    expect(formatCount(1234567, 'es')).toBe('1.234.567');
    expect(formatCount(1234567, 'it')).toBe('1.234.567');
    expect(formatCount(1234567, 'pt-BR')).toBe('1.234.567');
    // pt-PT groups with a no-break space, not pt-BR's dot
    expect(formatCount(1234567, 'pt-PT')).toBe('1\u00a0234\u00a0567');
  });

  it('formats Arabic with Western digits on every platform', () => {
    expect(formatCount(1234567, 'ar')).toBe('1,234,567');
  });

  it('groups French with a narrow no-break space, not a plain space', () => {
    // U+202F, not U+0020 — visually similar but a real distinction Intl makes on its own.
    expect(formatCount(1234567, 'fr')).toBe('1 234 567');
  });
});

describe('formatPagedCount', () => {
  it('says "+" while another page exists, the exact count once none does', () => {
    expect(formatPagedCount(25, true, 'en')).toBe('25+');
    expect(formatPagedCount(41, false, 'en')).toBe('41');
    expect(formatPagedCount(12345, true, 'es')).toBe('12.345+');
  });
});
