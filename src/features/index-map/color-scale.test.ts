import { describe, expect, it } from "vitest";
import {
  colorStopsIssue,
  fillColorExpression,
  formatIndex,
  indexColor,
  levelIndex,
  noIndexColor,
  rampAnchors,
  rampColor,
  rampPosition,
  riskTrend,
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
    expect(colorStopsIssue([0, 1])).toBeUndefined();
    expect(colorStopsIssue([5, 0, -5])).toBeUndefined();
    expect(colorStopsIssue([1, 2, 3, 4, 5, 6, 7])).toBeUndefined();
  });

  it("refuses too few or too many, an empty stop, a repeated value or a change of direction", () => {
    expect(colorStopsIssue([1])).toMatch(/2 to 7/);
    expect(colorStopsIssue([1, 2, 3, 4, 5, 6, 7, 8])).toMatch(/2 to 7/);
    expect(colorStopsIssue([1, undefined])).toMatch(/number/);
    expect(colorStopsIssue([1, Number.NaN])).toMatch(/number/);
    expect(colorStopsIssue([1, 1])).toMatch(/greater/);
    expect(colorStopsIssue([0, 10, 5])).toMatch(/greater/);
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

describe("levelIndex", () => {
  it("is the last stop reached, and the first level before the second stop", () => {
    const stops = [0, 10, 20];
    expect(levelIndex(stops, -5)).toBe(0);
    expect(levelIndex(stops, 9.9)).toBe(0);
    expect(levelIndex(stops, 10)).toBe(1);
    expect(levelIndex(stops, 19)).toBe(1);
    expect(levelIndex(stops, 20)).toBe(2);
    expect(levelIndex(stops, 500)).toBe(2);
  });

  it("reads decreasing stops from the green end", () => {
    const stops = [1, 0.5, 0.1];
    expect(levelIndex(stops, 0.9)).toBe(0);
    expect(levelIndex(stops, 0.5)).toBe(1);
    expect(levelIndex(stops, 0.05)).toBe(2);
  });
});

describe("riskTrend", () => {
  it("calls a move towards the red end a rise", () => {
    expect(riskTrend([0, 10], 3, 5)).toBe("up");
    expect(riskTrend([0, 10], 5, 3)).toBe("down");
    expect(riskTrend([0, 10], 4, 4)).toBe("same");
  });

  it("turns around with decreasing stops", () => {
    expect(riskTrend([10, 0], 3, 5)).toBe("down");
    expect(riskTrend([10, 0], 5, 3)).toBe("up");
  });
});
