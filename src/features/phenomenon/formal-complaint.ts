// What a person filing a report is told about making a formal complaint: a message and the
// contacts where to make one. See ADR 0030 in the system repository.

import type { DefinitionT } from "@/i18n/definition-translator";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import type { Issue } from "./definition-issues";

type FormalComplaint = components["schemas"]["FormalComplaint"];
export type ComplaintChannel = "phone" | "email";

/** The longest message. From `FormalComplaint` in the contract. */
export const maxComplaintMessageLength = 2000;
/** The most contacts. From `FormalComplaint`. */
export const maxComplaintContacts = 10;
/** The most phone numbers, and the most email addresses, of one contact. From `ComplaintContact`. */
export const maxContactWaysPerChannel = 5;
/** The longest label. From `ComplaintContact`. */
export const maxContactLabelLength = 100;

/** A phone number as the contract takes it: digits and spaces, with an optional leading `+`. From `ComplaintPhone`. */
export const complaintPhonePattern = /^\+?[0-9][0-9 ]{1,18}[0-9]$/;
/** An email address as the contract takes it. From `ComplaintEmail`. */
export const complaintEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One phone number or email address being edited. */
export interface WayItem {
  uid: string;
  channel: ComplaintChannel;
  value: string;
}

/** One contact being edited. Its phones and emails are one list, so the admin picks each one's channel. */
export interface ContactItem {
  uid: string;
  label: string;
  ways: WayItem[];
}

/** A formal complaint as an admin edits it. */
export interface ComplaintDraft {
  message: string;
  contacts: ContactItem[];
}

let uidCounter = 0;
const nextUid = () => `fc${(uidCounter += 1)}`;

export const newWay = (channel: ComplaintChannel = "phone"): WayItem => ({ uid: nextUid(), channel, value: "" });
export const newContact = (): ContactItem => ({ uid: nextUid(), label: "", ways: [newWay()] });

/** The draft of a saved formal complaint: each contact's phones, then its emails. */
export function complaintDraftOf(complaint: FormalComplaint): ComplaintDraft {
  return {
    message: complaint.message,
    contacts: complaint.contacts.map((contact) => ({
      uid: nextUid(),
      label: contact.label,
      ways: [
        ...contact.phones.map((value) => ({ uid: nextUid(), channel: "phone" as const, value })),
        ...contact.emails.map((value) => ({ uid: nextUid(), channel: "email" as const, value })),
      ],
    })),
  };
}

/** What a save sends, trimmed. A way left empty is dropped, so an unused row is not an error. */
export function formalComplaintOf(draft: ComplaintDraft): FormalComplaint {
  const valuesOf = (ways: WayItem[], channel: ComplaintChannel) =>
    ways.filter((way) => way.channel === channel).map((way) => way.value.trim()).filter((value) => value !== "");
  return {
    message: draft.message.trim(),
    contacts: draft.contacts.map((contact) => ({ label: contact.label.trim(), phones: valuesOf(contact.ways, "phone"), emails: valuesOf(contact.ways, "email") })),
  };
}

/** Whether a phenomenon has anything to say about a formal complaint. */
export const hasFormalComplaint = (complaint: FormalComplaint | undefined): complaint is FormalComplaint =>
  complaint !== undefined && (complaint.message !== "" || complaint.contacts.length > 0);

/**
 * What the API would refuse in a formal complaint, one issue per contact at
 * `/formalComplaint/contacts/{i}`, the first problem found in it.
 */
export function formalComplaintIssues(complaint: FormalComplaint, t: DefinitionT): Issue[] {
  const issues: Issue[] = [];
  if (complaint.message.length > maxComplaintMessageLength) {
    issues.push({ path: "/formalComplaint/message", message: t("complaintMessageTooLong", { max: maxComplaintMessageLength }) });
  }
  complaint.contacts.forEach((contact, index) => {
    const path = `/formalComplaint/contacts/${index}`;
    if (contact.label === "") {
      issues.push({ path, message: t("complaintContactLabel") });
    } else if (contact.phones.length + contact.emails.length === 0) {
      issues.push({ path, message: t("complaintContactWithoutWay") });
    } else if (contact.phones.some((phone) => !complaintPhonePattern.test(phone))) {
      issues.push({ path, message: t("complaintPhone") });
    } else if (contact.emails.some((email) => !complaintEmailPattern.test(email) || email.length > 254)) {
      issues.push({ path, message: t("complaintEmail") });
    } else if (contact.phones.length > maxContactWaysPerChannel || contact.emails.length > maxContactWaysPerChannel) {
      issues.push({ path, message: t("complaintTooManyWays", { max: maxContactWaysPerChannel }) });
    }
  });
  return issues;
}

/** Where a phone link calls: the number's digits, with its `+`. */
export const phoneHref = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;
export const emailHref = (email: string) => `mailto:${email}`;
