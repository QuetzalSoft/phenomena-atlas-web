import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import type { SubscriptionFailure } from "./mock-api";

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];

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

/** The unsubscribe links the mock's subscriptions would carry in their mails. */
const tokens = async () => (await mock<{ items: { phenomenonId: number; token: string }[] }>("subscription-tokens")).items;

/** Signs in through a page that needs it, which brings the person back there. */
async function signIn(page: Page, username = "dev") {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL("/notifications");
}

const follow = (page: Page) => page.getByTestId("follow");
const dialog = (page: Page) => page.getByRole("dialog");
const subscriptionSent = (page: Page, phenomenonId: number) =>
  page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/accounts/me/subscriptions/${phenomenonId}`));

/** Adds a region in the dialog's picker, which keeps every region added. */
async function addRegion(page: Page, search: string, name: string) {
  await dialog(page).getByTestId("region-select").getByRole("button").click();
  await page.getByRole("combobox", { name: "Search regions by name" }).fill(search);
  await expect(page.getByRole("listbox").getByRole("option").first()).toHaveText(new RegExp(`^${name}`));
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByTestId("chosen-regions")).toContainText(name);
}

test.beforeEach(async () => {
  await mock("reset");
});

test("signed out, Get alerts invites to sign in and come back to the same map", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await page.goto(`/?phenomenon=${gender!.id}`);

  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(follow(page)).toContainText("Sign in to get a mail when a region of this map gets worse.");
  await expect(follow(page).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/auth/sign-in?callbackUrl=${encodeURIComponent(`/?phenomenon=${gender!.id}`)}`);
  await expect(dialog(page)).toHaveCount(0);
});

test("following a phenomenon in all its regions", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await expect(page.getByTestId("no-subscriptions")).toBeVisible();
  await page.goto(`/?phenomenon=${gender!.id}`);

  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(dialog(page).getByRole("heading")).toHaveText("Get alerts about Gender violence");
  await expect(dialog(page).getByRole("radio", { name: "All regions" })).toBeChecked();
  await expect(dialog(page).getByRole("button", { name: "Stop following" })).toHaveCount(0);

  const sent = subscriptionSent(page, gender!.id);
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  expect((await sent).postDataJSON()).toEqual({ regions: "all" });
  await expect(dialog(page)).toHaveCount(0);
  await expect(follow(page).getByTestId("follow-note")).toHaveText("You get alerts for every region.");
  await expect(follow(page).getByRole("button", { name: "Change alerts" })).toBeVisible();

  // It is still followed after a reload.
  await page.reload();
  await expect(follow(page).getByTestId("follow-note")).toHaveText("You get alerts for every region.");
});

test("following some regions, picked one at a time", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await page.goto(`/?phenomenon=${gender!.id}`);

  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await dialog(page).getByRole("radio", { name: "Choose regions" }).check();
  await expect(dialog(page).getByText("Choose at least one region.")).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "Get alerts" })).toBeDisabled();

  await addRegion(page, "obla", "Oblatos");
  await addRegion(page, "zapopan", "Zapopan centro");
  await addRegion(page, "centro", "Centro");
  await dialog(page).getByRole("button", { name: "Remove Zapopan centro" }).click();
  await expect(dialog(page).getByTestId("chosen-regions").getByRole("listitem")).toHaveCount(2);

  const sent = subscriptionSent(page, gender!.id);
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  expect((await sent).postDataJSON()).toEqual({ regions: [2, 1] });
  await expect(follow(page).getByTestId("follow-note")).toHaveText("You get alerts for Centro, Oblatos.");
});

