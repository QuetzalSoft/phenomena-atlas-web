import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { AdminGate } from "@/features/account/admin-gate";
import { Notice } from "@/features/account/notice";
import { CategoriesAdmin } from "@/features/category/categories-admin";
import { getViewer } from "@/lib/api/server";
import styles from "@/features/phenomenon/phenomenon.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Categories");
  return { title: t("metaTitle") };
}

// Categories change at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const t = await getTranslations("Categories");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <p className={ui.lead}>{t("lead")}</p>
      <AdminGate path="/admin/categories" what="manageCategories">
        <Categories />
      </AdminGate>
    </main>
  );
}

async function Categories() {
  const t = await getTranslations("Categories");
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  const result = await viewer.api.GET("/categories", { cache: "no-store" }).catch(() => undefined);
  if (!result?.data) {
    return (
      <div className={styles.sections}>
        <Notice title={t("loadFailedTitle")}>{t("loadFailedBody")}</Notice>
      </div>
    );
  }
  return <CategoriesAdmin initial={result.data.items} />;
}
