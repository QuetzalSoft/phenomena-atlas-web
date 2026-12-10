import { describe, expect, it } from "vitest";
import { errorCode } from ".";
import { call, RequestFailed } from "./request";

const response = (status: number) => new Response(null, { status });

describe("call", () => {
  it("gives the data of a success, and nothing for one without a body", async () => {
    await expect(call(() => Promise.resolve({ data: { id: 1 }, response: response(200) }))).resolves.toEqual({ id: 1 });
    await expect(call(() => Promise.resolve({ response: response(204) }))).resolves.toBeUndefined();
  });

  it("throws the status, code and details of a refusal", async () => {
    const failure = call(() => Promise.resolve({ error: { code: "category_name_taken", message: "Taken.", details: { categoryId: 3 } }, response: response(409) }));
    await expect(failure).rejects.toEqual(new RequestFailed(409, "category_name_taken", { categoryId: 3 }));
    await expect(failure).rejects.toMatchObject({ status: 409, code: "category_name_taken", details: { categoryId: 3 }, message: "category_name_taken" });
  });

  it("throws a refusal without a code or details as its status", async () => {
    const failure = call(() => Promise.resolve({ error: "Bad Gateway", response: response(502) }));
    await expect(failure).rejects.toMatchObject({ status: 502, code: undefined, details: undefined, message: "HTTP 502" });
    await expect(call(() => Promise.resolve({ error: { code: "x", details: "text" }, response: response(400) }))).rejects.toMatchObject({ details: undefined });
  });

  it("throws an unreachable API as a failure without a status", async () => {
    await expect(call(() => Promise.reject(new TypeError("fetch failed")))).rejects.toMatchObject({ status: undefined, message: "HTTP unreachable" });
  });
});

describe("errorCode", () => {
  it("is the code of the contract's Error shape, and nothing for anything else", () => {
    expect(errorCode({ code: "forbidden", message: "No." })).toBe("forbidden");
    expect(errorCode({ code: 403 })).toBeUndefined();
    expect(errorCode("forbidden")).toBeUndefined();
    expect(errorCode(null)).toBeUndefined();
  });
});
