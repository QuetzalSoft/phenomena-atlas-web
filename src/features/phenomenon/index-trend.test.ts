import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { describe, expect, it } from "vitest";
import { onlyWorsens, trendOf } from "./index-trend";
import type { WeightingExpression } from "./weighting-tree";

type Characteristic = components["schemas"]["Characteristic"];

const base = { label: "x", required: false, retired: false };
const characteristics: Characteristic[] = [
  { type: "number", key: "victims", ...base, integer: true, minimum: 0 },
  { type: "number", key: "loss", ...base, integer: false, maximum: 0 },
  { type: "number", key: "temperature", ...base, integer: false },
  { type: "boolean", key: "armed", ...base },
  {
    type: "choice",
    key: "severity",
    ...base,
    options: [
      { key: "low", label: "Low", weight: 1, retired: false },
      { key: "high", label: "High", weight: 3, retired: true },
    ],
  },
  {
    type: "choice",
    key: "change",
    ...base,
    options: [
      { key: "better", label: "Better", weight: -1, retired: false },
      { key: "worse", label: "Worse", weight: 1, retired: false },
    ],
  },
];

const count: WeightingExpression = { kind: "aggregate", function: "count" };
const of = (fn: "sum" | "mean" | "min" | "max", key: string): WeightingExpression => ({ kind: "aggregate", function: fn, characteristicKey: key });
const n = (value: number): WeightingExpression => ({ kind: "number", value });
const population: WeightingExpression = { kind: "population" };
const op = (operator: "add" | "subtract" | "multiply" | "divide", left: WeightingExpression, right: WeightingExpression): WeightingExpression => ({ kind: "operation", operator, left, right });

const grows = (node: WeightingExpression) => onlyWorsens(node, characteristics, "higher");
const falls = (node: WeightingExpression) => onlyWorsens(node, characteristics, "lower");

describe("an index that can only grow, as reports accumulate", () => {
  it("is a count, or a count per inhabitant", () => {
    expect(grows(count)).toBe(true);
    expect(grows(op("divide", op("multiply", count, n(1000)), population))).toBe(true);
    expect(grows(op("add", count, n(5)))).toBe(true);
  });

  it("is a sum of values that are never negative: a number with a minimum of 0, a yes/no, a choice of positive weights", () => {
    expect(grows(of("sum", "victims"))).toBe(true);
    expect(grows(of("sum", "armed"))).toBe(true);
    // A retired option still counts, so its weight is read too.
    expect(grows(of("sum", "severity"))).toBe(true);
  });

  it("is a maximum, whatever its values", () => {
    expect(grows(of("max", "temperature"))).toBe(true);
  });

  it("is a sum of two growing terms, or a growing term minus a falling one", () => {
    expect(grows(op("add", count, of("sum", "victims")))).toBe(true);
    expect(grows(op("subtract", count, of("min", "temperature")))).toBe(true);
    expect(grows(op("subtract", n(0), of("sum", "loss")))).toBe(true);
  });

  it("is a product of growing terms that are never negative", () => {
    expect(grows(op("multiply", count, of("sum", "victims")))).toBe(true);
  });
});

describe("an index that is not known to only grow", () => {
  it("is a mean, or a sum of values of either sign", () => {
    expect(grows(of("mean", "victims"))).toBe(false);
    expect(grows(of("sum", "temperature"))).toBe(false);
    expect(grows(of("sum", "change"))).toBe(false);
  });

  it("is a ratio of two counts, or a count divided by something that changes", () => {
    expect(grows(op("divide", of("sum", "armed"), count))).toBe(false);
    expect(grows(op("divide", n(1), count))).toBe(false);
  });

  it("is a difference of two growing terms", () => {
    expect(grows(op("subtract", count, of("sum", "victims")))).toBe(false);
  });

  it("is a growing term scaled by a negative number, or divided by 0", () => {
    expect(grows(op("multiply", n(-1), count))).toBe(false);
    expect(grows(op("divide", count, n(0)))).toBe(false);
  });

  it("is a constant, or a function with blanks", () => {
    expect(grows(n(3))).toBe(false);
    expect(grows(population)).toBe(false);
    expect(grows(op("add", count, { kind: "blank" }))).toBe(false);
  });

  it("is an aggregate of a characteristic that does not exist", () => {
    expect(grows(of("sum", "gone"))).toBe(false);
  });
});

describe("an index that can only fall", () => {
  it("worsens only when worse means lower", () => {
    expect(falls(of("min", "temperature"))).toBe(true);
    expect(falls(op("multiply", n(-1), count))).toBe(true);
    expect(falls(op("divide", count, n(-2)))).toBe(true);
    expect(falls(of("sum", "loss"))).toBe(true);
    expect(grows(of("min", "temperature"))).toBe(false);
  });

  it("is not a growing one, which only gets better when worse means lower", () => {
    expect(falls(count)).toBe(false);
  });
});

describe("the sign of an expression", () => {
  it("follows from its terms", () => {
    expect(trendOf(op("multiply", of("sum", "loss"), of("sum", "loss")), characteristics)).toMatchObject({ nonNegative: true, nonPositive: false });
    expect(trendOf(op("multiply", count, of("sum", "loss")), characteristics)).toMatchObject({ nonNegative: false, nonPositive: true, neverRises: true });
    expect(trendOf(n(0), characteristics)).toMatchObject({ nonNegative: true, nonPositive: true });
  });
});
