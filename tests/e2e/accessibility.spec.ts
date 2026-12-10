import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

// WCAG 2.1 AA on every page of the interface, as the SRS asks (NFR3), checked by axe-core
// in each language. Keycloak's own sign-in pages are not part of this product and are left
// out. Each page is checked once it has loaded its data, in the state a person first sees.

type Phenomenon = components["schemas"]["Phenomenon"];
type Definition = components["schemas"]["PhenomenonDefinition"];
type Category = components["schemas"]["Category"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

async function signIn(page: Page, path: string, username: string) {
  await page.goto(path);
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(path);
}

/** The violations axe finds, one line each with where they are, so a failure reads on its own. */
async function violations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id} (${violation.impact}): ${node.target.join(" ")} - ${node.failureSummary?.replaceAll("\n", " ")}`),
  );
}

async function waitForMap(page: Page, layer: string) {
  await page.waitForFunction((name) => {
    const map = window.__atlasMap;
    return !!map && map.loaded() && !map.isMoving() && map.queryRenderedFeatures({ layers: [name] }).length > 0;
  }, layer);
}

let phenomenon: Phenomenon;

test.beforeEach(async () => {
  await mock("reset");
  // The test Keycloak has only dev and admin: dev is an analyst here, so that the analyst's
  // pages are reachable too.
  await mock("roles", { dev: "analyst" });
  const [violence] = (await mock<{ items: Category[] }>("categories", { items: [{ name: "Violence", description: "" }] })).items;
  const definition: Definition = {
    name: "Gender violence",
    description: "Reports of gender violence per thousand inhabitants.",
    categoryId: violence!.id,
    characteristics: [
      { type: "number", key: "victims", label: "Victims", required: true, retired: false, integer: true, minimum: 1 },
      { type: "boolean", key: "weapon", label: "Weapon", required: false, retired: false },
    ],
    weightingFunction: { kind: "aggregate", function: "count" },
  };
  [phenomenon] = (await mock<{ items: Phenomenon[] }>("phenomena", { items: [{ ...definition, status: "published", indexColorStops: [0, 5, 10] }] })).items as [Phenomenon];
  await mock("indexes", {
    phenomenonId: phenomenon.id,
    regions: [
      { regionId: 1, value: 14 },
      { regionId: 2, value: 2.5 },
      { regionId: 3, value: null },
    ],
  });
  await mock("index-history", {
    phenomenonId: phenomenon.id,
    snapshots: [
      { computedAt: "2026-11-30T18:00:00Z", regions: [{ regionId: 1, value: 5 }] },
      { computedAt: "2026-12-01T14:05:00Z", regions: [{ regionId: 1, value: 14 }] },
    ],
  });
});

for (const language of ["English", "Español"] as const) {
  test.describe(`in ${language}`, () => {
    test.use({ locale: language === "English" ? "en-GB" : "es-MX" });

    test("the public pages have no WCAG 2.1 AA violations", async ({ page }) => {
      await page.goto("/");
      await waitForMap(page, "index-fill");
      expect(await violations(page), "home map").toEqual([]);

      await page.goto("/dashboard");
      await expect(page.getByTestId("browser-health-status")).not.toBeEmpty();
      expect(await violations(page), "dashboard").toEqual([]);

      await page.goto("/unsubscribe?token=not-a-token");
      await expect(page.getByRole("main")).toBeVisible();
      expect(await violations(page), "unsubscribe").toEqual([]);
    });

    test("a signed-in person's pages have no WCAG 2.1 AA violations", async ({ page }) => {
      await signIn(page, "/account", "dev");
      await expect(page.getByRole("main")).toBeVisible();
      expect(await violations(page), "account").toEqual([]);

      for (const path of ["/reports/new", "/reports/mine", "/reports/load", "/notifications"]) {
        await page.goto(path);
        await expect(page.getByRole("main")).toBeVisible();
        await page.waitForLoadState("networkidle");
        expect(await violations(page), path).toEqual([]);
      }
    });

    test("the admin's pages have no WCAG 2.1 AA violations", async ({ page }) => {
      await signIn(page, "/admin/accounts", "admin");
      await page.waitForLoadState("networkidle");
      expect(await violations(page), "accounts").toEqual([]);

      for (const path of ["/admin/categories", "/admin/phenomena", `/admin/phenomena/${phenomenon.id}`, "/admin/regions/history"]) {
        await page.goto(path);
        await expect(page.getByRole("main")).toBeVisible();
        await page.waitForLoadState("networkidle");
        expect(await violations(page), path).toEqual([]);
      }

      await page.goto("/admin/regions");
      await waitForMap(page, "regions-fill");
      expect(await violations(page), "regions").toEqual([]);
    });
  });
}
