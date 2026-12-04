import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { AdminGate } from "@/features/account/admin-gate";
import { Notice } from "@/features/account/notice";
import { PhenomenonEditor } from "@/features/phenomenon/phenomenon-editor";
import { getViewer } from "@/lib/api/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Phenomena");
  return { title: t("phenomenonMetaTitle") };
}

// The definition changes at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default async function PhenomenonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className={ui.page}>
      <AdminGate path={`/admin/phenomena/${id}`} what="definePhenomena">
        <Editor id={id} />
      </AdminGate>
    </main>
  );
}

async function Editor({ id }: { id: string }) {
  const t = await getTranslations("Phenomena");
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  const phenomenonId = Number(id);
  const notFound = <Notice title={t("notFoundTitle")}>{t("notFoundBody")}</Notice>;
  if (!Number.isInteger(phenomenonId) || phenomenonId < 1) {
    return notFound;
  }
  const [result, categories] = await Promise.all([
    viewer.api.GET("/phenomena/{phenomenonId}", { params: { path: { phenomenonId } }, cache: "no-store" }).catch(() => undefined),
    viewer.api.GET("/categories", { cache: "no-store" }).catch(() => undefined),
  ]);
  if (result?.data && categories?.data) {
    return <PhenomenonEditor initial={result.data} categories={categories.data.items} />;
  }
  if (result?.response.status === 404) {
    return notFound;
  }
  return <Notice title={t("editorLoadFailedTitle")}>{t("editorLoadFailedBody")}</Notice>;
}
