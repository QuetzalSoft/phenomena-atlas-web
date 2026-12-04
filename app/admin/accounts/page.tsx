import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import ui from "@/components/ui.module.css";
import {
  isInvertedRange,
  loadAccountFilters,
  toListParams,
  withAccountFilters,
  type AccountFilters,
} from "@/features/account/account-filters";
import { accountsPageSize } from "@/features/account/accounts-query";
import { AccountsTable } from "@/features/account/accounts-table";
import { Notice } from "@/features/account/notice";
import { RoleDefinitions } from "@/features/account/role-definitions";
import { RolesDialog } from "@/features/account/roles-dialog";
import { SignInLink } from "@/features/account/sign-in-link";
import { getViewer } from "@/lib/api/server";
import styles from "@/features/account/account.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Accounts");
  return { title: t("metaTitle") };
}

// Accounts and roles change at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

const path = "/admin/accounts";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function AccountsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [viewer, filters] = await Promise.all([getViewer(), loadAccountFilters(searchParams)]);
  if (viewer.state === "anonymous") {
    // Come back to the same filters after signing in.
    redirect(`/auth/sign-in?callbackUrl=${encodeURIComponent(withAccountFilters(path, filters))}`);
  }

  const t = await getTranslations("Accounts");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <div className={styles.titleRow}>
        <h1 className={ui.title}>{t("title")}</h1>
        <RolesDialog>
          <RoleDefinitions current={viewer.state === "signed-in" ? viewer.account.role : undefined} />
        </RolesDialog>
      </div>
      <div className={styles.sections}>{await content(viewer, filters)}</div>
    </main>
  );
}

async function content(viewer: Exclude<Awaited<ReturnType<typeof getViewer>>, { state: "anonymous" }>, filters: AccountFilters) {
  const t = await getTranslations("Accounts");
  const notice = await getTranslations("Notice");
  const profile = await getTranslations("ProfileForm");
  if (viewer.state === "expired") {
    return (
      <Notice title={notice("sessionExpiredTitle")} action={<SignInLink label={profile("signInAgain")} />}>
        {t("sessionExpiredBody")}
      </Notice>
    );
  }
  if (viewer.state === "unknown") {
    return (
      <Notice title={notice("apiDidNotAnswerTitle")}>
        {t("unknownBody")}
      </Notice>
    );
  }
  if (viewer.account.role !== "admin") {
    return (
      <Notice title={notice("adminRequiredTitle")} testId="admin-required">
        {t("adminRequiredBody")}
      </Notice>
    );
  }

  // An inverted range is refused by the API; the table explains it without asking.
  const firstPage = isInvertedRange(filters)
    ? undefined
    : await viewer.api
        .GET("/accounts", { params: { query: { ...toListParams(filters), limit: accountsPageSize } }, cache: "no-store" })
        .catch(() => undefined);

  return isInvertedRange(filters) || firstPage?.data ? (
    <AccountsTable me={viewer.account} initialFilters={filters} firstPage={firstPage?.data} />
  ) : (
    <Notice title={t("loadFailedTitle")}>
      {t("loadFailedBody")}
    </Notice>
  );
}
