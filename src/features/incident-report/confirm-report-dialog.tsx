"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import form from "@/components/form.module.css";
import ui from "@/components/ui.module.css";
import { emailHref, hasFormalComplaint, phoneHref } from "@/features/phenomenon/formal-complaint";
import { ReportCard } from "./report-card";
import { ResponsibleUseNotice } from "./responsible-use";
import styles from "./incident-report.module.css";

type Report = components["schemas"]["IncidentReport"];
type Characteristic = components["schemas"]["Characteristic"];
type FormalComplaint = components["schemas"]["FormalComplaint"];

interface ConfirmReportDialogProps {
  /** The report as it would be filed, or undefined while there is nothing to confirm. */
  report: Pick<Report, "phenomenonName" | "regionName" | "occurredOn" | "description" | "values"> | undefined;
  characteristics: readonly Characteristic[];
  /** Where to make a formal complaint about the phenomenon, as its admin wrote it. ADR 0030. */
  formalComplaint?: FormalComplaint;
  filing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Shows a report as it would be filed and asks before filing it. A native <dialog>: it traps
 * focus and returns it to the button that opened it. Escape and the backdrop go back to the
 * form, unless the report is already being filed.
 */
export function ConfirmReportDialog({ report, characteristics, formalComplaint, filing, onConfirm, onCancel }: ConfirmReportDialogProps) {
  const t = useTranslations("IncidentReport");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) {
      return;
    }
    if (report && !element.open) {
      element.showModal();
    } else if (!report && element.open) {
      element.close();
    }
  }, [report]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="confirm-report-title"
      aria-describedby="confirm-report-notice"
      data-testid="confirm-report"
      onCancel={(event) => {
        // Escape. The dialog closes through `report`, so the form and the dialog agree.
        event.preventDefault();
        if (!filing) {
          onCancel();
        }
      }}
      // A click on the backdrop lands on the dialog element itself, not on its content.
      onClick={(event) => event.target === event.currentTarget && !filing && onCancel()}
    >
      {report && (
        <div className={styles.dialogBody}>
          <h2 id="confirm-report-title" className={styles.cardTitle}>
            {t("confirmTitle")}
          </h2>
          <ResponsibleUseNotice id="confirm-report-notice" />
          <p className={styles.muted}>{t("confirmHint")}</p>
          <ReportCard report={report} characteristics={characteristics} as="div" />
          {hasFormalComplaint(formalComplaint) && <FormalComplaintNotice complaint={formalComplaint} />}
          <div className={styles.dialogActions}>
            <button type="button" className={ui.button} onClick={onCancel} disabled={filing}>
              {t("goBack")}
            </button>
            <button type="button" className={`${ui.button} ${form.primary}`} onClick={onConfirm} disabled={filing} autoFocus>
              {filing ? t("filing") : t("confirmAndFile")}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/**
 * That a report is not a formal complaint, and where to make one: the phenomenon's message and
 * its contacts, each phone a link that calls and each email a link that writes.
 */
function FormalComplaintNotice({ complaint }: { complaint: FormalComplaint }) {
  const t = useTranslations("FormalComplaint");
  return (
    <section className={styles.complaint} aria-labelledby="formal-complaint-title" data-testid="formal-complaint">
      <h3 id="formal-complaint-title" className={styles.complaintTitle}>{t("dialogTitle")}</h3>
      {complaint.message && <p className={styles.complaintMessage}>{complaint.message}</p>}
      {complaint.contacts.length > 0 && (
        <ul className={styles.complaintContacts}>
          {complaint.contacts.map((contact, index) => (
            <li key={index} className={styles.complaintContact}>
              <span className={styles.complaintLabel}>{contact.label}</span>
              <span className={styles.complaintWays}>
                {contact.phones.map((phone) => (
                  <a key={`p${phone}`} href={phoneHref(phone)} className={styles.complaintLink} aria-label={`${t("call")} ${contact.label}: ${phone}`}>
                    {phone}
                  </a>
                ))}
                {contact.emails.map((email) => (
                  <a key={`e${email}`} href={emailHref(email)} className={styles.complaintLink} aria-label={`${t("write")} ${contact.label}: ${email}`}>
                    {email}
                  </a>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
