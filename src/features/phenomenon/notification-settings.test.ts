import { describe, expect, it } from "vitest";
import { t } from "@/i18n/test-translator";
import { RequestFailed } from "@/lib/api/request";
import { findIssues } from "./definition-issues";
import {
  defaultNotificationWindowMinutes,
  maxNotificationWindowMinutes,
  minNotificationWindowMinutes,
  notificationIssues,
  notificationSettingsOf,
  notificationsDraftOf,
  notificationsAllowed,
  defaultWindowMinutes,
  turnedOn,
  thresholdIssue,
  windowIssue,
  worseDirection,
  worseText,
} from "./notification-settings";
import { failureKey } from "./phenomenon-copy";

describe("the limits", () => {
  it("are the contract's: a window from 5 minutes to 7 days", () => {
    expect([minNotificationWindowMinutes, maxNotificationWindowMinutes]).toEqual([5, 7 * 24 * 60]);
    expect(defaultNotificationWindowMinutes).toBe(1440);
  });
});

describe("notification settings as a draft", () => {
  it("start off with a day ready and nothing else, or on with the saved values in the largest exact unit", () => {
    expect(notificationsDraftOf(null)).toEqual({ enabled: false, threshold: undefined, window: { amount: 1, unit: "days" }, windowSet: false, floor: undefined });
    expect(notificationsDraftOf({ threshold: 2.5, windowMinutes: 360, floorStop: 1 })).toEqual({
      enabled: true,
      threshold: 2.5,
      window: { amount: 6, unit: "hours" },
      windowSet: true,
      floor: 1,
    });
    expect(notificationsDraftOf({ threshold: 1, windowMinutes: 90 }).floor).toBeUndefined();
  });

  it("send null when off, whatever values are kept", () => {
    expect(notificationSettingsOf({ enabled: false, threshold: 3, window: { amount: 2, unit: "hours" }, windowSet: true, floor: 1 })).toBeNull();
  });

  it("send the window in minutes, and no floorStop for no floor", () => {
    expect(notificationSettingsOf({ enabled: true, threshold: 3, window: { amount: 2, unit: "hours" }, windowSet: true, floor: 1 })).toEqual({ threshold: 3, windowMinutes: 120, floorStop: 1 });
    expect(notificationSettingsOf({ enabled: true, threshold: 3, window: { amount: 2, unit: "hours" }, windowSet: true, floor: undefined })).not.toHaveProperty("floorStop");
  });

  it("send NaN while a field is empty", () => {
    const empty = notificationSettingsOf({ enabled: true, threshold: undefined, window: { amount: undefined, unit: "hours" }, windowSet: true, floor: undefined });
    expect(empty?.threshold).toBeNaN();
    expect(empty?.windowMinutes).toBeNaN();
  });

  it("go back to the same settings", () => {
    for (const settings of [null, { threshold: 0.5, windowMinutes: 90 }, { threshold: 10, windowMinutes: 10_080, floorStop: 0 }]) {
      expect(notificationSettingsOf(notificationsDraftOf(settings))).toEqual(settings);
    }
  });
});

describe("the window notifications are first turned on with", () => {
  it("is the greater of 1 day and the refresh interval", () => {
    expect(defaultWindowMinutes(60)).toBe(1440);
    expect(defaultWindowMinutes(1440)).toBe(1440);
    expect(defaultWindowMinutes(2880)).toBe(2880);
    expect(defaultWindowMinutes(Number.NaN)).toBe(1440);
  });

  it("follows the current refresh interval while nobody has set a window", () => {
    expect(turnedOn(notificationsDraftOf(null), 4320)).toMatchObject({ enabled: true, window: { amount: 3, unit: "days" } });
    expect(turnedOn(notificationsDraftOf(null), 60)).toMatchObject({ enabled: true, window: { amount: 1, unit: "days" } });
  });

  it("keeps a window that was saved or typed", () => {
    const off = { ...notificationsDraftOf({ threshold: 1, windowMinutes: 120 }), enabled: false };
    expect(turnedOn(off, 4320).window).toEqual({ amount: 2, unit: "hours" });
    const typed = { ...notificationsDraftOf(null), window: { amount: 6, unit: "hours" as const }, windowSet: true };
    expect(turnedOn(typed, 4320).window).toEqual({ amount: 6, unit: "hours" });
  });
});

describe("whether notifications can be valid with a refresh interval", () => {
  it("is so up to 7 days, the longest window", () => {
    expect(notificationsAllowed(60)).toBe(true);
    expect(notificationsAllowed(10_080)).toBe(true);
    expect(notificationsAllowed(10_081)).toBe(false);
    expect(notificationsAllowed(43_200)).toBe(false);
  });

  it("does not hold an interval that is not a number of minutes yet against them", () => {
    expect(notificationsAllowed(Number.NaN)).toBe(true);
  });
});

