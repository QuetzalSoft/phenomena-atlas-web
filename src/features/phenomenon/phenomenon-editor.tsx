"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import ui from "@/components/ui.module.css";
import { SignInLink } from "@/features/account/sign-in-link";
import { CategoryPicker } from "@/features/category/category-picker";
import { call, RequestFailed } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { newCharacteristic } from "./characteristic-draft";
import { ColorStopsField } from "./color-stops-field";
import { type CharacteristicItem, CharacteristicsEditor } from "./characteristics-editor";
import { findIssues } from "./definition-issues";
import { type ComplaintDraft, complaintDraftOf, formalComplaintOf } from "./formal-complaint";
import { FormalComplaintCard } from "./formal-complaint-card";
import { NumberField } from "./number-field";
import { type StopItem, stopItemsOf, stopsOf } from "./index-color-stops";
import { halfLifeIssue, indexSmoothingOf, restValueIssue, type SmoothingDraft, smoothingOf, smoothingText } from "./index-smoothing";
import { notificationSettingsOf, type NotificationsDraft, notificationsDraftOf } from "./notification-settings";
import { NotificationsCard } from "./notifications-card";
import { failureKey, type PhenomenonFailureKey } from "./phenomenon-copy";
import { amountOf, type IntervalAmount, intervalText, type IntervalUnit, intervalUnits, minutesOf } from "./refresh-interval";
import { StatusBadge } from "./status-badge";
import { WeightingEditor } from "./weighting-editor";
import { blankPaths, renameKey, type WeightingExpression } from "./weighting-tree";
import styles from "./phenomenon.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type Status = components["schemas"]["PhenomenonStatus"];
type PhenomenonChange = components["schemas"]["PhenomenonChange"];
/** What a save sends, but the revision it is based on. */
type Change = Omit<PhenomenonChange, "baseRevision"> & {
  refreshIntervalMinutes: number;
  indexSmoothing: IndexSmoothing | null;
  indexColorStops: number[] | null;
  notifications: NotificationSettings | null;
  categoryId: number | null;
  formalComplaint: FormalComplaint;
};
type IndexSmoothing = components["schemas"]["IndexSmoothing"];
type NotificationSettings = components["schemas"]["NotificationSettings"];
type FormalComplaint = components["schemas"]["FormalComplaint"];
type Category = components["schemas"]["Category"];

interface Draft {
  name: string;
  description: string;
  categoryId: number | undefined;
  items: CharacteristicItem[];
  weightingFunction: WeightingExpression;
  refreshInterval: IntervalAmount;
  smoothing: SmoothingDraft;
  colorStops: StopItem[];
  notifications: NotificationsDraft;
  formalComplaint: ComplaintDraft;
}

interface Message {
  tone: "ok" | "error";
  text: string;
  /** The API's error code, when the message is a refusal. */
  code?: string;
  action?: ReactNode;
}

let uidCounter = 0;
const nextUid = () => `c${(uidCounter += 1)}`;

function draftOf(phenomenon: Phenomenon): Draft {
  return {
    name: phenomenon.name,
    description: phenomenon.description,
    categoryId: phenomenon.categoryId,
    items: phenomenon.characteristics.map((characteristic) => ({ uid: nextUid(), value: characteristic, saved: characteristic, keyEdited: false })),
    weightingFunction: phenomenon.weightingFunction,
    refreshInterval: amountOf(phenomenon.refreshIntervalMinutes),
    smoothing: smoothingOf(phenomenon.indexSmoothing),
    colorStops: stopItemsOf(phenomenon.indexColorStops),
    notifications: notificationsDraftOf(phenomenon.notifications),
    formalComplaint: complaintDraftOf(phenomenon.formalComplaint),
  };
}

/**
 * The change a save sends. It always carries the index settings and the category, so the
 * API never falls back to keeping the current ones. NaN while a number field holds no number;
 * null for no category.
 */
function changeOf(draft: Draft): Change {
  return {
    name: draft.name.trim(),
    description: draft.description.trim(),
    categoryId: draft.categoryId ?? null,
    characteristics: draft.items.map((item) => item.value),
    weightingFunction: draft.weightingFunction,
    refreshIntervalMinutes: minutesOf(draft.refreshInterval),
    indexSmoothing: indexSmoothingOf(draft.smoothing),
    indexColorStops: stopsOf(draft.colorStops),
    notifications: notificationSettingsOf(draft.notifications),
    formalComplaint: formalComplaintOf(draft.formalComplaint),
  };
}

