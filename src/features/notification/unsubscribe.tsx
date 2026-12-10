"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { api } from "@/lib/api";
import { call, RequestFailed } from "@/lib/api/request";
import styles from "./notification.module.css";

/**
 * Reads the token of a mail's link once, then takes it out of the address bar, so it does not
 * stay in the browser history. It is kept only in memory. Undefined until read; null when the
 * link carried none.
 */
function useTokenFromLink(): string | null | undefined {
  const read = useRef<string | null | undefined>(undefined);
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // Effects run twice in development; the first read is the one that counts.
    if (read.current === undefined) {
      const url = new URL(window.location.href);
      read.current = url.searchParams.get("token") || null;
      if (url.searchParams.has("token")) {
        url.searchParams.delete("token");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
    setToken(read.current);
  }, []);
  return token;
}

/**
 * The page a notification mail's link opens. Mail scanners open links on their own, so it asks
 * before unsubscribing. It works signed in or not: the token is what authorizes it.
 */
export function Unsubscribe() {
  const t = useTranslations("Unsubscribe");
  const token = useTokenFromLink();
  const unsubscribe = useMutation({
    mutationFn: (value: string) => call(() => api.POST("/subscriptions/unsubscribe", { body: { token: value } })),
  });

  let content;
  if (token === undefined) {
    content = <p className={styles.muted}>{t("reading")}</p>;
  } else if (token === null || token.length > 256) {
    content = (
      <p className={form.errorText} role="alert" data-testid="unsubscribe-result">
        {t("incomplete")}
      </p>
    );
  } else if (unsubscribe.isSuccess) {
    content = (
      <p className={styles.status} role="status" data-testid="unsubscribe-result">
        {t("done")}
      </p>
    );
  } else if (unsubscribe.error instanceof RequestFailed && unsubscribe.error.code === "subscription_not_found") {
    content = (
      <p className={form.errorText} role="alert" data-testid="unsubscribe-result">
        {t("notValid")}
      </p>
    );
  } else {
    content = (
      <>
        <p className={styles.muted}>{t("ask")}</p>
        {unsubscribe.isError && (
          <p className={form.errorText} role="alert" data-testid="unsubscribe-result">
            {unsubscribe.error instanceof RequestFailed && unsubscribe.error.status === undefined ? t("unreachable") : t("failed")}
          </p>
        )}
        <div>
          <button type="button" className={`${ui.button} ${form.primary}`} onClick={() => unsubscribe.mutate(token)} disabled={unsubscribe.isPending}>
            {unsubscribe.isPending ? t("stopping") : t("confirm")}
          </button>
        </div>
      </>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="unsubscribe-title" data-testid="unsubscribe">
      <h2 id="unsubscribe-title" className={styles.cardTitle}>{t("cardTitle")}</h2>
      {content}
      <p className={styles.muted}>
        <Link href="/notifications">{t("manage")}</Link>
      </p>
    </section>
  );
}
