import { describe, expect, it } from "vitest";
import { findIssues } from "./definition-issues";

const definition = { name: "Gender violence", description: "", characteristics: [], weightingFunction: { kind: "population" as const } };

describe("the category of a definition", () => {
  it("may be missing on a draft", () => {
    expect(findIssues(definition, "draft")).toEqual([]);
  });

  it("is needed once published or archived", () => {
    for (const status of ["published", "archived"] as const) {
      expect(findIssues(definition, status).map((issue) => issue.path)).toEqual(["/categoryId"]);
      expect(findIssues({ ...definition, categoryId: 3 }, status)).toEqual([]);
    }
  });
});
