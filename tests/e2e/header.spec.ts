import { expect, test, type Locator, type Page } from "@playwright/test";

const mockApiUrl = "http://localhost:8100";

async function mock(path: string, body: unknown = {}) {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
}

/** Signs in through a page that needs it, which brings the person back there. */
async function signIn(page: Page, username: string, path = "/account") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(path);
}

/** Saves Spanish in the account, as the language dropdown does. */
async function chooseSpanish(page: Page) {
  await page.getByTestId("language-select").selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
}

const banner = (page: Page) => page.getByRole("banner");

/** Everything the header shows sits on one line: no visible control starts below another's middle. */
async function expectOneLine(page: Page) {
  const boxes = await banner(page)
    .locator("a, button, select")
    .evaluateAll((elements) =>
      elements
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0)
        .map((box) => ({ top: box.top, bottom: box.bottom })),
    );
  expect(boxes.length).toBeGreaterThan(1);
  const middle = Math.min(...boxes.map((box) => (box.top + box.bottom) / 2));
  for (const box of boxes) {
    expect(box.top).toBeLessThan(middle);
  }
  expect((await banner(page).boundingBox())!.height).toBeLessThan(70);
}

const adminLinks = { en: ["Accounts", "Regions", "Phenomena", "Categories"], es: ["Cuentas", "Regiones", "Fenómenos", "Categorías"] };
const reportLinks = { en: ["File a report", "My reports", "Load reports"], es: ["Presentar un reporte", "Mis reportes", "Cargar reportes"] };

test.beforeEach(async () => {
  await mock("reset");
});

