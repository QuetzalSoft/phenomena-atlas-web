import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { profileFailureKey } from "./profile-failure";

describe("profileFailureKey", () => {
  it("tells an unreachable API apart from a refusal", () => {
    expect(profileFailureKey(new RequestFailed(undefined, undefined))).toBe("unreachable");
  });

  it("picks the message by the API's code", () => {
    const keyOf = (status: number, code: string) => profileFailureKey(new RequestFailed(status, code));
    expect(keyOf(409, "email_already_in_use")).toBe("emailInUse");
    expect(keyOf(409, "email_change_needs_confirmation")).toBe("emailChangeNeedsConfirmation");
    expect(keyOf(400, "invalid_account_details")).toBe("detailsNotAccepted");
    expect(keyOf(400, "invalid_request")).toBe("detailsNotAccepted");
    expect(keyOf(503, "account_update_unavailable")).toBe("updateUnavailable");
    expect(keyOf(404, "account_not_found")).toBe("notFound");
    expect(keyOf(401, "unauthorized")).toBe("sessionExpired");
    expect(keyOf(403, "forbidden")).toBe("notAllowed");
  });

  it("falls back to a general message for any other code, or none", () => {
    expect(profileFailureKey(new RequestFailed(500, "internal_error"))).toBe("updateGeneric");
    expect(profileFailureKey(new RequestFailed(502, undefined))).toBe("updateGeneric");
  });
});
