import { afterEach, describe, expect, it, vi } from "vitest";
import { nextToken, refreshMarginSeconds } from "./tokens";

const issuer = "http://keycloak.test/realms/phenomena-atlas";
const clientId = "phenomena-atlas-web";
const now = Date.parse("2026-12-09T12:00:00Z");
const nowSeconds = now / 1000;

const signedIn = { accessToken: "access-1", refreshToken: "refresh-1", idToken: "id-1", expiresAt: nowSeconds + 300 };

/** Keycloak's token endpoint: answers each refresh in turn and keeps what was asked. */
function keycloakAnswering(...answers: (Response | Error)[]) {
  const requests: { url: string; body: string }[] = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    requests.push({ url, body: String(init.body) });
    const answer = answers.shift() ?? new Error("no answer left");
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  return requests;
}

describe("nextToken", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("takes Keycloak's tokens at sign-in, clearing an earlier failure", async () => {
    const account = { access_token: "a", refresh_token: "r", id_token: "i", expires_at: 99, provider: "keycloak", type: "oidc", providerAccountId: "s" } as const;
    expect(await nextToken({ error: "RefreshTokenError", name: "Ana" }, account, "signIn", issuer, clientId, now)).toEqual({
      name: "Ana",
      accessToken: "a",
      refreshToken: "r",
      idToken: "i",
      expiresAt: 99,
      error: undefined,
    });
  });

  it("keeps the tokens while the access token has more than the margin left", async () => {
    const requests = keycloakAnswering();
    const token = { ...signedIn, expiresAt: nowSeconds + refreshMarginSeconds + 1 };
    expect(await nextToken(token, undefined, undefined, issuer, clientId, now)).toBe(token);
    expect(requests).toEqual([]);
  });

  it("refreshes within the margin, keeping the refresh and ID tokens Keycloak did not rotate", async () => {
    const requests = keycloakAnswering(Response.json({ access_token: "access-2", expires_in: 300 }));
    const token = { ...signedIn, expiresAt: nowSeconds + refreshMarginSeconds - 1 };

    expect(await nextToken(token, undefined, undefined, issuer, clientId, now)).toEqual({
      ...token,
      accessToken: "access-2",
      expiresAt: nowSeconds + 300,
    });
    expect(requests).toEqual([
      { url: `${issuer}/protocol/openid-connect/token`, body: "grant_type=refresh_token&client_id=phenomena-atlas-web&refresh_token=refresh-1" },
    ]);
  });

  it("takes the rotated refresh and ID tokens", async () => {
    keycloakAnswering(Response.json({ access_token: "access-2", expires_in: 60, refresh_token: "refresh-2", id_token: "id-2" }));
    expect(await nextToken({ ...signedIn, expiresAt: nowSeconds }, undefined, undefined, issuer, clientId, now)).toMatchObject({
      refreshToken: "refresh-2",
      idToken: "id-2",
    });
  });

  it("refreshes at once when the session is updated, however long the token has left", async () => {
    const requests = keycloakAnswering(Response.json({ access_token: "access-2", expires_in: 300 }));
    expect(await nextToken(signedIn, undefined, "update", issuer, clientId, now)).toMatchObject({ accessToken: "access-2" });
    expect(requests).toHaveLength(1);
  });

  it("marks the session failed when Keycloak refuses, does not answer, or answers without a token", async () => {
    keycloakAnswering(
      Response.json({ error: "invalid_grant" }, { status: 400 }),
      new TypeError("fetch failed"),
      Response.json({ expires_in: 300 }),
    );
    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await nextToken({ ...signedIn, expiresAt: nowSeconds }, undefined, undefined, issuer, clientId, now)).toEqual({
        ...signedIn,
        expiresAt: nowSeconds,
        error: "RefreshTokenError",
      });
    }
  });

  it("marks the session failed without asking when it has no refresh token or Keycloak is not configured", async () => {
    const requests = keycloakAnswering();
    const expired = { ...signedIn, expiresAt: nowSeconds };
    expect(await nextToken({ ...expired, refreshToken: undefined }, undefined, undefined, issuer, clientId, now)).toMatchObject({ error: "RefreshTokenError" });
    expect(await nextToken(expired, undefined, undefined, undefined, clientId, now)).toMatchObject({ error: "RefreshTokenError" });
    expect(await nextToken(expired, undefined, undefined, issuer, undefined, now)).toMatchObject({ error: "RefreshTokenError" });
    expect(requests).toEqual([]);
  });

  it("does not try again once a refresh failed, not even on an update, so the person signs in again", async () => {
    const requests = keycloakAnswering();
    const failed = { ...signedIn, expiresAt: nowSeconds, error: "RefreshTokenError" as const };
    expect(await nextToken(failed, undefined, undefined, issuer, clientId, now)).toBe(failed);
    expect(await nextToken(failed, undefined, "update", issuer, clientId, now)).toBe(failed);
    expect(requests).toEqual([]);
  });

  it("keeps a token that never said when it expires", async () => {
    const token = { accessToken: "a" };
    expect(await nextToken(token, undefined, undefined, issuer, clientId, now)).toBe(token);
  });
});
