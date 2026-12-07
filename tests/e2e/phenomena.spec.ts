import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import type { PhenomenonFailure } from "./mock-api";

type Phenomenon = components["schemas"]["Phenomenon"];
type Definition = components["schemas"]["PhenomenonDefinition"];
type Category = components["schemas"]["Category"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

async function seed(
  ...items: (Definition & Partial<Pick<Phenomenon, "status" | "refreshIntervalMinutes" | "indexSmoothing" | "indexColorStops" | "notifications" | "formalComplaint">>)[]
): Promise<Phenomenon[]> {
  return (await mock<{ items: Phenomenon[] }>("phenomena", { items })).items;
}

async function seedCategories(...names: string[]): Promise<Category[]> {
  return (await mock<{ items: Category[] }>("categories", { items: names.map((name) => ({ name, description: "" })) })).items;
}

/** Opens the category picker of the editor and types into its search box. */
async function searchCategory(page: Page, text: string) {
  await page.getByTestId("category-picker").getByRole("button").click();
  await page.getByRole("combobox", { name: "Search or create a category" }).fill(text);
}

async function stored(id: number): Promise<Phenomenon> {
  // The admin's view: the mock shows drafts only to admins, so read through the list as one would.
  const all = (await (await fetch(`${mockApiUrl}/phenomena`)).json()) as { items: Phenomenon[] };
  const published = all.items.find((item) => item.id === id);
  if (published) return published;
  throw new Error(`Phenomenon ${id} is not published.`);
}

async function signIn(page: Page, path: string, username = "admin") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(path);
}

const severity: components["schemas"]["Characteristic"] = {
  type: "choice",
  key: "severity",
  label: "Severity",
  required: true,
  retired: false,
  options: [
    { key: "low", label: "Low", weight: 1, retired: false },
    { key: "high", label: "High", weight: 3, retired: false },
  ],
};

/** sum(severity) / population * 1000 */
const perThousand: components["schemas"]["WeightingExpression"] = {
  kind: "operation",
  operator: "multiply",
  left: { kind: "operation", operator: "divide", left: { kind: "aggregate", function: "sum", characteristicKey: "severity" }, right: { kind: "population" } },
  right: { kind: "number", value: 1000 },
};

const details = (page: Page) => page.getByRole("region", { name: "Details" });
const formula = (page: Page) => page.getByTestId("formula");
const saveBar = (page: Page) => page.getByTestId("save-bar");
const message = (page: Page) => page.getByTestId("phenomenon-message");
const characteristic = (page: Page, key: string) => page.locator(`[data-testid="characteristic"][data-key="${key}"]`);
const refresh = (page: Page) => page.getByRole("region", { name: "Map refresh" });
const colours = (page: Page) => page.getByRole("region", { name: "Map colours" });
const notifications = (page: Page) => page.getByRole("region", { name: "Notifications" });
const complaint = (page: Page) => page.getByRole("region", { name: "Formal complaint" });

test.beforeEach(async () => {
  await mock("reset");
});

test("a user is told the page needs the admin role", async ({ page }) => {
  await signIn(page, "/admin/phenomena", "dev");
  await expect(page.getByTestId("admin-required")).toContainText("Only admins can define phenomena");
  // The admin pages are grouped under "Administration", which a user does not get.
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Administration" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Phenomena", exact: true })).toHaveCount(0);
});

test("an admin creates a draft and lands on its editor", async ({ page }) => {
  const [water] = await seedCategories("Water");
  await seed({ name: "Contaminated water", description: "", categoryId: water!.id, characteristics: [], weightingFunction: { kind: "population" }, status: "published" });
  await signIn(page, "/admin/phenomena");

  await expect(page.getByTestId("phenomenon-row")).toHaveCount(1);
  await expect(page.getByTestId("phenomenon-row")).toContainText("Published");
  await expect(page.getByTestId("phenomenon-category")).toHaveText("Water");

  await page.getByLabel("Name").fill("Gender violence");
  await page.getByRole("button", { name: "Create draft" }).click();

  await expect(page).toHaveURL(/\/admin\/phenomena\/2$/);
  await expect(page.getByTestId("phenomenon-name")).toHaveText("Gender violence");
  await expect(page.getByTestId("phenomenon-status")).toHaveText("Draft");
  await expect(formula(page)).toHaveAttribute("aria-label", "Index = ?");
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await expect(page.getByText("Fill in every part of the weighting function to publish.")).toBeVisible();
  await expect(page.getByLabel("Category", { exact: true })).toHaveText("Choose a category");
});

