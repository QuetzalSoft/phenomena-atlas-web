import { expect, test, type Page } from "@playwright/test";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";

// The SRS's performance requirement (NFR5): the map shows in under 3 seconds on a 4G
// connection, and the time bar recolours it in under 500 ms per step. Measured in the browser,
// on the production build, from a cold cache, over an emulated 4G connection. The basemap is
// blank here, so its tiles are not part of the measure; the regions and the index are.

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];

const mockApiUrl = "http://localhost:8100";

/** A 4G connection as Chrome's DevTools emulates it ("Fast 4G"). */
const fourG = { offline: false, latency: 165, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 };

async function mock<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`${mockApiUrl}/__mock/${path}`, { method: "POST", body: JSON.stringify(body) });
  expect(response.ok).toBe(true);
  return (await response.json()) as T;
}

async function onFourG(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", fourG);
}

/**
 * Waits for the first frame in which the map is still and paints Centro with `value`, and
 * gives the milliseconds from the start of the navigation, or from the last key pressed.
 */
async function paintedAfter(page: Page, value: number, since: "navigation" | "keydown", timeout = 15_000): Promise<number> {
  const handle = await page.waitForFunction(
    ([expected, from]) => {
      const map = window.__atlasMap;
      if (!map || !map.loaded() || map.isMoving()) {
        return false;
      }
      const features = map.queryRenderedFeatures({ layers: ["index-fill"] });
      // A region spanning tiles comes back once per tile.
      if (new Set(features.map((feature) => feature.properties.id)).size < 3) {
        return false;
      }
      if (features.find((feature) => feature.properties.id === 1)?.properties.value !== expected) {
        return false;
      }
      return from === "keydown" ? performance.now() - window.__keyDownAt! : performance.now();
    },
    [value, since] as const,
    { polling: "raf", timeout },
  );
  return Math.round((await handle.jsonValue()) as number);
}

/** Centro's value in each of the past computations, oldest first, then now. */
const centro = [1, 3, 5, 7, 9, 11, 13, 15, 17];

let gender: Phenomenon;
let snapshots: number[];

test.beforeEach(async () => {
  await mock("reset");
  const [violence] = (await mock<{ items: Category[] }>("categories", { items: [{ name: "Violence", description: "" }] })).items;
  [gender] = (
    await mock<{ items: Phenomenon[] }>("phenomena", {
      items: [
        {
          name: "Gender violence",
          description: "",
          categoryId: violence!.id,
          characteristics: [],
          weightingFunction: { kind: "aggregate", function: "count" },
          status: "published",
          indexColorStops: [0, 10, 20],
        },
      ],
    })
  ).items as [Phenomenon];
  const regions = (value: number) => [
    { regionId: 1, value },
    { regionId: 2, value: 2 },
    { regionId: 3, value: null },
  ];
  const { items } = await mock<{ items: { snapshotId: number }[] }>("index-history", {
    phenomenonId: gender.id,
    snapshots: centro.map((value, day) => ({ computedAt: `2026-11-${String(20 + day).padStart(2, "0")}T18:00:00Z`, regions: regions(value) })),
  });
  snapshots = items.map((item) => item.snapshotId);
  await mock("indexes", { phenomenonId: gender.id, regions: regions(centro.at(-1)!) });
});

test("the map shows the index in under 3 seconds on 4G", async ({ page }) => {
  await onFourG(page);
  await page.goto("/", { waitUntil: "commit" });
  const shownAfter = await paintedAfter(page, centro.at(-1)!, "navigation");
  test.info().annotations.push({ type: "map shown after (ms)", description: String(shownAfter) });
  expect(shownAfter).toBeLessThan(3000);
});

test("each step of the time bar recolours the map in under 500 ms on 4G", async ({ page }) => {
  await page.goto(`/?phenomenon=${gender.id}&at=${snapshots[0]}`);
  await paintedAfter(page, centro[0]!, "navigation");
  await onFourG(page);
  await page.getByRole("slider", { name: "Moment shown" }).focus();
  await page.evaluate(() => {
    document.addEventListener("keydown", () => (window.__keyDownAt = performance.now()), { capture: true });
  });

  const steps: number[] = [];
  for (const expected of centro.slice(1)) {
    await page.keyboard.press("ArrowRight");
    steps.push(await paintedAfter(page, expected, "keydown", 5_000));
  }
  test.info().annotations.push({ type: "steps (ms)", description: steps.join(", ") });
  expect(Math.max(...steps)).toBeLessThan(500);
});

declare global {
  interface Window {
    __keyDownAt?: number;
  }
}
