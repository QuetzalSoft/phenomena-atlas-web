import { describe, expect, it } from "vitest";
import { formatEn, t } from "@/i18n/test-translator";
import { halfLifeIssue, indexSmoothingOf, restValueIssue, smoothingOf, smoothingText } from "./index-smoothing";

describe("index smoothing", () => {
  it("starts off with a day and 0 ready, or on with the saved values in the largest exact unit", () => {
    expect(smoothingOf(null)).toEqual({ enabled: false, halfLife: { amount: 1, unit: "days" }, rest: 0 });
    expect(smoothingOf({ halfLifeMinutes: 360, restValue: 2.5 })).toEqual({ enabled: true, halfLife: { amount: 6, unit: "hours" }, rest: 2.5 });
  });

  it("sends null when off, whatever values are kept, the half-life in minutes when on, and NaN while a field is empty", () => {
    expect(indexSmoothingOf({ enabled: false, halfLife: { amount: 2, unit: "hours" }, rest: 1 })).toBeNull();
    expect(indexSmoothingOf({ enabled: true, halfLife: { amount: 2, unit: "hours" }, rest: -1 })).toEqual({ halfLifeMinutes: 120, restValue: -1 });
    const empty = indexSmoothingOf({ enabled: true, halfLife: { amount: undefined, unit: "hours" }, rest: undefined });
    expect(empty?.halfLifeMinutes).toBeNaN();
    expect(empty?.restValue).toBeNaN();
  });

  it("accepts whole half-lives from 1 minute to 365 days", () => {
    for (const minutes of [1, 90, 525_600]) {
      expect(halfLifeIssue(minutes, t)).toBeUndefined();
    }
  });

  it("asks for a half-life while it is empty, and refuses fractions of a minute and values out of range", () => {
    expect(halfLifeIssue(Number.NaN, t)).toBe("Enter how long an old value takes to lose half its weight.");
    expect(halfLifeIssue(1.5, t)).toBe("Use a whole number of minutes.");
    for (const minutes of [0, -60, 525_601]) {
      expect(halfLifeIssue(minutes, t)).toBe("Use a half-life from 1 minute to 365 days.");
    }
  });

  it("accepts any finite rest value and asks for one while it is empty", () => {
    for (const rest of [0, -4.5, 1e6]) {
      expect(restValueIssue(rest, t)).toBeUndefined();
    }
    expect(restValueIssue(Number.NaN, t)).toBe("Enter the value a region drifts to while nothing is reported.");
  });

  it("explains the pace in the unit the admin reads", () => {
    expect(smoothingText({ halfLifeMinutes: 60, restValue: 0 }, t, formatEn)).toBe(
      "With no new reports, a region's index moves halfway to 0 every hour. A report filed 1 hour ago weighs half as much as one filed now.",
    );
    expect(smoothingText({ halfLifeMinutes: 2880, restValue: 1.25 }, t, formatEn)).toBe(
      "With no new reports, a region's index moves halfway to 1.25 every 2 days. A report filed 2 days ago weighs half as much as one filed now.",
    );
  });
});