test("an admin defines characteristics, builds the function, saves and publishes", async ({ page }) => {
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  // A number, a choice with weights, and a yes/no.
  await page.getByTestId("add-characteristic").click();
  const first = page.getByTestId("characteristic").nth(0);
  await first.getByLabel("Label").fill("Number of victims");
  await expect(first.getByLabel("Key")).toHaveValue("number_of_victims");
  await first.getByLabel("Whole numbers only").check();
  await first.getByLabel("Minimum").fill("0");

  await page.getByTestId("add-characteristic").click();
  const second = page.getByTestId("characteristic").nth(1);
  await second.getByLabel("Label").fill("Severity");
  await second.getByLabel("Type").selectOption("choice");
  await second.getByLabel("Label of option 1").fill("Low");
  await second.getByRole("button", { name: "Add option" }).click();
  await second.getByLabel("Label of option 2").fill("High");
  await second.getByLabel("Weight of High").fill("3");

  await page.getByTestId("add-characteristic").click();
  const third = page.getByTestId("characteristic").nth(2);
  await third.getByLabel("Label").fill("Weapon involved");
  await third.getByLabel("Type").selectOption("boolean");

  // Severity per thousand inhabitants.
  await page.getByLabel("Fill the function").selectOption("operation:multiply");
  await page.getByLabel("Fill part 1", { exact: true }).selectOption("operation:divide");
  await page.getByLabel("Fill part 1.1").selectOption("aggregate:sum");
  await page.getByLabel("Characteristic of part 1.1").selectOption("severity");
  await page.getByLabel("Fill part 1.2").selectOption("value:population");
  await page.getByLabel("Fill part 2", { exact: true }).selectOption("value:number");
  await page.getByLabel("Number in part 2").fill("1000");
  await expect(formula(page)).toHaveAttribute("aria-label", "Index = Sum of Severity ÷ Population × 1000");

  // No category exists yet: the picker creates one.
  await searchCategory(page, "Violence");
  await page.getByRole("option", { name: 'Create "Violence"' }).click();
  await expect(page.getByLabel("Category", { exact: true })).toHaveText("Violence");

  // Without a colour scale it saves as a draft, but cannot be published.
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
  await expect(page.getByText("Add a colour scale to publish.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();

  // Green up to 2 per thousand, red from 8; the stop added continues the step.
  await colours(page).getByRole("button", { name: "Add a colour scale" }).click();
  await colours(page).getByLabel("Greenest", { exact: true }).fill("2");
  await colours(page).getByLabel("Reddest", { exact: true }).fill("5");
  await colours(page).getByRole("button", { name: "Add a stop" }).click();
  await expect(colours(page).getByLabel("Reddest", { exact: true })).toHaveValue("8");
  await expect(colours(page).getByLabel("Stop 2", { exact: true })).toHaveValue("5");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");

  await page.reload();
  await expect(page.getByLabel("Category", { exact: true })).toHaveText("Violence");
  await expect(formula(page)).toHaveAttribute("aria-label", "Index = Sum of Severity ÷ Population × 1000");
  await expect(page.getByTestId("characteristic")).toHaveCount(3);
  await expect(characteristic(page, "severity").getByLabel("Weight of High")).toHaveValue("3");
  await expect(colours(page).getByTestId("color-stops").getByRole("spinbutton")).toHaveCount(3);

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByTestId("phenomenon-status")).toHaveText("Published");
  expect(await stored(draft!.id)).toMatchObject({ weightingFunction: perThousand, indexColorStops: [2, 5, 8] });
});

test("an empty field is pointed out when saving, not while typing", async ({ page }) => {
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  await page.getByTestId("add-characteristic").click();
  await expect(page.getByText("Give the characteristic a label.")).toHaveCount(0);

  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Give the characteristic a label.")).toBeVisible();
  await expect(saveBar(page)).toContainText("One thing needs fixing before saving.");
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  await page.getByTestId("characteristic").getByLabel("Label").fill("Victims");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
});

test("a saved characteristic keeps its key and type and is retired, not removed", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  const row = characteristic(page, "severity");
  await expect(row.getByLabel("Key")).toBeDisabled();
  await expect(row.getByLabel("Type")).toBeDisabled();
  await expect(row.getByRole("button", { name: "Remove Severity" })).toHaveCount(0);

  // The function uses it, so retiring it is pointed out before saving.
  await row.getByRole("button", { name: "Retire" }).first().click();
  await expect(row).toContainText("Retired");
  await expect(page.getByText("Severity is retired. Choose another characteristic.")).toBeVisible();
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  await saveBar(page).getByRole("button", { name: "Discard" }).click();
  await expect(row).not.toContainText("Retired");
  await expect(saveBar(page)).toHaveCount(0);
});

