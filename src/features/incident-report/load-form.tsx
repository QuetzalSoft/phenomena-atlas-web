"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { useRef, useState } from "react";
import { Field } from "@/components/field";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { loadFailureKey, problemKey, problemsOf } from "./load-copy";
import styles from "./incident-report.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type IncidentReportLoad = components["schemas"]["IncidentReportLoad"];

/** How often the state of an index history rebuild is asked again while one waits or runs. */
const rebuildPollMs = 4000;

const rebuildKey = (phenomenonId: number) => ["index-history-rebuild", phenomenonId] as const;

/** The most a file may weigh (ADR 0031). The API checks it too; this saves sending it. */
const maxFileBytes = 5 * 1024 * 1024;

/** An analyst picks a published phenomenon and loads a CSV file of reports into it. */
export function LoadForm({ phenomena }: { phenomena: Phenomenon[] }) {
  const t = useTranslations("ReportLoad");
  const [phenomenonId, setPhenomenonId] = useQueryState("phenomenon", parseAsInteger.withOptions({ history: "replace" }));
  const phenomenon = phenomena.find((candidate) => candidate.id === phenomenonId);

  return (
    <div className={styles.sections}>
      <section className={styles.card} aria-labelledby="load-phenomenon-title">
        <h2 id="load-phenomenon-title" className={styles.cardTitle}>{t("phenomenonTitle")}</h2>
        <Field label={t("whichPhenomenon")} hint={phenomenon?.description || undefined}>
          {(field) => (
            <select
              {...field}
              className={form.input}
              value={phenomenon?.id ?? ""}
              onChange={(event) => void setPhenomenonId(event.target.value === "" ? null : Number(event.target.value))}
              data-testid="phenomenon-select"
            >
              <option value="">{t("choosePhenomenon")}</option>
              {phenomena.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </section>
      {/* A new form for each phenomenon: its template and its past result are about that one. */}
      {phenomenon && <LoadFile key={phenomenon.id} phenomenon={phenomenon} />}
    </div>
  );
}

function LoadFile({ phenomenon }: { phenomenon: Phenomenon }) {
  const t = useTranslations("ReportLoad");
  const api = useSessionApi();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [triedToLoad, setTriedToLoad] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  const send = useMutation({
    mutationFn: async (chosen: File): Promise<IncidentReportLoad> => {
      const text = await chosen.text();
      return call(() =>
        api.POST("/phenomena/{phenomenonId}/incident-report-loads", {
          params: { path: { phenomenonId: phenomenon.id } },
          body: text,
          // The body is the file as it is, not JSON.
          bodySerializer: (body: string) => body,
          headers: { "Content-Type": "text/csv" },
        }),
      );
    },
    onSuccess: () => {
      // A load of past reports asks for a rebuild of the index history: ask where it stands.
      void queryClient.invalidateQueries({ queryKey: rebuildKey(phenomenon.id) });
      setFile(undefined);
      setTriedToLoad(false);
      if (input.current) {
        input.current.value = "";
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  });

  const download = async (name: string, fetchText: () => Promise<string>) => {
    setDownloadFailed(false);
    try {
      const text = await fetchText();
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadFailed(true);
    }
  };

  const tooLarge = file !== undefined && file.size > maxFileBytes;
  const issue = triedToLoad && !file ? t("noFile") : tooLarge ? t("failure.file_too_large") : undefined;

  const tryToLoad = () => {
    setTriedToLoad(true);
    if (file && !tooLarge) {
      send.mutate(file);
    }
  };

  if (send.isSuccess) {
    return (
      <section className={styles.card} aria-labelledby="load-done-title" data-testid="load-done">
        <h2 id="load-done-title" className={styles.cardTitle}>{t("doneTitle")}</h2>
        <p role="status">{t("done", { count: send.data.reportCount, phenomenon: phenomenon.name })}</p>
        <div className={styles.actions}>
          <Link href="/reports/mine" className={`${ui.button} ${form.primary}`}>{t("seeMine")}</Link>
          <button type="button" className={ui.button} onClick={() => send.reset()}>{t("loadAnother")}</button>
        </div>
        <HistoryRebuildStatus phenomenonId={phenomenon.id} />
      </section>
    );
  }

  const refused = send.isError ? problemsOf(send.error) : undefined;
  return (
    <>
      <HistoryRebuildStatus phenomenonId={phenomenon.id} />
      <section className={styles.card} aria-labelledby="load-file-title">
        <h2 id="load-file-title" className={styles.cardTitle}>{t("fileTitle")}</h2>
        <p className={styles.muted}>{t("fileHint")}</p>
        <div className={styles.actions}>
          <button
            type="button"
            className={ui.button}
            onClick={() =>
              void download(`incident-report-load-${phenomenon.id}.csv`, () =>
                call(() =>
                  api.GET("/phenomena/{phenomenonId}/incident-report-loads/template", {
                    params: { path: { phenomenonId: phenomenon.id } },
                    parseAs: "text",
                  }),
                ),
              )
            }
            data-testid="download-template"
          >
            {t("downloadTemplate")}
          </button>
          <button
            type="button"
            className={ui.button}
            onClick={() => void download("regions.csv", () => call(() => api.GET("/region-partition/reference", { parseAs: "text" })))}
            data-testid="download-regions"
          >
            {t("downloadRegions")}
          </button>
        </div>
        {downloadFailed && (
          <p className={form.errorText} role="alert">{t("downloadFailed")}</p>
        )}
        <Field label={t("file")} issue={issue}>
          {(field) => (
            <input
              {...field}
              ref={input}
              type="file"
              accept=".csv,text/csv"
              className={form.input}
              aria-invalid={issue !== undefined}
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                send.reset();
              }}
              data-testid="load-file"
            />
          )}
        </Field>
        <div className={styles.actions}>
          <button type="button" className={`${ui.button} ${form.primary}`} onClick={tryToLoad} disabled={send.isPending} data-testid="load-submit">
            {send.isPending ? t("loading") : t("load")}
          </button>
        </div>
        {send.isError && !refused && (
          <p className={form.errorText} role="alert" data-testid="load-failure">
            {t(`failure.${loadFailureKey(send.error)}`, { row: rowOf(send.error) ?? 0 })}
          </p>
        )}
      </section>
      {refused && (
        <section className={styles.card} aria-labelledby="load-problems-title" data-testid="load-problems">
          <h2 id="load-problems-title" className={styles.cardTitle}>{t("problemsTitle")}</h2>
          <p className={styles.muted}>{t("problemsLead")}</p>
          <table className={styles.problems}>
            <thead>
              <tr>
                <th scope="col">{t("row")}</th>
                <th scope="col">{t("column")}</th>
                <th scope="col">{t("problem")}</th>
              </tr>
            </thead>
            <tbody>
              {refused.problems.map((problem) => (
                <tr key={`${problem.row}-${problem.column}`}>
                  <td>{problem.row}</td>
                  <td><code>{problem.column}</code></td>
                  <td>{t(`problems.${problemKey(problem.code)}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {refused.truncated && <p className={styles.muted}>{t("problemsTruncated")}</p>}
        </section>
      )}
    </>
  );
}

/**
 * Where the rebuild of the phenomenon's index history stands (ADR 0032): a load of reports from
 * the past makes the API recompute the history in the background. Asked again every few seconds
 * while one waits or runs; says nothing if the state cannot be read.
 */
function HistoryRebuildStatus({ phenomenonId }: { phenomenonId: number }) {
  const t = useTranslations("ReportLoad");
  const format = useFormatter();
  const api = useSessionApi();
  const status = useQuery({
    queryKey: rebuildKey(phenomenonId),
    queryFn: () => call(() => api.GET("/phenomena/{phenomenonId}/index/history-rebuild", { params: { path: { phenomenonId } } })),
    refetchInterval: (query) => (query.state.data?.state === "up_to_date" ? false : rebuildPollMs),
  });
  if (!status.data) {
    return null;
  }
  const { state, from } = status.data;
  const date = from ? format.dateTime(new Date(`${from}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" }) : "";
  return (
    <div className={styles.muted} data-testid="history-rebuild" data-state={state}>
      <h3 className={styles.cardTitle}>{t("rebuildTitle")}</h3>
      <p role="status">{t(`rebuild.${state}`, { date })}</p>
    </div>
  );
}

/** The line a malformed file is wrong at, when the API says. */
function rowOf(error: unknown): number | undefined {
  const row = (error as { details?: { row?: unknown } }).details?.row;
  return typeof row === "number" ? row : undefined;
}
