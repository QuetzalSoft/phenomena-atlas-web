import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { failureKey, operationKey } from "./region-copy";

describe("failureKey of a refused region change", () => {
  it("uses the fallback for anything that is not a failed request, and names an unreachable API", () => {
    expect(failureKey(new Error("x"), "saveFailed")).toBe("saveFailed");
    expect(failureKey(new RequestFailed(undefined, undefined), "saveFailed")).toBe("unreachable");
  });

  it("has a message of its own for every partition code", () => {
    for (const code of [
      "partition_version_conflict",
      "empty_change",
      "duplicate_region_in_change",
      "region_not_found",
      "invalid_geometry",
      "region_crosses_municipality",
      "region_out_of_area",
      "region_overlap",
      "partition_gap",
      "partition_not_loaded",
      "partition_version_not_found",
    ]) {
      expect(failureKey(new RequestFailed(409, code), "saveFailed")).toBe(code);
    }
  });

  it("tells an expired session and a lost admin role, and uses the fallback otherwise", () => {
    expect(failureKey(new RequestFailed(401, "unauthorized"), "saveFailed")).toBe("sessionExpired");
    expect(failureKey(new RequestFailed(403, "forbidden"), "saveFailed")).toBe("adminRoleLost");
    expect(failureKey(new RequestFailed(500, "internal_error"), "regionsLoadFailed")).toBe("regionsLoadFailed");
  });
});

describe("operationKey", () => {
  it("is the operation's error itself", () => {
    expect(operationKey("noRegion" as Parameters<typeof operationKey>[0])).toBe("noRegion");
  });
});
