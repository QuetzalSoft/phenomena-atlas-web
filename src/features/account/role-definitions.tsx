import { useTranslations } from "next-intl";
import { roles, type Role } from "./role";
import { RoleBadge } from "./role-badge";
import styles from "./account.module.css";

/** The fixed set of roles, lowest first. Each includes everything the ones before it can do. */
export function RoleDefinitions({ current }: { current?: Role }) {
  const t = useTranslations("Roles");
  return (
    <div data-testid="role-definitions">
      <p className={styles.muted}>{t("intro")}</p>
      <ol className={styles.roleList}>
        {roles.map((role) => (
          <li key={role} className={styles.roleItem} data-current={role === current || undefined}>
            <div className={styles.roleHeader}>
              <RoleBadge role={role} />
              {role === current && <span className={styles.youTag}>{t("yourRole")}</span>}
            </div>
            <p className={styles.rolePurpose}>{t(`${role}.purpose`)}</p>
            {role !== "user" && <p className={styles.roleIncludes}>{t(`${role}.includes`)}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
