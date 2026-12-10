import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceViewInUrl, roundView } from "./map-view";

describe("roundView", () => {
  it("keeps about a metre of position and two decimals of zoom", () => {
    expect(roundView({ longitude: -103.349612345, latitude: 20.676712345, zoom: 11.23456 })).toEqual({ lng: -103.34961, lat: 20.67671, zoom: 11.23 });
  });
});

describe("replaceViewInUrl", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function browserAt(href: string) {
    const replaced: string[] = [];
    vi.stubGlobal("window", {
      location: { href },
      history: { state: { key: 1 }, replaceState: (_: unknown, __: string, url: URL) => replaced.push(url.toString()) },
    });
    return replaced;
  }

  it("writes the rounded view into the URL and keeps its other parameters", () => {
    const replaced = browserAt("https://atlas.test/?phenomenon=4&lng=0");
    replaceViewInUrl("/", { longitude: -103.3, latitude: 20.6666666, zoom: 10 });
    expect(replaced).toEqual(["https://atlas.test/?phenomenon=4&lng=-103.3&lat=20.66667&zoom=10"]);
  });

  it("writes nothing once the browser has moved to another page", () => {
    const replaced = browserAt("https://atlas.test/admin/regions");
    replaceViewInUrl("/", { longitude: 1, latitude: 2, zoom: 3 });
    expect(replaced).toEqual([]);
  });
});
