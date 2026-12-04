import { describe, expect, it } from "vitest";
import en from "./messages/en.json";
import es from "./messages/es.json";

/** Every key of a catalog, nested ones joined by dots. */
function keysOf(messages: object, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "object" && value !== null ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

describe("message catalogs", () => {
  it("have the same keys in Spanish and in English", () => {
    expect(keysOf(es).sort()).toEqual(keysOf(en).sort());
  });

  it("have no empty message", () => {
    for (const catalog of [en, es]) {
      const empty = keysOf(catalog).filter((key) => {
        const value = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], catalog);
        return value === "";
      });
      expect(empty).toEqual([]);
    }
  });
});
