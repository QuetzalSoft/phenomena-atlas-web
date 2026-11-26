import type { Metadata } from "next";
import ui from "@/components/ui.module.css";
import { AdminGate } from "@/features/account/admin-gate";
import { Notice } from "@/features/account/notice";
import { CategoriesAdmin } from "@/features/category/categories-admin";
import { getViewer } from "@/lib/api/server";
import styles from "@/features/phenomenon/phenomenon.module.css";

export const metadata: Metadata = { title: "Categories" };

// Categories change at any time, and the page depends on who is asking.
export const dynamic = "force-dynamic";

export default function CategoriesPage() {
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>Administration</p>
      <h1 className={ui.title}>Categories</h1>
      <p className={ui.lead}>The groups phenomena belong to. A map will show the phenomena of one category as layers of the same view.</p>
      <AdminGate path="/admin/categories" what="manage categories">
        <Categories />
      </AdminGate>
    </main>
  );
}

async function Categories() {
  const viewer = await getViewer();
  if (viewer.state !== "signed-in") {
    return null;
  }
  const result = await viewer.api.GET("/categories", { cache: "no-store" }).catch(() => undefined);
  if (!result?.data) {
    return (
      <div className={styles.sections}>
        <Notice title="Categories could not be loaded">The API did not return the list of categories. Reload the page to try again.</Notice>
      </div>
    );
  }
  return <CategoriesAdmin initial={result.data.items} />;
}
