"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useMemo } from "react";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { useRegions } from "@/features/region/region-picker";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { notificationChange } from "./notification-change";
import { failureKey } from "./subscription-copy";
import styles from "./notification.module.css";
import history from "./notification-history.module.css";

type Notification = components["schemas"]["Notification"];

const pageSize = 20;

/** Times are shown where the regions are, as on the incident reports. */
const timeZone = "America/Mexico_City";

/**
 * The mails sent to the signed-in account, most recently sent first: for each, the phenomenon,
 * when its index was computed and when the mail went out, and the regions it listed with the
 * value each had before and the worse one it reached.
 */
export function NotificationHistory() {
  const t = useTranslations("NotificationHistory");
  const failures = useTranslations("SubscriptionFailure");
  const api = useSessionApi();
  const { partition } = useRegions();
  const regionNames = useMemo(() => new Map(partition.data?.features.map((region) => [region.id, region.properties.name])), [partition.data]);

  const notifications = useInfiniteQuery({
    queryKey: ["notifications", "mine"],
    queryFn: ({ pageParam }) =>
      call(() => api.GET("/accounts/me/notifications", { params: { query: { limit: pageSize, ...(pageParam && { cursor: pageParam }) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = notifications.data?.pages.flatMap((page) => page.items) ?? [];

  let content;
  if (notifications.isPending) {
    content = <p className={styles.muted}>{t("pending")}</p>;
  } else if (notifications.isError) {
    content = (
      <p className={form.errorText} role="alert">
        {failures(failureKey(notifications.error, "historyFailed"))}
      </p>
    );
  } else if (items.length === 0) {
    content = (
      <p className={styles.muted} data-testid="no-notifications">
        {t("none")}
      </p>
    );
  } else {
    content = (
      <>
        <ol className={history.list} data-testid="notification-history">
          {items.map((notification) => (
            <NotificationItem key={`${notification.snapshotId}-${notification.sentAt}`} notification={notification} regionNames={regionNames} />
          ))}
        </ol>
        {notifications.hasNextPage && (
          <div className={history.more}>
            <button type="button" className={ui.button} onClick={() => void notifications.fetchNextPage()} disabled={notifications.isFetchingNextPage}>
              {notifications.isFetchingNextPage ? t("loading") : t("showMore")}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="notification-history-title">
      <div>
        <h2 id="notification-history-title" className={styles.cardTitle}>{t("title")}</h2>
        <p className={styles.muted}>{t("lead")}</p>
      </div>
      {content}
    </section>
  );
}

function NotificationItem({ notification, regionNames }: { notification: Notification; regionNames: ReadonlyMap<number, string> }) {
  const t = useTranslations("NotificationHistory");
  const format = useFormatter();
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone });
  const value = (number: number) => format.number(number, { maximumFractionDigits: 2 });
  const name = notification.phenomenonName;

  return (
    <li className={history.item} data-testid="notification" data-phenomenon={notification.phenomenonId}>
      <div className={history.header}>
        <h3 className={history.name}>{name}</h3>
        <Link href={`/?phenomenon=${notification.phenomenonId}`} className={ui.button} aria-label={t("seeMapOf", { name })}>
          {t("seeMap")}
        </Link>
      </div>
      <p className={history.meta}>
        <span>{t("sentAt", { date: when(notification.sentAt) })}</span>
        <span>{t("computedAt", { date: when(notification.computedAt) })}</span>
      </p>
      <div className={history.scroll}>
        <table className={history.regions} aria-label={t("regionsOf", { name })}>
          <thead>
            <tr>
              <th scope="col">{t("region")}</th>
              <th scope="col" className={history.number}>{t("previous")}</th>
              <th scope="col" className={history.number}>{t("new")}</th>
              <th scope="col">{t("change")}</th>
            </tr>
          </thead>
          <tbody>
            {notification.regions.map((region) => {
              const change = notificationChange(region.previousValue, region.newValue);
              return (
                <tr key={region.regionId} data-testid="notification-region">
                  <th scope="row">{regionNames.get(region.regionId) ?? t("retiredRegion")}</th>
                  <td className={history.number}>{value(region.previousValue)}</td>
                  <td className={`${history.number} ${history.worse}`}>{value(region.newValue)}</td>
                  <td className={history.change}>
                    <span aria-hidden="true">{change.direction === "up" ? "↑ " : "↓ "}</span>
                    {t("worse", { direction: change.direction, amount: value(change.amount) })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </li>
  );
}
