import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { failureKey } from "./subscription-copy";

describe("failureKey of a refused subscription change", () => {
  it("uses the fallback for anything that is not a failed request, and names an unreachable API", () => {
    expect(failureKey(new Error("x"), "saveFailed")).toBe("saveFailed");
    expect(failureKey(new RequestFailed(undefined, undefined), "saveFailed")).toBe("unreachable");
  });

  it("picks the message by the API's code", () => {
    const keyOf = (code: string) => failureKey(new RequestFailed(400, code), "saveFailed");
    expect(keyOf("email_not_verified")).toBe("emailNotVerified");
    expect(keyOf("phenomenon_not_accepting_subscriptions")).toBe("notAccepting");
    expect(keyOf("phenomenon_not_found")).toBe("phenomenonGone");
    expect(keyOf("region_not_found")).toBe("regionGone");
    expect(keyOf("subscription_not_found")).toBe("subscriptionGone");
    expect(keyOf("unauthorized")).toBe("sessionExpired");
  });

  it("uses the fallback for an unknown code, none, or one that only an object's prototype has", () => {
    for (const code of ["internal_error", undefined, "constructor", "toString"]) {
      expect(failureKey(new RequestFailed(500, code), "saveFailed")).toBe("saveFailed");
    }
  });
});
