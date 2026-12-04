import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import styles from "./phenomenon.module.css";

export function StatusBadge({ status }: { status: components["schemas"]["PhenomenonStatus"] }) {
  const t = useTranslations("PhenomenonStatus");
  return (
    <span className={styles.status} data-status={status} data-testid="phenomenon-status">
      {t(`${status}.label`)}
    </span>
  );
}
