import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { SignedInGate } from "@/features/account/signed-in-gate";
import { MySubscriptions } from "@/features/notification/my-subscriptions";
import styles from "@/features/notification/notification.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Subscriptions");
  return { title: t("metaPage") };
}

// What is shown depends on who is asking.
export const dynamic = "force-dynamic";

/** The phenomena the signed-in account follows by mail and, later, what it was told. */
export default async function NotificationsPage() {
  const t = await getTranslations("Subscriptions");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("pageTitle")}</h1>
      <p className={ui.lead}>{t("pageLead")}</p>
      <SignedInGate path="/notifications" what="seeYourNotifications">
        <div className={styles.sections}>
          <MySubscriptions />
          {/*
            TODO(#32): the "History" section goes here: the notifications sent to this account,
            newest first, from listMyNotifications (QuetzalSoft/phenomena-atlas-api#32).
          */}
        </div>
      </SignedInGate>
    </main>
  );
}
