import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

type Phenomenon = components["schemas"]["Phenomenon"];
type Definition = components["schemas"]["PhenomenonDefinition"];
type Category = components["schemas"]["Category"];
type RegionIndex = components["schemas"]["RegionIndex"];

const mockApiUrl = "http://localhost:8100";

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

async function seed(...items: (Definition & Partial<Pick<Phenomenon, "status" | "indexColorStops" | "indexLevels">>)[]): Promise<Phenomenon[]> {
  return (await mock<{ items: Phenomenon[] }>("phenomena", { items })).items;
}

async function seedCategories(...names: string[]): Promise<Category[]> {
  return (await mock<{ items: Category[] }>("categories", { items: names.map((name) => ({ name, description: "" })) })).items;
}

const computeIndex = (phenomenonId: number, regions: RegionIndex[]) => mock("indexes", { phenomenonId, regions });

const definition = (name: string, categoryId: number, description = ""): Definition => ({
  name,
  description,
  categoryId,
  characteristics: [],
  weightingFunction: { kind: "aggregate", function: "count" },
});

// The mock's regions, as boxes from 20.6° N to 20.7° N: Zapopan centro (3) from 103.5° W to
// 103.4° W, Centro (1) to 103.35° W, Oblatos (2) to 103.3° W.
const centres = { centro: [-103.375, 20.65], oblatos: [-103.325, 20.65], zapopan: [-103.45, 20.65] } as const;

const legend = (page: Page) => page.getByTestId("index-legend");

async function waitForMap(page: Page) {
  await page.waitForFunction(() => {
    const map = window.__atlasMap;
    // A region spanning tiles comes back once per tile.
    return !!map && map.loaded() && !map.isMoving() && new Set(map.queryRenderedFeatures({ layers: ["index-fill"] }).map((feature) => feature.properties.id)).size === 3;
  });
}

/** The colour painted at a longitude and latitude, read from a screenshot as people see it. */
async function colourAt(page: Page, [lng, lat]: readonly [number, number]): Promise<[number, number, number]> {
  const point = await page.evaluate(([x, y]) => window.__atlasMap!.project([x!, y!]), [lng, lat]);
  const canvas = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const png = await page.screenshot({ clip: { x: canvas.x + point.x - 2, y: canvas.y + point.y - 2, width: 5, height: 5 } });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const context = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d")!;
    context.drawImage(image, 0, 0);
    // The middle pixel, scaled with the device pixel ratio.
    const { data } = context.getImageData(Math.floor(image.width / 2), Math.floor(image.height / 2), 1, 1);
    return [data[0]!, data[1]!, data[2]!] as [number, number, number];
  }, png.toString("base64"));
}

/** A fill colour at 85 % over the blank basemap, as the map composes it. */
function over(hex: string): [number, number, number] {
  const basemap = [0xee, 0xf0, 0xf3];
  return [1, 3, 5].map((start, channel) => Math.round(0.85 * parseInt(hex.slice(start, start + 2), 16) + 0.15 * basemap[channel]!)) as [number, number, number];
}

