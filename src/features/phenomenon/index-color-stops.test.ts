import { describe, expect, it } from "vitest";
import { t } from "@/i18n/test-translator";
import { indexColorStopsIssue, newScale, reversed, stopItemsOf, stopsOf, withStopAdded } from "./index-color-stops";

const values = (items: { value: number | undefined }[]) => items.map((item) => item.value);

describe("index color stops in the editor", () => {
  it("round-trip saved stops, and send null for none", () => {
    expect(stopsOf(stopItemsOf([0, 5, 10]))).toEqual([0, 5, 10]);
    expect(stopItemsOf(null)).toEqual([]);
    expect(stopsOf([])).toBeNull();
  });

  it("send NaN for an empty stop", () => {
    expect(stopsOf(newScale())).toEqual([Number.NaN, Number.NaN]);
  });

  it("add a stop that continues the last step, or an empty one", () => {
    expect(values(withStopAdded(stopItemsOf([0, 5])))).toEqual([0, 5, 10]);
    expect(values(withStopAdded(stopItemsOf([100, 80])))).toEqual([100, 80, 60]);
    expect(values(withStopAdded(newScale()))).toEqual([undefined, undefined, undefined]);
    expect(values(withStopAdded(stopItemsOf([1, 2, 3, 4, 5, 6, 7])))).toHaveLength(7);
  });

  it("reverse, keeping each row's identity", () => {
    const items = stopItemsOf([0, 10]);
    expect(reversed(items)).toEqual([items[1], items[0]]);
  });

  it("are needed once published, and must be complete and monotonic", () => {
    expect(indexColorStopsIssue(null, "draft", t)).toBeUndefined();
    expect(indexColorStopsIssue(null, "published", t)).toMatch(/needs one/);
    expect(indexColorStopsIssue([0, Number.NaN], "draft", t)).toMatch(/number/);
    expect(indexColorStopsIssue([0, 10, 5], "draft", t)).toMatch(/greater/);
    expect(indexColorStopsIssue([10, 0], "published", t)).toBeUndefined();
  });
});
