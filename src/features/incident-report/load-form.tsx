"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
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

/** An analyst picks a published phenomenon and loads one or more CSV files of reports into it. */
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

/** Where one chosen file stands in a load of several. */
type FileState =
  | { file: File; state: "waiting" | "sending" }
  | { file: File; state: "loaded"; load: IncidentReportLoad }
  | { file: File; state: "refused"; error: unknown }
  | { file: File; state: "skipped" };

/**
 * Failures that would refuse every later file the same way: after one of them the rest are not
 * sent. Any other refusal is about that file alone, so the next ones are still sent.
 */
const stopsTheRest: ReadonlySet<string> = new Set(["unreachable", "unauthorized", "forbidden", "phenomenon_not_found", "phenomenon_not_accepting_reports"]);

/** Files in the order of their names, numbers compared as numbers: `2-of-6` before `10-of-12`. */
function byName(files: Iterable<File>): File[] {
  return [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function LoadFile({ phenomenon }: { phenomenon: Phenomenon }) {
  const t = useTranslations("ReportLoad");
  const format = useFormatter();
  const api = useSessionApi();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [triedToLoad, setTriedToLoad] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [results, setResults] = useState<FileState[]>();
  // Leaving the page or choosing another phenomenon stops sending the rest.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const send = async (chosen: File): Promise<IncidentReportLoad> => {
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
  };

  /** Sends the files one after another, so that each is checked and written on its own (ADR 0031). */
  const loadAll = async (chosen: File[]) => {
    let states: FileState[] = chosen.map((file) => ({ file, state: "waiting" }));
    const update = (index: number, next: FileState) => {
      states = states.map((current, position) => (position === index ? next : current));
      setResults(states);
    };
    setResults(states);
    window.scrollTo({ top: 0, behavior: "smooth" });
    for (const [index, file] of chosen.entries()) {
      if (!alive.current) {
        return;
      }
      update(index, { file, state: "sending" });
      try {
        update(index, { file, state: "loaded", load: await send(file) });
        // A load of past reports asks for a rebuild of the index history: ask where it stands.
        void queryClient.invalidateQueries({ queryKey: rebuildKey(phenomenon.id) });
      } catch (error) {
        update(index, { file, state: "refused", error });
        if (stopsTheRest.has(loadFailureKey(error))) {
          chosen.slice(index + 1).forEach((rest, offset) => update(index + 1 + offset, { file: rest, state: "skipped" }));
          return;
        }
      }
    }
  };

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

  const tooLarge = files.some((file) => file.size > maxFileBytes);
  const issue = triedToLoad && files.length === 0 ? t("noFile") : tooLarge ? t("someTooLarge") : undefined;

  const tryToLoad = () => {
    setTriedToLoad(true);
    if (files.length > 0 && !tooLarge) {
      void loadAll(files);
    }
  };

  const startAgain = () => {
    setResults(undefined);
    setFiles([]);
    setTriedToLoad(false);
  };

  if (results) {
    return <LoadResults phenomenon={phenomenon} results={results} onStartAgain={startAgain} />;
  }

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
              multiple
              accept=".csv,text/csv"
              className={form.input}
              aria-invalid={issue !== undefined}
              onChange={(event) => setFiles(byName(event.target.files ?? []))}
              data-testid="load-file"
            />
          )}
        </Field>
        {files.length > 0 && (
          <ul className={styles.fileList} aria-label={t("chosen", { count: files.length })} data-testid="chosen-files">
            {files.map((file, index) => (
              <li key={`${index}-${file.name}`} className={styles.fileItem} data-too-large={file.size > maxFileBytes}>
                <span className={styles.fileName}>{file.name}</span>
                <span className={styles.fileMeta}>{file.size > maxFileBytes ? t("failure.file_too_large") : fileSize(format, file.size)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.actions}>
          <button type="button" className={`${ui.button} ${form.primary}`} onClick={tryToLoad} data-testid="load-submit">
            {t("load", { count: files.length })}
          </button>
        </div>
      </section>
    </>
  );
}

/** How each file of a load went, while it runs and once it is done. */
function LoadResults({ phenomenon, results, onStartAgain }: { phenomenon: Phenomenon; results: FileState[]; onStartAgain: () => void }) {
  const t = useTranslations("ReportLoad");
  const running = results.some((result) => result.state === "waiting" || result.state === "sending");
  const loaded = results.flatMap((result) => (result.state === "loaded" ? [result.load] : []));
  const reports = loaded.reduce((sum, load) => sum + load.reportCount, 0);
  const sent = results.findIndex((result) => result.state === "sending");
  const outcome = running ? "running" : loaded.length === results.length ? "done" : loaded.length === 0 ? "none" : "partial";

  return (
    <>
      <HistoryRebuildStatus phenomenonId={phenomenon.id} />
      <section className={styles.card} aria-labelledby="load-results-title" data-testid={outcome === "done" ? "load-done" : "load-results"} data-outcome={outcome}>
        <h2 id="load-results-title" className={styles.cardTitle}>{t(`resultsTitle.${outcome}`)}</h2>
        <p className={styles.statusLine} role="status">
          {outcome === "running"
            ? t("progress", { current: sent + 1, files: results.length })
            : outcome === "done"
              ? t("done", { count: reports, files: results.length, phenomenon: phenomenon.name })
              : outcome === "partial"
                ? t("partial", { count: reports, loaded: loaded.length, files: results.length, phenomenon: phenomenon.name })
                : t("none", { files: results.length })}
        </p>
        <ol className={styles.fileList}>
          {results.map((result, index) => (
            <li key={`${index}-${result.file.name}`} className={styles.fileResult} data-testid="load-file-result" data-state={result.state}>
              <div className={styles.fileItem}>
                <span className={styles.fileName}>{result.file.name}</span>
                <span className={styles.fileState} data-state={result.state}>
                  {result.state === "loaded" ? t("fileState.loaded", { count: result.load.reportCount }) : t(`fileState.${result.state}`)}
                </span>
              </div>
              {result.state === "refused" && <Refusal error={result.error} />}
              {result.state === "skipped" && <p className={styles.muted}>{t("skippedReason")}</p>}
            </li>
          ))}
        </ol>
        {!running && (
          <div className={styles.actions}>
            {loaded.length > 0 && (
              <Link href="/reports/mine" className={`${ui.button} ${form.primary}`}>{t("seeMine")}</Link>
            )}
            <button type="button" className={`${ui.button} ${loaded.length === 0 ? form.primary : ""}`} onClick={onStartAgain}>
              {t("loadAnother")}
            </button>
          </div>
        )}
        {running && <p className={styles.muted}>{t("stayOnPage")}</p>}
      </section>
    </>
  );
}

/** Why the API refused one file: the rows to fix, or the reason for the whole file. */
function Refusal({ error }: { error: unknown }) {
  const t = useTranslations("ReportLoad");
  const refused = problemsOf(error);
  if (!refused) {
    return (
      <p className={form.errorText} role="alert" data-testid="load-failure">
        {t(`failure.${loadFailureKey(error)}`, { row: rowOf(error) ?? 0 })}
      </p>
    );
  }
  return (
    <div className={styles.fileProblems} data-testid="load-problems">
      <p className={styles.problemsTitle}>{t("problemsTitle")}</p>
      <p className={styles.muted}>{t("problemsLead")}</p>
      <div className={styles.problemsScroll}>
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
      </div>
      {refused.truncated && <p className={styles.muted}>{t("problemsTruncated")}</p>}
    </div>
  );
}

/** A file's size in KB, or MB from one megabyte up. */
function fileSize(format: ReturnType<typeof useFormatter>, bytes: number): string {
  return bytes < 1024 * 1024
    ? format.number(Math.max(1, Math.round(bytes / 1024)), { style: "unit", unit: "kilobyte" })
    : format.number(bytes / (1024 * 1024), { style: "unit", unit: "megabyte", maximumFractionDigits: 1 });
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
    <section className={styles.card} aria-labelledby="history-rebuild-title" data-testid="history-rebuild" data-state={state}>
      <h2 id="history-rebuild-title" className={styles.cardTitle}>{t("rebuildTitle")}</h2>
      <p className={styles.muted} role="status">{t(`rebuild.${state}`, { date })}</p>
    </section>
  );
}

/** The line a malformed file is wrong at, when the API says. */
function rowOf(error: unknown): number | undefined {
  const row = (error as { details?: { row?: unknown } }).details?.row;
  return typeof row === "number" ? row : undefined;
}