test("a published function cannot be saved with a part missing", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await page.getByRole("button", { name: "Clear part 2" }).click();
  await expect(formula(page)).toHaveAttribute("aria-label", "Index = Sum of Severity ÷ Population × ?");
  await expect(page.getByText("Fill in this part. A published phenomenon needs a complete function.")).toBeVisible();
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  // Combining a block wraps it in a new operation whose other side is empty.
  await page.getByLabel("Fill part 2", { exact: true }).selectOption("value:number");
  await page.getByLabel("Combine part 1.2 with an operation").selectOption("add");
  await page.getByLabel("Fill part 1.2.2").selectOption("value:number");
  await expect(formula(page)).toHaveAttribute("aria-label", "Index = Sum of Severity ÷ (Population + 1) × 1");
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeEnabled();
});

test("a save based on an old revision offers the latest one", async ({ page }) => {
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  await mock("phenomenon-saved-elsewhere", { id: draft!.id });
  await details(page).getByLabel("Name").fill("Violence");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toContainText("Another admin changed this phenomenon");

  await message(page).getByRole("button", { name: "Load their version" }).click();
  await expect(page.getByTestId("phenomenon-name")).toHaveText("Gender violence (edited elsewhere)");
  await expect(details(page).getByLabel("Name")).toHaveValue("Gender violence (edited elsewhere)");
});

test("a refused save says why and points at the part at fault", async ({ page }) => {
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  const failure: PhenomenonFailure = { status: 400, code: "characteristic_retired", details: { path: "/weightingFunction/left/left/characteristicKey", key: "severity" } };
  await mock("phenomenon-failure", failure);
  await details(page).getByLabel("Description").fill("Reports of gender violence.");
  await saveBar(page).getByRole("button", { name: "Save" }).click();

  await expect(message(page)).toHaveText("The weighting function uses a retired characteristic.");
  await expect(page.locator('[data-path="/weightingFunction/left/left"]')).toHaveAttribute("data-problem", "true");
  // The changes stay, to be fixed and saved again.
  await expect(details(page).getByLabel("Description")).toHaveValue("Reports of gender violence.");
});

test("an admin deletes a draft after confirming", async ({ page }) => {
  const [draft] = await seed({ name: "Mistake", description: "", characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  await page.getByRole("button", { name: "Delete draft" }).click();
  await page.getByRole("group", { name: "Delete this draft" }).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Delete draft" }).click();
  await page.getByRole("group", { name: "Delete this draft" }).getByRole("button", { name: "Delete" }).click();

  await expect(page).toHaveURL("/admin/phenomena");
  await expect(page.getByText("No phenomena yet.")).toBeVisible();
});

test("the editor shows the refresh interval in the largest unit that fits it", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published", refreshIntervalMinutes: 360 });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await expect(refresh(page).getByLabel("Refresh every")).toHaveValue("6");
  await expect(refresh(page).getByLabel("Unit")).toHaveValue("hours");
  await expect(refresh(page).getByTestId("refresh-interval-text")).toHaveText("Every 6 hours");
  await expect(saveBar(page)).toHaveCount(0);
});

test("a new refresh interval is sent in minutes, and the saved one is shown", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  await expect(refresh(page).getByTestId("refresh-interval-text")).toHaveText("Every hour");

  await refresh(page).getByLabel("Refresh every").fill("2");
  await refresh(page).getByLabel("Unit").selectOption("days");
  await expect(refresh(page).getByTestId("refresh-interval-text")).toHaveText("Every 2 days");

  const sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ refreshIntervalMinutes: 2880 });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).refreshIntervalMinutes).toBe(2880);

  await page.reload();
  await expect(refresh(page).getByLabel("Refresh every")).toHaveValue("2");
  await expect(refresh(page).getByLabel("Unit")).toHaveValue("days");
});

