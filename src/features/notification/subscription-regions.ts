// Which regions of a phenomenon an account follows (ADR 0029 in the system repository): every
// region, including those a later partition adds, or a list of regions of the current partition.

import type { components } from "@quetzalsoft/phenomena-atlas-contract";

type SubscriptionRegions = components["schemas"]["SubscriptionRegions"];

/** The choice as the dialog edits it. The chosen regions are kept while "all" is picked, so switching back restores them. */
export interface RegionsDraft {
  all: boolean;
  regionIds: number[];
}

/** A new subscription follows every region; an existing one starts from what it follows. */
export function regionsDraftOf(regions: SubscriptionRegions | undefined): RegionsDraft {
  if (regions === undefined || regions === "all") {
    return { all: true, regionIds: [] };
  }
  return { all: false, regionIds: [...new Set(regions)] };
}

/** What a save sends, or undefined while "Choose regions" has none chosen, which the API refuses. */
export function regionsOf({ all, regionIds }: RegionsDraft): SubscriptionRegions | undefined {
  if (all) {
    return "all";
  }
  return regionIds.length === 0 ? undefined : [...new Set(regionIds)];
}

/** The draft with one more region, kept once. */
export function withRegion(draft: RegionsDraft, regionId: number): RegionsDraft {
  return draft.regionIds.includes(regionId) ? draft : { ...draft, regionIds: [...draft.regionIds, regionId] };
}

/** The draft without a region. */
export function withoutRegion(draft: RegionsDraft, regionId: number): RegionsDraft {
  return { ...draft, regionIds: draft.regionIds.filter((id) => id !== regionId) };
}

/**
 * The names of followed regions, by name, for reading. A region a later partition retired is
 * still followed and produces nothing; it is counted apart, since it has no name any more.
 */
export function regionNames(regionIds: readonly number[], names: ReadonlyMap<number, string>): { names: string[]; retired: number } {
  const known = regionIds.filter((id) => names.has(id)).map((id) => names.get(id)!);
  return { names: known.sort((a, b) => a.localeCompare(b, "es")), retired: regionIds.length - known.length };
}
