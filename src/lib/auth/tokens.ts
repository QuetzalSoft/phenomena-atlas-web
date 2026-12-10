// The Keycloak tokens kept in the session: taken at sign-in and refreshed before they expire.
// Apart from Auth.js's setup in index.ts, so that they can be tested without it.
import type { Account } from "next-auth";
import type { JWT } from "next-auth/jwt";

/** Refresh this long before the access token expires, so a request never carries a stale one. */
export const refreshMarginSeconds = 30;

/**
 * The session's tokens after a sign-in, an update or any other read of the session: the
 * account's at sign-in, refreshed ones when asked for or near expiry, the same ones otherwise.
 * A failed refresh is kept as an error, and the person has to sign in again.
 */
export async function nextToken(
  token: JWT,
  account: Account | null | undefined,
  trigger: "signIn" | "signUp" | "update" | undefined,
  issuer: string | undefined,
  clientId: string | undefined,
  now = Date.now(),
): Promise<JWT> {
  if (account) {
    return {
      ...token,
      accessToken: account.access_token,
      expiresAt: account.expires_at,
      refreshToken: account.refresh_token,
      idToken: account.id_token,
      error: undefined,
    };
  }
  // An update asks for fresh tokens now, such as after an email change was confirmed in
  // Keycloak, so they carry it without waiting for the access token to expire.
  if (trigger === "update" && !token.error) {
    return refresh(token, issuer, clientId, now);
  }
  if (token.error || !token.expiresAt || now / 1000 < token.expiresAt - refreshMarginSeconds) {
    return token;
  }
  return refresh(token, issuer, clientId, now);
}

async function refresh(token: JWT, issuer: string | undefined, clientId: string | undefined, now: number): Promise<JWT> {
  if (!token.refreshToken || !issuer || !clientId) {
    return { ...token, error: "RefreshTokenError" };
  }
  try {
    // This talks to Keycloak, not to the API, so the typed API client does not apply.
    // eslint-disable-next-line no-restricted-globals
    const response = await fetch(`${issuer}/protocol/openid-connect/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: clientId,
        refresh_token: token.refreshToken,
      }),
      cache: "no-store",
    });
    const body = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      id_token?: string;
    };
    if (!response.ok || !body.access_token || !body.expires_in) {
      return { ...token, error: "RefreshTokenError" };
    }
    return {
      ...token,
      accessToken: body.access_token,
      expiresAt: Math.floor(now / 1000) + body.expires_in,
      // Keycloak may rotate the refresh token. Keep the old one when it does not.
      refreshToken: body.refresh_token ?? token.refreshToken,
      idToken: body.id_token ?? token.idToken,
    };
  } catch {
    return { ...token, error: "RefreshTokenError" };
  }
}
