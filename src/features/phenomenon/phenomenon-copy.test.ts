import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { failureKey } from "./phenomenon-copy";

describe("failureKey of a refused phenomenon change", () => {
  it("uses the fallback for anything that is not a failed request, and names an unreachable API", () => {
    expect(failureKey(new Error("x"), "saveFailed")).toBe("saveFailed");
    expect(failureKey(new RequestFailed(undefined, undefined), "saveFailed")).toBe("unreachable");
  });

  it("picks the message by the API's code", () => {
    const keyOf = (code: string) => failureKey(new RequestFailed(409, code), "saveFailed");
    expect(keyOf("phenomenon_revision_conflict")).toBe("revisionConflict");
    expect(keyOf("incomplete_weighting_function")).toBe("incompleteFunction");
    expect(keyOf("complaint_contact_without_way")).toBe("complaintContactWithoutWay");
    expect(keyOf("forbidden")).toBe("adminRoleLost");
  });

  it("uses the fallback for an unknown code, none, or one that only an object's prototype has", () => {
    for (const code of ["internal_error", undefined, "constructor", "hasOwnProperty"]) {
      expect(failureKey(new RequestFailed(500, code), "saveFailed")).toBe("saveFailed");
    }
  });
});
