// Smoothing a phenomenon's index: how fast it forgets old reports, and the value a region
// drifts towards while nothing is reported. See ADR 0021 and ADR 0024 in the system repository.

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { amountOf, durationText, type IntervalAmount, intervalText, minutesOf } from "./refresh-interval";

type IndexSmoothing = components["schemas"]["IndexSmoothing"];

/** The shortest half-life, in minutes. From `IndexHalfLifeMinutes` in the contract. */
export const minHalfLifeMinutes = 1;
/** The longest half-life, in minutes: 365 days. From `IndexHalfLifeMinutes` in the contract. */
export const maxHalfLifeMinutes = 525_600;
/** What the fields show when smoothing is first turned on. */
export const defaultHalfLifeMinutes = 1440;
export const defaultRestValue = 0;

/** Smoothing as an admin edits it. The values are kept while it is off, so turning it back on restores them. */
export interface SmoothingDraft {
  enabled: boolean;
  halfLife: IntervalAmount;
  /** Undefined while empty, NaN while not a number. */
  rest: number | undefined;
}

export function smoothingOf(smoothing: IndexSmoothing | null): SmoothingDraft {
  return smoothing === null
    ? { enabled: false, halfLife: amountOf(defaultHalfLifeMinutes), rest: defaultRestValue }
    : { enabled: true, halfLife: amountOf(smoothing.halfLifeMinutes), rest: smoothing.restValue };
}

/** What a change sends: null when off, and NaN in a field while it is empty or not a number. */
export function indexSmoothingOf({ enabled, halfLife, rest }: SmoothingDraft): IndexSmoothing | null {
  if (!enabled) {
    return null;
  }
  return { halfLifeMinutes: minutesOf(halfLife), restValue: rest === undefined ? Number.NaN : rest };
}

/** What is wrong with a half-life in minutes, or undefined when the API would accept it. */
export function halfLifeIssue(minutes: number): string | undefined {
  if (Number.isNaN(minutes)) {
    return "Enter how long an old value takes to lose half its weight.";
  }
  if (!Number.isInteger(minutes)) {
    return "Use a whole number of minutes.";
  }
  if (minutes < minHalfLifeMinutes || minutes > maxHalfLifeMinutes) {
    return "Use a half-life from 1 minute to 365 days.";
  }
  return undefined;
}

/** What is wrong with a rest value, or undefined when the API would accept it. */
export function restValueIssue(rest: number): string | undefined {
  return Number.isFinite(rest) ? undefined : "Enter the value a region drifts to while nothing is reported.";
}

const restFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 6 });

/**
 * How smoothing behaves, to read: "With no new reports, a region's index moves halfway to 0
 * every hour. A report filed 1 hour ago weighs half as much as one filed now."
 */
export function smoothingText({ halfLifeMinutes, restValue }: IndexSmoothing): string {
  const every = intervalText(halfLifeMinutes).toLowerCase();
  return (
    `With no new reports, a region's index moves halfway to ${restFormat.format(restValue)} ${every}. ` +
    `A report filed ${durationText(halfLifeMinutes)} ago weighs half as much as one filed now.`
  );
}