function changeOfSaved(phenomenon: Phenomenon): Change {
  return {
    name: phenomenon.name,
    description: phenomenon.description,
    categoryId: phenomenon.categoryId ?? null,
    characteristics: phenomenon.characteristics,
    weightingFunction: phenomenon.weightingFunction,
    refreshIntervalMinutes: phenomenon.refreshIntervalMinutes,
    indexSmoothing: phenomenon.indexSmoothing,
    indexColorStops: phenomenon.indexColorStops,
    // Built the way the draft builds them, so the comparison does not depend on key order.
    notifications: notificationSettingsOf(notificationsDraftOf(phenomenon.notifications)),
    formalComplaint: formalComplaintOf(complaintDraftOf(phenomenon.formalComplaint)),
  };
}

/** An admin defines one phenomenon: its details, its characteristics and its weighting function. */
export function PhenomenonEditor({ initial, categories: initialCategories }: { initial: Phenomenon; categories: Category[] }) {
  const t = useTranslations("PhenomenonEditor");
  const failures = useTranslations("PhenomenonFailure");
  const definitionT = useTranslations("Definition");
  const statusT = useTranslations("PhenomenonStatus");
  const api = useSessionApi();
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [categories, setCategories] = useState(initialCategories);
  const [draft, setDraft] = useState(() => draftOf(initial));
  const [message, setMessage] = useState<Message>();
  const [problemPath, setProblemPath] = useState<string>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Empty fields are only pointed out once the admin tries to save, not while they type.
  const [triedToSave, setTriedToSave] = useState(false);

  const definition = useMemo(() => changeOf(draft), [draft]);
  // Compares minutes, so showing the same interval in another unit is not a change.
  const dirty = JSON.stringify(definition) !== JSON.stringify(changeOfSaved(saved));
  const allIssues = useMemo(() => findIssues(definition, saved.status, definitionT), [definition, saved.status, definitionT]);
  // Problems in the function follow from other edits, such as retiring a characteristic it
  // uses, and so do those of the notifications marked `follows`, such as a window left shorter
  // than a new refresh interval, so they show straight away.
  const issues = useMemo(
    () => new Map(allIssues.filter((issue) => triedToSave || issue.follows || issue.path.startsWith("/weightingFunction")).map((issue) => [issue.path, issue.message])),
    [allIssues, triedToSave],
  );
  /** The issue at a path, or the API's refusal when it pointed there. */
  const issueAt = (path: string) => issues.get(path) ?? (problemPath === path ? message?.text : undefined);
  const nameIssue = issues.get("/name");
  // The API points a notification window left too short by a new interval at the interval.
  const intervalIssue =
    issues.get("/refreshIntervalMinutes") ?? (problemPath === "/refreshIntervalMinutes" && message?.code === "notification_window_too_short" ? message.text : undefined);
  const categoryIssue = issues.get("/categoryId") ?? (problemPath === "/categoryId" ? message?.text : undefined);
  const halfLifeIssueText = issues.get("/indexSmoothing/halfLifeMinutes");
  const restIssue = issues.get("/indexSmoothing/restValue");
  const stopsIssue = issues.get("/indexColorStops") ?? (problemPath === "/indexColorStops" ? message?.text : undefined);

  const change = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setProblemPath(undefined);
    if (message?.tone === "ok") {
      setMessage(undefined);
    }
  };

  const refused = (error: unknown, fallback: PhenomenonFailureKey) => {
    const failure = error instanceof RequestFailed ? error : new RequestFailed(undefined, undefined);
    const path = failure.details?.path;
    setProblemPath(typeof path === "string" ? path : undefined);
    setMessage({
      tone: "error",
      text: failures(failureKey(failure, fallback)),
      code: failure.code,
      ...(failure.code === "phenomenon_revision_conflict" && {
        action: (
          <button type="button" className={ui.button} onClick={() => void loadLatest()}>
            {t("loadTheirs")}
          </button>
        ),
      }),
      ...(failure.status === 401 && { action: <SignInLink label={t("signInAgain")} /> }),
    });
  };

  const loadLatest = async () => {
    const latest = await call(() => api.GET("/phenomena/{phenomenonId}", { params: { path: { phenomenonId: saved.id } } })).catch(() => undefined);
    if (!latest) {
      setMessage({ tone: "error", text: t("latestFailed") });
      return;
    }
    setSaved(latest);
    setDraft(draftOf(latest));
    setProblemPath(undefined);
    setMessage({ tone: "ok", text: t("showingLatest") });
  };

  const save = useMutation({
    mutationFn: () =>
      call(() => api.PUT("/phenomena/{phenomenonId}", { params: { path: { phenomenonId: saved.id } }, body: { baseRevision: saved.revision, ...definition } satisfies PhenomenonChange })),
    onMutate: () => setMessage(undefined),
    onSuccess: (updated) => {
      setSaved(updated);
      setDraft(draftOf(updated));
      setTriedToSave(false);
      setMessage({ tone: "ok", text: t("saved") });
    },
    onError: (error) => refused(error, "saveFailed"),
  });

  const changeStatus = useMutation({
    mutationFn: (status: Status) =>
      call(() => api.PUT("/phenomena/{phenomenonId}/status", { params: { path: { phenomenonId: saved.id } }, body: { baseRevision: saved.revision, status } })),
    onMutate: () => setMessage(undefined),
    onSuccess: (updated) => {
      setSaved(updated);
      setDraft(draftOf(updated));
      setMessage({ tone: "ok", text: updated.status === "published" ? t("published") : t("archived") });
      router.refresh();
    },
    onError: (error) => refused(error, "statusFailed"),
  });

  const remove = useMutation({
    mutationFn: () => call(() => api.DELETE("/phenomena/{phenomenonId}", { params: { path: { phenomenonId: saved.id } } })),
    onSuccess: () => {
      router.push("/admin/phenomena");
      router.refresh();
    },
    onError: (error) => {
      setConfirmingDelete(false);
      refused(error, "deleteFailed");
    },
  });

  const busy = save.isPending || changeStatus.isPending || remove.isPending;
  const savedBlanks = blankPaths(saved.weightingFunction);

  const addCharacteristic = () =>
    change({ items: [...draft.items, { uid: nextUid(), value: newCharacteristic(draft.items.map((item) => item.value.key)), saved: undefined, keyEdited: false }] });

  const changeItems = (items: CharacteristicItem[]) => {
    // A key that changed is followed by the function, so renaming does not break it.
    let weightingFunction = draft.weightingFunction;
    for (const item of items) {
      const before = draft.items.find((candidate) => candidate.uid === item.uid);
      if (before && before.value.key !== item.value.key) {
        weightingFunction = renameKey(weightingFunction, before.value.key, item.value.key);
      }
    }
    change({ items, weightingFunction });
  };

  const trySave = () => {
    setTriedToSave(true);
    if (allIssues.length === 0) {
      save.mutate();
    }
  };

  const discard = () => {
    setTriedToSave(false);
    setDraft(draftOf(saved));
    setProblemPath(undefined);
    setMessage(undefined);
  };

  let statusHint: string | undefined;
  if (dirty) {
    statusHint = t("hintDirty");
  } else if (saved.status !== "published" && savedBlanks.length > 0) {
    statusHint = t("hintFill");
  } else if (saved.status !== "published" && saved.categoryId === undefined) {
    statusHint = t("hintCategory");
  } else if (saved.status !== "published" && saved.indexColorStops === null) {
    statusHint = t("hintColours");
  }

  return (
    <>
      <Link href="/admin/phenomena" className={styles.backLink}>
        {t("back")}
      </Link>
      <div className={styles.titleRow}>
        <h1 className={ui.title} data-testid="phenomenon-name">{saved.name}</h1>
        <StatusBadge status={saved.status} />
      </div>

      <div className={styles.statusBar}>
        <p className={styles.muted}>{statusT(`${saved.status}.explanation`)}</p>
        <StatusActions
          status={saved.status}
          disabled={busy || dirty}
          canPublish={savedBlanks.length === 0 && saved.categoryId !== undefined && saved.indexColorStops !== null}
          confirmingDelete={confirmingDelete}
          onConfirmDelete={setConfirmingDelete}
          onStatus={(status) => changeStatus.mutate(status)}
          onDelete={() => remove.mutate()}
          pending={changeStatus.isPending ? "status" : remove.isPending ? "delete" : undefined}
        />
      </div>
      {statusHint && <p className={`${styles.hint} ${styles.statusHint}`}>{statusHint}</p>}

      <div className={styles.sections}>
        <section className={styles.card} aria-labelledby="details-title">
          <h2 id="details-title" className={styles.cardTitle}>{t("details")}</h2>
          <div className={styles.field}>
            <label htmlFor="phenomenon-name">{t("name")}</label>
            <input
              id="phenomenon-name"
              className={styles.input}
              value={draft.name}
              maxLength={200}
              disabled={busy}
              aria-invalid={!!nameIssue || undefined}
              aria-describedby={nameIssue ? "name-issue" : undefined}
              onChange={(event) => change({ name: event.target.value })}
            />
            {nameIssue && <span id="name-issue" className={styles.errorText}>{nameIssue}</span>}
          </div>
          <div className={styles.field}>
            <label htmlFor="phenomenon-description">{t("description")}</label>
            <textarea
              id="phenomenon-description"
              className={styles.input}
              value={draft.description}
              maxLength={2000}
              disabled={busy}
              aria-describedby="description-hint"
              onChange={(event) => change({ description: event.target.value })}
            />
            <span id="description-hint" className={styles.hint}>{t("descriptionHint")}</span>
          </div>
          <div className={styles.field}>
            <label htmlFor="phenomenon-category">{t("category")}</label>
            <CategoryPicker
              id="phenomenon-category"
              categories={categories}
              value={draft.categoryId}
              onChange={(categoryId) => change({ categoryId })}
              onCategories={setCategories}
              disabled={busy}
              invalid={!!categoryIssue}
              aria-describedby={categoryIssue ? "category-issue" : "category-hint"}
              errorId="category-create-error"
            />
            {categoryIssue ? (
              <span id="category-issue" className={styles.errorText}>{categoryIssue}</span>
            ) : (
              <span id="category-hint" className={styles.hint}>
                {t("categoryHint")}
              </span>
            )}
          </div>
        </section>

        <section className={styles.card} aria-labelledby="characteristics-title">
          <div>
            <h2 id="characteristics-title" className={styles.cardTitle}>{t("characteristicsTitle")}</h2>
            <p className={styles.muted}>
              {t("characteristicsLead")}
            </p>
          </div>
          <CharacteristicsEditor items={draft.items} onChange={changeItems} onAdd={addCharacteristic} issues={issues} problemPath={problemPath} disabled={busy} />
        </section>

        <section className={styles.card} aria-labelledby="function-title">
          <div>
            <h2 id="function-title" className={styles.cardTitle}>{t("functionTitle")}</h2>
            <p className={styles.muted}>
              {t("functionLead")}
            </p>
          </div>
          <WeightingEditor
            tree={draft.weightingFunction}
            characteristics={definition.characteristics}
            onChange={(weightingFunction) => change({ weightingFunction })}
            issues={issues}
            problemPath={problemPath}
            disabled={busy}
          />
        </section>

        <section className={styles.card} aria-labelledby="refresh-title">
          <div>
            <h2 id="refresh-title" className={styles.cardTitle}>{t("refreshTitle")}</h2>
            <p className={styles.muted}>
              {t("refreshLead")}
            </p>
          </div>
          <RefreshIntervalField
            value={draft.refreshInterval}
            minutes={definition.refreshIntervalMinutes}
            issue={intervalIssue}
            disabled={busy}
            onChange={(refreshInterval) => change({ refreshInterval })}
          />
          <SmoothingField
            value={draft.smoothing}
            smoothing={definition.indexSmoothing}
            halfLifeIssue={halfLifeIssueText}
            restIssue={restIssue}
            disabled={busy}
            onChange={(smoothing) => change({ smoothing })}
          />
        </section>

        <NotificationsCard
          value={draft.notifications}
          settings={definition.notifications}
          stops={definition.indexColorStops}
          weightingFunction={draft.weightingFunction}
          characteristics={definition.characteristics}
          smoothed={definition.indexSmoothing !== null}
          refreshIntervalMinutes={definition.refreshIntervalMinutes}
          thresholdIssue={issueAt("/notifications/threshold")}
          windowIssue={issueAt("/notifications/windowMinutes")}
          floorIssue={issueAt("/notifications/floorStop")}
          disabled={busy}
          onChange={(notifications) => change({ notifications })}
        />

        <section className={styles.card} aria-labelledby="colours-title">
          <div>
            <h2 id="colours-title" className={styles.cardTitle}>{t("coloursTitle")}</h2>
            <p className={styles.muted}>
              {t("coloursLead")}
            </p>
          </div>
          <ColorStopsField
            items={draft.colorStops}
            issue={stopsIssue}
            canClear={saved.status === "draft"}
            disabled={busy}
            onChange={(colorStops) => change({ colorStops })}
          />
        </section>

        <FormalComplaintCard
          value={draft.formalComplaint}
          issueAt={(index) => issueAt(`/formalComplaint/contacts/${index}`)}
          messageIssue={issueAt("/formalComplaint/message")}
          disabled={busy}
          onChange={(formalComplaint) => change({ formalComplaint })}
        />
      </div>

      {(dirty || message) && (
        <div className={styles.saveBar} data-testid="save-bar">
          {message ? (
            <div className={styles.message} data-tone={message.tone} role={message.tone === "error" ? "alert" : "status"} data-testid="phenomenon-message">
              <p>{message.text}</p>
              {message.action}
            </div>
          ) : (
            <p>{issues.size > 0 ? t("fixing", { count: issues.size }) : t("unsaved")}</p>
          )}
          {dirty && (
            <div className={styles.actions}>
              <button type="button" className={ui.button} onClick={discard} disabled={busy}>
                {t("discard")}
              </button>
              <button type="button" className={`${ui.button} ${styles.primary}`} onClick={trySave} disabled={busy || issues.size > 0}>
                {save.isPending ? t("saving") : t("save")}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

interface RefreshIntervalFieldProps {
  value: IntervalAmount;
  /** The interval in minutes, NaN while the amount is not a number. */
  minutes: number;
  issue: string | undefined;
  disabled: boolean;
  onChange: (value: IntervalAmount) => void;
}

/** An amount and a unit. Changing the unit keeps the amount: 6 hours becomes 6 days. */
function RefreshIntervalField({ value, minutes, issue, disabled, onChange }: RefreshIntervalFieldProps) {
  const t = useTranslations("PhenomenonEditor");
  const definitionT = useTranslations("Definition");
  const describedBy = issue ? "refresh-issue" : "refresh-text";
  return (
    <div className={styles.field}>
      <label htmlFor="refresh-amount">{t("refreshEvery")}</label>
      <div className={styles.intervalRow}>
        <NumberField
          id="refresh-amount"
          className={styles.input}
          value={value.amount}
          min={0}
          disabled={disabled}
          aria-invalid={!!issue || undefined}
          aria-describedby={describedBy}
          onValueChange={(amount) => onChange({ ...value, amount })}
        />
        <select
          className={styles.input}
          aria-label={t("unit")}
          value={value.unit}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, unit: event.target.value as IntervalUnit })}
        >
          {[...intervalUnits].reverse().map((info) => (
            <option key={info.unit} value={info.unit}>{t(`unitName.${info.unit}`)}</option>
          ))}
        </select>
      </div>
      {issue ? (
        <span id="refresh-issue" className={styles.errorText}>{issue}</span>
      ) : (
        <span id="refresh-text" className={styles.hint} data-testid="refresh-interval-text">
          {Number.isInteger(minutes) ? intervalText(minutes, definitionT) : ""}
        </span>
      )}
    </div>
  );
}

interface SmoothingFieldProps {
  value: SmoothingDraft;
  /** What a save sends: null when off, NaN in a field while it is not a number. */
  smoothing: IndexSmoothing | null;
  halfLifeIssue: string | undefined;
  restIssue: string | undefined;
  disabled: boolean;
  onChange: (value: SmoothingDraft) => void;
}

/** A switch, and while it is on, the half-life and the rest value. */
function SmoothingField({ value, smoothing, halfLifeIssue: halfLifeError, restIssue, disabled, onChange }: SmoothingFieldProps) {
  const t = useTranslations("PhenomenonEditor");
  const definitionT = useTranslations("Definition");
  const format = useFormatter();
  const valid = smoothing !== null && halfLifeIssue(smoothing.halfLifeMinutes, definitionT) === undefined && restValueIssue(smoothing.restValue, definitionT) === undefined;
  return (
    <div className={styles.smoothing}>
      <label className={styles.check}>
        <input type="checkbox" checked={value.enabled} disabled={disabled} onChange={(event) => onChange({ ...value, enabled: event.target.checked })} />
        {t("fade")}
      </label>
      {value.enabled ? (
        <>
          <div className={styles.smoothingFields}>
            <div className={styles.field}>
              <label htmlFor="half-life-amount">{t("halfLife")}</label>
              <div className={styles.intervalRow}>
                <NumberField
                  id="half-life-amount"
                  className={styles.input}
                  value={value.halfLife.amount}
                  min={0}
                  disabled={disabled}
                  aria-invalid={!!halfLifeError || undefined}
                  aria-describedby={halfLifeError ? "half-life-issue" : "smoothing-text"}
                  onValueChange={(amount) => onChange({ ...value, halfLife: { ...value.halfLife, amount } })}
                />
                <select
                  className={styles.input}
                  aria-label={t("halfLifeUnit")}
                  value={value.halfLife.unit}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...value, halfLife: { ...value.halfLife, unit: event.target.value as IntervalUnit } })}
                >
                  {[...intervalUnits].reverse().map((info) => (
                    <option key={info.unit} value={info.unit}>{t(`unitName.${info.unit}`)}</option>
                  ))}
                </select>
              </div>
              {halfLifeError && <span id="half-life-issue" className={styles.errorText}>{halfLifeError}</span>}
            </div>
            <div className={styles.field}>
              <label htmlFor="rest-value">{t("restValue")}</label>
              <NumberField
                id="rest-value"
                className={`${styles.input} ${styles.restInput}`}
                value={value.rest}
                disabled={disabled}
                aria-invalid={!!restIssue || undefined}
                aria-describedby={restIssue ? "rest-issue" : "smoothing-text"}
                onValueChange={(rest) => onChange({ ...value, rest })}
              />
              {restIssue && <span id="rest-issue" className={styles.errorText}>{restIssue}</span>}
            </div>
          </div>
          <span id="smoothing-text" className={styles.hint} data-testid="smoothing-text">
            {valid ? smoothingText(smoothing, definitionT, (rest) => format.number(rest, { maximumFractionDigits: 6 })) : ""}
          </span>
          <span className={styles.hint}>
            {t("smoothingHint")}
          </span>
        </>
      ) : (
        <span className={styles.hint} data-testid="smoothing-text">{t("smoothingOff")}</span>
      )}
    </div>
  );
}

