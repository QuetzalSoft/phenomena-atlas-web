import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

// The SRS's adaptability requirement (NFR4): the interface works from 360 px wide, on phones,
// tablets and desktops. Other specs check their own page at one phone width; this one walks
// every page at the narrowest phone the SRS names and at both tablet orientations. No page
// scrolls sideways, and the controls a person needs there are on the screen.
// Screenshots land in test-results/screens/responsive for review.

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];

const mockApiUrl = "http://localhost:8100";

const viewports = {
  "phone-360": { width: 360, height: 740 },
  "tablet-portrait": { width: 768, height: 1024 },
  "tablet-landscape": { width: 1024, height: 768 },
} as const;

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

async function expectToFit(page: Page, name: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/screens/responsive/${name}.png`, fullPage: true, animations: "disabled" });
}

/** Wholly inside the width of the screen, so nothing of it is cut off at either side. */
async function expectWithinWidth(page: Page, name: string, locator: ReturnType<Page["locator"]>) {
  await expect(locator, name).toBeVisible();
  const box = (await locator.boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(box.x, `${name} starts on the screen`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${name} ends on the screen`).toBeLessThanOrEqual(width + 0.5);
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
  await mock("roles", { dev: "analyst" });
  const [violence] = (await mock<{ items: Category[] }>("categories", { items: [{ name: "Violence", description: "" }] })).items;
  [phenomenon] = (
    await mock<{ items: Phenomenon[] }>("phenomena", {
      items: [
        {
          name: "Gender violence",
          description: "Reports of gender violence per thousand inhabitants.",
          categoryId: violence!.id,
          characteristics: [{ type: "number", key: "victims", label: "Victims", required: true, retired: false, integer: true, minimum: 1 }],
          weightingFunction: { kind: "aggregate", function: "count" },
          status: "published",
          indexColorStops: [0, 5, 10],
        },
      ],
    })
  ).items as [Phenomenon];
  await mock("indexes", { phenomenonId: phenomenon.id, regions: [{ regionId: 1, value: 7 }] });
  await mock("index-history", {
    phenomenonId: phenomenon.id,
    snapshots: [
      { computedAt: "2026-11-30T18:00:00Z", regions: [{ regionId: 1, value: 5 }] },
      { computedAt: "2026-12-01T14:05:00Z", regions: [{ regionId: 1, value: 7 }] },
    ],
  });
});

for (const [name, viewport] of Object.entries(viewports)) {
  test.describe(name, () => {
    test.use({ viewport });

    test("the map, its legend and the time bar fit", async ({ page }) => {
      await page.goto("/");
      await waitForMap(page, "index-fill");
      await expectWithinWidth(page, "map", page.locator(".maplibregl-canvas"));
      await expectWithinWidth(page, "legend", page.getByTestId("index-legend"));
      await expectWithinWidth(page, "time bar", page.getByRole("slider", { name: "Moment shown" }));
      await expectWithinWidth(page, "play", page.getByRole("button", { name: "Play the history" }));
      await expectToFit(page, `${name}-home`);

      // A visitor's language and sign-in buttons stay on one row, none of them left alone below.
      const banner = page.getByRole("banner");
      // Compared by their middles: the controls differ in height from one platform's fonts to another's.
      const boxes = await Promise.all(
        [banner.getByTestId("language-select"), banner.getByRole("link", { name: "Sign in" }), banner.getByRole("link", { name: "Sign up" })].map(
          async (control) => (await control.boundingBox())!,
        ),
      );
      const middles = boxes.map((box) => box.y + box.height / 2);
      const shortest = Math.min(...boxes.map((box) => box.height));
      expect(Math.max(...middles) - Math.min(...middles), "the visitor's header controls share a row").toBeLessThan(shortest / 2);

      await page.goto("/dashboard");
      await expectToFit(page, `${name}-dashboard`);
    });

    test("a person's pages fit", async ({ page }) => {
      await signIn(page, "/reports/new", "dev");
      await page.getByTestId("phenomenon-select").selectOption({ label: "Gender violence" });
      await expectWithinWidth(page, "submit report", page.getByRole("button", { name: "File report" }));
      await expectToFit(page, `${name}-report-new`);

      for (const path of ["/reports/mine", "/reports/load", "/notifications", "/account"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectToFit(page, `${name}-${path.slice(1).replaceAll("/", "-")}`);
      }
    });

    test("the admin's pages fit", async ({ page }) => {
      await signIn(page, "/admin/accounts", "admin");
      await page.waitForLoadState("networkidle");
      await expectToFit(page, `${name}-admin-accounts`);

      for (const path of ["/admin/categories", "/admin/phenomena", `/admin/phenomena/${phenomenon.id}`, "/admin/regions/history"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectToFit(page, `${name}-${path.slice(1).replaceAll("/", "-")}`);
      }

      await page.goto("/admin/regions");
      await waitForMap(page, "regions-fill");
      await expectToFit(page, `${name}-admin-regions`);
    });
  });
}
