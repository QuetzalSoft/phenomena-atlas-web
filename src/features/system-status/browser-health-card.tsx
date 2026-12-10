"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { checkHealth } from "./check-health";
import { HealthCard } from "./health-card";
import ui from "@/components/ui.module.css";

const refreshMs = 10_000;

/** Checks the API from the browser, the path Client Components use, across CORS. */
export function BrowserHealthCard() {
  const t = useTranslations("SystemStatus");
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["system-status", "browser-health"],
    queryFn: checkHealth,
    refetchInterval: refreshMs,
  });

  return (
    <HealthCard
      testId="browser-health"
      title={t("browserTitle")}
      description={t.rich("browserDescription", { seconds: refreshMs / 1000, code: (chunks) => <code>{chunks}</code> })}
      check={data}
      action={
        <button type="button" className={ui.button} onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? t("checkingButton") : t("checkAgain")}
        </button>
      }
    />
  );
}
