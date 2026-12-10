"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { useFollowedRegionsText } from "./followed-regions";
import { failureKey } from "./subscription-copy";
import { SubscriptionDialog, type SubscriptionOutcome } from "./subscription-dialog";
import { useMySubscriptions } from "./subscription-queries";
import styles from "./notification.module.css";

type Subscription = components["schemas"]["Subscription"];

/**
 * The phenomena the signed-in account follows, by name, each with what it follows, a link to its
 * map and the dialog to change its regions or stop following it.
 */
export function MySubscriptions() {
  const t = useTranslations("Subscriptions");
  const failures = useTranslations("SubscriptionFailure");
  const subscriptions = useMySubscriptions(true);
  const [editing, setEditing] = useState<{ subscription: Subscription; stopping: boolean }>();
  const [done, setDone] = useState<{ name: string; outcome: SubscriptionOutcome }>();

  let content;
  if (subscriptions.isPending) {
    content = <p className={styles.muted}>{t("listPending")}</p>;
  } else if (subscriptions.isError) {
    content = (
      <p className={form.errorText} role="alert">
        {failures(failureKey(subscriptions.error, "listFailed"))}
      </p>
    );
  } else if (subscriptions.data.items.length === 0) {
    content = (
      <p className={styles.muted} data-testid="no-subscriptions">
        {t("none")} <Link href="/">{t("toTheMap")}</Link>
      </p>
    );
  } else {
    content = (
      <ul className={styles.subscriptions} data-testid="my-subscriptions">
        {subscriptions.data.items.map((subscription) => (
          <SubscriptionRow
            key={subscription.phenomenonId}
            subscription={subscription}
            onChange={() => setEditing({ subscription, stopping: false })}
            onStop={() => setEditing({ subscription, stopping: true })}
          />
        ))}
      </ul>
    );
  }

  return (
    <section className={styles.card} aria-labelledby="subscriptions-title">
      <div>
        <h2 id="subscriptions-title" className={styles.cardTitle}>{t("mineTitle")}</h2>
        <p className={styles.muted}>{t("mineLead")}</p>
      </div>
      {done && (
        <p className={styles.status} role="status">
          {done.outcome === "saved" ? t("savedNamed", { name: done.name }) : t("stoppedNamed", { name: done.name })}
        </p>
      )}
      {content}
      <SubscriptionDialog
        phenomenon={{ id: editing?.subscription.phenomenonId ?? 0, name: editing?.subscription.phenomenonName ?? "" }}
        current={editing?.subscription}
        open={editing !== undefined}
        stopping={editing?.stopping}
        onClose={() => setEditing(undefined)}
        onDone={(outcome) => {
          setDone({ name: editing?.subscription.phenomenonName ?? "", outcome });
          setEditing(undefined);
        }}
      />
    </section>
  );
}

function SubscriptionRow({ subscription, onChange, onStop }: { subscription: Subscription; onChange: () => void; onStop: () => void }) {
  const t = useTranslations("Subscriptions");
  const regions = useFollowedRegionsText(subscription.regions);
  return (
    <li className={styles.subscription} data-testid="subscription" data-phenomenon={subscription.phenomenonId}>
      <div className={styles.subscriptionText}>
        <span className={styles.subscriptionName}>{subscription.phenomenonName}</span>
        <span className={styles.muted} data-testid="subscription-regions">{regions}</span>
      </div>
      <div className={styles.actions}>
        <Link href={`/?phenomenon=${subscription.phenomenonId}`} className={ui.button} aria-label={t("seeMapOf", { name: subscription.phenomenonName })}>
          {t("seeMap")}
        </Link>
        <button type="button" className={ui.button} onClick={onChange} aria-label={t("changeOf", { name: subscription.phenomenonName })}>
          {t("change")}
        </button>
        <button type="button" className={`${ui.button} ${styles.danger}`} onClick={onStop} aria-label={t("stopOf", { name: subscription.phenomenonName })}>
          {t("stopFollowing")}
        </button>
      </div>
    </li>
  );
}
