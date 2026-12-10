// A phenomenon's index color stops as an admin edits them. See ADR 0022 in the system
// repository; how they become colours is in features/index-map/color-scale.ts.

import type { DefinitionT } from "@/i18n/definition-translator";
import { colorStopsIssue, maxColorStops } from "@/features/index-map/color-scale";

/** One stop being edited. `value` is undefined while empty, NaN while not a number. */
export interface StopItem {
  uid: string;
  value: number | undefined;
}

let uidCounter = 0;
const nextUid = () => `s${(uidCounter += 1)}`;

/** The stops of a saved phenomenon as rows to edit; none when it has no colour scale. */
export function stopItemsOf(stops: readonly number[] | null): StopItem[] {
  return (stops ?? []).map((value) => ({ uid: nextUid(), value }));
}

/** What a change sends: null for no colour scale, NaN where a stop holds no number. */
export function stopsOf(items: readonly StopItem[]): number[] | null {
  return items.length === 0 ? null : items.map((item) => item.value ?? Number.NaN);
}

/** A first colour scale: two empty stops to fill in. */
export function newScale(): StopItem[] {
  return [
    { uid: nextUid(), value: undefined },
    { uid: nextUid(), value: undefined },
  ];
}

/**
 * The stops with one more at the red end, continuing the step between the last two, or empty
 * when that step is not known yet. Unchanged at the most stops allowed.
 */
export function withStopAdded(items: readonly StopItem[]): StopItem[] {
  if (items.length >= maxColorStops) {
    return [...items];
  }
  const last = items.at(-1)?.value;
  const before = items.at(-2)?.value;
  const known = last !== undefined && before !== undefined && Number.isFinite(last) && Number.isFinite(before) && last !== before;
  return [...items, { uid: nextUid(), value: known ? last + (last - before) : undefined }];
}

/** The stops in the other order, so that the other end is green. */
export function reversed(items: readonly StopItem[]): StopItem[] {
  return [...items].reverse();
}

/** What is wrong with the stops a change sends, or undefined. None at all is a problem only once published. */
export function indexColorStopsIssue(stops: number[] | null, status: "draft" | "published" | "archived", t: DefinitionT): string | undefined {
  if (stops === null) {
    return status === "draft" ? undefined : t("scaleNeeded");
  }
  return colorStopsIssue(stops.map((stop) => (Number.isNaN(stop) ? undefined : stop)), t);
}
