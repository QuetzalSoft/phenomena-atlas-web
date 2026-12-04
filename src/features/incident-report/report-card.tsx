import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useFormatter, useTranslations } from "next-intl";
import { displayValue } from "./report-draft";
import styles from "./incident-report.module.css";

type Report = components["schemas"]["IncidentReport"];
/** What a card shows. A report not filed yet has no filing time. */
type Shown = Pick<Report, "phenomenonName" | "regionName" | "occurredOn" | "description" | "values"> & { createdAt?: string };
type Characteristic = components["schemas"]["Characteristic"];

/**
 * A report, filed or about to be. `characteristics` labels its values when the phenomenon's
 * definition is at hand; otherwise each value shows under its key.
 */
export function ReportCard({ report, characteristics, as: Tag = "li" }: { report: Shown; characteristics: readonly Characteristic[] | undefined; as?: "li" | "article" | "div" }) {
  const t = useTranslations("IncidentReport");
  const format = useFormatter();
  const byKey = new Map(characteristics?.map((characteristic) => [characteristic.key, characteristic]));
  const values = Object.entries(report.values);
  return (
    <Tag className={styles.report} data-testid="report">
      <div className={styles.reportHeader}>
        <h3 className={styles.reportTitle}>{report.phenomenonName}</h3>
        {report.createdAt && <span className={styles.reportMeta}>{t("filedAt", { date: format.dateTime(new Date(report.createdAt), { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" }) })}</span>}
      </div>
      <span className={styles.reportMeta}>
        {report.regionName} · {/* A YYYY-MM-DD day is midnight in UTC, so it is formatted there. */}
        {format.dateTime(new Date(`${report.occurredOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
      </span>
      {report.description && <p className={styles.reportDescription}>{report.description}</p>}
      {values.length > 0 && (
        <dl className={styles.values}>
          {values.map(([key, value]) => {
            const characteristic = byKey.get(key);
            return (
              <div key={key}>
                <dt>{characteristic?.label ?? key}</dt>
                <dd>{displayValue(characteristic, value, t)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </Tag>
  );
}
