"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useRegions } from "@/features/region/region-picker";
import { regionNames } from "./subscription-regions";

type SubscriptionRegions = components["schemas"]["SubscriptionRegions"];

/** What a subscription follows, to read: "All regions", or the names of its regions. */
export function useFollowedRegionsText(regions: SubscriptionRegions): string {
  const t = useTranslations("Subscriptions");
  const { partition } = useRegions();
  const names = useMemo(() => new Map(partition.data?.features.map((region) => [region.id, region.properties.name])), [partition.data]);
  if (regions === "all") {
    return t("allRegions");
  }
  const followed = regionNames(regions, names);
  const listed = followed.names.join(", ");
  if (followed.retired === 0) {
    return listed;
  }
  const retired = t("retiredCount", { count: followed.retired });
  return listed === "" ? retired : `${listed}, ${retired}`;
}

/** What the map says under its button while the account follows the phenomenon. */
export function FollowingNote({ regions }: { regions: SubscriptionRegions }) {
  const t = useTranslations("Subscriptions");
  const text = useFollowedRegionsText(regions);
  return <>{regions === "all" ? t("followingAll") : t("followingSome", { regions: text })}</>;
}