test.describe("at 1280×720", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const locale of ["en", "es"] as const) {
    test(`an admin's header is one line in ${locale === "en" ? "English" : "Spanish"}`, async ({ page }) => {
      await signIn(page, "admin");
      if (locale === "es") {
        await chooseSpanish(page);
      }
      for (const path of ["/account", "/admin/phenomena", "/reports/mine", "/admin/regions"]) {
        await page.goto(path);
        await expectOneLine(page);
      }
      const main = page.getByRole("navigation", { name: locale === "en" ? "Main" : "Principal" });
      await expect(main.getByRole("button", { name: locale === "en" ? "Administration" : "Administración" })).toBeVisible();
      await expect(main.getByRole("button", { name: locale === "en" ? "Reports" : "Reportes" })).toBeVisible();
      await expect(page.getByRole("button", { name: locale === "en" ? "Menu" : "Menú" })).toBeHidden();
    });
  }

  test("Administration opens, closes with Escape, on a click outside and after following a link", async ({ page }) => {
    await signIn(page, "admin");
    const main = page.getByRole("navigation", { name: "Main" });
    const administration = main.getByRole("button", { name: "Administration" });

    // Closed, its links are out of sight and out of the accessibility tree.
    await expect(administration).toHaveAttribute("aria-expanded", "false");
    await expect(main.getByRole("link", { name: "Accounts" })).toHaveCount(0);
    const list = page.locator(`#${await administration.getAttribute("aria-controls")}`);

    await administration.click();
    await expect(administration).toHaveAttribute("aria-expanded", "true");
    await expect(list.getByRole("link")).toHaveText(adminLinks.en);
    await expect(list.getByRole("link", { name: "Regions" })).toHaveAttribute("href", "/admin/regions");

    await page.keyboard.press("Escape");
    await expect(administration).toHaveAttribute("aria-expanded", "false");
    await expect(list.getByRole("link")).toHaveCount(0);
    await expect(administration).toBeFocused();

    await administration.click();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(administration).toHaveAttribute("aria-expanded", "false");

    await administration.click();
    await list.getByRole("link", { name: "Phenomena" }).click();
    await expect(page).toHaveURL("/admin/phenomena");
    await expect(administration).toHaveAttribute("aria-expanded", "false");
    await expect(list.getByRole("link")).toHaveCount(0);
  });

  test("a group marks the current page, and its link keeps aria-current", async ({ page }) => {
    await signIn(page, "admin", "/admin/categories");
    const main = page.getByRole("navigation", { name: "Main" });
    const administration = main.getByRole("button", { name: "Administration" });
    const reports = main.getByRole("button", { name: "Reports" });

    await expect(administration).toHaveAttribute("data-current", "true");
    await expect(reports).not.toHaveAttribute("data-current");
    await administration.click();
    await expect(main.getByRole("link", { name: "Categories" })).toHaveAttribute("aria-current", "page");
    await expect(main.getByRole("link", { name: "Accounts" })).not.toHaveAttribute("aria-current");

    await page.goto("/reports/mine");
    await expect(reports).toHaveAttribute("data-current", "true");
    await expect(administration).not.toHaveAttribute("data-current");
    await reports.click();
    await expect(main.getByRole("link", { name: "My reports" })).toHaveAttribute("aria-current", "page");
  });

  test("Reports follows the same pattern, and opening one group closes the other", async ({ page }) => {
    await signIn(page, "admin");
    const main = page.getByRole("navigation", { name: "Main" });
    const reports = main.getByRole("button", { name: "Reports" });
    const administration = main.getByRole("button", { name: "Administration" });

    await reports.click();
    await expect(reports).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(`#${await reports.getAttribute("aria-controls")}`).getByRole("link")).toHaveText(reportLinks.en);

    await administration.click();
    await expect(administration).toHaveAttribute("aria-expanded", "true");
    await expect(reports).toHaveAttribute("aria-expanded", "false");

    await page.keyboard.press("Escape");
    await expect(administration).toBeFocused();

    await reports.click();
    await main.getByRole("link", { name: "File a report" }).click();
    await expect(page).toHaveURL("/reports/new");
    await expect(reports).toHaveAttribute("aria-expanded", "false");
  });

  test("every link is reached with the keyboard", async ({ page }) => {
    await signIn(page, "admin");
    const main = page.getByRole("navigation", { name: "Main" });
    await page.getByRole("link", { name: "Phenomena Atlas" }).focus();

    await page.keyboard.press("Tab");
    await expect(main.getByRole("link", { name: "System status" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(main.getByRole("button", { name: "Reports" })).toBeFocused();
    await page.keyboard.press("Enter");
    for (const name of reportLinks.en) {
      await page.keyboard.press("Tab");
      await expect(main.getByRole("link", { name })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(main.getByRole("button", { name: "Administration" })).toBeFocused();
    await page.keyboard.press("Enter");
    for (const name of adminLinks.en) {
      await page.keyboard.press("Tab");
      await expect(main.getByRole("link", { name })).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/admin/categories");
  });

  test("a user gets Reports but no Administration", async ({ page }) => {
    await signIn(page, "dev");
    const main = page.getByRole("navigation", { name: "Main" });
    await expectOneLine(page);

    await expect(main.getByRole("button", { name: "Administration" })).toHaveCount(0);
    await main.getByRole("button", { name: "Reports" }).click();
    // A user files and reads their own reports; loading them is for analysts.
    await expect(page.locator("#reports-navigation").getByRole("link")).toHaveText(["File a report", "My reports"]);
  });
});

test.describe("at 390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const menuButton = (page: Page, name = "Menu") => banner(page).getByRole("button", { name });
  const panelOf = async (button: Locator) => button.page().locator(`#${await button.getAttribute("aria-controls")}`);

  test("an admin's header is one line, and the menu lists every link and closes after following one", async ({ page }) => {
    // Spanish is chosen where the dropdown is in sight, then the window narrows.
    await page.setViewportSize({ width: 1280, height: 720 });
    await signIn(page, "admin");
    await chooseSpanish(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectOneLine(page);
    await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();

    const menu = menuButton(page, "Menú");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    const panel = await panelOf(menu);
    const main = panel.getByRole("navigation", { name: "Principal" });
    await expect(main.getByRole("link")).toHaveText(["Estado del sistema", ...reportLinks.es, ...adminLinks.es]);
    await expect(panel.getByTestId("language-select")).toBeVisible();
    await expect(panel.getByTestId("signed-in-as")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();

    await main.getByRole("link", { name: "Regiones" }).click();
    await expect(page).toHaveURL("/admin/regions");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
  });

  test("the menu closes with Escape and on a click outside", async ({ page }) => {
    await signIn(page, "dev");
    const menu = menuButton(page);
    const panel = await panelOf(menu);

    await menu.click();
    await expect(panel.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["System status", "File a report", "My reports"]);
    await expect(panel.getByRole("button", { name: "Administration" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(menu).toBeFocused();

    await menu.click();
    await expect(panel).toBeVisible();
    // The panel covers the top of the page; the bottom of the window is outside it.
    await page.mouse.click(195, 830);
    await expect(panel).toBeHidden();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  });
});

test.describe("the bell", () => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    test(`is shown signed in and not signed out, at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/dashboard");
      await expect(banner(page).getByRole("link", { name: "Notifications" })).toHaveCount(0);
      await expect(banner(page).getByRole("button", { name: "Menu" })).toHaveCount(0);

      await signIn(page, "dev");
      const bell = banner(page).getByRole("link", { name: "Notifications" });
      await expect(bell).toBeVisible();
      await expect(bell).toHaveAttribute("title", "Notifications");
      await expect(bell).toHaveAttribute("href", "/notifications");
      await bell.click();
      await expect(page).toHaveURL("/notifications");
    });
  }

  test("is named in the account's language", async ({ page }) => {
    await signIn(page, "dev");
    await chooseSpanish(page);
    await expect(banner(page).getByRole("link", { name: "Notificaciones" })).toHaveAttribute("title", "Notificaciones");
  });
});