test("the dialog opens with what is followed, changes it, and stops following", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await page.goto(`/?phenomenon=${gender!.id}`);
  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await dialog(page).getByRole("radio", { name: "Choose regions" }).check();
  await addRegion(page, "obla", "Oblatos");
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(follow(page).getByTestId("follow-note")).toHaveText("You get alerts for Oblatos.");
  const token = (await tokens())[0]!.token;

  await follow(page).getByRole("button", { name: "Change alerts" }).click();
  await expect(dialog(page).getByRole("heading")).toHaveText("Alerts about Gender violence");
  await expect(dialog(page).getByRole("radio", { name: "Choose regions" })).toBeChecked();
  await expect(dialog(page).getByTestId("chosen-regions")).toContainText("Oblatos");
  await dialog(page).getByRole("radio", { name: "All regions" }).check();
  const sent = subscriptionSent(page, gender!.id);
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  expect((await sent).postDataJSON()).toEqual({ regions: "all" });
  await expect(follow(page).getByTestId("follow-note")).toHaveText("You get alerts for every region.");
  // Changing the regions keeps the link of the mails.
  expect((await tokens()).map((item) => item.token)).toEqual([token]);

  await follow(page).getByRole("button", { name: "Change alerts" }).click();
  await dialog(page).getByRole("button", { name: "Stop following" }).click();
  await expect(dialog(page)).toContainText("Stop getting alerts about Gender violence?");
  await dialog(page).getByRole("button", { name: "Keep following" }).click();
  await dialog(page).getByRole("button", { name: "Stop following" }).click();
  const deleted = page.waitForRequest((request) => request.method() === "DELETE" && request.url().endsWith(`/accounts/me/subscriptions/${gender!.id}`));
  await dialog(page).getByRole("group", { name: "Stop following" }).getByRole("button", { name: "Stop following" }).click();
  await deleted;
  await expect(follow(page)).toContainText("You no longer get alerts about this phenomenon.");
  await expect(follow(page).getByRole("button", { name: "Get alerts" })).toBeVisible();
  expect(await tokens()).toEqual([]);
});

test("refusals of the API are told in the dialog, which keeps the choice", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await page.goto(`/?phenomenon=${gender!.id}`);
  await follow(page).getByRole("button", { name: "Get alerts" }).click();

  await mock("subscription-failure", { status: 403, code: "email_not_verified" } satisfies SubscriptionFailure);
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText(
    "Your email is not verified yet. Open the link in the verification mail, or change your email in your account, then try again.",
  );

  await mock("subscription-failure", { status: 409, code: "phenomenon_not_accepting_subscriptions" } satisfies SubscriptionFailure);
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("This phenomenon is not published, so it cannot be followed.");

  await dialog(page).getByRole("radio", { name: "Choose regions" }).check();
  await addRegion(page, "obla", "Oblatos");
  await mock("subscription-failure", { status: 400, code: "region_not_found", details: { path: "/regions/0" } } satisfies SubscriptionFailure);
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("One of the chosen regions is no longer on the map. Remove it and save again.");
  await expect(dialog(page).getByTestId("chosen-regions").getByRole("listitem")).toHaveAttribute("data-invalid", "true");
  expect(await tokens()).toEqual([]);
});

test("the notifications page lists what is followed, changes it and stops following", async ({ page }) => {
  const [robbery, gender] = await seedPublished("Robbery", "Gender violence");
  await signIn(page);
  await page.goto("/account");
  await page.getByTestId("account-notifications").getByRole("link", { name: "Notifications" }).click();
  await expect(page).toHaveURL("/notifications");
  await expect(page.getByRole("heading", { name: "My subscriptions" })).toBeVisible();

  for (const [phenomenon, regions] of [
    [robbery!, "all"],
    [gender!, [3]],
  ] as const) {
    await page.goto(`/?phenomenon=${phenomenon.id}`);
    await follow(page).getByRole("button", { name: "Get alerts" }).click();
    if (regions !== "all") {
      await dialog(page).getByRole("radio", { name: "Choose regions" }).check();
      await addRegion(page, "zapopan", "Zapopan centro");
    }
    await dialog(page).getByRole("button", { name: "Get alerts" }).click();
    await expect(follow(page).getByTestId("follow-note")).toBeVisible();
  }

  await page.goto("/notifications");
  const rows = page.getByTestId("subscription");
  await expect(rows).toHaveCount(2);
  // By phenomenon name.
  await expect(rows.nth(0)).toContainText("Gender violence");
  await expect(rows.nth(0).getByTestId("subscription-regions")).toHaveText("Zapopan centro");
  await expect(rows.nth(1)).toContainText("Robbery");
  await expect(rows.nth(1).getByTestId("subscription-regions")).toHaveText("All regions");
  await expect(rows.nth(1).getByRole("link", { name: "See the map of Robbery" })).toHaveAttribute("href", `/?phenomenon=${robbery!.id}`);

  await rows.nth(0).getByRole("button", { name: "Change the regions of Gender violence" }).click();
  await expect(dialog(page).getByTestId("chosen-regions")).toContainText("Zapopan centro");
  await addRegion(page, "obla", "Oblatos");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the regions of Gender violence.");
  await expect(rows.nth(0).getByTestId("subscription-regions")).toHaveText("Oblatos, Zapopan centro");

  await rows.nth(1).getByRole("button", { name: "Stop following Robbery" }).click();
  await expect(dialog(page)).toContainText("Stop getting alerts about Robbery?");
  await dialog(page).getByRole("group", { name: "Stop following" }).getByRole("button", { name: "Stop following" }).click();
  await expect(page.getByRole("status")).toHaveText("You no longer follow Robbery.");
  await expect(rows).toHaveCount(1);
  expect(await tokens()).toHaveLength(1);
});

