"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { RegionSelect, regionOptions, useRegions } from "@/features/region/region-picker";
import { call, RequestFailed } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { failureKey } from "./subscription-copy";
import { mySubscriptionsKey } from "./subscription-queries";
import { type RegionsDraft, regionsDraftOf, regionsOf, withoutRegion, withRegion } from "./subscription-regions";
import styles from "./notification.module.css";

type Subscription = components["schemas"]["Subscription"];
type SubscriptionList = components["schemas"]["SubscriptionList"];

export type SubscriptionOutcome = "saved" | "stopped";

interface SubscriptionDialogProps {
  phenomenon: { id: number; name: string };
  /** What the account follows of this phenomenon now, or undefined when it does not follow it. */
  current: Subscription | undefined;
  open: boolean;
  /** Opens on the question whether to stop following, for an action that says only that. */
  stopping?: boolean;
  onClose: () => void;
  onDone: (outcome: SubscriptionOutcome) => void;
}

/**
 * Follows a phenomenon in all its regions or in some, changes which, or stops following it. A
 * native <dialog>: it traps focus and returns it to the button that opened it.
 */
export function SubscriptionDialog({ phenomenon, current, open, stopping = false, onClose, onDone }: SubscriptionDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) {
      return;
    }
    if (open && !element.open) {
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="subscription-title"
      data-testid="subscription-dialog"
      onCancel={(event) => {
        // Escape. The dialog closes through `open`, so the page and the dialog agree.
        event.preventDefault();
        if (!busy) {
          onClose();
        }
      }}
      onClick={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      {/* Mounted while open, so every opening starts from what the account follows now. */}
      {open && <SubscriptionForm phenomenon={phenomenon} current={current} stopping={stopping && current !== undefined} onBusy={setBusy} onClose={onClose} onDone={onDone} />}
    </dialog>
  );
}

interface SubscriptionFormProps {
  phenomenon: { id: number; name: string };
  current: Subscription | undefined;
  stopping: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onDone: (outcome: SubscriptionOutcome) => void;
}

function SubscriptionForm({ phenomenon, current, stopping, onBusy, onClose, onDone }: SubscriptionFormProps) {
  const t = useTranslations("Subscriptions");
  const failures = useTranslations("SubscriptionFailure");
  const api = useSessionApi();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<RegionsDraft>(() => regionsDraftOf(current?.regions));
  const [confirmingStop, setConfirmingStop] = useState(stopping);
  const [problem, setProblem] = useState<{ text: string; regionId?: number }>();
  const regions = regionsOf(draft);

  const save = useMutation({
    mutationFn: (sent: NonNullable<typeof regions>) =>
      call(() => api.PUT("/accounts/me/subscriptions/{phenomenonId}", { params: { path: { phenomenonId: phenomenon.id } }, body: { regions: sent } })),
    onMutate: () => {
      setProblem(undefined);
      onBusy(true);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<SubscriptionList>(mySubscriptionsKey, (list) =>
        list ? { items: [...list.items.filter((item) => item.phenomenonId !== saved.phenomenonId), saved].sort((a, b) => a.phenomenonName.localeCompare(b.phenomenonName)) } : list,
      );
      void queryClient.invalidateQueries({ queryKey: mySubscriptionsKey });
      onDone("saved");
    },
    onError: (error, sent) => {
      // `details.path` is like /regions/2: the region of the list that is no longer on the map.
      const path = error instanceof RequestFailed ? error.details?.path : undefined;
      const position = typeof path === "string" ? Number(path.match(/^\/regions\/(\d+)$/)?.[1]) : Number.NaN;
      setProblem({ text: failures(failureKey(error, "saveFailed")), ...(Array.isArray(sent) && Number.isInteger(position) && { regionId: sent[position] }) });
    },
    onSettled: () => onBusy(false),
  });

  const stop = useMutation({
    mutationFn: () => call(() => api.DELETE("/accounts/me/subscriptions/{phenomenonId}", { params: { path: { phenomenonId: phenomenon.id } } })),
    onMutate: () => {
      setProblem(undefined);
      onBusy(true);
    },
    onSuccess: () => {
      queryClient.setQueryData<SubscriptionList>(mySubscriptionsKey, (list) => (list ? { items: list.items.filter((item) => item.phenomenonId !== phenomenon.id) } : list));
      void queryClient.invalidateQueries({ queryKey: mySubscriptionsKey });
      onDone("stopped");
    },
    onError: (error) => {
      // Already gone, such as through a mail's link: what was asked is done.
      if (error instanceof RequestFailed && error.code === "subscription_not_found") {
        void queryClient.invalidateQueries({ queryKey: mySubscriptionsKey });
        onDone("stopped");
        return;
      }
      setConfirmingStop(false);
      setProblem({ text: failures(failureKey(error, "stopFailed")) });
    },
    onSettled: () => onBusy(false),
  });

  const busy = save.isPending || stop.isPending;
  const change = (next: RegionsDraft) => {
    setDraft(next);
    setProblem(undefined);
  };

  return (
    <div className={styles.dialogBody}>
      <h2 id="subscription-title" className={styles.cardTitle}>
        {current ? t("changeTitle", { name: phenomenon.name }) : t("followTitle", { name: phenomenon.name })}
      </h2>
      <p className={styles.muted}>{t("dialogLead")}</p>
      <fieldset className={styles.choice} disabled={busy}>
        <legend>{t("which")}</legend>
        <label className={styles.option}>
          <input type="radio" name="subscription-regions" checked={draft.all} onChange={() => change({ ...draft, all: true })} />
          {t("allRegions")}
        </label>
        <label className={styles.option}>
          <input type="radio" name="subscription-regions" checked={!draft.all} onChange={() => change({ ...draft, all: false })} />
          {t("chooseRegions")}
        </label>
      </fieldset>
      {!draft.all && (
        <RegionsField draft={draft} invalidRegionId={problem?.regionId} disabled={busy} onChange={change} />
      )}
      {problem && (
        <p className={form.errorText} role="alert" data-testid="subscription-problem">
          {problem.text}
        </p>
      )}
      {confirmingStop ? (
        <div className={styles.dialogActions} role="group" aria-label={t("stopGroup")}>
          <span className={styles.stop}>{t("confirmStop", { name: phenomenon.name })}</span>
          <button type="button" className={ui.button} onClick={() => setConfirmingStop(false)} disabled={busy}>
            {t("keepFollowing")}
          </button>
          <button type="button" className={`${ui.button} ${styles.danger}`} onClick={() => stop.mutate()} disabled={busy}>
            {stop.isPending ? t("stopping") : t("stopFollowing")}
          </button>
        </div>
      ) : (
        <div className={styles.dialogActions}>
          {current && (
            <button type="button" className={`${ui.button} ${styles.danger} ${styles.stop}`} onClick={() => setConfirmingStop(true)} disabled={busy}>
              {t("stopFollowing")}
            </button>
          )}
          <button type="button" className={ui.button} onClick={onClose} disabled={busy}>
            {t("cancel")}
          </button>
          <button type="button" className={`${ui.button} ${form.primary}`} onClick={() => regions && save.mutate(regions)} disabled={busy || regions === undefined}>
            {save.isPending ? t("saving") : current ? t("saveChanges") : t("follow")}
          </button>
        </div>
      )}
    </div>
  );
}

