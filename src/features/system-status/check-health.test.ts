import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The API's address is read when the client module loads, so each test loads it afresh.
async function checkHealthWith(fetchStub: (request: Request) => Promise<Response>) {
  vi.stubEnv("API_URL", "http://api.test");
  vi.stubGlobal("fetch", fetchStub);
  vi.resetModules();
  const { checkHealth } = await import("./check-health");
  return checkHealth();
}

describe("checkHealth", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("reports the API up, with where it asked, when and how fast", async () => {
    const asked: string[] = [];
    const check = await checkHealthWith((request) => {
      asked.push(request.url);
      return Promise.resolve(Response.json({ status: "ok" }));
    });
    expect(check).toEqual({ target: "http://api.test", checkedAt: "2026-12-09T12:00:00.000Z", outcome: "ok", latencyMs: expect.any(Number) as number });
    expect(asked).toEqual(["http://api.test/health"]);
  });

  it("reports a failure with the status and the contract's code", async () => {
    const check = await checkHealthWith(() => Promise.resolve(Response.json({ code: "database_unavailable", message: "Down." }, { status: 503 })));
    expect(check).toMatchObject({ outcome: "failed", httpStatus: 503, code: "database_unavailable" });
  });

  it("reports an answer that is not the contract's Error without a code", async () => {
    const check = await checkHealthWith(() => Promise.resolve(new Response("Bad Gateway", { status: 502 })));
    expect(check).toMatchObject({ outcome: "failed", httpStatus: 502, code: undefined });
  });

  it("reports an API that does not answer as unreachable, never throwing", async () => {
    const check = await checkHealthWith(() => Promise.reject(new TypeError("fetch failed")));
    expect(check).toEqual({ target: "http://api.test", checkedAt: "2026-12-09T12:00:00.000Z", outcome: "unreachable" });
  });
});
