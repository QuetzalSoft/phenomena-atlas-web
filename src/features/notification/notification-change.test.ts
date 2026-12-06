import { describe, expect, it } from "vitest";
import { notificationChange } from "./notification-change";

describe("notificationChange", () => {
  it("goes up when the new value is higher", () => {
    expect(notificationChange(3, 7.5)).toEqual({ direction: "up", amount: 4.5 });
  });

  it("goes down when the new value is lower, with a positive amount", () => {
    expect(notificationChange(0.8, 0.2)).toEqual({ direction: "down", amount: expect.closeTo(0.6) });
  });

  it("handles negative values", () => {
    expect(notificationChange(-2, -5)).toEqual({ direction: "down", amount: 3 });
  });
});
