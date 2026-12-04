import { describe, expect, it } from "vitest";
import { t } from "@/i18n/test-translator";
import { RequestFailed } from "@/lib/api/request";
import { complaintDraftOf, emailHref, formalComplaintIssues, formalComplaintOf, hasFormalComplaint, newContact, phoneHref } from "./formal-complaint";
import { failureKey } from "./phenomenon-copy";

const fiscalia = { label: "Fiscalía del Estado", phones: ["+52 33 3837 6000", "33 3030 2900"], emails: ["denuncias@example.org"] };

describe("a formal complaint draft", () => {
  it("round-trips a saved complaint, phones before emails", () => {
    const saved = { message: "Not a complaint.\nCall:", contacts: [fiscalia, { label: "Línea 103", phones: ["103"], emails: [] }] };
    const draft = complaintDraftOf(saved);
    expect(draft.contacts[0]!.ways.map((way) => way.channel)).toEqual(["phone", "phone", "email"]);
    expect(formalComplaintOf(draft)).toEqual(saved);
  });

  it("is sent trimmed, dropping ways left empty", () => {
    const draft = complaintDraftOf({ message: "  Hi  ", contacts: [{ label: " SIAPA ", phones: [" 073 "], emails: [] }] });
    draft.contacts[0]!.ways.push({ uid: "x", channel: "email", value: "   " });
    expect(formalComplaintOf(draft)).toEqual({ message: "Hi", contacts: [{ label: "SIAPA", phones: ["073"], emails: [] }] });
  });

  it("starts a new contact with one empty phone, which is not sent", () => {
    const contact = newContact();
    expect(contact.ways).toMatchObject([{ channel: "phone", value: "" }]);
    expect(formalComplaintOf({ message: "", contacts: [contact] }).contacts[0]).toEqual({ label: "", phones: [], emails: [] });
  });

  it("counts as nothing to show when both parts are empty", () => {
    expect(hasFormalComplaint({ message: "", contacts: [] })).toBe(false);
    expect(hasFormalComplaint(undefined)).toBe(false);
    expect(hasFormalComplaint({ message: "Hi", contacts: [] })).toBe(true);
    expect(hasFormalComplaint({ message: "", contacts: [fiscalia] })).toBe(true);
  });
});

describe("formal complaint issues", () => {
  const issuesOf = (contacts: (typeof fiscalia)[], message = "") => formalComplaintIssues({ message, contacts }, t);

  it("accept phones alone, emails alone, or both", () => {
    expect(issuesOf([fiscalia, { label: "Línea 103", phones: ["103"], emails: [] }, { label: "Mail", phones: [], emails: ["a@b.mx"] }])).toEqual([]);
  });

  it("point at the contact with the first problem in it", () => {
    expect(issuesOf([fiscalia, { label: "", phones: ["073"], emails: [] }])).toEqual([{ path: "/formalComplaint/contacts/1", message: "Say who this contact is." }]);
    expect(issuesOf([{ label: "Nobody", phones: [], emails: [] }])[0]!.message).toMatch(/at least one phone number or email/);
    expect(issuesOf([{ label: "SIAPA", phones: ["073-1234"], emails: [] }])[0]!.message).toMatch(/digits and spaces/);
    expect(issuesOf([{ label: "SIAPA", phones: ["5"], emails: [] }])[0]!.message).toMatch(/digits and spaces/);
    expect(issuesOf([{ label: "SIAPA", phones: [], emails: ["quejas@siapa"] }])[0]!.message).toMatch(/email addresses such as/);
    const six = Array.from({ length: 6 }, () => "073");
    expect(issuesOf([{ label: "SIAPA", phones: six, emails: [] }])[0]!.message).toMatch(/at most 5 phone numbers/);
  });

  it("refuse a message that is too long", () => {
    expect(issuesOf([], "x".repeat(2001))).toEqual([{ path: "/formalComplaint/message", message: expect.stringMatching(/^Keep the message to 2,?000 characters\.$/) as unknown }]);
  });

  it("explain the API's refusal of a contact without a way", () => {
    expect(failureKey(new RequestFailed(400, "complaint_contact_without_way"), "saveFailed")).toBe("complaintContactWithoutWay");
  });
});

describe("contact links", () => {
  it("call the digits, keeping the +, and write to the address", () => {
    expect(phoneHref("+52 33 3837 6000")).toBe("tel:+523338376000");
    expect(phoneHref("073")).toBe("tel:073");
    expect(emailHref("denuncias@example.org")).toBe("mailto:denuncias@example.org");
  });
});
