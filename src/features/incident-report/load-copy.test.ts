import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { loadFailureKey, problemKey, problemsOf } from "./load-copy";

describe("problemKey", () => {
  it("names a row's problem by its code, and any code it does not know as other", () => {
    expect(problemKey("region_not_found")).toBe("region_not_found");
    expect(problemKey("invalid_occurred_on")).toBe("invalid_occurred_on");
    expect(problemKey("something_new")).toBe("other");
  });
});

describe("loadFailureKey", () => {
  it("names an unreachable API, and anything that is not a failed request as other", () => {
    expect(loadFailureKey(new RequestFailed(undefined, undefined))).toBe("unreachable");
    expect(loadFailureKey(new Error("x"))).toBe("other");
  });

  it("points at the row of a file that is not valid CSV when the API says which", () => {
    expect(loadFailureKey(new RequestFailed(400, "invalid_csv_file", { row: 3 }))).toBe("invalid_csv_file_row");
    expect(loadFailureKey(new RequestFailed(400, "invalid_csv_file"))).toBe("invalid_csv_file");
  });

  it("picks the message by code, and other for codes it does not know", () => {
    for (const code of ["file_too_large", "too_many_rows", "incident_report_load_duplicate", "phenomenon_not_accepting_reports", "forbidden"]) {
      expect(loadFailureKey(new RequestFailed(400, code))).toBe(code);
    }
    expect(loadFailureKey(new RequestFailed(500, "internal_error"))).toBe("other");
    expect(loadFailureKey(new RequestFailed(500, undefined))).toBe("other");
  });
});

describe("problemsOf", () => {
  it("lists the well-formed problems of a refused load and whether the list was cut", () => {
    const error = new RequestFailed(400, "invalid_incident_report_load", {
      problems: [{ row: 2, column: "regionId", code: "region_not_found" }, { row: "3" }, null, { row: 4, column: "occurredOn", code: "occurred_in_future" }],
      truncated: true,
    });
    expect(problemsOf(error)).toEqual({
      problems: [
        { row: 2, column: "regionId", code: "region_not_found" },
        { row: 4, column: "occurredOn", code: "occurred_in_future" },
      ],
      truncated: true,
    });
  });

  it("gives nothing for other failures, or a load without a list", () => {
    expect(problemsOf(new RequestFailed(400, "invalid_csv_file", { problems: [] }))).toBeUndefined();
    expect(problemsOf(new RequestFailed(400, "invalid_incident_report_load"))).toBeUndefined();
    expect(problemsOf(new Error("x"))).toBeUndefined();
    expect(problemsOf(new RequestFailed(400, "invalid_incident_report_load", { problems: [] }))).toEqual({ problems: [], truncated: false });
  });
});
