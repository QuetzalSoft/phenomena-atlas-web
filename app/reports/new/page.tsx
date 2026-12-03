import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { Notice } from "@/features/account/notice";
import { SignedInGate } from "@/features/account/signed-in-gate";
import { ReportForm } from "@/features/incident-report/report-form";
import { getViewer } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IncidentReport");
  return { title: t("metaNew") };
}

// Phenomena are published and archived at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function NewReportPage({ searchParams }: { searchParams: Promise<{ phenomenon?: string }> }) {
  const { phenomenon } = await searchParams;
  const t = await getTranslations("IncidentReport");
  const path = phenomenon ? `/reports/new?phenomenon=${encodeURIComponent(phenomenon)}` : "/reports/new";
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("newTitle")}</h1>
      <p className={ui.lead}>{t("newLead")}</p>
      <SignedInGate path={path} what="fileReport">
        <Form />
      </SignedInGate>
    </main>
  );
}

async function Form() {
  const t = await getTranslations("IncidentReport");
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  // Admins see every phenomenon, but only published ones accept reports.
  const result = await viewer.api.GET("/phenomena", { params: { query: { status: "published" } }, cache: "no-store" }).catch(() => undefined);
  if (!result?.data) {
    return <Notice title={t("loadFailedTitle")}>{t("loadFailedBody")}</Notice>;
  }
  if (result.data.items.length === 0) {
    return <Notice title={t("emptyTitle")}>{t("emptyBody")}</Notice>;
  }
  return <ReportForm phenomena={result.data.items} />;
}
