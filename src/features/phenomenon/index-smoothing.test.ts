import { describe, expect, it } from "vitest";
import { previousIndexWeightIssue, smoothingOf, smoothingText, weightOf } from "./index-smoothing";

describe("index smoothing", () => {
  it("starts off with the default weight ready, or on with the saved one", () => {
    expect(smoothingOf(null)).toEqual({ enabled: false, percent: 50 });
    expect(smoothingOf(70)).toEqual({ enabled: true, percent: 70 });
  });

  it("sends null when off, whatever weight is kept, and NaN while the weight is empty", () => {
    expect(weightOf({ enabled: false, percent: 70 })).toBeNull();
    expect(weightOf({ enabled: true, percent: 70 })).toBe(70);
    expect(weightOf({ enabled: true, percent: undefined })).toBeNaN();
  });

  it("accepts null and whole percentages from 1 to 99", () => {
    for (const percent of [null, 1, 50, 99]) {
      expect(previousIndexWeightIssue(percent)).toBeUndefined();
    }
  });

  it("asks for a weight while it is empty or not a number", () => {
    expect(previousIndexWeightIssue(Number.NaN)).toBe("Enter how much of the previous index to keep.");
  });

  it("refuses 0, 100 and fractions", () => {
    for (const percent of [0, 100, 50.5, -3]) {
      expect(previousIndexWeightIssue(percent)).toBe("Use a whole percentage from 1 to 99.");
    }
  });

  it("explains the blend", () => {
    expect(smoothingText(70)).toBe("Each refresh keeps 70% of the previous index and adds 30% from the reports filed since.");
  });
});
