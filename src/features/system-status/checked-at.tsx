"use client";

import { useLocale } from "next-intl";
import { dateLocale } from "@/i18n/locales";

/** Shows when a check ran in the viewer's own time zone. The server renders it in its own. */
export function CheckedAt({ iso }: { iso: string }) {
  const locale = useLocale();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleTimeString(dateLocale(locale), { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
    </time>
  );
}
