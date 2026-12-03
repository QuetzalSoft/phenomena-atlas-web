import { useTranslations } from "next-intl";
import type { Role } from "./role";
import styles from "./account.module.css";

export function RoleBadge({ role }: { role: Role }) {
  const t = useTranslations("Roles");
  return (
    <span className={styles.roleBadge} data-role={role}>
      {t(`${role}.label`)}
    </span>
  );
}