interface StatusActionsProps {
  status: Status;
  disabled: boolean;
  canPublish: boolean;
  confirmingDelete: boolean;
  onConfirmDelete: (confirming: boolean) => void;
  onStatus: (status: Status) => void;
  onDelete: () => void;
  pending: "status" | "delete" | undefined;
}

function StatusActions({ status, disabled, canPublish, confirmingDelete, onConfirmDelete, onStatus, onDelete, pending }: StatusActionsProps) {
  const t = useTranslations("PhenomenonEditor");
  if (confirmingDelete) {
    return (
      <div className={styles.confirm} role="group" aria-label={t("deleteGroup")}>
        <span>{t("confirmDelete")}</span>
        <button type="button" className={`${ui.button} ${styles.danger}`} onClick={onDelete} disabled={pending === "delete"}>
          {pending === "delete" ? t("deleting") : t("delete")}
        </button>
        <button type="button" className={ui.button} onClick={() => onConfirmDelete(false)} disabled={pending === "delete"}>
          {t("cancel")}
        </button>
      </div>
    );
  }
  return (
    <div className={styles.actions}>
      {status === "draft" && (
        <button type="button" className={`${ui.button} ${styles.danger}`} onClick={() => onConfirmDelete(true)} disabled={disabled}>
          {t("deleteDraft")}
        </button>
      )}
      {status === "published" && (
        <button type="button" className={ui.button} onClick={() => onStatus("archived")} disabled={disabled}>
          {pending === "status" ? t("archiving") : t("archive")}
        </button>
      )}
      {status !== "published" && (
        <button type="button" className={`${ui.button} ${styles.primary}`} onClick={() => onStatus("published")} disabled={disabled || !canPublish}>
          {pending === "status" ? t("publishing") : status === "archived" ? t("publishAgain") : t("publish")}
        </button>
      )}
    </div>
  );
}