test("a mail's link unsubscribes after asking, and takes the token out of the address bar", async ({ page, browser }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await page.goto(`/?phenomenon=${gender!.id}`);
  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(follow(page).getByTestId("follow-note")).toBeVisible();
  const token = (await tokens())[0]!.token;

  // Opened by someone who is not signed in, as a link in a mail usually is.
  const anonymous = await browser.newContext();
  const visitor = await anonymous.newPage();
  await visitor.goto(`/unsubscribe?token=${encodeURIComponent(token)}`);
  await expect(visitor.getByRole("button", { name: "Stop these alerts" })).toBeVisible();
  await expect(visitor).toHaveURL("/unsubscribe");
  expect(await visitor.evaluate(() => window.location.href)).not.toContain(token);
  await expect(visitor.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  // Opening the link did nothing on its own: mail scanners open links too.
  expect(await tokens()).toHaveLength(1);

  const sent = visitor.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/subscriptions/unsubscribe"));
  await visitor.getByRole("button", { name: "Stop these alerts" }).click();
  expect((await sent).postDataJSON()).toEqual({ token });
  await expect(visitor.getByTestId("unsubscribe-result")).toHaveText("Done. You will no longer get these alerts.");
  expect(await tokens()).toEqual([]);

  // The same link again, now signed in: it works the same way, and says it is no longer valid.
  await page.goto(`/unsubscribe?token=${encodeURIComponent(token)}`);
  await expect(page).toHaveURL("/unsubscribe");
  await page.getByRole("button", { name: "Stop these alerts" }).click();
  await expect(page.getByTestId("unsubscribe-result")).toHaveText("This link is no longer valid: these alerts were already stopped, or the link is not complete.");

  await visitor.goto("/unsubscribe");
  await expect(visitor.getByTestId("unsubscribe-result")).toHaveText(
    "This link is not complete. Open it again from the mail, or manage your alerts on the notifications page.",
  );
  await anonymous.close();
});

test("unsubscribing by link while signed in leaves the account's subscriptions in step", async ({ page }) => {
  const [gender] = await seedPublished("Gender violence");
  await signIn(page);
  await page.goto(`/?phenomenon=${gender!.id}`);
  await follow(page).getByRole("button", { name: "Get alerts" }).click();
  await dialog(page).getByRole("button", { name: "Get alerts" }).click();
  await expect(follow(page).getByTestId("follow-note")).toBeVisible();
  const token = (await tokens())[0]!.token;

  await page.goto(`/unsubscribe?token=${encodeURIComponent(token)}`);
  await page.getByRole("button", { name: "Stop these alerts" }).click();
  await expect(page.getByTestId("unsubscribe-result")).toHaveText("Done. You will no longer get these alerts.");

  await page.goto("/notifications");
  await expect(page.getByTestId("no-subscriptions")).toBeVisible();
  expect(await tokens()).toEqual([]);
});

test("the account page links to the notifications at every width, and the header does not", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account");
  await expect(page.getByRole("banner").getByRole("link", { name: "Notifications" })).toHaveCount(0);

  await page.getByTestId("account-notifications").getByRole("link", { name: "Notifications" }).click();
  await expect(page).toHaveURL("/notifications");
  await expect(page.getByRole("heading", { name: "My subscriptions" })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/account");
  await expect(page.getByRole("banner").getByRole("link", { name: "Notifications" })).toHaveCount(0);
  await expect(page.getByTestId("account-notifications").getByRole("link", { name: "Notifications" })).toBeVisible();
});
