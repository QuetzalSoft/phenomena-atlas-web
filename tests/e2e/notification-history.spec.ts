import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];
type Notification = components["schemas"]["Notification"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

/** Published phenomena of one category, as an admin would have left them. */
async function seedPublished(...names: string[]): Promise<Phenomenon[]> {
  const [category] = (await mock<{ items: Category[] }>("categories", { items: [{ name: "Violence", description: "" }] })).items;
  const items = names.map((name) => ({
    name,
    description: "",
    categoryId: category!.id,
    characteristics: [],
    weightingFunction: { kind: "aggregate", function: "count" },
    status: "published",
  }));
  return (await mock<{ items: Phenomenon[] }>("phenomena", { items })).items;
}

/** Mails the API recorded as sent to an account, before it signs in. */
const seedNotifications = (username: string, items: Omit<Notification, "phenomenonName">[]) => mock("notifications", { username, items });

/** Signs in through the notifications page, which brings the person back there. */
async function signIn(page: Page, username = "dev") {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL("/notifications");
}

const historySection = (page: Page) => page.getByRole("region", { name: "History" });
const notifications = (page: Page) => page.getByTestId("notification");

test.beforeEach(async () => {
  await mock("reset");
});

test("with no mail sent yet, the history says that alerts will appear there", async ({ page }) => {
  await signIn(page);

  await expect(historySection(page).getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByTestId("no-notifications")).toHaveText(
    "No alerts yet. When a region you follow gets worse, the mail we send you will appear here.",
  );
  await expect(notifications(page)).toHaveCount(0);
  // It sits under the subscriptions, which keep working as before.
  await expect(page.getByTestId("no-subscriptions")).toBeVisible();
});

test("the history lists each mail, newest first, with the regions it listed", async ({ page }) => {
  const [gender, robbery] = await seedPublished("Gender violence", "Robbery");
  await seedNotifications("dev", [
    {
      phenomenonId: gender!.id,
      snapshotId: 11,
      computedAt: "2026-12-01T14:05:00Z",
      sentAt: "2026-12-01T14:07:00Z",
      regions: [
        { regionId: 2, previousValue: 3, newValue: 7.5 },
        { regionId: 1, previousValue: 1, newValue: 2 },
        { regionId: 99, previousValue: 0, newValue: 1 },
      ],
    },
    {
      phenomenonId: robbery!.id,
      snapshotId: 12,
      computedAt: "2026-12-03T18:00:00Z",
      sentAt: "2026-12-03T18:02:00Z",
      regions: [{ regionId: 3, previousValue: 0.8, newValue: 0.25 }],
    },
  ]);
  // Another account's mail is not part of this one's history.
  await seedNotifications("admin", [
    { phenomenonId: gender!.id, snapshotId: 13, computedAt: "2026-12-04T10:00:00Z", sentAt: "2026-12-04T10:01:00Z", regions: [{ regionId: 1, previousValue: 0, newValue: 9 }] },
  ]);
  await signIn(page);

  await expect(notifications(page)).toHaveCount(2);
  const [latest, earlier] = [notifications(page).nth(0), notifications(page).nth(1)];

  // The most recently sent first, each with when it was sent and when the index was computed,
  // in the time of the regions (UTC-6).
  await expect(latest.getByRole("heading")).toHaveText("Robbery");
  await expect(latest).toContainText("Sent Dec 3, 2026, 12:02 PM");
  await expect(latest).toContainText("Index computed Dec 3, 2026, 12:00 PM");
  await expect(earlier.getByRole("heading")).toHaveText("Gender violence");
  await expect(earlier).toContainText("Sent Dec 1, 2026, 8:07 AM");

  // Each region in the mail's order, with its value before and the worse one after, said in words.
  const table = earlier.getByRole("table", { name: "Regions that got worse in Gender violence" });
  await expect(table.getByRole("columnheader")).toHaveText(["Region", "Before", "After", "Change"]);
  const rows = table.getByTestId("notification-region");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).getByRole("cell")).toHaveText(["3", "7.5", "↑ Worse: rose 4.5"]);
  await expect(rows.nth(0).getByRole("rowheader")).toHaveText("Oblatos");
  await expect(rows.nth(1).getByRole("rowheader")).toHaveText("Centro");
  await expect(rows.nth(2).getByRole("rowheader")).toHaveText("A region no longer on the map");

  // Where a lower index is worse, falling is what got worse.
  const robberyRow = latest.getByTestId("notification-region");
  await expect(robberyRow.getByRole("rowheader")).toHaveText("Zapopan centro");
  await expect(robberyRow.getByRole("cell")).toHaveText(["0.8", "0.25", "↓ Worse: fell 0.55"]);

  // Each links to its phenomenon's map.
  await expect(latest.getByRole("link", { name: "See the map of Robbery" })).toHaveAttribute("href", `/?phenomenon=${robbery!.id}`);
  await earlier.getByRole("link", { name: "See the map of Gender violence" }).click();
  await expect(page).toHaveURL(`/?phenomenon=${gender!.id}`);
});

test("the history loads more mails with the cursor", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  const base = Date.parse("2026-11-01T12:00:00Z");
  await seedNotifications(
    "dev",
    Array.from({ length: 23 }, (_, index) => ({
      phenomenonId: gender!.id,
      snapshotId: index + 1,
      computedAt: new Date(base + index * 3_600_000).toISOString(),
      sentAt: new Date(base + index * 3_600_000 + 60_000).toISOString(),
      regions: [{ regionId: 1, previousValue: index, newValue: index + 1 }],
    })),
  );
  await signIn(page);

  await expect(notifications(page)).toHaveCount(20);
  // The newest is the last one seeded.
  await expect(notifications(page).first().getByRole("cell").first()).toHaveText("22");

  const nextPage = page.waitForRequest((request) => request.url().includes("/accounts/me/notifications") && new URL(request.url()).searchParams.get("cursor") === "20");
  await historySection(page).getByRole("button", { name: "Show more" }).click();
  await nextPage;

  await expect(notifications(page)).toHaveCount(23);
  await expect(notifications(page).last().getByRole("cell").first()).toHaveText("0");
  await expect(historySection(page).getByRole("button", { name: "Show more" })).toHaveCount(0);
});
