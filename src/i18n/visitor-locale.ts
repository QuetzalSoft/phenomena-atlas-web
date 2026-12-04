import "server-only";
import { cookies, headers } from "next/headers";
import { defaultLocale, localeCookie, localeFromAcceptLanguage, localeOf, type Locale } from "./locales";

/**
 * The language of someone with no account to say: the one they chose last, else the one their
 * browser prefers, else the default.
 */
export async function visitorLocale(): Promise<Locale> {
  const chosen = localeOf((await cookies()).get(localeCookie)?.value);
  if (chosen) return chosen;
  return localeFromAcceptLanguage((await headers()).get("accept-language")) ?? defaultLocale;
}
