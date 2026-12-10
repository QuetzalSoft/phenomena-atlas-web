import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { AnalystGate } from "@/features/account/analyst-gate";
import { Notice } from "@/features/account/notice";
import { LoadForm } from "@/features/incident-report/load-form";
import { getViewer } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ReportLoad");
  return { title: t("meta") };
}

// Phenomena are published and archived at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function LoadReportsPage({ searchParams }: { searchParams: Promise<{ phenomenon?: string }> }) {
  const { phenomenon } = await searchParams;
  const t = await getTranslations("ReportLoad");
  const path = phenomenon ? `/reports/load?phenomenon=${encodeURIComponent(phenomenon)}` : "/reports/load";
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <p className={ui.lead}>{t("lead")}</p>
      <AnalystGate path={path} what="loadReports">
        <Form />
      </AnalystGate>
    </main>
  );
}

async function Form() {
  const t = await getTranslations("ReportLoad");
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  // Only published phenomena accept reports.
  const result = await viewer.api.GET("/phenomena", { params: { query: { status: "published" } }, cache: "no-store" }).catch(() => undefined);
  if (!result?.data) {
    return <Notice title={t("loadFailedTitle")}>{t("loadFailedBody")}</Notice>;
  }
  if (result.data.items.length === 0) {
    return <Notice title={t("emptyTitle")}>{t("emptyBody")}</Notice>;
  }
  return <LoadForm phenomena={result.data.items} />;
}
