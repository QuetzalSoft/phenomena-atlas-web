import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

describe("safeReturnPath", () => {
  it("keeps a path on this site, with its query and fragment", () => {
    expect(safeReturnPath("/admin/phenomena/4?tab=index#stops")).toBe("/admin/phenomena/4?tab=index#stops");
    expect(safeReturnPath("/")).toBe("/");
  });

  it("sends anything that could leave the site to the home page", () => {
    for (const value of [
      "https://evil.example/",
      "//evil.example/",
      "/\\evil.example/",
      "\\\\evil.example/",
      "javascript:alert(1)",
      "evil.example",
      // Browsers drop tabs and line breaks from URLs, which would leave "//evil.example".
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
    ]) {
      expect(safeReturnPath(value), JSON.stringify(value)).toBe("/");
    }
  });

  it("sends a missing value to the home page", () => {
    expect(safeReturnPath(null)).toBe("/");
    expect(safeReturnPath(undefined)).toBe("/");
    expect(safeReturnPath("")).toBe("/");
  });
});