test("a refresh interval out of range is pointed out and cannot be saved", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  const saves: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT") saves.push(request.url());
  });

  await refresh(page).getByLabel("Refresh every").fill("4");
  await refresh(page).getByLabel("Unit").selectOption("minutes");
  await saveBar(page).getByRole("button", { name: "Save" }).click();

  await expect(refresh(page).getByLabel("Refresh every")).toHaveAttribute("aria-invalid", "true");
  await expect(refresh(page).getByText("Use an interval from 5 minutes to 30 days.")).toBeVisible();
  await expect(saveBar(page)).toContainText("One thing needs fixing before saving.");
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();
  expect(saves).toEqual([]);
});

test("changing only the refresh interval leaves unsaved changes, and the same interval in another unit does not", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await refresh(page).getByLabel("Refresh every").fill("60");
  await refresh(page).getByLabel("Unit").selectOption("minutes");
  await expect(saveBar(page)).toHaveCount(0);

  await refresh(page).getByLabel("Refresh every").fill("90");
  await expect(saveBar(page)).toContainText("You have unsaved changes.");
});

test("smoothing starts off, and turning it on sends the half-life in minutes and the rest value", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  const smoothing = refresh(page).getByLabel("Let old reports fade");
  await expect(smoothing).not.toBeChecked();
  await expect(refresh(page).getByTestId("smoothing-text")).toHaveText("Every refresh computes the index from all of the phenomenon's reports.");

  await smoothing.check();
  await expect(refresh(page).getByLabel("Half-life", { exact: true })).toHaveValue("1");
  await expect(refresh(page).getByLabel("Half-life unit")).toHaveValue("days");
  await expect(refresh(page).getByLabel("Rest value")).toHaveValue("0");
  await expect(refresh(page).getByTestId("smoothing-text")).toHaveText(
    "With no new reports, a region's index moves halfway to 0 every day. A report filed 1 day ago weighs half as much as one filed now.",
  );

  await refresh(page).getByLabel("Half-life", { exact: true }).fill("6");
  await refresh(page).getByLabel("Half-life unit").selectOption("hours");
  await refresh(page).getByLabel("Rest value").fill("1.5");
  await expect(refresh(page).getByTestId("smoothing-text")).toHaveText(
    "With no new reports, a region's index moves halfway to 1.5 every 6 hours. A report filed 6 hours ago weighs half as much as one filed now.",
  );

  const sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ indexSmoothing: { halfLifeMinutes: 360, restValue: 1.5 }, refreshIntervalMinutes: 60 });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).indexSmoothing).toEqual({ halfLifeMinutes: 360, restValue: 1.5 });

  await page.reload();
  await expect(refresh(page).getByLabel("Let old reports fade")).toBeChecked();
  await expect(refresh(page).getByLabel("Half-life", { exact: true })).toHaveValue("6");
  await expect(refresh(page).getByLabel("Half-life unit")).toHaveValue("hours");
  await expect(refresh(page).getByLabel("Rest value")).toHaveValue("1.5");
});

test("turning smoothing off sends null, and turning it back on before saving is no change", async ({ page }) => {
  const [published] = await seed({
    name: "Gender violence",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: (await seedCategories("Violence"))[0]!.id,
    status: "published",
    indexSmoothing: { halfLifeMinutes: 90, restValue: -2 },
  });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  const smoothing = refresh(page).getByLabel("Let old reports fade");

  await smoothing.uncheck();
  await expect(saveBar(page)).toContainText("You have unsaved changes.");
  await smoothing.check();
  await expect(refresh(page).getByLabel("Half-life", { exact: true })).toHaveValue("90");
  await expect(refresh(page).getByLabel("Half-life unit")).toHaveValue("minutes");
  await expect(refresh(page).getByLabel("Rest value")).toHaveValue("-2");
  await expect(saveBar(page)).toHaveCount(0);

  // The same half-life in another unit is no change either.
  await refresh(page).getByLabel("Half-life", { exact: true }).fill("1.5");
  await refresh(page).getByLabel("Half-life unit").selectOption("hours");
  await expect(saveBar(page)).toHaveCount(0);

  await smoothing.uncheck();
  const sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ indexSmoothing: null });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).indexSmoothing).toBeNull();
});

