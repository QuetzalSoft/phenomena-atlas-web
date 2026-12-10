import { redirect } from "next/navigation";
import { auth, updateSession } from "@/lib/auth";

// Keycloak's pages lead back here, through the web client's base URL: after it sends the link
// to a new email, and after that link is followed. Fresh tokens carry the confirmed email at
// once. It is a token refresh, not a sign-in, so a change still pending does not stop the
// person at Keycloak's "update email" page again (ADR 0028). A Route Handler can write the
// session cookie; a page cannot.
export async function GET() {
  if (await auth()) {
    await updateSession({});
  }
  redirect("/account");
}
