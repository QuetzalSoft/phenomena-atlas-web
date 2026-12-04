import { getRequestConfig } from "next-intl/server";
import { getViewer } from "@/lib/api/server";
import { localeOf } from "./locales";
import { visitorLocale } from "./visitor-locale";

// next-intl asks for the language of every request. A signed-in person's account decides, so
// that the page and the mail they get agree (ADR 0025). Anyone else gets their cookie, then
// their browser's preference.
export default getRequestConfig(async () => {
  const viewer = await getViewer();
  // An account with no valid language, such as one served by an older API, falls back to the
  // visitor's.
  const accountLocale = viewer.state === "signed-in" ? localeOf(viewer.account.locale) : undefined;
  const locale = accountLocale ?? (await visitorLocale());
  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});