test("a half-life out of range or an empty rest value is pointed out and cannot be saved", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  const saves: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT") saves.push(request.url());
  });

  await refresh(page).getByLabel("Let old reports fade").check();
  await refresh(page).getByLabel("Half-life", { exact: true }).fill("400");
  await saveBar(page).getByRole("button", { name: "Save" }).click();

  await expect(refresh(page).getByLabel("Half-life", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(refresh(page).getByText("Use a half-life from 1 minute to 365 days.")).toBeVisible();
  await expect(refresh(page).getByTestId("smoothing-text")).toHaveText("");
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  await refresh(page).getByLabel("Half-life", { exact: true }).fill("2");
  await refresh(page).getByLabel("Rest value").fill("");
  await expect(refresh(page).getByLabel("Rest value")).toHaveAttribute("aria-invalid", "true");
  await expect(refresh(page).getByText("Enter the value a region drifts to while nothing is reported.")).toBeVisible();
  expect(saves).toEqual([]);
});

test("the editor fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  await expect(formula(page)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});

test("a draft without a category cannot be published until it has one", async ({ page }) => {
  await seedCategories("Violence");
  // With a colour scale, so that only the category stands in the way.
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, indexColorStops: [0, 10] });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await expect(page.getByText("Choose a category to publish.")).toBeVisible();

  // An existing category is found by search, ignoring accents and case, and offered instead of creating one.
  await searchCategory(page, "VIOLÉNCE ");
  await expect(page.getByRole("option", { name: /^Create/ })).toHaveCount(0);
  await page.getByRole("option", { name: "Violence" }).click();
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByTestId("phenomenon-status")).toHaveText("Published");
});

test("creating a category another admin just created selects theirs", async ({ page }) => {
  const [draft] = await seed({ name: "Contaminated water", description: "", characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, `/admin/phenomena/${draft!.id}`);

  // Created after the page loaded, so the picker does not know it yet.
  const [water] = await seedCategories("Agua");
  await searchCategory(page, "agua ");
  await page.getByRole("option", { name: 'Create "agua"' }).click();
  await expect(page.getByLabel("Category", { exact: true })).toHaveText("Agua");

  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
  const all = (await (await fetch(`${mockApiUrl}/categories`)).json()) as { items: Category[] };
  expect(all.items.map((category) => category.id)).toEqual([water!.id]);
});

test("colour stops must change in one direction, and a published phenomenon keeps its scale", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published", indexColorStops: [0, 10] });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  await expect(colours(page).getByRole("button", { name: "Remove the colour scale" })).toHaveCount(0);
  await expect(colours(page).getByRole("button", { name: "Remove the greenest stop" })).toBeDisabled();

  await colours(page).getByRole("button", { name: "Add a stop" }).click();
  await colours(page).getByLabel("Reddest", { exact: true }).fill("5");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(colours(page).getByText("Each stop must be greater than the one before, or each smaller.")).toBeVisible();
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  // Higher is better: reversed, the greenest stop is the highest.
  await colours(page).getByRole("button", { name: "Remove stop 2" }).click();
  await colours(page).getByRole("button", { name: "Reverse" }).click();
  await expect(colours(page).getByLabel("Greenest", { exact: true })).toHaveValue("5");
  await expect(colours(page).getByLabel("Reddest", { exact: true })).toHaveValue("0");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).indexColorStops).toEqual([5, 0]);
});

test("the API refusing the colour stops points at them", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  await mock("phenomenon-failure", { status: 400, code: "invalid_index_color_stops", details: { path: "/indexColorStops" } } satisfies PhenomenonFailure);
  await colours(page).getByLabel("Reddest", { exact: true }).fill("20");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(colours(page).getByText("Each colour stop must be greater than the one before, or each smaller.")).toBeVisible();
});

