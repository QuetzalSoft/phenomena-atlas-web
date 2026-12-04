import type { NextRequest } from "next/server";
import { visitorLocale } from "@/i18n/visitor-locale";
import { safeReturnPath, signIn } from "@/lib/auth";

// A plain link starts the sign-in, so it works before any JavaScript has loaded.
// Auth.js answers with a redirect to Keycloak's login page.
export async function GET(request: NextRequest) {
  // Keycloak shows its own pages in the language the person is using here.
  const ui_locales = await visitorLocale();
  await signIn("keycloak", { redirectTo: safeReturnPath(request.nextUrl.searchParams.get("callbackUrl")) }, { ui_locales });
}
