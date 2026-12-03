import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { HealthCheck } from "./check-health";
import { CheckedAt } from "./checked-at";
import ui from "@/components/ui.module.css";
import styles from "./system-status.module.css";

type Status = "pending" | HealthCheck["outcome"];

interface HealthCardProps {
  title: string;
  description: ReactNode;
  check: HealthCheck | undefined;
  action?: ReactNode;
  testId: string;
}

export function HealthCard({ title, description, check, action, testId }: HealthCardProps) {
  const t = useTranslations("SystemStatus");
  const status: Status = check?.outcome ?? "pending";
  const statusLabel: Record<Status, string> = {
    pending: t("checking"),
    ok: t("operational"),
    failed: t("error"),
    unreachable: t("unreachable"),
  };

  return (
    <section className={ui.card} aria-labelledby={`${testId}-title`} data-testid={testId}>
      <header className={styles.cardHeader}>
        <h2 id={`${testId}-title`} className={styles.cardTitle}>{title}</h2>
        <span className={styles.status} data-status={status} data-testid={`${testId}-status`}>
          <span className={styles.dot} aria-hidden />
          {statusLabel[status]}
        </span>
      </header>
      <p className={styles.description}>{description}</p>

      <dl className={styles.facts}>
        <div>
          <dt>{t("target")}</dt>
          <dd className={styles.mono}>{check ? (check.target ?? t("notConfigured")) : "-"}</dd>
        </div>
        <div>
          <dt>{t("latency")}</dt>
          <dd>{check && "latencyMs" in check ? `${check.latencyMs} ms` : "-"}</dd>
        </div>
        <div>
          <dt>{t("checkedAt")}</dt>
          <dd>{check ? <CheckedAt iso={check.checkedAt} /> : "-"}</dd>
        </div>
      </dl>

      {check && check.outcome !== "ok" && (
        <p className={styles.problem} role="status">
          {problemCopy(check, t)}
        </p>
      )}

      {action && <footer className={styles.cardFooter}>{action}</footer>}
    </section>
  );
}

function problemCopy(check: Exclude<HealthCheck, { outcome: "ok" }>, t: ReturnType<typeof useTranslations<"SystemStatus">>): ReactNode {
  if (check.outcome === "unreachable") {
    return t("unreachableProblem");
  }
  return t.rich("answered", {
    status: check.httpStatus,
    hasCode: String(!!check.code),
    errorCode: check.code ?? "",
    code: (chunks) => <code>{chunks}</code>,
  });
}
