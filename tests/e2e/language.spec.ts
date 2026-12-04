import { expect, test, type Page } from "@playwright/test";

const mockApiUrl = "http://localhost:8100";

async function mock(path: string, body: unknown) {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
}

/** Fills in Keycloak's own login page, which the site redirects to. */
async function logInAtKeycloak(page: Page, username: string, password = username) {
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
}

test.beforeEach(async () => {
  await mock("reset", { seed: [] });
});

test.describe("a visitor whose browser prefers Spanish", () => {
  test.use({ locale: "es-MX" });

  test("sees the interface in Spanish", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("link", { name: "Estado del sistema" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Registrarse" })).toBeVisible();
    await expect(page.getByTestId("language-select")).toHaveValue("es");
  });

  test("chooses English with the dropdown, and it is remembered", async ({ page }) => {
    await page.goto("/");

    await page.getByTestId("language-select").selectOption("en");

    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect((await page.context().cookies()).find((cookie) => cookie.name === "NEXT_LOCALE")?.value).toBe("en");

    await page.reload();
    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("a visitor whose browser prefers English", () => {
  test.use({ locale: "en-US" });

  test("sees the interface in English, and chooses Spanish", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();

    await page.getByTestId("language-select").selectOption("es");

    await expect(page.getByRole("link", { name: "Estado del sistema" })).toBeVisible();
  });
});

test.describe("a signed-in person", () => {
  test.use({ locale: "en-US" });

  test("saves the language in their account, and it wins over the cookie", async ({ page }) => {
    await page.goto("/account");
    await logInAtKeycloak(page, "dev");
    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();

    await page.getByTestId("language-select").selectOption("es");

    await expect(page.getByRole("link", { name: "Estado del sistema" })).toBeVisible();
    // Another browser would have no cookie: the account's language is what the page uses.
    await page.context().clearCookies({ name: "NEXT_LOCALE" });
    await page.reload();
    await expect(page.getByRole("link", { name: "Estado del sistema" })).toBeVisible();
    await expect(page.getByTestId("language-select")).toHaveValue("es");
    // The page put the account's language back in the cookie, for after they sign out.
    await expect
      .poll(async () => (await page.context().cookies()).find((cookie) => cookie.name === "NEXT_LOCALE")?.value)
      .toBe("es");
  });

  test("keeps the language and says so when the account cannot be updated", async ({ page }) => {
    await page.goto("/account");
    await logInAtKeycloak(page, "dev");
    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();
    await mock("locale-failure", { status: 409, code: "account_update_unavailable" });

    await page.getByTestId("language-select").selectOption("es");

    await expect(page.getByText("Your language could not be saved. Try again.")).toBeVisible();
    await expect(page.getByRole("link", { name: "System status" })).toBeVisible();
    await expect(page.getByTestId("language-select")).toHaveValue("en");
  });
});
