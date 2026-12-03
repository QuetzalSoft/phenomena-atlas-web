import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

type Category = components["schemas"]["Category"];
type Phenomenon = components["schemas"]["Phenomenon"];
type Definition = components["schemas"]["PhenomenonDefinition"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

async function seedCategories(...names: string[]): Promise<Category[]> {
  return (await mock<{ items: Category[] }>("categories", { items: names.map((name) => ({ name, description: "" })) })).items;
}

async function seed(...items: (Definition & { status?: Phenomenon["status"] })[]): Promise<Phenomenon[]> {
  return (await mock<{ items: Phenomenon[] }>("phenomena", { items })).items;
}

async function signIn(page: Page, path: string, username = "admin") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/realms\/phenomena-atlas\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(username);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(path);
}

const newCategory = (page: Page) => page.getByRole("region", { name: "New category" });
const row = (page: Page, name: string) => page.getByTestId("category-row").filter({ hasText: name });

test.beforeEach(async () => {
  await mock("reset");
});

test("a user is told the page needs the admin role", async ({ page }) => {
  await signIn(page, "/admin/categories", "dev");
  await expect(page.getByTestId("admin-required")).toContainText("Only admins can manage categories");
});

test("an admin creates a category, and a duplicate ignoring case and accents is refused", async ({ page }) => {
  await signIn(page, "/admin/categories");
  await expect(page.getByText("No categories yet.")).toBeVisible();

  await newCategory(page).getByLabel("Name").fill("Violencia");
  await newCategory(page).getByLabel("Description").fill("Violence of any kind.");
  await newCategory(page).getByRole("button", { name: "Create category" }).click();
  await expect(row(page, "Violencia")).toContainText("Violence of any kind.");

  await newCategory(page).getByLabel("Name").fill("violéncia ");
  await newCategory(page).getByRole("button", { name: "Create category" }).click();
  await expect(newCategory(page).getByRole("alert")).toHaveText(/Another category already has that name/);
  await expect(page.getByTestId("category-row")).toHaveCount(1);
});

test("a rename shows on every phenomenon in the category", async ({ page }) => {
  const [violence] = await seedCategories("Violence");
  await seed({ name: "Gender violence", description: "", categoryId: violence!.id, characteristics: [], weightingFunction: { kind: "population" }, status: "published" });
  await signIn(page, "/admin/categories");

  await row(page, "Violence").getByRole("button", { name: "Edit" }).click();
  const editing = page.locator('[data-testid="category-row"][data-editing]');
  await editing.getByLabel("Name").fill("Violencia");
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(row(page, "Violencia")).toBeVisible();

  await page.goto("/admin/phenomena");
  await expect(page.getByTestId("phenomenon-category")).toHaveText("Violencia");
});

test("a category in use cannot be deleted; an unused one can", async ({ page }) => {
  const [violence] = await seedCategories("Violence", "Unused");
  await seed({ name: "Gender violence", description: "", categoryId: violence!.id, characteristics: [], weightingFunction: { kind: "blank" } });
  await signIn(page, "/admin/categories");

  await row(page, "Violence").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("group", { name: "Delete Violence" }).getByRole("button", { name: "Delete" }).click();
  await expect(row(page, "Violence").getByRole("alert")).toHaveText(/A phenomenon belongs to this category/);

  await row(page, "Unused").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("group", { name: "Delete Unused" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("category-row")).toHaveCount(1);
});
