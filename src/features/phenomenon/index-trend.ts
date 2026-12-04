// Which way an index that is not smoothed can move as reports are filed. Without smoothing every
// computation reads all of a region's reports, and reports only accumulate, so a `count` can only
// grow. Notifications on such an index fire whenever it rises by the threshold and never settle
// (ADR 0029, "Consequences"), which the editor warns about.
//
// The analysis is conservative: a flag is true only when the function proves it, so a function
// it cannot read, such as a `mean` or a product of terms of unknown sign, gets no warning.

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import type { WeightingExpression } from "./weighting-tree";

type Characteristic = components["schemas"]["Characteristic"];

/** What is known about an expression over a growing set of reports, in one region. */
export interface Trend {
  /** It never goes down as reports are added. */
  neverFalls: boolean;
  /** It never goes up as reports are added. */
  neverRises: boolean;
  /** It is never below 0. */
  nonNegative: boolean;
  /** It is never above 0. */
  nonPositive: boolean;
}

const unknown: Trend = { neverFalls: false, neverRises: false, nonNegative: false, nonPositive: false };

/** The sign of the values a characteristic gives an aggregate. */
function valueSign(characteristic: Characteristic | undefined): Pick<Trend, "nonNegative" | "nonPositive"> {
  switch (characteristic?.type) {
    case "boolean":
      return { nonNegative: true, nonPositive: false };
    case "number":
      return {
        nonNegative: characteristic.minimum !== undefined && characteristic.minimum >= 0,
        nonPositive: characteristic.maximum !== undefined && characteristic.maximum <= 0,
      };
    case "choice":
      // Retired options count too: reports filed before keep them.
      return {
        nonNegative: characteristic.options.every((option) => option.weight >= 0),
        nonPositive: characteristic.options.every((option) => option.weight <= 0),
      };
    default:
      return { nonNegative: false, nonPositive: false };
  }
}

/** Whether a value that does not change with reports is known to be above 0, or below it. */
const strictSign = (trend: Trend) => (trend.neverFalls && trend.neverRises && trend.nonNegative !== trend.nonPositive ? (trend.nonNegative ? 1 : -1) : 0);

/** The trend of `a * b`, or of `a / b` when b does not change with reports. */
function product(a: Trend, b: Trend): Pick<Trend, "neverFalls" | "neverRises"> {
  let neverFalls = false;
  let neverRises = false;
  // One side does not change: the other is scaled by it, and flipped when it is not positive.
  for (const [constant, other] of [
    [a, b],
    [b, a],
  ] as const) {
    if (constant.neverFalls && constant.neverRises) {
      neverFalls ||= (other.neverFalls && constant.nonNegative) || (other.neverRises && constant.nonPositive);
      neverRises ||= (other.neverRises && constant.nonNegative) || (other.neverFalls && constant.nonPositive);
    }
  }
  // Both change: a product of factors that keep their sign moves with them.
  if (a.nonNegative && b.nonNegative) {
    neverFalls ||= a.neverFalls && b.neverFalls;
    neverRises ||= a.neverRises && b.neverRises;
  }
  if (a.nonPositive && b.nonPositive) {
    neverFalls ||= a.neverRises && b.neverRises;
    neverRises ||= a.neverFalls && b.neverFalls;
  }
  if (a.nonNegative && b.nonPositive) {
    neverFalls ||= a.neverRises && b.neverFalls;
    neverRises ||= a.neverFalls && b.neverRises;
  }
  if (a.nonPositive && b.nonNegative) {
    neverFalls ||= a.neverFalls && b.neverRises;
    neverRises ||= a.neverRises && b.neverFalls;
  }
  return { neverFalls, neverRises };
}

/** How an expression can move as reports accumulate in a region. */
export function trendOf(node: WeightingExpression, characteristics: readonly Characteristic[]): Trend {
  switch (node.kind) {
    case "number":
      return { neverFalls: true, neverRises: true, nonNegative: node.value >= 0, nonPositive: node.value <= 0 };
    case "population":
      // Fixed for a partition version, and a new one starts the index again.
      return { neverFalls: true, neverRises: true, nonNegative: true, nonPositive: false };
    case "blank":
      return unknown;
    case "aggregate": {
      if (node.function === "count") {
        return { neverFalls: true, neverRises: false, nonNegative: true, nonPositive: false };
      }
      const sign = valueSign(characteristics.find((characteristic) => characteristic.key === node.characteristicKey));
      switch (node.function) {
        case "sum":
          return { neverFalls: sign.nonNegative, neverRises: sign.nonPositive, ...sign };
        case "max":
          return { neverFalls: true, neverRises: false, ...sign };
        case "min":
          return { neverFalls: false, neverRises: true, ...sign };
        default:
          return { neverFalls: false, neverRises: false, ...sign };
      }
    }
    case "operation": {
      const a = trendOf(node.left, characteristics);
      const b = trendOf(node.right, characteristics);
      switch (node.operator) {
        case "add":
          return {
            neverFalls: a.neverFalls && b.neverFalls,
            neverRises: a.neverRises && b.neverRises,
            nonNegative: a.nonNegative && b.nonNegative,
            nonPositive: a.nonPositive && b.nonPositive,
          };
        case "subtract":
          return {
            neverFalls: a.neverFalls && b.neverRises,
            neverRises: a.neverRises && b.neverFalls,
            nonNegative: a.nonNegative && b.nonPositive,
            nonPositive: a.nonPositive && b.nonNegative,
          };
        case "multiply":
        case "divide": {
          const sign = {
            nonNegative: (a.nonNegative && b.nonNegative) || (a.nonPositive && b.nonPositive),
            nonPositive: (a.nonNegative && b.nonPositive) || (a.nonPositive && b.nonNegative),
          };
          if (node.operator === "multiply") {
            return { ...product(a, b), ...sign };
          }
          // Dividing by something that does not change and is not 0 scales like multiplying.
          // Anything else, such as 1 / count, is left unknown.
          return strictSign(b) === 0 ? { neverFalls: false, neverRises: false, ...sign } : { ...product(a, b), ...sign };
        }
      }
    }
  }
}

/**
 * Whether an index can only move towards worse: only grow when worse means higher, only fall
 * when it means lower. An index that never changes is not one.
 */
export function onlyWorsens(weightingFunction: WeightingExpression, characteristics: readonly Characteristic[], worse: "higher" | "lower"): boolean {
  const trend = trendOf(weightingFunction, characteristics);
  return worse === "higher" ? trend.neverFalls && !trend.neverRises : trend.neverRises && !trend.neverFalls;
}
