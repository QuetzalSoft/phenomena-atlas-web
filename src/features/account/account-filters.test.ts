import { describe, expect, it } from "vitest";
import { hasFilters, isInvertedRange, loadAccountFilters, noAccountFilters, searchMaxLength, toListParams, withAccountFilters } from "./account-filters";

describe("the account filters in the URL", () => {
  it("are read back as they were written", () => {
    const url = withAccountFilters("/admin/accounts", { q: "ana", role: "analyst", from: "2026-11-01", to: "2026-11-30" });
    expect(url).toBe("/admin/accounts?q=ana&role=analyst&from=2026-11-01&to=2026-11-30");
    expect(loadAccountFilters(url.slice(url.indexOf("?")))).toEqual({ q: "ana", role: "analyst", from: "2026-11-01", to: "2026-11-30" });
  });

  it("drop a role or day that is not valid, so a hand-edited link still opens", () => {
    expect(loadAccountFilters("?role=owner&from=2026-13-40&to=yesterday")).toEqual(noAccountFilters);
  });

  it("leave nothing in the URL when there are no filters", () => {
    expect(withAccountFilters("/admin/accounts", noAccountFilters)).toBe("/admin/accounts");
  });
});

describe("hasFilters", () => {
  it("ignores a search of only spaces", () => {
    expect(hasFilters(noAccountFilters)).toBe(false);
    expect(hasFilters({ ...noAccountFilters, q: "  " })).toBe(false);
    expect(hasFilters({ ...noAccountFilters, q: "a" })).toBe(true);
    expect(hasFilters({ ...noAccountFilters, role: "admin" })).toBe(true);
    expect(hasFilters({ ...noAccountFilters, to: "2026-01-01" })).toBe(true);
  });
});

describe("isInvertedRange", () => {
  it("is a last day before the first; the same day is a valid range", () => {
    expect(isInvertedRange({ ...noAccountFilters, from: "2026-11-30", to: "2026-11-01" })).toBe(true);
    expect(isInvertedRange({ ...noAccountFilters, from: "2026-11-01", to: "2026-11-01" })).toBe(false);
    expect(isInvertedRange({ ...noAccountFilters, from: "2026-11-30" })).toBe(false);
  });
});

describe("toListParams", () => {
  it("sends whole UTC days, the last one included", () => {
    expect(toListParams({ q: "", role: null, from: "2026-11-01", to: "2026-12-31" })).toEqual({
      createdFrom: "2026-11-01T00:00:00.000Z",
      createdBefore: "2027-01-01T00:00:00.000Z",
    });
  });

  it("trims the search and cuts it to the contract's limit, and sends none when blank", () => {
    expect(toListParams({ ...noAccountFilters, q: `  ${"a".repeat(150)} ` })).toEqual({ q: "a".repeat(searchMaxLength) });
    expect(toListParams({ ...noAccountFilters, q: "   " })).toEqual({});
  });

  it("sends the role", () => {
    expect(toListParams({ ...noAccountFilters, role: "user" })).toEqual({ role: "user" });
  });
});