test("notifications start off, and turning them on sends the threshold, the window in minutes and the floor", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published", indexColorStops: [0, 5, 10] });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  const send = notifications(page).getByLabel("Send notifications");
  await expect(send).not.toBeChecked();
  await expect(notifications(page).getByTestId("notifications-off")).toHaveText("Nobody is told when a region gets worse.");

  await send.check();
  await expect(notifications(page).getByLabel("Within")).toHaveValue("1");
  await expect(notifications(page).getByLabel("Window unit")).toHaveValue("days");
  await expect(notifications(page).getByRole("radio", { name: "Any level" })).toBeChecked();
  await expect(notifications(page).getByTestId("worse-text")).toHaveText("Worse means a higher index: towards the reddest colour stop.");
  // A sum of positive weights that is not smoothed can only grow.
  await expect(notifications(page).getByTestId("notifications-warning")).toContainText("can only grow");

  await notifications(page).getByLabel("Worsens by at least").fill("2.5");
  await notifications(page).getByLabel("Within").fill("6");
  await notifications(page).getByLabel("Window unit").selectOption("hours");
  await expect(notifications(page).getByTestId("notification-window-text")).toHaveText("Compared with the best value of the last 6 hours.");
  await notifications(page).getByRole("radio", { name: /Stop 2/ }).check();

  const sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ notifications: { threshold: 2.5, windowMinutes: 360, floorStop: 1 } });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).notifications).toEqual({ threshold: 2.5, windowMinutes: 360, floorStop: 1 });

  await page.reload();
  await expect(notifications(page).getByLabel("Send notifications")).toBeChecked();
  await expect(notifications(page).getByLabel("Worsens by at least")).toHaveValue("2.5");
  await expect(notifications(page).getByLabel("Within")).toHaveValue("6");
  await expect(notifications(page).getByLabel("Window unit")).toHaveValue("hours");
  await expect(notifications(page).getByRole("radio", { name: /Stop 2/ })).toBeChecked();
});

test("a save sends the notifications with the rest of the definition, and turning them off sends null", async ({ page }) => {
  const settings = { threshold: 1, windowMinutes: 1440 };
  const [published] = await seed({
    name: "Drinkable samples",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: (await seedCategories("Water"))[0]!.id,
    status: "published",
    indexColorStops: [100, 50],
    indexSmoothing: { halfLifeMinutes: 1440, restValue: 0 },
    notifications: settings,
  });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  await expect(notifications(page).getByTestId("worse-text")).toHaveText("Worse means a lower index: towards the reddest colour stop, because the stops decrease.");
  // Smoothed, so no warning.
  await expect(notifications(page).getByTestId("notifications-warning")).toHaveCount(0);

  await details(page).getByLabel("Name").fill("Drinkable water samples");
  let sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ name: "Drinkable water samples", notifications: settings });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).notifications).toEqual(settings);

  await notifications(page).getByLabel("Send notifications").uncheck();
  sent = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith(`/phenomena/${published!.id}`));
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ notifications: null });
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).notifications).toBeNull();
});

test("a window shorter than the refresh interval and a floor beyond the stops are pointed out straight away", async ({ page }) => {
  const [published] = await seed({
    name: "Gender violence",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: (await seedCategories("Violence"))[0]!.id,
    status: "published",
    indexColorStops: [0, 5, 10],
    notifications: { threshold: 1, windowMinutes: 120, floorStop: 2 },
  });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await refresh(page).getByLabel("Refresh every").fill("3");
  await expect(notifications(page).getByText("Use a window of at least the refresh interval, 3 hours, or there is nothing to compare with.")).toBeVisible();
  await expect(notifications(page).getByLabel("Within")).toHaveAttribute("aria-invalid", "true");
  await refresh(page).getByLabel("Refresh every").fill("1");

  await colours(page).getByRole("button", { name: "Remove the reddest stop" }).click();
  await expect(notifications(page).getByText("That colour stop is no longer in the scale. Choose another floor.")).toBeVisible();
  await expect(notifications(page).getByRole("radio", { name: "Stop 3, no longer in the scale" })).toBeChecked();
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();

  await notifications(page).getByRole("radio", { name: /Reddest/ }).check();
  await expect(notifications(page).getByText("That colour stop is no longer in the scale. Choose another floor.")).toHaveCount(0);
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeEnabled();
});

