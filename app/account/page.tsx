import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import ui from "@/components/ui.module.css";
import { AccountDetails } from "@/features/account/account-details";
import { Notice } from "@/features/account/notice";
import { RoleBadge } from "@/features/account/role-badge";
import { SignInLink } from "@/features/account/sign-in-link";
import { AccountNotifications } from "@/features/notification/account-notifications";
import { getViewer } from "@/lib/api/server";
import styles from "@/features/account/account.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: t("metaTitle") };
}

// The details change when the person edits them, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const viewer = await getViewer();
  if (viewer.state === "anonymous") {
    redirect("/auth/sign-in?callbackUrl=%2Faccount");
  }

  const t = await getTranslations("Account");
  const notice = await getTranslations("Notice");
  const profile = await getTranslations("ProfileForm");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <div className={styles.sections}>
        {viewer.state === "signed-in" ? (
          <section className={`${ui.card} ${styles.detailsCard}`} aria-label={t("title")}>
            <p className={styles.muted}>
              {t.rich("signedInAs", { username: viewer.account.username ?? "", strong: (chunks) => <strong>{chunks}</strong> })}{" "}
              <RoleBadge role={viewer.account.role} />
            </p>
            <AccountDetails account={viewer.account} />
          </section>
        ) : viewer.state === "expired" ? (
          <Notice title={notice("sessionExpiredTitle")} action={<SignInLink label={profile("signInAgain")} />}>
            {t("sessionExpiredBody")}
          </Notice>
        ) : (
          <Notice title={notice("apiDidNotAnswerTitle")}>
            {t("loadFailedBody")}
          </Notice>
        )}
        {viewer.state === "signed-in" && <AccountNotifications />}
      </div>
    </main>
  );
}
