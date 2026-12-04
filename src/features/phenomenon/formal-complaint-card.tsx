"use client";

import { useTranslations } from "next-intl";
import {
  type ComplaintChannel,
  type ComplaintDraft,
  type ContactItem,
  maxComplaintContacts,
  maxComplaintMessageLength,
  maxContactLabelLength,
  maxContactWaysPerChannel,
  newContact,
  newWay,
} from "./formal-complaint";
import { CloseIcon } from "./icons";
import styles from "./phenomenon.module.css";

interface FormalComplaintCardProps {
  value: ComplaintDraft;
  /** The issue of the contact at an index, or undefined. */
  issueAt: (index: number) => string | undefined;
  messageIssue: string | undefined;
  disabled: boolean;
  onChange: (value: ComplaintDraft) => void;
}

/**
 * What a person filing a report is told before confirming it: that a report is not a formal
 * complaint, and where to make one. A message and a list of contacts. ADR 0030.
 */
export function FormalComplaintCard({ value, issueAt, messageIssue, disabled, onChange }: FormalComplaintCardProps) {
  const t = useTranslations("FormalComplaint");
  const setContact = (uid: string, patch: Partial<ContactItem>) =>
    onChange({ ...value, contacts: value.contacts.map((contact) => (contact.uid === uid ? { ...contact, ...patch } : contact)) });

  return (
    <section className={styles.card} aria-labelledby="complaint-title">
      <div>
        <h2 id="complaint-title" className={styles.cardTitle}>{t("title")}</h2>
        <p className={styles.muted}>{t("lead")}</p>
      </div>
      <div className={styles.field}>
        <label htmlFor="complaint-message">{t("message")}</label>
        <textarea
          id="complaint-message"
          className={styles.input}
          value={value.message}
          maxLength={maxComplaintMessageLength}
          placeholder={t("messagePlaceholder")}
          disabled={disabled}
          aria-invalid={!!messageIssue || undefined}
          aria-describedby={messageIssue ? "complaint-message-issue" : "complaint-message-hint"}
          onChange={(event) => onChange({ ...value, message: event.target.value })}
        />
        {messageIssue ? (
          <span id="complaint-message-issue" className={styles.errorText}>{messageIssue}</span>
        ) : (
          <span id="complaint-message-hint" className={styles.hint}>{t("messageHint")}</span>
        )}
      </div>

      {value.contacts.length > 0 && (
        <ul className={styles.characteristics} aria-label={t("contacts")}>
          {value.contacts.map((contact, index) => {
            const issue = issueAt(index);
            const issueId = `complaint-contact-${contact.uid}-issue`;
            const phones = contact.ways.filter((way) => way.channel === "phone").length;
            const emails = contact.ways.length - phones;
            const full = (channel: ComplaintChannel) => (channel === "phone" ? phones : emails) >= maxContactWaysPerChannel;
            return (
              <li key={contact.uid} className={styles.characteristic} data-problem={!!issue || undefined} data-testid="complaint-contact">
                <div className={styles.complaintContactHeader}>
                  <div className={styles.field}>
                    <label htmlFor={`complaint-label-${contact.uid}`}>{t("label")}</label>
                    <input
                      id={`complaint-label-${contact.uid}`}
                      className={styles.input}
                      value={contact.label}
                      maxLength={maxContactLabelLength}
                      placeholder={t("labelPlaceholder")}
                      disabled={disabled}
                      aria-invalid={!!issue || undefined}
                      aria-describedby={issue ? issueId : undefined}
                      onChange={(event) => setContact(contact.uid, { label: event.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={t("removeContact", { name: contact.label || t("unnamed") })}
                    title={t("remove")}
                    disabled={disabled}
                    onClick={() => onChange({ ...value, contacts: value.contacts.filter((candidate) => candidate.uid !== contact.uid) })}
                  >
                    <CloseIcon />
                  </button>
                </div>
                <ul className={styles.options} aria-label={t("waysOf", { name: contact.label || t("unnamed") })}>
                  {contact.ways.map((way) => {
                    const setWay = (patch: Partial<typeof way>) =>
                      setContact(contact.uid, { ways: contact.ways.map((candidate) => (candidate.uid === way.uid ? { ...candidate, ...patch } : candidate)) });
                    return (
                      <li key={way.uid} className={styles.complaintWay} data-testid="complaint-way">
                        <select
                          className={styles.input}
                          aria-label={t("channel")}
                          value={way.channel}
                          disabled={disabled}
                          onChange={(event) => setWay({ channel: event.target.value as ComplaintChannel })}
                        >
                          <option value="phone" disabled={way.channel !== "phone" && full("phone")}>{t("phone")}</option>
                          <option value="email" disabled={way.channel !== "email" && full("email")}>{t("email")}</option>
                        </select>
                        <input
                          className={styles.input}
                          aria-label={way.channel === "phone" ? t("phoneNumber") : t("emailAddress")}
                          type={way.channel === "phone" ? "tel" : "email"}
                          inputMode={way.channel === "phone" ? "tel" : "email"}
                          placeholder={way.channel === "phone" ? "+52 33 3837 6000" : "denuncias@example.org"}
                          value={way.value}
                          maxLength={way.channel === "phone" ? 20 : 254}
                          disabled={disabled}
                          aria-invalid={!!issue || undefined}
                          onChange={(event) => setWay({ value: event.target.value })}
                        />
                        <button
                          type="button"
                          className={styles.iconButton}
                          aria-label={t("removeWay", { value: way.value || t(way.channel) })}
                          title={t("remove")}
                          disabled={disabled}
                          onClick={() => setContact(contact.uid, { ways: contact.ways.filter((candidate) => candidate.uid !== way.uid) })}
                        >
                          <CloseIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {issue && <span id={issueId} className={styles.errorText}>{issue}</span>}
                <div>
                  <button
                    type="button"
                    className={styles.linkButton}
                    disabled={disabled || (full("phone") && full("email"))}
                    onClick={() => setContact(contact.uid, { ways: [...contact.ways, newWay(full("phone") ? "email" : "phone")] })}
                  >
                    {t("addWay")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div>
        <button
          type="button"
          className={styles.linkButton}
          disabled={disabled || value.contacts.length >= maxComplaintContacts}
          onClick={() => onChange({ ...value, contacts: [...value.contacts, newContact()] })}
        >
          {t("addContact")}
        </button>
      </div>
    </section>
  );
}
