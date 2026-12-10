import { describe, expect, it } from "vitest";
import { regionColor } from "./region-colors";

describe("regionColor", () => {
  it("gives a region the same colour every time, so it keeps it across saves", () => {
    expect(regionColor("1042")).toBe(regionColor("1042"));
  });

  it("spreads regions over the whole palette", () => {
    const colours = new Set(Array.from({ length: 200 }, (_, id) => regionColor(String(id))));
    expect(colours.size).toBe(10);
    for (const colour of colours) {
      expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("colours a key of any length, the empty draft key included", () => {
    expect(regionColor("")).toMatch(/^#[0-9a-f]{6}$/);
    expect(regionColor("draft-".repeat(500))).toMatch(/^#[0-9a-f]{6}$/);
  });
});
