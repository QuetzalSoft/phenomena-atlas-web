"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { Field } from "@/components/field";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { SignInLink } from "@/features/account/sign-in-link";
import { RegionPreview, RegionSelect, useRegions } from "@/features/region/region-picker";
import { call, RequestFailed } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { CharacteristicInput } from "./characteristic-input";
import { ConfirmReportDialog } from "./confirm-report-dialog";
import { ReportCard } from "./report-card";
import { failureKey } from "./report-copy";
import { ResponsibleUseNotice } from "./responsible-use";
import { activeCharacteristics, bodyOf, emptyDraft, findIssues, type ReportDraft, today, type ValueDraft } from "./report-draft";
import styles from "./incident-report.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type Report = components["schemas"]["IncidentReport"];

/** Anyone signed in picks a published phenomenon and files a report about it. */
export function ReportForm({ phenomena }: { phenomena: Phenomenon[] }) {
  const t = useTranslations("IncidentReport");
  const [phenomenonId, setPhenomenonId] = useQueryState("phenomenon", parseAsInteger.withOptions({ history: "replace" }));
  const phenomenon = phenomena.find((candidate) => candidate.id === phenomenonId);

  return (
    <div className={styles.sections}>
      <ResponsibleUseNotice />
      <section className={styles.card} aria-labelledby="phenomenon-title">
        <h2 id="phenomenon-title" className={styles.cardTitle}>{t("phenomenon")}</h2>
        <Field label={t("whatToReport")} hint={phenomenon?.description || undefined}>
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
      {/* A new form for each phenomenon: its characteristics are a different set of fields. */}
      {phenomenon && <ReportFields key={phenomenon.id} phenomenon={phenomenon} />}
    </div>
  );
}

