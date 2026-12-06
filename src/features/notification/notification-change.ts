/**
 * How a region's index moved between the two values a notification lists. Every listed region got
 * worse, so the direction is also which way is worse for its phenomenon: up when a higher index is
 * worse, down when a lower one is.
 */
export interface NotificationChange {
  direction: "up" | "down";
  /** How far it moved, never negative. */
  amount: number;
}

export function notificationChange(previousValue: number, newValue: number): NotificationChange {
  return { direction: newValue >= previousValue ? "up" : "down", amount: Math.abs(newValue - previousValue) };
}
