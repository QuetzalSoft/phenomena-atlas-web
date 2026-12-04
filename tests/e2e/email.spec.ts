import { expect, test, type Page } from "@playwright/test";
import { linkInMailTo } from "./mailpit";

const mockApiUrl = "http://localhost:8100";

// Keycloak sends these mails to the Mailpit playwright.config.ts starts. Each test signs up
// someone new, since Keycloak keeps the people it has registered for the whole run.

test.beforeEach(async () => {
  const response = await fetch(`${mockApiUrl}/__mock/reset`, { method: "POST", body: JSON.stringify({ seed: [] }) });
  expect(response.ok).toBe(true);
});

/** A username and email nobody has registered yet. */
function newcomer() {
  const username = `newcomer-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  return { username, email: `${username}@example.test`, password: "A-test-password-1" };
}

async function setPassword(page: Page, password: string) {
  await page.getByLabel("New Password").fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Submit" }).click();
}

/**
 * Signs up from the site's header, follows the verification mail and chooses a password. With
 * `verifyEmail` on, Keycloak's registration form asks for no password: it is chosen once the
 * address is verified.
 */
async function signUp(page: Page, person: ReturnType<typeof newcomer>) {
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Username").fill(person.username);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("First name").fill("New");
  await page.getByLabel("Last name").fill("Comer");
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByText("You need to verify your email address to activate your account.")).toBeVisible();

  await page.goto(await linkInMailTo(person.email, "Verify email"));
  await setPassword(page, person.password);
}

test("someone signs up, follows the verification mail and ends up signed in", async ({ page }) => {
  const person = newcomer();

  await signUp(page, person);

  // Back in the web app, signed in with the default role.
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("signed-in-as")).toContainText("New Comer");
  await expect(page.getByTestId("signed-in-as")).toContainText("User");
});

test("someone who forgot their password resets it from the mail and signs in with the new one", async ({ page }) => {
  const person = newcomer();
  await signUp(page, person);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();

  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Forgot Password?" }).click();
  await page.getByLabel("Username or email").fill(person.email);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("You should receive an email shortly with further instructions.")).toBeVisible();
  await page.goto(await linkInMailTo(person.email, "Reset password"));
  await setPassword(page, "A-new-test-password-2");

  await expect(page.getByTestId("signed-in-as")).toContainText("New Comer");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await page.locator("#username").fill(person.username);
  await page.locator("#password").fill("A-new-test-password-2");
  await page.locator("#kc-login").click();
  await expect(page.getByTestId("signed-in-as")).toContainText("New Comer");
});

test("someone changes their email from their profile, and it changes once they follow the link", async ({ page }) => {
  const person = newcomer();
  const newEmail = `${person.username}.moved@example.test`;
  await signUp(page, person);

  await page.goto("/account");
  await page.getByRole("link", { name: "Change email" }).click();
  await page.getByLabel("Email").fill(newEmail);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Confirmation email sent" })).toBeVisible();

  // Nothing changed yet: Keycloak's page leads back to the account, which keeps the old email.
  await page.getByRole("link", { name: /Back to Application/ }).click();
  await expect(page).toHaveURL("/account");
  await expect(page.getByLabel("Email")).toHaveValue(person.email);

  await page.goto(await linkInMailTo(newEmail, "Verify new email"));
  await expect(page.getByRole("heading", { name: "Email updated" })).toBeVisible();

  // Going back refreshes the session, so the app shows the new email at once.
  await page.getByRole("link", { name: /Back to Application/ }).click();
  await expect(page).toHaveURL("/account");
  await expect(page.getByLabel("Email")).toHaveValue(newEmail);

  // And signing in again keeps it.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/account");
  await page.locator("#username").fill(person.username);
  await page.locator("#password").fill(person.password);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL("/account");
  await expect(page.getByLabel("Email")).toHaveValue(newEmail);
});
