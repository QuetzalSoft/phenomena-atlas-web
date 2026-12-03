import ui from "@/components/ui.module.css";
import { IndexMap } from "@/features/index-map/index-map";
import styles from "@/features/index-map/index-map.module.css";

export default function HomePage() {
  return (
    <main className={styles.page} data-page-width="wide">
      <div className={styles.header}>
        <p className={ui.eyebrow}>Phenomena Atlas</p>
        <h1 className={ui.title}>The metropolitan area, region by region</h1>
      </div>
      <IndexMap />
    </main>
  );
}