interface RegionsFieldProps {
  draft: RegionsDraft;
  invalidRegionId: number | undefined;
  disabled: boolean;
  onChange: (draft: RegionsDraft) => void;
}

/** Several regions of the current partition: the region picker adds one at a time, and each can be removed. */
function RegionsField({ draft, invalidRegionId, disabled, onChange }: RegionsFieldProps) {
  const t = useTranslations("Subscriptions");
  const { municipalities, partition } = useRegions();
  const options = useMemo(() => (partition.data ? regionOptions(partition.data, municipalities.data) : []), [partition.data, municipalities.data]);
  const byId = new Map(options.map((option) => [option.value, option]));
  const describedBy = draft.regionIds.length === 0 ? "subscription-regions-hint" : undefined;

  return (
    <div className={form.field}>
      <label htmlFor="subscription-region">{t("addRegion")}</label>
      {partition.data ? (
        <RegionSelect
          id="subscription-region"
          partition={partition.data}
          municipalities={municipalities.data}
          value={undefined}
          onChange={(regionId) => onChange(withRegion(draft, regionId))}
          invalid={false}
          disabled={disabled}
          aria-describedby={describedBy}
        />
      ) : (
        <p className={form.hint}>{partition.isError ? t("regionsFailed") : t("regionsLoading")}</p>
      )}
      {draft.regionIds.length === 0 ? (
        <span id="subscription-regions-hint" className={form.hint}>{t("chooseAtLeastOne")}</span>
      ) : (
        <ul className={styles.regions} aria-label={t("chosenRegions")} data-testid="chosen-regions">
          {draft.regionIds.map((regionId) => {
            const option = byId.get(regionId);
            const name = option?.label ?? t("retiredRegion");
            return (
              <li key={regionId} className={styles.region} data-invalid={regionId === invalidRegionId || undefined}>
                <span>{name}</span>
                {option?.detail && <span className={styles.regionDetail}>{option.detail}</span>}
                <button type="button" className={styles.remove} aria-label={t("removeRegion", { name })} disabled={disabled} onClick={() => onChange(withoutRegion(draft, regionId))}>
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
