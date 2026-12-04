import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { failureKey } from "./subscription-copy";
import { regionNames, regionsDraftOf, regionsOf, withoutRegion, withRegion } from "./subscription-regions";

describe("the regions a subscription follows, as the dialog edits them", () => {
  it("start with every region for a new subscription, or with what an existing one follows", () => {
    expect(regionsDraftOf(undefined)).toEqual({ all: true, regionIds: [] });
    expect(regionsDraftOf("all")).toEqual({ all: true, regionIds: [] });
    expect(regionsDraftOf([3, 1, 3])).toEqual({ all: false, regionIds: [3, 1] });
  });

  it("send \"all\", or the chosen regions once each", () => {
    expect(regionsOf({ all: true, regionIds: [1, 2] })).toBe("all");
    expect(regionsOf({ all: false, regionIds: [2, 1, 2] })).toEqual([2, 1]);
  });

  it("send nothing while no region is chosen, which the API refuses", () => {
    expect(regionsOf({ all: false, regionIds: [] })).toBeUndefined();
  });

  it("add a region once, and remove it", () => {
    const draft = withRegion(withRegion({ all: false, regionIds: [] }, 2), 2);
    expect(draft.regionIds).toEqual([2]);
    expect(withoutRegion(withRegion(draft, 5), 2).regionIds).toEqual([5]);
  });
});

describe("the names of followed regions", () => {
  const names = new Map([
    [1, "Oblatos"],
    [2, "Centro"],
  ]);

  it("are sorted, and a region no longer in the partition is counted apart", () => {
    expect(regionNames([1, 2, 9], names)).toEqual({ names: ["Centro", "Oblatos"], retired: 1 });
    expect(regionNames([], names)).toEqual({ names: [], retired: 0 });
  });
});

describe("the API's refusals", () => {
  it("have their own messages", () => {
    expect(failureKey(new RequestFailed(403, "email_not_verified"), "saveFailed")).toBe("emailNotVerified");
    expect(failureKey(new RequestFailed(409, "phenomenon_not_accepting_subscriptions"), "saveFailed")).toBe("notAccepting");
    expect(failureKey(new RequestFailed(400, "region_not_found", { path: "/regions/0" }), "saveFailed")).toBe("regionGone");
    expect(failureKey(new RequestFailed(404, "subscription_not_found"), "stopFailed")).toBe("subscriptionGone");
  });

  it("fall back to the action's message, and say when the API did not answer", () => {
    expect(failureKey(new RequestFailed(500, "internal"), "saveFailed")).toBe("saveFailed");
    expect(failureKey(new RequestFailed(undefined, undefined), "saveFailed")).toBe("unreachable");
    expect(failureKey(new Error("other"), "listFailed")).toBe("listFailed");
  });
});
