"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { localeCookie, localeCookieMaxAge, localeNames, localeOf, locales, type Locale } from "@/i18n/locales";
import styles from "./language-select.module.css";

function readCookie(): string | undefined {
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${localeCookie}=`))
    ?.slice(localeCookie.length + 1);
}

function writeCookie(locale: Locale) {
  document.cookie = `${localeCookie}=${locale}; path=/; max-age=${localeCookieMaxAge}; samesite=lax`;
}

/**
 * The language of the interface. Anyone can choose; the choice is remembered in a cookie. A
 * signed-in person's choice is also saved in their account, which is what decides the language
 * of the page for them and of the mail they receive (ADR 0025).
 */
export function LanguageSelect() {
  const t = useTranslations("Language");
  const current = useLocale();
  const router = useRouter();
  const { data: session } = useSession();
  const api = useSessionApi();
  const [failed, setFailed] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [saving, setSaving] = useState(false);

  // The page may show the account's language, not the cookie's. Keep the cookie in step, so
  // that after signing out the visitor still sees the language they were using.
  useEffect(() => {
    if (readCookie() !== current) writeCookie(localeOf(current) ?? "es");
  }, [current]);

  async function choose(next: Locale) {
    setFailed(false);
    if (session?.accessToken) {
      setSaving(true);
      try {
        await call(() => api.PUT("/accounts/me/locale", { body: { locale: next } }));
      } catch {
        // Nothing changed anywhere: the select stays on the language the page shows.
        setFailed(true);
        return;
      } finally {
        setSaving(false);
      }
    }
    writeCookie(next);
    // The server renders the page in the new language.
    startRefresh(() => router.refresh());
  }

  return (
    <div className={styles.wrap}>
      <select
        className={styles.select}
        aria-label={t("label")}
        data-testid="language-select"
        value={current}
        disabled={saving || refreshing}
        onChange={(event) => {
          const next = localeOf(event.target.value);
          if (next) void choose(next);
        }}
      >
        {locales.map((locale) => (
          <option key={locale} value={locale} lang={locale}>
            {localeNames[locale]}
          </option>
        ))}
      </select>
      {failed && (
        <p className={styles.failed} role="alert">
          {t("saveFailed")}
        </p>
      )}
    </div>
  );
}
