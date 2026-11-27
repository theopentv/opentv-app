import * as makePlural from 'make-plural';
import { AR_TAG } from '@/arabic-digits-shim';
/**
 * Which language the app runs in. Pure so it can be tested without a device:
 * the wrapper that reads the phone and the database lives in src/i18n.ts.
 */
export const SUPPORTED = [
  'en', 'ar', 'it', 'es', 'pt-BR', 'pt-PT', 'fr', 'de', 'tr', 'pl',
  // 2.4.7: twenty more, in one release (Mahmood, 28 Nov)
  'nl', 'ja', 'ko', 'zh-Hant', 'ru', 'uk', 'sv', 'da', 'nb', 'fi', 'cs', 'hu', 'ro', 'el', 'he', 'id', 'vi', 'th', 'hi', 'ca',
] as const;
export type Locale = (typeof SUPPORTED)[number];

const isSupported = (tag: string): tag is Locale => (SUPPORTED as readonly string[]).includes(tag);

const ALIASES: Record<string, Locale> = { no: 'nb', nn: 'nb', iw: 'he', in: 'id' };

/**
 * @param override what the user picked in Settings, or null to follow the phone
 * @param device the phone's preferred languages, best first ("en-GB", "es-MX")
 *
 * A regional tag must match a shipped file exactly before its bare language is
 * tried: pt-PT is not pt-BR, and quietly serving Brazilian Portuguese to a
 * Portuguese speaker is worse than serving English.
 *
 * Every Portuguese region but Brazil (pt-AO, pt-MZ, pt-CV…) writes the European
 * norm, so those read pt-PT. Bare `pt` names no region and stays English, as
 * before: Apple and CLDR mean Brazil by it, Portugal readers mean Portugal.
 */
export function resolveLocale(override: string | null, device: readonly string[]): Locale {
  if (override && isSupported(override)) return override;

  for (const tag of device) {
    if (isSupported(tag)) return tag;
    if (/^pt-(?!BR$)[A-Z]{2}$/.test(tag)) return 'pt-PT';
    // Traditional Chinese: the script tag, or a region that writes it. Simplified
    // (zh-Hans, zh-CN, zh-SG) and bare zh stay English, as for pt-BR vs pt-PT.
    if (/^zh-Hant(-|$)/.test(tag) || /^zh-(TW|HK|MO)$/.test(tag)) return 'zh-Hant';
    const bare = tag.split('-')[0];
    if (isSupported(bare)) return bare;
    // Old or sibling codes some phones still send: Norwegian (no, nn), Hebrew
    // (iw), Indonesian (in).
    const alias = ALIASES[bare];
    if (alias) return alias;
  }
  return 'en';
}

/** The right-to-left languages shipped: Arabic and Hebrew. */
export function isRtlLocale(locale: Locale): boolean {
  return locale === 'ar' || locale === 'he';
}

/**
 * THE TAG TO HAND Intl, NOT THE APP'S LOCALE. Plain 'ar' resolves to Western
 * digits on iOS (Hermes) and Arabic-Indic on Android's ICU, so the same screen
 * read "390" on one phone and "٣٩٠" on the other. The app writes Western digits
 * in Arabic (Mahmood, 21 Oct), so ask for them explicitly; arabic-digits-shim.ts
 * covers an engine that ignores the request. The i18n lookup keeps bare 'ar'.
 */
export function intlTag(locale: string): string {
  return locale === 'ar' ? AR_TAG : locale;
}

/**
 * Format a plain integer/decimal count using the target language's grouping
 * and decimal conventions (en: "1,234,567" vs es/it/pt-BR: "1.234.567").
 * Pure wrapper around Intl so the "always pass the app's locale, never the
 * device's" rule is centralised and testable — see locale-resolve.test.ts.
 */
export function formatCount(n: number, locale: Locale): string {
  return n.toLocaleString(intlTag(locale));
}

/**
 * EVERY NUMBER IN A TRANSLATED STRING IN THE APP'S OWN DIGITS (21 Oct). A raw
 * `{{count}}` went in as `String(n)` — Western digits and an English decimal
 * point in Arabic and French — while numbers formatted by hand followed the
 * locale, so one screen mixed the two. i18n.ts runs every interpolation's
 * variables through this. Plural selection is unaffected: i18n-js picks the
 * form from the raw `count` before it interpolates.
 *
 * No grouping, so a year stays "2026"; counts that want "1,234" already arrive
 * as strings from formatCount, which pass through untouched.
 */
export function localiseNumbers<T extends Record<string, unknown>>(vars: T, locale: Locale): T {
  const out: Record<string, unknown> = { ...vars };
  for (const k of Object.keys(out)) {
    const v = out[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v.toLocaleString(intlTag(locale), { useGrouping: false, maximumFractionDigits: 20 });
    }
  }
  return out as T;
}

/**
 * A count of what has been LOADED, when more pages may exist: "25+" while the
 * server still has a next page, the exact number once it has none. The thread
 * API returns no total, so the loaded count alone read "OpenTV (25)" with 41.
 */
export function formatPagedCount(loaded: number, more: boolean, locale: Locale): string {
  return formatCount(loaded, locale) + (more ? '+' : '');
}

/**
 * A Wrapped period as a person reads it: 'July 2026' for '2026-07', and the
 * bare year for '2026'. Month names come from Intl, so every shipped language is
 * covered without a key each.
 *
 * Here rather than beside the screen because the period picker and the
 * month-closed notification must name the same month the same way, and they
 * live at opposite ends of the app.
 */
export function formatPeriod(key: string, locale: Locale): string {
  if (/^\d{4}$/.test(key)) return key;
  if (!/^\d{4}-\d{2}$/.test(key)) return key;
  const d = new Date(`${key}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? key : d.toLocaleDateString(intlTag(locale), { month: 'long', year: 'numeric' });
}

/** The 2.4.7 languages, which each register make-plural's CLDR rule. */
export const NEW_PLURAL_LOCALES = [
  'nl', 'ja', 'ko', 'zh-Hant', 'ru', 'uk', 'sv', 'da', 'nb', 'fi', 'cs', 'hu', 'ro', 'el', 'he', 'id', 'vi', 'th', 'hi', 'ca',
] as const satisfies readonly Locale[];

type PluralRule = (n: number | string, ord?: boolean) => string;

/** make-plural's rule for a locale (zh-Hant uses Chinese's: no plural). */
export function pluralRuleFor(locale: (typeof NEW_PLURAL_LOCALES)[number]): PluralRule {
  const key = locale === 'zh-Hant' ? 'zh' : locale;
  return (makePlural as unknown as Record<string, PluralRule>)[key]!;
}
