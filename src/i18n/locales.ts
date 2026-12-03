/** The languages the interface is available in. See ADR 0025 in the system repository. */
export const locales = ["es", "en"] as const;

export type Locale = (typeof locales)[number];

/** Spanish is the default: it is what the product serves first. */
export const defaultLocale: Locale = "es";

/** The cookie that remembers a visitor's choice. A signed-in person's account decides instead. */
export const localeCookie = "NEXT_LOCALE";

/** How long the choice is remembered, in seconds. */
export const localeCookieMaxAge = 60 * 60 * 24 * 365;

/** The name each language calls itself, so a person can find theirs whatever the page says. */
export const localeNames: Record<Locale, string> = { es: "Español", en: "English" };

/**
 * A language tag such as `en`, `es-MX` or `EN_us` reduced to one of the interface's languages,
 * or nothing when it is not one of them.
 */
export function localeOf(tag: unknown): Locale | undefined {
  if (typeof tag !== "string") return undefined;
  const language = tag.trim().toLowerCase().split(/[-_]/)[0];
  return locales.find((locale) => locale === language);
}

/**
 * The first language of an Accept-Language header that the interface has, in the order the
 * browser prefers them (by q value), or nothing.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | undefined {
  if (!header) return undefined;
  return header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...parameters] = part.trim().split(";");
      const quality = parameters.map((parameter) => /^\s*q=([\d.]+)\s*$/.exec(parameter)?.[1]).find(Boolean);
      return { tag, quality: quality === undefined ? 1 : Number(quality), index };
    })
    .filter((entry) => entry.tag !== "*" && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
    .map((entry) => localeOf(entry.tag))
    .find((locale) => locale !== undefined);
}

/**
 * The locale to format dates and times in. English dates read day first, as Spanish ones do,
 * so that the same moment reads alike in both: "1 Dec 2026".
 */
export const dateLocale = (locale: string): string => (locale === "en" ? "en-GB" : locale);
