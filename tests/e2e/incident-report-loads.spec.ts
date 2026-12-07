import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

type Phenomenon = components["schemas"]["Phenomenon"];
type Definition = components["schemas"]["PhenomenonDefinition"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

const reset = () => mock("reset");

async function seed(...items: (Definition & { status?: Phenomenon["status"] })[]): Promise<Phenomenon[]> {
  return (await mock<{ items: Phenomenon[] }>("phenomena", { items })).items;
}

async function signIn(page: Page, path: string, username = "dev") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(path);
}

const genderViolence: Definition & { status: Phenomenon["status"] } = {
  name: "Gender violence",
  description: "Violence against a person because of their gender.",
  characteristics: [
    { type: "number", key: "victims", label: "Victims", required: true, retired: false, integer: true, minimum: 1 },
    { type: "boolean", key: "weapon", label: "Weapon involved", required: false, retired: false },
    { type: "text", key: "witness", label: "Witness name", required: false, retired: true, maxLength: 100 },
  ],
  weightingFunction: { kind: "aggregate", function: "count" },
  status: "published",
};

const csv = (...lines: string[]) => Buffer.from(lines.join("\r\n"), "utf8");
const header = "regionId,occurredOn,description,victims,weapon";

async function chooseFile(page: Page, content: Buffer) {
  await page.getByTestId("load-file").setInputFiles({ name: "reports.csv", mimeType: "text/csv", buffer: content });
}

test.beforeEach(async () => {
  await reset();
  // The test Keycloak has only dev and admin: dev signs in as an analyst here.
  await mock("roles", { dev: "analyst" });
});

test("an analyst loads a file of reports", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Reports" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Load reports" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await page.getByTestId("phenomenon-select").selectOption({ label: "Gender violence" });

  await chooseFile(page, csv(header, "1,2026-11-01,Near the market,2,true", "3,2026-11-02,,1,"));
  await page.getByTestId("load-submit").click();

  await expect(page.getByTestId("load-done")).toContainText("2 reports were loaded into Gender violence.");
  await page.getByRole("link", { name: "See your reports" }).click();
  await expect(page).toHaveURL("/reports/mine");
  await expect(page.getByTestId("my-reports").getByTestId("report")).toHaveCount(2);
});

test("a file with wrong rows loads nothing and lists them", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");

  await chooseFile(page, csv(header, "1,2026-11-01,,1,", "99,2026-11-01,,1,", "x,2026-11-01,,1,"));
  await page.getByTestId("load-submit").click();

  const problems = page.getByTestId("load-problems");
  await expect(problems).toContainText("Nothing was loaded");
  await expect(problems.getByRole("row")).toHaveCount(3);
  await expect(problems.getByRole("row").nth(1)).toContainText("3");
  await expect(problems.getByRole("row").nth(1)).toContainText("The region is not part of the current map.");
  await expect(problems.getByRole("row").nth(2)).toContainText("The region id must be a whole number.");
  await expect(page.getByTestId("load-done")).toHaveCount(0);
});

test("the same file is refused the second time", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");
  const file = csv(header, "1,2026-11-01,,1,");
  await chooseFile(page, file);
  await page.getByTestId("load-submit").click();
  await expect(page.getByTestId("load-done")).toBeVisible();

  await page.getByRole("button", { name: "Load another file" }).click();
  await chooseFile(page, file);
  await page.getByTestId("load-submit").click();

  await expect(page.getByTestId("load-failure")).toContainText("A file with the same content was already loaded into this phenomenon.");
});

test("says the index history is up to date when no rebuild waits", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");

  await expect(page.getByTestId("history-rebuild")).toContainText("The index history is up to date.");
});

test("follows the rebuild of the index history after a load of past reports", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");
  await chooseFile(page, csv(header, "1,2026-11-01,,1,", "3,2026-11-02,,1,"));
  await page.getByTestId("load-submit").click();
  await expect(page.getByTestId("load-done")).toBeVisible();

  const rebuild = page.getByTestId("history-rebuild");
  await expect(rebuild).toContainText("will be rebuilt from November 1, 2026");
  await expect(rebuild).toHaveAttribute("data-state", "waiting");

  // The page asks again every few seconds while the rebuild is not done.
  await mock("history-rebuild", { phenomenonId: 1, state: "running", from: "2026-11-01" });
  await expect(rebuild).toContainText("is being rebuilt from November 1, 2026", { timeout: 15_000 });
  await mock("history-rebuild", { phenomenonId: 1, state: "up_to_date" });
  await expect(rebuild).toContainText("The index history is up to date.", { timeout: 15_000 });
});

test("asks for a file before loading", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");

  await page.getByTestId("load-submit").click();

  await expect(page.getByText("Choose a file first.")).toBeVisible();
});

test("downloads the template of the phenomenon and the list of regions", async ({ page }) => {
  await seed(genderViolence);
  await signIn(page, "/reports/load?phenomenon=1");

  const template = page.waitForEvent("download");
  await page.getByTestId("download-template").click();
  const templateFile = await template;
  expect(templateFile.suggestedFilename()).toBe("incident-report-load-1.csv");
  expect(await readFile((await templateFile.path()) ?? "", "utf8")).toBe("regionId,occurredOn,description,victims,weapon\r\n");

  const regions = page.waitForEvent("download");
  await page.getByTestId("download-regions").click();
  const regionsFile = await regions;
  expect(await readFile((await regionsFile.path()) ?? "", "utf8")).toContain("regionId,name,municipalityCode\r\n1,Centro,14039");
});

test("a plain user is told the page needs the analyst role, and has no link to it", async ({ page }) => {
  await mock("roles", { dev: "user" });
  await seed(genderViolence);
  await signIn(page, "/reports/load");

  await expect(page.getByTestId("analyst-required")).toContainText("This page needs the analyst role");
  // The report links are grouped under "Reports": open it, so the link is looked for where it would be.
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Reports" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "File a report" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Load reports" })).toHaveCount(0);
  await expect(page.getByTestId("load-file")).toHaveCount(0);
});
