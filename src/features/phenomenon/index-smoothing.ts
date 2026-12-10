// Smoothing a phenomenon's index: how fast it forgets old reports, and the value a region
// drifts towards while nothing is reported. See ADR 0021 and ADR 0024 in the system repository.

import type { DefinitionT } from "@/i18n/definition-translator";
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
export function halfLifeIssue(minutes: number, t: DefinitionT): string | undefined {
  if (Number.isNaN(minutes)) {
    return t("enterHalfLife");
  }
  if (!Number.isInteger(minutes)) {
    return t("wholeMinutes");
  }
  if (minutes < minHalfLifeMinutes || minutes > maxHalfLifeMinutes) {
    return t("halfLifeRange");
  }
  return undefined;
}

/** What is wrong with a rest value, or undefined when the API would accept it. */
export function restValueIssue(rest: number, t: DefinitionT): string | undefined {
  return Number.isFinite(rest) ? undefined : t("enterRest");
}

/**
 * How smoothing behaves, to read: "With no new reports, a region's index moves halfway to 0
 * every hour. A report filed 1 hour ago weighs half as much as one filed now."
 */
export function smoothingText({ halfLifeMinutes, restValue }: IndexSmoothing, t: DefinitionT, formatRest: (value: number) => string): string {
  return t("smoothing", {
    rest: formatRest(restValue),
    every: intervalText(halfLifeMinutes, t).toLowerCase(),
    duration: durationText(halfLifeMinutes, t),
  });
}
