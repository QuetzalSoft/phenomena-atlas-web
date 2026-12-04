import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { SignedInGate } from "@/features/account/signed-in-gate";
import { MyReports } from "@/features/incident-report/my-reports";
import { getViewer } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IncidentReport");
  return { title: t("metaMine") };
}

// The list depends on who is asking.
export const dynamic = "force-dynamic";

export default async function MyReportsPage() {
  const t = await getTranslations("IncidentReport");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("mineTitle")}</h1>
      <p className={ui.lead}>{t("mineLead")}</p>
      <SignedInGate path="/reports/mine" what="seeYourReports">
        <Reports />
      </SignedInGate>
    </main>
  );
}

async function Reports() {
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  // Labels the values of reports about published phenomena. Without it, values show under their keys.
  const phenomena = await viewer.api.GET("/phenomena", { params: { query: { status: "published" } }, cache: "no-store" }).catch(() => undefined);
  return <MyReports phenomena={phenomena?.data?.items ?? []} />;
}
