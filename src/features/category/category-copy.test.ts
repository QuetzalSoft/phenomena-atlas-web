import { describe, expect, it } from "vitest";
import { RequestFailed } from "@/lib/api/request";
import { categoryFailureKey, takenCategoryId } from "./category-copy";

describe("categoryFailureKey", () => {
  it("uses the fallback for anything that is not a failed request", () => {
    expect(categoryFailureKey(new Error("render"), "saveFailed")).toBe("saveFailed");
  });

  it("tells an unreachable API apart from a refusal", () => {
    expect(categoryFailureKey(new RequestFailed(undefined, undefined), "createFailed")).toBe("unreachable");
  });

  it("picks the message by the API's code, and the fallback for others", () => {
    const keyOf = (code: string) => categoryFailureKey(new RequestFailed(400, code), "deleteFailed");
    expect(keyOf("category_name_taken")).toBe("nameTaken");
    expect(keyOf("category_not_found")).toBe("notFound");
    expect(keyOf("category_in_use")).toBe("inUse");
    expect(keyOf("invalid_request")).toBe("invalidRequest");
    expect(keyOf("unauthorized")).toBe("sessionExpired");
    expect(keyOf("forbidden")).toBe("adminRoleLost");
    expect(keyOf("internal_error")).toBe("deleteFailed");
  });
});

describe("takenCategoryId", () => {
  it("gives the category that already has the name", () => {
    expect(takenCategoryId(new RequestFailed(409, "category_name_taken", { categoryId: 7 }))).toBe(7);
  });

  it("gives nothing for other failures or details that are not an id", () => {
    expect(takenCategoryId(new RequestFailed(409, "category_name_taken", { categoryId: "7" }))).toBeUndefined();
    expect(takenCategoryId(new RequestFailed(409, "category_name_taken"))).toBeUndefined();
    expect(takenCategoryId(new RequestFailed(404, "category_not_found", { categoryId: 7 }))).toBeUndefined();
    expect(takenCategoryId(new Error("x"))).toBeUndefined();
  });
});
