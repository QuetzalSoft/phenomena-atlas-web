import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { IndexMap } from "@/features/index-map/index-map";
import styles from "@/features/index-map/index-map.module.css";

export default async function HomePage() {
  const t = await getTranslations("Home");
  return (
    <main className={styles.page} data-page-width="wide">
      <div className={styles.header}>
        <p className={ui.eyebrow}>Phenomena Atlas</p>
        <h1 className={ui.title}>{t("title")}</h1>
      </div>
      <IndexMap />
    </main>
  );
}
