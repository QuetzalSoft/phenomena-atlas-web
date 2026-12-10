import NextAuth from "next-auth";
import Keycloak from "next-auth/providers/keycloak";
import { nextToken } from "./tokens";

export { safeReturnPath } from "./return-path";

// Sign-in goes through Keycloak with the authorization code flow and PKCE (ADR 0008 in the
// system repository). The tokens live in Auth.js's encrypted, httpOnly session cookie. Only
// the access token is handed to the browser; the refresh and ID tokens never leave the
// server. See docs/architecture.md, "Authentication".

declare module "next-auth" {
  interface Session {
    /** Sent as the Bearer token to the API. Absent when the session could not be refreshed. */
    accessToken?: string;
    /** Set when the tokens could not be refreshed; the person has to sign in again. */
    error?: "RefreshTokenError";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    /** Seconds since the epoch. */
    expiresAt?: number;
    refreshToken?: string;
    /** Kept for Keycloak's logout, which skips its confirmation page when it gets one. */
    idToken?: string;
    error?: "RefreshTokenError";
  }
}

/** The Keycloak realm URL, such as http://localhost:8080/realms/phenomena-atlas. */
export const keycloakIssuer = process.env.AUTH_KEYCLOAK_ISSUER;

export const { handlers, auth, signIn, signOut, unstable_update: updateSession } = NextAuth({
  providers: [
    Keycloak({
      clientId: process.env.AUTH_KEYCLOAK_ID,
      issuer: keycloakIssuer,
      // The web client is public in Keycloak: no secret, PKCE instead.
      client: { token_endpoint_auth_method: "none" },
      checks: ["pkce", "state"],
    }),
  ],
  pages: { error: "/auth/error" },
  callbacks: {
    jwt({ token, account, trigger }) {
      return nextToken(token, account, trigger, keycloakIssuer, process.env.AUTH_KEYCLOAK_ID);
    },
    session({ session, token }) {
      session.accessToken = token.error ? undefined : token.accessToken;
      session.error = token.error;
      return session;
    },
  },
});
