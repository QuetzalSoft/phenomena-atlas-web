import { describe, expect, it } from "vitest";
import { t } from "@/i18n/test-translator";
import {
  colorStopsIssue,
  fillColorExpression,
  formatIndex,
  indexColor,
  noIndexColor,
  rampAnchors,
  rampColor,
  rampPosition,
  stopColors,
} from "./color-scale";

const [green, , , , red] = rampAnchors;

describe("the ramp", () => {
  it("runs from the green anchor to the red anchor, through every anchor", () => {
    expect(rampColor(0)).toBe(green);
    expect(rampColor(1)).toBe(red);
    for (const [index, anchor] of rampAnchors.entries()) {
      expect(rampColor(index / (rampAnchors.length - 1))).toBe(anchor);
    }
  });

  it("stays within its ends", () => {
    expect(rampColor(-3)).toBe(green);
    expect(rampColor(4)).toBe(red);
  });
});

describe("stop colours", () => {
  it("are the ends for two stops, and spread evenly for more", () => {
    expect(stopColors([0, 10])).toEqual([green, red]);
    expect(stopColors([0, 1, 2, 3, 4])).toEqual([...rampAnchors]);
    expect(stopColors([7, 1, -2])[0]).toBe(green);
  });
});

describe("where a value falls", () => {
  it("is linear between stops, each pair of stops taking an equal share of the ramp", () => {
    expect(rampPosition([0, 10, 100], 5)).toBeCloseTo(0.25);
    expect(rampPosition([0, 10, 100], 10)).toBeCloseTo(0.5);
    expect(rampPosition([0, 10, 100], 55)).toBeCloseTo(0.75);
  });

  it("takes the end colour beyond the first or last stop", () => {
    expect(rampPosition([0, 10], -1e9)).toBe(0);
    expect(rampPosition([0, 10], 1e9)).toBe(1);
    expect(rampPosition([-5, -1], -3)).toBeCloseTo(0.5);
  });

  it("reads decreasing stops from the first, so a higher index is greener", () => {
    expect(rampPosition([100, 50], 100)).toBe(0);
    expect(rampPosition([100, 50], 75)).toBeCloseTo(0.5);
    expect(rampPosition([100, 50], 20)).toBe(1);
    expect(rampPosition([100, 50], 500)).toBe(0);
  });

  it("paints no index apart from every value", () => {
    expect(indexColor([0, 10], null)).toBe(noIndexColor);
    expect(indexColor([0, 10], -1)).toBe(green);
    expect(indexColor([0, 10], 0)).not.toBe(noIndexColor);
  });
});

describe("the map expression", () => {
  const pairsOf = (stops: number[]) => {
    const expression = fillColorExpression(stops) as unknown[];
    const interpolate = expression[2] as unknown[];
    const flat = interpolate.slice(3);
    return Array.from({ length: flat.length / 2 }, (_, index) => [flat[index * 2] as number, flat[index * 2 + 1] as string] as const);
  };

  it("falls back to the no-index colour for anything but a number", () => {
    const expression = fillColorExpression([0, 10]) as unknown[];
    expect(expression[0]).toBe("case");
    expect(expression[1]).toEqual(["==", ["typeof", ["get", "value"]], "number"]);
    expect(expression[3]).toBe(noIndexColor);
  });

  it("gives interpolate strictly increasing inputs that match the colour of each value", () => {
    for (const stops of [[0, 10], [-3, 0, 2.5, 1000], [100, 50, 0], [1, 2, 3, 4, 5, 6, 7]]) {
      const pairs = pairsOf(stops);
      for (let index = 1; index < pairs.length; index += 1) {
        expect(pairs[index]![0]).toBeGreaterThan(pairs[index - 1]![0]);
      }
      for (const [value, color] of pairs) {
        expect(color).toBe(indexColor(stops, value));
      }
    }
  });

  it("starts and ends on the stops, the first one green", () => {
    expect(pairsOf([0, 10]).at(0)).toEqual([0, green]);
    expect(pairsOf([0, 10]).at(-1)).toEqual([10, red]);
    expect(pairsOf([100, 50, 0]).at(0)).toEqual([0, red]);
    expect(pairsOf([100, 50, 0]).at(-1)).toEqual([100, green]);
  });
});

describe("stop issues", () => {
  it("accepts 2 to 7 strictly increasing or decreasing numbers", () => {
    expect(colorStopsIssue([0, 1], t)).toBeUndefined();
    expect(colorStopsIssue([5, 0, -5], t)).toBeUndefined();
    expect(colorStopsIssue([1, 2, 3, 4, 5, 6, 7], t)).toBeUndefined();
  });

  it("refuses too few or too many, an empty stop, a repeated value or a change of direction", () => {
    expect(colorStopsIssue([1], t)).toMatch(/2 to 7/);
    expect(colorStopsIssue([1, 2, 3, 4, 5, 6, 7, 8], t)).toMatch(/2 to 7/);
    expect(colorStopsIssue([1, undefined], t)).toMatch(/number/);
    expect(colorStopsIssue([1, Number.NaN], t)).toMatch(/number/);
    expect(colorStopsIssue([1, 1], t)).toMatch(/greater/);
    expect(colorStopsIssue([0, 10, 5], t)).toMatch(/greater/);
  });
});

describe("index values to read", () => {
  it("keeps three significant digits, groups thousands and compacts millions", () => {
    expect(formatIndex(0)).toBe("0");
    expect(formatIndex(0.021345)).toBe("0.0213");
    expect(formatIndex(-4.5)).toBe("-4.5");
    expect(formatIndex(12.345)).toBe("12.3");
    expect(formatIndex(1250.4)).toBe("1,250");
    expect(formatIndex(3_400_000)).toBe("3.4M");
  });
});
