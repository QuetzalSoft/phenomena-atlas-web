import { describe, expect, it } from "vitest";
import { keyFromLabel, keyPattern, newCharacteristic, newOption, uniqueKey, withType, without, type Characteristic } from "./characteristic-draft";

describe("keys", () => {
  it("are derived from labels the way the API accepts them", () => {
    expect(keyFromLabel("Number of victims")).toBe("number_of_victims");
    expect(keyFromLabel("¿Hubo arma?")).toBe("hubo_arma");
    expect(keyFromLabel("Daño económico (MXN)")).toBe("dano_economico_mxn");
    expect(keyFromLabel("2nd visit")).toBe("k_2nd_visit");
    expect(keyFromLabel("  ")).toBe("");
    for (const label of ["Number of victims", "2nd visit", "a".repeat(80)]) {
      expect(keyFromLabel(label)).toMatch(keyPattern);
    }
  });

  it("never repeat one already taken", () => {
    expect(uniqueKey("Victims", ["victims", "victims_2"], "characteristic")).toBe("victims_3");
    expect(uniqueKey("", [], "option_1")).toBe("option_1");
  });
});

describe("changing the type of a new characteristic", () => {
  it("keeps the fields every type shares and resets the rest", () => {
    const yesNo: Characteristic = { type: "boolean", key: "weapon", label: "Weapon", description: "Any weapon", required: true, retired: false };
    const choice = withType(yesNo, "choice");
    expect(choice).toMatchObject({ type: "choice", key: "weapon", label: "Weapon", description: "Any weapon", required: true });
    expect(choice.type === "choice" && choice.options).toHaveLength(1);
    expect(withType(choice, "text")).toEqual({ ...yesNo, type: "text", maxLength: 500 });
  });
});

describe("a new characteristic", () => {
  it("is a number with a key no other characteristic has", () => {
    expect(newCharacteristic(["characteristic"])).toEqual({
      type: "number",
      key: "characteristic_2",
      label: "",
      required: false,
      retired: false,
      integer: false,
    });
  });

  it("of each type starts with that type's defaults", () => {
    const base: Characteristic = { type: "number", key: "k", label: "K", description: "d", required: true, retired: false, integer: true, minimum: 1 };
    expect(withType(base, "boolean")).toEqual({ type: "boolean", key: "k", label: "K", description: "d", required: true, retired: false });
    expect(withType(base, "text")).toMatchObject({ type: "text", maxLength: 500 });
    expect(withType(base, "date")).toEqual({ type: "date", key: "k", label: "K", description: "d", required: true, retired: false });
    expect(withType(base, "choice")).toMatchObject({ options: [{ key: "option_1", label: "Option 1", weight: 1, retired: false }] });
  });
});

describe("a new option", () => {
  it("weighs its position and takes a free key", () => {
    const first = { key: "option_1", label: "Knife", weight: 1, retired: false };
    const taken = { key: "option_2", label: "Gun", weight: 2, retired: false };
    expect(newOption([])).toEqual({ key: "option_1", label: "", weight: 1, retired: false });
    expect(newOption([first, { ...taken, key: "option_3" }])).toEqual({ key: "option_3_2", label: "", weight: 3, retired: false });
  });
});

describe("without", () => {
  it("drops one optional field and leaves the original alone", () => {
    const characteristic = { type: "number" as const, key: "k", label: "K", required: false, retired: false, integer: false, minimum: 3 };
    expect(without(characteristic, "minimum")).toEqual({ type: "number", key: "k", label: "K", required: false, retired: false, integer: false });
    expect(characteristic.minimum).toBe(3);
  });
});