function expectColour(actual: [number, number, number], expected: [number, number, number]) {
  for (const [channel, value] of actual.entries()) {
    expect(Math.abs(value - expected[channel]!), `channel ${channel} of ${actual.join(",")} against ${expected.join(",")}`).toBeLessThanOrEqual(6);
  }
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.beforeEach(async () => {
  await mock("reset");
});

test("anyone sees the regions painted by the first phenomenon's last index, green to red through its stops", async ({ page }) => {
  const [violence, water] = await seedCategories("Violence", "Water");
  const [gender] = await seed(
    { ...definition("Gender violence", violence!.id, "Reports of gender violence per thousand inhabitants."), status: "published", indexColorStops: [0, 5, 10] },
    { ...definition("Robbery", violence!.id), status: "published", indexColorStops: [100, 50] },
    { ...definition("Contaminated water", water!.id), status: "published" },
    { ...definition("Not ready", violence!.id) },
  );
  // Centro is beyond the reddest stop, Oblatos halfway to the middle one, Zapopan has no index.
  await computeIndex(gender!.id, [
    { regionId: 1, value: 14 },
    { regionId: 2, value: 2.5 },
    { regionId: 3, value: null },
  ]);

  await page.goto("/");
  await waitForMap(page);
  await expect(page.getByTestId("map-category")).toHaveValue(String(violence!.id));
  await expect(page.getByTestId("map-category").getByRole("option")).toHaveText(["Violence", "Water"]);
  await expect(page.getByRole("radio", { name: "Gender violence" })).toBeChecked();
  await expect(page.getByTestId("map-phenomena").getByRole("radio")).toHaveCount(2);
  await expect(page.getByText("Reports of gender violence per thousand inhabitants.")).toBeVisible();

  await expect(legend(page).getByRole("heading")).toHaveText("Gender violence");
  await expect(legend(page).getByRole("listitem")).toHaveText(["0", "5", "10"]);
  await expect(legend(page)).toContainText("No index");
  await expect(legend(page)).toContainText("Updated 1 Dec 2026");

  expectColour(await colourAt(page, centres.centro), over("#961822"));
  expectColour(await colourAt(page, centres.oblatos), over("#e3c24a"));
  // Hatched grey: no hue, never a ramp colour.
  const [r, g, b] = await colourAt(page, centres.zapopan);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(16);
  expect(g).toBeLessThan(215);

  await page.screenshot({ path: "test-results/screens/home-map.png" });
});

test("hovering a region tells its name, municipality and index", async ({ page }) => {
  const [violence] = await seedCategories("Violence");
  const [gender] = await seed({ ...definition("Gender violence", violence!.id), status: "published", indexColorStops: [0, 5, 10] });
  await computeIndex(gender!.id, [
    { regionId: 1, value: 1250.4 },
    { regionId: 2, value: 0.021345 },
    { regionId: 3, value: null },
  ]);
  await page.goto("/");
  await waitForMap(page);

  const hover = async ([lng, lat]: readonly [number, number]) => {
    const point = await page.evaluate(([x, y]) => window.__atlasMap!.project([x!, y!]), [lng, lat]);
    const canvas = (await page.locator(".maplibregl-canvas").boundingBox())!;
    await page.mouse.move(canvas.x + point.x, canvas.y + point.y);
  };
  const tooltip = page.getByTestId("region-tooltip");

  await hover(centres.centro);
  await expect(tooltip).toContainText("Centro");
  await expect(tooltip).toContainText("Guadalajara");
  await expect(tooltip).toContainText("Index 1,250");
  await page.screenshot({ path: "test-results/screens/home-map-tooltip.png" });

  await hover(centres.oblatos);
  await expect(tooltip).toContainText("Index 0.0213");

  await hover(centres.zapopan);
  await expect(tooltip).toContainText("Zapopan centro");
  await expect(tooltip).toContainText("No index");
});

test("a phenomenon whose higher index is better paints its highest values green", async ({ page }) => {
  const [water] = await seedCategories("Water");
  const [drinkable] = await seed({ ...definition("Drinkable samples", water!.id), status: "published", indexColorStops: [100, 50] });
  await computeIndex(drinkable!.id, [
    { regionId: 1, value: 100 },
    { regionId: 2, value: 20 },
    { regionId: 3, value: 75 },
  ]);
  await page.goto("/");
  await waitForMap(page);
  await expect(legend(page).getByRole("listitem")).toHaveText(["100", "50"]);
  expectColour(await colourAt(page, centres.centro), over("#b6ec8a"));
  expectColour(await colourAt(page, centres.oblatos), over("#961822"));
  expectColour(await colourAt(page, centres.zapopan), over("#ec953e"));
});

test("choosing a category and a layer is kept in the URL, and a layer with no index says so", async ({ page }) => {
  const [violence, water] = await seedCategories("Violence", "Water");
  const [gender, robbery, contaminated] = await seed(
    { ...definition("Gender violence", violence!.id), status: "published" },
    { ...definition("Robbery", violence!.id), status: "published" },
    { ...definition("Contaminated water", water!.id), status: "published" },
  );
  await computeIndex(gender!.id, [{ regionId: 1, value: 3 }]);
  await computeIndex(contaminated!.id, [{ regionId: 1, value: 1 }]);

  await page.goto("/");
  await waitForMap(page);
  await page.getByRole("radio", { name: "Robbery" }).check();
  await expect(page).toHaveURL(`/?category=${violence!.id}&phenomenon=${robbery!.id}`);
  await expect(legend(page).getByRole("heading")).toHaveText("Robbery");
  await expect(legend(page).getByRole("status")).toHaveText("The index has not been computed yet.");
  const [r, g, b] = await colourAt(page, centres.centro);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(16);

  await page.getByTestId("map-category").selectOption({ label: "Water" });
  await expect(page.getByRole("radio", { name: "Contaminated water" })).toBeChecked();
  await expect(page).toHaveURL(`/?category=${water!.id}`);

  await page.goto(`/?phenomenon=${robbery!.id}`);
  await waitForMap(page);
  await expect(page.getByTestId("map-category")).toHaveValue(String(violence!.id));
  await expect(page.getByRole("radio", { name: "Robbery" })).toBeChecked();
});

test("a published phenomenon saved before colour scales existed shows its regions grey and says why", async ({ page }) => {
  const [violence] = await seedCategories("Violence");
  const [old] = await seed({ ...definition("Gender violence", violence!.id), status: "published", indexColorStops: null });
  await computeIndex(old!.id, [{ regionId: 1, value: 3 }]);
  await page.goto("/");
  await waitForMap(page);
  await expect(legend(page).getByRole("status")).toHaveText("This map has no colour scale yet.");
  await expect(legend(page).getByRole("listitem")).toHaveCount(0);
});

test("with nothing published the regions still show, and the page says what is missing", async ({ page }) => {
  await seed({ ...definition("Draft only", (await seedCategories("Violence"))[0]!.id) });
  await page.goto("/");
  await waitForMap(page);
  await expect(page.getByText("No phenomenon is published yet.")).toBeVisible();
  await expect(legend(page)).toHaveCount(0);
});

test("on a phone the map, its picker and legend fit the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const [violence] = await seedCategories("Violence");
  const [gender] = await seed(
    { ...definition("Gender violence", violence!.id, "Reports of gender violence per thousand inhabitants."), status: "published", indexColorStops: [0, 2.5, 5, 7.5, 10] },
    { ...definition("Robbery", violence!.id), status: "published" },
  );
  await computeIndex(gender!.id, [
    { regionId: 1, value: 9 },
    { regionId: 2, value: 4 },
    { regionId: 3, value: null },
  ]);
  await page.goto("/");
  await waitForMap(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: "test-results/screens/home-map-phone.png", fullPage: true });
});

