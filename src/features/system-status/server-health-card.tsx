import { getTranslations } from "next-intl/server";
import { checkHealth } from "./check-health";
import { HealthCard } from "./health-card";

/** Checks the API from the Next.js server, the path Server Components use. */
export async function ServerHealthCard() {
  const [check, t] = await Promise.all([checkHealth(), getTranslations("SystemStatus")]);

  return (
    <HealthCard
      testId="server-health"
      title={t("serverTitle")}
      description={t.rich("serverDescription", { code: (chunks) => <code>{chunks}</code> })}
      check={check}
    />
  );
}
