import { signIn } from "@/lib/auth";

// A plain link starts it, so it works before any JavaScript has loaded. Keycloak asks for the
// new email on its own page and sends a link to it; the email changes only when that link is
// followed (ADR 0028). Cancelling comes back to the account page. Keycloak's pages after
// that lead back through the client's base URL, a fresh sign-in, so the token carries the
// new email at once.
export async function GET() {
  await signIn("keycloak", { redirectTo: "/account" }, { kc_action: "UPDATE_EMAIL" });
}