test.describe("going back in time", () => {
  const slider = (page: Page) => page.getByRole("slider", { name: "Moment shown" });
  const moment = (page: Page) => page.getByTestId("index-history-moment");

  /** Gender violence with stops 0, 5, 10: Centro is 0 on 29 Nov, 5 on 30 Nov, and 14 now. */
  async function withHistory() {
    const [violence] = await seedCategories("Violence");
    const [gender] = await seed({ ...definition("Gender violence", violence!.id), status: "published", indexColorStops: [0, 5, 10] });
    const regions = (centro: number) => [
      { regionId: 1, value: centro },
      { regionId: 2, value: 2.5 },
      { regionId: 3, value: null },
    ];
    const { items } = await mock<{ items: { snapshotId: number }[] }>("index-history", {
      phenomenonId: gender!.id,
      snapshots: [
        { computedAt: "2026-11-29T18:00:00Z", regions: regions(0) },
        { computedAt: "2026-11-30T18:00:00Z", regions: regions(5) },
        // The current computation is in the history too; the slider shows it as now.
        { computedAt: "2026-12-01T14:05:00Z", regions: regions(14) },
      ],
    });
    await computeIndex(gender!.id, regions(14));
    return { gender: gender!, snapshots: items.map((item) => item.snapshotId) };
  }

  test("the slider under the map goes back through past computations, painted with the current stops", async ({ page }) => {
    const { gender, snapshots } = await withHistory();
    await page.goto("/");
    await waitForMap(page);

    // Two past computations and now.
    await expect(slider(page)).toHaveAttribute("max", "2");
    await expect(slider(page)).toHaveValue("2");
    await expect(moment(page)).toContainText("Now");
    await expect(moment(page)).toContainText("1 Dec 2026");
    await expect(page.getByTestId("index-history")).toContainText("Since 28 Nov 2026");
    await expect(page.getByRole("button", { name: "Back to now" })).toBeDisabled();
    expectColour(await colourAt(page, centres.centro), over("#961822"));

    await slider(page).fill("0");
    await expect(page).toHaveURL(`/?category=${gender.categoryId}&phenomenon=${gender.id}&at=${snapshots[0]}`);
    await expect(moment(page)).toContainText("Past");
    await expect(moment(page)).toContainText("29 Nov 2026");
    await expect(legend(page)).toContainText("As computed on 29 Nov 2026");
    await waitForMap(page);
    await expect.poll(async () => (await colourAt(page, centres.centro)).join()).toBe(over("#b6ec8a").join());
    await page.screenshot({ path: "test-results/screens/home-map-history.png", fullPage: true });

    // The keyboard steps one computation at a time.
    await slider(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(moment(page)).toContainText("30 Nov 2026");
    await waitForMap(page);
    await expect.poll(async () => (await colourAt(page, centres.centro)).join()).toBe(over("#ec953e").join());

    await page.getByRole("button", { name: "Back to now" }).click();
    await expect(page).toHaveURL(`/?category=${gender.categoryId}&phenomenon=${gender.id}`);
    await expect(legend(page)).toContainText("Updated 1 Dec 2026");
    await expect.poll(async () => (await colourAt(page, centres.centro)).join()).toBe(over("#961822").join());
  });

  test("play goes through every computation and stops at now", async ({ page }) => {
    await withHistory();
    await page.goto("/");
    await waitForMap(page);

    await page.getByRole("button", { name: "Play the history" }).click();
    await expect(moment(page)).toContainText("29 Nov 2026");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(moment(page)).toContainText("30 Nov 2026");
    await expect(moment(page)).toContainText("Now");
    await expect(page.getByRole("button", { name: "Play the history" })).toBeVisible();
    await expect(slider(page)).toHaveValue("2");
  });

  test("a link to a past moment opens on it, and one that is gone opens on now", async ({ page }) => {
    const { gender, snapshots } = await withHistory();
    await page.goto(`/?phenomenon=${gender.id}&at=${snapshots[1]}`);
    await waitForMap(page);
    await expect(slider(page)).toHaveValue("1");
    await expect(legend(page)).toContainText("As computed on 30 Nov 2026");

    await page.goto(`/?phenomenon=${gender.id}&at=999`);
    await waitForMap(page);
    await expect(page).toHaveURL(`/?phenomenon=${gender.id}`);
    await expect(slider(page)).toHaveValue("2");
    await expect(legend(page)).toContainText("Updated 1 Dec 2026");
  });

  test("choosing another phenomenon goes back to now", async ({ page }) => {
    const { gender, snapshots } = await withHistory();
    await seed({ ...definition("Robbery", gender.categoryId!), status: "published", indexColorStops: [0, 10] });
    await page.goto(`/?phenomenon=${gender.id}&at=${snapshots[0]}`);
    await waitForMap(page);
    await page.getByRole("radio", { name: "Robbery" }).check();
    await expect(page).not.toHaveURL(/at=/);
    // Robbery has no past computations, so no slider.
    await expect(page.getByTestId("index-history")).toHaveCount(0);
  });

  test("on a phone the slider fits the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withHistory();
    await page.goto("/");
    await waitForMap(page);
    await expect(slider(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: "test-results/screens/home-map-history-phone.png", fullPage: true });
  });
});

