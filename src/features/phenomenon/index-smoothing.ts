// Smoothing a phenomenon's index: how much of the previous index each recomputation keeps.
// See ADR 0021 in the system repository.

/** The smallest weight, in percent. From `PreviousIndexWeightPercent` in the contract. */
export const minPreviousIndexWeightPercent = 1;
/** The largest weight, in percent. From `PreviousIndexWeightPercent` in the contract. */
export const maxPreviousIndexWeightPercent = 99;
/** What the field shows when smoothing is first turned on. */
export const defaultPreviousIndexWeightPercent = 50;

/** Smoothing as an admin edits it. The weight is kept while it is off, so turning it back on restores it. */
export interface SmoothingDraft {
  enabled: boolean;
  /** Undefined while empty, NaN while not a number. */
  percent: number | undefined;
}

export function smoothingOf(previousIndexWeightPercent: number | null): SmoothingDraft {
  return previousIndexWeightPercent === null
    ? { enabled: false, percent: defaultPreviousIndexWeightPercent }
    : { enabled: true, percent: previousIndexWeightPercent };
}

/** What a change sends: null when off, NaN while the weight is empty or not a number. */
export function weightOf({ enabled, percent }: SmoothingDraft): number | null {
  if (!enabled) {
    return null;
  }
  return percent === undefined ? Number.NaN : percent;
}

/** What is wrong with a weight, or undefined when the API would accept it. Null is always fine. */
export function previousIndexWeightIssue(percent: number | null): string | undefined {
  if (percent === null) {
    return undefined;
  }
  if (Number.isNaN(percent)) {
    return "Enter how much of the previous index to keep.";
  }
  if (!Number.isInteger(percent) || percent < minPreviousIndexWeightPercent || percent > maxPreviousIndexWeightPercent) {
    return "Use a whole percentage from 1 to 99.";
  }
  return undefined;
}

/** How a weight blends, to read: "Each refresh keeps 70% of the previous index and adds 30% from the reports filed since." */
export function smoothingText(percent: number): string {
  return `Each refresh keeps ${percent}% of the previous index and adds ${100 - percent}% from the reports filed since.`;
}