test("without colour stops the floor cannot be picked, and removing them under a floor is pointed out", async ({ page }) => {
  const [draft] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand });
  await signIn(page, `/admin/phenomena/${draft!.id}`);
  await notifications(page).getByLabel("Send notifications").check();
  await expect(notifications(page).getByRole("radio", { name: "Any level" })).toBeDisabled();
  await expect(notifications(page).getByText("Needs a colour scale. Add one below to pick a floor.")).toBeVisible();
  await expect(notifications(page).getByTestId("worse-text")).toHaveText("Worse means towards the reddest colour stop. Set a colour scale below to give it a direction.");

  await colours(page).getByRole("button", { name: "Add a colour scale" }).click();
  await colours(page).getByLabel("Greenest", { exact: true }).fill("0");
  await colours(page).getByLabel("Reddest", { exact: true }).fill("10");
  await notifications(page).getByRole("radio", { name: /Reddest/ }).check();
  await colours(page).getByRole("button", { name: "Remove the colour scale" }).click();
  await expect(notifications(page).getByText("The floor is a colour stop, and there is no colour scale. Choose no floor, or add a colour scale.")).toBeVisible();

  await notifications(page).getByRole("radio", { name: "Any level" }).check();
  await expect(notifications(page).getByRole("radio", { name: "Any level" })).toBeDisabled();
});

test("the API refusing notifications points at the field it names", async ({ page }) => {
  const [published] = await seed({
    name: "Gender violence",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: (await seedCategories("Violence"))[0]!.id,
    status: "published",
    notifications: { threshold: 1, windowMinutes: 1440, floorStop: 1 },
  });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await mock("phenomenon-failure", { status: 400, code: "notification_window_too_short", details: { path: "/refreshIntervalMinutes" } } satisfies PhenomenonFailure);
  await refresh(page).getByLabel("Refresh every").fill("2");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(refresh(page).getByText("The notification window is shorter than the refresh interval.")).toBeVisible();

  await mock("phenomenon-failure", { status: 400, code: "invalid_notification_floor", details: { path: "/notifications/floorStop" } } satisfies PhenomenonFailure);
  await notifications(page).getByLabel("Worsens by at least").fill("2");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(notifications(page).getByText("The notification floor is not one of the colour stops.")).toBeVisible();
});

test("notifications are first turned on with a window of 1 day, or the refresh interval when it is longer", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await refresh(page).getByLabel("Refresh every").fill("3");
  await refresh(page).getByLabel("Unit").selectOption("days");
  await notifications(page).getByLabel("Send notifications").check();
  await expect(notifications(page).getByLabel("Within")).toHaveValue("3");
  await expect(notifications(page).getByLabel("Window unit")).toHaveValue("days");

  // Nobody typed a window yet, so back to 1 hour it follows the interval again.
  await notifications(page).getByLabel("Send notifications").uncheck();
  await refresh(page).getByLabel("Refresh every").fill("1");
  await refresh(page).getByLabel("Unit").selectOption("hours");
  await notifications(page).getByLabel("Send notifications").check();
  await expect(notifications(page).getByLabel("Within")).toHaveValue("1");
  await expect(notifications(page).getByLabel("Window unit")).toHaveValue("days");

  // A window typed by the admin stays, whatever the interval.
  await notifications(page).getByLabel("Within").fill("6");
  await notifications(page).getByLabel("Window unit").selectOption("hours");
  await notifications(page).getByLabel("Send notifications").uncheck();
  await refresh(page).getByLabel("Refresh every").fill("3");
  await refresh(page).getByLabel("Unit").selectOption("days");
  await notifications(page).getByLabel("Send notifications").check();
  await expect(notifications(page).getByLabel("Within")).toHaveValue("6");
  await expect(notifications(page).getByLabel("Window unit")).toHaveValue("hours");
});