test.describe("choosing a region", () => {
  const card = (page: Page) => page.getByTestId("region-card");

  async function click(page: Page, [lng, lat]: readonly [number, number]) {
    const point = await page.evaluate(([x, y]) => window.__atlasMap!.project([x!, y!]), [lng, lat]);
    const canvas = (await page.locator(".maplibregl-canvas").boundingBox())!;
    await page.mouse.click(canvas.x + point.x, canvas.y + point.y);
  }

  const levels: Phenomenon["indexLevels"] = [
    { name: "bajo", recommendation: "Mantente informada.", contacts: [] },
    { name: "medio", recommendation: "Evita caminar sola de noche.", contacts: [] },
    {
      name: "alto",
      recommendation: "Si necesitas ayuda, llama al 911.",
      contacts: [
        { label: "Emergencias", channel: "phone", number: "911" },
        { label: "Línea Mujeres", channel: "whatsapp", number: "+52 33 5164 4440" },
      ],
    },
  ];

  /** Centro is 5 on 30 Nov and 14 now; Oblatos stays at 2.5; Zapopan has no index. */
  async function withLevels(indexLevels: Phenomenon["indexLevels"] = levels) {
    const [violence] = await seedCategories("Violence");
    const [gender] = await seed({ ...definition("Gender violence", violence!.id), status: "published", indexColorStops: [0, 5, 10], indexLevels });
    const regions = (centro: number) => [
      { regionId: 1, value: centro },
      { regionId: 2, value: 2.5 },
      { regionId: 3, value: null },
    ];
    await mock("index-history", {
      phenomenonId: gender!.id,
      snapshots: [
        { computedAt: "2026-11-29T18:00:00Z", regions: regions(0) },
        { computedAt: "2026-11-30T18:00:00Z", regions: regions(5) },
        { computedAt: "2026-12-01T14:05:00Z", regions: regions(14) },
      ],
    });
    await computeIndex(gender!.id, regions(14));
  }

  test("tells its level, whether the risk went up, what to do and whom to call", async ({ page }) => {
    await withLevels();
    await page.goto("/");
    await waitForMap(page);

    await click(page, centres.centro);
    await expect(card(page).getByRole("heading")).toHaveText("Centro");
    await expect(card(page)).toContainText("Guadalajara");
    await expect(card(page).getByTestId("region-trend")).toHaveText("↑The risk went up since 30 Nov 2026");
    await expect(card(page).getByTestId("region-level")).toHaveText("Current level: alto · 1 Dec 2026");
    await expect(card(page)).toContainText("Si necesitas ayuda, llama al 911.");
    await expect(card(page).getByRole("link", { name: /Emergencias/ })).toHaveAttribute("href", "tel:911");
    await expect(card(page).getByRole("link", { name: /Línea Mujeres/ })).toHaveAttribute("href", "https://wa.me/523351644440");
    await page.screenshot({ path: "test-results/screens/home-map-region-card.png" });

    await click(page, centres.oblatos);
    await expect(card(page).getByRole("heading")).toHaveText("Oblatos");
    await expect(card(page).getByTestId("region-trend")).toHaveText("→The risk has not changed since 30 Nov 2026");
    await expect(card(page).getByTestId("region-level")).toContainText("Current level: bajo");
    await expect(card(page).getByRole("link")).toHaveCount(0);

    await click(page, centres.zapopan);
    await expect(card(page)).toContainText("This region has no index on 1 Dec 2026, so there is no level to show.");

    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
  });

  test("going back in time shows the level of that moment against the one before", async ({ page }) => {
    await withLevels();
    await page.goto("/");
    await waitForMap(page);
    await click(page, centres.centro);

    await page.getByRole("slider", { name: "Moment shown" }).fill("1");
    await expect(card(page).getByTestId("region-level")).toHaveText("Current level: medio · 30 Nov 2026");
    await expect(card(page).getByTestId("region-trend")).toHaveText("↑The risk went up since 29 Nov 2026");

    // The first computation has none before it.
    await page.getByRole("slider", { name: "Moment shown" }).fill("0");
    await expect(card(page).getByTestId("region-level")).toHaveText("Current level: bajo · 29 Nov 2026");
    await expect(card(page).getByTestId("region-trend")).toHaveCount(0);
  });

  test("a phenomenon without levels shows the index and no recommendation", async ({ page }) => {
    await withLevels(null);
    await page.goto("/");
    await waitForMap(page);
    await click(page, centres.centro);
    await expect(card(page).getByTestId("region-level")).toHaveText("Index 14 · 1 Dec 2026");
    await expect(card(page).getByTestId("region-trend")).toContainText("The risk went up");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(card(page)).toHaveCount(0);
  });

  test("on a phone the card fits the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withLevels();
    await page.goto("/");
    await waitForMap(page);
    await click(page, centres.centro);
    await expect(card(page)).toBeVisible();
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: "test-results/screens/home-map-region-card-phone.png" });
  });
});
