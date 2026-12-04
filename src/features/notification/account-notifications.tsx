import { getTranslations } from "next-intl/server";
import Link from "next/link";
import ui from "@/components/ui.module.css";
import styles from "./notification.module.css";

/**
 * The way to the notifications page from one's account, at every width: the header's bell is
 * hidden on narrow screens so the header keeps its layout there.
 */
export async function AccountNotifications() {
  const t = await getTranslations("Subscriptions");
  return (
    <section className={styles.card} aria-labelledby="account-notifications-title" data-testid="account-notifications">
      <h2 id="account-notifications-title" className={styles.cardTitle}>{t("pageTitle")}</h2>
      <p className={styles.muted}>{t("accountLead")}</p>
      <div>
        <Link href="/notifications" className={ui.button}>{t("pageTitle")}</Link>
      </div>
    </section>
  );
}
