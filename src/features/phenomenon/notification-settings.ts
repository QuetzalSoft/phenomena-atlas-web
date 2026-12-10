// When the subscribers of a phenomenon are told by mail that a region got worse. See ADR 0029 in
// the system repository. The editor lets an admin set a threshold, a window and an optional floor.

import type { DefinitionT } from "@/i18n/definition-translator";
import { minColorStops } from "@/features/index-map/color-scale";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import type { Issue } from "./definition-issues";
import { amountOf, durationText, type IntervalAmount, minutesOf } from "./refresh-interval";

type NotificationSettings = components["schemas"]["NotificationSettings"];

/** The shortest window, in minutes. From `NotificationWindowMinutes` in the contract. */
export const minNotificationWindowMinutes = 5;
/** The longest window, in minutes: 7 days, what the index history keeps whole. From `NotificationWindowMinutes`. */
export const maxNotificationWindowMinutes = 10_080;
/** The shortest window notifications are first turned on with: 1 day. */
export const defaultNotificationWindowMinutes = 1440;

/** The window notifications are first turned on with: the greater of 1 day and the refresh interval. */
export function defaultWindowMinutes(refreshIntervalMinutes: number): number {
  return Number.isInteger(refreshIntervalMinutes) ? Math.max(defaultNotificationWindowMinutes, refreshIntervalMinutes) : defaultNotificationWindowMinutes;
}

/**
 * Whether notifications can be valid with this refresh interval: the window must be at least
 * the interval, and is at most 7 days. An interval that is not a whole number yet is not held
 * against them.
 */
export function notificationsAllowed(refreshIntervalMinutes: number): boolean {
  return !(Number.isInteger(refreshIntervalMinutes) && refreshIntervalMinutes > maxNotificationWindowMinutes);
}

/** Notification settings as an admin edits them. The values are kept while off, so turning them back on restores them. */
export interface NotificationsDraft {
  enabled: boolean;
  /** Undefined while empty, NaN while not a number. */
  threshold: number | undefined;
  window: IntervalAmount;
  /** Whether the window was saved or typed; while not, turning notifications on sets it from the refresh interval. */
  windowSet: boolean;
  /** The position of a color stop, counted from 0, or undefined for no floor. */
  floor: number | undefined;
}

export function notificationsDraftOf(settings: NotificationSettings | null): NotificationsDraft {
  return settings === null
    ? { enabled: false, threshold: undefined, window: amountOf(defaultNotificationWindowMinutes), windowSet: false, floor: undefined }
    : { enabled: true, threshold: settings.threshold, window: amountOf(settings.windowMinutes), windowSet: true, floor: settings.floorStop };
}

/** The draft with notifications on. A window nobody set yet becomes the default for the current refresh interval. */
export function turnedOn(draft: NotificationsDraft, refreshIntervalMinutes: number): NotificationsDraft {
  return { ...draft, enabled: true, ...(!draft.windowSet && { window: amountOf(defaultWindowMinutes(refreshIntervalMinutes)) }) };
}

/** What a change sends: null when off, NaN in a field while it is empty or not a number, and no floorStop for no floor. */
export function notificationSettingsOf({ enabled, threshold, window, floor }: NotificationsDraft): NotificationSettings | null {
  if (!enabled) {
    return null;
  }
  return { threshold: threshold ?? Number.NaN, windowMinutes: minutesOf(window), ...(floor !== undefined && { floorStop: floor }) };
}

/** What is wrong with a threshold, or undefined when the API would accept it. */
export function thresholdIssue(threshold: number, t: DefinitionT): string | undefined {
  if (Number.isNaN(threshold)) {
    return t("enterThreshold");
  }
  return Number.isFinite(threshold) && threshold > 0 ? undefined : t("thresholdPositive");
}

/** What is wrong with a window in minutes on its own, or undefined when the API would accept it. */
export function windowIssue(minutes: number, t: DefinitionT): string | undefined {
  if (Number.isNaN(minutes)) {
    return t("enterWindow");
  }
  if (!Number.isInteger(minutes)) {
    return t("wholeMinutes");
  }
  if (minutes < minNotificationWindowMinutes || minutes > maxNotificationWindowMinutes) {
    return t("windowRange");
  }
  return undefined;
}

/**
 * Which way is worse: towards the last color stop, so "higher" when the stops increase and
 * "lower" when they decrease. Undefined while there are no stops, or they are not valid yet.
 */
export function worseDirection(stops: readonly number[] | null): "higher" | "lower" | undefined {
  if (stops === null || stops.length < minColorStops || stops.some((stop) => !Number.isFinite(stop))) {
    return undefined;
  }
  const steps = stops.slice(1).map((stop, index) => stop - (stops[index] as number));
  if (steps.every((step) => step > 0)) {
    return "higher";
  }
  return steps.every((step) => step < 0) ? "lower" : undefined;
}

/** What "worse" means for these stops, to read. */
export function worseText(stops: readonly number[] | null, t: DefinitionT): string {
  return t("worseMeans", { direction: worseDirection(stops) ?? "unknown" });
}

/**
 * The problems with notification settings the API would refuse. An undefined interval or stops
 * are kept as they are, so they are not checked against. Those that come from the
 * refresh interval or the color stops are marked `follows`: they appear from an edit elsewhere,
 * so the editor shows them straight away.
 */
export function notificationIssues(
  settings: NotificationSettings,
  refreshIntervalMinutes: number | undefined,
  stops: readonly number[] | null | undefined,
  t: DefinitionT,
): Issue[] {
  const issues: Issue[] = [];
  const threshold = thresholdIssue(settings.threshold, t);
  if (threshold) {
    issues.push({ path: "/notifications/threshold", message: threshold });
  }
  const window = windowIssue(settings.windowMinutes, t);
  if (window) {
    issues.push({ path: "/notifications/windowMinutes", message: window });
  } else if (refreshIntervalMinutes !== undefined && Number.isInteger(refreshIntervalMinutes) && settings.windowMinutes < refreshIntervalMinutes) {
    issues.push({ path: "/notifications/windowMinutes", message: t("windowShorterThanRefresh", { refresh: durationText(refreshIntervalMinutes, t) }), follows: true });
  }
  if (settings.floorStop !== undefined && stops !== undefined) {
    if (stops === null) {
      issues.push({ path: "/notifications/floorStop", message: t("floorNeedsStops"), follows: true });
    } else if (settings.floorStop >= stops.length) {
      issues.push({ path: "/notifications/floorStop", message: t("floorBeyondStops"), follows: true });
    }
  }
  return issues;
}
