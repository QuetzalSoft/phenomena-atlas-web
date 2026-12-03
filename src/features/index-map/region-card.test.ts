import { describe, expect, it } from "vitest";
import { contactHref } from "./region-card";

describe("contactHref", () => {
  it("calls a phone number, keeping a leading +", () => {
    expect(contactHref({ label: "Emergencias", channel: "phone", number: "911" })).toBe("tel:911");
    expect(contactHref({ label: "SIAPA", channel: "phone", number: "+52 33 3668 2400" })).toBe("tel:+523336682400");
  });

  it("opens a WhatsApp chat with the digits alone", () => {
    expect(contactHref({ label: "SIAPA", channel: "whatsapp", number: "+52 33 5164 4440" })).toBe("https://wa.me/523351644440");
  });
});
