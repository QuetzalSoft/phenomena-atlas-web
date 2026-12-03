import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { AdminGate } from "@/features/account/admin-gate";
import { Notice } from "@/features/account/notice";
import { PhenomenaList } from "@/features/phenomenon/phenomena-list";
import { getViewer } from "@/lib/api/server";
import styles from "@/features/phenomenon/phenomenon.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Phenomena");
  return { title: t("metaTitle") };
}

// Phenomena change at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function PhenomenaPage() {
  const t = await getTranslations("Phenomena");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <p className={ui.lead}>{t("lead")}</p>
      <AdminGate path="/admin/phenomena" what="definePhenomena">
        <Phenomena />
      </AdminGate>
    </main>
  );
}

async function Phenomena() {
  const t = await getTranslations("Phenomena");
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  const [result, categories] = await Promise.all([
    viewer.api.GET("/phenomena", { cache: "no-store" }).catch(() => undefined),
    viewer.api.GET("/categories", { cache: "no-store" }).catch(() => undefined),
  ]);
  if (!result?.data) {
    return (
      <div className={styles.sections}>
        <Notice title={t("loadFailedTitle")}>{t("loadFailedBody")}</Notice>
      </div>
    );
  }
  // Without the categories the list still works; the column then says they could not be loaded.
  return <PhenomenaList phenomena={result.data.items} categories={categories?.data?.items} />;
}