test("with a refresh interval longer than 7 days notifications cannot be turned on, and those already on are pointed out", async ({ page }) => {
  const [off] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${off!.id}`);
  await refresh(page).getByLabel("Refresh every").fill("10");
  await refresh(page).getByLabel("Unit").selectOption("days");
  await expect(notifications(page).getByLabel("Send notifications")).toBeDisabled();
  await expect(notifications(page).getByText("Notifications need a refresh interval of 7 days or less.")).toBeVisible();

  const [on] = await seed({
    name: "Robbery",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: off!.categoryId!,
    status: "published",
    notifications: { threshold: 1, windowMinutes: 10_080 },
  });
  await page.goto(`/admin/phenomena/${on!.id}`);
  await refresh(page).getByLabel("Refresh every").fill("10");
  await refresh(page).getByLabel("Unit").selectOption("days");
  await expect(notifications(page).getByText("Use a window of at least the refresh interval, 10 days, or there is nothing to compare with.")).toBeVisible();
  await expect(saveBar(page).getByRole("button", { name: "Save" })).toBeDisabled();
  // Still on, so it can be turned off.
  await expect(notifications(page).getByLabel("Send notifications")).toBeEnabled();
});

test("an admin writes where to make a formal complaint: a message and contacts with phones and emails", async ({ page }) => {
  const [published] = await seed({ name: "Gender violence", description: "", characteristics: [severity], weightingFunction: perThousand, categoryId: (await seedCategories("Violence"))[0]!.id, status: "published" });
  await signIn(page, `/admin/phenomena/${published!.id}`);

  await complaint(page).getByLabel("Message").fill("Este reporte solo alimenta el mapa.\nPara denunciar, comunícate con:");
  await complaint(page).getByRole("button", { name: "Add a contact" }).click();
  const first = complaint(page).getByTestId("complaint-contact").nth(0);
  await first.getByLabel("Who to contact").fill("Línea 103");
  await first.getByLabel("Phone number").fill("103");

  // A second contact left half done is pointed out once the admin tries to save.
  await complaint(page).getByRole("button", { name: "Add a contact" }).click();
  const second = complaint(page).getByTestId("complaint-contact").nth(1);
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(second.getByText("Say who this contact is.")).toBeVisible();
  await second.getByLabel("Who to contact").fill("Fiscalía del Estado");
  await expect(second.getByText("Give this contact at least one phone number or email address.")).toBeVisible();
  await second.getByLabel("Phone number").fill("33-3837");
  await expect(second.getByText(/Write phone numbers with digits and spaces/)).toBeVisible();
  await second.getByLabel("Phone number").fill("+52 33 3837 6000");
  await second.getByRole("button", { name: "Add a phone or email" }).click();
  await second.getByLabel("Channel").nth(1).selectOption("email");
  await second.getByLabel("Email address").fill("denuncias@example");
  await expect(second.getByText("Write email addresses such as denuncias@example.org.")).toBeVisible();
  await second.getByLabel("Email address").fill("denuncias@example.org");
  await page.screenshot({ path: "test-results/screens/phenomenon-formal-complaint.png", fullPage: true });

  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).formalComplaint).toEqual({
    message: "Este reporte solo alimenta el mapa.\nPara denunciar, comunícate con:",
    contacts: [
      { label: "Línea 103", phones: ["103"], emails: [] },
      { label: "Fiscalía del Estado", phones: ["+52 33 3837 6000"], emails: ["denuncias@example.org"] },
    ],
  });

  // After a reload it is there to edit, and removing a contact is a change to save.
  await page.reload();
  await expect(complaint(page).getByTestId("complaint-contact")).toHaveCount(2);
  await expect(complaint(page).getByTestId("complaint-contact").nth(1).getByLabel("Email address")).toHaveValue("denuncias@example.org");
  await expect(saveBar(page)).toHaveCount(0);
  await complaint(page).getByRole("button", { name: "Remove the contact Línea 103" }).click();
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(message(page)).toHaveText("Saved.");
  expect((await stored(published!.id)).formalComplaint.contacts.map((contact) => contact.label)).toEqual(["Fiscalía del Estado"]);
});

test("the API refusing a formal complaint contact points at it", async ({ page }) => {
  const [published] = await seed({
    name: "Gender violence",
    description: "",
    characteristics: [severity],
    weightingFunction: perThousand,
    categoryId: (await seedCategories("Violence"))[0]!.id,
    status: "published",
    formalComplaint: { message: "", contacts: [{ label: "Línea 103", phones: ["103"], emails: [] }] },
  });
  await signIn(page, `/admin/phenomena/${published!.id}`);
  await mock("phenomenon-failure", { status: 400, code: "complaint_contact_without_way", details: { path: "/formalComplaint/contacts/0" } } satisfies PhenomenonFailure);
  await complaint(page).getByLabel("Message").fill("Not a complaint.");
  await saveBar(page).getByRole("button", { name: "Save" }).click();
  await expect(complaint(page).getByTestId("complaint-contact").nth(0).getByText("A formal complaint contact has no phone number and no email address.")).toBeVisible();
});