describe("checking a threshold as the API would", () => {
  it("accepts any finite number above 0", () => {
    for (const threshold of [0.001, 1, 2.5, 1e6]) {
      expect(thresholdIssue(threshold, t)).toBeUndefined();
    }
  });

  it("asks for one while empty, and refuses 0, negatives and infinity", () => {
    expect(thresholdIssue(Number.NaN, t)).toBe("Enter how much the index must worsen.");
    for (const threshold of [0, -1, Number.POSITIVE_INFINITY]) {
      expect(thresholdIssue(threshold, t)).toBe("Use a number greater than 0.");
    }
  });
});

describe("checking a window as the API would", () => {
  it("accepts a whole number of minutes from 5 to 10080", () => {
    for (const minutes of [5, 60, 10_080]) {
      expect(windowIssue(minutes, t)).toBeUndefined();
    }
  });

  it("asks for one while empty, and refuses parts of a minute and anything out of range", () => {
    expect(windowIssue(Number.NaN, t)).toBe("Enter how far back to compare.");
    expect(windowIssue(7.5, t)).toBe("Use a whole number of minutes.");
    for (const minutes of [0, 4, 10_081, 43_200]) {
      expect(windowIssue(minutes, t)).toBe("Use a window from 5 minutes to 7 days.");
    }
  });
});

describe("which way is worse", () => {
  it("is towards the last stop: higher when they increase, lower when they decrease", () => {
    expect(worseDirection([0, 5, 10])).toBe("higher");
    expect(worseDirection([100, 50])).toBe("lower");
  });

  it("is not known without valid stops", () => {
    expect(worseDirection(null)).toBeUndefined();
    expect(worseDirection([0, Number.NaN])).toBeUndefined();
    expect(worseDirection([0, 10, 5])).toBeUndefined();
    expect(worseDirection([3])).toBeUndefined();
  });

  it("reads as a sentence that flips with the stops", () => {
    expect(worseText([0, 10], t)).toBe("Worse means a higher index: towards the reddest colour stop.");
    expect(worseText([10, 0], t)).toBe("Worse means a lower index: towards the reddest colour stop, because the stops decrease.");
    expect(worseText(null, t)).toBe("Worse means towards the reddest colour stop. Set a colour scale below to give it a direction.");
  });
});

describe("the issues of notification settings", () => {
  const settings = { threshold: 1, windowMinutes: 1440 };

  it("are none for valid settings", () => {
    expect(notificationIssues(settings, 60, [0, 10], t)).toEqual([]);
    expect(notificationIssues({ ...settings, floorStop: 1 }, 1440, [0, 10], t)).toEqual([]);
  });

  it("point at the threshold and the window, on save", () => {
    expect(notificationIssues({ threshold: Number.NaN, windowMinutes: 2 }, 60, null, t)).toEqual([
      { path: "/notifications/threshold", message: "Enter how much the index must worsen." },
      { path: "/notifications/windowMinutes", message: "Use a window from 5 minutes to 7 days." },
    ]);
  });

  it("refuse a window shorter than the refresh interval, straight away", () => {
    expect(notificationIssues({ ...settings, windowMinutes: 60 }, 360, null, t)).toEqual([
      { path: "/notifications/windowMinutes", message: "Use a window of at least the refresh interval, 6 hours, or there is nothing to compare with.", follows: true },
    ]);
  });

  it("do not compare with an interval that is not a valid number of minutes, or that is kept", () => {
    expect(notificationIssues(settings, Number.NaN, null, t)).toEqual([]);
    expect(notificationIssues(settings, 1500.5, null, t)).toEqual([]);
    expect(notificationIssues(settings, undefined, null, t)).toEqual([]);
  });

  it("refuse a floor beyond the stops, or with no stops at all, straight away", () => {
    expect(notificationIssues({ ...settings, floorStop: 2 }, 60, [0, 10], t)).toEqual([
      { path: "/notifications/floorStop", message: "That colour stop is no longer in the scale. Choose another floor.", follows: true },
    ]);
    expect(notificationIssues({ ...settings, floorStop: 0 }, 60, null, t)).toEqual([
      { path: "/notifications/floorStop", message: "The floor is a colour stop, and there is no colour scale. Choose no floor, or add a colour scale.", follows: true },
    ]);
  });

  it("leave the floor alone when the stops are kept as they are", () => {
    expect(notificationIssues({ ...settings, floorStop: 5 }, 60, undefined, t)).toEqual([]);
  });

  it("are part of a definition's issues only while notifications are on", () => {
    const definition = { name: "Water", description: "", characteristics: [], weightingFunction: { kind: "population" as const }, refreshIntervalMinutes: 1440 };
    expect(findIssues({ ...definition, notifications: null }, "draft", t)).toEqual([]);
    expect(findIssues({ ...definition, notifications: { threshold: 1, windowMinutes: 60 } }, "draft", t).map((issue) => issue.path)).toEqual(["/notifications/windowMinutes"]);
  });
});

describe("the API's refusals", () => {
  it("have their own messages", () => {
    expect(failureKey(new RequestFailed(400, "notification_window_too_short", { path: "/refreshIntervalMinutes" }), "saveFailed")).toBe("windowTooShort");
    expect(failureKey(new RequestFailed(400, "invalid_notification_floor", { path: "/notifications/floorStop" }), "saveFailed")).toBe("invalidFloor");
  });
});
