import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrowserHealthCard } from "@/features/system-status/browser-health-card";
import { ServerHealthCard } from "@/features/system-status/server-health-card";
import ui from "@/components/ui.module.css";
import styles from "@/features/system-status/system-status.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SystemStatus");
  return { title: t("metaTitle") };
}

// Every request checks the API again; a cached result would hide an outage.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const t = await getTranslations("SystemStatus");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>Phenomena Atlas</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <p className={ui.lead}>{t("lead")}</p>
      <div className={styles.grid}>
        <ServerHealthCard />
        <BrowserHealthCard />
      </div>
    </main>
  );
}
