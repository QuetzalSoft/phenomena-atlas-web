import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { failureKey } from "./report-copy";

describe("failureKey of a refused report", () => {
  it("uses the fallback for anything that is not a failed request, and names an unreachable API", () => {
    expect(failureKey(new TypeError("x"), "fileFailed")).toBe("fileFailed");
    expect(failureKey(new RequestFailed(undefined, undefined), "fileFailed")).toBe("unreachable");
  });

  it("picks the message by the API's code", () => {
    const keyOf = (code: string) => failureKey(new RequestFailed(400, code), "fileFailed");
    expect(keyOf("phenomenon_not_found")).toBe("phenomenonGone");
    expect(keyOf("phenomenon_not_accepting_reports")).toBe("notAccepting");
    expect(keyOf("region_not_found")).toBe("regionGone");
    expect(keyOf("occurred_in_future")).toBe("inFuture");
    expect(keyOf("missing_characteristic_value")).toBe("missingValue");
    expect(keyOf("invalid_characteristic_value")).toBe("invalidValue");
    expect(keyOf("number_out_of_range")).toBe("numberOutOfRange");
    expect(keyOf("text_too_long")).toBe("textTooLong");
    expect(keyOf("invalid_request")).toBe("invalidRequest");
    expect(keyOf("unauthorized")).toBe("sessionExpired");
    expect(keyOf("invalid_cursor")).toBe("invalidCursor");
  });

  it("tells the person the definition changed under them, whichever part changed", () => {
    for (const code of ["unknown_characteristic", "characteristic_retired", "unknown_choice_option", "choice_option_retired"]) {
      expect(failureKey(new RequestFailed(400, code), "fileFailed")).toBe("definitionChanged");
    }
  });

  it("uses the fallback for an unknown code or none", () => {
    expect(failureKey(new RequestFailed(500, "internal_error"), "loadFailed")).toBe("loadFailed");
    expect(failureKey(new RequestFailed(500, undefined), "loadFailed")).toBe("loadFailed");
    // Not codes of the mapping, though every object has them.
    expect(failureKey(new RequestFailed(400, "toString"), "loadFailed")).toBe("loadFailed");
    expect(failureKey(new RequestFailed(400, "constructor"), "loadFailed")).toBe("loadFailed");
  });
});