function ReportFields({ phenomenon }: { phenomenon: Phenomenon }) {
  const t = useTranslations("IncidentReport");
  const failures = useTranslations("IncidentFailure");
  const regionT = useTranslations("Regions");
  const regionFailures = useTranslations("RegionFailure");
  const api = useSessionApi();
  const { municipalities, partition } = useRegions();
  const [draft, setDraft] = useState<ReportDraft>(emptyDraft);
  const [filed, setFiled] = useState<Report>();
  // Problems are only pointed out once the person tries to file, not while they type.
  const [triedToFile, setTriedToFile] = useState(false);
  const [refusal, setRefusal] = useState<{ text: string; path: string | undefined; expired: boolean }>();
  // The person checks the report as it will be filed before it is sent.
  const [confirming, setConfirming] = useState(false);

  const characteristics = useMemo(() => activeCharacteristics(phenomenon.characteristics), [phenomenon]);
  const maxDate = today();
  const allIssues = useMemo(() => findIssues(draft, phenomenon.characteristics, t, maxDate), [draft, phenomenon, maxDate, t]);
  const issues = triedToFile ? allIssues : new Map<string, string>();
  const issueAt = (path: string) => issues.get(path) ?? (refusal?.path === path ? refusal.text : undefined);

  const change = (patch: Partial<ReportDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setRefusal(undefined);
  };
  const changeValue = (key: string, value: ValueDraft) => change({ values: { ...draft.values, [key]: value } });

  const file = useMutation({
    mutationFn: () =>
      call(() =>
        api.POST("/phenomena/{phenomenonId}/incident-reports", {
          params: { path: { phenomenonId: phenomenon.id } },
          body: bodyOf(draft, phenomenon.characteristics),
        }),
      ),
    onMutate: () => setRefusal(undefined),
    // A refusal is shown on the form, next to the field at fault.
    onSettled: () => setConfirming(false),
    onSuccess: (report) => {
      setFiled(report);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: (error) => {
      const failure = error instanceof RequestFailed ? error : new RequestFailed(undefined, undefined);
      const path = failure.details?.path;
      setRefusal({ text: failures(failureKey(failure, "fileFailed")), path: typeof path === "string" ? path : undefined, expired: failure.status === 401 });
    },
  });

  const tryToFile = () => {
    setTriedToFile(true);
    if (allIssues.size === 0) {
      setConfirming(true);
    }
  };

  const body = bodyOf(draft, phenomenon.characteristics);
  const regionName = partition.data?.features.find((region) => region.id === draft.regionId)?.properties.name;
  const preview =
    confirming && regionName !== undefined
      ? { phenomenonName: phenomenon.name, regionName, occurredOn: body.occurredOn, description: body.description, values: body.values }
      : undefined;

  const startAnother = () => {
    setDraft(emptyDraft());
    setTriedToFile(false);
    setFiled(undefined);
    file.reset();
  };

  if (filed) {
    return (
      <section className={`${styles.card} ${styles.success}`} aria-labelledby="filed-title" data-testid="report-filed">
        <h2 id="filed-title" className={styles.successTitle}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <circle cx="11" cy="11" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="m6.5 11.5 3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t("filedTitle")}
        </h2>
        <p className={styles.muted}>{t("thanks", { name: phenomenon.name })}</p>
        <ReportCard report={filed} characteristics={phenomenon.characteristics} as="article" />
        <div className={styles.actions}>
          <button type="button" className={`${ui.button} ${form.primary}`} onClick={startAnother}>
            {t("another")}
          </button>
          <Link href="/reports/mine" className={ui.button}>
            {t("seeMine")}
          </Link>
        </div>
      </section>
    );
  }

  const busy = file.isPending;
  let regionControl;
  if (partition.data) {
    regionControl = (
      <>
        <Field label={t("region")} hint={t("regionHint")} issue={issueAt("/regionId")}>
          {(field) => (
            <RegionSelect
              {...field}
              partition={partition.data}
              municipalities={municipalities.data}
              value={draft.regionId}
              onChange={(regionId) => change({ regionId })}
              invalid={!!issueAt("/regionId")}
              disabled={busy}
            />
          )}
        </Field>
        <RegionPreview partition={partition.data} municipalities={municipalities.data} regionId={draft.regionId} />
      </>
    );
  } else if (partition.isError) {
    regionControl = (
      <p className={form.errorText} role="alert">
        {regionFailures("regionsLoadFailed")}
      </p>
    );
  } else {
    regionControl = <p className={styles.muted}>{regionT("loadingRegions")}</p>;
  }

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        tryToFile();
      }}
      aria-label={t("formLabel", { name: phenomenon.name })}
    >
      <section className={styles.card} aria-labelledby="where-title">
        <h2 id="where-title" className={styles.cardTitle}>{t("whereTitle")}</h2>
        <p className={styles.privacy}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M8 1.5 2.5 3.8v3.6c0 3.3 2.3 6.1 5.5 7.1 3.2-1 5.5-3.8 5.5-7.1V3.8L8 1.5Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          <span>{t("privacy")}</span>
        </p>
        {regionControl}
        <div className={styles.grid}>
          <Field label={t("day")} issue={issueAt("/occurredOn")}>
            {(field) => (
              <input
                {...field}
                type="date"
                className={form.input}
                value={draft.occurredOn}
                max={maxDate}
                aria-invalid={!!issueAt("/occurredOn") || undefined}
                disabled={busy}
                onChange={(event) => change({ occurredOn: event.target.value })}
              />
            )}
          </Field>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="what-title">
        <h2 id="what-title" className={styles.cardTitle}>{t("whatTitle")}</h2>
        <Field
          label={
            <>
              {t("description")}<span className={styles.optional}> {t("optional")}</span>
            </>
          }
          hint={t("descriptionHint")}
          issue={issueAt("/description")}
        >
          {(field) => (
            <textarea
              {...field}
              className={form.input}
              value={draft.description}
              maxLength={2000}
              rows={4}
              aria-invalid={!!issueAt("/description") || undefined}
              disabled={busy}
              onChange={(event) => change({ description: event.target.value })}
            />
          )}
        </Field>
        {characteristics.length > 0 && (
          <div className={styles.grid} data-testid="characteristic-fields">
            {characteristics.map((characteristic) => (
              <CharacteristicInput
                key={characteristic.key}
                characteristic={characteristic}
                value={draft.values[characteristic.key]}
                onChange={(value) => changeValue(characteristic.key, value)}
                issue={issueAt(`/values/${characteristic.key}`)}
                maxDate={maxDate}
                disabled={busy}
              />
            ))}
          </div>
        )}
      </section>

      <div className={styles.submitBar}>
        {refusal ? (
          <div className={styles.message} role="alert" data-testid="report-message">
            <p>{refusal.text}</p>
            {refusal.expired && <SignInLink label={t("signInAgain")} />}
          </div>
        ) : (
          <p>
            {issues.size > 0 ? t("fixing", { count: issues.size }) : t("onceFiled")}
          </p>
        )}
        <button type="submit" className={`${ui.button} ${form.primary}`} disabled={busy || issues.size > 0}>
          {busy ? t("filing") : t("fileReport")}
        </button>
      </div>
      <ConfirmReportDialog
        report={preview}
        characteristics={phenomenon.characteristics}
        formalComplaint={phenomenon.formalComplaint}
        filing={busy}
        onConfirm={() => file.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}
