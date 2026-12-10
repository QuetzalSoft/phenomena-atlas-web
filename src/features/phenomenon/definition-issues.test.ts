import { describe, expect, it } from "vitest";
import { t } from "@/i18n/test-translator";
import { findIssues } from "./definition-issues";

const definition = { name: "Gender violence", description: "", characteristics: [], weightingFunction: { kind: "population" as const } };

describe("the category of a definition", () => {
  it("may be missing on a draft", () => {
    expect(findIssues(definition, "draft", t)).toEqual([]);
  });

  it("is needed once published or archived", () => {
    for (const status of ["published", "archived"] as const) {
      expect(findIssues(definition, status, t).map((issue) => issue.path)).toEqual(["/categoryId"]);
      expect(findIssues({ ...definition, categoryId: 3 }, status, t)).toEqual([]);
    }
  });
});

type Characteristic = Parameters<typeof findIssues>[0]["characteristics"][number];
type Expression = Parameters<typeof findIssues>[0]["weightingFunction"];

const number = (key: string, extra: Partial<Extract<Characteristic, { type: "number" }>> = {}): Characteristic => ({
  type: "number",
  key,
  label: key,
  required: false,
  retired: false,
  integer: false,
  ...extra,
});
const option = (key: string, extra: Partial<{ label: string; weight: number; retired: boolean }> = {}) => ({
  key,
  label: key,
  weight: 1,
  retired: false,
  ...extra,
});
const aggregate = (fn: "count" | "sum" | "mean", characteristicKey?: string): Expression =>
  ({ kind: "aggregate", function: fn, ...(characteristicKey && { characteristicKey }) }) as Expression;
const messagesAt = (issues: { path: string; message: string }[]) => issues.map(({ path, message }) => `${path}: ${message}`);

describe("the name of a definition", () => {
  it("cannot be blank", () => {
    expect(messagesAt(findIssues({ ...definition, name: "   " }, "draft", t))).toEqual(["/name: Give the phenomenon a name."]);
  });
});

describe("the characteristics of a definition", () => {
  it("each need a label and a key in the API's format that no other one has", () => {
    const issues = findIssues(
      {
        ...definition,
        characteristics: [number("victims"), number("victims", { label: " " }), number("Weapon"), number("9lives")],
      },
      "draft",
      t,
    );
    expect(messagesAt(issues)).toEqual([
      "/characteristics/1/label: Give the characteristic a label.",
      "/characteristics/1/key: Another characteristic already has this key.",
      "/characteristics/2/key: Use lowercase letters, digits and underscores, starting with a letter.",
      "/characteristics/3/key: Use lowercase letters, digits and underscores, starting with a letter.",
    ]);
  });

  it("refuses a number range whose maximum is below its minimum, and accepts an open or equal one", () => {
    const issues = findIssues(
      {
        ...definition,
        characteristics: [number("a", { minimum: 5, maximum: 1 }), number("b", { minimum: 5, maximum: 5 }), number("c", { minimum: 5 })],
      },
      "draft",
      t,
    );
    expect(messagesAt(issues)).toEqual(["/characteristics/0/maximum: The maximum is below the minimum."]);
  });

  it("needs a text length that is a whole number from 1 to 5000", () => {
    const text = (key: string, maxLength: number): Characteristic => ({ type: "text", key, label: key, required: false, retired: false, maxLength });
    const issues = findIssues(
      { ...definition, characteristics: [text("a", 0), text("b", 1), text("c", 5000), text("d", 5001), text("e", 2.5)] },
      "draft",
      t,
    );
    expect(issues.map((issue) => issue.path)).toEqual(["/characteristics/0/maxLength", "/characteristics/3/maxLength", "/characteristics/4/maxLength"]);
  });

  it("needs choice options with a label, a weight and a key of their own, and one not retired", () => {
    const choice = (options: ReturnType<typeof option>[]): Characteristic => ({
      type: "choice",
      key: "weapon",
      label: "Weapon",
      required: false,
      retired: false,
      options,
    });
    expect(
      messagesAt(
        findIssues(
          { ...definition, characteristics: [choice([option("knife"), option("gun", { label: "" }), option("knife", { weight: Number.NaN })])] },
          "draft",
          t,
        ),
      ),
    ).toEqual([
      "/characteristics/0/options/1/label: Give the option a label.",
      "/characteristics/0/options/2/weight: Give the option a weight.",
      "/characteristics/0/options/2/label: Another option already has this label.",
    ]);
    expect(
      messagesAt(findIssues({ ...definition, characteristics: [choice([option("knife", { retired: true })])] }, "draft", t)),
    ).toEqual(["/characteristics/0/options: Keep at least one option that is not retired."]);
  });
});

describe("the weighting function of a definition", () => {
  const withFunction = (weightingFunction: Expression, characteristics: Characteristic[] = []) => ({
    ...definition,
    categoryId: 1,
    characteristics,
    weightingFunction,
  });

  it("may have blanks while a draft, and needs none once published", () => {
    const halfDone: Expression = { kind: "operation", operator: "add", left: { kind: "blank" }, right: { kind: "population" } } as Expression;
    expect(findIssues(withFunction(halfDone), "draft", t)).toEqual([]);
    expect(messagesAt(findIssues(withFunction(halfDone), "published", t))).toEqual([
      "/weightingFunction/left: Fill in this part. A published phenomenon needs a complete function.",
    ]);
  });

  it("needs a finite number in each constant", () => {
    const division = { kind: "operation", operator: "divide", left: { kind: "population" }, right: { kind: "number", value: Number.NaN } } as Expression;
    expect(messagesAt(findIssues(withFunction(division), "draft", t))).toEqual(["/weightingFunction/right: Enter a number."]);
  });

  it("aggregates only a characteristic that exists, is not retired and holds numbers or choices", () => {
    const characteristics: Characteristic[] = [
      number("victims"),
      number("old", { label: "Old count", retired: true }),
      { type: "date", key: "seen", label: "Seen on", required: false, retired: false },
    ];
    const issuesOf = (expression: Expression) => messagesAt(findIssues(withFunction(expression, characteristics), "draft", t));

    expect(issuesOf(aggregate("count"))).toEqual([]);
    expect(issuesOf(aggregate("sum", "victims"))).toEqual([]);
    expect(issuesOf(aggregate("sum"))).toEqual(["/weightingFunction: Choose a characteristic."]);
    expect(issuesOf(aggregate("mean", "gone"))).toEqual(["/weightingFunction: Choose a characteristic."]);
    expect(issuesOf(aggregate("sum", "old"))).toEqual(["/weightingFunction: Old count is retired. Choose another characteristic."]);
    expect(issuesOf(aggregate("sum", "seen"))).toEqual(["/weightingFunction: Seen on cannot be aggregated."]);
  });

  it("is refused as a whole once larger than the API takes, without listing each part", () => {
    let deep: Expression = { kind: "blank" } as Expression;
    for (let level = 0; level < 25; level++) {
      deep = { kind: "operation", operator: "add", left: deep, right: { kind: "blank" } } as Expression;
    }
    expect(messagesAt(findIssues(withFunction(deep), "published", t))).toEqual([
      "/weightingFunction: The function is too large: at most 100 parts and 20 levels.",
    ]);
  });
});
