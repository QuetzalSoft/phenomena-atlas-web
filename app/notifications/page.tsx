import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { SignedInGate } from "@/features/account/signed-in-gate";
import { MySubscriptions } from "@/features/notification/my-subscriptions";
import { NotificationHistory } from "@/features/notification/notification-history";
import styles from "@/features/notification/notification.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Subscriptions");
  return { title: t("metaPage") };
}

// What is shown depends on who is asking.
export const dynamic = "force-dynamic";

/** The phenomena the signed-in account follows by mail, and the history of the mails it was sent. */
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
          <NotificationHistory />
        </div>
      </SignedInGate>
    </main>
  );
}
