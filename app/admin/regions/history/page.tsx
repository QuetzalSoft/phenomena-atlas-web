import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { AdminGate } from "@/features/account/admin-gate";
import { PartitionHistory } from "@/features/region/partition-history";
import styles from "@/features/region/regions.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Regions");
  return { title: t("historyMetaTitle") };
}

// The page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function RegionHistoryPage() {
  const t = await getTranslations("Regions");
  return (
    <main className={styles.page} data-page-width="wide">
      <div className={styles.header}>
        <div>
          <p className={ui.eyebrow}>{t("eyebrow")}</p>
          <h1 className={ui.title}>{t("historyTitle")}</h1>
        </div>
      </div>
      <AdminGate path="/admin/regions/history" what="seeRegionHistory">
        <PartitionHistory />
      </AdminGate>
    </main>
  );
}
