import type { ExpressionSpecification } from "maplibre-gl";

// How a phenomenon's index becomes a colour on its map. The admin sets the stops; the colours
// come from one fixed ramp. See ADR 0022 in the system repository.

/**
 * The ramp, from the greenest to the reddest. Its OKLab lightness falls at every step (88, 82,
 * 74, 60, 44), so the order reads without hue, for colour-blind people and in grey.
 */
export const rampAnchors = ["#b6ec8a", "#e3c24a", "#ec953e", "#d24f2b", "#961822"] as const;

/** A region with no index. Grey, and hatched on the map, so it never reads as a low value. */
export const noIndexColor = "#c9cdd3";
export const noIndexHatchColor = "#8b929c";

/** The fewest and most stops. From `IndexColorStops` in the contract. */
export const minColorStops = 2;
export const maxColorStops = 7;

/** Ramp colours sampled between two neighbouring stops, so the map follows the ramp, not a straight line through RGB. */
const samplesPerSegment = 8;

type Lab = [number, number, number];

const toLinear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c: number) => {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
};

function toOklab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((start) => toLinear(parseInt(hex.slice(start, start + 2), 16))) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function toHex([lightness, a, b]: Lab): string {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb.map((c) => fromLinear(c).toString(16).padStart(2, "0")).join("")}`;
}

const anchorsLab = rampAnchors.map(toOklab);

/** The ramp's colour at `position`, from 0 (the greenest) to 1 (the reddest), interpolated in OKLab. */
export function rampColor(position: number): string {
  const clamped = Math.min(1, Math.max(0, position));
  const scaled = clamped * (anchorsLab.length - 1);
  const index = Math.min(Math.floor(scaled), anchorsLab.length - 2);
  const t = scaled - index;
  const from = anchorsLab[index] as Lab;
  const to = anchorsLab[index + 1] as Lab;
  return toHex([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]);
}

/** Where stop `index` of `count` sits on the ramp: evenly spaced, the first at 0 and the last at 1. */
export const stopPosition = (index: number, count: number) => index / (count - 1);

/** The colour of each stop, in the order the admin gave them. */
export function stopColors(stops: readonly number[]): string[] {
  return stops.map((_, index) => rampColor(stopPosition(index, stops.length)));
}

/** Where a value falls on the ramp, from 0 to 1. Beyond the first or last stop it takes that stop's end. */
export function rampPosition(stops: readonly number[], value: number): number {
  const last = stops.length - 1;
  const increasing = (stops[last] as number) > (stops[0] as number);
  // Walked from the green end, so the comparisons read the same both ways.
  const beyond = (a: number, b: number) => (increasing ? a >= b : a <= b);
  if (!beyond(value, stops[0] as number)) {
    return 0;
  }
  for (let index = 0; index < last; index += 1) {
    const from = stops[index] as number;
    const to = stops[index + 1] as number;
    if (!beyond(value, to)) {
      return stopPosition(index, stops.length) + ((value - from) / (to - from)) * (1 / last);
    }
  }
  return 1;
}

/** The colour of an index, or the no-index colour when there is none. */
export function indexColor(stops: readonly number[], value: number | null): string {
  return value === null ? noIndexColor : rampColor(rampPosition(stops, value));
}

/**
 * The MapLibre expression that colours a feature by its `value` property. A feature whose
 * value is null or missing takes the no-index colour. Interpolate needs increasing inputs, so
 * decreasing stops are walked from the red end.
 */
export function fillColorExpression(stops: readonly number[]): ExpressionSpecification {
  const pairs: [number, string][] = [];
  const last = stops.length - 1;
  for (let index = 0; index < last; index += 1) {
    const from = stops[index] as number;
    const to = stops[index + 1] as number;
    for (let sample = index === 0 ? 0 : 1; sample <= samplesPerSegment; sample += 1) {
      const t = sample / samplesPerSegment;
      pairs.push([from + (to - from) * t, rampColor(stopPosition(index, stops.length) + t / last)]);
    }
  }
  if ((stops[last] as number) < (stops[0] as number)) {
    pairs.reverse();
  }
  return [
    "case",
    ["==", ["typeof", ["get", "value"]], "number"],
    ["interpolate", ["linear"], ["get", "value"], ...pairs.flat()],
    noIndexColor,
  ] as ExpressionSpecification;
}

/** A CSS gradient of the whole ramp, left to right from the greenest, for the legend. */
export function rampGradient(direction = "to right"): string {
  const steps = 16;
  const colors = Array.from({ length: steps + 1 }, (_, index) => `${rampColor(index / steps)} ${((index / steps) * 100).toFixed(2)}%`);
  return `linear-gradient(${direction}, ${colors.join(", ")})`;
}

/** What is wrong with a list of stops, or undefined when the API would accept it. */
export function colorStopsIssue(stops: readonly (number | undefined)[]): string | undefined {
  if (stops.length < minColorStops || stops.length > maxColorStops) {
    return `Use from ${minColorStops} to ${maxColorStops} stops.`;
  }
  if (stops.some((stop) => stop === undefined || !Number.isFinite(stop))) {
    return "Enter a number in every stop.";
  }
  const steps = (stops as number[]).slice(1).map((stop, index) => stop - (stops[index] as number));
  if (!steps.every((step) => step > 0) && !steps.every((step) => step < 0)) {
    return "Each stop must be greater than the one before, or each smaller.";
  }
  return undefined;
}

/** An index value to read: up to three significant digits, grouped, such as "1,250", "0.0213" or "-4.5". */
export function formatIndex(value: number): string {
  if (value === 0) {
    return "0";
  }
  const magnitude = Math.abs(value);
  if (magnitude >= 1e6) {
    return new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 3 }).format(value);
  }
  return new Intl.NumberFormat("en", magnitude >= 1000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 3 }).format(value);
}

/**
 * Which level a value is at: the last stop it reached in the direction the stops run, and the
 * first level before the second stop. See ADR 0026 in the system repository.
 */
export function levelIndex(stops: readonly number[], value: number): number {
  const increasing = (stops[stops.length - 1] as number) > (stops[0] as number);
  let reached = 0;
  for (let index = 1; index < stops.length; index += 1) {
    if (increasing ? value >= (stops[index] as number) : value <= (stops[index] as number)) {
      reached = index;
    }
  }
  return reached;
}

export type Trend = "up" | "down" | "same";

/** Whether the risk went up or down from `previous` to `value`: towards the red end of the stops is up. */
export function riskTrend(stops: readonly number[], previous: number, value: number): Trend {
  const increasing = (stops[stops.length - 1] as number) > (stops[0] as number);
  const change = increasing ? value - previous : previous - value;
  return change > 0 ? "up" : change < 0 ? "down" : "same";
}
