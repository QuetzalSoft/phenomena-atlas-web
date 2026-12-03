import { describe, expect, it } from "vitest";
import { indexColorStopsIssue, indexLevelsIssue, levelsOf, newScale, reversed, stopItemsOf, stopsOf, withStopAdded } from "./index-color-stops";

const values = (items: { value: number | undefined }[]) => items.map((item) => item.value);

describe("index color stops in the editor", () => {
  it("round-trip saved stops, and send null for none", () => {
    expect(stopsOf(stopItemsOf([0, 5, 10]))).toEqual([0, 5, 10]);
    expect(stopItemsOf(null)).toEqual([]);
    expect(stopsOf([])).toBeNull();
  });

  it("send NaN for an empty stop", () => {
    expect(stopsOf(newScale())).toEqual([Number.NaN, Number.NaN]);
  });

  it("add a stop that continues the last step, or an empty one", () => {
    expect(values(withStopAdded(stopItemsOf([0, 5])))).toEqual([0, 5, 10]);
    expect(values(withStopAdded(stopItemsOf([100, 80])))).toEqual([100, 80, 60]);
    expect(values(withStopAdded(newScale()))).toEqual([undefined, undefined, undefined]);
    expect(values(withStopAdded(stopItemsOf([1, 2, 3, 4, 5, 6, 7])))).toHaveLength(7);
  });

  it("reverse, keeping each row's identity", () => {
    const items = stopItemsOf([0, 10]);
    expect(reversed(items)).toEqual([items[1], items[0]]);
  });

  it("are needed once published, and must be complete and monotonic", () => {
    expect(indexColorStopsIssue(null, "draft")).toBeUndefined();
    expect(indexColorStopsIssue(null, "published")).toMatch(/needs one/);
    expect(indexColorStopsIssue([0, Number.NaN], "draft")).toMatch(/number/);
    expect(indexColorStopsIssue([0, 10, 5], "draft")).toMatch(/greater/);
    expect(indexColorStopsIssue([10, 0], "published")).toBeUndefined();
  });
});

describe("index levels", () => {
  const level = (name: string, contacts: { label: string; channel: "phone" | "whatsapp"; number: string }[] = []) => ({ name, recommendation: "", contacts });

  it("are none while no stop has a level, a recommendation or a contact", () => {
    expect(levelsOf(stopItemsOf([0, 10]))).toBeNull();
  });

  it("round-trip through the stops, trimmed", () => {
    const items = stopItemsOf([0, 10], [level("bajo"), level("alto", [{ label: "Emergencias", channel: "phone", number: "911" }])]);
    items[0]!.recommendation = "  Stay informed.  ";
    items[1]!.contacts[0]!.label = " Emergencias ";
    expect(levelsOf(items)).toEqual([
      { name: "bajo", recommendation: "Stay informed.", contacts: [] },
      { name: "alto", recommendation: "", contacts: [{ label: "Emergencias", channel: "phone", number: "911" }] },
    ]);
  });

  it("need a name on every stop once one has a level", () => {
    expect(indexLevelsIssue([level("bajo"), level("")])).toMatch(/Name the level of every stop/);
    expect(indexLevelsIssue(null)).toBeUndefined();
  });

  it("take phone numbers as written, and WhatsApp numbers with their country code", () => {
    expect(indexLevelsIssue([level("bajo", [{ label: "SIAPA", channel: "phone", number: "073" }]), level("alto")])).toBeUndefined();
    expect(indexLevelsIssue([level("bajo", [{ label: "SIAPA", channel: "whatsapp", number: "33 5164 4440" }]), level("alto")])).toMatch(/country code/);
    expect(indexLevelsIssue([level("bajo", [{ label: "SIAPA", channel: "whatsapp", number: "+52 33 5164 4440" }]), level("alto")])).toBeUndefined();
    expect(indexLevelsIssue([level("bajo", [{ label: "SIAPA", channel: "phone", number: "33-5164" }]), level("alto")])).toMatch(/digits and spaces/);
    expect(indexLevelsIssue([level("bajo", [{ label: "", channel: "phone", number: "911" }]), level("alto")])).toMatch(/name and a number/);
  });
});
